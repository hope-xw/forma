import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, request } from "node:http";
import { once } from "node:events";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { z } from "zod";
import { createHarnessMcpHttpHandler } from "../server/mcp-http";
import {
  HarnessMcpSessionRegistry,
  type HarnessMcpExecutor,
} from "../server/mcp-harness-tools";
import {
  buildManagedCliInvocation,
  detectManagedClis,
  parseManagedCliNdjsonLine,
  runManagedCliHarness,
  type ManagedCliId,
} from "../server/managed-harness";
import { HarnessCanvasToolExecutor } from "../src/agent/harness/canvas-tools";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { createStarter } from "../src/domain/seed";
import type { HarnessStreamEvent } from "../src/agent/harness/types";

const ids = ["claude", "codex", "opencode", "dsh"] as const;
const version = "2025-11-25";
const init = {
  protocolVersion: version,
  capabilities: {},
  clientInfo: { name: "forma-test", version: "1" },
};
const url = "http://127.0.0.1:12345/mcp/harness";
async function temp(t: TestContext) {
  const dir = await mkdtemp(path.join(tmpdir(), "forma-test-cli-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
async function script(dir: string, name: string, source: string) {
  const file = path.join(dir, name);
  await writeFile(file, "#!" + process.execPath + "\n" + source, {
    mode: 0o700,
  });
  return file;
}

test("CLI discovery prioritizes explicit paths and probes PATH and per-user bins without a shell", async (t) => {
  const dir = await temp(t);
  const env = { HOME: dir, PATH: dir };
  const bin = await script(
    dir,
    "custom codex",
    'if (process.argv[2] === "--version") console.log("codex-cli test");',
  );
  await script(dir, "claude", 'console.error("claude test");');
  await mkdir(path.join(dir, ".opencode/bin"), { recursive: true });
  await script(
    path.join(dir, ".opencode/bin"),
    "opencode",
    'console.log("OpenCode test");',
  );
  const broken = await script(dir, "dsh", "process.exitCode = 1");
  const unreadable = await script(dir, "unused", 'console.log("wrong binary")');
  await chmod(unreadable, 0o600);
  const clis = await detectManagedClis({
    env,
    probePaths: { codex: [path.join(dir, "missing"), dir, unreadable, bin] },
  });
  assert.deepEqual(
    clis.map((x) => x.id),
    ids,
  );
  assert.deepEqual(
    clis.map((x) => x.version),
    ["claude test", "codex-cli test", "OpenCode test", undefined],
  );
  assert.equal(clis[1].executablePath, bin);
  assert.equal(clis[3].executablePath, broken);
});
test("real environment CLI discovery reports four entries and valid executable paths for installations", async () => {
  const clis = await detectManagedClis();
  assert.deepEqual(
    clis.map((x) => x.id),
    ids,
  );
  for (const cli of clis) {
    assert.ok(cli.name && cli.installHint && cli.supportsMcp);
    assert.equal(typeof cli.supportsWebSearch, "boolean");
    if (cli.installed) {
      assert.ok(cli.executablePath);
      assert.ok((await stat(cli.executablePath)).isFile());
    } else assert.equal(cli.executablePath, undefined);
  }
});

test("all four invocations keep the bearer out of argv, with private configs and the same scoped endpoint", async (t) => {
  const dir = await temp(t);
  const tokenEnvVar = "FORMA_TEST_MANAGED_BEARER";
  const token = "private-" + crypto.randomUUID();
  process.env[tokenEnvVar] = token;
  t.after(() => {
    delete process.env[tokenEnvVar];
  });
  for (const cliId of ids) {
    const input = {
      cliId,
      executablePath: path.join(dir, cliId),
      tempDir: dir,
      mcpUrl: url,
      tokenEnvVar,
      prompt: "draw",
      systemPrompt: "system",
      model: "test-model",
    };
    const cmd = await buildManagedCliInvocation(input);
    assert.equal(cmd.command, input.executablePath);
    assert.ok(!cmd.args.join(" ").includes(token));
    assert.ok(cmd.args.includes("test-model"));
    assert.ok(
      !cmd.args.includes(input.prompt) &&
        !cmd.args.includes(input.systemPrompt),
    );
    assert.equal(cmd.stdin, cliId === "claude" ? "draw" : "system\n\ndraw");
    if (cliId === "claude") {
      const flag = (name: string) => cmd.args[cmd.args.indexOf(name) + 1];
      assert.equal(flag("--permission-mode"), "dontAsk");
      assert.equal(flag("--allowedTools"), "mcp__forma__*");
      assert.equal(
        flag("--disallowedTools"),
        "Bash,Edit,Write,NotebookEdit,MultiEdit,Read,Glob,Grep",
      );
      assert.equal(flag("--tools"), "");
      assert.equal(
        await readFile(flag("--append-system-prompt-file"), "utf8"),
        "system",
      );
      const withSearch = await buildManagedCliInvocation({
        ...input,
        tempDir: await temp(t),
        webSearchEnabled: true,
      });
      assert.equal(
        withSearch.args[withSearch.args.indexOf("--tools") + 1],
        "WebSearch,WebFetch",
      );
    }
    if (cliId === "codex") {
      assert.deepEqual(cmd.tempFiles, []);
      assert.deepEqual(cmd.args, [
        "exec",
        "--json",
        "--skip-git-repo-check",
        "-s",
        "read-only",
        "-c",
        'model_reasoning_effort="medium"',
        "-c",
        "mcp_servers.forma.url=" + JSON.stringify(url),
        "-c",
        "mcp_servers.forma.bearer_token_env_var=" + JSON.stringify(tokenEnvVar),
        "-c",
        'mcp_servers.forma.default_tools_approval_mode="approve"',
        "-m",
        "test-model",
        "-",
      ]);
      continue;
    }
    const [file] = cmd.tempFiles;
    assert.equal((await stat(file)).mode & 0o777, 0o600);
    const conf = JSON.parse(await readFile(file, "utf8"));
    const server = (conf.mcp ?? conf.mcpServers).forma;
    assert.equal(server.url, url);
    if (cliId === "opencode") {
      assert.equal(cmd.envPatch.OPENCODE_CONFIG, file);
      assert.equal(server.headers.Authorization, "Bearer " + token);
      assert.equal(server.enabled, true);
      assert.deepEqual(cmd.args, [
        "run",
        "--format",
        "json",
        "-m",
        "test-model",
      ]);
    } else {
      assert.equal(cmd.args[cmd.args.indexOf("--mcp-config") + 1], file);
      assert.ok(cmd.args.includes("stream-json"));
      assert.equal(
        server.headers.Authorization,
        cliId === "claude"
          ? "Bearer ${" + tokenEnvVar + "}"
          : "Bearer " + token,
      );
    }
    // Exclusive creation prevents replacing existing private files or following symlinks.
    await assert.rejects(buildManagedCliInvocation(input), { code: "EEXIST" });
  }
});
test("official npm dsh launcher selects the headless profile and an authenticated Cordis HTTP overlay", async (t) => {
  const dir = await temp(t);
  const lib = path.join(dir, "lib");
  await mkdir(lib);
  const command = path.join(dir, "dsh");
  await symlink(
    await script(
      lib,
      "bin.js",
      `
    const assert = require("node:assert/strict");
    assert.ok(!process.argv.includes("--json"));
    assert.equal(process.argv.at(-1), "绘".repeat(300000));
    console.log("绘制完成\\n两行回复");
  `,
    ),
    command,
  );
  await writeFile(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "@deepseek-ai/dsh" }),
  );
  const tokenEnvVar = "FORMA_TEST_HEADLESS_BEARER";
  const token = crypto.randomUUID();
  process.env[tokenEnvVar] = token;
  t.after(() => {
    delete process.env[tokenEnvVar];
  });
  const cmd = await buildManagedCliInvocation({
    cliId: "dsh",
    executablePath: command,
    tempDir: dir,
    mcpUrl: url,
    tokenEnvVar,
    model: "deepseek-flash",
    prompt: "draw",
    systemPrompt: "",
  });
  assert.equal(cmd.command, "node");
  assert.equal(cmd.args[0], "--import");
  assert.equal(cmd.stdin, "draw");
  assert.deepEqual(cmd.args.slice(2), [
    command,
    "--profile",
    "headless",
    "--patch",
    cmd.tempFiles[0],
  ]);
  const result = await runManagedCliHarness({
    cliId: "dsh",
    executablePath: command,
    registry: new HarnessMcpSessionRegistry(),
    executor: mockExecutor(),
    prompt: "绘".repeat(300000),
    systemPrompt: "",
    mcpBaseUrl: url,
    runId: "headless",
    signal: AbortSignal.timeout(5000),
    onEvent() {},
  });
  assert.equal(result.reply, "绘制完成\n两行回复");
  const [selection, overlay] = JSON.parse(
    await readFile(cmd.tempFiles[0], "utf8"),
  );
  assert.deepEqual(selection, {
    id: "agent-default-model",
    config: { provider: "deepseek-official", model: "deepseek-flash" },
  });
  const config = overlay.insert[0].config;
  assert.equal(config.url, url);
  assert.equal(config.transport, "streamable-http");
  assert.equal(config.headers.Authorization, "Bearer " + token);
  assert.equal((await stat(cmd.tempFiles[0])).mode & 0o777, 0o600);
});
test("outbound invocations only accept credential-free loopback URLs", async (t) => {
  const tempDir = await temp(t);
  for (const mcpUrl of [
    "http://example.org",
    "http://127.0.0.1@other.example",
    "http://user@localhost",
    "http://localhost?token=123",
  ]) {
    await assert.rejects(
      buildManagedCliInvocation({
        cliId: "claude",
        executablePath: "claude",
        tempDir,
        prompt: "",
        systemPrompt: "",
        mcpUrl,
        tokenEnvVar: "TOKEN",
      }),
      /回环/,
    );
  }
});

const parse = (id: ManagedCliId, data: unknown) =>
  parseManagedCliNdjsonLine(id, JSON.stringify(data));
const thought = { kind: "thought_delta", text: "plan" };
const textDelta = { kind: "text_delta", text: "drawn" };
const toolStart = { kind: "tool_start", callId: "A", name: "mcp__forma__draw" };
const toolEnd = {
  ...toolStart,
  kind: "tool_result",
  ok: true,
  summary: "saved",
};
test("Claude Code assistant blocks, user tool results and terminal success/error", () => {
  assert.deepEqual(
    parse("claude", {
      type: "assistant",
      message: {
        content: [
          { type: "thinking", thinking: "plan" },
          { type: "text", text: "drawn" },
          { type: "tool_use", id: "A", name: toolStart.name, input: {} },
        ],
      },
    }),
    [thought, textDelta, toolStart],
  );
  assert.deepEqual(
    parse("claude", {
      type: "user",
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: "A",
            content: [{ type: "text", text: "saved" }],
          },
        ],
      },
    }),
    [{ ...toolEnd, name: "" }],
  );
  assert.deepEqual(
    parse("claude", { type: "result", subtype: "success", result: "answer" }),
    [{ kind: "done", finalText: "answer" }],
  );
  assert.deepEqual(
    parse("claude", { type: "result", is_error: true, result: "denied" }),
    [{ kind: "error", message: "denied" }],
  );
  assert.deepEqual(
    parse("claude", {
      type: "result",
      subtype: "error_during_execution",
      errors: ["authentication failed"],
    }),
    [{ kind: "error", message: "authentication failed" }],
  );
});
test("Codex item lifecycle, structured MCP errors and turn status", () => {
  for (const [type, expected] of [
    ["reasoning", thought],
    ["agent_message", textDelta],
  ] as const) {
    const item = { id: "x", type, text: expected.text };
    assert.deepEqual(parse("codex", { type: "item.started", item }), []);
    assert.deepEqual(parse("codex", { type: "item.completed", item }), [
      expected,
    ]);
  }
  const item = {
    type: "mcp_tool_call",
    id: "A",
    server: "forma",
    tool: "draw",
  };
  assert.deepEqual(parse("codex", { type: "item.started", item }), [toolStart]);
  assert.deepEqual(
    parse("codex", {
      type: "item.completed",
      item: {
        ...item,
        status: "completed",
        result: { content: [{ type: "text", text: "saved" }] },
      },
    }),
    [toolEnd],
  );
  assert.deepEqual(
    parse("codex", {
      type: "item.completed",
      item: { ...item, status: "failed", error: { message: "denied" } },
    }),
    [{ ...toolEnd, ok: false, summary: "denied" }],
  );
  for (const evt of [
    { type: "turn.failed", error: { message: "denied" } },
    { type: "error", message: "denied" },
  ])
    assert.deepEqual(parse("codex", evt), [
      { kind: "error", message: "denied" },
    ]);
  assert.deepEqual(parse("codex", { type: "turn.completed", usage: {} }), [
    { kind: "done" },
  ]);
});
test("OpenCode step boundaries, committed text/reasoning and tool states", () => {
  assert.deepEqual(
    parse("opencode", { type: "reasoning", part: { text: "plan" } }),
    [thought],
  );
  assert.deepEqual(
    parse("opencode", { type: "text", part: { text: "drawn" } }),
    [textDelta],
  );
  const part = { type: "tool", callID: "A", tool: "forma_draw" };
  assert.deepEqual(
    parse("opencode", {
      type: "tool_use",
      part: { ...part, state: { status: "running" } },
    }),
    [{ ...toolStart, name: part.tool }],
  );
  assert.deepEqual(
    parse("opencode", {
      type: "tool_use",
      part: { ...part, state: { status: "error", error: "failed" } },
    }),
    [{ ...toolEnd, name: part.tool, ok: false, summary: "failed" }],
  );
  assert.deepEqual(
    parse("opencode", { type: "step_finish", part: { reason: "tool-calls" } }),
    [],
  );
  assert.deepEqual(
    parse("opencode", { type: "step_finish", part: { reason: "stop" } }),
    [{ kind: "done" }],
  );
});
test("dsh headless committed message, call/result and terminal projection, plus stream-json distribution", () => {
  assert.deepEqual(parse("dsh", { type: "thinking", text: "plan" }), [thought]);
  assert.deepEqual(parse("dsh", { type: "text", text: "drawn" }), [textDelta]);
  assert.deepEqual(
    parse("dsh", {
      type: "tool_call",
      callId: "A",
      tool: toolStart.name,
      input: {},
    }),
    [toolStart],
  );
  assert.deepEqual(
    parse("dsh", {
      type: "tool_result",
      callId: "A",
      status: "completed",
      result: "saved",
    }),
    [{ ...toolEnd, name: "" }],
  );
  assert.deepEqual(
    parse("dsh", {
      type: "final",
      sessionId: "s",
      reason: "completed",
      text: "final text",
    }),
    [{ kind: "done", finalText: "final text" }],
  );
  assert.deepEqual(parse("dsh", { type: "final", reason: "error", text: "" }), [
    { kind: "error", message: "error" },
  ]);
  assert.deepEqual(
    parse("dsh", {
      type: "assistant",
      message: { content: [{ type: "text", text: "drawn" }] },
    }),
    [textDelta],
  );
});
test("parsers ignore blank, malformed and unknown NDJSON records", () => {
  for (const id of ids)
    for (const line of [
      "",
      "log",
      "null",
      "[]",
      "7",
      "{}",
      '{"type":"unknown"}',
    ])
      assert.deepEqual(parseManagedCliNdjsonLine(id, line), []);
});

async function http(t: TestContext, peer?: string) {
  const registry = new HarnessMcpSessionRegistry();
  const server = createServer(
    createHarnessMcpHttpHandler({ registry, version: "test-build" }),
  );
  if (peer)
    server.on("connection", (socket) =>
      Object.defineProperty(socket, "remoteAddress", { value: peer }),
    );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(
    () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }),
  );
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const base = "http://127.0.0.1:" + addr.port;
  let id = 0;
  function rpc(
    token: string | undefined,
    method: string,
    params: unknown = {},
    headers: Record<string, string> = {},
  ) {
    return new Promise<Response>((resolve, reject) => {
      const req = request(
        base + "/mcp/harness",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            "mcp-protocol-version": version,
            ...(token && { authorization: "Bearer " + token }),
            ...headers,
          },
        },
        (res) => {
          let body = "";
          res.setEncoding("utf8").on("data", (chunk) => {
            body += chunk;
          });
          res.on("error", reject);
          res.on("end", () =>
            resolve(
              new Response(body, {
                status: res.statusCode,
                headers: { "content-type": res.headers["content-type"] ?? "" },
              }),
            ),
          );
        },
      );
      req.on("error", reject);
      req.end(JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }));
    });
  }
  return { registry, base, rpc };
}
async function payload(response: Response) {
  const data = await response.text();
  assert.equal(response.status, 200, data);
  const line = response.headers
    .get("content-type")
    ?.includes("text/event-stream")
    ? data
        .split(/\r?\n/)
        .find((line) => /^data:\s*\{/.test(line))
        ?.slice(5)
    : data;
  assert.ok(line, data);
  const body = JSON.parse(line);
  assert.equal(body.error, undefined, line);
  return body.result;
}
function mockExecutor(name = "draw"): HarnessMcpExecutor {
  return {
    listTools: () => [
      {
        name,
        description: "Draw a titled section",
        parameters: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "Visible title",
              minLength: 1,
            },
          },
          required: ["title"],
          additionalProperties: false,
        },
      },
    ],
    async executeTool(call, step, signal) {
      signal.throwIfAborted();
      const { title } = z
        .object({ title: z.string() })
        .parse(JSON.parse(call.arguments));
      return {
        ok: title !== "reject",
        status: title === "reject" ? "error" : "ok",
        mutatedCanvas: true,
        summary: title,
        result: { name: call.name, step, title },
      };
    },
  };
}
test("MCP screenshot returns both tool metadata and decodable image content", async (t) => {
  const { registry, rpc } = await http(t);
  const executor = mockExecutor("capture_screenshot");
  const data = Buffer.from("image bytes").toString("base64");
  const entry = registry.register("image", {
    ...executor,
    async executeTool(...args) {
      return {
        ...(await executor.executeTool(...args)),
        imageAttachment: {
          mimeType: "image/png",
          dataUrl: "data:image/png;base64," + data,
        },
      };
    },
  });
  t.after(entry.unregister);
  const result = await payload(
    await rpc(entry.token, "tools/call", {
      name: "capture_screenshot",
      arguments: { title: "image" },
    }),
  );
  assert.equal(JSON.parse(result.content[0].text).title, "image");
  assert.deepEqual(result.content[1], {
    type: "image",
    mimeType: "image/png",
    data,
  });
});

test("loopback MCP negotiates SSE, lists full schemas, validates arguments and isolates and revokes live sessions", async (t) => {
  const { registry, rpc } = await http(t);
  const controller = new AbortController();
  const events: {
    phase: string;
    callId: string;
    step: number;
    durationMs?: number;
  }[] = [];
  const a = registry.register("same-id", mockExecutor(), {
    onToolEvent: (e) => events.push(e),
  });
  const b = registry.register("same-id", mockExecutor("inspect"), {
    signal: controller.signal,
  });
  t.after(a.unregister);
  t.after(b.unregister);
  assert.match(a.token, /^[a-f0-9]{64}$/);
  assert.notEqual(a.token, b.token);
  for (const token of [undefined, "invalid", "0".repeat(64)])
    assert.equal((await rpc(token, "tools/list")).status, 401);
  for (const host of ["127.0.0.1.evil", "127.0.0.2", "localhost:65536"])
    assert.equal((await rpc(a.token, "tools/list", {}, { host })).status, 403);
  for (const host of ["localhost", "[::1]", "127.0.0.1:123"])
    assert.equal((await rpc(a.token, "tools/list", {}, { host })).status, 200);
  const handshake = await payload(await rpc(a.token, "initialize", init));
  assert.equal(handshake.serverInfo.version, "test-build");
  const listed = await payload(await rpc(a.token, "tools/list"));
  assert.deepEqual(
    listed.tools.map((tool: { name: string }) => tool.name),
    ["draw"],
  );
  assert.equal(listed.tools[0].description, "Draw a titled section");
  assert.deepEqual(listed.tools[0].inputSchema.properties.title, {
    type: "string",
    description: "Visible title",
    minLength: 1,
  });
  assert.deepEqual(listed.tools[0].inputSchema.required, ["title"]);
  const call = (title: unknown) =>
    rpc(a.token, "tools/call", { name: "draw", arguments: { title } });
  // Invalid client input must never reach the canvas executor.
  const invalid = await call(5);
  assert.match(await invalid.text(), /invalid|expected/i);
  assert.equal(events.length, 0);
  const draws = await Promise.all(
    ["Home", "Detail"].map(async (title) =>
      JSON.parse((await payload(await call(title))).content[0].text),
    ),
  );
  assert.deepEqual(draws.map((d) => d.step).sort(), [1, 2]);
  assert.deepEqual(
    draws.map((d) => d.title),
    ["Home", "Detail"],
  );
  const rejected = await payload(await call("reject"));
  assert.equal(rejected.isError, true);
  assert.deepEqual(JSON.parse(rejected.content[0].text), {
    name: "draw",
    step: 3,
    title: "reject",
  });
  assert.deepEqual(
    events.map((e) => e.phase),
    ["start", "end", "start", "end", "start", "end"],
  );
  assert.equal(new Set(events.map((e) => e.callId)).size, 3);
  for (const e of events.filter((e) => e.phase === "end"))
    assert.ok(e.durationMs !== undefined && e.durationMs >= 0);
  assert.deepEqual(
    (await payload(await rpc(b.token, "tools/list"))).tools.map(
      (tool: { name: string }) => tool.name,
    ),
    ["inspect"],
  );
  a.unregister();
  assert.equal((await rpc(a.token, "tools/list")).status, 401);
  assert.equal((await rpc(b.token, "tools/list")).status, 200);
  controller.abort();
  assert.equal((await rpc(b.token, "tools/list")).status, 401);
});
test("remote peer is denied even with an authorized bearer and loopback Host", async (t) => {
  const { registry, rpc } = await http(t, "192.0.2.1");
  const session = registry.register("a", mockExecutor());
  t.after(session.unregister);
  assert.equal(
    (await rpc(session.token, "tools/list", {}, { host: "localhost" })).status,
    403,
  );
});
test("private handler limits request bytes and declines other paths", async (t) => {
  const { registry, rpc, base } = await http(t, "::ffff:127.0.0.1");
  const session = registry.register("size", mockExecutor());
  t.after(session.unregister);
  assert.equal((await rpc(session.token, "tools/list")).status, 200);
  assert.equal(
    (
      await rpc(session.token, "tools/list", {
        padding: "x".repeat(4 * 1024 * 1024),
      })
    ).status,
    413,
  );
  assert.equal(
    (
      await fetch(base + "/mcp", {
        headers: { authorization: "Bearer " + session.token },
      })
    ).status,
    404,
  );
});
test("run endpoint projects every real canvas tool and executes an artboard mutation", async (t) => {
  const { registry, rpc } = await http(t);
  const events: HarnessStreamEvent[] = [];
  const executor = new HarnessCanvasToolExecutor(
    { document: createStarter(), prompt: "draw", selection: null },
    {
      capabilities: inferModelCapabilities("openai", "openai-chat", "gpt-4.1"),
      onEvent: (e) => events.push(e),
    },
  );
  const reg = registry.register("canvas", executor);
  t.after(reg.unregister);
  const tools = (await payload(await rpc(reg.token, "tools/list"))).tools;
  assert.deepEqual(
    tools.map((s: { name: string }) => s.name).sort(),
    executor
      .listTools()
      .map((s) => s.name)
      .sort(),
  );
  const result = await payload(
    await rpc(reg.token, "tools/call", {
      name: "create_artboard",
      arguments: { name: "Managed canvas", width: 360, height: 640 },
    }),
  );
  assert.ok(!result.isError, result.content[0].text);
  assert.ok(events.some((e) => e.type === "canvas_op" && e.step === 1));
});

// This executable is a separate OS process. It obtains the endpoint and token
// exactly where each CLI would, calls the actual MCP server and echoes its own
// tool notifications with different IDs from the server-side canvas call.
const simulator = String.raw`
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const cli = path.basename(process.argv[1]);
const args = process.argv.slice(2);
const token = process.env.FORMA_HARNESS_TOKEN;
assert.match(token, /^[0-9a-f]{64}$/);
assert.ok(!args.join(" ").includes(token));
assert.equal(fs.statSync(process.cwd()).mode & 0o777, 0o700);
const emit = data => console.log(JSON.stringify(data));
async function main() {
  const sentinel = "long-private-design".repeat(20000);
  const stdin = await require("node:stream/consumers").text(process.stdin);
  assert.equal(stdin, cli === "claude" ? sentinel : "system\n\n" + sentinel);
  assert.ok(!args.some(arg => arg.includes("long-private-design")));
  assert.equal(process.env.FORMA_TEST_PRIVATE, undefined);
  assert.equal(process.env.OPENAI_FORMA_TEST, "allowed");
  let url, authorization;
  if (cli === "codex") {
    const field = key => JSON.parse(args.find(a => a.startsWith("mcp_servers.forma." + key + "=")).split("=").slice(1).join("="));
    url = field("url");
    authorization = "Bearer " + process.env[field("bearer_token_env_var")];
  } else {
    const file = cli === "opencode" ? process.env.OPENCODE_CONFIG : args[args.indexOf("--mcp-config") + 1];
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
    const conf = JSON.parse(fs.readFileSync(file, "utf8"));
    const server = (conf.mcp ?? conf.mcpServers).forma;
    url = server.url;
    authorization = server.headers.Authorization.replace(/\$\{([a-zA-Z_]+)\}/g, (_, key) => process.env[key]);
  }
  const part = { type: "tool", tool: "forma_draw", callID: "cli-call" };
  const item = { type: "mcp_tool_call", id: "cli-call", server: "forma", tool: "draw" };
  const block = { type: "tool_use", id: "cli-call", name: "mcp__forma__draw", input: { title: cli } };
  const assistant = content => emit({ type: "assistant", message: { content } });
  if (cli === "claude") assistant([{ type: "thinking", thinking: "plan" }, block]);
  if (cli === "codex") {
    emit({ type: "item.completed", item: { type: "reasoning", text: "plan" } });
    emit({ type: "item.started", item });
  }
  if (cli === "opencode") emit({ type: "reasoning", part: { text: "plan" } });
  if (cli === "dsh") {
    emit({ type: "thinking", text: "plan" });
    emit({ type: "tool_call", tool: block.name, callId: "cli-call", input: {} });
  }
  const headers = { authorization, accept: "application/json, text/event-stream", "content-type": "application/json", "mcp-protocol-version": "2025-11-25" };
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "draw", arguments: { title: cli } },
  }) });
  const wire = await res.text();
  assert.equal(res.status, 200, wire);
  const frame = res.headers.get("content-type").includes("text/event-stream") ? wire.split(/\r?\n/).find(line => /^data:\s*\{/.test(line)).slice(5) : wire;
  assert.deepEqual(JSON.parse(JSON.parse(frame).result.content[0].text), { name: "draw", step: 1, title: cli });
  if (cli === "claude") {
    emit({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "cli-call", content: "ok" }] } });
    assistant([{ type: "text", text: "drawn" }]);
    emit({ type: "result", subtype: "success", result: "drawn" });
  }
  if (cli === "codex") {
    emit({ type: "item.completed", item: { ...item, status: "completed", result: { content: [] } } });
    emit({ type: "item.completed", item: { type: "agent_message", text: "drawn" } });
    emit({ type: "turn.completed" });
  }
  if (cli === "opencode") {
    emit({ type: "tool_use", part: { ...part, state: { status: "completed", output: "ok" } } });
    emit({ type: "text", part: { text: "drawn" } });
    emit({ type: "step_finish", part: { reason: "stop" } });
  }
  if (cli === "dsh") {
    emit({ type: "tool_result", callId: "cli-call", status: "completed", result: "saved" });
    emit({ type: "text", text: "drawn" });
    emit({ type: "final", text: "drawn", reason: "completed" });
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
`;
type RunnerOptions = Parameters<typeof runManagedCliHarness>[0];
function launchedRun(options: Omit<RunnerOptions, "spawnImpl">) {
  let token: string | undefined,
    dir = "",
    pid: number | undefined;
  const promise = runManagedCliHarness({
    ...options,
    spawnImpl(command, args, opts) {
      token = opts.env?.FORMA_HARNESS_TOKEN;
      assert.ok(token && !args.join(" ").includes(token));
      dir = String(opts.cwd);
      const child = spawn(command, args, opts);
      pid = child.pid;
      return child;
    },
  });
  async function assertClean() {
    assert.ok(token && dir);
    assert.equal(options.registry.resolve("Bearer " + token), undefined);
    await assert.rejects(stat(dir), { code: "ENOENT" });
    const childPid = pid;
    if (childPid)
      assert.throws(() => process.kill(childPid, 0), { code: "ESRCH" });
  }
  return {
    promise,
    assertClean,
    get token() {
      return token;
    },
  };
}
test("four simultaneous managed CLI processes call their own loopback sessions and emit one tool lifecycle each", async (t) => {
  const dir = await temp(t);
  const { base, registry, rpc } = await http(t);
  const original = {
    secret: process.env.FORMA_TEST_PRIVATE,
    allowed: process.env.OPENAI_FORMA_TEST,
  };
  process.env.FORMA_TEST_PRIVATE = "sensitive";
  process.env.OPENAI_FORMA_TEST = "allowed";
  t.after(() => {
    for (const [key, value] of [
      ["FORMA_TEST_PRIVATE", original.secret],
      ["OPENAI_FORMA_TEST", original.allowed],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const runs = await Promise.all(
    ids.map(async (cliId) => {
      const events: HarnessStreamEvent[] = [];
      const run = launchedRun({
        cliId,
        executablePath: await script(dir, cliId, simulator),
        mcpBaseUrl: base,
        registry,
        executor: mockExecutor(),
        runId: cliId,
        prompt: "long-private-design".repeat(20000),
        systemPrompt: "system",
        signal: AbortSignal.timeout(10000),
        onEvent: (e) => events.push(e),
      });
      const result = await run.promise;
      assert.equal(result.stoppedReason, "completed");
      assert.equal(result.reply, "drawn");
      assert.equal(result.summary, cliId);
      assert.deepEqual(
        events.map((e) => e.type),
        ["thought_delta", "tool_start", "tool_result", "text_delta"],
      );
      const [start, end] = events.slice(1, 3);
      assert.ok(start.type === "tool_start" && end.type === "tool_result");
      assert.equal(start.callId, end.callId);
      assert.equal(start.step, end.step);
      assert.equal(start.name, "draw");
      assert.equal(end.summary, cliId);
      assert.equal(end.status, "ok");
      assert.ok(!JSON.stringify(events).includes(run.token!));
      await run.assertClean();
      assert.equal((await rpc(run.token, "tools/list")).status, 401);
      return run.token;
    }),
  );
  assert.equal(new Set(runs).size, ids.length);
});
for (const stop of ["aborted", "idle_timeout"] as const) {
  test(
    "managed CLI revokes the bearer and kills a child ignoring SIGTERM on " +
      stop,
    async (t) => {
      const dir = await temp(t);
      const { registry, base } = await http(t);
      const file = await script(
        dir,
        "claude",
        `
      process.on("SIGTERM", () => {});
      setInterval(() => {}, 50);
      console.log(JSON.stringify({type: "assistant", message: {content: [{type: "text", text: "ready"}]}}));
    `,
      );
      const controller = new AbortController();
      let ready = false;
      const run = launchedRun({
        cliId: "claude",
        executablePath: file,
        mcpBaseUrl: base,
        registry,
        executor: mockExecutor(),
        runId: stop,
        prompt: "work",
        systemPrompt: "",
        signal: controller.signal,
        timeoutMs: stop === "aborted" ? 10000 : 1500,
        onEvent(e) {
          if (e.type !== "text_delta") return;
          ready = true;
          if (stop === "aborted") {
            controller.abort();
            assert.equal(registry.resolve("Bearer " + run.token), undefined);
          }
        },
      });
      const result = await run.promise;
      assert.ok(ready);
      assert.equal(result.stoppedReason, stop);
      assert.equal(result.reply, "ready");
      await run.assertClean();
    },
  );
}
for (const persistent of [false, true]) {
  test(
    "macOS CLI shutdown " +
      (persistent ? "propagates repeated EPERM" : "rechecks a transient EPERM"),
    { skip: process.platform !== "darwin" },
    async (t) => {
      const dir = await temp(t);
      const { registry, base } = await http(t);
      const controller = new AbortController();
      const kill = process.kill;
      const denied = Object.assign(new Error("group probe"), { code: "EPERM" });
      let group: number | undefined;
      let probes = 0;
      t.mock.method(
        process,
        "kill",
        (pid: number, signal?: NodeJS.Signals | number) => {
          if (pid < 0 && signal === "SIGTERM") group = pid;
          if (pid === group && signal === 0 && (++probes === 1 || persistent))
            throw denied;
          return kill(pid, signal);
        },
      );
      const run = launchedRun({
        cliId: "codex",
        executablePath: await script(dir, "codex", "setTimeout(()=>{},12000)"),
        mcpBaseUrl: base,
        registry,
        executor: mockExecutor(),
        runId: "shutdown",
        prompt: "synthetic",
        systemPrompt: "",
        signal: controller.signal,
        onEvent() {},
      });
      await t.waitFor(() => assert.ok(run.token));
      controller.abort();
      if (persistent) {
        await assert.rejects(run.promise, (error) => error === denied);
        assert.equal(probes, 2);
      } else {
        assert.equal((await run.promise).stoppedReason, "aborted");
        assert.ok(probes >= 2);
      }
      await t.waitFor(() => run.assertClean());
    },
  );
}
test("managed CLI reports external tool events, propagates a nonzero exit, redacts credentials and cleans up", async (t) => {
  const dir = await temp(t);
  const { registry, base } = await http(t);
  const events: HarnessStreamEvent[] = [];
  const file = await script(
    dir,
    "dsh",
    `
    console.log(JSON.stringify({type: "tool_call", callId: "external", tool: "search"}));
    console.log(JSON.stringify({type: "tool_result", callId: "external", status: "error", result: "offline"}));
    console.error("bad credentials " + process.env.FORMA_HARNESS_TOKEN);
    process.exitCode = 7;
  `,
  );
  const run = launchedRun({
    cliId: "dsh",
    executablePath: file,
    mcpBaseUrl: base,
    registry,
    executor: mockExecutor(),
    runId: "failed",
    prompt: "search",
    systemPrompt: "",
    signal: new AbortController().signal,
    onEvent: (e) => events.push(e),
  });
  await assert.rejects(run.promise, /bad credentials \[redacted\]/);
  assert.deepEqual(
    events.map((e) => e.type),
    ["tool_start", "tool_result"],
  );
  const end = events[1];
  assert.ok(end.type === "tool_result");
  assert.equal(end.name, "search");
  assert.equal(end.status, "error");
  await run.assertClean();
});
test("failed spawn and an already aborted run leave no credential or private directory", async (t) => {
  const { base, registry } = await http(t);
  const options = {
    cliId: "claude" as const,
    executablePath: path.join(await temp(t), "missing"),
    mcpBaseUrl: base,
    registry,
    executor: mockExecutor(),
    runId: "missing",
    prompt: "",
    systemPrompt: "",
    signal: new AbortController().signal,
    onEvent() {},
  };
  const failed = launchedRun(options);
  await assert.rejects(failed.promise, { code: "ENOENT" });
  await failed.assertClean();
  const result = await runManagedCliHarness({
    ...options,
    signal: AbortSignal.abort(),
    spawnImpl() {
      assert.fail("spawned after cancellation");
    },
  });
  assert.equal(result.stoppedReason, "aborted");
});

test("revoking a run cancels an in-flight tool and prevents queued canvas mutations", async (t) => {
  const { registry, rpc } = await http(t);
  const controller = new AbortController();
  let notifyStart!: () => void;
  const started = new Promise<void>((resolve) => {
    notifyStart = resolve;
  });
  const entered: number[] = [];
  let cancelled = false;
  const executor: HarnessMcpExecutor = {
    ...mockExecutor(),
    async executeTool(_call, step, signal) {
      entered.push(step);
      notifyStart();
      await new Promise<void>((resolve) =>
        signal.addEventListener(
          "abort",
          () => {
            cancelled = true;
            resolve();
          },
          { once: true },
        ),
      );
      signal.throwIfAborted();
      throw new Error("unreachable");
    },
  };
  const session = registry.register("queued", executor, {
    signal: controller.signal,
  });
  t.after(session.unregister);
  const call = () =>
    rpc(session.token, "tools/call", {
      name: "draw",
      arguments: { title: "page" },
    });
  const first = call();
  await started;
  const live = registry.resolve("Bearer " + session.token);
  assert.ok(live);
  const active = live.pending;
  const queued = call();
  await t.waitFor(() => assert.notEqual(live.pending, active), { interval: 5 });
  controller.abort();
  // Depending on transport timing, abort can close the in-flight HTTP stream.
  await Promise.allSettled([first, queued]);
  assert.ok(cancelled);
  assert.deepEqual(entered, [1]);
  assert.equal((await rpc(session.token, "tools/list")).status, 401);
});

test("a client-side Forma call failure reaches the timeline when MCP never dispatched it", async (t) => {
  const dir = await temp(t);
  const { registry, base } = await http(t);
  const file = await script(
    dir,
    "dsh",
    `
    console.log(JSON.stringify({type: "tool_call", callId: "C", tool: "mcp__forma__draw"}));
    console.log(JSON.stringify({type: "tool_result", callId: "C", status: "error", result: "invalid arguments"}));
    console.log(JSON.stringify({type: "final", text: "Correct the arguments.", reason: "completed"}));
  `,
  );
  const events: HarnessStreamEvent[] = [];
  const run = launchedRun({
    cliId: "dsh",
    executablePath: file,
    mcpBaseUrl: base,
    registry,
    executor: mockExecutor(),
    runId: "validation",
    prompt: "",
    systemPrompt: "",
    signal: new AbortController().signal,
    onEvent: (e) => events.push(e),
  });
  await run.promise;
  assert.deepEqual(
    events.map((e) => e.type),
    ["tool_start", "tool_result"],
  );
  const end = events[1];
  assert.ok(end.type === "tool_result");
  assert.equal(end.status, "error");
  assert.equal(end.summary, "invalid arguments");
  await run.assertClean();
});
test(
  "nonzero leader exit is preserved while a descendant retains the output pipes",
  { skip: process.platform === "win32", timeout: 8000 },
  async (t) => {
    const dir = await temp(t);
    const { registry, base } = await http(t);
    const file = await script(
      dir,
      "claude",
      `
    const child = require("node:child_process").spawn(process.execPath, ["-e", "process.on('SIGTERM', () => {}); setInterval(() => {}, 1000)"], {stdio:["ignore", "inherit", "inherit"]});
    child.unref();
    console.log(JSON.stringify({type: "assistant", message: {content: [{type: "text", text: String(child.pid)}]}}));
    console.log(JSON.stringify({type: "result", subtype:"success", result:"done"}));
    process.exitCode = 9;
  `,
    );
    let workerPid = 0;
    const run = launchedRun({
      cliId: "claude",
      executablePath: file,
      mcpBaseUrl: base,
      registry,
      executor: mockExecutor(),
      runId: "orphan",
      prompt: "",
      systemPrompt: "",
      signal: AbortSignal.timeout(6000),
      onEvent(e) {
        if (e.type === "text_delta") workerPid = Number(e.delta);
      },
    });
    await assert.rejects(run.promise, /9/);
    await run.assertClean();
    assert.ok(workerPid > 0);
    // An orphan's parent is the OS reaper; allow it a scheduling turn.
    await t.waitFor(
      () => assert.throws(() => process.kill(workerPid, 0), { code: "ESRCH" }),
      { timeout: 2000 },
    );
  },
);

for (const trigger of ["set_design_plan", "finish_artboard"] as const)
  test(
    trigger +
      " returns page worker receipts inside the coordinator's MCP queue",
    async (t) => {
      const dir = await temp(t);
      const { registry, rpc, base } = await http(t);
      const finish = mockExecutor(trigger);
      let unblock!: () => void;
      const block = new Promise<void>((resolve) => {
        unblock = resolve;
      });
      const steps: number[] = [];
      let working = false;
      const controller = new AbortController();
      const run = launchedRun({
        cliId: "codex",
        executablePath: await script(dir, "codex", "setTimeout(()=>{},12000)"),
        mcpBaseUrl: base,
        registry,
        executor: {
          ...finish,
          async executeTool(call, step, signal) {
            steps.push(step);
            return finish.executeTool(call, step, signal);
          },
        },
        runId: "parallel",
        prompt: "synthetic",
        systemPrompt: "system",
        signal: controller.signal,
        onEvent() {},
        async afterPageTool(step, signal, tool) {
          assert.equal(tool, trigger);
          assert.equal(step, 1);
          working = true;
          await block;
          signal.throwIfAborted();
          return { parallelPages: "三路绘制结果" };
        },
      });
      try {
        await t.waitFor(() => assert.ok(run.token));
        const call = (title: string) =>
          rpc(run.token, "tools/call", {
            name: trigger,
            arguments: { title },
          });
        const first = call("ok");
        await t.waitFor(() => assert.ok(working));
        const live = registry.resolve("Bearer " + run.token)!;
        const before = live.pending;
        const second = call("reject");
        await t.waitFor(() => assert.notEqual(live.pending, before));
        assert.deepEqual(steps, [1]);
        unblock();
        const result = JSON.parse((await payload(await first)).content[0].text);
        assert.equal(result.parallelPages, "三路绘制结果");
        assert.equal((await payload(await second)).isError, true);
        assert.deepEqual(steps, [1, 2]);
      } finally {
        unblock();
        controller.abort();
        await run.promise;
        await run.assertClean();
      }
    },
  );

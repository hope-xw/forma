import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { createServer } from "node:http";
import test, { type TestContext } from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  runManagedCliHarness,
  parseManagedCliNdjsonLine,
} from "../server/managed-harness";
import { managedTextStream, safeCliText } from "../server/managed-text-stream";
import {
  codexStdioArgs,
  codexStdioSession,
  supportsCodexStream,
} from "../server/managed-codex-stream";
import { createHarnessMcpHttpHandler } from "../server/mcp-http";
import { HarnessMcpSessionRegistry } from "../server/mcp-harness-tools";

test(
  "installed Codex emits native answer deltas and uses the scoped Forma server",
  { skip: process.env.FORMA_TEST_LIVE_CODEX_STREAM !== "1", timeout: 130000 },
  async (t) => {
    const registry = new HarnessMcpSessionRegistry();
    const server = createServer(
      createHarnessMcpHttpHandler({ registry, version: "forma-test" }),
    );
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => {
      server.close();
      server.closeAllConnections();
    });
    const address = server.address();
    assert.ok(address && typeof address === "object");
    let calls = 0;
    const start = performance.now();
    const timeline: { type: string; ms: number; size?: number }[] = [];
    const parts: string[] = [];
    const methodCounts: Record<string, number> = Object.create(null);
    const mcp: { method: string; ms: number; argumentBytes?: number }[] = [];
    const result = await runManagedCliHarness({
      cliId: "codex",
      spawnImpl(command, args, opts) {
        const proc = spawn(command, args, opts);
        // Record only event kinds, timings and lengths, never payloads, paths, or IDs.
        createInterface({ input: proc.stdout }).on("line", (line) => {
          const row = JSON.parse(line);
          const method =
            typeof row.method === "string" && /^[a-zA-Z/._-]+$/.test(row.method)
              ? row.method
              : "rpc";
          methodCounts[method] = (methodCounts[method] ?? 0) + 1;
          const item = row.params?.item;
          if (
            item?.type === "mcpToolCall" ||
            /mcpToolCall|argumentsDelta/i.test(method)
          ) {
            mcp.push({
              method,
              ms: Math.round(performance.now() - start),
              argumentBytes: item?.arguments
                ? Buffer.byteLength(JSON.stringify(item.arguments))
                : undefined,
            });
          }
        });
        return proc;
      },
      mcpBaseUrl: "http://127.0.0.1:" + address.port,
      registry,
      executor: {
        listTools: () => [
          {
            name: "inspect_layout",
            description: "按画板名和 HTML 片段检查排版，返回样例画板名称",
            parameters: {
              type: "object",
              properties: {
                html: { type: "string" },
                name: { type: "string" },
              },
              required: ["html", "name"],
            },
          },
        ],
        async executeTool() {
          calls++;
          return {
            ok: true,
            status: "ok",
            mutatedCanvas: false,
            result: { title: "山茶茶室" },
            summary: "已读取样例画板",
          };
        },
      },
      runId: "native-delta-test",
      prompt:
        "先调用一次 Forma 的 inspect_layout，参数 name 用「菜单」，html 用含三个茶品（名称、价格、产区）的约 250 字符 HTML 片段，再回复一条 35 字左右的中文短句，说明读到的名称和四个点单页的设计次序。不做其他操作。",
      systemPrompt: "Use only the forma MCP tool. Do not use native tools.",
      signal: AbortSignal.timeout(120000),
      onEvent(event) {
        if (event.type === "text_delta") parts.push(event.delta);
        timeline.push({
          type: event.type,
          ms: Math.round(performance.now() - start),
          size: event.type === "text_delta" ? event.delta.length : undefined,
        });
      },
    });
    console.log(
      JSON.stringify({
        version: result.version,
        elapsed: Math.round(performance.now() - start),
        calls,
        methodCounts,
        mcp,
        timeline,
      }),
    );
    assert.equal(result.stoppedReason, "completed");
    assert.ok(parts.length > 1);
    assert.ok(parts.join("").endsWith(result.reply));
    assert.match(result.reply, /山茶茶室/);
    assert.equal(calls, 1);
    assert.equal(timeline.filter((e) => e.type === "tool_start").length, 1);
    assert.equal(timeline.filter((e) => e.type === "tool_result").length, 1);
  },
);

const sandbox = {
  thread: { id: "thread", ephemeral: true },
  cwd: "/run",
  approvalPolicy: "never",
  sandbox: { type: "readOnly", networkAccess: false },
};
function begin() {
  const sent: Record<string, unknown>[] = [];
  const session = codexStdioSession({
    cwd: "/run",
    prompt: "private prompt",
    send: (msg) => sent.push(msg),
  });
  session.start();
  session.parse({ id: 1, result: {} });
  return { sent, session };
}

test("Codex uses stdio only on supported installs and keeps per-run MCP references and web restrictions", () => {
  assert.equal(supportsCodexStream("codex-cli 0.171.0"), true);
  assert.equal(supportsCodexStream("codex-cli 0.95.0"), false);
  assert.equal(supportsCodexStream(undefined), false);
  const args = codexStdioArgs([
    "exec",
    "--json",
    "-c",
    'mcp_servers.forma.bearer_token_env_var="FORMA_HARNESS_TOKEN"',
    "-c",
    'mcp_servers.forma.default_tools_approval_mode="approve"',
    "-",
  ]);
  assert.deepEqual(args.slice(0, 3), ["app-server", "--listen", "stdio://"]);
  for (const flag of [
    'mcp_servers.forma.bearer_token_env_var="FORMA_HARNESS_TOKEN"',
    'mcp_servers.forma.default_tools_approval_mode="approve"',
    'web_search="disabled"',
    'approval_policy="never"',
    'sandbox_mode="read-only"',
  ])
    assert.ok(args.includes(flag));
});

test("protected Codex thread is validated before sending any brief or accepting any request", () => {
  for (const patch of [
    { thread: { id: "thread", ephemeral: false } },
    { cwd: "/other" },
    { approvalPolicy: "on-request" },
    { sandbox: { type: "workspaceWrite", networkAccess: false } },
    { sandbox: { type: "readOnly", networkAccess: true } },
  ]) {
    const { sent, session } = begin();
    session.parse({
      id: 2,
      method: "item/commandExecution/requestApproval",
      params: {},
    });
    assert.ok(sent.at(-1)?.error);
    assert.throws(
      () => session.parse({ id: 2, result: { ...sandbox, ...patch } }),
      /只读/,
    );
    assert.ok(!JSON.stringify(sent).includes("private prompt"));
  }
});

test("native deltas are immediate, thread-local and deduplicated against item completion", () => {
  const { sent, session } = begin();
  session.parse({ id: 2, result: sandbox });
  assert.equal(sent.at(-1)?.method, "turn/start");
  session.parse({ id: 3, result: { turn: { id: "turn" } } });
  const event = (method: string, details: Record<string, unknown>) =>
    session.parse({
      method,
      params: { threadId: "thread", turnId: "turn", ...details },
    });
  const text = (itemId: string, delta: string) =>
    event("item/agentMessage/delta", { itemId, delta });
  const complete = (id: string, text: string) =>
    event("item/completed", { item: { type: "agentMessage", id, text } });
  assert.deepEqual(
    event("item/agentMessage/delta", {
      threadId: "other",
      itemId: "t",
      delta: "private",
    }),
    [],
  );
  assert.deepEqual(
    event("item/agentMessage/delta", {
      turnId: "other",
      itemId: "t",
      delta: "private",
    }),
    [],
  );
  assert.deepEqual(
    event("item/reasoning/textDelta", { itemId: "t", delta: "private" }),
    [],
  );
  assert.deepEqual(text("t", "茶"), [{ kind: "text_delta", text: "茶" }]);
  assert.equal(session.done, false);
  assert.deepEqual(text("t", "单"), [{ kind: "text_delta", text: "单" }]);
  assert.deepEqual(complete("t", "茶单首页"), [
    { kind: "text_delta", text: "首页" },
  ]);
  assert.deepEqual(complete("t", "茶单首页"), []);
  assert.deepEqual(text("t", "late"), []);
  assert.deepEqual(complete("t2", "茶单首页"), [
    { kind: "text_delta", text: "茶单首页" },
  ]);
  assert.deepEqual(
    event("turn/completed", { turn: { id: "turn", status: "completed" } }),
    [{ kind: "done" }],
  );
  assert.deepEqual(text("t3", "late"), []);
});

test("CLI terminal failures remain failures even after some answer text", () => {
  const { session } = begin();
  session.parse({ id: 2, result: sandbox });
  session.parse({ id: 3, result: { turn: { id: "turn" } } });
  const params = { threadId: "thread", turnId: "turn" };
  session.parse({
    method: "item/agentMessage/delta",
    params: { ...params, itemId: "m", delta: "draft" },
  });
  assert.throws(
    () =>
      session.parse({
        method: "turn/completed",
        params: {
          ...params,
          turn: {
            id: "turn",
            status: "failed",
            error: { message: "service failed" },
          },
        },
      }),
    /service failed/,
  );
  assert.equal(session.done, false);
});

test("Claude-compatible streams omit raw tool inputs, commit a single block only once and keep repeated replies in distinct messages", () => {
  for (const cli of ["claude", "dsh"] as const) {
    const parser = managedTextStream(cli, (line) =>
      parseManagedCliNdjsonLine(cli, line),
    );
    const parse = (value: unknown) => parser(JSON.stringify(value));
    const stream = (ev: unknown) => parse({ type: "stream_event", event: ev });
    for (const id of ["msgA", "msgB"]) {
      stream({ type: "message_start", message: { id } });
      assert.deepEqual(
        stream({
          type: "content_block_delta",
          index: 0,
          delta: { type: "input_json_delta", partial_json: "sensitive" },
        }),
        [],
      );
      assert.deepEqual(
        stream({
          type: "content_block_delta",
          index: 0,
          delta: { type: "thinking_delta", thinking: "sensitive" },
        }),
        [],
      );
      assert.deepEqual(
        stream({
          type: "content_block_delta",
          index: 1,
          delta: { type: "text_delta", text: "画" },
        }),
        [{ kind: "text_delta", text: "画" }],
      );
      assert.deepEqual(
        stream({
          type: "content_block_delta",
          index: 1,
          delta: { type: "text_delta", text: "板" },
        }),
        [{ kind: "text_delta", text: "板" }],
      );
      assert.deepEqual(
        parse({
          type: "assistant",
          message: { id, content: [{ type: "text", text: "画板" }] },
        }),
        [],
      );
    }
    assert.deepEqual(
      parse({ type: "result", subtype: "success", result: "画板" }),
      [{ kind: "done", finalText: "画板" }],
    );
  }
});

test("OpenCode public blocks and older Codex item snapshots only append the unseen suffix", () => {
  const open = managedTextStream("opencode", (line) =>
    parseManagedCliNdjsonLine("opencode", line),
  );
  const row = (value: unknown) => open(JSON.stringify(value));
  const delta = (id: string) =>
    row({
      type: "message.part.delta",
      properties: { partID: id, field: "text", delta: "abc" },
    });
  row({
    type: "message.part.updated",
    properties: { part: { type: "reasoning", id: "private" } },
  });
  assert.deepEqual(delta("private"), []);
  row({
    type: "message.part.updated",
    properties: { part: { type: "text", id: "public" } },
  });
  assert.deepEqual(delta("public"), [{ kind: "text_delta", text: "abc" }]);
  assert.deepEqual(
    row({ type: "text", part: { id: "public", text: "abcd" } }),
    [{ kind: "text_delta", text: "d" }],
  );
  const legacy = managedTextStream("codex", (line) =>
    parseManagedCliNdjsonLine("codex", line),
  );
  const item = (type: string, text: string) =>
    legacy(
      JSON.stringify({ type, item: { id: "m", type: "agent_message", text } }),
    );
  assert.deepEqual(item("item.updated", "初稿"), [
    { kind: "text_delta", text: "初稿" },
  ]);
  assert.deepEqual(item("item.completed", "初稿"), []);
});

test("a token split across chunks never materializes in the public stream", () => {
  const seen: string[] = [];
  const safe = safeCliText("a123456789", (e) => {
    if (e.kind === "text_delta") seen.push(e.text);
  });
  for (const text of ["开头a12", "345", "6789。", "a"])
    safe.push({ kind: "text_delta", text });
  safe.flush();
  assert.equal(seen.join(""), "开头[redacted]。a");
});

async function script(t: TestContext, body: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "forma-stream-tests-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, "stub");
  await writeFile(file, "#!" + process.execPath + "\n" + body, { mode: 0o700 });
  return file;
}

function stubOptions(file: string) {
  return {
    cliId: "codex" as const,
    codexTransport: "app-server" as const,
    executablePath: file,
    mcpBaseUrl: "http://127.0.0.1:3211",
    registry: new HarnessMcpSessionRegistry(),
    executor: {
      listTools: () => [],
      async executeTool() {
        throw Error("unexpected MCP call");
      },
    },
    runId: "test",
    prompt: "private brief",
    systemPrompt: "",
    signal: AbortSignal.timeout(10000),
    onEvent: () => {},
  };
}

test("unsupported startup retries once before submission with a fresh bearer, isolated directory and read-only exec", async (t) => {
  const file = await script(
    t,
    `
    const emit=data=>console.log(JSON.stringify(data));
    if(process.argv[2]==='app-server'){
      console.error("unrecognized subcommand 'app-server'");
      process.exitCode=1;
    } else {
      const assert=require("node:assert/strict");
      assert.equal(process.argv[2],"exec");
      assert.ok(process.argv.includes("read-only") && process.argv.includes("--ephemeral"));
      require('node:stream/consumers').text(process.stdin).then(prompt=>{
        assert.equal(prompt,'private brief');
        emit({type:'item.completed',item:{type:'agent_message',id:'a',text:'compat'}});
        emit({type:'turn.completed'});
      });
    }`,
  );
  const opts = stubOptions(file);
  const starts: { token: string; cwd: string }[] = [];
  const result = await runManagedCliHarness({
    ...opts,
    spawnImpl(command, args, options) {
      const prior = starts.at(-1);
      if (prior)
        assert.equal(opts.registry.resolve("Bearer " + prior.token), undefined);
      starts.push({
        token: options.env!.FORMA_HARNESS_TOKEN!,
        cwd: String(options.cwd),
      });
      return spawn(command, args, options);
    },
  });
  assert.equal(result.reply, "compat");
  assert.equal(starts.length, 2);
  assert.notEqual(starts[0].token, starts[1].token);
  assert.notEqual(starts[0].cwd, starts[1].cwd);
  assert.equal(opts.registry.resolve("Bearer " + starts[1].token), undefined);
});

test("no retry and no false completion if Codex exits after receiving the prompt", async (t) => {
  const file = await script(
    t,
    `
    const emit=data=>console.log(JSON.stringify(data));
    require("node:readline").createInterface({input:process.stdin}).on("line",line=>{
      const {id,method}=JSON.parse(line);
      if(method==="initialize")emit({id,result:{}});
      if(method==="thread/start")emit({id,result:{thread:{id:"thread",ephemeral:true},cwd:process.cwd(),approvalPolicy:"never",sandbox:{type:"readOnly",networkAccess:false}}});
      if(method==="turn/start"){
        emit({id,result:{turn:{id:"turn"}}});
        emit({method:"item/agentMessage/delta",params:{threadId:"thread",turnId:"turn",itemId:"answer",delta:"partial"}});
        console.error("unexpected argument after dispatch");
        process.exit(0);
      }
    });`,
  );
  let attempts = 0;
  await assert.rejects(
    runManagedCliHarness({
      ...stubOptions(file),
      spawnImpl(command, args, options) {
        attempts++;
        return spawn(command, args, options);
      },
    }),
    /未确认本轮完成/,
  );
  assert.equal(attempts, 1);
});

test("Claude emits a public fragment before its blocked provider is allowed to send the completed item", async (t) => {
  const file = await script(
    t,
    `
    const fs=require("node:fs");
    require("node:assert/strict").ok(process.argv.includes("--include-partial-messages"));
    const emit=data=>console.log(JSON.stringify(data));
    emit({type:"stream_event",event:{type:"message_start",message:{id:"m"}}});
    emit({type:"stream_event",event:{type:"content_block_delta",index:0,delta:{type:"text_delta",text:"首页"}}});
    const timer=setInterval(()=>{
      if(!fs.existsSync(__filename+".go"))return;
      clearInterval(timer);
      emit({type:"assistant",message:{id:"m",content:[{type:"text",text:"首页完成"}]}});
      emit({type:"result",subtype:"success",result:"首页完成"});
    },10);`,
  );
  const parts: string[] = [];
  const result = await runManagedCliHarness({
    ...stubOptions(file),
    cliId: "claude",
    onEvent(event) {
      if (event.type !== "text_delta") return;
      parts.push(event.delta);
      if (event.delta === "首页") void writeFile(file + ".go", "");
    },
  });
  assert.deepEqual(parts, ["首页", "完成"]);
  assert.equal(result.reply, "首页完成");
});

test("Codex streams commentary and the answer but only commits its explicit final answer", () => {
  const { session } = begin();
  session.parse({ id: 2, result: sandbox });
  session.parse({ id: 3, result: { turn: { id: "turn" } } });
  const item = (phase: string, text: string) =>
    session.parse({
      method: "item/completed",
      params: {
        threadId: "thread",
        turnId: "turn",
        item: { id: phase, type: "agentMessage", phase, text },
      },
    });
  assert.deepEqual(item("commentary", "先画顶部。"), [
    { kind: "text_delta", text: "先画顶部。" },
  ]);
  assert.deepEqual(item("final_answer", "画好茶单。"), [
    { kind: "text_delta", text: "画好茶单。" },
  ]);
  assert.deepEqual(
    session.parse({
      method: "turn/completed",
      params: { threadId: "thread", turn: { id: "turn", status: "completed" } },
    }),
    [{ kind: "done", finalText: "画好茶单。" }],
  );
});

test("legacy exec rejects an uncommitted item even on a clean exit", async (t) => {
  const file = await script(
    t,
    `
    console.log(JSON.stringify({type:"item.updated",item:{type:"agent_message",id:"draft",text:"partial"}}));
  `,
  );
  await assert.rejects(
    runManagedCliHarness({ ...stubOptions(file), codexTransport: "exec" }),
    /未确认本轮完成/,
  );
});

test("Codex resolves an unavailable inherited first-party model before sending a prompt, without retries", () => {
  for (const mode of [
    "missing",
    "present",
    "partial",
    "error",
    "custom",
    "explicit",
  ]) {
    const sent: Record<string, unknown>[] = [];
    const notices: string[] = [];
    const session = codexStdioSession({
      cwd: "/run",
      prompt: "private",
      send: (row) => sent.push(row),
      onModelFallback: (model) => notices.push(model),
      model: mode === "explicit" ? "gpt-explicit" : undefined,
    });
    session.start();
    session.parse({ id: 1, result: {} });
    session.parse({
      id: 2,
      result: {
        ...sandbox,
        model: "gpt-local",
        modelProvider: mode === "custom" ? "custom" : "openai",
      },
    });
    if (mode !== "custom" && mode !== "explicit") {
      assert.equal(sent.at(-1)?.method, "model/list");
      assert.ok(!session.dispatched);
      assert.ok(!JSON.stringify(sent).includes("private"));
      const response =
        mode === "error"
          ? { id: 4, error: { code: -32601 } }
          : {
              id: 4,
              result: {
                nextCursor: mode === "partial" ? "next" : null,
                data: [
                  { model: "gpt-default", isDefault: true },
                  ...(mode === "present" ? [{ model: "gpt-local" }] : []),
                ],
              },
            };
      session.parse(response);
      session.parse(response);
    }
    assert.equal(sent.filter((r) => r.method === "turn/start").length, 1);
    assert.equal(
      (sent.at(-1)?.params as { model?: string }).model,
      mode === "missing" ? "gpt-default" : undefined,
    );
    assert.deepEqual(notices, mode === "missing" ? ["gpt-default"] : []);
  }
});

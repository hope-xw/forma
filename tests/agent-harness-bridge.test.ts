import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, request, type IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { duplexPair } from "node:stream";
import test from "node:test";
import { HarnessBridgeHub } from "../server/agent-bridge";
import { AgentConfigStore } from "../server/agent-config-store";
import { createAgentRequestHandler } from "../server/agent-http";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { FormaToolExecutor } from "../src/agent/forma-tools";
import { runHarnessDesignChat } from "../src/agent/harness";
import { HarnessCanvasToolExecutor } from "../src/agent/harness/canvas-tools";
import { runDeterministicArtboardQa } from "../src/agent/qa/deterministic-qa";
import { compactConversationIfNeeded } from "../src/agent/harness/context-manager";
import type {
  ClientBridgeDispatcher,
  CompileHtmlSectionBridgeResult,
  HarnessChatContext,
  HarnessStreamEvent,
} from "../src/agent/harness/types";
import { ProgressiveSkillLoader } from "../src/agent/harness/skill-loader";
import { transact } from "../src/domain/commands";
import { createNode } from "../src/domain/document";
import { createLibraryFromSelection } from "../src/domain/library";
import { createStarter } from "../src/domain/seed";
import {
  clearInMemoryAgentSessionsForTest,
  createEmptyAgentSession,
  getAgentSession,
  saveAgentSession,
} from "../src/infrastructure/agent-session-store";

const capabilities = inferModelCapabilities("openai", "openai-chat", "gpt-4.1");
const signal = new AbortController().signal;
const shot = {
  artboardId: "phone",
  name: "Phone",
  width: 393,
  height: 852,
  dataUrl: "data:image/png;base64,AAAA",
};
const dimensions = { name: "淘宝首页", width: 393, height: 852 };
function context(): HarnessChatContext {
  const root = createNode("frame");
  root.id = "phone";
  root.name = "iPhone 16";
  Object.assign(root.style, { width: 393, height: 852, x: 140, y: 80 });
  return {
    document: { ...createStarter(), nodes: [root] },
    selection: null,
    prompt: "设计淘宝首页",
    runId: "run",
  };
}
function execute(ctx = context(), bridge?: ClientBridgeDispatcher) {
  const events: HarnessStreamEvent[] = [];
  const executor = new HarnessCanvasToolExecutor(ctx, {
    capabilities,
    bridge,
    allowNetworkMedia: false,
    onEvent: (e) => events.push(e),
  });
  const call = (name: string, args: unknown) =>
    executor.executeTool(
      { id: "call", name, arguments: JSON.stringify(args) },
      1,
      signal,
    );
  return { executor, events, call };
}
function sectionResult(artboardId = "phone"): CompileHtmlSectionBridgeResult {
  const node = createNode("frame", artboardId);
  node.name = "搜索区";
  node.style.height = 144;
  node.style.width = 393;
  return {
    sectionNodeId: node.id,
    createdNodeIds: [node.id],
    nodeCount: 1,
    artboardHeight: 852,
    artboardWidth: 393,
    measuredWidth: 393,
    measuredHeight: 144,
    usedHeight: 160,
    remainingHeight: 692,
    componentsInserted: 0,
    tokensBound: 0,
    layoutWarnings: [],
    appliedOperations: [{ type: "create", node }],
  };
}
test("bridge authenticates individual calls, handles malformed results, cancellation, timeout and run reuse", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hub = new HarnessBridgeHub();
  let callId = "";
  const run = hub.registerRun("run", (req) => {
    callId = req.callId;
  });
  assert.match(run.bridgeToken, /^[0-9a-f]{64}$/);
  assert.throws(() => hub.registerRun("run"));
  const capture = (s = signal) =>
    run.dispatcher.requestCaptureScreenshot({ artboardId: "phone" }, s);
  const pending = capture();
  const submit = (token: string, id = callId, data: unknown = shot) =>
    hub.submitResult(token, { callId: id, runId: "run", ok: true, data });
  for (const token of ["", "a".repeat(64)])
    assert.deepEqual(submit(token), {
      ok: false,
      status: 403,
      error: "画布桥接凭据无效",
    });
  assert.equal(
    (submit(run.bridgeToken, "absent") as { status: number }).status,
    404,
  );
  assert.equal(
    (submit(run.bridgeToken, callId, {}) as { status: number }).status,
    400,
  );
  assert.deepEqual(submit(run.bridgeToken), { ok: true });
  assert.deepEqual(await pending, shot);
  assert.equal((submit(run.bridgeToken) as { status: number }).status, 404);
  const controller = new AbortController();
  const aborted = capture(controller.signal);
  controller.abort();
  await assert.rejects(aborted, { name: "AbortError" });
  const timed = capture();
  t.mock.timers.tick(25000);
  await assert.rejects(timed, /超时/);
  const clean = capture();
  run.cleanup();
  await assert.rejects(clean, /结束/);
  const next = hub.registerRun("run", () => {});
  run.cleanup();
  assert.notEqual(next.bridgeToken, run.bridgeToken);
  await assert.rejects(capture(), /未连接/);
  assert.equal((submit(next.bridgeToken) as { status: number }).status, 404);
  next.cleanup();
});

test("create reuses only eligible empty frames and positions new artboards outside occupied bounds", async () => {
  const ctx = context();
  const { executor, events, call } = execute(ctx);
  const overview = await call("get_canvas_overview", {});
  assert.deepEqual(overview.result.emptyArtboards, [
    { id: "phone", name: "iPhone 16", width: 393, height: 852, x: 140, y: 80 },
  ]);
  const created = await call("create_artboard", {
    ...dimensions,
    estimatedSections: 3,
  });
  assert.deepEqual(created.result, {
    ok: true,
    artboardId: "phone",
    reused: true,
    width: 393,
    height: 852,
    x: 140,
    y: 80,
    remainingHeight: 852,
  });
  assert.equal(executor.workingDocument.nodes[0].name, dimensions.name);
  assert.equal(ctx.document.nodes[0].name, "iPhone 16");
  assert.deepEqual(
    events.map((e) => e.type),
    ["canvas_op", "working_state"],
  );
  ctx.document.nodes.push(createNode("text", "phone"));
  const occupied = await execute(ctx).call("create_artboard", {
    ...dimensions,
    reuseArtboardId: "phone",
  });
  assert.equal(occupied.result.reused, false);
  assert.ok(Number(occupied.result.x) >= 140 + 393);
  assert.equal(
    (
      await execute({ ...context(), explorationCount: 3 }).call(
        "create_artboard",
        dimensions,
      )
    ).result.reused,
    false,
  );
  assert.equal(
    (
      await execute({ ...context(), explorationCount: 3 }).call(
        "create_artboard",
        { ...dimensions, reuseArtboardId: "phone" },
      )
    ).result.reused,
    true,
  );
});

test("server HTML drafts and sections sanitize without replacing the host document", async (t) => {
  const ctx = context();
  const draft = new FormaToolExecutor(ctx);
  const { call, executor } = execute(ctx);
  const html = '<p onclick="bad()">保留文字</p><script>bad()</script>';
  // Checking the descriptor only after each call misses temporary replacements.
  const define = t.mock.method(Object, "defineProperty");
  const proposal = await draft.executeAsync(
    "propose_html_design",
    { ...dimensions, reply: "完成", html },
    { allowNetworkMedia: false },
  );
  const section = await call("append_html_section", {
    artboardId: "phone",
    sectionName: "正文",
    html,
  });
  assert.equal(proposal.ok, true, JSON.stringify(proposal));
  assert.equal(section.ok, true, section.error);
  for (const output of [
    draft.latestHtmlDraft,
    executor.latestLegacyHtmlDraft,
  ]) {
    assert.ok(output);
    assert.match(output.html, /保留文字/);
    assert.doesNotMatch(output.html, /onclick|<script/i);
  }
  assert.equal(
    define.mock.calls.some(
      ({ arguments: [target, key] }) =>
        target === globalThis && key === "document",
    ),
    false,
  );
});

test("HTML bridge sanitizes and localizes each section and replays browser operations without duplicate canvas events", async () => {
  const ctx = context();
  const res = sectionResult();
  const { executor, events, call } = execute(ctx, {
    async requestCompileHtmlSection(payload) {
      assert.match(payload.html, /<svg/);
      assert.doesNotMatch(payload.html, /onclick|<script/i);
      assert.doesNotMatch(payload.css ?? "", /@import/);
      return res;
    },
    async requestCaptureScreenshot() {
      return shot;
    },
  });
  const args = {
    artboardId: "phone",
    sectionName: "搜索区",
    html: '<script>throw 1</script><i data-icon="search" onclick="f()"></i>',
    css: '@import "x"; .box { padding: 4px; }',
  };
  const success = await call("append_html_section", args);
  assert.equal(success.ok, true, success.error);
  assert.equal(success.result.remainingHeight, 692);
  assert.equal(success.result.measuredHeight, 144);
  assert.deepEqual(
    executor.workingDocument,
    transact(ctx.document, {
      baseRevision: 0,
      operations: res.appliedOperations,
    }),
  );
  assert.equal(executor.nodeLedger.at(-1)?.nodeId, res.sectionNodeId);
  assert.deepEqual(
    events.map((e) => e.type),
    ["working_state", "canvas_op", "working_state"],
  );
  assert.ok(
    events.some(
      (e) =>
        e.type === "working_state" && e.state.activeArtboardUsedHeight === 160,
    ),
  );
  const screenshot = await call("capture_screenshot", { artboardId: "phone" });
  assert.equal(screenshot.imageAttachment?.dataUrl, shot.dataUrl);
  assert.ok(!JSON.stringify(screenshot.result).includes(shot.dataUrl));
  assert.equal(
    (
      await call("append_html_section", {
        ...args,
        html: '<div data-forma-component="missing"/>',
      })
    ).ok,
    false,
  );
  assert.equal(executor.completedSections, 1);
});

test("headless sections accumulate independently per board and replacement preserves order", async () => {
  const { call, executor } = execute();
  await call("create_artboard", dimensions);
  const append = (name: string, replaceNodeId?: string) =>
    call("append_html_section", {
      artboardId: "phone",
      sectionName: name,
      html: "<p>" + name + "</p>",
      replaceNodeId,
    });
  const first = await append("first");
  await append("second");
  const updated = await append(
    "replacement",
    String(first.result.sectionNodeId),
  );
  assert.equal(updated.ok, true, updated.error);
  assert.match(
    executor.latestLegacyHtmlDraft!.html,
    /replacement[\s\S]*second/,
  );
  assert.doesNotMatch(executor.latestLegacyHtmlDraft!.html, /first/);
  assert.deepEqual(
    executor.workingDocument.nodes
      .filter((n) => n.parentId === "phone")
      .map((n) => n.name),
    ["replacement", "second"],
  );
  assert.equal(
    (await call("capture_screenshot", { artboardId: "phone" })).error,
    "当前无活跃画布桥接，请使用 inspect_layout 检查布局",
  );
});

test("mutations enforce the 25-edit limit, selection, locks and component structure atomically", async () => {
  const ctx = context(),
    text = createNode("text", "phone"),
    other = createNode("text", "phone");
  ctx.document.nodes.push(text, other);
  ctx.selection = text.id;
  const { call, executor } = execute(ctx);
  const edit = { op: "update", id: text.id, patch: { text: "已更新" } };
  for (const op of ["add", "insert", "delete"]) {
    const reply = await call("mutate_nodes", {
      edits: [edit, { op, id: text.id }],
    });
    assert.equal(reply.ok, false);
    assert.match(
      reply.error!,
      op === "delete" ? /op:"remove",id/ : /op:"create",parentId,node/,
    );
    assert.equal(executor.workingDocument.revision, 0);
  }
  assert.equal(
    (await call("mutate_nodes", { edits: Array(26).fill(edit) })).ok,
    false,
  );
  assert.equal(
    (await call("mutate_nodes", { edits: [edit, { ...edit, id: other.id }] }))
      .ok,
    false,
  );
  assert.equal(executor.workingDocument.revision, 0);
  assert.equal((await call("create_artboard", dimensions)).ok, false);
  const valid = await call("mutate_nodes", { edits: [edit] });
  assert.equal(valid.ok, true, valid.error);
  assert.equal(
    executor.workingDocument.nodes.find((n) => n.id === text.id)?.text,
    "已更新",
  );
  assert.equal(executor.nodeLedger.at(-1)?.nodeId, text.id);
  ctx.document.nodes[1].locked = true;
  assert.equal(
    (await execute(ctx).call("mutate_nodes", { edits: [edit] })).ok,
    false,
  );
  ctx.document.nodes[1].locked = false;
  const lib = createLibraryFromSelection(ctx.document, "phone", "购物卡片");
  const component = lib.components[0];
  const doc = transact(
    { ...ctx.document, libraries: { [lib.id]: lib } },
    {
      baseRevision: 0,
      operations: [
        {
          type: "insertComponent",
          libraryId: lib.id,
          componentId: component.id,
          variantId: component.variants[0].id,
          parentId: null,
          position: { x: 900, y: 100 },
        },
      ],
    },
  );
  const instance = doc.nodes.find((n) => n.instance)!;
  const child = doc.nodes.find((n) => n.parentId === instance.id)!;
  const protectedRun = execute({ ...ctx, document: doc, selection: null });
  const protectedEdit = await protectedRun.call("mutate_nodes", {
    edits: [{ op: "remove", id: child.id }],
  });
  assert.equal(protectedEdit.ok, false);
  assert.equal(protectedRun.executor.workingDocument.revision, doc.revision);
});

test("poster lint samples foreground paint and still reports hidden labels and colliding controls", async () => {
  const ctx = context();
  const root = ctx.document.nodes[0];
  root.style.fill = "#162d40";
  const shape = (name: string, fill: string) => {
    const n = createNode("frame", root.id);
    n.name = name;
    Object.assign(n.style, {
      absolutePosition: true,
      x: 0,
      y: 0,
      width: 342,
      height: 284,
      radius: 0,
      fill,
    });
    return n;
  };
  const sky = shape("暖色天空", "#e7bb8d");
  const coast = shape("深蓝海岸", "#162d40");
  coast.style.clipPolygon = "polygon(0 54%,100% 80%,100% 100%,0 100%)";
  const label = createNode("text", root.id);
  label.text = "本周放映";
  Object.assign(label.style, {
    absolutePosition: true,
    x: 16,
    y: 16,
    width: 75,
    height: 21,
    fontSize: 11,
    color: "#162d40",
  });
  const issues = async (...items: (typeof label)[]) => {
    const document = { ...ctx.document, nodes: [root, ...items] };
    const lint = await execute({ ...ctx, document }).call("inspect_layout", {
      rootId: root.id,
    });
    const qa = runDeterministicArtboardQa(document, root.id);
    return {
      lint: JSON.stringify(lint.result.issues),
      low: qa.issues.some(
        (i) => i.code === "low_contrast" && i.nodeId === label.id,
      ),
    };
  };
  const poster = await issues(sky, coast, label);
  assert.doesNotMatch(poster.lint, /low-contrast|overlap/);
  assert.equal(poster.low, false);
  label.style.y = 230;
  const dark = await issues(sky, coast, label);
  assert.match(dark.lint, /low-contrast/);
  assert.equal(dark.low, true);
  assert.match((await issues(sky, label, coast)).lint, /overlap/);
  label.style.y = 16;
  const action = createNode("button", root.id);
  Object.assign(action.style, {
    absolutePosition: true,
    x: 16,
    y: 16,
    width: 140,
    height: 40,
  });
  assert.match((await issues(sky, coast, action)).lint, /overlap/);
  sky.interaction = { trigger: "click", actions: [{ kind: "back" }] };
  assert.match((await issues(sky, coast, label)).lint, /overlap/);
});

test("layout inspection reports contrast, empty copy and measured bottom overflow, including on finish", async () => {
  const ctx = context();
  const { call, executor, events } = execute(ctx);
  await call("create_artboard", { ...dimensions, layout: "free" });
  const label = createNode("text", "phone"),
    empty = createNode("text", "phone");
  Object.assign(label.style, {
    x: 8,
    y: 830,
    width: 140,
    height: 80,
    color: "#eeeeee",
  });
  empty.text = "";
  const mutate = await call("mutate_nodes", {
    edits: [{ op: "update", id: "phone", patch: { name: "测试" } }],
  });
  assert.equal(mutate.ok, true, mutate.error);
  const lintCtx = {
    ...ctx,
    document: {
      ...executor.workingDocument,
      nodes: [...executor.workingDocument.nodes, label, empty],
    },
  };
  const lintRun = execute(lintCtx);
  const start = await lintRun.call("append_html_section", {
    artboardId: "phone",
    sectionName: "footer",
    html: "footer",
  });
  assert.equal(start.ok, true, start.error);
  const lint = await lintRun.call("inspect_layout", { rootId: "phone" });
  for (const kind of [
    "bottom-overflow",
    "out-of-bounds",
    "low-contrast",
    "empty-text",
  ])
    assert.match(JSON.stringify(lint.result.issues), new RegExp(kind));
  assert.ok(Number(lint.result.remainingHeight) < 0);
  const finished = await lintRun.call("finish_artboard", {
    artboardId: "phone",
  });
  assert.equal(finished.result.remainingIssuesCount, lint.result.total);
  assert.deepEqual(lintRun.executor.getActiveArtboardIds(), []);
  assert.ok(
    events.some(
      (e) =>
        e.type === "working_state" &&
        e.state.activeArtboardIds.includes("phone"),
    ),
  );
});

test("tokens, prototype wiring and progressive skill disclosure use native contracts", async () => {
  const { executor, call } = execute();
  const tokens = await call("set_design_tokens", {
    tokens: {
      brand: { type: "color", value: "#abc123" },
      gutter: { type: "spacing", value: 16 },
    },
    designDirectionMarkdown: "# Brand",
  });
  assert.equal(tokens.ok, true, tokens.error);
  assert.equal(executor.workingDocument.tokens.brand.value, "#abc123");
  assert.equal(
    executor.workingDocument.designSystem?.variables.gutter.values.default,
    16,
  );
  assert.equal(executor.workingDocument.designDirection?.markdown, "# Brand");
  const other = await call("create_artboard", { ...dimensions, width: 980 });
  assert.equal(
    (
      await call("wire_prototype", {
        links: [{ sourceNodeId: "phone", targetArtboardId: "missing" }],
      })
    ).ok,
    false,
  );
  const wired = await call("wire_prototype", {
    links: [
      {
        sourceNodeId: "phone",
        targetArtboardId: other.result.artboardId,
        transition: { type: "slide-in", direction: "up" },
      },
    ],
  });
  assert.equal(wired.ok, true, wired.error);
  assert.deepEqual(executor.workingDocument.nodes[0].interaction?.actions, [
    {
      kind: "navigate",
      target: other.result.artboardId,
      transition: { type: "slide-in", direction: "top" },
    },
  ]);
  const entry = {
    id: "brand",
    name: "Brand",
    description: "brand",
    source: "workspace" as const,
  };
  const skills = new ProgressiveSkillLoader(
    {
      listEnabledSkills: () => [entry],
      activateSkill: () => ({
        ...entry,
        instructions: "Brand rules",
        resources: ["references/brand.md"],
        hasScripts: false,
      }),
      searchSkillResources: () => ({
        searchedFiles: 1,
        matches: [
          {
            path: "references/brand.md",
            score: 1,
            location: "1",
            excerpt: "green",
          },
        ],
      }),
      readSkillResource: () => ({
        path: "references/brand.md",
        content: "Use green",
      }),
    },
    { prompt: "Brand" },
  );
  const events: HarnessStreamEvent[] = [];
  const skilled = new HarnessCanvasToolExecutor(
    context(),
    { capabilities, onEvent: (e) => events.push(e) },
    skills,
  );
  for (const [name, args] of [
    ["search_skill_resources", { name: "brand", query: "green" }],
    ["activate_skill", { name: "brand" }],
    ["read_skill_resource", { name: "brand", path: "references/brand.md" }],
  ] as const) {
    const result = await skilled.executeTool(
      { id: name, name, arguments: JSON.stringify(args) },
      1,
      signal,
    );
    assert.equal(result.ok, true, result.error);
  }
  assert.deepEqual(
    events.flatMap((e) => (e.type === "skill_activated" ? [e.tier] : [])),
    [2, 3, 3],
  );
});

test(
  "chat SSE and authenticated tool-result HTTP round trip finish with a synchronized canvas",
  { timeout: 10000 },
  async (t) => {
    const configDir = mkdtempSync(path.join(tmpdir(), "forma-harness-"));
    t.after(() => rmSync(configDir, { recursive: true, force: true }));
    const store = new AgentConfigStore({ configDir, env: {} });
    let turn = 0;
    const ctx = context();
    const compile = sectionResult();
    const fetchImpl: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const tool = (name: string, args: unknown) => [
        {
          index: 0,
          id: "tool-" + turn,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        },
      ];
      let delta;
      switch (++turn) {
        case 1:
          assert.ok(
            body.tools.some(
              (d: { function: { name: string } }) =>
                d.function.name === "create_artboard",
            ),
          );
          delta = {
            reasoning_content: "先复用空画板",
            tool_calls: tool("create_artboard", dimensions),
          };
          break;
        case 2:
          assert.equal(
            JSON.parse(body.messages.at(-1).content).artboardId,
            "phone",
          );
          delta = {
            tool_calls: tool("append_html_section", {
              artboardId: "phone",
              sectionName: "搜索",
              html: "<div>搜索</div>",
            }),
          };
          break;
        case 3:
          assert.equal(
            JSON.parse(body.messages.at(-1).content).remainingHeight,
            692,
          );
          delta = { content: "已完成首页搜索区。" };
          break;
        default:
          assert.fail("Unexpected model turn");
      }
      return new Response(
        "data: " +
          JSON.stringify({ choices: [{ delta }] }) +
          "\n\ndata: [DONE]\n\n",
        { headers: { "content-type": "text/event-stream" } },
      );
    };
    const server = createServer(
      createAgentRequestHandler({
        configDir,
        workspaceDir: configDir,
        store,
        env: {},
        fetchImpl,
      }),
    );
    // Real HTTP parsers over a duplex pair work even when the OS forbids listening on a port.
    const post = (
      route: string,
      body: unknown,
      headers: Record<string, string> = {},
      remote = "127.0.0.1",
    ) =>
      new Promise<IncomingMessage>((resolve, reject) => {
        const req = request(
          {
            path: "/api/agent/" + route,
            method: "POST",
            headers: {
              host: "127.0.0.1",
              origin: "forma://app",
              "content-type": "application/json",
              connection: "close",
              ...headers,
            },
            createConnection() {
              const [client, peer] = duplexPair();
              Object.defineProperty(peer, "remoteAddress", { value: remote });
              server.emit("connection", peer);
              return client;
            },
          },
          resolve,
        );
        req.on("error", reject);
        req.end(JSON.stringify(body));
      });
    const status = async (res: IncomingMessage) => {
      for await (const _chunk of res) {
        /* drain */
      }
      return res.statusCode;
    };
    const chat = {
      ...ctx,
      bridgeRunId: "http-run",
      harnessMode: true,
      supportsClientBridge: true,
      sessionId: "session",
    };
    const sse = { accept: "text/event-stream" };
    assert.equal(await status(await post("chat", chat, sse)), 503);
    assert.equal(turn, 0);
    store.createProfile({
      providerId: "openai",
      providerName: "Mock",
      apiKey: "stub-key",
      protocol: "openai-chat",
      baseUrl: "https://mock.invalid",
      selectedModel: "gpt-4.1",
      models: [],
      capabilities,
    });
    const response = await post("chat", chat, sse);
    assert.equal(response.statusCode, 200);
    const events: string[] = [];
    let bridgeToken = "";
    let final;
    for await (const line of createInterface({ input: response })) {
      if (line.startsWith("event: ")) events.push(line.slice(7));
      if (!line.startsWith("data: ")) continue;
      const data = JSON.parse(line.slice(6));
      if (data.type === "harness_init") {
        bridgeToken = data.bridgeToken;
        assert.match(bridgeToken, /^[0-9a-f]{64}$/);
        assert.equal(data.sessionId, "session");
        assert.equal(data.routeInfo.modelUsed, "gpt-4.1");
      }
      if (data.type === "bridge_request") {
        const { kind, callId, runId, payload } = data.request;
        assert.equal(kind, "compile_html_section");
        assert.equal(payload.artboardId, "phone");
        assert.equal(runId, "http-run");
        const submission = { runId, callId, ok: true, data: compile };
        const route = "harness/tool-result";
        const headers = { "x-forma-bridge-token": bridgeToken };
        assert.equal(await status(await post(route, submission)), 403);
        assert.equal(
          await status(
            await post(route, submission, { "x-forma-bridge-token": "wrong" }),
          ),
          403,
        );
        assert.equal(
          await status(
            await post(route, submission, {
              ...headers,
              origin: "https://untrusted.invalid",
            }),
          ),
          403,
        );
        assert.equal(
          await status(await post(route, submission, headers, "192.0.2.1")),
          403,
        );
        assert.equal(
          await status(
            await post(route, { ...submission, data: { bad: true } }, headers),
          ),
          400,
        );
        assert.equal(
          await status(
            await post(route, { ...submission, callId: "missing" }, headers),
          ),
          404,
        );
        assert.equal(await status(await post(route, submission, headers)), 200);
      }
      if (events.at(-1) === "result") final = data;
      if (events.at(-1) === "error") assert.fail(data.error);
    }
    const expected = [
      "harness_init",
      "thought_delta",
      "tool_start",
      "canvas_op",
      "bridge_request",
      "tool_result",
      "result",
    ];
    let cursor = -1;
    for (const name of expected) {
      cursor = events.indexOf(name, cursor + 1);
      assert.notEqual(cursor, -1, events.join(", "));
    }
    assert.equal(events[0], "harness_init");
    assert.equal(events.at(-1), "result");
    assert.equal(turn, 3);
    assert.equal(final.directApplied, true);
    assert.equal(final.nodeLedger.at(-1).nodeId, compile.sectionNodeId);
    assert.deepEqual(final.createdRootIds, ["phone"]);
    assert.equal(final.stoppedReason, "completed");
    assert.equal(
      await status(
        await post(
          "harness/tool-result",
          { runId: "http-run", callId: "stale", ok: false },
          { "x-forma-bridge-token": bridgeToken },
        ),
      ),
      404,
    );
  },
);

test("each section gets its own ten-image budget across consecutive bridge calls", async () => {
  let count = 0;
  const ctx = context();
  const { call } = execute(ctx, {
    async requestCompileHtmlSection(payload) {
      count++;
      assert.equal(payload.html.match(/data-forma-asset-id=/g)?.length, 10);
      assert.doesNotMatch(payload.html, /https?:\/\/invalid/);
      return sectionResult();
    },
    async requestCaptureScreenshot() {
      return shot;
    },
  });
  const html = Array.from(
    { length: 11 },
    (_, i) => '<img src="https://invalid.example/item-' + i + '.jpg" />',
  ).join("");
  for (const sectionName of ["促销", "商品"]) {
    const outcome = await call("append_html_section", {
      artboardId: "phone",
      sectionName,
      html,
    });
    assert.equal(outcome.ok, true, outcome.error);
  }
  assert.equal(count, 2);
});

test("native component insertion streams concrete IDs that match the server and support the next edit", async () => {
  const ctx = context();
  const componentRoot = createNode("frame"),
    child = createNode("text", componentRoot.id);
  const library = createLibraryFromSelection(
    { ...ctx.document, nodes: [componentRoot, child] },
    componentRoot.id,
    "标签",
  );
  ctx.document.libraries = { [library.id]: library };
  const component = library.components[0];
  const { executor, call, events } = execute(ctx);
  const inserted = await call("mutate_nodes", {
    edits: [
      {
        op: "insertComponent",
        parentId: "phone",
        componentId: component.id,
        libraryId: library.id,
        variantId: component.variants[0].id,
      },
    ],
  });
  assert.equal(inserted.ok, true, inserted.error);
  const event = events.find((e) => e.type === "canvas_op");
  assert.ok(event?.type === "canvas_op");
  const browser = transact(ctx.document, {
    baseRevision: ctx.document.revision,
    operations: event.operations,
  });
  assert.deepEqual(executor.workingDocument, browser);
  const text = browser.nodes.find((n) => n.type === "text")!;
  const follow = await call("mutate_nodes", {
    edits: [{ op: "update", id: text.id, patch: { text: "已编辑" } }],
  });
  assert.equal(follow.ok, true, follow.error);
});

test("headless chat returns an applicable combined draft and preserves structured conversation context", async () => {
  const ctx = context();
  ctx.document.designDirection = { markdown: "Editorial green" };
  ctx.mentions = [{ kind: "node", id: "phone", label: "Phone" }];
  ctx.history = [
    { role: "user", text: "上次的页面" },
    { role: "assistant", text: "先绘制首页" },
  ];
  ctx.attachments = [
    { name: "参考截图", dataUrl: shot.dataUrl, mimeType: "image/png" },
  ];
  let turn = 0;
  const response = await runHarnessDesignChat(ctx, {
    adapterConfig: {
      model: "gpt-4.1",
      apiKey: "fixture",
      providerId: "openai",
      capabilities,
      baseUrl: "https://mock.invalid",
    },
    providerName: "Mock",
    signal,
    allowNetworkMedia: false,
    fetchImpl: async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      const tool = (name: string, args: unknown) => ({
        id: "call" + turn,
        index: 0,
        type: "function",
        function: { name, arguments: JSON.stringify(args) },
      });
      let delta;
      switch (++turn) {
        case 1:
          assert.match(body.messages[0].content, /Editorial green/);
          assert.deepEqual(
            body.messages
              .slice(1, 3)
              .map((m: { role: string; content: string }) => [
                m.role,
                m.content,
              ]),
            [
              ["user", "上次的页面"],
              ["assistant", "先绘制首页"],
            ],
          );
          assert.match(JSON.stringify(body.messages.at(-1)), /@Phone/);
          assert.match(JSON.stringify(body.messages.at(-1)), /data:image\/png/);
          assert.ok(
            body.tools.some(
              (t: { function: { name: string } }) =>
                t.function.name === "propose_html_design",
            ),
          );
          delta = { tool_calls: [tool("create_artboard", dimensions)] };
          break;
        case 2:
          delta = {
            tool_calls: [
              tool("append_html_section", {
                artboardId: "phone",
                sectionName: "目录",
                html: "<p>内容</p>",
              }),
            ],
          };
          break;
        case 3:
          delta = { content: "已生成首页草稿。" };
          break;
        default:
          assert.fail("Unexpected model turn");
      }
      return new Response(
        "data: " +
          JSON.stringify({ choices: [{ delta }] }) +
          "\n\ndata: [DONE]\n\n",
        { headers: { "content-type": "text/event-stream" } },
      );
    },
  });
  assert.equal(response.directApplied, false);
  assert.equal(response.mode, "generate");
  assert.match(response.htmlDraft?.html ?? "", /内容/);
  assert.equal(response.nodeLedger?.at(-1)?.kind, "section");
  assert.equal(response.routeInfo?.modelUsed, "gpt-4.1");
});

test("review regressions: desktop bridge allowlist, selection scope, non-tool fallback, refMap, deterministic switchInstance, bounded compaction & concurrent session merge", async () => {
  // 1. Electron desktop protocol allows /api/agent/harness/tool-result and forwards x-forma-bridge-token
  const electronMain = readFileSync("electron/main.mjs", "utf8");
  assert.match(electronMain, /"x-forma-bridge-token"/);
  assert.match(electronMain, /harness\\\/tool-result/);

  // 2. Selected populated frame cannot hijack an unselected empty artboard via create_artboard
  const baseDoc = createStarter();
  const populated = baseDoc.nodes.find((n) => !n.parentId)!;
  const emptyOther = createNode("frame", null);
  emptyOther.id = "empty-other";
  emptyOther.name = "Unselected Empty";
  emptyOther.style = { ...emptyOther.style, width: 390, height: 844 };
  baseDoc.nodes.push(emptyOther);
  const scopedExec = new HarnessCanvasToolExecutor(
    {
      prompt: "修改选中画板",
      document: baseDoc,
      selection: populated.id,
      selectionCount: 1,
    },
    { capabilities },
  );
  const hijack = await scopedExec.executeTool(
    {
      id: "call-hijack",
      name: "create_artboard",
      arguments: JSON.stringify({
        name: "误改",
        width: 390,
        height: 844,
      }),
    },
    1,
    signal,
  );
  assert.equal(hijack.ok, false);
  assert.equal(
    scopedExec.workingDocument.nodes.find((n) => n.id === emptyOther.id)?.name,
    "Unselected Empty",
  );

  // 3. append_html_section forwards known artboardRefMap to client bridge
  const capturedPayloads: Array<Record<string, string> | undefined> = [];
  const doc = createStarter();
  doc.nodes = [];
  const bridgeExec = new HarnessCanvasToolExecutor(
    { prompt: "双屏流程", document: doc, selection: null },
    {
      capabilities,
      bridge: {
        async requestCompileHtmlSection(payload) {
          capturedPayloads.push(payload.artboardRefMap);
          const sec = createNode("frame", payload.artboardId);
          sec.name = payload.sectionName;
          return {
            sectionNodeId: sec.id,
            createdNodeIds: [sec.id],
            nodeCount: 1,
            measuredWidth: 390,
            measuredHeight: 120,
            artboardWidth: 390,
            artboardHeight: 844,
            usedHeight: 120,
            remainingHeight: 724,
            componentsInserted: 0,
            tokensBound: 0,
            layoutWarnings: [],
            appliedOperations: [{ type: "create", node: sec }],
          };
        },
        async requestCaptureScreenshot() {
          return shot;
        },
      },
    },
  );
  const b1 = await bridgeExec.executeTool(
    {
      id: "c1",
      name: "create_artboard",
      arguments: JSON.stringify({
        name: "列表页",
        width: 390,
        height: 844,
        refId: "list",
      }),
    },
    1,
    signal,
  );
  const b2 = await bridgeExec.executeTool(
    {
      id: "c2",
      name: "create_artboard",
      arguments: JSON.stringify({
        name: "详情页",
        width: 390,
        height: 844,
        refId: "detail",
      }),
    },
    1,
    signal,
  );
  await bridgeExec.executeTool(
    {
      id: "c3",
      name: "append_html_section",
      arguments: JSON.stringify({
        artboardId: String(b1.result.artboardId),
        sectionName: "商品卡片",
        html: '<button data-forma-nav="detail">查看详情</button>',
      }),
    },
    2,
    signal,
  );
  assert.equal(capturedPayloads[0]?.detail, String(b2.result.artboardId));
  assert.equal(capturedPayloads[0]?.list, String(b1.result.artboardId));

  // 4. Models with supportsTools: false fall back cleanly to structured generation
  const noToolsCaps = {
    ...inferModelCapabilities("openai", "openai-chat", "o1-mini"),
    supportsTools: false,
    supportsStreaming: false,
  };
  const fallbackRes = await runHarnessDesignChat(
    { prompt: "给我设计建议", document: createStarter(), selection: null },
    {
      adapterConfig: {
        providerId: "openai",
        baseUrl: "https://mock.invalid",
        apiKey: "stub",
        model: "o1-mini",
        capabilities: noToolsCaps,
      },
      providerName: "Mock",
      signal,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    mode: "answer",
                    reply: "已通过结构化单发路径回答。",
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
    },
  );
  assert.equal(fallbackRes.mode, "answer");
  assert.equal(fallbackRes.reply, "已通过结构化单发路径回答。");

  // 5. Compaction with 400 node-ledger entries stays strictly under server 32,000 char limit
  const hugeLedger = Array.from({ length: 400 }, (_, i) => ({
    nodeId: `node-${i}-abcdef0123456789`,
    name: `商品卡片区块_${i}_超长描述名称`,
    kind: "section" as const,
    parentId: "board-1",
    width: 390,
    height: 160,
    turnIndex: i,
    updatedAt: "2026-12-02T00:00:00.000Z",
  }));
  const compacted = await compactConversationIfNeeded({
    messages: [
      { role: "system", text: "sys" },
      ...Array.from({ length: 10 }, (_, i) => ({
        role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant",
        text: `第 ${i} 轮讨论`.repeat(20),
      })),
    ],
    maxContextTokens: 32_000,
    maxOutputTokens: 4_096,
    force: true,
    nodeLedger: hugeLedger,
  });
  assert.equal(compacted.compacted, true);
  assert.ok(
    (compacted.summary?.length ?? 0) <= 12_500,
    `Expected bounded summary <= 12500 chars, got ${compacted.summary?.length}`,
  );

  // 6. Concurrent session saves merge turns instead of silently dropping turns
  clearInMemoryAgentSessionsForTest();
  const initial = await saveAgentSession(
    createEmptyAgentSession({
      fileKey: "concurrent-file",
      documentId: "doc-1",
      revision: 1,
    }),
  );
  const copyA = structuredClone(initial);
  const copyB = structuredClone(initial);
  copyA.turns.push({
    id: "turn-a",
    role: "user",
    text: "窗口 A 提问",
    createdAt: "2026-12-02T10:00:01.000Z",
  });
  copyB.turns.push({
    id: "turn-b",
    role: "user",
    text: "窗口 B 提问",
    createdAt: "2026-12-02T10:00:02.000Z",
  });
  await saveAgentSession(copyA);
  await saveAgentSession(copyB);
  const merged = await getAgentSession(initial.id);
  assert.deepEqual(
    merged?.turns.map((t) => t.id),
    ["turn-a", "turn-b"],
  );
});

test("multi-selection and multi-pin commits accept the union of selected subtrees, never unrelated edits or document operations", async () => {
  for (const pins of [false, true]) {
    const ctx = context();
    const a = createNode("frame", "phone"),
      b = createNode("text", "phone"),
      c = createNode("text", "phone"),
      child = createNode("text", a.id);
    ctx.document.nodes.push(a, b, c, child);
    ctx.selectionIds = [a.id, b.id];
    ctx.selectionCount = 2;
    if (pins)
      ctx.pinContext = {
        targetNodeIds: [a.id, b.id],
        pins: [a, b].map((node, i) => ({
          id: "pin" + i,
          x: 0,
          y: i,
          targetNodeId: node.id,
          targetName: node.name,
        })),
      };
    const { call, executor, events } = execute(ctx);
    // Changes to the caller's selection must not alter the running turn.
    ctx.selectionIds[1] = c.id;
    if (ctx.pinContext) ctx.pinContext.pins[1].targetNodeId = c.id;
    const update = (id: string) => ({
      op: "update",
      id,
      patch: { text: "已修改" },
    });
    const edits = [update(child.id), update(b.id)];
    assert.equal(
      (await call("mutate_nodes", { edits: [...edits, update(c.id)] })).ok,
      false,
    );
    assert.equal(
      (
        await call("set_design_tokens", {
          tokens: { primary: { type: "color", value: "#123456" } },
        })
      ).ok,
      false,
    );
    assert.equal(
      (
        await call("wire_prototype", {
          links: [{ sourceNodeId: c.id, action: "back" }],
        })
      ).ok,
      false,
    );
    assert.equal(executor.canPreviewSection("phone"), false);
    assert.equal(executor.workingDocument.revision, 0);
    assert.equal(events.filter((e) => e.type === "canvas_op").length, 0);
    const ok = await call("mutate_nodes", { edits });
    assert.ok(ok.ok, ok.error);
    assert.equal(executor.workingDocument.revision, 1);
    assert.equal(
      executor.workingDocument.nodes.find((n) => n.id === c.id)?.text,
      c.text,
    );
    for (const n of [child, b])
      assert.equal(
        executor.workingDocument.nodes.find((m) => m.id === n.id)?.text,
        "已修改",
      );
    assert.equal(events.filter((e) => e.type === "canvas_op").length, 1);
  }
});

test("stale, missing or conflicting local targets fail closed, including an attempted unlock", async () => {
  const ctx = context();
  const a = createNode("text", "phone"),
    b = createNode("text", "phone"),
    c = createNode("text", "phone");
  ctx.document.nodes.push(a, b, c);
  ctx.selectionCount = 2;
  const edits = [{ op: "update", id: a.id, patch: { text: "越界" } }];
  for (const selectionIds of [
    undefined,
    [],
    [a.id],
    [a.id, a.id],
    [a.id, "missing"],
  ]) {
    const run = execute({ ...ctx, selectionIds });
    assert.equal((await run.call("mutate_nodes", { edits })).ok, false);
    assert.equal(run.executor.workingDocument.revision, 0);
  }
  ctx.selectionIds = [a.id, b.id];
  const run = execute({
    ...ctx,
    pinContext: { targetNodeIds: [a.id, c.id], pins: [] },
  });
  assert.equal((await run.call("mutate_nodes", { edits })).ok, false);
  b.locked = true;
  const locked = execute(ctx);
  assert.equal(
    (
      await locked.call("mutate_nodes", {
        edits: [...edits, { op: "update", id: b.id, patch: { locked: false } }],
      })
    ).ok,
    false,
  );
  assert.equal(locked.executor.workingDocument.revision, 0);
});

test("restoring a lock at the end of a scoped batch does not authorize child edits", async () => {
  const { validateProposal } = await import("../src/agent/provider");
  const ctx = context();
  const frame = createNode("frame", "phone");
  frame.locked = true;
  const label = createNode("text", frame.id);
  ctx.document.nodes.push(frame, label);
  ctx.selection = frame.id;
  const toggle = (locked: boolean) => ({
    type: "update",
    id: frame.id,
    patch: { locked },
  });
  assert.throws(
    () =>
      validateProposal(ctx, {
        baseRevision: ctx.document.revision,
        operations: [
          toggle(false),
          { type: "update", id: label.id, patch: { text: "不允许" } },
          toggle(true),
        ],
      }),
    /锁定图层/,
  );
});

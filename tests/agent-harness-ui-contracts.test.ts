import type { EditorPorts } from "../src/application/ports/editor";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test, { type TestContext } from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { act, createElement } from "react";
import { renderToStaticMarkup } from "./support/editor-server";
import { createNode } from "../src/domain/document";
import { createStarter } from "../src/domain/seed";
import { layoutBounds } from "../src/domain/geometry";
import { resolveProjectMemoryScope } from "../src/agent/project-memory";
import type { HarnessStreamEvent } from "../src/agent/harness/types";
import {
  beginAgentTurn,
  applyAgentTurnStep,
  finishAgentTurn,
} from "../src/application/agent-turn-history";
import type { History } from "../src/application/history";
import { listFileAgentSessions } from "../src/infrastructure/agent-session-store";
import { AgentTimeline } from "../src/editor/agent/AgentTimeline";

const hook = registerHooks({
  load(url, context, next) {
    return url.endsWith(".css")
      ? { format: "module", source: "", shortCircuit: true }
      : next(url, context);
  },
});
const { CanvasWorkingHud } = await import("../src/editor/CanvasWorkingHud");
const { AgentActivity } = await import("../src/editor/agent/AgentActivity");
const { AgentPanel } = await import("../src/editor/AgentPanel");
const { useAgentSession } = await import("../src/editor/agent/useAgentSession");
hook.deregister();

test("timeline keeps distinct tools, their outcomes and focus targets alongside the thought drawer", () => {
  const view = (props: Parameters<typeof AgentTimeline>[0]) =>
    renderToStaticMarkup(createElement(AgentTimeline, props));
  assert.equal(view({ busy: true, thoughtText: "", items: [] }), "");
  const thought = view({ busy: true, thoughtText: "规划布局", items: [] });
  assert.match(thought, /<details class="harness-thought-drawer">.*规划布局/s);
  assert.doesNotMatch(thought, /<details[^>]* open=""/);
  const html = view({
    busy: true,
    thoughtText: "规划布局",
    onFocusNode() {},
    items: [
      {
        id: "thinking",
        kind: "thought",
        step: 1,
        title: "思考",
        detail: "规划布局",
        status: "ok",
      },
      {
        id: "read",
        kind: "tool",
        step: 1,
        title: "读取画板",
        detail: "读取画板 · 春日茶单",
        status: "ok",
        durationMs: 340,
      },
      {
        id: "write",
        kind: "canvas",
        step: 2,
        title: "绘制商品栏",
        status: "error",
        durationMs: 1200,
        detail: "区块超过画板高度",
        artboardId: "board",
      },
    ],
  });
  assert.match(
    html,
    /读取画板.*340ms.*绘制商品栏.*区块超过画板高度.*定位图层.*失败.*1.2s/s,
  );
  assert.match(
    html,
    /<details class="harness-thought-drawer"><summary>.*查看思考过程/s,
  );
  assert.match(html, /生成过程 · 2 步.*1 条提醒/);
  assert.match(html, /<p>春日茶单<\/p>/);
  assert.equal(html.match(/规划布局/g)?.length, 1);
});

test("the activity line keeps the timer out of live announcements and prioritizes real tools", () => {
  const view = (tool?: string) =>
    renderToStaticMarkup(createElement(AgentActivity, { elapsedSec: 3, tool }));
  assert.match(
    view(),
    /role="status"[^>]*>等待回复<\/span><small aria-hidden="true">3 秒/,
  );
  assert.match(view("读取画板"), /data-agent-activity="working".*读取画板/s);
  assert.doesNotMatch(view("读取画板"), /等待回复|正在思考/);
});

test("canvas HUD follows layout bounds at pan and zoom, with six dots and a skeleton only in remaining space", () => {
  const board = createNode("frame");
  Object.assign(board.style, { x: 95, y: 70, width: 320, height: 640 });
  const document = { ...createStarter(), nodes: [board] };
  const viewport = { x: -10, y: 8, zoom: 1.5 };
  const draw = (used: number) =>
    renderToStaticMarkup(
      createElement(CanvasWorkingHud, {
        document,
        viewport,
        onStop() {},
        workingState: {
          runId: "r",
          activeArtboardIds: [board.id],
          currentLabel: "商品栏",
          completedSections: 2,
          estimatedSections: 4,
          activeArtboardUsedHeight: used,
        },
      }),
    );
  const html = draw(240);
  const rect = layoutBounds(document).get(board.id)!;
  const left = -10 + rect.x * 1.5,
    top = 8 + rect.y * 1.5;
  assert.ok(
    html.includes(
      `class="canvas-working-frame" aria-hidden="true" style="left:${left}px;top:${top}px;width:480px;height:960px"`,
    ),
  );
  assert.ok(
    html.includes(
      `class="canvas-working-bar" style="left:${left}px;top:${Math.max(8, top - 52)}px"`,
    ),
  );
  assert.ok(html.includes(`data-working-artboard-id="${board.id}"`));
  assert.match(html, /data-testid="canvas-working-hud"/);
  assert.equal(html.match(/<i style=/g)?.length, 6);
  assert.match(html, /Forma AI · 商品栏 \(2\/4\)/);
  assert.match(html, /停止当前绘制/);
  assert.match(html, /class="canvas-working-skeleton" style="top:360px"/);
  assert.doesNotMatch(draw(592), /canvas-working-skeleton/);
  assert.equal(
    renderToStaticMarkup(
      createElement(CanvasWorkingHud, {
        document,
        viewport,
        workingState: null,
      }),
    ),
    "",
  );
});

test("idle built-in AI exposes session controls and keeps the canvas free of a proposal gate or skills drawer", () => {
  const html = renderToStaticMarkup(
    createElement(AgentPanel, {
      document: createStarter(),
      selection: null,
      selectionCount: 0,
      pendingProposal: null,
      projectEpisodes: [],
    }),
  );
  assert.match(html, /切换对话会话/);
  assert.match(html, /整理并压缩当前对话上下文/);
  assert.doesNotMatch(html, /agent-turn-skills|本轮技能|应用到画布/);
});

test("harness styles including reduced motion and animation are scoped to the panels layer", () => {
  const css = readFileSync(
    new URL("../src/editor/agent-harness.css", import.meta.url),
    "utf8",
  ).trim();
  assert.match(css, /^@layer panels\s*\{/);
  assert.doesNotMatch(css, /!important/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  let depth = 0;
  for (const [i, ch] of [...css].entries()) {
    if (ch === "{") depth++;
    if (ch === "}" && --depth === 0) assert.equal(i, css.length - 1);
  }
  assert.equal(depth, 0);
});

// A real React root drives hook lifecycles while the stream stays under test control.
async function mountSession(t: TestContext, ports?: Partial<EditorPorts>) {
  const dom = new DOMParser().parseFromString("<html/>", "text/html");
  const makeElement = dom.createElement.bind(dom);
  t.mock.method(dom, "createElement", (tag: string) =>
    Object.assign(makeElement(tag), { style: {} }),
  );
  const host = dom.createElement("div");
  host.addEventListener = () => {};
  dom.addEventListener = () => {};
  const globals = {
    window: Object.assign(new EventTarget(), {
      document: dom,
      HTMLIFrameElement: class {},
    }),
    document: dom,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  const { createRoot } = await import("./support/editor-client");
  const root = createRoot(host, undefined, ports);
  let session!: ReturnType<typeof useAgentSession>;
  function Panel(props: Parameters<typeof useAgentSession>[0]) {
    session = useAgentSession(props);
    return null;
  }
  t.after(async () => {
    await act(async () => root.unmount());
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  return {
    render: (props: Parameters<typeof useAgentSession>[0]) =>
      act(async () => root.render(createElement(Panel, props))),
    view: () => session,
  };
}

test("streamed writes survive their own revisions, update one tool row, and stop as one persisted undoable turn", async (t) => {
  const ui = await mountSession(t);
  const fileKey = crypto.randomUUID();
  const before = createStarter();
  let history: History = { present: before, past: [], future: [] };
  let checkpoint: ReturnType<typeof beginAgentTurn>;
  let finishes = 0;
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  let chatRequest: Record<string, unknown> = {};
  const hud: unknown[] = [];
  const focus: string[][] = [];
  const props: Parameters<typeof useAgentSession>[0] = {
    document: before,
    fileKey,
    activeProject: null,
    projectEpisodes: [],
    selection: null,
    selectionCount: 0,
    getLatestDocument: () => history.present,
    onBeginAgentTurn(id) {
      checkpoint = beginAgentTurn(history, id);
      return true;
    },
    onApplyAgentTurnStep(ops) {
      const step = applyAgentTurnStep(history, checkpoint, ops);
      history = step.history;
      checkpoint = step.checkpoint;
      return step.document;
    },
    onFinishAgentTurn() {
      finishes++;
      history = finishAgentTurn(history, checkpoint);
      return history.present;
    },
    onUndoLastApply() {
      history = {
        present: { ...before, revision: history.present.revision + 1 },
        past: [],
        future: [history.present],
      };
    },
    onWorkingStateChange: (s) => hud.push(s),
    onFocusNodes: (ids) => focus.push(ids),
    externalChatRequest: {
      id: 1,
      pageId: before.activePage,
      scopeProjectId: resolveProjectMemoryScope({ fileKey }).scopeProjectId,
      prompt: "绘制目录",
      mentions: [],
    },
  };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/agent/chat");
    chatRequest = JSON.parse(String(init.body));
    return new Response(
      new ReadableStream<Uint8Array>({
        start(c) {
          stream = c;
        },
      }),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  });
  const emit = (ev: HarnessStreamEvent) =>
    stream.enqueue(
      new TextEncoder().encode(
        `event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`,
      ),
    );
  await ui.render(props);
  assert.equal(chatRequest.harnessMode, true);
  assert.equal(chatRequest.supportsClientBridge, true);
  assert.deepEqual(chatRequest.pinnedSkillIds, []);
  const board = createNode("frame");
  await act(async () => {
    emit({ type: "thought_delta", step: 1, delta: "排版" });
    emit({ type: "text_delta", step: 1, delta: "绘制中" });
    emit({
      type: "tool_start",
      step: 1,
      callId: "c",
      name: "create_artboard",
      label: "创建目录",
    });
    emit({
      type: "canvas_op",
      step: 1,
      opId: "op1",
      operations: [{ type: "create", node: board }],
      focusNodeIds: [board.id],
    });
    emit({
      type: "working_state",
      state: {
        runId: "r",
        activeArtboardIds: [board.id],
        completedSections: 0,
        currentLabel: "正在绘制",
      },
    });
  });
  await ui.render({ ...props, document: history.present });
  await act(async () => {
    emit({
      type: "tool_result",
      step: 1,
      callId: "c",
      name: "create_artboard",
      label: "创建目录",
      status: "ok",
      summary: "已创建",
      durationMs: 270,
    });
    emit({
      type: "canvas_op",
      step: 2,
      opId: "op2",
      operations: [{ type: "update", id: board.id, patch: { name: "新目录" } }],
      focusNodeIds: [board.id],
    });
  });
  await ui.render({ ...props, document: history.present });
  assert.deepEqual(focus, [[board.id]]);
  const live = ui.view().conversation;
  assert.equal(live.liveTimeline.filter((row) => row.id === "c").length, 1);
  assert.equal(live.liveTimeline[0].durationMs, 270);
  assert.equal(live.liveThoughtText, "排版");
  assert.equal(live.liveText, "绘制中");
  assert.equal(live.busy, true);
  await act(async () => {
    emit({ type: "text_delta", step: 2, delta: "已全部完成" });
  });
  assert.equal(ui.view().conversation.liveText, "绘制中\n\n已全部完成");
  await act(async () => {
    emit({ type: "text_delta", step: 2, delta: "", discardStep: true });
    emit({ type: "text_delta", step: 3, delta: "继续绘制" });
    emit({ type: "text_delta", step: 2, delta: "", discardStep: true });
  });
  assert.equal(ui.view().conversation.liveText, "绘制中\n\n继续绘制");
  await act(async () => {
    ui.view().composer.cancelChat(true);
    stream.close();
  });
  assert.equal(finishes, 1);
  assert.equal(hud.at(-1), null);
  assert.equal(history.past.length, 1);
  assert.equal(
    history.present.nodes.find((n) => n.id === board.id)?.name,
    "新目录",
  );
  const [stored] = await listFileAgentSessions(fileKey);
  assert.match(stored.turns.at(-1)?.text ?? "", /已保留已完成内容/);
  assert.equal(stored.lastNodeDigest?.[board.id]?.name, "新目录");
  assert.equal(stored.turns.at(-1)?.timeline?.length, 3);
  assert.equal(ui.view().conversation.preview, null);
  await act(async () => ui.view().conversation.onUndo?.());
  assert.equal(
    history.present.nodes.some((n) => n.id === board.id),
    false,
  );
  assert.equal(
    (await listFileAgentSessions(fileKey))[0].turns.at(-1)?.rolledBack,
    true,
  );
});

test("restored sessions compact locally, send manual edits, acknowledge failed bridges and directly apply a legacy result", async (t) => {
  const ui = await mountSession(t);
  const fileKey = crypto.randomUUID();
  const doc = createStarter();
  const { createEmptyAgentSession, saveAgentSession } =
    await import("../src/infrastructure/agent-session-store");
  const { captureNodeDigest } =
    await import("../src/application/agent-turn-history");
  const stored = createEmptyAgentSession({
    fileKey,
    documentId: doc.id,
    revision: doc.revision,
    title: "目录设计",
  });
  stored.turns = Array.from({ length: 6 }, (_, i) => ({
    id: String(i),
    role: i % 2 ? "assistant" : "user",
    text: "设计目录 " + i,
    createdAt: stored.createdAt,
  }));
  stored.lastNodeDigest = captureNodeDigest(doc);
  await saveAgentSession(stored);
  const other = { ...doc, id: crypto.randomUUID() };
  let live = {
    ...doc,
    revision: doc.revision + 1,
    nodes: doc.nodes.map((n, i) => (i === 0 ? { ...n, name: "手动命名" } : n)),
  };
  let begins = 0,
    finishes = 0;
  const roots = [createNode("frame"), createNode("frame")];
  const explored: string[][] = [];
  const pending: unknown[] = [];
  const { transact } = await import("../src/domain/commands");
  const props: Parameters<typeof useAgentSession>[0] = {
    fileKey,
    document: live,
    selection: null,
    selectionCount: 0,
    activeProject: null,
    projectEpisodes: [],
    onBeginAgentTurn() {
      begins++;
      return true;
    },
    onFinishAgentTurn() {
      finishes++;
      return live;
    },
    getLatestDocument: () => live,
    apply(tx) {
      live = transact(live, tx);
      return live;
    },
    onPendingProposalChange: (p) => pending.push(p),
    onExplorationReady: (ids) => explored.push(ids),
  };
  await ui.render(props);
  assert.equal(ui.view().conversation.messages.length, 6);
  const switcher = () => {
    const controls = ui.view().header.sessionSwitcher;
    assert.ok(controls);
    return controls;
  };
  await act(async () => switcher().onNewSession());
  assert.equal(ui.view().conversation.messages.length, 0);
  const fresh = switcher().activeSessionId;
  await act(async () => switcher().onSelectSession(stored.id));
  assert.equal(ui.view().conversation.messages.length, 6);
  await act(async () => switcher().onDeleteSession(fresh));
  await act(async () => switcher().onCompactContext());
  const [compacted] = await listFileAgentSessions(fileKey);
  assert.ok(compacted.sessionSummary);
  assert.equal(compacted.turns.length, 6);
  assert.equal(compacted.turns[5].timeline?.[0].kind, "compaction");

  let chat:
    import("../src/infrastructure/agent-client").AgentChatRequest | undefined;
  let submission: Record<string, unknown> | undefined;
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const emit = (type: string, data: unknown) =>
    stream.enqueue(
      new TextEncoder().encode(
        `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`,
      ),
    );
  const finalLedger = [
    {
      nodeId: roots[0].id,
      name: "目录",
      kind: "artboard",
      parentId: null,
      turnIndex: 4,
      updatedAt: stored.updatedAt,
    },
  ];
  let notifyBridgePosted!: () => void;
  const bridgePosted = new Promise<void>((resolve) => {
    notifyBridgePosted = resolve;
  });
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/agent/chat") {
      chat = JSON.parse(String(init.body));
      return new Response(
        new ReadableStream<Uint8Array>({
          start(c) {
            stream = c;
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    }
    assert.equal(url, "/api/agent/harness/tool-result");
    assert.equal(
      new Headers(init.headers).get("X-Forma-Bridge-Token"),
      "test-token",
    );
    submission = JSON.parse(String(init.body));
    notifyBridgePosted();
    return new Response(null, { status: 204 });
  });
  await ui.render({
    ...props,
    externalChatRequest: {
      id: 1,
      pageId: live.activePage,
      scopeProjectId: resolveProjectMemoryScope({ fileKey }).scopeProjectId,
      prompt: "生成探索方案",
      mentions: [],
      explorationCount: 3,
    },
  });
  assert.ok(chat);
  assert.equal(chat.history?.length, 4);
  assert.equal(chat.sessionSummary, compacted.sessionSummary);
  assert.equal(chat.sessionId, stored.id);
  assert.ok(
    chat.manualEditDiff?.some(
      (change) =>
        change.nodeId === doc.nodes[0].id && change.name === "手动命名",
    ),
  );
  await act(async () => {
    emit("harness_init", {
      runId: chat?.bridgeRunId,
      bridgeToken: "test-token",
      routeInfo: {
        tier: "fast",
        reason: "直接生成",
        modelUsed: "fixture",
        fastPath: true,
      },
    });
    emit("skill_activated", {
      skillId: "grid",
      skillName: "网格排版",
      tier: 2,
    });
    emit("bridge_request", {
      request: {
        kind: "compile_html_section",
        callId: "compile",
        runId: chat?.bridgeRunId,
        payload: {
          artboardId: "absent",
          sectionName: "标题",
          html: "<h1>目录</h1>",
        },
      },
    });
    await bridgePosted;
  });
  assert.equal(submission?.ok, false);
  assert.match(String(submission?.error), /目标画板不存在/);
  await act(async () => {
    emit("result", {
      mode: "generate",
      directApplied: false,
      reply: "已创建方案",
      transaction: {
        baseRevision: live.revision,
        operations: roots.map((node) => ({ type: "create", node })),
      },
      createdRootIds: roots.map((n) => n.id),
      nodeLedger: finalLedger,
      sessionSummary: "目录与方案",
      stats: {
        created: 2,
        updated: 0,
        removed: 0,
        componentsInserted: 0,
        tokensBound: 0,
      },
    });
    stream.close();
  });
  assert.equal(begins, 1);
  assert.equal(finishes, 1);
  assert.deepEqual(explored, [roots.map((n) => n.id)]);
  assert.ok(pending.every((p) => p === null));
  assert.equal(ui.view().conversation.messages.at(-1)?.directApplied, true);
  const [finished] = await listFileAgentSessions(fileKey);
  assert.deepEqual(finished.nodeLedger, finalLedger);
  assert.equal(finished.sessionSummary, "目录与方案");
  assert.equal(finished.turns.length, 8);
  assert.deepEqual(finished.turns.at(-1)?.activatedSkills, ["网格排版"]);
  assert.ok(finished.lastNodeDigest?.[roots[0].id]);
  await ui.render({ ...props, document: other, fileKey: other.id });
  assert.equal(ui.view().conversation.messages.length, 0);
  await ui.render({ ...props, document: live });
  assert.deepEqual(ui.view().conversation.messages, finished.turns);
});

test("bridge compiles against the current canvas, applies before acknowledging, then captures the new section without replaying the final transaction", async (t) => {
  // Substitute deterministic browser measurements; the client, SSE reader and document writes are real.
  const ui = await mountSession(t, {
    sandbox: async () => ({
      async compileHtmlDraftInBrowser() {
        throw Error("Unexpected draft");
      },
      createSectionPreviewRenderer() {
        throw Error("Unexpected preview");
      },
      async compileHtmlSectionInBrowser(
        payload,
        { baseDocument, iconResolver },
      ) {
        const board = baseDocument.nodes.find(
          (n) => n.id === payload.artboardId,
        );
        if (!board || typeof iconResolver !== "function")
          throw Error("missing live board or resolver");
        const node = {
          ...board,
          id: "measured-section",
          parentId: board.id,
          name: payload.sectionName,
        };
        return {
          sectionNodeId: node.id,
          createdNodeIds: [node.id],
          nodeCount: 1,
          measuredWidth: 120,
          measuredHeight: 48,
          artboardWidth: 120,
          artboardHeight: 240,
          usedHeight: 48,
          remainingHeight: 192,
          componentsInserted: 0,
          tokensBound: 0,
          layoutWarnings: [],
          appliedOperations: [{ type: "create", node }],
        };
      },
      async captureFormaArtboardPng(document, id, scale) {
        if (
          !document.nodes.some(
            (n) => n.id === "measured-section" && n.parentId === id,
          ) ||
          scale !== 2
        )
          throw Error("stale screenshot");
        return "data:image/png;base64,dGVzdA==";
      },
    }),
  });
  const fileKey = crypto.randomUUID();
  const board = createNode("frame");
  let live = createStarter();
  const { transact } = await import("../src/domain/commands");
  const observed: string[] = [];
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  const emit = (type: string, data: unknown) =>
    stream.enqueue(
      new TextEncoder().encode(
        `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`,
      ),
    );
  let runId = "";
  let signalDone!: () => void;
  const done = new Promise<void>((resolve) => {
    signalDone = resolve;
  });
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const data = JSON.parse(String(init.body)) as {
      runId: string;
      bridgeRunId: string;
      callId: string;
      ok: boolean;
      data?: {
        sectionNodeId?: string;
        createdNodeIds?: string[];
        appliedOperations?: import("../src/domain/commands").Operation[];
      };
      error?: string;
    };
    if (url === "/api/agent/chat") {
      runId = data.bridgeRunId;
      return new Response(
        new ReadableStream<Uint8Array>({
          start(c) {
            stream = c;
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    }
    assert.equal(url, "/api/agent/harness/tool-result");
    observed.push(data.ok ? data.callId : String(data.error));
    if (data.callId === "compile" && data.ok) {
      // Server commits the compiled section via ordered canvas_op before requesting capture.
      emit("canvas_op", {
        step: 2,
        opId: "section-compile",
        operations: data.data?.appliedOperations ?? [],
        createdNodeIds: data.data?.createdNodeIds ?? [],
        workingArtboardId: board.id,
        sectionLabel: "目录区块",
      });
      emit("bridge_request", {
        request: {
          runId,
          callId: "capture",
          kind: "capture_screenshot",
          payload: { artboardId: board.id, scale: 2 },
        },
      });
    } else {
      if (data.callId === "capture" && data.ok)
        observed.push(live.nodes.at(-1)?.name ?? "");
      emit("compaction", {
        reason: "threshold",
        summary: "已完成目录",
        removedTurns: 0,
        estimatedTokensBefore: 8000,
        estimatedTokensAfter: 1200,
      });
      emit("result", {
        mode: "generate",
        directApplied: true,
        createdRootIds: [board.id],
        reply: "目录已完成",
        timeline: [
          {
            id: "stop",
            step: 3,
            kind: "warning",
            status: "warning",
            title: "已停止重复尝试",
          },
        ],
        transaction: {
          baseRevision: 0,
          operations: [{ type: "create", node: board }],
        },
      });
      stream.close();
      signalDone();
    }
    return new Response(null, { status: 204 });
  });
  const props: Parameters<typeof useAgentSession>[0] = {
    document: live,
    fileKey,
    activeProject: null,
    projectEpisodes: [],
    selection: null,
    selectionCount: 0,
    onApplyOperations(operations) {
      live = transact(live, { baseRevision: live.revision, operations });
    },
    onBeginAgentTurn() {
      observed.push("begin");
      return true;
    },
    onFinishAgentTurn() {
      observed.push("finish");
      return live;
    },
    onPendingProposalChange(p) {
      assert.equal(p, null);
    },
    externalChatRequest: {
      id: 1,
      pageId: live.activePage,
      scopeProjectId: resolveProjectMemoryScope({ fileKey }).scopeProjectId,
      prompt: "画目录",
      mentions: [],
    },
  };
  await ui.render(props);
  await act(async () => {
    emit("harness_init", {
      runId,
      bridgeToken: "token",
      routeInfo: {
        tier: "balanced",
        reason: "绘制",
        modelUsed: "fixture",
        fastPath: false,
      },
    });
    emit("canvas_op", {
      step: 1,
      opId: "board",
      operations: [{ type: "create", node: board }],
      focusNodeIds: [board.id],
    });
    emit("bridge_request", {
      request: {
        runId,
        callId: "compile",
        kind: "compile_html_section",
        payload: {
          artboardId: board.id,
          sectionName: "目录区块",
          html: "<p>目录</p>",
        },
      },
    });
    await done;
  });
  assert.deepEqual(observed, [
    "begin",
    "compile",
    "capture",
    "目录区块",
    "finish",
  ]);
  const [session] = await listFileAgentSessions(fileKey);
  assert.equal(session.sessionSummary, "已完成目录");
  assert.equal(session.turns.at(-1)?.directApplied, true);
  assert.equal(session.turns.at(-1)?.timeline?.at(-1)?.title, "已停止重复尝试");
  assert.equal(session.lastNodeDigest?.["measured-section"].name, "目录区块");
  assert.equal(live.nodes.filter((n) => n.id === board.id).length, 1);
});

test("scope retry, canvas submission and revoked service cannot inherit an armed panel search", async (t) => {
  const ui = await mountSession(t);
  const fileKey = crypto.randomUUID();
  const doc = createStarter();
  const props = {
    fileKey,
    document: doc,
    activeProject: null,
    projectEpisodes: [],
    selection: null,
    selectionCount: 0,
  };
  let serviceEnabled = true;
  const requests: { prompt: string; webSearchEnabled: boolean }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === "/api/agent/search-providers")
      return Response.json({
        enabled: serviceEnabled,
        activeProvider: "brave",
        providers: { brave: { configured: true } },
      });
    assert.equal(url, "/api/agent/chat");
    const { prompt, webSearchEnabled } = JSON.parse(String(init.body));
    requests.push({ prompt, webSearchEnabled });
    return Response.json({ error: "模拟网络错误" }, { status: 503 });
  });
  await ui.render(props);
  const arm = async () => {
    await act(async () => {
      await ui.view().composer.toggleWebSearch();
    });
    assert.equal(ui.view().composer.webSearchEnabled, true);
  };
  await arm();
  await act(async () => {
    ui.view()
      .conversation.messageProps({
        id: "failed",
        role: "assistant",
        text: "请重试",
        scopeProposal: {
          summary: "茶单",
          screens: [
            {
              name: "茶单",
              role: "primary",
              refId: "menu",
              width: 390,
              height: 844,
              summary: "菜单",
            },
          ],
          reusedAssets: [],
          customModules: [],
        },
        sourcePrompt: "原始需求",
        scopeRetryInput: { prompt: "重试任务", mentions: [] },
      })
      .onScopeConfirm();
  });
  assert.equal(ui.view().composer.webSearchEnabled, false);
  await arm();
  await ui.render({
    ...props,
    externalChatRequest: {
      id: 1,
      pageId: doc.activePage,
      scopeProjectId: resolveProjectMemoryScope({ fileKey }).scopeProjectId,
      prompt: "画布任务",
      mentions: [],
    },
  });
  assert.equal(ui.view().composer.webSearchEnabled, false);
  await arm();
  serviceEnabled = false;
  await act(async () => {
    ui.view().composer.setPrompt("服务已停止");
  });
  await act(async () => {
    ui.view().composer.submit();
  });
  assert.equal(ui.view().composer.webSearchEnabled, false);
  assert.deepEqual(
    requests,
    ["重试任务", "画布任务", "服务已停止"].map((prompt) => ({
      prompt,
      webSearchEnabled: false,
    })),
  );
});

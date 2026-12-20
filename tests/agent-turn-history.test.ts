import assert from "node:assert/strict";
import test from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { act, createElement } from "react";
import { createRoot } from "./support/editor-client";
import {
  applyAgentTurnStep,
  beginAgentTurn,
  captureManualEditBaseline,
  captureNodeDigest,
  computeManualEditDiff,
  finishAgentTurn,
  manualEditBaseline,
  protectManualEdits,
  rollbackAgentTurn,
} from "../src/application/agent-turn-history";
import { travel, type History } from "../src/application/history";
import { commitEditorOperations } from "../src/application/geometry-preview";
import type { Operation } from "../src/domain/commands";
import { createNode, type DesignDocument } from "../src/domain/document";
import {
  streamAgentChat,
  streamHarnessChat,
  submitHarnessBridgeResult,
} from "../src/infrastructure/agent-client";
import type { HarnessStreamEvent } from "../src/agent/harness/types";
import {
  useDocument,
  type DocumentController,
} from "../src/editor/useDocument";

function initial(): History {
  const present: DesignDocument = {
    schemaVersion: 1,
    id: "file",
    name: "画布",
    revision: 7,
    tokens: {},
    nodes: [],
  };
  return { present, past: [{ ...present, revision: 6 }], future: [] };
}

test("the mounted editor undoes a live turn and isolates late bridge callbacks after page or document changes", async (t) => {
  const dom = new DOMParser().parseFromString("<html/>", "text/html");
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
  const original = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  t.after(() => {
    for (const key of Object.keys(globals)) {
      if (original[key]) Object.defineProperty(globalThis, key, original[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const base = {
    ...initial().present,
    activePage: "one",
    pages: [
      { id: "one", name: "one" },
      { id: "two", name: "two", nodes: [] },
    ],
  };
  const repository = {
    load: async () => null,
    save: async () => {},
    recovery: async () => null,
    backup: async () => null,
  };
  let editor!: DocumentController;
  function Hook() {
    editor = useDocument({ initialDocument: base, repository });
    return null;
  }
  const root = createRoot(host as unknown as Element);
  const ops: Operation[] = [{ type: "create", node: createNode("frame") }];
  try {
    await act(async () => root.render(createElement(Hook)));
    await act(async () => {
      editor.setPreview(base);
      assert.equal(editor.beginAgentTurn("blocked"), false);
      editor.setPreview(null);
      assert.equal(editor.beginAgentTurn("undo"), true);
      editor.applyAgentTurnStep(ops);
    });
    assert.equal(editor.canUndo, true);
    assert.equal(editor.historyRef.current.past.length, 0);
    await act(async () => editor.undo());
    assert.deepEqual(editor.committed, {
      ...base,
      revision: base.revision + 2,
    });
    assert.equal(editor.applyAgentTurnStep(ops), editor.committed);
    const firstPage = editor;
    await act(async () => {
      editor.beginAgentTurn("first page");
      editor.applyAgentTurnStep(ops);
      editor.switchPage("two");
    });
    assert.equal(editor.committed.nodes.length, 0);
    assert.equal(editor.historyRef.current.past.length, 1);
    await act(async () => {
      assert.equal(editor.beginAgentTurn("second page"), true);
      assert.equal(firstPage.applyAgentTurnStep(ops), null);
      assert.equal(firstPage.rollbackAgentTurn(), null);
      firstPage.finishAgentTurn();
      assert.equal(
        editor.applyAgentTurnStep([
          { type: "create", node: createNode("text") },
        ])?.nodes.length,
        1,
      );
      editor.finishAgentTurn();
    });
    assert.equal(editor.historyRef.current.past.length, 2);
    const previousFile = editor;
    await act(async () => {
      editor.beginAgentTurn("replacing");
      editor.importDocument(
        { ...base, id: "new-file" },
        { replacedDocument: true },
      );
    });
    await act(async () => {
      editor.beginAgentTurn("new file");
      assert.equal(previousFile.applyAgentTurnStep(ops), null);
      assert.equal(editor.rollbackAgentTurn()?.id, "new-file");
    });
  } finally {
    await act(async () => root.unmount());
  }
});

test("four live canvas steps finish as one reversible history entry", () => {
  const base = initial();
  let history = base,
    checkpoint = beginAgentTurn(history, "first");
  const board = createNode("frame"),
    title = createNode("text", board.id);
  const batches: Operation[][] = [
    [{ type: "create", node: board }],
    [{ type: "create", node: title }],
    [{ type: "update", id: title.id, patch: { text: "购物车" } }],
    [{ type: "update", id: board.id, patch: {}, style: { fill: "#123456" } }],
  ];
  for (const operations of batches) {
    const step = applyAgentTurnStep(history, checkpoint, operations);
    history = step.history;
    checkpoint = step.checkpoint;
    assert.equal(step.document, history.present);
    assert.equal(history.past, base.past);
    assert.deepEqual(history.future, []);
  }
  assert.equal(checkpoint.stepCount, 4);
  assert.deepEqual(checkpoint.createdRootIds, [board.id]);
  history = finishAgentTurn(history, checkpoint);
  assert.equal(history.past.length, base.past.length + 1);
  assert.equal(history.past.at(-1), base.present);
  const undo = travel(history, "undo");
  assert.deepEqual(undo.present, {
    ...base.present,
    revision: history.present.revision + 1,
  });
  assert.deepEqual(undo.past, base.past);
  assert.deepEqual(travel(undo, "redo").present, {
    ...history.present,
    revision: undo.present.revision + 1,
  });
});

test("rollback restores base content and rejects a write from the interrupted revision", () => {
  const base = initial();
  const step = applyAgentTurnStep(base, beginAgentTurn(base, "first"), [
    { type: "create", node: createNode("frame") },
  ]);
  const restored = rollbackAgentTurn(step.history, step.checkpoint);
  assert.equal(restored.past, base.past);
  assert.deepEqual(restored.future, []);
  assert.deepEqual(restored.present, {
    ...base.present,
    revision: step.document.revision + 1,
  });
  assert.throws(() =>
    commitEditorOperations(
      restored.present,
      [{ type: "create", node: createNode("frame") }],
      step.document.revision,
    ),
  );
});

test("empty turns preserve redo, invalid batches have no effect, and history stays bounded", () => {
  const base = initial();
  base.future.push(base.present);
  base.past = Array.from({ length: 100 }, (_, revision) => ({
    ...base.present,
    revision,
  }));
  const start = beginAgentTurn(base, "turn");
  const noop = applyAgentTurnStep(base, start, []);
  assert.equal(noop.history, base);
  assert.equal(noop.checkpoint, start);
  assert.equal(finishAgentTurn(base, start).future, base.future);
  assert.throws(() =>
    applyAgentTurnStep(base, start, [
      { type: "create", node: createNode("frame") },
      { type: "remove", id: "missing" },
    ]),
  );
  assert.equal(start.stepCount, 0);
  assert.equal(base.present.nodes.length, 0);
  const step = applyAgentTurnStep(base, start, [
    { type: "create", node: createNode("frame") },
  ]);
  assert.deepEqual(finishAgentTurn(step.history, step.checkpoint).past, [
    ...base.past.slice(1),
    base.present,
  ]);
});

test("manual edits identify copy, colors, size, movement, additions and deletions by ID", () => {
  const board = createNode("frame"),
    title = createNode("text", board.id);
  title.text = "旧";
  const removed = createNode("rectangle", board.id),
    added = createNode("button", board.id);
  const before = { ...initial().present, nodes: [board, title, removed] };
  const digest = captureNodeDigest(before);
  const after = commitEditorOperations(
    before,
    [
      {
        type: "update",
        id: title.id,
        patch: { text: "新" },
        style: { color: "#123456", fill: "#abcdef", width: 390, height: 844 },
      },
      { type: "update", id: board.id, patch: {}, style: { x: 15, y: 60 } },
      { type: "remove", id: removed.id },
      { type: "create", node: added },
    ],
    before.revision,
  );
  assert.deepEqual(computeManualEditDiff(undefined, after), []);
  assert.deepEqual(computeManualEditDiff(digest, before), []);
  const diff = computeManualEditDiff(digest, after);
  assert.deepEqual(Object.fromEntries(diff.map((d) => [d.nodeId, d.kind])), {
    [title.id]: "updated",
    [board.id]: "moved",
    [removed.id]: "removed",
    [added.id]: "added",
  });
  const detail = diff.find((d) => d.nodeId === title.id)!.detail;
  for (const change of [
    "文案「旧→新」",
    "文字颜色 #123456",
    "填充 #abcdef",
    "尺寸 390×844",
  ])
    assert.ok(detail.includes(change));
  assert.match(diff.find((d) => d.nodeId === board.id)!.detail, /15, 60/);
  assert.deepEqual(computeManualEditDiff(digest, after, 2), diff.slice(0, 2));
});

test("a full digest keeps deeply nested layers without inventing changes past the legacy limit", () => {
  const board = createNode("frame"),
    section = createNode("frame", board.id);
  const leaves = Array.from({ length: 610 }, () =>
    createNode("text", section.id),
  );
  const doc = { ...initial().present, nodes: [...leaves, section, board] };
  const digest = captureNodeDigest(doc);
  assert.equal(Object.keys(digest).length, doc.nodes.length);
  assert.ok(digest[board.id] && digest[section.id]);
  assert.deepEqual(computeManualEditDiff(digest, doc), []);
  const added = createNode("text", board.id);
  const nodes = doc.nodes.filter((n) => n.id !== leaves[0].id).concat(added);
  assert.deepEqual(
    computeManualEditDiff(digest, { ...doc, nodes }).map((d) => [
      d.kind,
      d.nodeId,
    ]),
    [
      ["removed", leaves[0].id],
      ["added", added.id],
    ],
  );
});

test("the harness stream delivers each event, applies a canvas step and submits an authenticated bridge receipt", async (t) => {
  const base = initial();
  const payload = {
    prompt: "设计首页",
    selection: null,
    document: base.present,
    bridgeRunId: "run",
  };
  const events = [
    {
      type: "harness_init",
      runId: "run",
      bridgeToken: "token",
      routeInfo: {
        tier: "fast",
        modelUsed: "model",
        reason: "",
        fastPath: true,
      },
    },
    { type: "thought_delta", step: 1, delta: "思考" },
    { type: "text_delta", step: 1, delta: "开始" },
    {
      type: "tool_start",
      step: 1,
      callId: "tool",
      name: "create_artboard",
      label: "创建画板",
    },
    {
      type: "canvas_op",
      step: 1,
      opId: "op",
      operations: [{ type: "create", node: createNode("frame") }],
    },
    {
      type: "bridge_request",
      request: {
        runId: "run",
        callId: "bridge",
        kind: "capture_screenshot",
        payload: { artboardId: "board" },
      },
    },
    {
      type: "tool_result",
      step: 1,
      callId: "tool",
      name: "create_artboard",
      label: "创建画板",
      status: "ok",
      summary: "完成",
      durationMs: 12,
    },
    {
      type: "working_state",
      state: {
        runId: "run",
        activeArtboardIds: [],
        currentLabel: "",
        completedSections: 1,
      },
    },
    {
      type: "compaction",
      reason: "manual",
      removedTurns: 1,
      summary: "已整理",
      estimatedTokensBefore: 1000,
      estimatedTokensAfter: 200,
    },
    { type: "skill_activated", skillId: "layout", skillName: "排版", tier: 2 },
  ] satisfies HarnessStreamEvent[];
  const result = { mode: "generate", directApplied: true, reply: "完成" };
  const blocks = [
    ...events.map(({ type, ...fields }) => [type, fields]),
    ["progress", { message: "进行中" }],
    ["partial", { kind: "html-chunk" }],
    ["result", result],
  ];
  const wire =
    ": keepalive\r\n\r\n" +
    blocks
      .map(([type, body]) => `event: ${type}\r\ndata: ${JSON.stringify(body)}`)
      .join("\r\n\r\n");
  const bytes = new TextEncoder().encode(wire);
  const signal = new AbortController().signal;
  const submission = {
    runId: "run",
    callId: "bridge",
    ok: false,
    error: "已撤回",
  };
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.equal(options.signal, signal);
      assert.equal(options.method, "POST");
      const headers = new Headers(options.headers);
      assert.equal(headers.get("Content-Type"), "application/json");
      if (url.endsWith("/tool-result")) {
        assert.equal(url, "/api/agent/harness/tool-result");
        assert.equal(headers.get("X-Forma-Bridge-Token"), "token");
        assert.deepEqual(JSON.parse(String(options.body)), submission);
        return new Response(null, { status: 204 });
      }
      assert.equal(url, "/api/agent/chat");
      assert.deepEqual(JSON.parse(String(options.body)), {
        ...payload,
        harnessMode: true,
      });
      return new Response(
        new ReadableStream({
          start(controller) {
            for (let i = 0; i < bytes.length; i += 7)
              controller.enqueue(bytes.slice(i, i + 7));
            controller.close();
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    },
  );
  const seen: HarnessStreamEvent[] = [],
    progress: string[] = [],
    partial: unknown[] = [];
  let history = base,
    turn = beginAgentTurn(base, "turn");
  const completed = await streamHarnessChat(
    payload,
    {
      onEvent(event) {
        seen.push(event);
        if (event.type === "canvas_op") {
          const step = applyAgentTurnStep(history, turn, event.operations);
          history = step.history;
          turn = step.checkpoint;
        }
      },
      onProgress: (p) => progress.push(p.message),
      onPartial: (p) => partial.push(p),
    },
    signal,
  );
  assert.deepEqual(completed, result);
  assert.deepEqual(seen, events);
  assert.deepEqual(progress, ["进行中"]);
  assert.deepEqual(partial, [{ kind: "html-chunk" }]);
  assert.equal(finishAgentTurn(history, turn).past.at(-1), base.present);
  await submitHarnessBridgeResult(submission, "token", signal);
  assert.equal(fetch.mock.callCount(), 2);
});

test("stream errors, missing results, legacy JSON and bridge HTTP errors reach the caller", async (t) => {
  const payload = {
    prompt: "edit",
    selection: null,
    document: initial().present,
  };
  const fetch = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response('event: error\ndata: {"error":"模型中止"}\n\n', {
        headers: { "Content-Type": "text/event-stream" },
      }),
  );
  await assert.rejects(streamHarnessChat(payload, {}), /模型中止/);
  fetch.mock.mockImplementationOnce(
    async () =>
      new Response(": keepalive\n\n", {
        headers: { "Content-Type": "text/event-stream" },
      }),
  );
  await assert.rejects(streamHarnessChat(payload, {}), /未收到完整生成结果/);
  fetch.mock.mockImplementationOnce(async () =>
    Response.json({ reply: "旧协议" }),
  );
  assert.deepEqual(
    await streamAgentChat({ ...payload, executor: "local-codex" }),
    { reply: "旧协议" },
  );
  assert.equal(
    fetch.mock.calls.at(-1)?.arguments[0],
    "/api/agent/local-codex/chat",
  );
  fetch.mock.mockImplementationOnce(async () =>
    Response.json({ error: "回执已过期" }, { status: 403 }),
  );
  await assert.rejects(
    submitHarnessBridgeResult(
      { runId: "run", callId: "call", ok: true },
      "expired",
    ),
    /回执已过期/,
  );
});

test("importing or undoing a whole-file replacement starts a fresh baseline even with the same IDs", async () => {
  const { createEmptyAgentSession } =
    await import("../src/infrastructure/agent-session-store");
  const root = createNode("frame");
  const before = { ...initial().present, nodes: [root] };
  const session = {
    ...createEmptyAgentSession({
      fileKey: "draft",
      documentId: before.id,
      revision: before.revision,
    }),
    lastDigestLifetime: "original",
    lastDigestEpoch: 1,
    lastNodeDigest: captureNodeDigest(before),
    protectedEdits: [{ nodeId: root.id, fields: ["style.opacity"] }],
  };
  const edited = {
    ...before,
    revision: before.revision + 2,
    nodes: [{ ...root, name: "手改" }],
  };
  const guards = (epoch: number, lifetime = "original") => {
    const { priorDigest, carried } = manualEditBaseline(session, edited, {
      expectedDocumentEpoch: epoch,
      expectedLifetimeToken: lifetime,
    });
    return protectManualEdits(priorDigest, edited, carried);
  };
  // Ordinary undo may advance revision, but retains the document epoch.
  assert.deepEqual(guards(1), [
    { nodeId: root.id, fields: ["style.opacity", "name"] },
  ]);
  assert.deepEqual(guards(2), []);
  assert.deepEqual(guards(3), []);
  assert.deepEqual(guards(1, "recreated"), []);
  assert.equal(manualEditBaseline(null, edited, {}).priorDigest, undefined);
});

test("switching pages, persisting another turn and returning preserves hand edits by file lifetime and page", async () => {
  const { openPage, removePage } = await import("../src/domain/pages");
  const { createEmptyAgentSession, saveAgentSession, getAgentSession } =
    await import("../src/infrastructure/agent-session-store");
  const identity = {
    expectedDocumentEpoch: 2,
    expectedLifetimeToken: "lifetime",
  };
  const title = { ...createNode("text"), text: "初稿" };
  const second = createNode("text");
  const original = { ...initial().present, nodes: [title] };
  const session = createEmptyAgentSession({
    fileKey: crypto.randomUUID(),
    documentId: original.id,
    revision: original.revision,
  });
  const afterFirstTurn = {
    ...session,
    ...captureManualEditBaseline(session, original, identity, []),
  };
  const manual = {
    ...original,
    activePage: "first",
    pages: [
      { id: "first", name: "页面 A" },
      { id: "__proto__", name: "页面 B", nodes: [second] },
    ],
    nodes: [{ ...title, text: "手改" }],
  };
  const b = openPage(manual, "__proto__");
  const afterSecondTurn = {
    ...afterFirstTurn,
    ...captureManualEditBaseline(afterFirstTurn, b, identity, []),
  };
  assert.deepEqual(Object.keys(afterSecondTurn.inactivePageBaselines ?? {}), [
    "first",
  ]);
  await saveAgentSession(afterSecondTurn);
  const restored = await getAgentSession(afterSecondTurn.id);
  assert.ok(restored);
  const a = openPage(b, "first");
  const baseline = manualEditBaseline(restored, a, identity);
  const guards = protectManualEdits(baseline.priorDigest, a, baseline.carried);
  assert.deepEqual(guards, [{ nodeId: title.id, fields: ["text"] }]);
  const afterThirdTurn = {
    ...restored,
    ...captureManualEditBaseline(restored, a, identity, guards),
  };
  assert.deepEqual(Object.keys(afterThirdTurn.inactivePageBaselines ?? {}), [
    "__proto__",
  ]);
  const secondAgain = manualEditBaseline(afterThirdTurn, b, identity);
  assert.equal(secondAgain.priorDigest?.[second.id].name, second.name);
  assert.deepEqual(secondAgain.carried, []);
  const afterFourthTurn = {
    ...afterThirdTurn,
    ...captureManualEditBaseline(afterThirdTurn, b, identity, []),
  };
  assert.deepEqual(
    manualEditBaseline(afterFourthTurn, a, identity).carried,
    guards,
  );
  for (const next of [
    { ...identity, expectedDocumentEpoch: 3 },
    { ...identity, expectedLifetimeToken: "replacement" },
  ]) {
    assert.equal(manualEditBaseline(restored, a, next).priorDigest, undefined);
    assert.equal(
      captureManualEditBaseline(restored, a, next, []).inactivePageBaselines,
      undefined,
    );
  }
  const pruned = removePage(b);
  assert.equal(
    captureManualEditBaseline(restored, pruned, identity, guards)
      .inactivePageBaselines,
    undefined,
  );
});

test("manual field protection extends beyond 600 layers and 20 summaries and survives unrelated turns", async () => {
  const { validateProposal } = await import("../src/agent/provider");
  const root = createNode("frame");
  const leaves = Array.from({ length: 625 }, () => createNode("text", root.id));
  const doc = { ...initial().present, nodes: [root, ...leaves] };
  const digest = captureNodeDigest(doc);
  for (const node of leaves.slice(-25))
    Object.assign(node.style, { fontSize: 23, rotation: 22, opacity: 0.3 });
  const summaries = computeManualEditDiff(digest, doc);
  assert.equal(summaries.length, 20);
  assert.match(summaries[0].detail, /字号/);
  assert.match(summaries[0].detail, /透明度/);
  assert.match(summaries[0].detail, /旋转/);
  const guards = protectManualEdits(digest, doc);
  assert.equal(guards.length, 25);
  const protectedEdits = protectManualEdits(
    captureNodeDigest(doc),
    doc,
    guards,
  );
  const id = leaves.at(-1)!.id;
  const ctx = {
    document: doc,
    prompt: "调整其他图层",
    selection: null,
    protectedEdits,
  };
  const tx = (style: Partial<typeof root.style>) => ({
    baseRevision: doc.revision,
    operations: [{ type: "update", id, patch: {}, style }],
  });
  for (const style of [
    { fontSize: 12 },
    { rotation: 0 },
    { opacity: 1 },
  ] as const) {
    assert.throws(() => validateProposal(ctx, tx(style)), /已保留手动修改/);
    assert.throws(
      () => validateProposal({ ...ctx, selection: root.id }, tx(style)),
      /已保留手动修改/,
    );
    assert.doesNotThrow(() =>
      validateProposal({ ...ctx, selection: id }, tx(style)),
    );
  }
  assert.doesNotThrow(() => validateProposal(ctx, tx({ fill: "#222222" })));
  assert.throws(
    () =>
      validateProposal(ctx, {
        baseRevision: doc.revision,
        operations: [{ type: "remove", id: root.id }],
      }),
    /已保留手动修改/,
  );
});

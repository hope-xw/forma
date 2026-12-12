// From the Forma root, run node --import tsx <path-to>/probe-agent.mjs
// Offline. Replay deliberately incorrect model calls through the real executor
// and apply its emitted steps to a memory-only copy of the editor history.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const source = (file) =>
  import(pathToFileURL(resolve("src", file + ".ts")).href);
const { unzipSync, strFromU8 } = createRequire(resolve("package.json"))(
  "fflate",
);
const { createNode, parseDocument } = await source("domain/document");
const { inferModelCapabilities } = await source("agent/capabilities");
const { HarnessCanvasToolExecutor } = await source(
  "agent/harness/canvas-tools",
);
const { DesignPlanManager } = await source("agent/harness/design-plan");
const { runDeterministicArtboardQa } = await source(
  "agent/qa/deterministic-qa",
);
const {
  computeManualEditDiff,
  captureNodeDigest,
  beginAgentTurn,
  applyAgentTurnStep,
  finishAgentTurn,
} = await source("application/agent-turn-history");
const capabilities = inferModelCapabilities("openai", "openai-chat", "gpt-4.1");
const frame = createNode("frame");
frame.id = "board";
const [a, b, c] = ["a", "b", "c"].map((id, i) => {
  const n = createNode("text", frame.id);
  n.style.y = 40 * i;
  return { ...n, id, name: id, text: id };
});
const document = parseDocument({
  schemaVersion: 1,
  id: "foo",
  name: "draft",
  revision: 0,
  tokens: {},
  nodes: [frame, a, b, c],
});
const manualEditDiff = [
  { nodeId: "c", kind: "updated", name: "c", detail: "手动修改，保留原文" },
];
const scopeResults = [];
for (const [name, scope] of Object.entries({
  single: { selection: "a", selectionCount: 1 },
  multi: { selection: null, selectionCount: 2 },
  pins: {
    selection: null,
    selectionCount: 2,
    pinContext: {
      targetNodeIds: ["a", "b"],
      pins: [a, b].map((n) => ({
        id: n.id,
        x: 1,
        y: n.style.y + 1,
        targetNodeId: n.id,
        targetName: n.name,
        note: "仅限此项",
      })),
    },
  },
})) {
  const events = [];
  const e = new HarnessCanvasToolExecutor(
    {
      document,
      prompt: name === "single" ? "只改a，不改c" : "只改a和b，不改c",
      engineMode: "builtin",
      manualEditDiff,
      ...scope,
    },
    {
      capabilities,
      allowNetworkMedia: false,
      onEvent: (ev) => events.push(ev),
    },
  );
  const call = (name, args) =>
    e.executeTool(
      { name, id: crypto.randomUUID(), arguments: JSON.stringify(args) },
      1,
      new AbortController().signal,
    );
  const edit = await call("mutate_nodes", {
    edits: [{ op: "update", id: "c", patch: { text: "OVERWRITE" } }],
  });
  const global = await call("set_design_tokens", {
    tokens: { primary: { type: "color", value: "#2563eb" } },
  });
  let history = { past: [], present: document, future: [] };
  let checkpoint = beginAgentTurn(history, "offline");
  const ops = events.filter((ev) => ev.type === "canvas_op");
  for (const ev of ops)
    ({ history, checkpoint } = applyAgentTurnStep(
      history,
      checkpoint,
      ev.operations,
    ));
  history = finishAgentTurn(history, checkpoint);
  scopeResults.push({
    name,
    edit: edit.ok,
    editError: edit.error,
    global: global.ok,
    globalError: global.error,
    canvasEvents: ops.length,
    after: history.present.nodes.find((n) => n.id === "c").text,
    tokens: history.present.tokens,
    revision: history.present.revision,
    undoEntries: history.past.length,
  });
}
const snapshot = captureNodeDigest(document);
const diffs = {};
for (const prop of ["fontSize", "opacity", "fill", "rotation"]) {
  const after = structuredClone(document);
  after.nodes[1].style[prop] =
    prop === "fill" ? "#123456" : prop === "opacity" ? 0.5 : 42;
  diffs[prop] = computeManualEditDiff(snapshot, after);
}

// The archived Codex flow is a positive control. Change the visible text in
// memory, keep the layer name, then also change its name as a negative control.
const root = "docs/evidence/2026-12-11/";
const { plan } = JSON.parse(
  readFileSync(root + "agent-delivery/teahouse/result.json", "utf8"),
);
const archived = parseDocument(
  JSON.parse(
    strFromU8(
      unzipSync(readFileSync(root + "teahouse-reopen/teahouse.forma"))[
        "document.json"
      ],
    ),
  ),
);
const boardIds = plan.screens.map((s) => s.artboardId);
const originalLabel = plan.flows[0].sourceLabel;
const teahouse = {
  layers: archived.nodes.length,
  instances: archived.nodes.filter((n) => n.instance).length,
  variables: Object.keys(archived.designSystem?.variables ?? {}).length,
  tokens: Object.keys(archived.tokens),
  boundNodes: archived.nodes.filter(
    (n) =>
      n.fillToken ||
      n.colorToken ||
      Object.keys(n.variableBindings ?? {}).length,
  ).length,
};
const labelResults = [];
for (const [name, text] of [
  [originalLabel, originalLabel],
  [originalLabel, "暂不查看"],
  ["暂不查看", "暂不查看"],
]) {
  const doc = structuredClone(archived);
  const button = doc.nodes.find(
    (n) => n.text === originalLabel && n.type === "button",
  );
  Object.assign(button, { name, text });
  const manager = new DesignPlanManager();
  manager.restorePlan(plan, doc);
  const reports = boardIds.map((id) => runDeterministicArtboardQa(doc, id));
  for (const report of reports)
    manager.recordQaOutcome(report.artboardId, {
      pass: report.pass,
      visualReview: "skipped",
    });
  const gate = manager.evaluateCompletionGate(doc, boardIds, new Set());
  labelResults.push({
    required: originalLabel,
    name,
    text,
    passedL1: reports.filter((r) => r.pass).length,
    allowStop: gate.allowStop,
    missingFlows: gate.missingFlows,
  });
}

// A model reply without any tool calls. A creation request should never be
// considered delivered in this replay. The last prompt is an advice-only control.
const { requestedPages } = await source("agent/harness/delivery-checkpoint");
const { runHarnessDesignChat } = await source("agent/harness/index");
const pageResults = [];
const options = {
  signal: new AbortController().signal,
  providerName: "offline-test",
  bridge: {
    requestCaptureScreenshot: async () => {
      throw Error("unused");
    },
    requestCompileHtmlSection: async () => {
      throw Error("unused");
    },
  },
  adapterConfig: {
    providerId: "openai",
    model: "gpt-4.1",
    baseUrl: "https://forma.invalid/v1",
    apiKey: "test",
    capabilities,
  },
  fetchImpl: async () =>
    new Response(
      [
        { index: 0, delta: { content: "已完成。" } },
        { index: 0, delta: {}, finish_reason: "stop" },
      ]
        .map(
          (choice) => "data: " + JSON.stringify({ choices: [choice] }) + "\n\n",
        )
        .join("") + "data: [DONE]\n\n",
      { headers: { "content-type": "text/event-stream" } },
    ),
};
for (const prompt of [
  "请画4页购买流程",
  "请画 4 页购买流程",
  "做六页购买流程",
  "设计十二页购买流程",
  "设计一套移动电商界面。一共 4 页。",
  "如何设计四页购买流程？",
]) {
  const result = await runHarnessDesignChat(
    {
      document: { ...document, nodes: [] },
      selection: null,
      engineMode: "builtin",
      prompt,
    },
    options,
  );
  pageResults.push({
    prompt,
    required: requestedPages(prompt),
    reply: result.reply,
    stop: result.stoppedReason,
    created: result.createdRootIds.length,
    requests: result.modelRequests,
  });
}
console.log(
  JSON.stringify(
    { scopeResults, diffs, teahouse, labelResults, pageResults },
    null,
    2,
  ),
);

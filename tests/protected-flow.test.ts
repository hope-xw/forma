import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { commit, travel } from "../src/application/history";
import { transact } from "../src/domain/commands";
import {
  createNode,
  parseDocument,
  type DesignDocument,
  type DesignNode,
} from "../src/domain/document";
import { type Interaction } from "../src/domain/prototype";
import {
  compareProtectedFlow,
  createProtectedFlow,
  protectedFlowSchema,
  restoreFlowStep,
} from "../src/domain/protected-flow";
import {
  loadProtectedFlow,
  saveProtectedFlow,
} from "../src/infrastructure/protected-flow-store";

const hops = [
  { sourceId: "home", nodeId: "go", targetId: "review" },
  { sourceId: "review", nodeId: "submit", targetId: "done" },
];
const navigate = (target: string): Interaction => ({
  actions: [
    {
      kind: "navigate",
      target,
      resetScroll: false,
      transition: { type: "dissolve", duration: 270 },
    },
  ],
});
function sample() {
  const layer = (
    id: string,
    type: DesignNode["type"],
    parentId: string | null = null,
  ) => ({ ...createNode(type, parentId), id, name: id });
  const doc = parseDocument({
    schemaVersion: 1,
    id: "orders",
    revision: 7,
    name: "订单",
    tokens: {},
    nodes: [
      layer("section", "section"),
      layer("home", "frame", "section"),
      { ...layer("go", "frame", "home"), interaction: navigate("review") },
      layer("stack", "frame", "go"),
      { ...layer("label", "text", "stack"), text: "加入订单" },
      { ...layer("hidden", "text", "go"), text: "隐藏文字", hidden: true },
      {
        ...layer("secret", "frame", "go"),
        control: { kind: "textfield", value: "private", label: "输入" },
      },
      { ...layer("review", "frame"), name: "订单" },
      {
        ...layer("submit", "button", "review"),
        text: "下单",
        interaction: navigate("done"),
      },
      { ...layer("done", "frame"), name: "订单" },
    ],
  });
  return { doc, flow: createProtectedFlow(doc, " 下单 ", hops) };
}
const node = (doc: DesignDocument, id: string) =>
  doc.nodes.find((n) => n.id === id)!;
const change = (doc: DesignDocument) =>
  transact(doc, {
    baseRevision: doc.revision,
    operations: [
      { type: "update", id: "go", patch: { interaction: navigate("done") } },
      { type: "update", id: "label", patch: { text: "去结算" } },
    ],
  });

test("a caption belongs to the hotspot, while a renamed or moved board keeps its identity", () => {
  const { doc, flow } = sample();
  assert.equal(flow.pageId, "first");
  assert.equal(flow.name, "下单");
  assert.deepEqual(
    flow.steps.map((s) => s.label),
    ["加入订单", "下单"],
  );
  assert.doesNotMatch(JSON.stringify(flow), /hidden|private|隐藏文字/);
  node(doc, "review").name = "改名";
  node(doc, "home").style.x += 5;
  node(doc, "go").name = "另一个名称";
  const [same] = compareProtectedFlow(doc, flow);
  assert.equal(same.actual?.targetName, "改名");
  assert.ok(!same.changedTarget && !same.changedText && !same.blocked);
  node(doc, "label").text = "去结算";
  const [copy] = compareProtectedFlow(doc, flow);
  assert.ok(copy.changedText && !copy.changedTarget && !copy.blocked);
  assert.deepEqual(restoreFlowStep(doc, flow, 0), []);
});

test("same-named targets still differ, and restoring one navigation preserves the current copy and transition through undo and redo", () => {
  const { doc, flow } = sample();
  const edited = change(doc);
  const [diff, later] = compareProtectedFlow(edited, flow);
  assert.equal(diff.step.targetName, diff.actual?.targetName);
  assert.equal(diff.actual?.targetId, "done");
  assert.ok(diff.changedText && diff.changedTarget && !diff.blocked);
  assert.ok(!later.changedTarget && !later.changedText);
  const before = structuredClone(edited);
  const operations = restoreFlowStep(edited, flow, 0, edited.revision);
  assert.equal(operations.length, 1);
  const fixed = transact(edited, { baseRevision: edited.revision, operations });
  assert.deepEqual(edited, before);
  const expected = structuredClone(edited);
  expected.revision++;
  node(expected, "go").interaction = navigate("review");
  assert.deepEqual(fixed, expected);
  const history = commit({ present: edited, past: [], future: [] }, fixed);
  assert.equal(history.past.length, 1);
  const undone = travel(history, "undo");
  assert.deepEqual(undone.present.nodes, edited.nodes);
  assert.deepEqual(travel(undone, "redo").present.nodes, fixed.nodes);
});

test("a single click in the plural rules array preserves hover, flow metadata and current timing", () => {
  const { doc, flow } = sample();
  const hotspot = node(doc, "go");
  hotspot.interaction = { scroll: "both" };
  const hover: Interaction = { trigger: "hover", actions: [{ kind: "close" }] };
  hotspot.interactions = [
    hover,
    {
      trigger: "click",
      actions: [
        {
          kind: "navigate",
          target: "done",
          resetScroll: true,
          transition: { type: "push", duration: 630 },
        },
      ],
    },
  ];
  const expected = structuredClone(doc);
  const action = node(expected, "go").interactions![1].actions![0];
  assert.equal(action.kind, "navigate");
  action.target = "review";
  const fixed = transact(doc, {
    baseRevision: doc.revision,
    operations: restoreFlowStep(doc, flow, 0),
  });
  assert.deepEqual(fixed.nodes, expected.nodes);
});

test("invalid, discontinuous and ambiguous recordings never become a baseline", () => {
  const { doc, flow } = sample();
  for (const invalid of [
    [],
    [hops[0], hops[0]],
    [{ ...hops[0], targetId: "done" }],
    Array(66).fill(hops[0]),
  ])
    assert.throws(() => createProtectedFlow(doc, "下单", invalid));
  for (const title of ["  ", "长".repeat(101)])
    assert.throws(() => createProtectedFlow(doc, title, hops), /名称/);
  assert.equal(
    protectedFlowSchema.safeParse({ ...flow, version: 2 }).success,
    false,
  );
  assert.equal(
    protectedFlowSchema.safeParse({ ...flow, extra: true }).success,
    false,
  );
  for (const rule of [
    {
      ...navigate("review"),
      condition: { variable: "token", operator: "equals", value: true },
    },
    { ...navigate("review"), otherwise: [{ kind: "back" }] },
    { ...navigate("review"), requiresOnline: true },
    { ...navigate("review"), trigger: "hover" },
    { actions: [{ kind: "navigate", target: "review" }, { kind: "back" }] },
    { actions: [{ kind: "overlay", target: "review", position: "center" }] },
    {},
  ] satisfies Interaction[]) {
    node(doc, "go").interaction = rule;
    assert.throws(() => createProtectedFlow(doc, "下单", hops));
    assert.ok(compareProtectedFlow(doc, flow)[0].blocked);
    assert.throws(() => restoreFlowStep(doc, flow, 0));
  }
  node(doc, "go").interaction = navigate("review");
  node(doc, "go").interactions = [navigate("review")];
  assert.throws(() => createProtectedFlow(doc, "下单", hops), /多条/);
});

test("wrong file or page, stale revision, deleted, moved, hidden, locked or instanced triggers and ambiguous actions block writes", () => {
  const { doc, flow } = sample();
  const edited = change(doc);
  assert.throws(() => restoreFlowStep(edited, flow, 0, doc.revision), /已变化/);
  for (const index of [-1, 0.5, 2, NaN])
    assert.throws(() => restoreFlowStep(edited, flow, index), /步骤/);
  const ref = { libraryId: "lib", componentId: "button", variantId: "normal" };
  const blocked: ((d: DesignDocument) => void)[] = [
    (d) => (d.id = "other"),
    (d) => (d.activePage = "other"),
    (d) => (d.revision = flow.revision - 1),
    (d) => (node(d, "go").id = "replacement"),
    (d) => (node(d, "review").id = "same-name-replacement"),
    (d) => (node(d, "done").id = "missing-current-target"),
    (d) => (node(d, "go").parentId = "done"),
    (d) => (node(d, "review").parentId = "home"),
    (d) => (node(d, "review").hidden = true),
    (d) => (node(d, "section").hidden = true),
    (d) => (node(d, "go").locked = true),
    (d) => (node(d, "section").locked = true),
    (d) => (node(d, "go").instance = ref),
    (d) => (node(d, "home").instance = ref),
    (d) => (node(d, "go").interactions = [navigate("review")]),
    (d) => (node(d, "go").interaction = undefined),
  ];
  for (const mutate of blocked) {
    const draft = structuredClone(edited);
    mutate(draft);
    const before = structuredClone(draft);
    assert.ok(compareProtectedFlow(draft, flow)[0].blocked, String(mutate));
    assert.throws(() => restoreFlowStep(draft, flow, 0), String(mutate));
    assert.deepEqual(draft, before);
  }
});

function storage(t: TestContext) {
  const values = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: store,
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  return { values, store };
}

test("recording is explicit, file/page keys are isolated and modified documents can load but not overwrite stale baselines", (t) => {
  const { values } = storage(t);
  const { doc, flow } = sample();
  assert.equal(values.size, 0);
  saveProtectedFlow("file", doc, flow);
  assert.equal(values.size, 1);
  assert.deepEqual(loadProtectedFlow("file", doc), flow);
  for (const other of [
    { ...doc, id: "copy" },
    { ...doc, activePage: "second" },
  ]) {
    assert.equal(loadProtectedFlow("file", other), null);
    assert.throws(() => saveProtectedFlow("file", other, flow), /不匹配/);
  }
  assert.equal(loadProtectedFlow("copy", doc), null);
  const newer = change(doc);
  assert.deepEqual(loadProtectedFlow("file", newer), flow);
  assert.throws(() => saveProtectedFlow("file", newer, flow), /已变化/);
  assert.throws(
    () =>
      saveProtectedFlow("file", newer, { ...flow, revision: newer.revision }),
    /不一致/,
  );
  assert.deepEqual(loadProtectedFlow("file", newer), flow);
  saveProtectedFlow("file", doc, null);
  assert.equal(loadProtectedFlow("file", doc), null);
});

test("damaged, future and mismatched records are reported and can be explicitly cleared, and storage errors do not claim success", (t) => {
  const { values, store } = storage(t);
  const { doc, flow } = sample();
  saveProtectedFlow("file", doc, flow);
  const key = [...values.keys()][0];
  for (const raw of [
    "{",
    " ".repeat(530000),
    JSON.stringify({ ...flow, version: 2 }),
    JSON.stringify({ ...flow, documentId: "another" }),
    JSON.stringify({ ...flow, steps: [...flow.steps].reverse() }),
  ]) {
    values.set(key, raw);
    assert.throws(() => loadProtectedFlow("file", doc), /流程/);
  }
  saveProtectedFlow("file", doc, null);
  assert.equal(values.size, 0);
  const fail = () => {
    throw Error("quota");
  };
  Object.assign(store, { getItem: fail, setItem: fail, removeItem: fail });
  assert.throws(() => loadProtectedFlow("file", doc), /权限/);
  assert.throws(() => saveProtectedFlow("file", doc, flow), /空间/);
  assert.throws(() => saveProtectedFlow("file", doc, null), /清除/);
});

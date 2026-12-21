import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  builtinPlugin,
  consumePluginHandle,
  parsePluginFile,
  pluginSelectionReason,
  preparePluginRename,
  runSizeCheck,
} from "../src/application/plugins";
import { commitEditorOperations } from "../src/application/geometry-preview";
import { commit, travel } from "../src/application/history";
import { reactFileProject } from "../src/compiler/file-project";
import {
  createNode,
  parseDocument,
  type DesignDocument,
} from "../src/domain/document";
import {
  createLibraryFromSelection,
  instantiateComponent,
} from "../src/domain/library";
import { openPage } from "../src/domain/pages";
import { createStarter } from "../src/domain/seed";

const [size, prefix] = builtinPlugin.manifest.commands;
const fixture = () =>
  openPage(
    parseDocument(
      JSON.parse(
        readFileSync(
          new URL(
            "../public/examples/mobile-studio.forma.json",
            import.meta.url,
          ),
          "utf8",
        ),
      ),
    ),
    "atlas",
  );
const selected = [
  "atlas-tablet-search",
  "atlas-tablet-north",
  "atlas-tablet-share",
];
function local(min: number) {
  return parsePluginFile(
    new TextEncoder().encode(
      JSON.stringify({
        ...builtinPlugin.manifest,
        id: "team.size-" + min,
        commands: [
          { ...size, rule: { kind: "minSize", width: min, height: min } },
        ],
      }),
    ),
  ).manifest.commands[0];
}
test("size rules read only explicit targets using canvas dimensions and independent team thresholds", () => {
  const doc = fixture();
  const snapshot = structuredClone(doc);
  assert.deepEqual(
    runSizeCheck(doc, selected, size).map((r) => [
      r.name,
      r.width,
      r.height,
      r.tooNarrow,
      r.tooShort,
    ]),
    [
      ["地图搜索", 238, 42, false, true],
      ["地图范围", 38, 38, true, true],
      ["分享路线", 38, 38, true, true],
    ],
  );
  assert.deepEqual(runSizeCheck(doc, ["atlas-tablet-root"], local(48)), []);
  assert.deepEqual(runSizeCheck(doc, selected, local(38)), []);
  assert.equal(runSizeCheck(doc, selected, local(40)).length, 2);
  assert.deepEqual(doc, snapshot);
  assert.throws(() => runSizeCheck(doc, selected, prefix), /无权/);
  assert.throws(() => preparePluginRename(doc, selected, size, "A-"), /无权/);
});

test("selection scope rejects stale or repeated targets, no implicit page fallback, handles expire", () => {
  const doc = createStarter();
  doc.nodes = Array.from({ length: 501 }, () => createNode("rectangle"));
  const ids = doc.nodes.map((node) => node.id);
  for (const invalid of [[], ids, [ids[0], ids[0]], [ids[0], "missing"]]) {
    assert.throws(() => runSizeCheck(doc, invalid, size));
    assert.throws(() => preparePluginRename(doc, invalid, prefix, "A-"));
  }
  const plan = preparePluginRename(doc, ids.slice(0, 500), prefix, "A-");
  assert.equal(plan.operations.length, 500);
  plan.validateResult(
    doc,
    commitEditorOperations(doc, plan.operations, doc.revision),
  );
  const handle = Symbol(),
    handles = new Map([[handle, doc.nodes[0]]]);
  assert.throws(() => consumePluginHandle(handles, Symbol()), /无效/);
  assert.equal(consumePluginHandle(handles, handle), doc.nodes[0]);
  assert.throws(() => consumePluginHandle(handles, handle), /重复/);
});

test("a locked ancestor, master, component set or instance blocks the whole rename but permits a size check", () => {
  let d = createStarter();
  const master = createNode("frame"),
    child = createNode("text", master.id),
    valid = createNode("button");
  d.nodes = [master, child, valid];
  master.locked = true;
  assert.throws(
    () => preparePluginRename(d, [valid.id, child.id], prefix, "A-"),
    /锁定/,
  );
  master.locked = false;
  const library = createLibraryFromSelection(d, master.id, "Controls");
  d = commitEditorOperations(d, [{ type: "putLibrary", library }], d.revision);
  const instance = instantiateComponent(
    d,
    library,
    "component",
    "default",
    null,
    { x: 100, y: 30 },
  );
  d = commitEditorOperations(d, instance.operations, d.revision);
  assert.equal(d.nodes.length, 5);
  for (const { id } of d.nodes.filter((n) => n.id !== valid.id)) {
    assert.equal(pluginSelectionReason(d, [id], "minSize"), undefined);
    runSizeCheck(d, [id], size);
    assert.throws(
      () => preparePluginRename(d, [valid.id, id], prefix, "A-"),
      /组件/,
    );
  }
  const set = createNode("group");
  set.componentSet = { libraryId: library.id, componentId: "component" };
  const nested = createNode("rectangle", set.id);
  assert.throws(
    () =>
      preparePluginRename(
        { ...d, nodes: [...d.nodes, set, nested] },
        [nested.id],
        prefix,
        "A-",
      ),
    /组件集/,
  );
});

test("rename preview rejects a collision that changes another asset, and displays every changed target path", () => {
  const doc = createStarter(),
    a = createNode("slice"),
    b = createNode("slice");
  a.name = "home";
  b.name = "icons-home";
  doc.nodes = [a, b];
  for (const ids of [[a.id], [a.id, b.id]])
    assert.throws(
      () => preparePluginRename(doc, ids, prefix, "icons-"),
      /导出路径/,
    );
  a.exportSettings = [
    { id: "png", format: "png", scale: 2, suffix: "" },
    { id: "svg", format: "svg", scale: 1, suffix: "-dark" },
  ];
  const plan = preparePluginRename(doc, [a.id], prefix, "UI-");
  assert.deepEqual(plan.changes[0].paths, [
    { before: "home@2x.png", after: "UI-home@2x.png" },
    { before: "home-dark.svg", after: "UI-home-dark.svg" },
  ]);
  plan.validateResult(
    doc,
    commitEditorOperations(doc, plan.operations, doc.revision),
  );
});

test("pre-history validation rejects stale snapshots, injected changes anywhere, and replays", () => {
  const doc = fixture();
  const plan = () => preparePluginRename(doc, selected, prefix, "A-");
  const valid = commitEditorOperations(doc, plan().operations, doc.revision);
  const stale = plan();
  assert.throws(() => stale.validateResult({ ...doc }, valid), /失效/);
  assert.throws(() => stale.validateResult(doc, valid), /失效/);
  const mutations: Array<(d: DesignDocument) => void> = [
    (d) => d.revision++,
    (d) => (d.nodes.find((n) => n.id === selected[0])!.name += "!"),
    (d) => d.nodes[0].style.width++,
    (d) => d.nodes.reverse(),
    (d) => (d.pages![0].name += "!"),
    (d) => (d.tokens.extra = { name: "extra", value: "#ff0000" }),
    (d) => (d.comments = []),
    (d) => (d.images = {}),
  ];
  for (const mutate of mutations) {
    const edited = structuredClone(valid);
    mutate(edited);
    assert.throws(() => plan().validateResult(doc, edited), /超出预览/);
  }
  const single = plan();
  single.validateResult(doc, valid);
  assert.throws(() => single.validateResult(doc, valid), /失效/);
});

test("Atlas batch commits only names, undoes once and round-trips without any plugin requirement in the project", () => {
  const doc = fixture(),
    plan = preparePluginRename(doc, selected, prefix, "UI-");
  assert.equal(plan.operations.length, 3);
  const next = commitEditorOperations(doc, plan.operations, doc.revision);
  plan.validateResult(doc, next);
  const history = commit({ present: doc, past: [], future: [] }, next);
  const undone = travel(history, "undo");
  assert.deepEqual({ ...undone.present, revision: doc.revision }, doc);
  const saved = parseDocument(
    JSON.parse(JSON.stringify(travel(undone, "redo").present)),
  );
  assert.deepEqual(
    preparePluginRename(saved, selected, prefix, "UI-").operations,
    [],
  );
  const compile = (d: DesignDocument) => reactFileProject(d, [], "", {}, "");
  const before = compile(doc),
    after = compile(saved);
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort());
  assert.equal(after["package.json"], before["package.json"]);
  assert.ok(Object.values(after).some((body) => body.includes("UI-分享路线")));
  assert.ok(
    !Object.values(after).some((body) => body.includes("forma.selection")),
  );
});

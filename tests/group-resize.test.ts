import test from "node:test";
import assert from "node:assert/strict";
import {
  createNode,
  parseDocument,
  type DesignNode,
} from "../src/domain/document";
import { mobileLibrary } from "../src/design-system/mobile";
import { instantiateComponent } from "../src/domain/library";
import { layoutBounds } from "../src/domain/geometry";
import { transact } from "../src/domain/commands";
import { instanceAncestor } from "../src/domain/tree";
import {
  expandGroupDimensions,
  resizeGroupContents,
  selectedGroups,
} from "../src/domain/group-resize";

function fixture(...nodes: DesignNode[]) {
  return parseDocument({
    schemaVersion: 1,
    id: "resize",
    name: "尺寸",
    revision: 0,
    nodes,
    tokens: {},
  });
}
function resize(
  doc: ReturnType<typeof fixture>,
  ids: string[],
  target: { width?: number; height?: number },
) {
  return expandGroupDimensions(
    doc,
    selectedGroups(doc, ids),
    ids.map((id) => ({ type: "update", id, patch: {}, style: target })),
    layoutBounds(doc),
  );
}

test("resizing a group measures the actual child union once, even when a child is selected", () => {
  const group = createNode("group"),
    left = createNode("rectangle", group.id),
    right = createNode("rectangle", group.id);
  Object.assign(group.style, { width: 160 });
  Object.assign(left.style, { x: 12, y: 0, width: 160, height: 80 });
  Object.assign(right.style, { x: 80, y: 20, width: 160, height: 80 });
  const doc = fixture(group, left, right);
  const operations = resize(doc, [group.id, left.id], { width: 114 });
  assert.equal(operations.length, 3);
  const after = transact(doc, { baseRevision: doc.revision, operations });
  const [outer, a, b] = after.nodes.map((n) => n.style);
  assert.equal(outer.width, 114);
  assert.deepEqual(
    [a.width, b.width, b.x - a.x, b.y - a.y, a.height],
    [80, 80, 34, 20, 80],
  );
  const taller = transact(after, {
    baseRevision: after.revision,
    operations: resize(after, [group.id], { height: 200 }),
  });
  assert.equal(taller.nodes[0].style.height, 200);
  assert.deepEqual(
    taller.nodes.slice(1).map((n) => n.style.width),
    [80, 80],
  );
});

test("a locked nested layer prevents a partial resize of the selection", () => {
  const group = createNode("group"),
    inner = createNode("group", group.id),
    child = createNode("rectangle", inner.id),
    other = createNode("ellipse");
  child.locked = true;
  const doc = fixture(group, inner, child, other);
  assert.ok(selectedGroups(doc, [group.id]).blocked);
  assert.deepEqual(resize(doc, [group.id, other.id], { width: 222 }), []);
});

test("panel and canvas resize an embedded instance without patching protected descendants", () => {
  const group = createNode("group");
  const base = fixture(group);
  const component = mobileLibrary.components.find((c) => c.id === "segmented")!;
  const inserted = instantiateComponent(
    base,
    { ...mobileLibrary, components: [component] },
    component.id,
    component.variants[0].id,
    group.id,
    { x: 0, y: 0 },
  );
  const doc = transact(base, {
    baseRevision: base.revision,
    operations: inserted.operations,
  });
  const children = doc.nodes.filter((n) => instanceAncestor(doc, n.id));
  assert.ok(children.length);
  const items = resizeGroupContents(doc, group, 2, 2, layoutBounds(doc));
  assert.deepEqual(
    items.map((op) => "id" in op && op.id),
    [inserted.id],
  );
  const operations = resize(doc, [group.id], { width: 240 });
  assert.equal(operations.length, 2);
  const result = transact(doc, { baseRevision: doc.revision, operations });
  assert.deepEqual(
    result.nodes.filter((n) => instanceAncestor(result, n.id)),
    children,
  );
  assert.equal(
    result.nodes.find((n) => n.id === inserted.id)?.style.width,
    240,
  );
});

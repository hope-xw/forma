import assert from "node:assert/strict";
import test from "node:test";
import { numberEdit, paintEdit } from "../src/application/inspector-edits";
import { transact } from "../src/domain/commands";
import {
  createNode,
  parseDocument,
  type DesignNode,
} from "../src/domain/document";
import { layoutBounds } from "../src/domain/geometry";
import { selectedGroups } from "../src/domain/group-resize";

function documentFor(...nodes: DesignNode[]) {
  return parseDocument({
    schemaVersion: 1,
    id: "edits",
    name: "属性编辑",
    revision: 0,
    nodes,
    tokens: { brand: { name: "Brand", value: "#223344" } },
  });
}

test("inspector width plans scale a nested selection only once and keep the committed hierarchy", () => {
  const group = createNode("group"),
    nested = createNode("rectangle", group.id),
    sibling = createNode("rectangle", group.id);
  Object.assign(group.style, { width: 200, height: 80 });
  Object.assign(nested.style, { x: 0, y: 0, width: 80, height: 80 });
  Object.assign(sibling.style, { x: 120, y: 0, width: 80, height: 80 });
  const doc = documentFor(group, nested, sibling);
  const edit = numberEdit(
    {
      doc,
      committed: doc,
      nodes: doc.nodes.slice(0, 2),
      ratio: false,
      bounds: layoutBounds(doc),
      groupTargets: selectedGroups(doc, [group.id, nested.id]),
    },
    "width",
  );
  const preview = edit.operations(100);
  assert.deepEqual(edit.operations(100), preview);
  assert.equal(doc.nodes[1].style.width, 80);
  const updated = transact(doc, { baseRevision: 0, operations: preview });
  assert.equal(updated.revision, 1);
  assert.deepEqual(
    updated.nodes.map((n) => n.style.width),
    [100, 40, 40],
  );
  assert.deepEqual(
    updated.nodes.slice(1).map((n) => n.parentId),
    [group.id, group.id],
  );
  assert.equal(updated.nodes[2].style.x, 60);
});

test("ratio lock uses the measured size and restoring a uniform radius clears individual corners", () => {
  const node = createNode("rectangle");
  Object.assign(node.style, {
    width: 160,
    height: 80,
    corners: { tl: 1, tr: 2, br: 3, bl: 4 },
  });
  const doc = documentFor(node);
  const context = {
    doc,
    committed: doc,
    nodes: doc.nodes,
    ratio: true,
    bounds: layoutBounds(doc),
    groupTargets: selectedGroups(doc, [node.id]),
  };
  const next = transact(doc, {
    baseRevision: 0,
    operations: numberEdit(context, "height").operations(100),
  });
  const { width, height, widthMode, heightMode } = next.nodes[0].style;
  assert.deepEqual(
    { width, height, widthMode, heightMode },
    { width: 200, height: 100, widthMode: "fixed", heightMode: "fixed" },
  );
  const edit = numberEdit(context, "radius");
  assert.equal(edit.overrides, "corners");
  const radius = transact(doc, {
    baseRevision: 0,
    operations: edit.operations(-3),
  }).nodes[0].style;
  assert.equal(radius.radius, 0);
  assert.equal(radius.corners, undefined);
});

test("an alpha-only edit preserves the token and each original color, changing color preserves each original alpha", () => {
  const left = createNode("rectangle"),
    right = createNode("rectangle");
  left.fillToken = "brand";
  left.style.fillOpacity = 0.5;
  Object.assign(right.style, { fill: "#cc0033", fillOpacity: 0.8 });
  const doc = documentFor(left, right);
  const edit = paintEdit(doc, doc, [left.id, right.id], "base");
  assert.equal(edit.currentColor(left), "#223344");
  const alpha = transact(doc, {
    baseRevision: 0,
    operations: edit.operations("#ffffff", 0.8, "alpha"),
  });
  assert.equal(alpha.nodes[0].fillToken, "brand");
  assert.equal(alpha.nodes[0].style.fillOpacity, 0.8);
  assert.equal(alpha.nodes[1].style.fill, "#cc0033");
  const color = transact(doc, {
    baseRevision: 0,
    operations: edit.operations("#002233", 1, "color"),
  });
  assert.equal(color.nodes[0].fillToken, undefined);
  assert.deepEqual(
    color.nodes.map((n) => n.style.fillOpacity),
    [0.5, 0.8],
  );
  assert.deepEqual(edit.operations("#ffffff", 1, "alpha").length, 2);
  assert.deepEqual(
    paintEdit(alpha, alpha, [left.id, right.id], "base").operations(
      "#ffffff",
      0.8,
      "alpha",
    ),
    [],
  );
});

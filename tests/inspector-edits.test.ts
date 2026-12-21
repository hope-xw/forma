import assert from "node:assert/strict";
import test from "node:test";
import { nodeCss, exportReact } from "../src/compiler/react";
import { exportNodeToSvg } from "../src/compiler/svg-export";
import { runtimeNodes } from "../src/compiler/runtime";
import {
  basePaintActions,
  numberEdit,
  paintEdit,
} from "../src/application/inspector-edits";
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

test("base visibility never overwrites paint, token or alpha; display, runtime and SVG omit hidden gradients", () => {
  const n = createNode("rectangle");
  n.fillToken = "brand";
  n.style.fillOpacity = 0.37;
  n.style.gradient = {
    type: "linear",
    angle: 64,
    stops: [
      { color: "#11cc66", opacity: 0.8, offset: 0 },
      { color: "#5566ee", opacity: 1, offset: 1 },
    ],
  };
  const doc = documentFor(n);
  const hidden = transact(doc, {
    baseRevision: 0,
    operations: basePaintActions(doc.nodes).operations("hide"),
  });
  const reopened = parseDocument(JSON.parse(JSON.stringify(hidden)));
  const item = reopened.nodes[0];
  assert.equal(item.style.fillState, "hidden");
  assert.equal(item.fillToken, "brand");
  assert.equal(item.style.fillOpacity, 0.37);
  assert.deepEqual(item.style.gradient, n.style.gradient);
  assert.equal(doc.nodes[0].style.fillState, undefined);
  assert.match(String(nodeCss(n, doc, "canvas").background), /linear-gradient/);
  for (const view of ["canvas", "export"] as const)
    assert.doesNotMatch(
      String(nodeCss(item, reopened, view).background),
      /gradient|var\(/,
    );
  for (const symbolic of [false, true]) {
    const visible = runtimeNodes(doc, undefined, symbolic)[0];
    const suppressed = runtimeNodes(reopened, undefined, symbolic)[0];
    assert.match(String(visible.style.background), /linear-gradient/);
    assert.doesNotMatch(String(suppressed.style.background), /gradient|var\(/);
  }
  assert.match(exportReact(doc), /linear-gradient/);
  assert.doesNotMatch(exportReact(reopened), /linear-gradient/);
  assert.match(exportNodeToSvg(doc, n.id), /linearGradient/);
  assert.doesNotMatch(exportNodeToSvg(reopened, n.id), /linearGradient/);
  const shown = transact(reopened, {
    baseRevision: reopened.revision,
    operations: basePaintActions([item]).operations("show"),
  });
  assert.deepEqual(nodeCss(shown.nodes[0], shown), nodeCss(n, doc));
});

test("removing the base keeps overlays, removes its token and supports a fresh add or explicit paint", () => {
  const n = createNode("rectangle");
  n.fillToken = "brand";
  n.style.paints = [
    { id: "top", color: "#ff00ee", opacity: 0.4, visible: true },
  ];
  n.style.fillOpacity = 0.3;
  const doc = documentFor(n);
  const removed = transact(doc, {
    baseRevision: 0,
    operations: basePaintActions([n]).operations("remove"),
  });
  const layer = removed.nodes[0];
  assert.equal(basePaintActions([layer]).empty, true);
  assert.equal(layer.fillToken, undefined);
  assert.equal(layer.style.fillOpacity, 0);
  assert.deepEqual(layer.style.paints, n.style.paints);
  assert.match(String(nodeCss(layer, removed).background), /255, 0, 238/);
  const restored = transact(removed, {
    baseRevision: removed.revision,
    operations: basePaintActions([layer]).operations("add"),
  });
  assert.equal(restored.nodes[0].style.fillState, undefined);
  assert.equal(restored.nodes[0].style.fillOpacity, 1);
  const recolored = transact(removed, {
    baseRevision: removed.revision,
    operations: [
      { type: "update", id: n.id, patch: {}, style: { fill: "#111122" } },
    ],
  });
  assert.equal(recolored.nodes[0].style.fillState, undefined);
  assert.equal(recolored.nodes[0].style.fillOpacity, 1);
  assert.equal(removed.nodes[0].style.fillState, "none");
});

test("mixed visibility applies only to present base paints and does not reinterpret text ink", () => {
  const a = createNode("rectangle"),
    b = createNode("ellipse"),
    c = createNode("frame");
  a.style.fillState = "hidden";
  c.style.fillState = "none";
  const mixed = basePaintActions([a, b, c]);
  assert.equal(mixed.visible, "mixed");
  for (const action of ["remove", "hide", "show"] as const)
    assert.equal(mixed.operations(action).length, 2);
  assert.equal(mixed.operations("add").length, 1);
  assert.deepEqual(
    basePaintActions([a, createNode("text")]).operations("remove"),
    [],
  );
});

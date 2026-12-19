import test from "node:test";
import assert from "node:assert/strict";
import {
  createNode,
  parseDocument,
  type DesignNode,
} from "../src/domain/document";
import { canMask } from "../src/domain/boolean-shapes";
import { layoutBounds } from "../src/domain/geometry";
import {
  collectExportTargets,
  nodeExportTargets,
} from "../src/infrastructure/batch-export";

function fixture(...nodes: DesignNode[]) {
  return parseDocument({
    schemaVersion: 1,
    id: "geometry",
    revision: 0,
    name: "Geometry",
    nodes,
    tokens: {},
  });
}

test("wrapped rows use the visible spacing for hit testing and preserve their original overlap", () => {
  const board = createNode("frame");
  Object.assign(board.style, {
    layout: "row",
    width: 420,
    height: 200,
    gap: -8,
    wrap: true,
  });
  const a = createNode("rectangle", board.id),
    b = createNode("rectangle", board.id);
  a.style.width = b.style.width = 80;
  const doc = fixture(board, a, b);
  const interval = (wrapped: boolean) => {
    const boxes = layoutBounds(
      fixture({ ...board, style: { ...board.style, wrap: wrapped } }, a, b),
    );
    return boxes.get(b.id)!.x - boxes.get(a.id)!.x - boxes.get(a.id)!.width;
  };
  assert.equal(interval(true), 0);
  assert.equal(interval(false), -8);
  assert.equal(doc.nodes[0].style.gap, -8);
});

test("a boolean operation accepts filled operands, never an ordinary mask wrapper", () => {
  const group = createNode("group");
  group.booleanOperation = "union";
  const a = createNode("rectangle", group.id),
    b = createNode("ellipse", group.id);
  const next = createNode("rectangle");
  const doc = fixture(group, a, b, next);
  assert.equal(canMask(doc, [a.id, b.id]), false);
  assert.equal(canMask(doc, [group.id, next.id]), true);
});

test("export preview and batch ZIP agree on automatic scale suffixes, hand-written tags, nested paths and repeated rows", () => {
  const icon = createNode("rectangle");
  icon.name = "Symbols/Toolbar";
  icon.exportSettings = [1, 2, 2, 4, 0.5].map((scale, index) => ({
    id: "p" + index,
    format: "png",
    scale,
    suffix: index === 3 ? "-mobile" : "",
  }));
  const doc = fixture(icon);
  const direct = nodeExportTargets(icon, icon.exportSettings);
  assert.deepEqual(collectExportTargets(doc), direct);
  assert.deepEqual(
    direct.map((t) => t.path),
    [
      "Symbols/Toolbar.png",
      "Symbols/Toolbar@2x.png",
      "Symbols/Toolbar@2x-2.png",
      "Symbols/Toolbar-mobile.png",
      "Symbols/Toolbar@0.5x.png",
    ],
  );
});

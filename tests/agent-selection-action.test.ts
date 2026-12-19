import assert from "node:assert/strict";
import { test } from "node:test";
import { createStarter } from "../src/domain/seed";
import { createNode } from "../src/domain/document";
import { contextualStarters } from "../src/editor/agent/agent-copy";
import { selectionActionPosition } from "../src/editor/agent/selection-action";

test("selection action looks for free space in world coordinates before using the canvas fallback", () => {
  const target = { x: 100, y: 100, width: 60, height: 24 };
  const surface = { width: 620, height: 440 };
  const camera = { x: -15, y: 10, zoom: 2 };
  const right = selectionActionPosition(
    target,
    camera,
    surface,
    false,
    () => false,
  )!;
  const left = selectionActionPosition(
    target,
    camera,
    surface,
    false,
    ({ x }) => x > 130,
  )!;
  assert.ok(right.left > 245 && left.left + left.width < 245);
  assert.equal(left.top, right.top);
  assert.equal(right.top, 10 + 124 * 2 + 6);
  assert.equal(
    selectionActionPosition(target, camera, surface, false, () => true),
    undefined,
  );
  const offscreen = { ...camera, x: -800 };
  assert.equal(
    selectionActionPosition(target, offscreen, surface, false, () => false),
    undefined,
  );
  const shifted = { ...camera, x: 170 };
  const byMap = selectionActionPosition(
    target,
    shifted,
    surface,
    true,
    () => false,
  )!;
  assert.ok(byMap.left + byMap.width <= surface.width - 204);
});

test("starters follow the selected button, text, populated frame and multiple layers", () => {
  const doc = createStarter();
  const frame = createNode("frame");
  const text = createNode("text", frame.id);
  const button = createNode("button", frame.id);
  doc.nodes = [frame];
  assert.match(contextualStarters(frame, doc, 1)[0], /生成/);
  doc.nodes = [frame, text, button];
  assert.match(contextualStarters(frame, doc, 1)[0], /留白/);
  assert.match(contextualStarters(button, doc, 1)[0], /按钮/);
  assert.match(contextualStarters(text, doc, 1)[0], /文案/);
  assert.match(contextualStarters(null, doc, 2)[0], /选中图层/);
});

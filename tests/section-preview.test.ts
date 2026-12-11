import test from "node:test";
import assert from "node:assert/strict";
import { createNode } from "../src/domain/document";
import { createStarter } from "../src/domain/seed";
import {
  SectionPreviewStore,
  type SectionPreview,
} from "../src/editor/agent/section-preview-store";
import { sectionPreviewPositions } from "../src/editor/agent/section-preview-layout";

const section = (
  id: string,
  artboardId: string,
  html = "第一行",
): SectionPreview => ({ type: "section_preview", id, artboardId, html });

test("live sections grow in place per board, retire exactly once and never replay after an abort", () => {
  const store = new SectionPreviewStore(),
    controller = new AbortController(),
    turn = store.open(controller.signal);
  const frames: string[][] = [];
  const off = store.subscribe(() =>
    frames.push(store.snapshot().map((x) => x.html)),
  );
  turn.update(section("a1", "a"));
  turn.update(section("b1", "b", "另一页"));
  turn.update(section("a1", "a", "第一行及第二行"));
  assert.deepEqual(frames.at(-1), ["第一行及第二行", "另一页"]);
  turn.update(section("a1", "b", "错误目标"));
  turn.update(section("a1", "a", ""));
  turn.update(section("a1", "a", "迟到的更新"));
  assert.deepEqual(
    store.snapshot().map((s) => s.id),
    ["b1"],
  );
  controller.abort();
  turn.update(section("a2", "a"));
  assert.deepEqual(store.snapshot(), []);
  assert.equal(frames.length, 5);
  off();
});

test("an older run cannot resurrect cleared sections or clear a newer run in the same file", () => {
  const store = new SectionPreviewStore(),
    old = store.open(new AbortController().signal);
  old.update(section("one", "board"));
  const current = store.open(new AbortController().signal);
  current.update(section("two", "board"));
  old.update(section("three", "board"));
  old.close();
  assert.deepEqual(
    store.snapshot().map((s) => s.id),
    ["two"],
  );
  current.close();
  current.update(section("two", "board"));
  assert.equal(store.snapshot().length, 0);
});

function example(layout: "column" | "free") {
  const board = createNode("frame"),
    child = createNode("frame", board.id);
  Object.assign(board.style, {
    x: 140,
    y: 110,
    layout,
    width: 390,
    height: 680,
    gap: 12,
    padding: 16,
  });
  Object.assign(child.style, { x: 12, y: 35, width: 230, height: 80 });
  const doc = { ...createStarter(), nodes: [board, child] };
  return { board, child, doc };
}
for (const layout of ["free", "column"] as const)
  test(
    "preview uses real geometry but leaves design, revision and layer order untouched: " +
      layout,
    () => {
      const { board, child, doc } = example(layout),
        before = JSON.stringify(doc);
      const positions = sectionPreviewPositions(
        doc,
        board,
        [{ id: "first" }, { id: "second" }],
        new Map([
          ["first", 58],
          ["second", 91],
        ]),
      );
      const primary = positions.get("first")!,
        second = positions.get("second")!;
      assert.deepEqual(
        primary,
        layout === "free"
          ? { x: 0, y: 115, width: 390, height: 58 }
          : { x: 16, y: 108, width: 358, height: 58 },
      );
      assert.equal(second.y, primary.y + 58 + (layout === "free" ? 0 : 12));
      const replaced = sectionPreviewPositions(
        doc,
        board,
        [
          { id: "replacement", replaceNodeId: child.id },
          { id: "invalid", replaceNodeId: "gone" },
        ],
        new Map([["replacement", 100]]),
      );
      assert.equal(replaced.get("replacement")?.x, layout === "free" ? 12 : 16);
      assert.equal(replaced.get("replacement")?.y, layout === "free" ? 35 : 16);
      assert.equal(replaced.has("invalid"), false);
      assert.equal(JSON.stringify(doc), before);
    },
  );

test("invalid, duplicated and cross-target events cannot repaint or remove a live draft", () => {
  const store = new SectionPreviewStore();
  const turn = store.open(new AbortController().signal);
  const valid = section("row", "a", "有效区块");
  turn.update(valid);
  const snapshot = store.snapshot();
  turn.update(valid);
  turn.update(section("row", "b", ""));
  turn.update({ ...valid, css: "x".repeat(40_001) });
  turn.update({ ...valid, id: "" });
  assert.equal(store.snapshot(), snapshot);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  pathData,
  readContours,
  toggleAnchorsSmooth,
  hasHandle,
  type EditablePath,
} from "../src/domain/vector-path";

function toggle(d: string, ...indices: number[]) {
  const paths: EditablePath[] = [
    { fill: false, strokeWidth: 1, contours: readContours(d) },
  ];
  toggleAnchorsSmooth(
    paths,
    indices.map((a) => ({ p: 0, c: 0, a })),
  );
  return pathData(paths[0].contours);
}
test("smooth → sharp → smooth survives SVG serialization of zero-length controls", () => {
  const first = toggle("M0 0 L40 10 L80 50 Z", 1);
  const second = toggle(first, 1);
  const anchor = readContours(second)[0].anchors[1];
  assert.equal(hasHandle(anchor, anchor.incoming), false);
  assert.equal(hasHandle(anchor, anchor.outgoing), false);
  const third = toggle(second, 1);
  assert.equal(third, first);
  assert.equal(toggle(third, 1), second);
});
test("a collapsed handle cannot make a mixed selection flatten an already curved anchor", () => {
  const d = "M0 0 C0 0 15 5 20 10 L40 0";
  const {
    anchors: [a, b],
  } = readContours(toggle(d, 0, 1))[0];
  assert.equal(hasHandle(a, a.outgoing), true);
  assert.deepEqual(b.incoming, { x: 15, y: 5 });
});
test("a real one-sided handle still toggles off without changing its neighbor", () => {
  const d = "M0 0 C4 2 16 11 20 10 L40 0";
  const {
    anchors: [a, b],
  } = readContours(toggle(d, 1))[0];
  assert.deepEqual(a.outgoing, { x: 4, y: 2 });
  assert.equal(hasHandle(b, b.incoming), false);
});

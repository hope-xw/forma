import { test } from "node:test";
import assert from "node:assert/strict";
import { dragImageCrop, type CropHandle } from "../src/editor/image-crop";
import { imageExtent, type ImageFill } from "../src/domain/images";

const original: ImageFill = {
  assetId: "asset",
  fit: "cover",
  x: 33,
  y: 47,
  zoom: 2,
  opacity: 0.5,
};
const asset = { name: "grid", width: 720, height: 480, data: "" };
const frame = { width: 280, height: 180 };
const handles: [CropHandle, number, number][] = [
  ["nw", -1, -1],
  ["ne", 1, -1],
  ["se", 1, 1],
  ["sw", -1, 1],
  ["n", 0, -1],
  ["s", 0, 1],
  ["e", 1, 0],
  ["w", -1, 0],
];
test("each drag leaves its opposite image point fixed after zoom rounding", () => {
  for (const fit of ["cover", "contain", "fill"] as const)
    for (const [handle, x, y] of handles) {
      const source = { ...original, fit };
      const result = dragImageCrop(source, asset, frame, handle, {
        x: x * 31,
        y: y * 20,
      });
      const at = (f: ImageFill) => {
        const size = imageExtent(f, asset, frame.width, frame.height);
        return [
          ((frame.width * (1 - x)) / 2 -
            ((frame.width - size.width) * f.x) / 100) /
            size.width,
          ((frame.height * (1 - y)) / 2 -
            ((frame.height - size.height) * f.y) / 100) /
            size.height,
        ];
      };
      assert.equal(result.zoom, 2.2);
      assert.equal(result.opacity, original.opacity);
      const before = at(source),
        after = at(result);
      assert.ok(
        before.every((v, i) => Math.abs(v - after[i]) < 0.0005),
        fit + " " + handle,
      );
    }
});
test("center resize and clamped zoom retain the focal point", () => {
  const centered = { ...original, x: 50, y: 50 };
  for (const [handle, x, y] of handles) {
    const delta = { x: 28 * x, y: 18 * y };
    const result = dragImageCrop(centered, asset, frame, handle, delta, true);
    assert.deepEqual(result, { ...centered, zoom: 2.2 });
    const max = { ...original, zoom: 8 };
    assert.equal(dragImageCrop(max, asset, frame, handle, delta), max);
  }
});
test("rotated crop maps pan and zoom anchors to the source bitmap", () => {
  const fill = {
    ...original,
    x: 50,
    y: 50,
    rotation: 90,
    fit: "fill" as const,
  };
  const moved = dragImageCrop(fill, asset, frame, "pan", { x: 18, y: 28 });
  assert.deepEqual([moved.x, moved.y], [40, 60]);
  const next = dragImageCrop(fill, asset, frame, "se", { x: 28, y: 18 });
  assert.ok(next.x < 50 && next.y > 50);
});
test("panning at exact fit and invalid viewports avoids division by zero", () => {
  const fill = { ...original, fit: "fill" as const, zoom: 1 };
  assert.deepEqual(
    dragImageCrop(fill, asset, frame, "pan", { x: 15, y: 45 }),
    fill,
  );
  assert.equal(
    dragImageCrop(fill, asset, { width: 0, height: 0 }, "n", { x: 0, y: 1 }),
    fill,
  );
});

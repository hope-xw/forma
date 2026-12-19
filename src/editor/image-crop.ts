import type { Point } from "../domain/geometry";
import { imageExtent, type ImageAsset, type ImageFill } from "../domain/images";

export type CropHandle =
  "pan" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "e" | "w";
type Size = { width: number; height: number };

export const cropLimit = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(value * 10) / 10));

/** Deltas are in layer coordinates. Image rotation is applied around the viewport center. */
export function dragImageCrop(
  original: ImageFill,
  asset: ImageAsset,
  viewport: Size,
  handle: CropHandle,
  delta: Point,
  fromCenter = false,
): ImageFill {
  const { width, height } = viewport;
  if (!width || !height || original.fit === "tile") return original;
  const extent = imageExtent(original, asset, width, height);
  const angle = ((original.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const unrotate = (x: number, y: number) => ({
    x: cos * x + sin * y,
    y: cos * y - sin * x,
  });
  const offsetX = ((width - extent.width) * original.x) / 100;
  const offsetY = ((height - extent.height) * original.y) / 100;
  const focus = (offset: number, travel: number, fallback: number) =>
    Math.abs(travel) < 0.01
      ? fallback
      : cropLimit((offset / travel) * 100, 0, 100);

  if (handle === "pan") {
    const movement = unrotate(delta.x, delta.y);
    return {
      ...original,
      x: focus(offsetX + movement.x, width - extent.width, original.x),
      y: focus(offsetY + movement.y, height - extent.height, original.y),
    };
  }

  // Project the drag onto the handle's diagonal (or the single active axis).
  const dx = handle.includes("w") ? -width : handle.includes("e") ? width : 0;
  const dy = handle.includes("n") ? -height : handle.includes("s") ? height : 0;
  const deltaScale = (delta.x * dx + delta.y * dy) / (dx * dx + dy * dy);
  const zoom = cropLimit(original.zoom * (1 + deltaScale), 1, 8);
  if (zoom === original.zoom) return original;

  // Keep the same bitmap point beneath the opposite handle, using the actual
  // clamped zoom. Convert back to normalized focal coordinates only at the end.
  const anchor = fromCenter ? { x: 0, y: 0 } : unrotate(-dx / 2, -dy / 2);
  const scale = zoom / original.zoom;
  const nextX = offsetX * scale + (width / 2 + anchor.x) * (1 - scale);
  const nextY = offsetY * scale + (height / 2 + anchor.y) * (1 - scale);
  return {
    ...original,
    zoom,
    x: focus(nextX, width - extent.width * scale, original.x),
    y: focus(nextY, height - extent.height * scale, original.y),
  };
}

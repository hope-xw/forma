import type { Rect, Viewport } from "../../domain/geometry";

/** Keep the action in screen pixels, clear of resize handles and the size label. */
export function selectionActionPosition(
  selection: Rect,
  camera: Viewport,
  surface: { width: number; height: number },
  minimap: boolean,
  occupied: (bounds: Rect) => boolean,
) {
  const width = 66,
    height = 24;
  const x = selection.x * camera.zoom + camera.x;
  const y = selection.y * camera.zoom + camera.y;
  const right = x + selection.width * camera.zoom;
  const bottom = y + selection.height * camera.zoom;
  if (right < 0 || bottom < 0 || x > surface.width || y > surface.height)
    return;
  const midX = (x + right) / 2;
  const midY = (y + bottom - height) / 2;
  const candidates = [
    { left: midX + 45, top: bottom + 6 },
    { left: midX - 45 - width, top: bottom + 6 },
    { left: midX - width / 2, top: y - 36 - height },
    { left: right + 12, top: midY },
    { left: x - 12 - width, top: midY },
  ];
  const position = candidates.find(
    ({ left, top }) =>
      left >= 22 &&
      top >= 22 &&
      left + width <= surface.width - 6 &&
      top + height <= surface.height - 68 &&
      !(
        minimap &&
        left + width > surface.width - 204 &&
        top + height > surface.height - 220
      ) &&
      !occupied({
        x: (left - camera.x - 4) / camera.zoom,
        y: (top - camera.y - 4) / camera.zoom,
        width: (width + 8) / camera.zoom,
        height: (height + 8) / camera.zoom,
      }),
  );
  return position && { ...position, width, height };
}

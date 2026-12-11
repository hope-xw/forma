import {
  createNode,
  type DesignDocument,
  type DesignNode,
} from "../../domain/document";
import { layoutBounds, type Rect } from "../../domain/geometry";
import type { SectionPreview } from "./section-preview-store";

// Free boards use the same bottom edge as compileHtmlSectionInBrowser.
// For auto layout let the normal geometry engine place measured placeholders,
// including padding, gap, row/column alignment and replacement order.
export function sectionPreviewPositions(
  doc: DesignDocument,
  board: DesignNode,
  sections: readonly Pick<SectionPreview, "id" | "replaceNodeId">[],
  heights: ReadonlyMap<string, number>,
) {
  const positions = new Map<string, Rect>();
  const bounds = layoutBounds(doc);
  const boardBox = bounds.get(board.id);
  if (!boardBox) return positions;
  const children = doc.nodes.filter((n) => n.parentId === board.id);
  if (board.style.layout === "free") {
    let next = 0;
    for (const child of children) {
      const b = bounds.get(child.id);
      if (b) next = Math.max(next, b.y - boardBox.y + b.height);
    }
    for (const item of sections) {
      const previous = children.find((n) => n.id === item.replaceNodeId);
      if (item.replaceNodeId && !previous) continue;
      const height = heights.get(item.id) ?? 24;
      positions.set(item.id, {
        x: previous?.style.x ?? 0,
        y: previous?.style.y ?? next,
        width: board.style.width,
        height,
      });
      if (!previous) next += height;
    }
    return positions;
  }
  const nodes = doc.nodes.slice();
  const ids = new Map<string, string>();
  for (const item of sections) {
    const node = createNode("frame", board.id);
    node.style.width = board.style.width;
    node.style.height = heights.get(item.id) ?? 24;
    if (board.style.layout === "column") node.style.widthMode = "fill";
    if (item.replaceNodeId) {
      const index = nodes.findIndex(
        (n) => n.id === item.replaceNodeId && n.parentId === board.id,
      );
      if (index < 0) continue;
      // Preserve the old ID so descendants remain attached in the local layout calculation.
      node.id = item.replaceNodeId;
      nodes[index] = node;
    } else nodes.push(node);
    ids.set(item.id, node.id);
  }
  const projected = layoutBounds({ ...doc, nodes });
  const origin = projected.get(board.id);
  if (!origin) return positions;
  for (const [id, node] of ids) {
    const rect = projected.get(node);
    if (rect)
      positions.set(id, {
        ...rect,
        x: rect.x - origin.x,
        y: rect.y - origin.y,
      });
  }
  return positions;
}

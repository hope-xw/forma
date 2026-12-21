import type { Operation } from "./transaction-schema";
import type { DesignDocument, DesignNode, NodeStyle } from "./document";
import { union, type Rect } from "./geometry";
import { childrenOf, findLayer } from "./scene-index";
import { instanceOwner, selectionRoots, subtreeIds } from "./tree";
import { localTransform, visualBounds } from "./transforms";

// A group derives its bounds from its children on every transaction. Use the
// same resize operation for a canvas handle and a dimension entered in the panel.
export function resizeGroupContents(
  doc: DesignDocument,
  group: DesignNode,
  sx: number,
  sy: number,
  bounds: ReadonlyMap<string, Rect>,
  origin = { x: 0, y: 0 },
) {
  const operations: Operation[] = [];
  if (instanceOwner(doc, group.id)) return operations;
  const pending = [...childrenOf(doc, group.id)];
  for (let i = 0; i < pending.length; i++) {
    const child = pending[i];
    // Instances can be resized at the root. Never patch protected descendants.
    if (!child.instance) pending.push(...childrenOf(doc, child.id));
    const measured = bounds.get(child.id) ?? child.style;
    const { x, y } = child.parentId === group.id ? origin : { x: 0, y: 0 };
    const style: Partial<NodeStyle> = {};
    if (sx !== 1) {
      style.x = x + (child.style.x - x) * sx;
      style.width = Math.max(1, measured.width * sx);
      if (child.style.widthMode && child.parentId === group.id)
        style.widthMode = "fixed";
    }
    if (sy !== 1) {
      style.y = y + (child.style.y - y) * sy;
      style.height = Math.max(1, measured.height * sy);
      if (child.style.heightMode && child.parentId === group.id)
        style.heightMode = "fixed";
    }
    const fontScale = Math.min(sx, sy);
    if (fontScale !== 1 && (child.type === "text" || child.type === "button")) {
      style.fontSize = Math.min(
        500,
        Math.max(1, child.style.fontSize * fontScale),
      );
    }
    if (Object.keys(style).length)
      operations.push({ type: "update", id: child.id, patch: {}, style });
  }
  return operations;
}

export function selectedGroups(doc: DesignDocument, ids: readonly string[]) {
  const groups = selectionRoots(doc, ids).filter(
    (n) => n.type === "group" && !instanceOwner(doc, n.id),
  );
  const members = subtreeIds(
    doc,
    groups.map((g) => g.id),
  );
  const blocked = [...members].some((id) => findLayer(doc, id)?.locked);
  return { groups, members, blocked };
}

export function expandGroupDimensions(
  doc: DesignDocument,
  selection: ReturnType<typeof selectedGroups>,
  ops: Operation[],
  bounds: ReadonlyMap<string, Rect>,
) {
  if (!selection.groups.length) return ops;
  if (selection.blocked) return [];
  const result: Operation[] = [];
  for (const op of ops) {
    if (op.type !== "update" || !op.style || !selection.members.has(op.id)) {
      result.push(op);
      continue;
    }
    const group = selection.groups.find((n) => n.id === op.id);
    if (!group) continue;
    result.push(op);
    // Older files may carry a stale outer box. Match the transaction's
    // child union instead of treating that box as the intrinsic group size.
    const box = union(
      childrenOf(doc, group.id).map((child) => {
        const size = bounds.get(child.id) ?? child.style;
        const rect = {
          x: child.style.x,
          y: child.style.y,
          width: size.width,
          height: size.height,
        };
        return visualBounds(rect, localTransform(child, rect));
      }),
    );
    if (!box) continue;
    const sx =
      op.style.width === undefined || !box.width
        ? 1
        : op.style.width / box.width;
    const sy =
      op.style.height === undefined || !box.height
        ? 1
        : op.style.height / box.height;
    result.push(...resizeGroupContents(doc, group, sx, sy, bounds, box));
  }
  return result;
}

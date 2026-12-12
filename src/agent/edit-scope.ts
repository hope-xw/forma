import type { DesignDocument, DesignNode } from "../domain/document";
import { subtreeIds } from "../domain/tree";

/** Only the editor supplies these IDs. Tool arguments and model summaries grant no scope. */
export interface AgentEditScope {
  selection: string | null;
  selectionCount?: number;
  selectionIds?: string[];
  pinContext?: { targetNodeIds?: string[]; pins: { targetNodeId: string }[] };
  protectedEdits?: ProtectedEdit[];
}

export interface ProtectedEdit {
  nodeId: string;
  fields: string[];
}

export function agentTargets(scope: AgentEditScope, document: DesignDocument) {
  const ids = scope.selectionIds ?? (scope.selection ? [scope.selection] : []);
  const targets = new Set(ids);
  if (
    targets.size !== ids.length ||
    (scope.selectionCount !== undefined &&
      scope.selectionCount !== ids.length) ||
    (scope.selection !== null &&
      (ids.length !== 1 || ids[0] !== scope.selection)) ||
    (ids.length > 0 &&
      document.nodes.reduce(
        (n, node) => n + Number(targets.has(node.id)),
        0,
      ) !== ids.length)
  )
    throw Error("选区已变化或缺少目标图层，请重新选择后再试");
  if (scope.pinContext) {
    const pins = scope.pinContext.pins.map((p) => p.targetNodeId);
    const declared = scope.pinContext.targetNodeIds ?? pins;
    const matches = (group: string[]) =>
      new Set(group).size === targets.size &&
      group.every((id) => targets.has(id));
    if (!ids.length || !matches(declared) || (pins.length && !matches(pins)))
      throw Error("图钉与选区不一致，请重新确认局部修改范围");
  }
  return targets;
}

// A schema round-trip can change property insertion order.
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) =>
        Object.hasOwn(b, key) && same(Reflect.get(a, key), Reflect.get(b, key)),
    )
  );
}

export function changedNodeFields(a: DesignNode, b: DesignNode) {
  const changes: string[] = [];
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === "style") {
      for (const prop of new Set([
        ...Object.keys(a.style),
        ...Object.keys(b.style),
      ]))
        if (!same(Reflect.get(a.style, prop), Reflect.get(b.style, prop)))
          changes.push("style." + prop);
    } else if (!same(Reflect.get(a, key), Reflect.get(b, key)))
      changes.push(key);
  }
  return changes;
}

/** Compare the full transaction result, including propagation from masters and layout.
 * A selected blank board can grow into a new flow, never into other existing boards. */
export function assertAgentWrite(
  scope: AgentEditScope,
  before: DesignDocument,
  after: DesignDocument,
  allowNewBoards = false,
) {
  const targets = agentTargets(scope, before);
  if (!targets.size && !scope.protectedEdits?.length) return;
  const prev = new Map(before.nodes.map((n) => [n.id, n]));
  const next = new Map(after.nodes.map((n) => [n.id, n]));
  if (targets.size) {
    const selected = targets.size === 1 ? prev.get([...targets][0]) : undefined;
    const blank =
      !!selected &&
      !scope.pinContext &&
      selected.type === "frame" &&
      !selected.parentId &&
      !selected.locked &&
      !selected.instance &&
      !before.nodes.some((n) => n.parentId === selected.id);
    const allowed = subtreeIds(before, [...targets]);
    // A single transaction could temporarily unlock a frame, edit an
    // otherwise locked descendant, then restore the original lock flag.
    const locks = before.nodes.filter((n) => n.locked).map((n) => n.id);
    if (locks.length) {
      const lockedBefore = subtreeIds(before, locks);
      const lockedAfter = subtreeIds(after, locks);
      if (
        !same(
          before.nodes.filter((n) => lockedBefore.has(n.id)),
          after.nodes.filter((n) => lockedAfter.has(n.id)),
        )
      )
        throw Error("Agent 不能修改锁定图层或其子层");
    }
    const roots = [...targets];
    if (blank && allowNewBoards) {
      for (const node of after.nodes)
        if (!prev.has(node.id) && !node.parentId && node.type === "frame")
          roots.push(node.id);
    }
    const inResult = subtreeIds(after, roots);
    for (const key of new Set([
      ...Object.keys(before),
      ...Object.keys(after),
    ])) {
      if (key === "revision" || key === "nodes") continue;
      if (
        blank &&
        key === "images" &&
        Object.entries(before.images ?? {}).every(([id, image]) =>
          same(after.images?.[id], image),
        )
      )
        continue;
      if (!same(Reflect.get(before, key), Reflect.get(after, key)))
        throw Error(
          "Agent 修改超出当前选区，不能修改全局变量、全局设计系统、组件库或其他页面",
        );
    }
    for (const n of before.nodes) {
      const updated = next.get(n.id);
      if (!allowed.has(n.id) && !same(n, updated))
        throw Error("Agent 修改超出当前选区");
      if (!updated || !allowed.has(n.id)) continue;
      if (
        !inResult.has(n.id) ||
        (targets.has(n.id) && updated.parentId !== n.parentId)
      )
        throw Error("不能把选区或子层移出原容器");
    }
    for (const n of after.nodes)
      if (!prev.has(n.id) && !inResult.has(n.id))
        throw Error("新增图层必须位于选区内");
    // Anchors outside the selection cannot be reordered relative to a selected
    // root. Reordering children of an authorized container remains legal.
    const anchored = (n: DesignNode) => !n.parentId || !allowed.has(n.parentId);
    const anchors = before.nodes
      .filter((n) => next.has(n.id) && anchored(n))
      .map((n) => n.id);
    const anchorIds = new Set(anchors);
    if (
      !same(
        anchors,
        after.nodes.filter((n) => anchorIds.has(n.id)).map((n) => n.id),
      )
    )
      throw Error("Agent 排序超出当前选区");
  }
  for (const { nodeId, fields } of scope.protectedEdits ?? []) {
    if (targets.has(nodeId)) continue; // The designer directly targeted this layer in this turn.
    const a = prev.get(nodeId),
      b = next.get(nodeId);
    if (!a && !b) continue;
    const conflict =
      a && b
        ? changedNodeFields(a, b).find(
            (field) => fields.includes("*") || fields.includes(field),
          )
        : "图层";
    if (conflict)
      throw Error(
        "已保留手动修改：" +
          (a ?? b)!.name +
          "（" +
          conflict +
          "）。如需覆盖，请直接选中该图层后重新发送。",
      );
  }
}

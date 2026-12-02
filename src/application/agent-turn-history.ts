import type {
  ManualEditSummary,
  PersistedAgentSession,
} from "../agent/harness/types";
import type { Operation } from "../domain/commands";
import {
  cloneDocument,
  type DesignDocument,
  type DesignNode,
} from "../domain/document";
import { commitEditorOperations } from "./geometry-preview";
import type { History } from "./history";

export interface AgentTurnCheckpoint {
  turnId: string;
  baseDoc: DesignDocument;
  basePast: DesignDocument[];
  stepCount: number;
  createdRootIds: string[];
}

export function beginAgentTurn(
  history: History,
  turnId: string,
): AgentTurnCheckpoint {
  return {
    turnId,
    baseDoc: history.present,
    basePast: history.past,
    stepCount: 0,
    createdRootIds: [],
  };
}

export function applyAgentTurnStep(
  history: History,
  checkpoint: AgentTurnCheckpoint,
  operations: Operation[],
): {
  history: History;
  checkpoint: AgentTurnCheckpoint;
  document: DesignDocument;
} {
  if (!operations.length)
    return { history, checkpoint, document: history.present };
  const document = commitEditorOperations(
    history.present,
    operations,
    history.present.revision,
  );
  const roots = operations.flatMap((op) =>
    op.type === "create" && op.node.parentId === null ? [op.node.id] : [],
  );
  return {
    history: { present: document, past: checkpoint.basePast, future: [] },
    checkpoint: {
      ...checkpoint,
      stepCount: checkpoint.stepCount + 1,
      createdRootIds: [...checkpoint.createdRootIds, ...roots],
    },
    document,
  };
}

export function finishAgentTurn(
  history: History,
  checkpoint: AgentTurnCheckpoint,
): History {
  if (!checkpoint.stepCount || history.present === checkpoint.baseDoc)
    return {
      present: history.present,
      past: checkpoint.basePast,
      future: history.future,
    };
  return {
    present: history.present,
    past: [...checkpoint.basePast.slice(-99), checkpoint.baseDoc],
    future: [],
  };
}

export function rollbackAgentTurn(
  history: History,
  checkpoint: AgentTurnCheckpoint,
): History {
  return {
    present: {
      ...cloneDocument(checkpoint.baseDoc),
      revision: history.present.revision + 1,
    },
    past: checkpoint.basePast,
    future: [],
  };
}

type NodeDigest = NonNullable<PersistedAgentSession["lastNodeDigest"]>;
const digestLimit = 600;

function digestEntry({
  name,
  parentId,
  text,
  style,
}: DesignNode): NodeDigest[string] {
  const { x, y, width, height, fill, color } = style;
  return {
    name,
    parentId,
    ...(text && { text }),
    x,
    y,
    width,
    height,
    fill,
    color,
  };
}

export function captureNodeDigest(doc: DesignDocument): NodeDigest {
  let nodes = doc.nodes;
  if (nodes.length > digestLimit) {
    const roots = nodes.filter((n) => n.parentId === null);
    roots.sort(
      (a, b) => Number(b.type === "frame") - Number(a.type === "frame"),
    );
    const rootIds = new Set(roots.map((n) => n.id));
    const direct: DesignNode[] = [],
      nested: DesignNode[] = [];
    for (const n of nodes) {
      if (n.parentId !== null)
        (rootIds.has(n.parentId) ? direct : nested).push(n);
    }
    nodes = roots.concat(direct, nested).slice(0, digestLimit);
  }
  return Object.fromEntries(nodes.map((n) => [n.id, digestEntry(n)]));
}

function excerpt(text = "") {
  return text.length > 60 ? text.slice(0, 59) + "…" : text;
}

export function computeManualEditDiff(
  prevDigest: PersistedAgentSession["lastNodeDigest"] | undefined,
  currentDoc: DesignDocument,
  maxItems = 20,
): ManualEditSummary[] {
  if (!prevDigest || maxItems <= 0) return [];
  const changes: ManualEditSummary[] = [];
  const current = new Map(currentDoc.nodes.map((n) => [n.id, n]));
  const entries = Object.entries(prevDigest);
  for (const [nodeId, before] of entries) {
    const node = current.get(nodeId);
    if (!node) {
      changes.push({
        kind: "removed",
        nodeId,
        name: before.name,
        detail: "已删除图层",
      });
    } else {
      const {
        name,
        parentId,
        text,
        style: { x, y, width, height, fill, color },
      } = node;
      const details: string[] = [];
      const moved =
        before.x !== x || before.y !== y || before.parentId !== parentId;
      if (before.parentId !== parentId)
        details.push("父图层 " + (parentId ?? "画布"));
      if (before.x !== x || before.y !== y) details.push(`位置 (${x}, ${y})`);
      if (before.name !== name)
        details.push(`名称「${excerpt(before.name)}→${excerpt(name)}」`);
      if ((before.text ?? "") !== text)
        details.push(`文案「${excerpt(before.text)}→${excerpt(text)}」`);
      if (before.width !== width || before.height !== height)
        details.push(`尺寸 ${width}×${height}`);
      if (before.fill !== fill) details.push("填充 " + fill);
      if (before.color !== color) details.push("文字颜色 " + color);
      if (details.length)
        changes.push({
          kind: moved ? "moved" : "updated",
          nodeId,
          name,
          detail: details.join("，"),
        });
    }
    if (changes.length >= maxItems) return changes;
  }
  // Sampling fills roots, then children of roots, then deeper layers. Only
  // report additions in tiers the previous snapshot is known to cover.
  const complete = entries.length < digestLimit;
  const allRoots = complete || entries.some(([, n]) => n.parentId !== null);
  const allDirect =
    complete ||
    entries.some(
      ([, n]) =>
        n.parentId !== null &&
        Object.hasOwn(prevDigest, n.parentId) &&
        prevDigest[n.parentId].parentId !== null,
    );
  for (const node of currentDoc.nodes) {
    const covered =
      complete ||
      (node.parentId === null
        ? allRoots
        : allDirect && current.get(node.parentId)?.parentId === null);
    if (covered && !Object.hasOwn(prevDigest, node.id))
      changes.push({
        kind: "added",
        nodeId: node.id,
        name: node.name,
        detail: "新增图层",
      });
    if (changes.length >= maxItems) break;
  }
  return changes;
}

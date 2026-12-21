import { changedNodeFields, type ProtectedEdit } from "../domain/edit-scope";
import type {
  ManualEditSummary,
  PersistedAgentSession,
} from "../contracts/agent-session";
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
const legacyDigestLimit = 600;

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
  // Retain every layer for write protection; limit only the text sent to the model.
  return Object.fromEntries(
    structuredClone(doc.nodes).map((n) => [
      n.id,
      { ...digestEntry(n), snapshot: n },
    ]),
  );
}

type FileIdentity = {
  expectedDocumentEpoch?: number;
  expectedLifetimeToken?: string;
};

/** An explicit import (even with identical IDs), or undo across that import,
 * advances the storage epoch. Ordinary edits and their undo keep the epoch. */
function matchesFile(
  session: PersistedAgentSession | null,
  doc: DesignDocument,
  identity: FileIdentity,
): session is PersistedAgentSession {
  return (
    session?.documentId === doc.id &&
    session.lastDigestEpoch === identity.expectedDocumentEpoch &&
    session.lastDigestLifetime === identity.expectedLifetimeToken
  );
}

export function manualEditBaseline(
  session: PersistedAgentSession | null,
  doc: DesignDocument,
  identity: FileIdentity,
) {
  if (!matchesFile(session, doc, identity))
    return { priorDigest: undefined, carried: undefined };
  // The first page of a legacy single-page document becomes "first" when
  // another page is added (domain/pages.ts).
  const pageId = doc.activePage ?? "first";
  if ((session.lastDigestPageId ?? "first") === pageId)
    return {
      priorDigest: session.lastNodeDigest,
      carried: session.protectedEdits,
    };
  const pages = session.inactivePageBaselines;
  const prior =
    pages && Object.hasOwn(pages, pageId) ? pages[pageId] : undefined;
  if (prior)
    return { priorDigest: prior.digest, carried: prior.protectedEdits };
  // Old sessions kept already detected fields in one cross-page list.
  const ids = new Set(doc.nodes.map((node) => node.id));
  return {
    priorDigest: undefined,
    carried: session.protectedEdits?.filter((edit) => ids.has(edit.nodeId)),
  };
}

/** Retain one local baseline per visited page. Do not duplicate the active
 * page, retain deleted pages or reuse a checkpoint across file replacements. */
export function captureManualEditBaseline(
  session: PersistedAgentSession,
  doc: DesignDocument,
  identity: FileIdentity,
  protectedEdits: ProtectedEdit[],
) {
  const current = doc.activePage ?? "first";
  const previous = session.lastDigestPageId ?? "first";
  const others = new Map<
    string,
    NonNullable<PersistedAgentSession["inactivePageBaselines"]>[string]
  >();
  if (matchesFile(session, doc, identity)) {
    const pages = session.inactivePageBaselines;
    for (const { id } of doc.pages ?? []) {
      if (id === current) continue;
      if (id === previous && session.lastNodeDigest)
        others.set(id, {
          digest: session.lastNodeDigest,
          protectedEdits: session.protectedEdits,
        });
      else if (pages && Object.hasOwn(pages, id)) others.set(id, pages[id]);
    }
  }
  return {
    lastNodeDigest: captureNodeDigest(doc),
    lastDigestPageId: doc.activePage,
    lastDigestEpoch: identity.expectedDocumentEpoch,
    lastDigestLifetime: identity.expectedLifetimeToken,
    protectedEdits,
    inactivePageBaselines: others.size ? Object.fromEntries(others) : undefined,
  };
}

/** Protected fields persist across intervening turns. They can be overwritten
 * only when the designer explicitly targets that very node, not its parent. */
export function protectManualEdits(
  previous: NodeDigest | undefined,
  doc: DesignDocument,
  carried: ProtectedEdit[] = [],
): ProtectedEdit[] {
  if (!previous) return carried;
  const edits = new Map(
    carried.map(({ nodeId, fields }) => [nodeId, new Set(fields)]),
  );
  const current = new Set(doc.nodes.map((n) => n.id));
  function protect(id: string, fields: string[]) {
    if (!fields.length) return;
    const prior = edits.get(id) ?? new Set<string>();
    for (const field of fields) prior.add(field);
    edits.set(id, prior);
  }
  for (const [id, entry] of Object.entries(previous))
    if (!current.has(id) && entry.snapshot) protect(id, ["*"]);
  for (const node of doc.nodes) {
    const before = Object.hasOwn(previous, node.id)
      ? previous[node.id].snapshot
      : undefined;
    // Old sampled snapshots have no reliable record of style fields.
    protect(node.id, before ? changedNodeFields(before, node) : ["*"]);
  }
  return Array.from(edits, ([nodeId, fields]) => ({
    nodeId,
    fields: [...fields],
  }));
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
      if (before.snapshot) {
        const known = new Set([
          "name",
          "parentId",
          "text",
          "style.x",
          "style.y",
          "style.width",
          "style.height",
          "style.fill",
          "style.color",
        ]);
        for (const field of changedNodeFields(before.snapshot, node)) {
          if (known.has(field)) continue;
          if (field === "style.fontSize")
            details.push("字号 " + node.style.fontSize);
          else if (field === "style.opacity")
            details.push("透明度 " + (node.style.opacity ?? 1));
          else if (field === "style.rotation")
            details.push("旋转 " + (node.style.rotation ?? 0) + "°");
          else details.push(field + " 已调整");
        }
      }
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
  // Older sampled snapshots filled roots, children, then deeper layers. Only
  // report additions in tiers the previous snapshot is known to cover.
  const complete =
    entries.length < legacyDigestLimit || !!entries[0]?.[1].snapshot;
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

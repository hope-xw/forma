import type { DesignDocument, DesignNode } from "../../domain/document";
import type { DesignTaskPlan } from "../harness/types";

// Only send small, visible, in-scope identifiers and labels. Never send a
// different page's screenshot, image bytes, vector paths or the full document.
export function collectVisualEvidence(
  document: DesignDocument,
  boardId: string,
  plan?: DesignTaskPlan,
) {
  const byParent = new Map<string | null, DesignNode[]>();
  for (const n of document.nodes) {
    const group = byParent.get(n.parentId);
    if (group) group.push(n);
    else byParent.set(n.parentId, [n]);
  }
  const briefScreen = plan?.screens.find((s) => s.artboardId === boardId);
  const observed = new Set<string>();
  function scan(id: string) {
    const nodes: DesignNode[] = [];
    const stack = [...(byParent.get(id) ?? [])].reverse();
    while (stack.length) {
      const n = stack.pop()!;
      if (observed.has(n.id) || n.hidden || n.style.opacity === 0) continue;
      observed.add(n.id);
      nodes.push(n);
      const children = byParent.get(n.id);
      if (children)
        for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
    }
    return nodes;
  }
  const target = scan(boardId);
  const media = target.filter(
    (n) =>
      !!n.image &&
      n.image.opacity !== 0 &&
      n.style.width >= 64 &&
      n.style.height >= 64,
  );
  const images = new Map(
    media.map((n) => [n.image!.assetId, new Set<string>()]),
  );
  // Sibling media are compared by identity; their private copy never leaves the document.
  if (images.size)
    for (const s of plan?.screens ?? []) {
      if (!s.artboardId || s.artboardId === boardId) continue;
      for (const n of scan(s.artboardId))
        if (n.image && n.image.opacity !== 0)
          images.get(n.image.assetId)?.add(s.title.slice(0, 80));
    }
  const label = (value: string) =>
    value.replace(/\s+/g, " ").trim().slice(0, 90);
  return {
    role: briefScreen?.role,
    sections: target
      .filter((n) => n.parentId === boardId)
      .slice(0, 12)
      .map((n) => ({ nodeId: n.id, name: label(n.name) })),
    visibleCopy: target
      .filter((n) => n.text.trim())
      .slice(0, 18)
      .map((n) => ({ nodeId: n.id, text: label(n.text) })),
    prominentImages: media.slice(0, 10).map((n) => ({
      nodeId: n.id,
      name: label(document.images?.[n.image!.assetId]?.name ?? n.name),
      alsoOn: [...(images.get(n.image!.assetId) ?? [])].slice(0, 5),
    })),
  };
}

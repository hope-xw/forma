import type { DesignDocument, DesignNode } from "../domain/document";
import { subtreeIds } from "../domain/tree";
export interface ExportTarget {
  nodeId: string;
  nodeName: string;
  nodeType: DesignNode["type"];
  format: "png" | "jpeg" | "webp" | "svg";
  scale: number;
  suffix: string;
  /** Relative ZIP path, preserving safe `/` subfolders and suffixes. */
  path: string;
}

function sanitizePathSegments(name: string): string {
  const parts = name
    .replace(/\\/g, "/")
    .split("/")
    .map((segment) =>
      segment
        .replace(/[<>:"|?*\u0000-\u001f]/g, "_")
        .trim()
        .replace(/^\.+/, "")
        .replace(/[. ]+$/, ""),
    )
    .filter(
      (segment) => segment.length > 0 && segment !== "." && segment !== "..",
    );
  return parts.length ? parts.join("/") : "Forma";
}

function sanitizeSuffix(suffix: string): string {
  return suffix.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").trim();
}

/** A blank suffix follows scale. Keep the existing 1x asset name without a suffix. */
export function nodeExportTargets(
  node: DesignNode,
  settings: NonNullable<DesignNode["exportSettings"]>,
  usedPaths = new Set<string>(),
): ExportTarget[] {
  const baseName = sanitizePathSegments(node.name);
  return settings.map(({ format, scale, suffix }) => {
    const manual = sanitizeSuffix(suffix ?? "");
    const automatic = scale === 1 ? "" : `@${scale}x`;
    const stem = baseName + (manual || automatic);
    let path = `${stem}.${format}`;
    // Preserve the legacy fallback for duplicate unsuffixed 1x assets.
    if (usedPaths.has(path) && !manual && scale === 1)
      path = `${stem}@1x.${format}`;
    for (let i = 2; usedPaths.has(path); i++) path = `${stem}-${i}.${format}`;
    usedPaths.add(path);
    return {
      nodeId: node.id,
      nodeName: node.name,
      nodeType: node.type,
      format,
      scale,
      suffix: manual,
      path,
    };
  });
}

/**
 * Collect all batch export targets for a document (or optional node subset):
 * includes every node with `exportSettings` and every `slice` node, preserving
 * safe `/` subfolders from layer names and configured suffixes.
 */
export function collectExportTargets(
  doc: DesignDocument,
  nodeIds?: string[],
): ExportTarget[] {
  const scope = nodeIds?.length ? subtreeIds(doc, nodeIds) : null;
  const candidates = doc.nodes.filter(
    (n) => !n.hidden && (!scope || scope.has(n.id)),
  );

  const selected = candidates.filter(
    (n) => (n.exportSettings?.length ?? 0) > 0 || n.type === "slice",
  );

  // If explicit nodeIds were provided and none in their subtrees carry exportSettings/slices,
  // still allow direct export of the requested nodes at default 1x SVG.
  const effectiveNodes =
    selected.length > 0 || !nodeIds?.length
      ? selected
      : doc.nodes.filter((n) => !n.hidden && nodeIds.includes(n.id));

  const usedPaths = new Set<string>();
  const targets: ExportTarget[] = [];

  for (const node of effectiveNodes) {
    const settings = node.exportSettings?.length
      ? node.exportSettings
      : [{ id: "default", format: "svg" as const, scale: 1, suffix: "" }];

    targets.push(...nodeExportTargets(node, settings, usedPaths));
  }

  return targets;
}

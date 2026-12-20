import { zipSync, strToU8 } from "fflate";
import type { DesignDocument } from "../domain/document";
import { exportNodeAsRaster, exportNodeToSvg } from "./static-export";

import {
  collectExportTargets,
  type ExportTarget,
} from "../application/export-targets";
export {
  nodeExportTargets,
  collectExportTargets,
  type ExportTarget,
} from "../application/export-targets";
export interface BatchExportOptions {
  /** Optional custom rasterizer (e.g., for headless/Node test verification). */
  rasterize?: (
    doc: DesignDocument,
    nodeId: string,
    options: { format: "png" | "jpeg" | "webp"; scale: number },
  ) => Promise<Uint8Array>;
}

/**
 * Batch-export all collected targets (nodes with `exportSettings` and `slice` nodes)
 * into a single ZIP archive preserving `/` subfolders and configured suffixes.
 */
export async function exportBatchZip(
  doc: DesignDocument,
  nodeIds?: string[],
  options: BatchExportOptions = {},
): Promise<Uint8Array> {
  return exportTargetZip(doc, collectExportTargets(doc, nodeIds), options);
}

/** Write the records displayed by the picker, including their resolved paths. */
export async function exportTargetZip(
  doc: DesignDocument,
  targets: readonly ExportTarget[],
  options: BatchExportOptions = {},
): Promise<Uint8Array> {
  const entries: Record<string, Uint8Array> = {};

  for (const target of targets) {
    if (target.format === "svg") {
      const svg = exportNodeToSvg(doc, target.nodeId, target.scale);
      entries[target.path] = strToU8(svg);
    } else if (options.rasterize) {
      entries[target.path] = await options.rasterize(doc, target.nodeId, {
        format: target.format,
        scale: target.scale,
      });
    } else {
      const blob = await exportNodeAsRaster(doc, target.nodeId, {
        format: target.format,
        scale: target.scale,
      });
      entries[target.path] = new Uint8Array(await blob.arrayBuffer());
    }
  }

  return zipSync(entries, { level: 6 });
}

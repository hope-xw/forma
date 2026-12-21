import type { DesignDocument } from "../domain/document";

// The ledger only needs record headers. Decoding assets, partitions and deleted
// files belongs to the document readers, never to a memory or catalog check.
export const partStore = "document-parts",
  assetStore = "document-assets";
export interface LocalSnapshot {
  format: "parts-v1";
  generation: number;
  chunks: number;
  assets: string[];
}
export type StoredSnapshot = LocalSnapshot | DesignDocument;
export function isPartitioned(
  s: StoredSnapshot | undefined,
): s is LocalSnapshot {
  return (
    !!s && typeof s === "object" && "format" in s && s.format === "parts-v1"
  );
}
export function isValidGeneration(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

// Reserve a namespace inside the existing documents store. The manifest and both
// snapshots participate in the same IDB transaction as the catalog removal.
export const trashPrefix = "__forma_internal_trash__:";

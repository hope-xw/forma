import type { ReplacementBackup } from "../application/ports/files";
import { parseDocument, type DesignDocument } from "../domain/document";
import {
  nativeTextParts,
  splitDocument,
  useLargeDocumentFormat,
} from "./document-parts";
import {
  query,
  readSnapshot,
  writeSnapshot,
  type StoredSnapshot,
} from "./storage-parts";
import { checkImageMetadata, verifyEncodedAsset } from "./verified-asset";
export { type ReplacementBackup } from "../application/ports/files";

export function replacementCopy(original: DesignDocument, date = new Date()) {
  const stamp = date.toLocaleTimeString("zh-CN", { hour12: false });
  const prefix = "替换前 · ";
  const suffix = " · " + stamp;
  const stem = original.name
    .slice(0, 200 - prefix.length - suffix.length)
    .replace(/[\uD800-\uDBFF]$/, "");
  return { ...original, name: prefix + stem.trimEnd() + suffix };
}

export async function verifyReplacementAssets(document: DesignDocument) {
  const sizes = new Map<string, { width: number; height: number }>();
  for (const [id, data] of splitDocument(document).assets) {
    const size = await verifyEncodedAsset(id, data);
    if (size) sizes.set(id, size);
  }
  checkImageMetadata(document, sizes);
}

export function ensureReplacementCurrent(backup: ReplacementBackup) {
  if (!backup.stillCurrent()) throw new Error("当前稿已变更，请重新选择文件。");
}

// The backup has its own file key, lifetime and asset rows. A failed readback,
// quota error or stale origin aborts the same transaction as the replacement.
export async function stageReplacementBackup(
  tx: IDBTransaction,
  store: IDBObjectStore,
  key: string,
  lifetimeToken: string,
  document: DesignDocument,
) {
  const current = useLargeDocumentFormat(document)
    ? await writeSnapshot(tx, key, 1, splitDocument(document), new Set())
    : document;
  await query(
    store.add(
      { generation: 1, replacementEpoch: 1, lifetimeToken, current },
      key,
    ),
  );
  const copy = await query<{ current: StoredSnapshot } | undefined>(
    store.get(key),
  );
  if (!copy) throw new Error("未能写入替换前的副本。");
  const restored = parseDocument(await readSnapshot(tx, key, copy.current));
  // Normalize optional properties and field order on both sides of the comparison.
  const expected = nativeTextParts(parseDocument(document));
  for (const part of nativeTextParts(restored)) {
    if (expected.next().value !== part)
      throw new Error("替换前的副本校验失败。");
  }
  if (!expected.next().done) throw new Error("替换前的副本不完整。");
}

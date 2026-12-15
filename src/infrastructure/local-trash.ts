import { z } from "zod";
import { parseDocument, type DesignDocument } from "../domain/document";
import { nativeTextParts } from "../domain/document-parts";
import { query, transactionDone } from "./indexed-db";
import { nativeDocumentBlob, readNativeDocument } from "./native-document";

// Reserve a namespace inside the existing documents store. The manifest and both
// snapshots participate in the same IDB transaction as the catalog removal.
export const trashPrefix = "__forma_internal_trash__:";
const indexKey = trashPrefix + "index";
const metadata = z.object({
  id: z.uuid(),
  name: z.string(),
  deletedAt: z.number(),
  bytes: z.number().int().positive(),
  pages: z.number().int().positive(),
  project: z.object({ id: z.string(), name: z.string() }).nullable(),
});
const indexSchema = z.array(metadata);
export type DeletedFile = z.infer<typeof metadata>;

interface Versions {
  current: ArrayBuffer;
  previous?: ArrayBuffer;
}

export interface PreparedDeletion {
  info: DeletedFile;
  versions: Versions;
  generation: number;
  updatedAt: number;
}

export function restoredFileName(name: string, taken: Set<string>) {
  if (!taken.has(name)) return name;
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? "（恢复）" : "（恢复 " + i + "）";
    const base = name
      .slice(0, 120 - suffix.length)
      .replace(/[\uD800-\uDBFF]$/, "");
    const candidate = base + suffix;
    if (!taken.has(candidate)) return candidate;
  }
}

// Both inputs are schema-normalized. Compare the same canonical stream used by
// native saves without joining large files into one string.
export function sameDocument(left: DesignDocument, right: DesignDocument) {
  const expected = nativeTextParts(left);
  for (const part of nativeTextParts(right))
    if (expected.next().value !== part) return false;
  return !!expected.next().done;
}

async function verifiedBlob(doc: DesignDocument) {
  const blob = nativeDocumentBlob(doc);
  // The native reader verifies the embedded assets, including library media.
  const decoded = await readNativeDocument(blob);
  if (!sameDocument(doc, decoded))
    throw new Error("无法核对恢复副本，未移除文件");
  // WebKit private stores reject Blob values. IndexedDB accepts binary buffers.
  return blob.arrayBuffer();
}

export async function prepareDeletion(
  current: unknown,
  previous: unknown,
  expected: {
    name: string;
    generation: number;
    updatedAt: number;
    project: DeletedFile["project"];
    active?: DesignDocument;
  },
): Promise<PreparedDeletion> {
  const doc = parseDocument(current);
  if (doc.name !== expected.name)
    throw new Error("文件名已改变，请刷新文件列表后重试");
  if (expected.active && !sameDocument(doc, parseDocument(expected.active)))
    throw new Error("当前稿还没有保存或已在别处修改，请先保存或下载副本");
  const versions: Versions = { current: await verifiedBlob(doc) };
  if (previous !== undefined)
    versions.previous = await verifiedBlob(parseDocument(previous));
  return {
    generation: expected.generation,
    updatedAt: expected.updatedAt,
    versions,
    info: metadata.parse({
      id: crypto.randomUUID(),
      deletedAt: Date.now(),
      name: doc.name,
      pages: doc.pages?.length ?? 1,
      bytes: versions.current.byteLength + (versions.previous?.byteLength ?? 0),
      project: expected.project,
    }),
  };
}

export async function deletedFiles(
  store: IDBObjectStore,
): Promise<DeletedFile[]> {
  const raw: unknown = await query(store.get(indexKey));
  if (raw === undefined) return [];
  const parsed = indexSchema.safeParse(raw);
  if (!parsed.success)
    throw new Error("最近删除记录损坏，请保留本机数据并重试");
  return parsed.data;
}

export async function stageDeletion(
  store: IDBObjectStore,
  copy: PreparedDeletion,
) {
  const records = await deletedFiles(store);
  await query(store.add(copy.versions, trashPrefix + copy.info.id));
  await readVersions(store, copy.info);
  await query(store.put([copy.info, ...records], indexKey));
}

async function readVersions(store: IDBObjectStore, info: DeletedFile) {
  const raw = await query<Versions | undefined>(
    store.get(trashPrefix + info.id),
  );
  if (
    !(raw?.current instanceof ArrayBuffer) ||
    (raw.previous !== undefined && !(raw.previous instanceof ArrayBuffer)) ||
    raw.current.byteLength + (raw.previous?.byteLength ?? 0) !== info.bytes
  )
    throw new Error("恢复文件不完整，仍为你保留原记录");
  return raw;
}

const missing = "此文件已恢复或已永久删除，请刷新列表";
export async function readDeletedFile(store: IDBObjectStore, id: string) {
  const info = (await deletedFiles(store)).find((row) => row.id === id);
  if (!info) throw new Error(missing);
  const raw = await readVersions(store, info);
  const current = await readNativeDocument(new Blob([raw.current]));
  const previous = raw.previous
    ? await readNativeDocument(new Blob([raw.previous]))
    : undefined;
  return { info, current, previous };
}

export async function clearDeletedFile(store: IDBObjectStore, id: string) {
  const tx = store.transaction;
  const done = transactionDone(tx);
  void done.catch(() => {});
  try {
    const records = await deletedFiles(store);
    const kept = records.filter((row) => row.id !== id);
    if (kept.length === records.length) throw new Error(missing);
    if (kept.length) store.put(kept, indexKey);
    else store.delete(indexKey);
    store.delete(trashPrefix + id);
    await done;
  } catch (err) {
    try {
      tx.abort();
    } catch {
      /* Already closed. */
    }
    await done.catch(() => {});
    throw err;
  }
}

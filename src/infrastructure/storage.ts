import type {
  DocumentRepository,
  FileSummary,
  SaveOptions,
} from "../application/ports/files";

import { parseDocument, type DesignDocument } from "../domain/document";
export {
  type FileSummary,
  type LocalFileSummary,
} from "../application/ports/files";
export { type DocumentRepository } from "../application/ports/files";

import {
  beginWorkspaceScopeFence,
  endWorkspaceScopeFence,
} from "./workspace-fences";
import {
  withFenceOpClaim,
  isFallbackFenceOp,
  verifyFallbackFenceClaim,
} from "./fence-claims";
import { withDocumentIdentityGuard } from "./document-identity";

import {
  storeName,
  catalogName,
  summary,
  pendingCleanupRecordKey,
  pendingFenceRecordKey,
  internalKey,
  checkFileKey,
  retiredLegacyKeys,
  retireLegacyKey,
  retryLegacyRemovals,
  legacyCleanupKeys,
  cleanupIntents,
  fenceIntents,
  forgetLegacyCleanup,
  deletionFenceClaims,
  storedDocumentId,
  readFileLifetime,
  type FileRecord,
  type CleanupIntent,
  type FenceIntent,
} from "./file-ledger";
export {
  acknowledgeFileCommit,
  authorizeFileCommit,
  checkArchiveFile,
  checkDeleteFenceOp,
  checkPendingFileDeletion,
  isFileCommitAuthorized,
  readLiveFileState,
  canReplayFileMemory,
} from "./file-ledger";
export { withDocumentIdentityGuard } from "./document-identity";
import { splitDocument, useLargeDocumentFormat } from "./document-parts";
import { verifyEncodedAsset, checkImageMetadata } from "./verified-asset";
import { nativeDocumentBlob } from "./native-document";
import {
  clearDeletedFile,
  deletedFiles,
  prepareDeletion,
  readDeletedFile,
  restoredFileName,
  sameDocument,
  stageDeletion,
  trashPrefix,
} from "./local-trash";
import {
  ensureReplacementCurrent,
  stageReplacementBackup,
  verifyReplacementAssets,
} from "./replacement-backup";
import {
  assignFileToProject,
  getFileProjectSpace,
  listProjectSpaces,
  clearFileMemoryTombstone,
  fileRecovery,
} from "./workspace-persistence";
import { FileLifetimeMismatchError } from "../application/ports/memory";
import { withFileProjectScopeLock } from "./project-memory-repository";
import {
  query,
  readSnapshot,
  readPreviewSnapshot,
  writeSnapshot,
  isPartitioned,
  isValidGeneration,
  transactionDone,
  partStore,
  assetStore,
  partitionRange,
  type StoredSnapshot,
} from "./storage-parts";

const {
  openDatabase,
  withCleanupLock,
  flushFileCleanup,
  flushFenceIntent,
  finishDeletedFileCleanup,
} = fileRecovery;
export const {
  assertFileMemoryWritable,
  checkCatalogFile,
  flushPendingFileMemoryCleanups,
} = fileRecovery;

type ImageSize = { width: number; height: number };
interface CachedAsset {
  data: string;
  dimensions?: ImageSize;
  // A normal load remembers stored metadata without hashing the payload.
  ok?: boolean;
}

function addAssetPayload(
  assets: Map<string, Set<string>>,
  id: string,
  data: string,
) {
  const payloads = assets.get(id);
  if (payloads) payloads.add(data);
  else assets.set(id, new Set([data]));
}

async function readablePartitionGeneration(
  tx: IDBTransaction,
  key: string,
  snapshot: StoredSnapshot | undefined,
  baseline: number,
  verifiedAsset: (id: string, data: string) => CachedAsset | undefined,
  fallbackAssets?: ReadonlyMap<string, string>,
): Promise<number | undefined> {
  if (!isPartitioned(snapshot) || !isValidGeneration(snapshot.generation))
    return undefined;
  if (snapshot.generation <= baseline) return snapshot.generation;
  try {
    // A damaged manifest can list extra assets that the assembled document omits.
    const manifestAssets = new Map<string, string>();
    const assets = new Map<string, Set<string>>();
    for (const id of new Set(snapshot.assets)) {
      if (!/^(img|font)-[a-f0-9]{64}$/.test(id)) return undefined;
      const data =
        fallbackAssets?.get(id) ??
        (await query<unknown>(tx.objectStore(assetStore).get([key, id])));
      if (typeof data !== "string") return undefined;
      manifestAssets.set(id, data);
      addAssetPayload(assets, id, data);
    }
    const doc = parseDocument(
      await readSnapshot(tx, key, snapshot, manifestAssets),
    );
    for (const scope of [doc, ...Object.values(doc.libraries ?? {})])
      for (const table of [scope.images, scope.fonts])
        for (const [id, asset] of Object.entries(table ?? {}))
          addAssetPayload(assets, id, asset.data);
    const sizes = new Map<string, ImageSize>();
    let readable = true;
    for (const [id, payloads] of assets)
      for (const data of payloads) {
        const entry = verifiedAsset(id, data);
        if (!entry?.ok) readable = false;
        else if (entry.dimensions) sizes.set(id, entry.dimensions);
      }
    if (!readable) return undefined;
    checkImageMetadata(doc, sizes);
    return snapshot.generation;
  } catch (error) {
    if (isTransientStorageReadError(error)) throw error;
    return undefined;
  }
}

function partitionAssetIds(snapshot: StoredSnapshot | undefined): string[] {
  return isPartitioned(snapshot) && Array.isArray(snapshot.assets)
    ? snapshot.assets.filter((id): id is string => typeof id === "string")
    : [];
}

async function pruneDocumentParts(
  parts: IDBObjectStore,
  fileKey: string,
  live: Set<number>,
) {
  const range =
    typeof IDBKeyRange === "undefined" ? undefined : partitionRange(fileKey);
  function prune(key: IDBValidKey) {
    if (
      Array.isArray(key) &&
      key[0] === fileKey &&
      (!isValidGeneration(key[1]) || !live.has(key[1]))
    )
      parts.delete(key);
  }
  if (typeof parts.getAllKeys === "function") {
    for (const key of await query(parts.getAllKeys(range))) prune(key);
    return;
  }
  if (!live.size && range) {
    parts.delete(range);
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const request = parts.openCursor(range);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve();
      prune(cursor.key);
      cursor.continue();
    };
  });
}

let recentCatalog: FileSummary[] = [];
function upsertCatalog(entry: FileSummary) {
  recentCatalog = [
    entry,
    ...recentCatalog.filter((item) => item.key !== entry.key),
  ].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function cachedRecentFiles(): FileSummary[] {
  return recentCatalog;
}

const transientReadErrors = new Set([
  "UnknownError",
  "AbortError",
  "InvalidStateError",
  "TransactionInactiveError",
  "SecurityError",
  "QuotaExceededError",
  "ReadOnlyError",
  "TimeoutError",
  "NotAllowedError",
]);
function isTransientStorageReadError(error: unknown): boolean {
  const seen = new Set<object>();
  while (error && typeof error === "object" && !seen.has(error)) {
    if (
      ("name" in error && transientReadErrors.has(String(error.name))) ||
      (error instanceof DOMException &&
        error.name !== "SyntaxError" &&
        error.name !== "InvalidCharacterError")
    )
      return true;
    seen.add(error);
    error = "cause" in error ? error.cause : undefined;
  }
  return false;
}
/** Each write verifies the loaded generation and retains the preceding complete snapshot atomically. */
export class BrowserDocumentRepository implements DocumentRepository {
  private generation = 0;
  private loadFailedWithoutBaseline = false;
  private failedLoadBaseline?: { generation: number; lifetimeToken?: string };
  private recoveryBaseline?: { generation: number; lifetimeToken?: string };
  private lifetimeToken?: string;
  private documentEpoch?: number;
  private queue: Promise<void> = Promise.resolve();
  constructor(readonly key = "forma.document.v1") {
    checkFileKey(key);
  }
  getLifetimeToken(): string | undefined {
    return this.lifetimeToken;
  }
  getDocumentEpoch(): number | undefined {
    return this.documentEpoch;
  }
  private database() {
    return openDatabase();
  }
  private knownAssets = new Map<string, CachedAsset>();
  private async read(
    which: "current" | "previous",
    remember = false,
  ): Promise<DesignDocument | null> {
    const db = await this.database(),
      tx = db.transaction([storeName, catalogName, partStore, assetStore]);
    const [record, entry] = await Promise.all([
      query<FileRecord | undefined>(tx.objectStore(storeName).get(this.key)),
      remember || which === "previous"
        ? query<FileSummary | undefined>(
            tx.objectStore(catalogName).get(this.key),
          )
        : undefined,
    ]);
    if (!record) {
      if (remember) {
        this.generation = 0;
        this.lifetimeToken = undefined;
        this.documentEpoch = undefined;
        this.failedLoadBaseline = this.recoveryBaseline = undefined;
      }
      return null;
    }
    const token = record.lifetimeToken ?? entry?.lifetimeToken;
    const observed = { generation: record.generation, lifetimeToken: token };
    if (which === "previous" && this.loadFailedWithoutBaseline) {
      let readable = false;
      if (record.current) {
        try {
          parseDocument(await readSnapshot(tx, this.key, record.current));
          readable = true;
        } catch (error) {
          // A denied or aborted read cannot prove that this generation is corrupt.
          if (isTransientStorageReadError(error)) throw error;
        }
      }
      if (readable)
        throw new Error("原文件当前版本可读，请刷新页面打开最新版本");
      this.failedLoadBaseline = observed;
      this.loadFailedWithoutBaseline = false;
    }
    if (remember) {
      this.recoveryBaseline = undefined;
      if (!record.current) {
        this.failedLoadBaseline = observed;
        throw new Error("当前设计快照缺失，请从文件菜单恢复上个版本");
      }
    }
    if (remember && !token) {
      // Backfill a legacy file, then bind to a fresh, single-transaction snapshot.
      await readFileLifetime(db, this.key);
      return this.read(which, true);
    }
    const snapshot = record[which];
    if (!snapshot) return null;
    const failed = this.failedLoadBaseline;
    if (
      which === "previous" &&
      failed &&
      (failed.generation !== observed.generation ||
        (failed.lifetimeToken ?? null) !== (token ?? null))
    )
      throw new Error("此文件已在另一个标签页更新，请刷新页面打开最新版本");
    let doc: DesignDocument;
    try {
      doc = parseDocument(await readSnapshot(tx, this.key, snapshot));
    } catch (error) {
      if (remember) {
        this.loadFailedWithoutBaseline = isTransientStorageReadError(error);
        this.failedLoadBaseline = this.loadFailedWithoutBaseline
          ? undefined
          : observed;
      }
      throw error;
    }
    if (remember) {
      this.generation = record.generation;
      this.lifetimeToken = token;
      this.documentEpoch = record.replacementEpoch ?? 1;
      this.failedLoadBaseline = undefined;
    }
    if (which === "previous") this.recoveryBaseline = observed;
    if (remember && isPartitioned(snapshot)) {
      this.knownAssets.clear();
      for (const scope of [doc, ...Object.values(doc.libraries ?? {})]) {
        for (const [id, image] of Object.entries(scope.images ?? {})) {
          this.knownAssets.set(id, {
            data: image.data,
            dimensions: { width: image.width, height: image.height },
          });
        }
        for (const [id, font] of Object.entries(scope.fonts ?? {}))
          this.knownAssets.set(id, { data: font.data });
      }
    }
    return doc;
  }
  private async loadCurrent() {
    this.recoveryBaseline = this.failedLoadBaseline = undefined;
    try {
      const current = await this.read("current", true);
      this.loadFailedWithoutBaseline = false;
      return current;
    } catch (error) {
      this.loadFailedWithoutBaseline = !this.failedLoadBaseline;
      throw error;
    }
  }
  async load() {
    const stored = await this.loadCurrent();
    if (stored) return stored;
    return withCleanupLock(async () => {
      // A save or deletion may have completed while this load waited for cleanup.
      const current = await this.loadCurrent();
      if (current) return current;
      const db = await this.database();
      if (await retryLegacyRemovals(db, this.key)) return null;
      let legacy: string | null;
      try {
        legacy = localStorage.getItem(this.key);
      } catch {
        return null;
      }
      if (!legacy) return null;
      const doc = parseDocument(JSON.parse(legacy));
      return (await this.write(doc, undefined, true)) ? doc : null;
    });
  }
  delete() {
    return deleteLocalFile(this.key, {
      expectedLifetimeToken: this.lifetimeToken,
    });
  }
  async recovery() {
    this.recoveryBaseline = undefined;
    return this.read("previous");
  }
  async backup() {
    const db = await this.database(),
      tx = db.transaction([storeName, partStore, assetStore]);
    const record = await query<FileRecord | undefined>(
      tx.objectStore(storeName).get(this.key),
    );
    if (!record) {
      if (await retryLegacyRemovals(db, this.key)) return null;
      return localStorage.getItem(this.key);
    }
    if (!isPartitioned(record.current) && !isPartitioned(record.previous))
      return record;
    // Keep the sibling read alive when one IDB request (rather than the data it
    // returned) fails. Both generations still share a consistent readonly view.
    tx.onerror = (event) => event.preventDefault();
    const pieces: BlobPart[] = ['{"generation":', String(record.generation)];
    async function recover(
      which: "current" | "previous",
      snap: StoredSnapshot,
      key: string,
    ): Promise<BlobPart[]> {
      try {
        return [
          ',"' + which + '":',
          nativeDocumentBlob(await readSnapshot(tx, key, snap)),
        ];
      } catch (error) {
        return [
          ',"' + which + 'Error":',
          JSON.stringify(
            error instanceof Error ? error.message : String(error),
          ),
        ];
      }
    }
    const [current, previous] = await Promise.all([
      recover("current", record.current, this.key),
      record.previous ? recover("previous", record.previous, this.key) : [],
    ]);
    pieces.push(...current, ...previous);
    pieces.push("}");
    return new Blob(pieces, { type: "application/json" });
  }

  save(document: DesignDocument, options?: SaveOptions) {
    const pending = this.queue
      .then(() =>
        withCleanupLock(async () => {
          await this.write(document, options);
          forgetLegacyCleanup(this.key);
        }),
      )
      .catch((error: unknown) => {
        if (
          error &&
          typeof error === "object" &&
          "name" in error &&
          error.name === "QuotaExceededError"
        )
          throw Error(
            "浏览器本地存储空间不足，请先清理旧设计文件或下载本地副本后重试。",
            { cause: error },
          );
        throw error;
      });
    this.queue = pending.catch(() => {});
    return pending;
  }
  private async write(
    document: DesignDocument,
    options?: SaveOptions,
    migratingLegacy = false,
  ): Promise<boolean> {
    return withDocumentIdentityGuard(this.key, async () => {
      const backup = options?.backup;
      if (backup) {
        ensureReplacementCurrent(backup);
        await verifyReplacementAssets(backup.document);
      }
      const split = useLargeDocumentFormat(document)
        ? splitDocument(document)
        : undefined;
      const incomingAssets = new Map<string, CachedAsset>();
      const incomingSizes = new Map<string, ImageSize>();
      for (const [id, data] of split?.assets ?? []) {
        const cached = this.knownAssets.get(id);
        const entry =
          cached?.data === data
            ? cached
            : {
                data,
                ok: true,
                dimensions: await verifyEncodedAsset(id, data),
              };
        incomingAssets.set(id, entry);
        if (entry.dimensions) incomingSizes.set(id, entry.dimensions);
      }
      if (split) checkImageMetadata(document, incomingSizes);
      else if (backup) await verifyReplacementAssets(document);
      const db = await this.database();
      const cleanupReady = await flushFileCleanup(db, this.key).then(
        () => true,
        () => false,
      );
      const verifiedAssets = new Map<string, Map<string, CachedAsset>>();
      const recovery =
        this.generation === 0 || this.failedLoadBaseline
          ? (this.recoveryBaseline ??
            (options?.replacedDocument ? this.failedLoadBaseline : undefined))
          : undefined;
      const baseline = recovery?.generation ?? this.generation;
      const lifetimeToken = this.lifetimeToken;
      const documentEpoch = this.documentEpoch;
      for (let attempt = 1; ; attempt++) {
        const tx = db.transaction(
            [storeName, catalogName, partStore, assetStore],
            "readwrite",
          ),
          done = transactionDone(tx);
        // Consume abort completion even when a request rejects first.
        void done.catch(() => {});
        const store = tx.objectStore(storeName);
        let entry: FileSummary;
        let backupEntry: FileSummary | undefined;
        let next: number;
        let nextEpoch: number;
        let fenceIntent: FenceIntent | undefined;
        try {
          if (
            this.loadFailedWithoutBaseline ||
            (this.failedLoadBaseline && !recovery)
          )
            throw new Error("当前设计快照无法读取，请从文件菜单恢复上个版本");
          const old = await query<FileRecord | undefined>(store.get(this.key));
          const migration = migratingLegacy
            ? await retiredLegacyKeys(store)
            : undefined;
          if (migration?.keys.includes(this.key)) {
            await done;
            return false;
          }
          const previousSummary =
            old &&
            (await query<FileSummary | undefined>(
              tx.objectStore(catalogName).get(this.key),
            ));
          const storedToken =
            old?.lifetimeToken ?? previousSummary?.lifetimeToken;
          const token = storedToken ?? crypto.randomUUID();
          if (lifetimeToken && lifetimeToken !== token)
            throw new FileLifetimeMismatchError(
              "该设计文件已在其他窗口更新或替换，请刷新文件列表后重试",
            );
          if (
            (old?.generation ?? 0) !== baseline ||
            (recovery &&
              (recovery.lifetimeToken ?? null) !== (storedToken ?? null))
          )
            throw Error(
              "此文件已在另一个标签页更新。请先下载当前设计，再重新打开文件。",
            );
          const pendingVerifications = new Map<string, Set<string>>();
          const verifiedAsset = (id: string, data: string) => {
            const incoming = incomingAssets.get(id);
            if (incoming?.data === data && incoming.ok) return incoming;
            const known = this.knownAssets.get(id);
            if (known?.data === data && known.ok) return known;
            const checked = verifiedAssets.get(id)?.get(data);
            if (checked) return checked;
            addAssetPayload(pendingVerifications, id, data);
            return undefined;
          };
          const retained = recovery ? old?.previous : old?.current;
          const obsolete = recovery ? old?.current : old?.previous;
          const retainedGeneration = await readablePartitionGeneration(
            tx,
            this.key,
            retained,
            baseline,
            verifiedAsset,
            split?.assets,
          );
          const obsoleteGeneration = await readablePartitionGeneration(
            tx,
            this.key,
            obsolete,
            baseline,
            verifiedAsset,
          );
          if (pendingVerifications.size) {
            // Web Crypto can outlive an active IDB transaction. Re-read the
            // record and its bytes under a fresh write lock after hashing.
            tx.abort();
            await done.catch(() => {});
            if (attempt >= 3)
              throw Error("本机文档资源在保存期间已变更，请重试");
            for (const [id, payloads] of pendingVerifications) {
              const results =
                verifiedAssets.get(id) ?? new Map<string, CachedAsset>();
              verifiedAssets.set(id, results);
              for (const data of payloads) {
                const isIncoming = incomingAssets.get(id)?.data === data;
                try {
                  const dimensions = await verifyEncodedAsset(id, data);
                  const checked = { data, ok: true, dimensions };
                  results.set(data, checked);
                  if (isIncoming) {
                    incomingAssets.set(id, checked);
                    if (dimensions) incomingSizes.set(id, dimensions);
                  }
                } catch (error) {
                  if (isIncoming || isTransientStorageReadError(error))
                    throw error;
                  results.set(data, { data, ok: false });
                }
              }
            }
            if (split) checkImageMetadata(document, incomingSizes);
            continue;
          }
          next =
            Math.max(
              baseline,
              retainedGeneration ?? 0,
              obsoleteGeneration ?? 0,
            ) + 1;
          if (!isValidGeneration(baseline) || !isValidGeneration(next))
            throw Error(
              "当前文件保存次数已达存储上限，请先导出 .forma 备份并新建文件",
            );
          if (migration) retireLegacyKey(store, migration, this.key, false);
          if (!cleanupReady && !old && legacyCleanupKeys().includes(this.key)) {
            const intents = await cleanupIntents(store);
            if (!intents.some((row) => row.fileKey === this.key))
              store.put(
                [...intents, { fileKey: this.key }],
                pendingCleanupRecordKey,
              );
          }
          const nextPrevious =
            isPartitioned(retained) && retainedGeneration === undefined
              ? undefined
              : retained;
          const oldDocId = await storedDocumentId(tx, this.key, old?.current);
          const prevEpoch = old?.replacementEpoch ?? 1;
          if (
            documentEpoch !== undefined &&
            prevEpoch !== documentEpoch &&
            !options?.replacedDocument
          )
            throw new FileLifetimeMismatchError(
              "此文件已在另一个标签页更新，请重新打开文件",
            );
          const isReplacement = Boolean(
            recovery ||
            (oldDocId && oldDocId !== document.id) ||
            options?.replacedDocument,
          );
          nextEpoch = old ? prevEpoch + Number(isReplacement) : 1;
          if (backup) {
            ensureReplacementCurrent(backup);
            const key = "forma.file." + crypto.randomUUID();
            const token = crypto.randomUUID();
            await stageReplacementBackup(
              tx,
              store,
              key,
              token,
              backup.document,
            );
            backupEntry = summary(key, backup.document, Date.now(), token);
            await query(tx.objectStore(catalogName).add(backupEntry));
          }
          if (isReplacement) {
            const intents = await fenceIntents(store);
            fenceIntent = {
              fileKey: this.key,
              docId: document.id,
              opId: crypto.randomUUID(),
            };
            store.put(
              [
                ...intents.filter((row) => row.fileKey !== this.key),
                fenceIntent,
              ],
              pendingFenceRecordKey,
            );
          }
          const keep = new Set(partitionAssetIds(nextPrevious));
          const oldAssets = partitionAssetIds(obsolete);
          if (retained !== nextPrevious)
            for (const id of partitionAssetIds(retained)) oldAssets.push(id);
          const already = recovery
            ? new Set<string>()
            : new Set([...keep, ...oldAssets]);
          const assets = tx.objectStore(assetStore);
          for (const [id, data] of split?.assets ?? []) {
            if (!already.has(id)) continue;
            const stored = await query<unknown>(assets.get([this.key, id]));
            if (stored !== data || stored === "") already.delete(id);
          }
          // Stray chunks at next can extend past the incoming snapshot's last chunk.
          const parts = tx.objectStore(partStore);
          if (split) parts.delete(partitionRange(this.key, next));
          const current = split
            ? await writeSnapshot(tx, this.key, next, split, already)
            : document;
          if (isPartitioned(current))
            for (const id of current.assets) keep.add(id);
          for (const id of oldAssets)
            if (!keep.has(id)) assets.delete([this.key, id]);
          store.put(
            {
              generation: next,
              replacementEpoch: nextEpoch,
              current,
              previous: nextPrevious,
              lifetimeToken: token,
            },
            this.key,
          );
          entry = summary(this.key, document, Date.now(), token);
          tx.objectStore(catalogName).put(entry);
          const live = new Set<number>();
          if (isPartitioned(current)) live.add(current.generation);
          if (retainedGeneration !== undefined) live.add(retainedGeneration);
          await pruneDocumentParts(parts, this.key, live);
          if (backup) ensureReplacementCurrent(backup);
          await done;
        } catch (error) {
          try {
            tx.abort();
          } catch {
            /* Already aborted or complete. */
          }
          throw error;
        }
        this.loadFailedWithoutBaseline = false;
        this.generation = next;
        this.documentEpoch = nextEpoch;
        this.recoveryBaseline = undefined;
        this.failedLoadBaseline = undefined;
        this.lifetimeToken = entry.lifetimeToken;
        this.knownAssets = incomingAssets;
        if (backupEntry) upsertCatalog(backupEntry);
        upsertCatalog(entry);
        if (fenceIntent)
          await flushFenceIntent(db, fenceIntent).catch(() => {});
        if (cleanupReady)
          await clearFileMemoryTombstone(this.key, {
            activeDocId: document.id,
            activeDocGeneration: next,
            activeDocEpoch: nextEpoch,
            activeLifetimeToken: entry.lifetimeToken,
          }).catch(() => {});
        return true;
      }
    });
  }
}
export async function getLocalFileLifetimeToken(
  fileKey: string,
): Promise<string | undefined> {
  checkFileKey(fileKey);
  return readFileLifetime(await openDatabase(), fileKey);
}
export async function recentFiles(): Promise<FileSummary[]> {
  const db = await openDatabase();
  await flushPendingFileMemoryCleanups();
  const tx = db.transaction(catalogName, "readwrite");
  const files = tx.objectStore(catalogName);
  const [entries] = await Promise.all([
    query<FileSummary[]>(files.getAll()).then((rows) =>
      rows
        .filter((file) => !internalKey(file.key))
        .map((file) => {
          if (file.lifetimeToken) return file;
          const entry = { ...file, lifetimeToken: crypto.randomUUID() };
          files.put(entry);
          return entry;
        }),
    ),
    transactionDone(tx),
  ]);
  recentCatalog = entries.sort((a, b) => b.updatedAt - a.updatedAt);
  return recentCatalog;
}
export const listLocalFiles = recentFiles;
const builtInUrls = new Map([
  ["forma.document.v1", "./"],
  ["forma.example.forma-mobile.v1", "?example=forma-mobile"],
  ["forma.example.aura-showcase.v1", "?example=aura-showcase"],
  ["forma.example.mobile-studio.atlas", "?example=mobile-studio&edition=atlas"],
  ["forma.example.mobile-studio.v1", "?example=mobile-studio"],
  ["forma.example.mobile-studio.flows", "?example=mobile-studio&edition=flows"],
]);
export const fileUrl = (key: string) =>
  builtInUrls.get(key) ?? "?file=" + encodeURIComponent(key);

export async function createLocalFileWithKey(
  doc: DesignDocument,
): Promise<{ key: string; url: string }> {
  const key = "forma.file." + crypto.randomUUID();
  await new BrowserDocumentRepository(key).save(doc);
  return { key, url: fileUrl(key) };
}
export async function createLocalFile(doc: DesignDocument): Promise<string> {
  return (await createLocalFileWithKey(doc)).url;
}
export async function readLocalDocument(
  key: string,
  options?: { expectedLifetimeToken?: string },
): Promise<DesignDocument | null> {
  checkFileKey(key);
  const db = await openDatabase(),
    tx = db.transaction([storeName, catalogName, partStore, assetStore]);
  const [record, entry] = await Promise.all([
    query<FileRecord | undefined>(tx.objectStore(storeName).get(key)),
    query<FileSummary | undefined>(tx.objectStore(catalogName).get(key)),
  ]);
  const token = entry?.lifetimeToken ?? record?.lifetimeToken;
  if (options?.expectedLifetimeToken !== undefined) {
    if (!record)
      throw new FileLifetimeMismatchError("该设计文件已不存在，请刷新文件列表");
    if (token && token !== options.expectedLifetimeToken)
      throw new FileLifetimeMismatchError(
        "该设计文件已在其他窗口更新或替换，请刷新文件列表后重试",
      );
  }
  if (!record) return null;
  const document = parseDocument(await readSnapshot(tx, key, record.current));
  if (!token) {
    await readFileLifetime(db, key);
    if (options?.expectedLifetimeToken !== undefined)
      return readLocalDocument(key, options);
  }
  return document;
}
export async function readLocalPreview(key: string) {
  checkFileKey(key);
  const db = await openDatabase(),
    tx = db.transaction([storeName, partStore, assetStore]);
  const record = await query<FileRecord | undefined>(
    tx.objectStore(storeName).get(key),
  );
  if (!record) return null;
  const preview = isPartitioned(record.current)
    ? await readPreviewSnapshot(tx, key, record.current)
    : parseDocument(record.current);
  await readFileLifetime(db, key);
  return preview;
}
interface RecycleRequest {
  file: FileSummary;
  projectId: string | null;
  active?: DesignDocument;
}

async function snapshotBeforeRemoval(
  db: IDBDatabase,
  { file, projectId, active }: RecycleRequest,
) {
  const project = await getFileProjectSpace(file.key, {
    expectedLifetimeToken: file.lifetimeToken,
    requireBoundLifetime: true,
    requireDurable: true,
  });
  if ((project?.id ?? null) !== projectId)
    throw new Error("文件所属项目已改变，请刷新列表后重试");
  const tx = db.transaction([storeName, partStore, assetStore]);
  const record = await query<FileRecord | undefined>(
    tx.objectStore(storeName).get(file.key),
  );
  if (!record?.current) throw new Error("无法读取文件，请刷新文件列表后重试");
  const current = await readSnapshot(tx, file.key, record.current);
  const previous = record.previous
    ? await readSnapshot(tx, file.key, record.previous)
    : undefined;
  return prepareDeletion(current, previous, {
    name: file.name,
    generation: record.generation,
    updatedAt: file.updatedAt,
    project,
    active,
  });
}

export function recycleLocalFile(request: RecycleRequest) {
  if (!request.file.lifetimeToken) throw new Error("请刷新文件列表后重试");
  return removeLocalFile(
    request.file.key,
    { expectedLifetimeToken: request.file.lifetimeToken },
    request,
  );
}

export async function listDeletedFiles() {
  return deletedFiles(
    (await openDatabase()).transaction(storeName).objectStore(storeName),
  );
}

function discardDeletedFile(db: IDBDatabase, id: string) {
  return clearDeletedFile(
    db.transaction(storeName, "readwrite").objectStore(storeName),
    id,
  );
}

export function permanentlyDeleteFile(id: string) {
  return withFileProjectScopeLock(trashPrefix + id, async () =>
    discardDeletedFile(await openDatabase(), id),
  );
}

export function restoreDeletedFile(id: string) {
  return withFileProjectScopeLock(trashPrefix + id, async () => {
    const db = await openDatabase();
    const { info, current, previous } = await readDeletedFile(
      db.transaction(storeName).objectStore(storeName),
      id,
    );
    const [files, projects] = await Promise.all([
      recentFiles(),
      listProjectSpaces(),
    ]);
    const project = projects.find((p) => p.id === info.project?.id);
    const name = restoredFileName(
      current.name,
      new Set(files.map((f) => f.name)),
    );
    // A new key prevents stale tabs and native save paths from owning the restored file.
    const key = "forma.file." + crypto.randomUUID();
    const repo = new BrowserDocumentRepository(key);
    try {
      if (previous) await repo.save(previous);
      const expected = { ...current, name };
      await repo.save(expected);
      const restored = await repo.load();
      if (!restored || !sameDocument(expected, restored))
        throw new Error("无法核对恢复结果");
      if (project)
        await assignFileToProject(key, project.id, {
          expectedLifetimeToken: repo.getLifetimeToken(),
          migrateDraftEpisodes: false,
          requireDurable: true,
        });
    } catch (error) {
      const token = repo.getLifetimeToken();
      if (token)
        await deleteLocalFile(key, { expectedLifetimeToken: token }).catch(
          () => {},
        );
      throw error;
    }
    // The backup can only be released after both stores acknowledge the restore.
    const retained = await discardDeletedFile(db, id).then(
      () => false,
      () => true,
    );
    return { key, name, project, retained };
  });
}

// Internal rollbacks still use a hard delete. User-initiated removals always
// enter through recycleLocalFile and publish the recovery copy atomically.
export function deleteLocalFile(
  fileKey: string,
  options?: { expectedLifetimeToken?: string },
): Promise<void> {
  return removeLocalFile(fileKey, options);
}

async function removeLocalFile(
  fileKey: string,
  options?: { expectedLifetimeToken?: string },
  recycle?: RecycleRequest,
): Promise<void> {
  checkFileKey(fileKey);
  const db = await openDatabase();
  const remove = () =>
    withCleanupLock(() =>
      withFenceOpClaim(deletionFenceClaims(db), "delete", async (opId) => {
        const copy = recycle
          ? await snapshotBeforeRemoval(db, recycle)
          : undefined;
        const fenceOp = await beginWorkspaceScopeFence({ fileKey }, opId).catch(
          () => undefined,
        );
        let deletionCommitted = false;
        try {
          const tx = db.transaction(
            [storeName, catalogName, partStore, assetStore],
            "readwrite",
          );
          const store = tx.objectStore(storeName);
          let intent: CleanupIntent;
          const done = transactionDone(tx);
          void done.catch(() => {});
          try {
            if (fenceOp && isFallbackFenceOp(fenceOp))
              verifyFallbackFenceClaim(await retiredLegacyKeys(store), fenceOp);
            const old = await query<FileRecord | undefined>(store.get(fileKey));
            const entry = await query<FileSummary | undefined>(
              tx.objectStore(catalogName).get(fileKey),
            );
            const liveToken = entry?.lifetimeToken ?? old?.lifetimeToken;
            if (
              copy &&
              (old?.generation !== copy.generation ||
                entry?.updatedAt !== copy.updatedAt ||
                liveToken !== options?.expectedLifetimeToken)
            )
              throw new FileLifetimeMismatchError(
                "文件已在其他窗口更新，请刷新列表后重试",
              );
            if (options?.expectedLifetimeToken !== undefined) {
              if (!old && !entry)
                throw new FileLifetimeMismatchError(
                  "该设计文件已不存在，请刷新文件列表",
                );
              if (liveToken && liveToken !== options.expectedLifetimeToken)
                throw new FileLifetimeMismatchError(
                  "该设计文件已在其他窗口更新或替换，请刷新文件列表后重试",
                );
            }
            const rows = await cleanupIntents(store);
            const priorIntent = rows.find((row) => row.fileKey === fileKey);
            if (copy) await stageDeletion(store, copy);
            const deletedDocId = await storedDocumentId(
              tx,
              fileKey,
              old?.current,
            );
            intent = {
              ...(fenceOp && { fenceOp }),
              fileKey,
              deletedLifetimeToken:
                liveToken ?? priorIntent?.deletedLifetimeToken,
              deletedDocId: deletedDocId ?? priorIntent?.deletedDocId,
            };
            store.put(
              [...rows.filter((row) => row.fileKey !== fileKey), intent],
              pendingCleanupRecordKey,
            );
            retireLegacyKey(
              store,
              await retiredLegacyKeys(store),
              fileKey,
              true,
            );
            tx.objectStore(partStore).delete(partitionRange(fileKey));
            tx.objectStore(assetStore).delete(partitionRange(fileKey));
            tx.objectStore(storeName).delete(fileKey);
            tx.objectStore(catalogName).delete(fileKey);
            await done;
          } catch (error) {
            try {
              tx.abort();
            } catch {
              /* Already aborted. */
            }
            await done.catch(() => {});
            throw error;
          }
          deletionCommitted = true;
          recentCatalog = recentCatalog.filter((f) => f.key !== fileKey);
          await finishDeletedFileCleanup(db, intent).catch(() => {
            /* The intent survives a failed memory or catalog write. */
          });
        } finally {
          if (!deletionCommitted && fenceOp)
            await endWorkspaceScopeFence({ fileKey }, fenceOp).catch(() => {});
        }
      }),
    );
  // Preserve normal cross-tab ordering, but a denied memory lease must not
  // veto the document transaction. Never retry a deletion that already ran.
  let started = false;
  let committed = false;
  try {
    await withFileProjectScopeLock(fileKey, async () => {
      started = true;
      await remove();
      committed = true;
    });
  } catch (error) {
    if (!started && !recycle) await remove();
    else if (!committed) throw error;
  }
}
export async function renameLocalFile(
  key: string,
  name: string,
  options?: { expectedLifetimeToken?: string },
): Promise<void> {
  const trimmed = name.trim();
  if (!trimmed) return;
  const repo = new BrowserDocumentRepository(key);
  const doc = await repo.load();
  if (options?.expectedLifetimeToken !== undefined) {
    if (!doc)
      throw new FileLifetimeMismatchError("该设计文件已不存在，请刷新文件列表");
    if (repo.getLifetimeToken() !== options.expectedLifetimeToken)
      throw new FileLifetimeMismatchError(
        "该设计文件已在其他窗口更新或替换，请刷新文件列表后重试",
      );
  }
  if (!doc) return;
  await repo.save({ ...doc, name: trimmed });
}
export function download(
  name: string,
  content: string | Blob,
  type = "application/json",
) {
  const url = URL.createObjectURL(
    content instanceof Blob ? content : new Blob([content], { type }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

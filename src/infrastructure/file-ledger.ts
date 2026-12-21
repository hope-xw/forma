import type { FileSummary } from "../application/ports/files";
import type { DesignDocument } from "../domain/document";
import { fallbackFenceOpActive, isFallbackFenceOp } from "./fence-claims";
import { query, transactionDone } from "./indexed-db";
import {
  assetStore,
  trashPrefix,
  partStore,
  isPartitioned,
  isValidGeneration,
  type StoredSnapshot,
} from "./storage-records";

// Shared by document writes, memory and catalog commits. Opening this connection
// cannot start work on a different database or acquire a higher-level lock.
export interface FileRecord {
  lifetimeToken?: string;
  replacementEpoch?: number;
  generation: number;
  current: StoredSnapshot;
  previous?: StoredSnapshot;
}

export const storeName = "documents";
export const catalogName = "files";
export const summary = (
  key: string,
  doc: DesignDocument,
  updatedAt = Date.now(),
  lifetimeToken: string = crypto.randomUUID(),
): FileSummary => ({
  key,
  lifetimeToken,
  name: doc.name,
  updatedAt,
  pages: doc.pages?.length ?? 1,
});
let sharedDb: Promise<IDBDatabase> | undefined;
export const cleanupQueueKey = "forma.pending-file-memory-cleanup";

export const pendingCleanupRecordKey =
  "__forma_internal_pending_memory_cleanups__";
const committedOpsRecordKey = "__forma_internal_committed_ops__";
const commitRecordPrefix = "__forma_internal_commit__:";
const commitRecordKey = (commitId: string) => commitRecordPrefix + commitId;
export const pendingFenceRecordKey = "__forma_internal_pending_file_fences__";
export type FenceIntent = { fileKey: string; docId: string; opId: string };
const retiredLegacyRecordKey = "__forma_internal_retired_legacy_keys__";
export type CleanupIntent = {
  fenceOp?: string;
  fenceInvalidated?: boolean;
  fileKey: string;
  deletedDocId?: string;
  deletedLifetimeToken?: string;
};
type RetiredLegacyKeys = {
  fenceClaims?: Record<string, number>;
  keys: string[];
  pendingLocalStorageRemovals: string[];
};

export function internalKey(key: IDBValidKey) {
  return (
    (typeof key === "string" && key.startsWith(trashPrefix)) ||
    key === committedOpsRecordKey ||
    (typeof key === "string" && key.startsWith(commitRecordPrefix)) ||
    key === pendingCleanupRecordKey ||
    key === retiredLegacyRecordKey ||
    key === pendingFenceRecordKey
  );
}
export function checkFileKey(key: string) {
  if (internalKey(key)) throw new Error("此键由本地文件存储保留");
}

export async function retiredLegacyKeys(
  store: IDBObjectStore,
): Promise<RetiredLegacyKeys> {
  return (
    (await query<RetiredLegacyKeys | undefined>(
      store.get(retiredLegacyRecordKey),
    )) ?? { keys: [], pendingLocalStorageRemovals: [] }
  );
}

export function retireLegacyKey(
  store: IDBObjectStore,
  record: RetiredLegacyKeys,
  key: string,
  queueRemoval: boolean,
) {
  if (!record.keys.includes(key)) record.keys.push(key);
  if (queueRemoval && !record.pendingLocalStorageRemovals.includes(key))
    record.pendingLocalStorageRemovals.push(key);
  store.put(record, retiredLegacyRecordKey);
}

// Acknowledge localStorage removal independently of project-memory cleanup.
export async function retryLegacyRemovals(
  db: IDBDatabase,
  key?: string,
  deleted = false,
) {
  const tx = db.transaction(storeName, "readwrite");
  const store = tx.objectStore(storeName);
  const [retired] = await Promise.all([
    retiredLegacyKeys(store).then((record) => {
      // A committed cleanup from an older version can predate the retirement record.
      const newlyRetired =
        deleted && key !== undefined && !record.keys.includes(key);
      if (newlyRetired) record.keys.push(key);
      const retired = key !== undefined && record.keys.includes(key);
      const pending = new Set(record.pendingLocalStorageRemovals);
      if (retired) pending.add(key);
      const remaining: string[] = [];
      for (const entry of pending) {
        try {
          localStorage.removeItem(entry);
        } catch {
          remaining.push(entry);
        }
      }
      if (
        newlyRetired ||
        remaining.length !== record.pendingLocalStorageRemovals.length ||
        remaining.some(
          (entry, i) => entry !== record.pendingLocalStorageRemovals[i],
        )
      )
        store.put(
          { ...record, pendingLocalStorageRemovals: remaining },
          retiredLegacyRecordKey,
        );
      return retired;
    }),
    transactionDone(tx),
  ]);
  return retired;
}

export function cleanupIntents(
  store: IDBObjectStore,
): Promise<CleanupIntent[]> {
  return query<
    (CleanupIntent | { key: string; deletedDocId?: string })[] | undefined
  >(store.get(pendingCleanupRecordKey)).then((rows) =>
    (rows ?? []).map((row) =>
      "fileKey" in row
        ? row
        : { fileKey: row.key, deletedDocId: row.deletedDocId },
    ),
  );
}

export async function fenceIntents(
  store: IDBObjectStore,
): Promise<FenceIntent[]> {
  return (
    (await query<FenceIntent[] | undefined>(
      store.get(pendingFenceRecordKey),
    )) ?? []
  );
}

// Older versions recorded intents before the file transaction in localStorage.
export function legacyCleanupKeys(): string[] {
  try {
    const keys: unknown = JSON.parse(
      localStorage.getItem(cleanupQueueKey) ?? "[]",
    );
    if (Array.isArray(keys))
      return keys.filter(
        (key): key is string => typeof key === "string" && !internalKey(key),
      );
  } catch {
    /* Storage access is optional. */
  }
  return [];
}

export function forgetLegacyCleanup(key: string) {
  const keys = legacyCleanupKeys();
  if (!keys.includes(key)) return;
  try {
    const rest = keys.filter((other) => other !== key);
    if (rest.length)
      localStorage.setItem(cleanupQueueKey, JSON.stringify(rest));
    else localStorage.removeItem(cleanupQueueKey);
  } catch {
    /* IndexedDB tracks all new deletions. */
  }
}

export function deletionFenceClaims(db: IDBDatabase) {
  return {
    db,
    store: storeName,
    key: retiredLegacyRecordKey,
    initial: { keys: [], pendingLocalStorageRemovals: [] },
    inlineKey: false,
  };
}
export async function checkDeleteFenceOp(opId: string) {
  const db = await openFileLedger();
  const rows = await cleanupIntents(
    db.transaction(storeName).objectStore(storeName),
  );
  if (rows.some((row) => row.fenceOp === opId)) return "completed" as const;
  if (
    isFallbackFenceOp(opId) &&
    (await fallbackFenceOpActive(deletionFenceClaims(db), opId))
  )
    return "active" as const;
  return "abandoned" as const;
}

// These checks can run inside the memory repository queue. They must never
// call back into memory cleanup, or keep a memory transaction open across databases.
export async function checkPendingFileDeletion(
  fileKey: string,
): Promise<"clean" | "pending" | "unavailable"> {
  try {
    const db = await openFileLedger();
    const store = db.transaction(storeName).objectStore(storeName);
    const [rows, key] = await Promise.all([
      cleanupIntents(store),
      query(store.getKey(fileKey)),
    ]);
    return rows.some((row) => row.fileKey === fileKey) ||
      (key === undefined && legacyCleanupKeys().includes(fileKey))
      ? "pending"
      : "clean";
  } catch {
    return "unavailable";
  }
}

// The scope lock spans both checks. A connection can still close between the
// pending-intent read and the legacy catalog-token backfill.
export async function checkArchiveFile(
  fileKey: string,
  expectedLifetimeToken?: string,
) {
  const status = await checkPendingFileDeletion(fileKey);
  if (status !== "clean") return { status, token: expectedLifetimeToken };
  let token: string | undefined;
  try {
    token = await readFileLifetime(await openFileLedger(), fileKey);
  } catch {
    return { status: "unavailable" as const, token: expectedLifetimeToken };
  }
  if (expectedLifetimeToken !== undefined && token !== expectedLifetimeToken)
    return { status: "stale" as const, token };
  return { status, token };
}

export async function storedDocumentId(
  tx: IDBTransaction,
  key: string,
  current?: StoredSnapshot,
) {
  if (!isPartitioned(current)) return current?.id;
  if (!isValidGeneration(current.generation)) return undefined;
  const chunk = await query(
    tx.objectStore(partStore).get([key, current.generation, 0]),
  );
  const id = chunk?.[0]?.document?.id;
  return typeof id === "string" ? id : undefined;
}

export async function liveFileIn(tx: IDBTransaction, fileKey: string) {
  const [record, entry] = await Promise.all([
    query<FileRecord | undefined>(tx.objectStore(storeName).get(fileKey)),
    query<FileSummary | undefined>(tx.objectStore(catalogName).get(fileKey)),
  ]);
  const docId = await storedDocumentId(tx, fileKey, record?.current);
  if (record && !docId) return null;
  return {
    exists: !!record,
    lifetimeToken: record?.lifetimeToken ?? entry?.lifetimeToken,
    docId,
    generation: record?.generation,
    documentEpoch: record && (record.replacementEpoch ?? 1),
  };
}
// This transaction shares the document writer's stores. A suspended caller can
// never authorize an identity it observed before a committed replacement.
export async function authorizeFileCommit(
  input: {
    commitId: string;
    fileKey: string;
    expectedDocId?: string;
    expectedDocumentEpoch?: number;
    expectedLifetimeToken?: string;
    requireNoPendingDeletion?: boolean;
    requireNoPendingReplacement?: boolean;
    requireBoundLifetime?: boolean;
    binding?: Record<string, unknown>;
  },
  stageExpiresAt = Infinity,
): Promise<"authorized" | "rejected" | "unavailable"> {
  try {
    const db = await openFileLedger();
    const tx = db.transaction([storeName, catalogName, partStore], "readwrite");
    const done = transactionDone(tx);
    void done.catch(() => {});
    const store = tx.objectStore(storeName);
    // A catalog fence was captured before staging. Even an A→B→A import
    // invalidates that selection while its catalog epoch update is pending.
    const guardedMutation = input.commitId.startsWith("mut-");
    const rejectPendingReplacement =
      input.requireNoPendingReplacement ||
      input.commitId.startsWith("cat-") ||
      guardedMutation;
    const [live, deletions, replacements] = await Promise.all([
      liveFileIn(tx, input.fileKey),
      cleanupIntents(store),
      rejectPendingReplacement || input.expectedDocId !== undefined
        ? fenceIntents(store)
        : [],
    ]);
    if (
      !live ||
      !live.exists ||
      (input.requireBoundLifetime &&
        !input.expectedLifetimeToken &&
        live.lifetimeToken) ||
      deletions.some((row) => row.fileKey === input.fileKey) ||
      replacements.some(
        (row) =>
          row.fileKey === input.fileKey &&
          (rejectPendingReplacement || row.docId !== input.expectedDocId),
      ) ||
      (input.expectedDocId !== undefined &&
        live.docId !== input.expectedDocId) ||
      (input.expectedDocumentEpoch !== undefined &&
        live.documentEpoch !== input.expectedDocumentEpoch) ||
      (input.expectedLifetimeToken !== undefined &&
        (guardedMutation || live.lifetimeToken) &&
        live.lifetimeToken !== input.expectedLifetimeToken)
    ) {
      tx.abort();
      await done.catch(() => {});
      return live ? "rejected" : "unavailable";
    }
    // An expired stage may already be under collection by a peer that read
    // "missing". Compare its deadline inside the same transaction as the grant.
    if (Date.now() >= stageExpiresAt) {
      tx.abort();
      await done.catch(() => {});
      return "unavailable";
    }
    store.put(
      {
        commitId: input.commitId,
        authorizedAt: Date.now(),
        ...(input.binding && { binding: input.binding }),
      },
      commitRecordKey(input.commitId),
    );
    await done;
    return "authorized";
  } catch {
    return "unavailable";
  }
}

export async function isFileCommitAuthorized(
  commitId: string,
  expectedBinding?: Record<string, unknown>,
): Promise<"authorized" | "missing" | "unavailable"> {
  try {
    const db = await openFileLedger();
    const decision = await query(
      db
        .transaction(storeName)
        .objectStore(storeName)
        .get(commitRecordKey(commitId)),
    );
    return decision?.commitId === commitId &&
      (expectedBinding === undefined ||
        canonicalJson(decision.binding) === canonicalJson(expectedBinding))
      ? "authorized"
      : "missing";
  } catch {
    return "unavailable";
  }
}

function canonicalJson(value: unknown) {
  return JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(
          Object.keys(item)
            .sort()
            .map((key) => [key, item[key]]),
        )
      : item,
  );
}

export async function acknowledgeFileCommit(commitId: string): Promise<void> {
  const db = await openFileLedger();
  const tx = db.transaction(storeName, "readwrite");
  tx.objectStore(storeName).delete(commitRecordKey(commitId));
  await transactionDone(tx);
}

export async function readLiveFileState(fileKey: string) {
  try {
    const db = await openFileLedger();
    return await liveFileIn(
      db.transaction([storeName, catalogName, partStore]),
      fileKey,
    );
  } catch {
    return null;
  }
}

export async function canReplayFileMemory(
  fileKey: string,
  expectedLifetimeToken?: string,
): Promise<boolean> {
  if (typeof indexedDB === "undefined") return true;
  if ((await checkPendingFileDeletion(fileKey)) !== "clean") return false;
  if (expectedLifetimeToken === undefined) return true;
  const live = await readLiveFileState(fileKey);
  return !!live?.exists && live.lifetimeToken === expectedLifetimeToken;
}

async function migrateCommitDecisions(db: IDBDatabase) {
  const legacy = await query(
    db.transaction(storeName).objectStore(storeName).get(committedOpsRecordKey),
  );
  if (!Array.isArray(legacy) || !legacy.length) return;
  const tx = db.transaction(storeName, "readwrite");
  const store = tx.objectStore(storeName);
  await Promise.all([
    transactionDone(tx),
    query(store.get(committedOpsRecordKey)).then((ids) => {
      if (!Array.isArray(ids)) return;
      for (const commitId of ids) {
        if (typeof commitId === "string")
          store.put(
            { commitId, authorizedAt: Date.now() },
            commitRecordKey(commitId),
          );
      }
      store.delete(committedOpsRecordKey);
    }),
  ]);
}

export function openFileLedger(): Promise<IDBDatabase> {
  if (sharedDb) return sharedDb;
  sharedDb = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("forma-studio", 3);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of [partStore, assetStore])
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      if (!db.objectStoreNames.contains(storeName))
        db.createObjectStore(storeName);
      if (!db.objectStoreNames.contains(catalogName)) {
        const catalog = db.createObjectStore(catalogName, { keyPath: "key" });
        const cursor = request.transaction!.objectStore(storeName).openCursor();
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (!item) return;
          const doc = item.value?.current;
          if (!internalKey(item.key) && doc?.name)
            catalog.put(summary(String(item.key), doc, 0));
          item.continue();
        };
      }
    };
    request.onerror = () => {
      sharedDb = undefined;
      reject(request.error);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        sharedDb = undefined;
        db.close();
      };
      db.onclose = () => {
        sharedDb = undefined;
      };
      migrateCommitDecisions(db).then(
        () => {
          resolve(db);
        },
        (error) => {
          db.close();
          reject(error);
        },
      );
    };
  }).catch((error) => {
    sharedDb = undefined;
    throw error;
  });
  return sharedDb;
}
export async function readFileLifetime(
  db: IDBDatabase,
  fileKey: string,
): Promise<string | undefined> {
  const catalog = db.transaction(catalogName).objectStore(catalogName);
  const entry = await query<FileSummary | undefined>(catalog.get(fileKey));
  if (entry?.lifetimeToken) return entry.lifetimeToken;
  // Backfill old catalog entries atomically. Concurrent first readers see one token.
  const tx = db.transaction([catalogName, storeName], "readwrite");
  const done = transactionDone(tx);
  const files = tx.objectStore(catalogName);
  const [token] = await Promise.all([
    (async () => {
      const current = await query<FileSummary | undefined>(files.get(fileKey));
      if (current?.lifetimeToken) return current.lifetimeToken;
      const docs = tx.objectStore(storeName);
      const record = await query<FileRecord | undefined>(docs.get(fileKey));
      if (!record) return undefined;
      const lifetimeToken = record.lifetimeToken ?? crypto.randomUUID();
      if (!record.lifetimeToken)
        docs.put({ ...record, lifetimeToken }, fileKey);
      if (current) files.put({ ...current, lifetimeToken });
      else if (record.current && !isPartitioned(record.current))
        files.put(summary(fileKey, record.current, 0, lifetimeToken));
      return lifetimeToken;
    })(),
    done,
  ]);
  return token;
}

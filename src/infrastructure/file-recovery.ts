import { FileLifetimeMismatchError } from "../application/ports/memory";
import {
  bumpWorkspaceScopeFence,
  endWorkspaceScopeFence,
} from "./workspace-fences";
import { query, transactionDone } from "./indexed-db";
import { partStore } from "./storage-records";
import {
  openFileLedger,
  storeName,
  catalogName,
  cleanupQueueKey,
  pendingFenceRecordKey,
  pendingCleanupRecordKey,
  cleanupIntents,
  fenceIntents,
  legacyCleanupKeys,
  forgetLegacyCleanup,
  liveFileIn,
  readLiveFileState,
  readFileLifetime,
  retryLegacyRemovals,
  checkArchiveFile,
  type CleanupIntent,
  type FenceIntent,
} from "./file-ledger";

export interface FileMemoryCleanup {
  removeFileMemoryState(
    key: string,
    deleted: { deletedDocId?: string; deletedLifetimeToken?: string },
  ): Promise<void>;
  clearFileMemoryTombstone(
    key: string,
    live: {
      activeDocId: string;
      activeDocGeneration?: number;
      activeDocEpoch?: number;
      activeLifetimeToken: string;
    },
    options: { requireDurable: true },
  ): Promise<unknown>;
}

// Recovery can enter the memory queue. Only start it at workspace boundaries,
// never from a ledger read made by the queue itself.
export function createFileRecovery({
  removeFileMemoryState,
  clearFileMemoryTombstone,
}: FileMemoryCleanup) {
  let current: Promise<IDBDatabase> | undefined;
  function openDatabase() {
    const opened = openFileLedger();
    if (current !== opened) {
      current = opened;
      void opened.then(() => flushPendingFileMemoryCleanups()).catch(() => {});
    }
    return opened;
  }
  async function flushFenceIntent(db: IDBDatabase, intent: FenceIntent) {
    await bumpWorkspaceScopeFence({ fileKey: intent.fileKey });
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);
    await Promise.all([
      transactionDone(tx),
      fenceIntents(store).then((rows) => {
        const remaining = rows.filter((row) => row.opId !== intent.opId);
        if (remaining.length === rows.length) return;
        if (remaining.length) store.put(remaining, pendingFenceRecordKey);
        else store.delete(pendingFenceRecordKey);
      }),
    ]);
  }

  let cleanupQueue = Promise.resolve();
  function withCleanupLock<T>(work: () => Promise<T>): Promise<T> {
    const result = cleanupQueue.then(async () => {
      return (
        globalThis.navigator?.locks?.request(cleanupQueueKey, work) ?? work()
      );
    });
    cleanupQueue = result.then(
      () => {},
      () => {},
    );
    return result;
  }

  async function finishDeletedFileCleanup(
    db: IDBDatabase,
    intent: CleanupIntent,
  ) {
    const { fileKey: key, deletedDocId, deletedLifetimeToken } = intent;
    // Invalidate independently of memory availability. Keeping both milestones
    // in the original deletion intent makes a crash between databases retryable.
    const invalidation = async () => {
      if (intent.fenceInvalidated) return;
      if (intent.fenceOp)
        await endWorkspaceScopeFence({ fileKey: key }, intent.fenceOp);
      else await bumpWorkspaceScopeFence({ fileKey: key });
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      await Promise.all([
        transactionDone(tx),
        cleanupIntents(store).then((rows) => {
          const row = rows.find(
            (row) =>
              row.fileKey === key &&
              row.fenceOp === intent.fenceOp &&
              row.deletedLifetimeToken === deletedLifetimeToken &&
              row.deletedDocId === deletedDocId,
          );
          if (row) {
            row.fenceInvalidated = true;
            store.put(rows, pendingCleanupRecordKey);
          }
        }),
      ]);
    };
    const [fence, memory] = await Promise.allSettled([
      invalidation(),
      removeFileMemoryState(key, { deletedDocId, deletedLifetimeToken }),
    ]);
    await retryLegacyRemovals(db, key, true);
    if (fence.status === "rejected") throw fence.reason;
    if (memory.status === "rejected") throw memory.reason;

    // A new file may have been saved at this key while memory writes were denied.
    // Retire the old lifetime first, then activate the committed replacement.
    const live = await readLiveFileState(key);
    if (!live) throw new Error("无法核验文件清理状态，请稍后重试");
    if (live.exists) {
      if (
        !live.docId ||
        !live.lifetimeToken ||
        live.lifetimeToken === deletedLifetimeToken
      )
        throw new Error("无法核验替换文件的生命周期，请稍后重试");
      await clearFileMemoryTombstone(
        key,
        {
          activeDocId: live.docId,
          activeDocGeneration: live.generation,
          activeDocEpoch: live.documentEpoch,
          activeLifetimeToken: live.lifetimeToken,
        },
        { requireDurable: true },
      );
    }

    // Without Web Locks a second tab may have committed a replacement during
    // activation. Acknowledge only the identity verified by this cleanup.
    const tx = db.transaction([storeName, catalogName, partStore], "readwrite");
    const store = tx.objectStore(storeName);
    await Promise.all([
      transactionDone(tx),
      Promise.all([cleanupIntents(store), liveFileIn(tx, key)]).then(
        ([rows, current]) => {
          if (
            !current ||
            live.exists !== current.exists ||
            live.lifetimeToken !== current.lifetimeToken ||
            live.docId !== current.docId ||
            live.generation !== current.generation
          )
            throw new Error("文件清理期间源文件已变更，请稍后重试");
          const remaining = rows.filter(
            (row) =>
              row.fileKey !== key ||
              row.fenceOp !== intent.fenceOp ||
              row.deletedDocId !== deletedDocId ||
              row.deletedLifetimeToken !== deletedLifetimeToken,
          );
          if (remaining.length === rows.length) return;
          if (remaining.length) store.put(remaining, pendingCleanupRecordKey);
          else store.delete(pendingCleanupRecordKey);
        },
      ),
    ]);
    forgetLegacyCleanup(key);
  }

  // All callers hold the cleanup lock. An intent is acknowledged only after the
  // memory transaction commits, including when retrying an older journal format.
  async function flushFileCleanup(db: IDBDatabase, key: string) {
    const store = db.transaction(storeName).objectStore(storeName);
    const rows = await cleanupIntents(store);
    let intent = rows.find((row) => row.fileKey === key);
    if (!intent && legacyCleanupKeys().includes(key)) {
      if (
        (await query(
          db.transaction(storeName).objectStore(storeName).getKey(key),
        )) === undefined
      )
        intent = { fileKey: key };
      else forgetLegacyCleanup(key);
    }
    if (!intent) return false;
    await finishDeletedFileCleanup(db, intent);
    return true;
  }

  async function assertFileMemoryWritable(
    fileKey: string,
    expectedLifetimeToken?: string,
  ) {
    if (typeof indexedDB === "undefined") return;
    return withCleanupLock(async () => {
      const db = await openDatabase();
      if (await flushFileCleanup(db, fileKey))
        throw new Error("该设计文件已删除，请刷新文件列表后重试");
      const live = await readFileLifetime(db, fileKey);
      if (expectedLifetimeToken && live !== expectedLifetimeToken)
        throw new FileLifetimeMismatchError(
          "该设计文件已删除或已替换，请刷新文件列表后重试",
        );
      return live;
    });
  }
  async function checkCatalogFile(
    fileKey: string,
    expectedDocId?: string,
    expectedDocumentEpoch?: number,
  ): Promise<"ok" | "changed" | "unavailable"> {
    try {
      const db = await openDatabase();
      const tx = db.transaction([storeName, catalogName, partStore]);
      const store = tx.objectStore(storeName);
      const [deletions, replacements] = await Promise.all([
        cleanupIntents(store),
        fenceIntents(store),
      ]);
      const replacement = replacements.find((row) => row.fileKey === fileKey);
      const deleted = deletions.some((row) => row.fileKey === fileKey);
      if (deleted || replacement) {
        await withCleanupLock(async () => {
          if (deleted) await flushFileCleanup(db, fileKey).catch(() => {});
          if (replacement) await flushFenceIntent(db, replacement);
        }).catch(() => {});
        return "changed";
      }
      const live = await liveFileIn(tx, fileKey);
      if (!live) return "unavailable";
      if (
        !live.exists ||
        (expectedDocId !== undefined && expectedDocId !== live.docId) ||
        (expectedDocumentEpoch !== undefined &&
          expectedDocumentEpoch !== live.documentEpoch)
      ) {
        await bumpWorkspaceScopeFence({ fileKey }).catch(() => {});
        return "changed";
      }
      return "ok";
    } catch {
      return "unavailable";
    }
  }
  let flushingCleanups: Promise<void> | undefined;
  function flushPendingFileMemoryCleanups(): Promise<void> {
    if (flushingCleanups) return flushingCleanups;
    flushingCleanups = withCleanupLock(async () => {
      const db = await openFileLedger();
      await retryLegacyRemovals(db);
      const intents = await cleanupIntents(
        db.transaction(storeName).objectStore(storeName),
      );
      for (const key of legacyCleanupKeys()) {
        if (intents.some((intent) => intent.fileKey === key)) continue;
        const stored = await query(
          db.transaction(storeName).objectStore(storeName).getKey(key),
        );
        if (stored !== undefined) forgetLegacyCleanup(key);
        else intents.push({ fileKey: key });
      }
      for (const intent of intents)
        await finishDeletedFileCleanup(db, intent).catch(() => {
          /* Retry on next open. */
        });
      for (const intent of await fenceIntents(
        db.transaction(storeName).objectStore(storeName),
      ))
        await flushFenceIntent(db, intent).catch(() => {});
    }).finally(() => {
      flushingCleanups = undefined;
    });
    return flushingCleanups;
  }

  return {
    openDatabase,
    withCleanupLock,
    flushFileCleanup,
    flushFenceIntent,
    finishDeletedFileCleanup,
    checkCatalogFile,
    flushPendingFileMemoryCleanups,
    assertFileMemoryWritable: Object.assign(assertFileMemoryWritable, {
      checkArchive: checkArchiveFile,
    }),
  };
}

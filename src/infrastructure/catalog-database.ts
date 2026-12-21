import { z } from "zod";
import type { WorkspaceLibraryRecord } from "../application/ports/libraries";
import {
  isSafeIdentifierKey,
  migratedLibraryId,
  parseLibrary,
  type ComponentLibrary,
} from "../domain/library-schema";
import { query, transactionDone } from "./indexed-db";

export const sourceKinds = z.enum(["json", "figma", "sketch", "packaged"]);
const storedRecord = z.object({
  id: z.string(),
  name: z.string(),
  revision: z.number().int().nonnegative(),
  savedAt: z.iso.datetime(),
  sourceKind: sourceKinds,
  componentCount: z.number().int().nonnegative(),
  variantCount: z.number().int().nonnegative(),
  library: z.unknown(),
});
export const variantCount = (library: ComponentLibrary) =>
  library.components.reduce(
    (sum, component) => sum + component.variants.length,
    0,
  );

export const fenceStore = "fences";
export type FenceRow = {
  id: string;
  __formaFence: true;
  epoch: number;
  inFlightOps: string[];
};
export function emptyFence(id: string): FenceRow {
  return { id, __formaFence: true, epoch: 0, inFlightOps: [] };
}
export function readRecord(raw: unknown): WorkspaceLibraryRecord | undefined {
  try {
    const record = storedRecord.parse(raw);
    const library = parseLibrary(record.library);
    if (
      record.id === library.id &&
      record.name === library.name &&
      record.revision === library.revision &&
      record.componentCount === library.components.length &&
      record.variantCount === variantCount(library)
    )
      return { ...record, library };
  } catch {
    // One damaged snapshot must not hide other libraries in the catalog.
  }
}

export const storeName = "libraries";
let opening: Promise<IDBDatabase> | undefined;

export function database(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("forma-workspace-libraries-v1", 2);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error("组件库仓库被其他窗口占用"));
    };
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = (event) => {
      if (!request.result.objectStoreNames.contains(storeName))
        request.result.createObjectStore(storeName, { keyPath: "id" });
      const fences = request.result.createObjectStore(fenceStore, {
        keyPath: "id",
      });
      if (event.oldVersion === 1) {
        const cursor = request.transaction!.objectStore(storeName).openCursor();
        cursor.onsuccess = () => {
          const item = cursor.result;
          if (!item) return;
          const row = item.value;
          const prefix = "__forma_fence__:";
          if (
            row?.__formaFence === true &&
            typeof item.key === "string" &&
            item.key.startsWith(prefix) &&
            !readRecord(row)
          ) {
            // Invalidate every v1 publisher. An old connection cannot write past the upgrade.
            fences.put({
              ...emptyFence(item.key.slice(prefix.length)),
              epoch: (Number.isSafeInteger(row.epoch) ? row.epoch : 0) + 1,
            });
            item.delete();
          }
          item.continue();
        };
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => {
        opening = undefined;
        db.close();
      };
      db.onclose = () => {
        opening = undefined;
      };
      resolve(db);
    };
  }).catch((error) => {
    opening = undefined;
    throw error;
  });
  return opening;
}

export async function catalogRequest<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = operation(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = (event) =>
      reject(
        (event?.target as IDBRequest | null)?.error ??
          tx.error ??
          new Error("工作区事务失败"),
      );
    tx.onabort = () => reject(tx.error ?? new Error("工作区事务已取消"));
  });
}

// Keep an alias under the retired key so old project bindings survive both the
// migration and a collision with a designer's existing safe library ID.
export async function recoverLegacyLibrary(
  id: string,
): Promise<WorkspaceLibraryRecord | null> {
  const db = await database();
  const tx = db.transaction(storeName, "readwrite");
  const done = transactionDone(tx);
  void done.catch(() => {});
  const store = tx.objectStore(storeName);
  try {
    const raw = await query(store.get(id));
    let record: WorkspaceLibraryRecord | undefined;
    if (
      raw?.redirectTo &&
      typeof raw.redirectTo === "string" &&
      isSafeIdentifierKey(raw.redirectTo)
    )
      record = readRecord(await query(store.get(raw.redirectTo)));
    else if (raw) {
      const base = migratedLibraryId(id);
      let target = base;
      for (
        let suffix = 2;
        (await query(store.getKey(target))) !== undefined;
        suffix++
      )
        target = base + "-" + suffix;
      if (raw.id === id && raw.library?.id === id)
        record = readRecord({
          ...raw,
          id: target,
          library: { ...raw.library, id: target },
        });
      if (!record) throw new Error("工作区组件库记录损坏");
      store.put(record);
      store.put({ id, redirectTo: target });
    }
    await done;
    return record ?? null;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* already complete */
    }
    throw error;
  }
}

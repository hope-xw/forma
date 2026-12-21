import { ProjectMemoryUnavailableError } from "../application/ports/memory";
import { query as requestResult } from "./indexed-db";
import { fallbackFenceOpActive, isFallbackFenceOp } from "./fence-claims";

export const dbName = "forma-project-memory-v1";
export const completedOpsKey = "__forma_completed_fence_ops__";
export function memoryFenceClaims(db: IDBDatabase) {
  return {
    db,
    store: "tombstones",
    key: completedOpsKey,
    initial: { fileKey: completedOpsKey },
    inlineKey: true,
  };
}
export class MemoryDatabaseConnection {
  private opening?: Promise<IDBDatabase | null>;
  database(): Promise<IDBDatabase | null> {
    if (this.opening) return this.opening;
    this.opening = new Promise<IDBDatabase | null>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      try {
        if (typeof indexedDB === "undefined") {
          resolve(null);
          return;
        }
        request = indexedDB.open(dbName, 2);
      } catch {
        resolve(null);
        return;
      }
      let blocked = false;
      request.onblocked = () => {
        blocked = true;
        reject(new ProjectMemoryUnavailableError("项目记忆仓库被其他窗口占用"));
      };
      request.onerror = () => {
        if (
          [
            "SecurityError",
            "InvalidStateError",
            "UnknownError",
            "NotAllowedError",
          ].includes(request.error?.name ?? "")
        )
          resolve(null);
        else reject(request.error);
      };
      request.onupgradeneeded = () => {
        if (blocked) {
          request.transaction?.abort();
          return;
        }
        const db = request.result;
        if (!db.objectStoreNames.contains("projects"))
          db.createObjectStore("projects", { keyPath: "id" });
        if (!db.objectStoreNames.contains("assignments"))
          db.createObjectStore("assignments", { keyPath: "fileKey" });
        if (!db.objectStoreNames.contains("episodes"))
          db.createObjectStore("episodes", { keyPath: "id" }).createIndex(
            "byScope",
            "scopeProjectId",
          );
        if (!db.objectStoreNames.contains("tombstones"))
          db.createObjectStore("tombstones", { keyPath: "fileKey" });
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onclose = () => {
          this.opening = undefined;
        };
        db.onversionchange = () => {
          this.opening = undefined;
          db.close();
        };
        resolve(db);
      };
    })
      .then((db) => {
        if (!db) this.opening = undefined;
        return db;
      })
      .catch((error) => {
        this.opening = undefined;
        throw error;
      });
    return this.opening;
  }
}

export const defaultConnection = new MemoryDatabaseConnection();

export async function checkMemoryFenceOp(
  id: string,
): Promise<"active" | "completed" | "abandoned"> {
  const db = await defaultConnection.database();
  if (!db && typeof indexedDB !== "undefined")
    throw new ProjectMemoryUnavailableError(
      "无法连接项目记忆存储，无法核验归属变更",
    );
  const row =
    db &&
    (await requestResult(
      db
        .transaction("tombstones")
        .objectStore("tombstones")
        .get(completedOpsKey),
    ));
  if (row?.opIds?.includes(id)) return "completed";
  if (
    db &&
    isFallbackFenceOp(id) &&
    (await fallbackFenceOpActive(memoryFenceClaims(db), id))
  )
    return "active";
  return "abandoned";
}

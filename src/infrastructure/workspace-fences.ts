import {
  database,
  fenceStore,
  emptyFence,
  type FenceRow,
} from "./catalog-database";
import { query, transactionDone } from "./indexed-db";
import { checkMemoryFenceOp } from "./memory-database";
import { checkDeleteFenceOp } from "./file-ledger";

type FenceScope = { fileKey?: string; projectId?: string | null };
const memoryFences = new Map<string, FenceRow>();
function fenceKeys({ fileKey, projectId }: FenceScope) {
  const keys: string[] = [];
  if (fileKey !== undefined) keys.push("file:" + fileKey);
  if (projectId) keys.push("project:" + projectId);
  return keys;
}
export async function readFences(
  scope: FenceScope,
  store?: IDBObjectStore,
): Promise<FenceRow[]> {
  return Promise.all(
    fenceKeys(scope).map(async (id) => {
      const row = store ? await query(store.get(id)) : memoryFences.get(id);
      if (row === undefined) return emptyFence(id);
      if (
        row.__formaFence !== true ||
        !Number.isSafeInteger(row.epoch) ||
        !Array.isArray(row.inFlightOps) ||
        !row.inFlightOps.every((id: unknown) => typeof id === "string")
      )
        throw new Error("项目归属校验记录损坏");
      return row;
    }),
  );
}

type FenceOpStatus = "active" | "completed" | "abandoned";

export function checkWorkspaceFenceOp(id: string): Promise<FenceOpStatus> {
  return id.startsWith("delete:")
    ? checkDeleteFenceOp(id)
    : checkMemoryFenceOp(id);
}
let checkStoredFenceOp = checkWorkspaceFenceOp;
export function registerFenceOpStatusChecker(
  check: (opId: string) => Promise<FenceOpStatus>,
) {
  checkStoredFenceOp = check;
}
type FenceOwner = { release: () => void; finished?: Promise<unknown> };
const activeFenceOps = new Map<string, FenceOwner>();
async function fenceOpStatus(id: string): Promise<FenceOpStatus> {
  if (activeFenceOps.has(id)) return "active";
  const locks = globalThis.navigator?.locks;
  if (
    locks?.query &&
    (await locks.query()).held?.some(
      (lock) => lock.name === "forma:fence-op:" + id,
    )
  )
    return "active";

  return checkStoredFenceOp(id);
}

async function mutateFences(
  scope: FenceScope,
  change: (row: FenceRow) => FenceRow,
) {
  if (typeof indexedDB === "undefined") {
    for (const id of fenceKeys(scope))
      memoryFences.set(id, change(memoryFences.get(id) ?? emptyFence(id)));
    return;
  }
  const tx = (await database()).transaction(fenceStore, "readwrite");
  const done = transactionDone(tx);
  void done.catch(() => {});
  const store = tx.objectStore(fenceStore);
  try {
    for (const row of await readFences(scope, store)) {
      const next = change(row);
      if (next !== row) store.put(next);
    }
    await done;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      /* already finished */
    }
    throw error;
  }
}

// Cross-database status reads happen outside the catalog transaction. Only retire
// the specific immutable operation IDs observed, preserving any later begin.
export async function reconcileFences(scope: FenceScope): Promise<FenceRow[]> {
  for (;;) {
    const store =
      typeof indexedDB === "undefined"
        ? undefined
        : (await database()).transaction(fenceStore).objectStore(fenceStore);
    const rows = await readFences(scope, store);
    const ids = new Set(rows.flatMap((row) => row.inFlightOps));
    const retired = new Set<string>();
    for (const id of ids)
      if ((await fenceOpStatus(id)) !== "active") retired.add(id);
    if (!retired.size) return rows;
    await mutateFences(scope, (row) => {
      const remaining = row.inFlightOps.filter((id) => !retired.has(id));
      const removed = row.inFlightOps.length - remaining.length;
      return removed
        ? { ...row, inFlightOps: remaining, epoch: row.epoch + removed }
        : row;
    });
  }
}

export async function beginWorkspaceScopeFence(
  scope: FenceScope,
  opId: string = crypto.randomUUID(),
): Promise<string> {
  await reconcileFences(scope);
  const begin = async () => {
    await mutateFences(scope, (row) => ({
      ...row,
      epoch: row.epoch + 1,
      inFlightOps: [...row.inFlightOps, opId],
    }));
    return opId;
  };
  let release!: () => void;
  const lifetime = new Promise<void>((resolve) => {
    release = resolve;
  });
  const owner: FenceOwner = { release };
  activeFenceOps.set(opId, owner);
  try {
    const locks = globalThis.navigator?.locks;
    if (!locks?.request) return await begin();
    return await new Promise<string>((resolve, reject) => {
      owner.finished = locks
        .request("forma:fence-op:" + opId, { mode: "exclusive" }, async () => {
          resolve(await begin());
          await lifetime;
        })
        .catch(reject);
    });
  } catch (error) {
    activeFenceOps.delete(opId);
    release();
    throw error;
  }
}
export async function endWorkspaceScopeFence(
  scope: FenceScope,
  opId: string,
): Promise<void> {
  try {
    await mutateFences(scope, (row) =>
      row.inFlightOps.includes(opId)
        ? {
            ...row,
            epoch: row.epoch + 1,
            inFlightOps: row.inFlightOps.filter((id) => id !== opId),
          }
        : row,
    );
  } finally {
    const owner = activeFenceOps.get(opId);
    owner?.release();
    await owner?.finished;
    activeFenceOps.delete(opId);
  }
}
export async function bumpWorkspaceScopeFence(scope: FenceScope) {
  await mutateFences(scope, (row) => ({ ...row, epoch: row.epoch + 1 }));
}

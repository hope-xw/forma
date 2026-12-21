import { query, transactionDone } from "./indexed-db";

// Without Web Locks a different tab cannot see this module's active operations.
// Keep a renewable claim in the mutation's own database. A resumed writer must
// still own that claim in its commit transaction after a peer reclaimed it.
export type FenceClaimLocation = {
  db: IDBDatabase;
  store: string;
  key: string;
  initial: Record<string, unknown>;
  inlineKey: boolean;
};
const claimDuration = 15_000;
async function changeFenceClaim(
  location: FenceClaimLocation,
  id: string,
  action: "begin" | "renew" | "status" | "release",
) {
  const tx = location.db.transaction(location.store, "readwrite");
  const store = tx.objectStore(location.store);
  const done = transactionDone(tx);
  const [active] = await Promise.all([
    (async () => {
      const row = (await query(store.get(location.key))) ?? location.initial;
      const claims: Record<string, number> = { ...row.fenceClaims };
      const now = Date.now();
      const wasActive = claims[id] > now;
      // Expiration is irreversible once observed, even after a clock adjustment.
      for (const [key, expires] of Object.entries(claims))
        if (expires <= now) delete claims[key];
      if (action === "begin" || (action === "renew" && wasActive))
        claims[id] = now + claimDuration;
      if (action === "release") delete claims[id];
      if (
        action === "begin" ||
        (action === "renew" && wasActive) ||
        Object.keys(claims).length !== Object.keys(row.fenceClaims ?? {}).length
      ) {
        const next = { ...row, fenceClaims: claims };
        if (location.inlineKey) store.put(next);
        else store.put(next, location.key);
      }
      return wasActive;
    })(),
    done,
  ]);
  return active;
}
export const isFallbackFenceOp = (opId: string) => opId.includes(":lease:");
export async function fallbackFenceOpActive(
  location: FenceClaimLocation,
  id: string,
) {
  return changeFenceClaim(location, id, "status");
}
export function verifyFallbackFenceClaim(
  row: { fenceClaims?: Record<string, number> } | undefined,
  id: string,
) {
  if (isFallbackFenceOp(id) && !row?.fenceClaims?.[id])
    throw new Error("项目归属变更已过期，请重试");
}
export async function withFenceOpClaim<T>(
  location: FenceClaimLocation | undefined,
  kind: "memory" | "delete",
  task: (id: string) => Promise<T>,
): Promise<T> {
  const uuid = crypto.randomUUID();
  if (
    !location ||
    (typeof globalThis.navigator?.locks?.query === "function" &&
      typeof globalThis.navigator?.locks?.request === "function")
  )
    return task(kind + ":" + uuid);
  const id = kind + ":lease:" + uuid;
  await changeFenceClaim(location, id, "begin");
  const timer = setInterval(() => {
    void changeFenceClaim(location, id, "renew").catch(() => {});
  }, claimDuration / 3);
  try {
    return await task(id);
  } finally {
    clearInterval(timer);
    await changeFenceClaim(location, id, "release").catch(() => {});
  }
}

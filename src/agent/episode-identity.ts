import { stableHash } from "../domain/stable-hash";
import type { DesignEpisode } from "./project-memory";

function legacyIdentityPrefix(ep: DesignEpisode) {
  return `legacy:${ep.snapshotKey ?? ep.id}:${ep.createdAt}:`;
}
function legacyEpisodeIdentity(ep: DesignEpisode, stored?: string): string {
  if (!stored) {
    if (ep.captureId)
      return `legacy:${ep.snapshotKey ?? ep.id}:${ep.captureId}`;
    return legacyIdentityPrefix(ep) + stableHash(legacySnapshotContent(ep));
  }
  if (/^digest:[0-9a-f]{16}$/.test(stored))
    return legacyIdentityPrefix(ep) + stored.slice(7);
  return stored;
}
export function episodeIdentityKey(ep: DesignEpisode): string {
  const modern = ep.snapshotKey?.startsWith("v2:");
  const stored = !modern ? ep.legacyIdentity : undefined;
  if (stored?.startsWith("[")) return stored;
  const unbound = stored?.startsWith("unbound:");
  const capture = modern
    ? ep.captureId
      ? `${ep.snapshotKey}#${ep.captureId}`
      : `${ep.snapshotKey}@${ep.createdAt}`
    : legacyEpisodeIdentity(ep, unbound ? stored?.slice(8) : stored);
  return JSON.stringify([
    ep.sourceFileKey,
    ep.sourceDocId,
    unbound ? null : (ep.sourceLifetimeToken ?? null),
    capture,
  ]);
}
export function freezeLegacyIdentity(ep: DesignEpisode): string {
  const identity = episodeIdentityKey(ep);
  if (identity.length <= 512) return identity;
  // Long file/document keys are already stored on the row. Preserve just the
  // original lifetime binding and capture fragment for a backfill or rename.
  const fragment =
    ep.legacyIdentity ??
    (ep.captureId
      ? legacyEpisodeIdentity(ep)
      : "digest:" + stableHash(legacySnapshotContent(ep)));
  return ep.sourceLifetimeToken || fragment.startsWith("unbound:")
    ? fragment
    : "unbound:" + fragment;
}
// Keep the full legacy content for comparison: older rows have no revision
// fingerprint, and a shortened hash alone cannot prove their contents equal.
export function legacySnapshotContent(ep: DesignEpisode): string {
  return JSON.stringify([
    ep.sourceFileKey,
    ep.sourceFileName,
    ep.sourceDocId,
    ep.libraryId,
    ep.libraryName,
    ep.userId,
    ep.title,
    ep.prompt,
    ep.summary,
    ep.mode,
    ep.screens,
    ep.componentsUsed,
    ep.customModules,
    ep.decisions,
    ep.tags,
    ep.thumbnailSvg,
  ]);
}
export function deriveLegacySnapshotKey(ep: DesignEpisode): string {
  return "legacy-" + stableHash(legacySnapshotContent(ep));
}

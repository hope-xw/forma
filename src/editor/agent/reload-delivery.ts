import { z } from "zod";
import type { DesignDocument } from "../../domain/document";
import type {
  DesignTaskPlan,
  PersistedAgentSession,
  PersistedAgentTurn,
} from "../../agent/harness/types";
import type { MaskedProviderProfile } from "../agent-client";

const key = "forma.agent.reload-delivery.v1";
const text = z.string().min(1).max(1024);
const schema = z.object({
  fileKey: text,
  documentId: text,
  sessionId: text,
  turnId: text,
  scopeId: text,
  planVersion: text,
  revision: z.number().int().nonnegative(),
  policy: text,
  lifetime: text,
  epoch: z.number().int(),
  library: z.string().max(256),
  skills: z.array(text).max(64),
  generationMode: z.enum(["auto", "html", "blueprint"]).optional(),
  routing: z.enum(["auto", "fast", "flagship"]).optional(),
});
export type ReloadDelivery = z.infer<typeof schema>;
export function reloadPolicy(
  profile: MaskedProviderProfile | null | undefined,
  web: boolean,
  parallel: boolean,
  parallelPageLimit: 2 | 3 | 4 = 2,
) {
  return profile
    ? JSON.stringify([
        profile.id,
        profile.updatedAt,
        profile.selectedModel,
        profile.baseUrl,
        profile.routingPreference,
        profile.fastModel,
        profile.flagshipModel,
        web,
        parallel,
        ...(parallel && parallelPageLimit !== 2 ? [parallelPageLimit] : []),
      ])
    : "";
}
// sessionStorage belongs to this browser tab. Consume immediately on module load so another
// file, a later navigation or a copied tab cannot start a forgotten checkpoint later.
function takeReload() {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw) window.sessionStorage.removeItem(key);
    if (
      !raw ||
      !(
        performance.getEntriesByType("navigation")[0] instanceof
        PerformanceNavigationTiming
      ) ||
      (
        performance.getEntriesByType(
          "navigation",
        )[0] as PerformanceNavigationTiming
      ).type !== "reload"
    )
      return null;
    const value = schema.safeParse(JSON.parse(raw));
    return value.success ? value.data : null;
  } catch {
    return null;
  }
}
export let initialReloadDelivery = takeReload();
export function consumeReloadDelivery() {
  initialReloadDelivery = null;
}
export function armReloadDelivery(snapshot: () => ReloadDelivery | null) {
  const onHide = (event: PageTransitionEvent) => {
    if (event.persisted) return;
    try {
      const value = snapshot();
      if (value) sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* Session/history remains manually recoverable if storage is unavailable. */
    }
  };
  window.addEventListener("pagehide", onHide);
  return () => window.removeEventListener("pagehide", onHide);
}
export function matchesReloadDelivery(
  marker: ReloadDelivery,
  doc: DesignDocument,
  session: PersistedAgentSession,
  turn: Pick<
    PersistedAgentTurn,
    "id" | "designPlan" | "sourcePrompt" | "stoppedReason" | "rolledBack"
  >,
  plan: DesignTaskPlan | undefined,
) {
  if (
    !plan ||
    !turn.sourcePrompt ||
    !plan.screens.length ||
    turn.rolledBack ||
    turn.stoppedReason !== "aborted" ||
    doc.id !== marker.documentId ||
    doc.revision !== marker.revision ||
    session.lastRevision !== marker.revision ||
    session.fileKey !== marker.fileKey ||
    session.id !== marker.sessionId ||
    turn.id !== marker.turnId ||
    plan.updatedAt !== marker.planVersion
  )
    return false;
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  return plan.screens.every(
    (s) =>
      !s.artboardId ||
      (nodes.get(s.artboardId)?.type === "frame" &&
        nodes.get(s.artboardId)?.parentId === null),
  );
}

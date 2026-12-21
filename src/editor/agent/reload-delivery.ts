import type { DesignDocument } from "../../domain/document";
import type {
  DesignTaskPlan,
  PersistedAgentSession,
  PersistedAgentTurn,
} from "../../contracts/agent-session";
import type { MaskedProviderProfile } from "../../application/ports/agent";

import type { ReloadDelivery } from "../../application/ports/host";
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

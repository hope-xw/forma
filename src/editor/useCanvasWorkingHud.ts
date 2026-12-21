import { useMemo, useSyncExternalStore } from "react";
import { SectionPreviewStore } from "./agent/section-preview-store";
import type { CanvasWorkingState } from "../contracts/agent-session";
import type { DesignDocument } from "../domain/document";
import { layoutBounds } from "../domain/geometry";

const inactive = new SectionPreviewStore();

export interface CanvasWorkingHudProps {
  sectionPreviews?: SectionPreviewStore;
  workingState: CanvasWorkingState | null;
  document: DesignDocument;
  viewport: { x: number; y: number; zoom: number };
  onStop?(): void;
}

export function useCanvasWorkingHud({
  sectionPreviews = inactive,
  workingState,
  document,
  viewport,
  onStop,
}: CanvasWorkingHudProps) {
  const streamed = useSyncExternalStore(
    sectionPreviews.subscribe,
    sectionPreviews.snapshot,
    sectionPreviews.snapshot,
  );
  const active = Boolean(workingState?.activeArtboardIds.length);
  const bounds = useMemo(
    () => (active ? layoutBounds(document) : null),
    [active, document],
  );
  if (!workingState || !bounds) return null;
  const used = workingState.activeArtboardUsedHeight;
  return { workingState, viewport, onStop, streamed, bounds, used };
}

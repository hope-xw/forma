import { useMemo, useSyncExternalStore } from "react";
import { SectionPreviewStore } from "./agent/section-preview-store";
import { pageTaskPhase } from "./agent/page-task-copy";
import { Square } from "lucide-react";
import type { CanvasWorkingState } from "../agent/harness/types";
import type { DesignDocument } from "../domain/document";
import { layoutBounds } from "../domain/geometry";
import "./agent-harness.css";

const inactive = new SectionPreviewStore();

export interface CanvasWorkingHudProps {
  sectionPreviews?: SectionPreviewStore;
  workingState: CanvasWorkingState | null;
  document: DesignDocument;
  viewport: { x: number; y: number; zoom: number };
  onStop?(): void;
}

export function CanvasWorkingHud({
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
  return (
    <div className="canvas-working-hud" data-testid="canvas-working-hud">
      {workingState.activeArtboardIds.map((id) => {
        const rect = bounds.get(id);
        if (!rect) return null;
        const task = workingState.tasks?.find((t) => t.artboardId === id);
        const left = viewport.x + rect.x * viewport.zoom;
        const top = viewport.y + rect.y * viewport.zoom;
        const width = rect.width * viewport.zoom;
        const height = rect.height * viewport.zoom;
        return (
          <div
            key={id}
            data-working-artboard-id={id}
            data-lane={task?.lane}
            data-phase={task?.phase}
          >
            <div
              className="canvas-working-bar"
              style={{ left, top: Math.max(8, top - 52) }}
              role="status"
            >
              <span className="canvas-working-dots" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <i key={i} style={{ animationDelay: i * 90 + "ms" }} />
                ))}
              </span>
              <span>
                {task
                  ? task.title + " · " + pageTaskPhase[task.phase]
                  : "Forma AI · " + workingState.currentLabel}
                {!task &&
                  workingState.estimatedSections !== undefined &&
                  ` (${workingState.completedSections}/${workingState.estimatedSections})`}
              </span>
              {onStop && !task && (
                <button
                  type="button"
                  aria-label="停止当前绘制"
                  data-tip="停止本次任务的全部绘制"
                  data-tip-side="top"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onStop();
                  }}
                >
                  <Square size={10} />
                </button>
              )}
            </div>
            <div
              className="canvas-working-frame"
              aria-hidden="true"
              style={{ left, top, width, height }}
            >
              {!task &&
                !streamed.some((item) => item.artboardId === id) &&
                used !== undefined &&
                used < rect.height - 48 && (
                  <div
                    className="canvas-working-skeleton"
                    style={{ top: Math.max(0, used) * viewport.zoom }}
                  />
                )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

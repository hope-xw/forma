import { stopAndRun, stopPropagation } from "./react-events";
import {
  useCanvasWorkingHud,
  type CanvasWorkingHudProps,
} from "./useCanvasWorkingHud";
import { pageTaskPhase } from "./agent/page-task-copy";
import { Square } from "./icons";
import "./agent-harness.css";

export { type CanvasWorkingHudProps } from "./useCanvasWorkingHud";

export function CanvasWorkingHud(props: CanvasWorkingHudProps) {
  const model = useCanvasWorkingHud(props);
  if (!model) return null;
  const { workingState, viewport, onStop, streamed, bounds, used } = model;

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
                  onPointerDown={stopPropagation}
                  onClick={stopAndRun(onStop)}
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

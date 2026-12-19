import {
  Circle,
  ProgressDot,
  AlertCircle,
  Check,
  ChevronRight,
} from "../icons";
import type { DesignTaskPlan } from "../../agent/harness/types";

import { pageTaskPhase, type PageTask } from "./page-task-copy";
import { StopDraftButton } from "./PageTaskControls";

const screenIcons = {
  pending: Circle,
  in_progress: ProgressDot,
  qa_failed: AlertCircle,
  done: Check,
  review: AlertCircle,
  paused: Circle,
};
const screenStates = {
  pending: "待开始",
  in_progress: "绘制中",
  qa_failed: "返工中",
  done: "已完成",
  review: "待复核",
  paused: "待继续",
};

export function DesignPlanBar({
  plan,
  tasks,
  busy = true,
  onFocusNode,
  onStop,
}: {
  plan: DesignTaskPlan;
  tasks?: PageTask[];
  busy?: boolean;
  onFocusNode?(id: string): void;
  onStop(taskId: string): Promise<void>;
}) {
  const total = plan.screens.length;
  if (!total) return null;
  const completed = plan.screens.filter(
    (screen) => screen.status === "done" && screen.qaPass !== false,
  ).length;
  const skipped = plan.screens.filter(
    (s) => s.visualReview === "skipped",
  ).length;
  return (
    <details className="harness-plan" open={completed < total}>
      <summary>
        <ChevronRight size={12} aria-hidden="true" />
        <span>
          {total === 1 ? "页面进度" : "多页计划"} {completed}/{total}
        </span>
        <span className="agent-plan-track" aria-hidden="true">
          <span style={{ transform: `scaleX(${completed / total})` }} />
        </span>
        {skipped > 0 && <small>{skipped} 页视觉未复核</small>}
      </summary>
      <div>
        {plan.screens.map((screen) => {
          const id = screen.artboardId;
          const task =
            busy && id ? tasks?.find((t) => t.artboardId === id) : undefined;
          const status =
            screen.status === "done" && screen.qaPass === false
              ? "review"
              : !busy &&
                  (screen.status === "in_progress" ||
                    screen.status === "qa_failed")
                ? "paused"
                : screen.status;
          const StatusIcon = screenIcons[status];
          const phase = task ? pageTaskPhase[task.phase] : screenStates[status];
          const score =
            screen.qaScore !== undefined
              ? screen.qaScore.toFixed(1) + "分"
              : "";
          return (
            <span className="harness-plan-item" key={screen.key}>
              <button
                type="button"
                disabled={!id || !onFocusNode}
                data-status={status}
                aria-label={screen.title + " · " + phase}
                data-tip={screen.title}
                data-tip-desc={[id ? "定位画板" : "等待创建画板", phase, score]
                  .filter(Boolean)
                  .join(" · ")}
                data-tip-side="bottom"
                onClick={() => {
                  if (id) onFocusNode?.(id);
                }}
              >
                <StatusIcon size={13} aria-hidden="true" />
                <span className="agent-plan-title">{screen.title}</span>
                {task ? (
                  <small data-task-lane={task.lane}>
                    <span aria-hidden="true">Agent {task.lane} · </span>
                    {phase}
                  </small>
                ) : (
                  <small>
                    {screen.visualReview === "skipped" && "视觉未复核 "}
                    {status === "done" && score ? score : phase}
                  </small>
                )}
              </button>
              {task?.phase === "preparing" && (
                <StopDraftButton
                  key={task.taskId}
                  task={task}
                  onStop={onStop}
                />
              )}
            </span>
          );
        })}
      </div>
    </details>
  );
}

import { Circle, ProgressDot, AlertCircle, Check } from "../icons";
import type { DesignTaskPlan } from "../../agent/harness/types";

import { pageTaskPhase, type PageTask } from "./page-task-copy";
import { StopDraftButton } from "./PageTaskControls";

const screenIcons = {
  pending: Circle,
  in_progress: ProgressDot,
  qa_failed: AlertCircle,
  done: Check,
  review: AlertCircle,
};
const screenStates = {
  pending: "待开始",
  in_progress: "绘制中",
  qa_failed: "返工中",
  done: "已完成",
  review: "待复核",
};

export function DesignPlanBar({
  plan,
  tasks,
  onFocusNode,
  onStop,
}: {
  plan: DesignTaskPlan;
  tasks?: PageTask[];
  onFocusNode?(id: string): void;
  onStop(taskId: string): Promise<void>;
}) {
  if (!plan.screens.length) return null;
  const completed = plan.screens.filter(
    (screen) => screen.status === "done" && screen.qaPass !== false,
  ).length;
  return (
    <details className="harness-plan" open>
      <summary>
        {plan.screens.length === 1 ? "页面进度" : "多页计划"} {completed}/
        {plan.screens.length}
      </summary>
      <div>
        {plan.screens.map((screen) => {
          const id = screen.artboardId;
          const task = tasks?.find((t) => t.artboardId === id);
          const status =
            screen.status === "done" && screen.qaPass === false
              ? "review"
              : screen.status;
          const StatusIcon = screenIcons[status];
          return (
            <span className="harness-plan-item" key={screen.key}>
              <button
                type="button"
                disabled={!id || !onFocusNode}
                data-status={status}
                aria-label={
                  screen.title +
                  " · " +
                  (task ? pageTaskPhase[task.phase] : screenStates[status])
                }
                data-tip={screen.title}
                data-tip-desc={id ? "定位画板" : "等待创建画板"}
                data-tip-side="bottom"
                onClick={() => {
                  if (id) onFocusNode?.(id);
                }}
              >
                <span aria-hidden="true">
                  <StatusIcon size={12} />
                </span>{" "}
                {screen.title}
                {task && (
                  <small data-task-lane={task.lane}>
                    <span aria-hidden="true">Agent {task.lane} · </span>
                    {pageTaskPhase[task.phase]}
                  </small>
                )}
                {screen.visualReview === "skipped" && <small>视觉未复核</small>}
                {screen.qaScore !== undefined && (
                  <small>{screen.qaScore.toFixed(1)}分</small>
                )}
                {(status === "qa_failed" || status === "review") && (
                  <small>{screenStates[status]}</small>
                )}
              </button>
              {task?.phase === "preparing" && (
                <StopDraftButton
                  key={task.artboardId}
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

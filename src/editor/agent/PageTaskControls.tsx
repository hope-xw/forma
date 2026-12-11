import { useState } from "react";
import type { PageTask } from "./page-task-copy";

export async function cancelDraftRequest(
  runId: string,
  token: string,
  taskId: string,
  signal: AbortSignal,
) {
  const response = await fetch("/api/agent/harness/cancel-page-draft", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forma-Bridge-Token": token,
    },
    body: JSON.stringify({ runId, taskId }),
    signal,
  });
  if (!response.ok)
    throw Error(
      response.status === 409 ? "此页起稿已结束" : "未能停止此页起稿",
    );
}

function StopDraftButton({
  task,
  onStop,
}: {
  task: PageTask;
  onStop(taskId: string): Promise<void>;
}) {
  const [state, setState] = useState<"idle" | "pending" | "stopped" | "failed">(
    "idle",
  );
  return (
    <button
      className="agent-page-draft-stop"
      type="button"
      disabled={state === "pending" || state === "stopped"}
      aria-label={"停止" + task.title + "的并行起稿"}
      data-tip={"停止" + task.title + "的并行起稿"}
      data-tip-desc="保留现有画布，由主任务补齐。另一页会继续，已发生的模型用量仍计入本次。"
      onClick={async () => {
        setState("pending");
        try {
          await onStop(task.taskId);
          setState("stopped");
        } catch {
          setState("failed");
        }
      }}
    >
      {state === "stopped"
        ? "已交回主任务"
        : state === "failed"
          ? "停止失败 · 重试"
          : state === "pending"
            ? "正在停止"
            : "停止起稿"}{" "}
      · {task.title}
    </button>
  );
}

export function PageTaskControls({
  tasks,
  onStop,
}: {
  tasks?: PageTask[];
  onStop(taskId: string): Promise<void>;
}) {
  const preparing = tasks?.filter((t) => t.phase === "preparing");
  if (!preparing?.length) return null;
  return (
    <div className="agent-page-draft-controls" aria-label="并行起稿操作">
      {preparing.map((t) => (
        <StopDraftButton key={t.artboardId} task={t} onStop={onStop} />
      ))}
    </div>
  );
}

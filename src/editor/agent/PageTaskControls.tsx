import { useState } from "react";
import { Check, Ellipsis, RotateCcw, Square } from "../icons";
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

export function StopDraftButton({
  task,
  onStop,
}: {
  task: PageTask;
  onStop(taskId: string): Promise<void>;
}) {
  const [state, setState] = useState<"idle" | "pending" | "stopped" | "failed">(
    "idle",
  );
  const label =
    state === "failed"
      ? "停止失败，重试停止" + task.title + "的并行起稿"
      : { idle: "停止", pending: "正在停止", stopped: "已停止" }[state] +
        task.title +
        "的并行起稿";
  const Icon =
    state === "pending"
      ? Ellipsis
      : state === "failed"
        ? RotateCcw
        : state === "stopped"
          ? Check
          : Square;
  return (
    <button
      className="agent-page-draft-stop"
      type="button"
      disabled={state === "pending" || state === "stopped"}
      aria-label={label}
      data-tip={label}
      data-tip-side="bottom"
      aria-busy={state === "pending"}
      data-state={state}
      data-tip-desc="保留现有画布，由主任务补齐。其他页会继续，已发生的用量仍计入本次。"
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
      <Icon
        aria-hidden="true"
        size={11}
        fill={state === "idle" ? "currentColor" : "none"}
      />
    </button>
  );
}

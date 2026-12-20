import { useState } from "react";
import type { PageTask } from "./page-task-copy";

export type StopDraftButtonProps = {
  task: PageTask;
  onStop(taskId: string): Promise<void>;
};
export function useStopDraftButton({ task, onStop }: StopDraftButtonProps) {
  const [state, setState] = useState<"idle" | "pending" | "stopped" | "failed">(
    "idle",
  );
  const stopDraft = async () => {
    setState("pending");
    try {
      await onStop(task.taskId);
      setState("stopped");
    } catch {
      setState("failed");
    }
  };
  const label =
    state === "failed"
      ? "停止失败，重试停止" + task.title + "的并行起稿"
      : { idle: "停止", pending: "正在停止", stopped: "已停止" }[state] +
        task.title +
        "的并行起稿";
  return { state, stopDraft, label };
}

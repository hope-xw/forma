import { z } from "zod";

export const cancelPageDraftPath = "/api/agent/harness/cancel-page-draft";
export const cancelPageDraftSchema = z.strictObject({
  runId: z.string().min(1).max(256),
  taskId: z.string().min(1).max(256),
});

// One instance per authenticated bridge run. Only in-flight generation or a
// queued draft may be canceled. Applying to the document is a separate phase.
export class PageDraftControls {
  private readonly active = new Map<string, AbortController>();
  private ended = false;
  open = (taskId: string, parent: AbortSignal) => {
    parent.throwIfAborted();
    if (this.ended || this.active.has(taskId)) throw Error("分支不可用");
    const controller = new AbortController();
    this.active.set(taskId, controller);
    const signal = AbortSignal.any([controller.signal, parent]);
    const close = () => {
      if (this.active.get(taskId) === controller) this.active.delete(taskId);
    };
    return {
      signal,
      close,
      seal() {
        signal.throwIfAborted();
        close();
      },
    };
  };
  cancel(taskId: string) {
    const controller = this.active.get(taskId);
    if (!controller) return false;
    this.active.delete(taskId);
    controller.abort(new Error("已停止此页并行起稿，主任务将补齐"));
    return true;
  }
  end() {
    this.ended = true;
    for (const c of this.active.values()) c.abort(new Error("设计任务已结束"));
    this.active.clear();
  }
}

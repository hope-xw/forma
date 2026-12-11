import type { DesignTaskPlan } from "../src/agent/harness/types";

/** A CLI invocation has its own context. The canvas executor and original
 * assignment survive across invocations until the actual document passes. */
export async function runManagedDelivery<
  T extends { stoppedReason: string },
>(options: {
  signal: AbortSignal;
  invoke(continuation?: string): Promise<T>;
  inspect(): {
    plan?: DesignTaskPlan;
    allowStop: boolean;
    verifiedFlows?: number;
    reminderMessage?: string;
  };
  onContinue(): void;
}) {
  let previousMilestone = -1;
  let continuation: string | undefined;
  while (true) {
    options.signal.throwIfAborted();
    const result = await options.invoke(continuation);
    const {
      plan,
      allowStop,
      reminderMessage,
      verifiedFlows = 0,
    } = options.inspect();
    if (
      options.signal.aborted ||
      result.stoppedReason === "aborted" ||
      allowStop
    )
      return result;
    // Compare deliverables, not calls, text, timestamps or ever growing logs.
    // At a repeated checkpoint the new CLI has already tried a fresh context.
    const milestone = (plan?.screens ?? []).reduce(
      (total, screen) =>
        total +
        Number(!!screen.artboardId) +
        Number(screen.sectionsBuilt > 0) +
        Number(screen.status === "done" && screen.qaPass !== false),
      verifiedFlows,
    );
    if (milestone <= previousMilestone) return result;
    previousMilestone = milestone;
    continuation =
      "接续原需求。沿用以下画板 ID，已完成内容不要重画。仅处理待交付项。\n" +
      (plan ? JSON.stringify(plan) : "尚无设计计划，请以原需求为准。") +
      "\n" +
      (reminderMessage ?? "");
    options.onContinue();
  }
}

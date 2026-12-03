import { createHash } from "node:crypto";

interface ToolOutcome {
  name: string;
  rawArgs: string;
  ok: boolean;
  mutatedCanvas: boolean;
  error?: string;
}

function signature(name: string, raw: string) {
  let normalized = raw.trim();
  try {
    normalized = JSON.stringify(JSON.parse(raw), (_key, value: unknown) => {
      if (value && typeof value === "object" && !Array.isArray(value))
        return Object.fromEntries(
          Object.entries(value).sort(([a], [b]) =>
            a < b ? -1 : Number(a > b),
          ),
        );
      return value;
    });
  } catch {
    /* Invalid JSON still has a stable signature. */
  }
  return name + ":" + createHash("sha256").update(normalized).digest("hex");
}

export class LoopGuard {
  stepsUsed = 0;
  consecutiveFailures = 0;
  readonly sameSignatureFailureCounts = new Map<string, number>();
  totalCanvasMutations = 0;
  readonly historyOfCalls: {
    name: string;
    signature: string;
    ok: boolean;
    mutatedCanvas: boolean;
  }[] = [];
  private consecutiveNoProgressTurns = 0;

  recordTurnProgress(input: {
    madeCanvasOrPlanProgress: boolean;
    completedArtboard?: boolean;
  }):
    | { action: "continue" }
    | { action: "steer"; steeringMessage: string }
    | { action: "abort_stalled"; reason: string } {
    if (input.madeCanvasOrPlanProgress) this.consecutiveNoProgressTurns = 0;
    else this.consecutiveNoProgressTurns++;
    if (this.consecutiveNoProgressTurns >= 8)
      return {
        action: "abort_stalled",
        reason: "连续 8 轮未产生新的画布绘制或计划推进，已自动停止以避免空转。",
      };
    if (this.consecutiveNoProgressTurns === 5)
      return {
        action: "steer",
        steeringMessage:
          "已连续多轮未产生新的画布绘制或计划推进。请停止重复查询，立即调用 create_artboard / append_html_section / mutate_nodes / finish_artboard 推进当前未完成画板。",
      };
    return { action: "continue" };
  }

  private wrapUpBudget?: number;

  recordToolOutcome(input: ToolOutcome): {
    action: "continue" | "steer" | "abort_doom_loop";
    steeringMessage?: string;
    reason?: string;
  } {
    const key = signature(input.name, input.rawArgs);
    this.stepsUsed++;
    this.historyOfCalls.push({
      name: input.name,
      signature: key,
      ok: input.ok,
      mutatedCanvas: input.mutatedCanvas,
    });
    if (input.mutatedCanvas) this.totalCanvasMutations++;
    if (input.ok) {
      this.consecutiveFailures = 0;
      if (input.mutatedCanvas) this.sameSignatureFailureCounts.clear();
      else this.sameSignatureFailureCounts.delete(key);
      return { action: "continue" };
    }

    this.consecutiveFailures++;
    const count = (this.sameSignatureFailureCounts.get(key) ?? 0) + 1;
    this.sameSignatureFailureCounts.set(key, count);
    if (this.consecutiveFailures >= 3 || count >= 3)
      return {
        action: "abort_doom_loop",
        reason: input.name + " 等工具已多次失败。" + (input.error ?? ""),
      };
    if (count === 2)
      return {
        action: "steer",
        steeringMessage:
          input.name +
          " 的相同参数已失败两次。请改用更小的区块、减少图片，或用 mutate_nodes 局部修改。",
      };
    return { action: "continue" };
  }

  shouldInjectSoftWrapUp(step: number, maxSteps: number) {
    if (this.wrapUpBudget === maxSteps || maxSteps < 4 || step !== maxSteps - 3)
      return false;
    this.wrapUpBudget = maxSteps;
    return true;
  }

  softWrapUpMessage() {
    return "本轮即将达到步数上限，请检查并完成当前画板，调用 finish_artboard，然后简要说明已完成的内容和余项。";
  }
}

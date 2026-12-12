import type { ScopeProposal } from "../context-builder";
import { AdapterHttpError, type AdapterMessage } from "../adapters";
import type { HarnessCanvasToolExecutor } from "./canvas-tools";

/** A charge is reserved synchronously, before dispatch, across the coordinator and all workers. */
export class ModelRequestBudget {
  used = 0;
  denied = false;
  constructor(readonly limit?: number) {
    if (limit !== undefined && (!Number.isSafeInteger(limit) || limit < 1))
      throw Error("生成请求上限必须为正整数");
  }
  get remaining() {
    return (this.limit ?? Infinity) - this.used;
  }
  transport(
    next: typeof fetch = fetch,
    role: "coordinator" | "worker" = "coordinator",
  ): typeof fetch {
    return (resource, init) => {
      if (
        (
          init?.method ??
          (resource instanceof Request ? resource.method : "GET")
        ).toUpperCase() === "POST"
      ) {
        if (this.remaining <= 0) {
          this.denied = true;
          throw new AdapterHttpError(
            402,
            "已达到本次生成请求上限，已保留画布进度。",
          );
        }
        // Provider retries can happen after a lane has been allocated.
        // Keep the last request available for wiring and final delivery.
        if (role === "worker" && this.remaining === 1)
          throw new AdapterHttpError(402, "已为主任务保留额度");
        this.used++;
      }
      return next(resource, init);
    };
  }
}

export function deliveryCheckpoint(executor: HarnessCanvasToolExecutor) {
  const plan = executor.planManager.plan;
  const gate = executor.evaluateCompletionGate();
  if (gate.allowStop) return;
  if (!plan) {
    const active = executor.getActiveArtboardIds();
    if (!active.length || !executor.hasCanvasProgress()) return;
    return {
      milestone: 0,
      text:
        "[FORMA_DELIVERY_RESUME] 保留已有内容，在当前画板上继续修复和交付。" +
        JSON.stringify({
          active,
          remaining: gate.reminderMessage,
          recent: executor
            .getNodeLedger()
            .slice(-30)
            .map((n) => [n.nodeId, n.name]),
        }),
    };
  }
  const screens = plan.screens.map((s) => ({
    key: s.key,
    title: s.title,
    artboardId: s.artboardId,
    status: s.status,
    sectionsBuilt: s.sectionsBuilt,
    qaPass: s.qaPass,
  }));
  // More arbitrary mutations or repeated plan declarations cannot renew a stuck job.
  const milestone = screens.reduce(
    (n, s) =>
      n +
      Number(!!s.artboardId) +
      Number(s.sectionsBuilt > 0) +
      Number(s.status === "done" && s.qaPass !== false),
    plan.flows.length - gate.missingFlows.length,
  );
  return {
    milestone,
    text:
      "[FORMA_DELIVERY_RESUME] 接续同一项已授权的设计任务。新一段上下文已就绪。保留已有页面和手动修改，不要重建原计划。根据剩余项立即执行第一个可用的写入或验证操作。\n" +
      JSON.stringify({
        summary: plan.summary,
        screens,
        flows: plan.flows,
        remaining: gate.reminderMessage,
        nodes: executor
          .getNodeLedger()
          .slice(-120)
          .map((n) => [n.nodeId, n.name, n.parentId]),
      }),
  };
}

export function resumeMessages(original: AdapterMessage[], text: string) {
  // Original brief, project rules, references and current IDs survive context turnover.
  return [...original, { role: "user" as const, text }];
}

/** Scope agreed in the editor is authoritative. For free text, require clear creation intent:
 * questions and critique-only prompts still get ordinary conversational answers. */
export function requestedPages(prompt: string): number {
  const parts = prompt
    .normalize("NFKC")
    .toLowerCase()
    .replace(/(\p{Script=Han})\s+(?=[\d\p{Script=Han}])/gu, "$1")
    .replace(/\d{2,5}\s*[×x*]\s*\d{2,5}\s*(?:px)?/gi, " ")
    .split(/[。!？?;；\n]+/);
  const actions = parts.filter(
    (p) =>
      !/(?:如何|怎么|怎样|为什么|能否解释|是否应该|设计建议|只.{0,3}(?:分析|讨论|解释|建议)|不要(?:创建|画|生成)|how (?:do|can|would|should)|explain|critique|without (?:building|creating))/.test(
        p,
      ),
  );
  if (
    !actions.some((p) =>
      /(?:制作|做(?=[个一二两三四五六七八九十\d套])|绘制|画(?=[个出一二两三四五六七八九十\d])|生成|创建|搭建|设计|重做|重构|\b(?:create|build|generate|draw|design|redesign)\b).{0,100}(?:页|屏|画板|界面|流程|网站|应用|h5|site|screens?|pages?|boards?|checkout|dashboard|app\b)/i.test(
        p,
      ),
    )
  )
    return 0;
  const action = actions.join("。");
  const count =
    /(?:^|[^第\d一二两三四五六七八九十])([\d]+|[一二两三四五六七八九]?十[一二三四五六七八九]?|[一二两三四五六七八九])\s*[个张块]?\s*(?:页|屏|画板)/.exec(
      action,
    )?.[1] ??
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:screens?|pages?|artboards?)\b/.exec(
      action,
    )?.[1];
  const names: Record<string, number> = {
    一: 1,
    二: 2,
    两: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
    十: 10,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
  };
  if (count?.includes("十")) {
    const [tens, ones] = count.split("十");
    return (names[tens] ?? 1) * 10 + (names[ones] ?? 0);
  }
  return count ? (names[count] ?? Math.max(1, Number(count))) : 1;
}

export async function seedConfirmedScope(
  executor: HarnessCanvasToolExecutor,
  scope: ScopeProposal | undefined,
  signal: AbortSignal,
) {
  if (scope?.screens.length) {
    const seeded = await executor.executeTool(
      {
        name: "set_design_plan",
        id: crypto.randomUUID(),
        arguments: JSON.stringify({
          summary: scope.summary,
          screens: scope.screens.map((s) => ({
            key: s.refId,
            title: s.name,
            width: s.width,
            height: s.height,
            role: s.role,
          })),
          flows: [],
        }),
      },
      0,
      signal,
    );
    if (!seeded.ok) throw Error(seeded.summary);
  }
}

export function missingDeliverable(
  executor: HarnessCanvasToolExecutor,
  requiredPageCount: number,
) {
  if (executor.latestScopeProposal && !executor.hasCanvasProgress()) return;
  if (!requiredPageCount) return;
  const native = executor.hasCanvasProgress();
  const proposal =
    executor.latestLegacyProposal?.transaction?.operations?.length;
  const draft = executor.latestLegacyHtmlDraft;
  if (
    (!native ||
      (!executor.completedSections &&
        !executor.createdRootIds.length &&
        !executor.planManager.plan?.screens.some(
          (s) => s.status === "done",
        ))) &&
    !proposal &&
    !draft
  )
    return "需求要求实际设计稿，画布或可用提案中尚无本次设计。请按需求创建画板、写入内容并核验。";
  // A model-authored one-page plan cannot silently satisfy an explicit multi-page brief.
  const deliveredCount = native
    ? new Set([
        ...executor.createdRootIds,
        ...(executor.planManager.plan?.screens.flatMap((s) =>
          s.artboardId ? [s.artboardId] : [],
        ) ?? []),
      ]).size
    : draft?.artboards?.length ||
      executor.latestLegacyProposal?.createdRootIds?.length ||
      1;
  if (requiredPageCount > 1 && deliveredCount < requiredPageCount)
    return (
      "用户要求至少 " +
      requiredPageCount +
      " 个页面，目前只有 " +
      deliveredCount +
      " 个。扩展原计划并补齐剩余页面。"
    );
}

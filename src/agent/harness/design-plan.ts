import type { DesignDocument } from "../../domain/document";
import { ancestors } from "../../domain/tree";
import { nodeInteractions } from "../../domain/prototype";
import type { AdapterMessage } from "../adapters";
import type { DesignPlanScreen, DesignTaskPlan } from "./types";

type ScreenInput = Pick<
  DesignPlanScreen,
  "key" | "title" | "width" | "height" | "role"
>;
type PlanInput = Pick<DesignTaskPlan, "summary" | "flows"> & {
  screens: ScreenInput[];
};

export class DesignPlanManager {
  private current?: DesignTaskPlan;

  constructor(private readonly onUpdate?: (plan: DesignTaskPlan) => void) {}

  get plan() {
    return this.current;
  }

  private publish(plan: Omit<DesignTaskPlan, "updatedAt">) {
    this.current = { ...plan, updatedAt: new Date().toISOString() };
    this.onUpdate?.(this.current);
    return this.current;
  }

  restorePlan(plan: DesignTaskPlan, doc: DesignDocument) {
    const boards = new Set(
      doc.nodes
        .filter((n) => n.type === "frame" && n.parentId === null)
        .map((n) => n.id),
    );
    const screens = plan.screens.map((s) =>
      s.artboardId && !boards.has(s.artboardId)
        ? {
            key: s.key,
            title: s.title,
            width: s.width,
            height: s.height,
            role: s.role,
            status: "pending" as const,
            sectionsBuilt: 0,
            repairRounds: 0,
          }
        : s,
    );
    return this.publish({ ...plan, screens });
  }

  setPlan(input: PlanInput) {
    const keys = new Set(input.screens.map((s) => s.key));
    if (!keys.size || keys.size !== input.screens.length)
      throw Error("画板计划需要唯一的 screen key");
    if (input.flows.some((flow) => !keys.has(flow.from) || !keys.has(flow.to)))
      throw Error("流程的 from 和 to 必须引用计划中的 screen key");
    const screens = input.screens.map((screen) => {
      const previous = this.current?.screens.find((s) => s.key === screen.key);
      return {
        status: "pending" as const,
        sectionsBuilt: 0,
        repairRounds: 0,
        ...previous,
        ...screen,
      };
    });
    return this.publish({
      summary: input.summary,
      flows: input.flows.map((flow) => ({ ...flow })),
      screens,
    });
  }

  private update(
    screen: DesignPlanScreen | undefined,
    patch: Partial<DesignPlanScreen>,
  ) {
    if (!this.current || !screen) return;
    return this.publish({
      ...this.current,
      screens: this.current.screens.map((s) =>
        s === screen ? { ...s, ...patch } : s,
      ),
    });
  }

  bindArtboard(screenKeyOrTitle: string, artboardId: string) {
    const screens = this.current?.screens;
    const screen =
      screens?.find((s) => s.key === screenKeyOrTitle) ??
      screens?.find(
        (s) =>
          s.title === screenKeyOrTitle &&
          (!s.artboardId || s.artboardId === artboardId),
      );
    if (
      screen &&
      (!screen.artboardId || screen.artboardId === artboardId) &&
      !screens?.some(
        (other) => other !== screen && other.artboardId === artboardId,
      )
    )
      return this.update(screen, { artboardId, status: "in_progress" });
  }

  recordSectionBuilt(artboardId: string) {
    const screen = this.current?.screens.find(
      (s) => s.artboardId === artboardId,
    );
    if (screen)
      this.update(screen, {
        sectionsBuilt: screen.sectionsBuilt + 1,
        status: "in_progress",
        qaPass: undefined,
        qaScore: undefined,
      });
  }

  recordQaOutcome(
    artboardId: string,
    outcome: { pass: boolean; score?: number; incrementRepair?: boolean },
  ) {
    const screen = this.current?.screens.find(
      (s) => s.artboardId === artboardId,
    );
    if (screen)
      this.update(screen, {
        qaPass: outcome.pass,
        qaScore: outcome.score,
        repairRounds: screen.repairRounds + Number(!!outcome.incrementRepair),
        status: outcome.pass ? "done" : "qa_failed",
      });
  }

  markDone(artboardId: string) {
    const screen = this.current?.screens.find(
      (s) => s.artboardId === artboardId,
    );
    if (screen?.status !== "done") this.update(screen, { status: "done" });
  }

  computeDynamicStepBudget(options: {
    hasSelection: boolean;
    explorationCount?: number;
    baseMaxSteps?: number;
  }) {
    const count = this.current?.screens.length ?? 0;
    if (count > 1)
      return Math.max(
        options.baseMaxSteps ?? 0,
        Math.min(200, Math.max(80, 30 * count)),
      );
    return (
      options.baseMaxSteps ??
      (options.explorationCount === 3 ? 60 : options.hasSelection ? 24 : 48)
    );
  }

  evaluateCompletionGate(
    doc: DesignDocument,
    createdRootIds: string[],
    workingArtboardIds: ReadonlySet<string>,
  ) {
    const screens = this.current?.screens ?? [];
    const ids = new Set([
      ...createdRootIds,
      ...screens.flatMap((s) => (s.artboardId ? [s.artboardId] : [])),
    ]);
    const populated = new Set(
      doc.nodes
        .filter((n) => !n.hidden && n.style.opacity !== 0)
        .map((n) => n.parentId),
    );
    const emptyArtboardIds = [...ids].filter((id) => !populated.has(id));
    const unfinishedScreens = screens
      .filter(
        (s) =>
          s.status === "pending" ||
          s.status === "in_progress" ||
          (s.status === "qa_failed" && s.repairRounds < 2),
      )
      .map((s) => s.title);
    const screensFinished =
      !emptyArtboardIds.length &&
      !unfinishedScreens.length &&
      !workingArtboardIds.size;
    const missingFlow =
      screensFinished &&
      !!this.current?.flows.length &&
      !hasPlannedLink(doc, screens);
    const allowStop = screensFinished && !missingFlow;
    const tasks = [
      missingFlow &&
        "计划中的画板之间还没有原型跳转或浮层连接，请调用 wire_prototype",
      unfinishedScreens.length &&
        "未完成的计划屏幕：" + unfinishedScreens.join("、"),
      emptyArtboardIds.length && "空画板：" + emptyArtboardIds.join("、"),
      workingArtboardIds.size &&
        "待 finish_artboard：" + [...workingArtboardIds].join("、"),
    ].filter(Boolean);
    return {
      allowStop,
      unfinishedScreens,
      emptyArtboardIds,
      reminderMessage: allowStop
        ? undefined
        : tasks.join("。") +
          "。请立即继续建屏、补齐区块、完成质检并连接原型，再总结。",
    };
  }
}

function hasPlannedLink(doc: DesignDocument, screens: DesignPlanScreen[]) {
  const boards = new Set(
    screens.flatMap((s) => (s.artboardId ? [s.artboardId] : [])),
  );
  return doc.nodes.some((node) => {
    const rules = nodeInteractions(node);
    if (!rules.length) return false;
    const owner = boards.has(node.id)
      ? node
      : ancestors(doc, node.id).find((parent) => boards.has(parent.id));
    if (!owner) return false;
    return rules.some((rule) =>
      [...(rule.actions ?? []), ...(rule.otherwise ?? [])].some(
        (action) =>
          (action.kind === "navigate" || action.kind === "overlay") &&
          boards.has(action.target) &&
          action.target !== owner.id,
      ),
    );
  });
}

export function compactArtboardHistoryMessages(
  messages: AdapterMessage[],
  artboardId: string,
  artboardName: string,
  summary: string,
): AdapterMessage[] {
  const compact = messages.map((message) => {
    if (message.role !== "assistant" || !message.toolCalls) return message;
    const toolCalls = message.toolCalls.map((call) => {
      if (call.name !== "append_html_section" || call.arguments.length <= 400)
        return call;
      let args: Record<string, unknown>;
      try {
        args = JSON.parse(call.arguments);
      } catch {
        return call;
      }
      if (args?.artboardId !== artboardId) return call;
      let changed = false;
      for (const field of ["html", "css"]) {
        if (typeof args[field] === "string" && args[field].length > 400) {
          args[field] = `[已完成画板 ${artboardName} 的区块 HTML 已归档压缩]`;
          changed = true;
        }
      }
      if (!changed) return call;
      // Keep the replayed call schema valid. The tool result already contains section IDs.
      return { ...call, arguments: JSON.stringify(args) };
    });
    if (toolCalls.every((call, i) => call === message.toolCalls?.[i]))
      return message;
    return {
      ...message,
      text: message.text || summary.slice(0, 240),
      toolCalls,
      geminiParts: undefined,
    };
  });
  return compact.some((message, i) => message !== messages[i])
    ? compact
    : messages;
}

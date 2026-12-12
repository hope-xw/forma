import type { DesignDocument, DesignNode } from "../../domain/document";
import { nodeInteractions } from "../../domain/prototype";
import { confirmationReminder } from "../qa/confirmation-fields";
import type { AdapterMessage } from "../adapters";
import type { DesignPlanScreen, DesignTaskPlan } from "./types";

type ScreenInput = Pick<
  DesignPlanScreen,
  "key" | "title" | "width" | "height" | "role"
>;
type PlanInput = Pick<DesignTaskPlan, "summary" | "flows" | "deliverables"> & {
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
    if (
      this.current?.screens.some(
        (s) =>
          !input.screens.some(
            (n) =>
              n.key === s.key &&
              n.title === s.title &&
              n.role === s.role &&
              n.width === s.width &&
              n.height === s.height,
          ),
      ) ||
      this.current?.flows.some(
        (f) =>
          !input.flows.some(
            (next) =>
              f.from === next.from &&
              f.to === next.to &&
              f.trigger === next.trigger &&
              (!f.sourceLabel || next.sourceLabel === f.sourceLabel),
          ),
      )
    ) {
      throw Error(
        "当前需求还有已声明的画板或连接，不能通过缩减计划结项。请保留原项目并继续完成。",
      );
    }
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
      ...(input.deliverables || this.current?.deliverables
        ? {
            deliverables: [
              ...new Set([
                ...(this.current?.deliverables ?? []),
                ...(input.deliverables ?? []),
              ]),
            ],
          }
        : {}),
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
        visualReview: screen.visualReview === "failed" ? "failed" : undefined,
      });
  }

  invalidateQa(artboardId: string) {
    const screen = this.current?.screens.find(
      (s) => s.artboardId === artboardId,
    );
    if (screen && (screen.status === "done" || screen.status === "qa_failed"))
      this.update(screen, {
        status: "in_progress",
        qaScore: undefined,
        qaPass: undefined,
        visualReview: screen.visualReview === "failed" ? "failed" : undefined,
      });
  }

  recordQaOutcome(
    artboardId: string,
    outcome: {
      pass: boolean;
      score?: number;
      incrementRepair?: boolean;
      visualReview?: DesignPlanScreen["visualReview"];
    },
  ) {
    const screen = this.current?.screens.find(
      (s) => s.artboardId === artboardId,
    );
    if (screen)
      this.update(screen, {
        qaPass: outcome.pass,
        ...(outcome.visualReview && { visualReview: outcome.visualReview }),
        qaScore: outcome.score,
        repairRounds: screen.repairRounds + Number(!!outcome.incrementRepair),
        status: outcome.pass ? "done" : "qa_failed",
      });
  }

  markDone(artboardId: string) {
    const screen = this.current?.screens.find(
      (s) => s.artboardId === artboardId,
    );
    if (screen?.qaPass === true && screen.status !== "done")
      this.update(screen, { status: "done" });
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
          !s.artboardId ||
          s.status !== "done" ||
          s.qaPass === false ||
          s.visualReview === "failed",
      )
      .map((s) => s.title);
    const screensFinished =
      !emptyArtboardIds.length &&
      !unfinishedScreens.length &&
      !workingArtboardIds.size;
    const missingFlows = findMissingFlows(
      doc,
      screens,
      this.current?.flows ?? [],
    );
    const conflict =
      screensFinished &&
      confirmationReminder(doc, this.current, createdRootIds);
    const allowStop = screensFinished && !missingFlows.length && !conflict;
    const tasks = [
      conflict,
      missingFlows.length &&
        "缺少计划连接，请调用 wire_prototype：" +
          missingFlows
            .map(
              (flow) =>
                (screens.find((s) => s.key === flow.from)?.title ?? flow.from) +
                " → " +
                (screens.find((s) => s.key === flow.to)?.title ?? flow.to) +
                "（" +
                (flow.sourceLabel ? flow.sourceLabel + " · " : "") +
                flow.trigger +
                "）",
            )
            .join("、"),
      unfinishedScreens.length &&
        "未完成的计划屏幕：" + unfinishedScreens.join("、"),
      emptyArtboardIds.length && "空画板：" + emptyArtboardIds.join("、"),
      workingArtboardIds.size &&
        "待 finish_artboard：" + [...workingArtboardIds].join("、"),
    ].filter(Boolean);
    return {
      allowStop,
      missingFlows,
      unfinishedScreens,
      emptyArtboardIds,
      reminderMessage: allowStop
        ? undefined
        : conflict && !missingFlows.length
          ? conflict + "。仅修正这处冲突，保留已有画板与连接。"
          : tasks.join("。") +
            "。请立即继续建屏、补齐区块、完成质检并连接原型，再总结。",
    };
  }
}

type PlannedFlow = DesignTaskPlan["flows"][number];
type PlannedTrigger = "click" | "hover" | "delay";

function plannedTrigger(trigger: string): PlannedTrigger {
  if (/hover|mouse.?enter|悬[浮停]|鼠标移入/i.test(trigger)) return "hover";
  if (/delay|timeout|after delay|延[迟时]|计时|自动跳转/i.test(trigger))
    return "delay";
  // Earlier plans used natural-language action names such as “支付” for a click.
  return "click";
}

function findMissingFlows(
  doc: DesignDocument,
  screens: DesignPlanScreen[],
  flows: PlannedFlow[],
) {
  if (!flows.length) return [];
  const boardKeys = new Map(
    screens.flatMap((s) =>
      s.artboardId ? [[s.artboardId, s.key] as const] : [],
    ),
  );
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const children = new Map<string, DesignNode[]>();
  for (const n of doc.nodes) {
    if (!n.parentId) continue;
    let siblings = children.get(n.parentId);
    if (!siblings) children.set(n.parentId, (siblings = []));
    siblings.push(n);
  }
  const visible = (n: DesignNode) => !n.hidden && n.style.opacity !== 0;
  const named = (node: DesignNode, label: string) => {
    const expected = label.trim().toLocaleLowerCase();
    // Names are editor metadata. Only a visible label establishes the
    // user-facing source of a planned interaction.
    if (node.type === "text" || node.type === "button")
      return node.text.trim().toLocaleLowerCase() === expected;
    // A button can keep its label in a child text layer. A root-wide hotspot
    // cannot stand in for whichever named button happens to be somewhere below it.
    if (boardKeys.has(node.id)) return false;
    const pending = [...(children.get(node.id) ?? [])];
    while (pending.length) {
      const child = pending.pop()!;
      if (!visible(child)) continue;
      if (
        child.type === "text" &&
        child.text.trim().toLocaleLowerCase() === expected
      )
        return true;
      pending.push(...(children.get(child.id) ?? []));
    }
    return false;
  };
  const destinations = new Map<string, DesignNode[]>();
  const entries: { from: string; to: string; overlay: boolean }[] = [];
  const returns: {
    from: string;
    action: "back" | "close" | "reset";
    trigger: PlannedTrigger;
    node: DesignNode;
  }[] = [];
  const record = (
    from: string,
    to: string,
    trigger: PlannedTrigger,
    node: DesignNode,
  ) => {
    const key = JSON.stringify([from, to, trigger]);
    let nodes = destinations.get(key);
    if (!nodes) destinations.set(key, (nodes = []));
    nodes.push(node);
  };
  for (const node of doc.nodes) {
    const rules = nodeInteractions(node);
    if (!rules.length || !visible(node)) continue;
    let owner: DesignNode | undefined = node;
    while (owner && visible(owner) && !boardKeys.has(owner.id))
      owner = owner.parentId ? byId.get(owner.parentId) : undefined;
    if (!owner || !visible(owner) || !boardKeys.has(owner.id)) continue;
    for (const rule of rules) {
      const from = boardKeys.get(owner.id)!,
        trigger = rule.trigger ?? "click";
      // A conditional otherwise branch is possible. An otherwise branch
      // without a condition or online requirement is never run by the player.
      const branches = [
        rule.actions ?? [],
        ...(rule.condition || rule.requiresOnline
          ? [rule.otherwise ?? []]
          : []),
      ];
      for (const branch of branches) {
        const a = [...branch]
          .reverse()
          .find(
            (a) =>
              a.kind === "navigate" ||
              a.kind === "overlay" ||
              a.kind === "back" ||
              a.kind === "close" ||
              a.kind === "reset",
          );
        if (!a) continue;
        if (a.kind === "back" || a.kind === "close" || a.kind === "reset") {
          returns.push({ from, action: a.kind, trigger, node });
          continue;
        }
        if (a.kind !== "navigate" && a.kind !== "overlay") continue;
        const dest = byId.get(a.target),
          target = boardKeys.get(a.target);
        if (!target || !dest || !visible(dest)) continue;
        record(from, target, trigger, node);
        entries.push({ from, to: target, overlay: a.kind === "overlay" });
      }
    }
  }
  const starts = doc.nodes.filter(
    (n) => boardKeys.has(n.id) && nodeInteractions(n).some((r) => r.flow),
  );
  const start = boardKeys.get(
    (
      starts[0] ??
      doc.nodes.find((n) => n.parentId === null && n.type === "frame")
    )?.id ?? "",
  );
  for (const ret of returns) {
    if (ret.action === "reset") {
      if (start) record(ret.from, start, ret.trigger, ret.node);
      continue;
    }
    // Back and close are meaningful only with a real incoming route;
    // close cannot leave a normal page. This checks each possible return in context.
    for (const edge of entries)
      if (edge.to === ret.from && (ret.action === "back" || edge.overlay))
        record(ret.from, edge.from, ret.trigger, ret.node);
  }
  return flows.filter((f) => {
    const nodes = destinations.get(
      JSON.stringify([f.from, f.to, plannedTrigger(f.trigger)]),
    );
    return !nodes?.some((n) => !f.sourceLabel || named(n, f.sourceLabel));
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

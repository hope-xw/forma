import { PageSectionPreviews } from "./section-preview";
import { designCraftInstructions } from "../qa/design-craft";
import { z } from "zod";
import {
  AdapterHttpError,
  extractJsonPayload,
  type UnifiedModelAdapter,
} from "../adapters";
import type { HarnessCanvasToolExecutor } from "./canvas-tools";
import type {
  CanvasWorkingState,
  ClientBridgeDispatcher,
  DesignPlanScreen,
  HarnessChatContext,
  HarnessStreamEvent,
} from "./types";
import type { ModelRequestBudget } from "./delivery-checkpoint";

const draftSchema = z.strictObject({
  sections: z
    .array(
      z.strictObject({
        name: z.string().trim().min(1).max(120),
        html: z.string().min(1).max(60000),
        css: z.string().max(20000).optional(),
      }),
    )
    .min(1)
    .max(8),
});
type PageTask = NonNullable<CanvasWorkingState["tasks"]>[number];
const elementNames = new Set(
  "main header section article aside footer nav div p span button h1 h2 h3 h4 h5 h6 ul ol li dl dt dd strong b small em label time br hr img figure figcaption svg g path circle rect line polyline polygon ellipse".split(
    " ",
  ),
);
const attributes = new Set(
  "class style title alt aria-label aria-hidden width height viewbox d cx cy r rx ry x y x1 x2 y1 y2 points fill stroke stroke-width stroke-linecap stroke-linejoin fill-rule opacity transform data-forma-name".split(
    " ",
  ),
);
function localCss(css: string) {
  // Workers may style their fragments, but must not initiate network requests or refer to another board.
  return !/[\\@<&]|\/\*|\b(?:url|image|image-set|cross-fade|element|src|expression|paint)\s*\(/i.test(
    css,
  );
}
function checkHtml(html: string, assets: ReadonlySet<string>) {
  const tags =
    /<\/?([a-z][a-z0-9-]*)((?:\s+[a-z][\w:-]*\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*\/?>/iy;
  const attrs = /\s+([a-z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  for (
    let position = html.indexOf("<");
    position >= 0;
    position = html.indexOf("<", tags.lastIndex)
  ) {
    tags.lastIndex = position;
    const tag = tags.exec(html);
    if (!tag || !elementNames.has(tag[1].toLowerCase())) return false;
    for (const attr of tag[2].matchAll(attrs)) {
      const name = attr[1].toLowerCase(),
        value = attr[2] ?? attr[3];
      if (
        name === "type" &&
        tag[1].toLowerCase() === "button" &&
        value.toLowerCase() === "button"
      )
        continue;
      if (
        name === "src" &&
        tag[1].toLowerCase() === "img" &&
        value.startsWith("forma-asset:") &&
        assets.has(value.slice(12))
      )
        continue;
      if (!attributes.has(name) || !localCss(value)) return false;
    }
  }
  return html.trimStart().startsWith("<");
}

export function parsePageDraft(text: string, assets: ReadonlySet<string>) {
  const draft = draftSchema.parse(extractJsonPayload(text));
  if (
    draft.sections.some(
      (s) => !checkHtml(s.html, assets) || !localCss(s.css ?? ""),
    )
  )
    throw Error("分支稿包含未授权的资源或文档操作，交回主任务处理。");
  return draft;
}

export function singleBlankBoardSelected(ctx: HarnessChatContext) {
  if (!ctx.selection) return false;
  const board = ctx.document.nodes.find((n) => n.id === ctx.selection);
  return (
    (ctx.selectionCount ?? 1) === 1 &&
    (!ctx.selectionIds?.length ||
      (ctx.selectionIds.length === 1 &&
        ctx.selectionIds[0] === ctx.selection)) &&
    board?.type === "frame" &&
    !board.parentId &&
    !board.instance &&
    !board.locked &&
    !board.hidden &&
    board.style.opacity !== 0 &&
    !ctx.document.nodes.some((n) => n.parentId === board.id)
  );
}
/** Check the original scope, before the coordinator fills a selected blank. */
export function parallelPageScopeAllowed(ctx: HarnessChatContext) {
  return (
    !ctx.pinContext &&
    ctx.explorationCount !== 3 &&
    ctx.supportsClientBridge !== false &&
    ((!ctx.selection && !ctx.selectionCount && !ctx.selectionIds?.length) ||
      singleBlankBoardSelected(ctx))
  );
}

export class ParallelPages {
  readonly attempted = new Set<string>();
  private throttled = false;
  private running = false;
  private readonly tasks = new Map<string, PageTask>();
  private latest?: Extract<
    HarnessStreamEvent,
    { type: "working_state" }
  >["state"];
  constructor(
    private readonly ctx: HarnessChatContext,
    private readonly adapter: UnifiedModelAdapter,
    private readonly budget: ModelRequestBudget,
    private readonly emit?: (event: HarnessStreamEvent) => void,
    private readonly openAttempt?: ClientBridgeDispatcher["openPageDraftAttempt"],
  ) {}
  onEvent = (event: HarnessStreamEvent) => {
    if (event.type !== "working_state") return this.emit?.(event);
    this.latest = event.state;
    this.publish();
  };
  private publish() {
    if (!this.latest) return;
    const tasks = [...this.tasks.values()]
      .map((task) => ({ ...task }))
      .sort((a, b) => a.lane - b.lane);
    this.emit?.({
      type: "working_state",
      state: {
        ...this.latest,
        ...(tasks.length
          ? {
              tasks,
              activeArtboardIds: [
                ...new Set([
                  ...this.latest.activeArtboardIds,
                  ...tasks.map((t) => t.artboardId),
                ]),
              ],
            }
          : {}),
      },
    });
  }
  get limit() {
    return this.ctx.parallelPageLimit ?? 2;
  }
  get instructions() {
    return (
      "For three or more screens, first build and finish the primary reference screen. Do not pre-build the others. After QA, up to " +
      this.limit +
      " page workers will draft and check eligible screens automatically. Read their receipts, complete missing sections and fix failures on the SAME IDs. Do not re-finish checked pages unless edited. You own prototype wiring. If there is no worker receipt, continue normally."
    );
  }
  async run(
    executor: HarnessCanvasToolExecutor,
    step: number,
    signal: AbortSignal,
    idleTimeoutMs?: number,
  ) {
    signal.throwIfAborted();
    const plan = executor.planManager.plan;
    if (
      !plan ||
      this.throttled ||
      this.running ||
      this.budget.remaining < 3 ||
      !parallelPageScopeAllowed(this.ctx)
    )
      return;
    const doc = executor.workingDocument;
    const byId = new Map(doc.nodes.map((n) => [n.id, n]));
    const children = new Map<string | null, typeof doc.nodes>();
    for (const n of doc.nodes) {
      const list = children.get(n.parentId) ?? [];
      list.push(n);
      children.set(n.parentId, list);
    }
    const visible = (node: (typeof doc.nodes)[number]) =>
      !node.hidden && node.style.opacity !== 0;
    const checked = plan.screens.filter((screen) => {
      const node = screen.artboardId && byId.get(screen.artboardId);
      return (
        node &&
        node.type === "frame" &&
        !node.parentId &&
        visible(node) &&
        screen.status === "done" &&
        screen.qaPass !== false &&
        screen.visualReview !== "failed" &&
        children.get(node.id)?.some(visible)
      );
    });
    const anchor =
      checked.find((screen) => screen.role === "primary") ?? checked[0];
    if (!anchor?.artboardId) return;
    const reference = byId.get(anchor.artboardId)!;
    const pending = plan.screens
      .filter((screen) => {
        if (
          this.attempted.has(screen.key) ||
          screen.sectionsBuilt ||
          screen.repairRounds
        )
          return false;
        if (!screen.artboardId) return screen.status === "pending";
        // A coordinator may have allocated several empty boards in one tool batch.
        // Only reuse its own blank targets, never arbitrary pre-existing boards.
        const node = byId.get(screen.artboardId);
        return (
          screen.status === "in_progress" &&
          node &&
          visible(node) &&
          executor.createdRootIds.includes(node.id) &&
          !children.has(node.id) &&
          executor.canPreviewSection(node.id)
        );
      })
      .slice(0, this.budget.remaining - 1);
    if (pending.length < 2) return;
    const ids = new Set([anchor.artboardId]);
    const styleSamples = [];
    for (const id of ids) {
      if (!id || styleSamples.length >= 36) break;
      for (const n of children.get(id) ?? []) {
        if (styleSamples.length >= 36) break;
        if (!visible(n)) continue;
        styleSamples.push({
          name: n.name,
          text: n.text.slice(0, 120),
          fill: n.style.fill,
          color: n.style.color,
          fontSize: n.style.fontSize,
          fontFamily: n.style.fontFamily,
          fontWeight: n.style.fontWeight,
          radius: n.style.radius,
          gap: n.style.gap,
        });
        ids.add(n.id);
      }
    }
    const assets = new Set(Object.keys(executor.mediaRegistry.toRecord()));
    const common = {
      brief: this.ctx.prompt,
      plan: plan.summary,
      pages: plan.screens.map((s) => ({
        key: s.key,
        title: s.title,
        role: s.role,
      })),
      flows: plan.flows,
      designDirection: doc.designDirection ?? this.ctx.designDirection,
      tokens: doc.tokens,
      reference: { title: anchor.title, fill: reference.style.fill },
      styleSamples,
      assets: [...assets].slice(0, 80),
    };
    const receipts = new Map<string, string>();
    const lanes = ([1, 2, 3, 4] as const).slice(
      0,
      Math.min(this.limit, pending.length),
    );
    // Only allocation and section compilation change the shared document. The
    // bridge measures against one revision, so serialize those operations alone.
    // Model streams and read-only QA for other pages continue in the meantime.
    let writes = Promise.resolve();
    function write<T>(work: () => Promise<T>) {
      const result = writes.then(() => {
        signal.throwIfAborted();
        return work();
      });
      writes = result.then(
        () => {},
        () => {},
      );
      return result;
    }
    const tool = (name: string, args: unknown) =>
      executor.executeTool(
        {
          id: crypto.randomUUID(),
          name,
          arguments: JSON.stringify(args),
        },
        step,
        signal,
        "page-draft",
      );
    let next = 0;
    const runLane = async (lane: PageTask["lane"]) => {
      while (
        next < pending.length &&
        this.budget.remaining > 1 &&
        !this.throttled
      ) {
        signal.throwIfAborted();
        const screen = pending[next++];
        this.attempted.add(screen.key);
        let artboardId = screen.artboardId;
        if (!artboardId) {
          const created = await write(() =>
            tool("create_artboard", {
              name: screen.title,
              refId: screen.key,
              role: screen.role,
              width: screen.width,
              height: screen.height,
              fill: reference.style.fill,
            }),
          );
          if (!created.ok || typeof created.result.artboardId !== "string") {
            receipts.set(
              screen.key,
              screen.title + " 未创建：" + created.summary,
            );
            continue;
          }
          artboardId = created.result.artboardId;
        }
        const task: PageTask = {
          taskId: screen.key,
          title: screen.title,
          artboardId,
          lane,
          phase: "preparing",
        };
        const label = screen.title + " (" + artboardId + ")";
        try {
          if (this.throttled || this.budget.remaining <= 1)
            throw Error("保留主任务额度或等待网关恢复");
          const receipt = await draftPage(task, screen);
          receipts.set(screen.key, label + " " + receipt);
        } catch (error) {
          signal.throwIfAborted();
          if (
            error instanceof AdapterHttpError &&
            [402, 429, 503].includes(error.status)
          )
            this.throttled = true;
          receipts.set(
            screen.key,
            label +
              " 未完成：" +
              String(error).slice(0, 300) +
              "。保留已写入区块，由主任务继续。",
          );
        }
      }
    };
    const draftPage = async (task: PageTask, screen: DesignPlanScreen) => {
      const { artboardId } = task;
      const attempt = this.openAttempt?.(task.taskId, signal);
      const previews = new PageSectionPreviews(artboardId, this.emit);
      const draftSignal = attempt?.signal ?? signal;
      draftSignal.addEventListener("abort", previews.clear, { once: true });
      this.tasks.set(screen.key, task);
      try {
        this.publish();
        draftSignal.throwIfAborted();
        const output = await waitForDraft(
          this.adapter.stream(
            {
              messages: [
                {
                  role: "system",
                  text:
                    "[FORMA_PAGE_DRAFT] You are a designer drafting ONLY the assigned page. Return JSON {sections:[{name,css?,html}]}. Emit name and any CSS before HTML, and close each meaningful block as you write it for live preview. Compose editable, well-named native sections using static semantic HTML and CSS, guided by the project's actual tokens and reference page. Compose a cohesive screen at its assigned size. Explain the user's concrete content through relevant visual details. Reuse the provided assets as <img src=\"forma-asset:ID\">. Use plain named buttons for planned actions; the coordinator wires them. No scripts, links, component attributes, data-attributes other than data-forma-name, external URLs, forms, IDs, new images or navigation. Quote all attributes. Return no prose or tool calls." +
                    "\nUse only these elements: " +
                    [...elementNames].join(" ") +
                    '. Use class, style and data-forma-name on HTML elements. Action example: <button type="button">Exact action text</button>. Put styles in css or inline. No HTML or CSS comments, at-rules or url().\n' +
                    designCraftInstructions,
                },
                {
                  role: "user",
                  text: JSON.stringify({
                    ...common,
                    assigned: {
                      summary: this.ctx.confirmedScope?.screens.find(
                        (s) => s.refId === screen.key,
                      )?.summary,
                      key: screen.key,
                      title: screen.title,
                      width: screen.width,
                      height: screen.height,
                      role: screen.role,
                    },
                  }),
                  images: this.ctx.attachments,
                },
              ],
            },
            previews.receive,
            draftSignal,
            undefined,
            { idleTimeoutMs: idleTimeoutMs ?? 45000 },
          ),
          draftSignal,
        );
        signal.throwIfAborted();
        attempt?.signal.throwIfAborted();
        if (
          output.toolCalls?.length ||
          /^(?:length|max_tokens|content_filter|error|safety)$/i.test(
            output.finishReason ?? "",
          )
        )
          throw Error("子任务返回了不完整内容或意外工具调用");
        const draft = parsePageDraft(output.text, assets);
        for (const [index, section] of draft.sections.entries()) {
          await write(async () => {
            if (!index) {
              draftSignal.throwIfAborted();
              attempt?.seal();
              const board = executor.workingDocument.nodes.find(
                (n) => n.id === artboardId,
              );
              if (
                !board ||
                !visible(board) ||
                !executor.canPreviewSection(artboardId) ||
                executor.workingDocument.nodes.some(
                  (n) => n.parentId === artboardId,
                )
              )
                throw Error("画板已修改，保留现状。");
              task.phase = "applying";
              this.publish();
            }
            const result = await tool("append_html_section", {
              artboardId,
              sectionName: section.name,
              html: section.html,
              css: section.css,
            });
            previews.finish(index);
            if (!result.ok) throw Error(result.summary);
          });
        }
        signal.throwIfAborted();
        task.phase = "checking";
        this.publish();
        const checked = await tool("finish_artboard", { artboardId });
        if (!checked.ok) {
          const defects =
            checked.result.p0Issues ??
            checked.result.defects ??
            checked.result.issues ??
            [];
          throw Error(
            checked.summary + " " + JSON.stringify(defects).slice(0, 240),
          );
        }
        const review = executor.planManager.plan?.screens.find(
          (s) => s.key === screen.key,
        )?.visualReview;
        return (
          "已写入 " +
          draft.sections.length +
          " 个区块，程序检查通过，" +
          (review === "passed" ? "视觉复核通过。" : "视觉未复核。")
        );
      } finally {
        draftSignal.removeEventListener("abort", previews.clear);
        previews.clear();
        attempt?.close();
        this.tasks.delete(screen.key);
        this.publish();
      }
    };
    this.running = true;
    try {
      await Promise.all(lanes.map(runLane));
    } finally {
      this.running = false;
    }
    signal.throwIfAborted();
    return (
      ["", "", "双", "三", "四"][lanes.length] +
      "路绘制结果：\n" +
      pending
        .map((s) => receipts.get(s.key) ?? s.title + " 尚未分派，交回主任务。")
        .join("\n") +
      "\n只补未完成项；已绑定 ID 的画板不要重建，已检查通过的页面未修改则不必重复 finish_artboard。按原计划从正确控件连接每条流程。"
    );
  }
}

// Some gateways resolve a buffered final chunk after cancellation. Release
// the lane promptly, and never allow such a late response to enter the writer.
async function waitForDraft<T>(stream: Promise<T>, signal: AbortSignal) {
  let abort!: () => void;
  const stopped = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
  try {
    return await Promise.race([stream, stopped]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}

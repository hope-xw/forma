import { PageSectionPreviews } from "./section-preview";
import { designCraftInstructions } from "../qa/design-craft";
import { z } from "zod";
import { extractJsonPayload, type UnifiedModelAdapter } from "../adapters";
import type { HarnessCanvasToolExecutor } from "./canvas-tools";
import type {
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
type PageTask = {
  taskId: string;
  artboardId: string;
  title: string;
  phase: "preparing" | "applying";
  lane: 1 | 2;
};
const elementNames = new Set(
  "main header section article aside footer nav div p span button h1 h2 h3 h4 h5 h6 ul ol li strong b small em label time br hr img figure figcaption svg g path circle rect line polyline polygon ellipse".split(
    " ",
  ),
);
const attributes = new Set(
  "class style title alt width height viewbox d cx cy r rx ry x y x1 x2 y1 y2 points fill stroke stroke-width stroke-linecap stroke-linejoin fill-rule opacity transform data-forma-name".split(
    " ",
  ),
);
function localCss(css: string) {
  // Workers may style their fragments, but must not initiate network requests or refer to another board.
  return !/[\\@<>&]|\/\*|\b(?:url|image|image-set|cross-fade|element|src|expression|paint)\s*\(/i.test(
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

export class ParallelPages {
  readonly attempted = new Set<string>();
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
    const tasks = [...this.tasks.values()];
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
  async run(
    executor: HarnessCanvasToolExecutor,
    step: number,
    signal: AbortSignal,
    idleTimeoutMs?: number,
  ) {
    const plan = executor.planManager.plan;
    if (
      !plan ||
      !plan.screens.some((s) => s.status === "done" && s.qaPass !== false) ||
      this.budget.remaining < 3
    )
      return;
    const pending = plan.screens
      .filter(
        (s) =>
          s.status === "pending" && !s.artboardId && !this.attempted.has(s.key),
      )
      .slice(0, 2);
    if (pending.length !== 2) return;
    const doc = executor.workingDocument;
    const anchor = plan.screens.find(
      (s) => s.status === "done" && s.artboardId,
    );
    // Only reusable visual facts about the reference screen enter the worker input.
    const ids = new Set([anchor?.artboardId]);
    const children = new Map<string | null, typeof doc.nodes>();
    for (const n of doc.nodes) {
      const list = children.get(n.parentId) ?? [];
      list.push(n);
      children.set(n.parentId, list);
    }
    const styleSamples = [];
    for (const id of ids) {
      if (!id || styleSamples.length >= 36) break;
      for (const n of children.get(id) ?? []) {
        if (styleSamples.length >= 36) break;
        styleSamples.push({
          name: n.name,
          text: n.text.slice(0, 120),
          fill: n.style.fill,
          color: n.style.color,
          fontSize: n.style.fontSize,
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
      styleSamples,
      assets: [...assets].slice(0, 80),
    };
    const receipts: string[] = [];
    const owned: {
      screen: DesignPlanScreen;
      artboardId: string;
      lane: 1 | 2;
    }[] = [];
    for (const [i, screen] of pending.entries()) {
      signal.throwIfAborted();
      this.attempted.add(screen.key);
      const result = await executor.executeTool(
        {
          id: crypto.randomUUID(),
          name: "create_artboard",
          arguments: JSON.stringify({
            name: screen.title,
            refId: screen.key,
            role: screen.role,
            width: screen.width,
            height: screen.height,
          }),
        },
        step,
        signal,
      );
      if (result.ok && typeof result.result.artboardId === "string")
        owned.push({
          screen,
          artboardId: result.result.artboardId,
          lane: i === 0 ? 1 : 2,
        });
      else receipts.push(screen.title + " 未创建：" + result.summary);
    }
    let writes: Promise<void> = Promise.resolve();
    await Promise.all(
      owned.map(async ({ screen, artboardId, lane }) => {
        const task: PageTask = {
          taskId: screen.key,
          title: screen.title,
          artboardId,
          lane,
          phase: "preparing",
        };
        const attempt = this.openAttempt?.(task.taskId, signal);
        const previews = new PageSectionPreviews(artboardId, this.emit);
        const draftSignal = attempt?.signal ?? signal;
        draftSignal.addEventListener("abort", previews.clear, { once: true });
        this.tasks.set(screen.key, task);
        this.publish();
        try {
          signal.throwIfAborted();
          const output = await this.adapter.stream(
            {
              messages: [
                {
                  role: "system",
                  text:
                    "[FORMA_PAGE_DRAFT] You are a designer drafting ONLY the assigned page. Return JSON {sections:[{name,css?,html}]}. Emit name and any CSS before HTML, and close each meaningful block as you write it for live preview. Compose editable, well-named native sections using static semantic HTML and CSS, guided by the project's actual tokens and reference page. Compose a cohesive screen at its assigned size. Explain the user's concrete content through relevant visual details. Reuse the provided assets as <img src=\"forma-asset:ID\">. Use plain named buttons for planned actions; the coordinator wires them. No scripts, links, component attributes, data-attributes other than data-forma-name, external URLs, forms, IDs, new images or navigation. Quote all attributes. Return no prose or tool calls." +
                    "\n" +
                    designCraftInstructions,
                },
                {
                  role: "user",
                  text: JSON.stringify({
                    ...common,
                    assigned: {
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
          );
          signal.throwIfAborted();
          attempt?.signal.throwIfAborted();
          const draft = parsePageDraft(output.text, assets);
          const apply = async () => {
            attempt?.seal();
            signal.throwIfAborted();
            const board = executor.workingDocument.nodes.find(
              (n) => n.id === artboardId,
            );
            if (
              !board ||
              board.locked ||
              board.instance ||
              executor.workingDocument.nodes.some(
                (n) => n.parentId === artboardId,
              )
            )
              throw Error("画板已修改，保留现状。");
            task.phase = "applying";
            this.publish();
            for (const [index, section] of draft.sections.entries()) {
              signal.throwIfAborted();
              const result = await executor.executeTool(
                {
                  id: crypto.randomUUID(),
                  name: "append_html_section",
                  arguments: JSON.stringify({
                    artboardId,
                    sectionName: section.name,
                    html: section.html,
                    css: section.css,
                  }),
                },
                step,
                signal,
              );
              previews.finish(index);
              if (!result.ok) throw Error(result.summary);
            }
            receipts.push(
              screen.title +
                " (" +
                artboardId +
                ") 已写入 " +
                draft.sections.length +
                " 个区块，请检查可操作控件并调用 finish_artboard。",
            );
          };
          const writing = writes.then(apply);
          writes = writing.catch(() => {});
          await writing;
        } catch (error) {
          signal.throwIfAborted();
          receipts.push(
            screen.title +
              " (" +
              artboardId +
              ") 未完成：" +
              String(error).slice(0, 250) +
              "。保留已写入区块，由主任务继续。",
          );
        } finally {
          draftSignal.removeEventListener("abort", previews.clear);
          previews.clear();
          attempt?.close();
          this.tasks.delete(screen.key);
          this.publish();
        }
      }),
    );
    return (
      "双路绘制结果：" +
      receipts.join("\n") +
      "\n按上述已绑定 ID 继续；不要重新创建画板。按原计划从正确控件连接每条流程。"
    );
  }
}

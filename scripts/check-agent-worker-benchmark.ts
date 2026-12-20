// Opt in with --live to use the local Codex subscription on these 5 fixed briefs.
// This times worker drafting, browser compilation and L1 only. A coordinator,
// flow wiring, screenshots, human review and repairs are outside the interval.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { chromium, type Page } from "playwright";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { codexPageAdapter } from "../server/codex-pages";
import {
  AdapterHttpError,
  type UnifiedModelAdapter,
} from "../src/agent/adapters";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { HarnessCanvasToolExecutor } from "../src/agent/harness/canvas-tools";
import { ModelRequestBudget } from "../src/agent/harness/delivery-checkpoint";
import {
  ParallelPages,
  parsePageDraft,
} from "../src/agent/harness/parallel-pages";
import type {
  CompileHtmlSectionBridgeResult,
  HarnessChatContext,
} from "../src/agent/harness/types";
import { runDeterministicArtboardQa } from "../src/agent/qa/deterministic-qa";
import { exportNodeToSvg } from "../src/compiler/svg-export";
import { subtreeIds } from "../src/domain/tree";
import { encodeFormaPackage } from "../src/infrastructure/forma-package";

const briefs = [
  [
    "电商",
    "茶单 商品 购物袋 下单结果",
    "查看茶品 加入购物袋 确认下单 返回茶单",
    "明前龙井 50g · ¥68",
  ],
  [
    "后台",
    "用户表格 用户详情 编辑权限 变更记录",
    "查看 编辑权限 保存 返回列表",
    "林乔 · 从访客调整为编辑",
  ],
  [
    "表单",
    "基本资料 联系方式 预览 提交结果",
    "下一步 预览 提交 返回资料",
    "春日读书会报名 · 林乔",
  ],
  [
    "内容",
    "文章列表 正文 收藏夹 收藏设置",
    "阅读 查看收藏夹 收藏设置 返回列表",
    "城市散步 · 河岸的春日",
  ],
  [
    "异常",
    "文件列表 上传 上传失败 重试成功",
    "上传文件 开始上传 重新上传 查看文件",
    "春游海报.pdf · 2 MB",
  ],
] as const;
const live = process.argv.includes("--live");
if (live) {
  // This opt-in trial is limited to a logged-in subscription, never API keys.
  for (const key of Object.keys(process.env))
    if (key.startsWith("OPENAI_") || key === "CODEX_API_KEY")
      delete process.env[key];
  const login = spawnSync("codex", ["login", "status"], {
    encoding: "utf8",
    timeout: 10000,
  });
  if (
    login.status !== 0 ||
    !/logged in using ChatGPT/i.test(login.stdout + login.stderr)
  )
    throw Error("本机未使用 ChatGPT 登录，停止试验");
}
const out = await mkdtemp(
  path.join(tmpdir(), live ? "forma-workers-live-" : "forma-workers-mock-"),
);
console.log(out);
const samples = path.join(out, "samples");
await mkdir(samples);
const bundle = await build({
  entryPoints: ["src/infrastructure/html-forma-sandbox.ts"],
  bundle: true,
  platform: "browser",
  format: "iife",
  globalName: "FormaBench",
  define: { "process.env.NODE_ENV": '"production"' },
  write: false,
  logLevel: "silent",
});
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
let quota = false;
let failedProbe = false;
const clock = () => Math.round(performance.now());
const section = (title: string, detail: string, action: string) =>
  '<section style="display:flex;flex-direction:column;padding:24px;gap:24px;width:390px;height:844px;background:#f3f8f5;color:#13352a"><p style="font-size:15px;font-weight:700">青禾</p><h1 style="font-size:28px">' +
  title +
  '</h1><article style="background:#fff;padding:24px;border-radius:16px;display:flex;flex-direction:column;gap:24px"><p style="color:#155c44;font-size:14px">当前选择</p><h2 style="font-size:21px">' +
  detail +
  '</h2></article><button style="background:#155c44;color:#fff;width:342px;height:52px;border-radius:14px;font-weight:600">' +
  action +
  "</button></section>";
type Call = {
  key: string;
  startMs: number;
  endMs?: number;
  firstDeltaMs?: number;
  deltas?: number;
  inputTokens?: number;
  outputTokens?: number;
  tags?: string[];
  attributes?: string[];
  draftError?: string;
  error?: string;
};
async function run(
  page: Page,
  brief: (typeof briefs)[number],
  concurrency: 1 | 2,
) {
  const [topic, titles, actions, detail] = brief;
  const buttons = actions.split(" ");
  const code = crypto.randomUUID().slice(0, 8);
  const screens = titles.split(" ").map((title, i) => ({
    title,
    key: "s" + i,
    width: 390,
    height: 844,
    role: i === 0 ? ("primary" as const) : ("detail" as const),
  }));
  const flows = screens.map(({ key }, i) => ({
    from: key,
    to: screens[(i + 1) % 4].key,
    trigger: "click",
    sourceLabel: buttons[i],
  }));
  const ctx: HarnessChatContext = {
    prompt:
      "青禾移动端" +
      topic +
      "。" +
      detail +
      "。仅起稿分配给你的一个页面。以首页配色和文字层级为准，一个 section，宽390px高844px，简明真实中文，包含标题、两三条有用内容与一个指定文案的主按钮，使用常规 HTML 和 CSS，勿加图标、图片和外部资源。尽量精简。",
    document: {
      schemaVersion: 1,
      id: "demo",
      name: "青禾 " + code,
      revision: 0,
      nodes: [],
      tokens: { brand: { name: "主色", value: "#155c44" } },
    },
    selection: null,
    parallelPages: true,
    parallelPageLimit: 2,
    supportsClientBridge: true,
  };
  const budget = new ModelRequestBudget(4); // 3 workers, 1 reserved coordinator slot.
  const provider = codexPageAdapter(budget);
  const calls: Call[] = [];
  let start = 0,
    inflight = 0,
    peak = 0,
    firstLayerMs: number | undefined;
  let queue = Promise.resolve();
  const adapter: UnifiedModelAdapter = {
    async complete() {
      throw Error("unexpected completion");
    },
    stream(req, delta, signal, tool, opts) {
      const work = async () => {
        if (quota) throw new AdapterHttpError(429, "订阅额度已用完");
        if (failedProbe) throw Error("首份合成稿校验失败，停止继续请求");
        signal.throwIfAborted();
        const assigned: { key: string; title: string } = JSON.parse(
          req.messages.at(-1)!.text,
        ).assigned;
        const record: Call = { key: assigned.key, startMs: clock() - start };
        calls.push(record);
        peak = Math.max(peak, ++inflight);
        const onDelta = (value: string) => {
          if (value) {
            record.firstDeltaMs ??= clock() - start;
            record.deltas = (record.deltas ?? 0) + 1;
          }
          delta(value);
        };
        try {
          if (live) {
            const result = await provider.stream(
              req,
              onDelta,
              signal,
              tool,
              opts,
            );
            record.inputTokens = result.usage?.inputTokens;
            record.outputTokens = result.usage?.outputTokens;
            // Keep only the vocabulary of the synthetic HTML for diagnostics.
            const html = result.text;
            record.tags = [
              ...new Set(
                Array.from(html.matchAll(/<([a-z][\w-]*)/gi), (m) => m[1]),
              ),
            ];
            record.attributes = [
              ...new Set(
                Array.from(
                  html.matchAll(/\s([a-z][\w:-]*)\s*=/gi),
                  (m) => m[1],
                ),
              ),
            ];
            try {
              parsePageDraft(result.text, new Set());
            } catch (error) {
              record.draftError = String(error).slice(0, 180);
              if (results.length === 0 && calls.length === 1)
                failedProbe = true;
            }
            return result;
          }
          budget.used++;
          await new Promise((r) => setTimeout(r, 20));
          const text = JSON.stringify({
            sections: [
              {
                name: assigned.title,
                css: "",
                html: section(
                  assigned.title,
                  detail,
                  buttons[Number(assigned.key.slice(1))],
                ),
              },
            ],
          });
          onDelta(text);
          return { text, structuredModeUsed: "prompt_json" as const };
        } catch (e) {
          if (e instanceof AdapterHttpError && [402, 429].includes(e.status))
            quota = true;
          record.error = String(e).slice(0, 180);
          throw e;
        } finally {
          record.endMs = clock() - start;
          inflight--;
        }
      };
      if (concurrency === 2) return work();
      const current = queue.then(work);
      queue = current.then(
        () => {},
        () => {},
      );
      return current;
    },
  };
  const previews = new Map<string, { firstMs: number; updates: number }>();
  const parallel = new ParallelPages(ctx, adapter, budget, (e) => {
    if (start && e.type === "section_preview" && e.html) {
      const row = previews.get(e.artboardId) ?? {
        firstMs: clock() - start,
        updates: 0,
      };
      row.updates++;
      previews.set(e.artboardId, row);
    }
    if (start && e.type === "canvas_op" && e.sectionLabel)
      firstLayerMs ??= clock() - start;
  });
  const executor: HarnessCanvasToolExecutor = new HarnessCanvasToolExecutor(
    ctx,
    {
      capabilities: inferModelCapabilities("openai", "openai-chat", "gpt-4.1"),
      criticModelConfig: null,
      allowNetworkMedia: false,
      onEvent: parallel.onEvent,
      deterministicQa: runDeterministicArtboardQa,
      bridge: {
        requestCaptureScreenshot: async () => {
          throw Error("disabled");
        },
        requestCompileHtmlSection: (
          payload,
        ): Promise<CompileHtmlSectionBridgeResult> =>
          page.evaluate(
            ({ payload, baseDocument }) => {
              const bench = (
                window as unknown as {
                  FormaBench: typeof import("../src/infrastructure/html-forma-sandbox");
                }
              ).FormaBench;
              return bench.compileHtmlSectionInBrowser(payload, {
                baseDocument,
              });
            },
            { payload, baseDocument: executor.workingDocument },
          ),
      },
    },
  );
  const signal = new AbortController().signal;
  async function call(name: string, args: unknown) {
    const res = await executor.executeTool(
      { id: crypto.randomUUID(), name, arguments: JSON.stringify(args) },
      0,
      signal,
    );
    if (!res.ok) throw Error(JSON.stringify(res.result));
    return res.result;
  }
  await call("set_design_plan", { summary: topic, screens, flows });
  const { artboardId } = await call("create_artboard", {
    name: screens[0].title,
    refId: "s0",
    role: "primary",
    width: 390,
    height: 844,
    fill: "#f3f8f5",
  });
  await call("append_html_section", {
    artboardId,
    sectionName: screens[0].title,
    html: section(screens[0].title, detail, buttons[0]),
  });
  await call("finish_artboard", { artboardId });
  start = clock();
  const receipt = await parallel.run(executor, 1, signal, 100000);
  const durationMs = clock() - start;
  let overlapMs = 0;
  for (const [i, a] of calls.entries())
    for (const b of calls.slice(i + 1))
      overlapMs += Math.max(
        0,
        Math.min(a.endMs!, b.endMs!) - Math.max(a.startMs, b.startMs),
      );
  const document = executor.workingDocument;
  const pages = executor.planManager.plan!.screens.map((s, i) => {
    const ids = subtreeIds(document, s.artboardId ? [s.artboardId] : []);
    const layers = document.nodes.filter(
      (n) => ids.has(n.id) && n.id !== s.artboardId,
    );
    const report = executor.qaReports.l1.find(
      (r) => r.artboardId === s.artboardId,
    );
    const action = layers.some(
      (n) =>
        n.type === "button" &&
        n.text.trim() === buttons[i] &&
        !n.hidden &&
        n.style.opacity !== 0,
    );
    return {
      title: s.title,
      preview: s.artboardId ? previews.get(s.artboardId) : undefined,
      layerCount: layers.length,
      action,
      status: s.status,
      l1: report?.pass,
      p0: report?.p0Count,
      p1: report?.p1Count,
      issues: report?.issues,
    };
  });
  await writeFile(
    path.join(samples, code + ".forma"),
    encodeFormaPackage(document),
  );
  const images = executor.planManager
    .plan!.screens.map((s) =>
      s.artboardId
        ? '<img alt="' +
          s.title +
          '" src="data:image/svg+xml;base64,' +
          Buffer.from(exportNodeToSvg(document, s.artboardId)).toString(
            "base64",
          ) +
          '">'
        : "<p>缺少" + s.title + "</p>",
    )
    .join("");
  await writeFile(
    path.join(samples, code + ".html"),
    '<!doctype html><html lang="zh"><meta charset="utf-8"><title>样稿 ' +
      code +
      "</title><style>body{font:16px system-ui;background:#e2e7e5;margin:24px}main{display:grid;grid-template-columns:repeat(4,minmax(260px,390px));gap:16px}img{width:100%}</style><h2>样稿 " +
      code +
      '</h2><p>首屏固定，比较后续三页。<a href="' +
      code +
      '.forma">下载可编辑设计稿</a></p><main>' +
      images +
      "</main></html>",
  );
  return {
    topic,
    code,
    concurrency,
    peak,
    overlapMs,
    durationMs,
    firstLayerMs,
    requests: budget.used,
    calls,
    pages,
    receipt,
  };
}
const results: Awaited<ReturnType<typeof run>>[] = [];
try {
  const page = await browser.newPage();
  await page.route("**/*", (r) =>
    r.request().isNavigationRequest()
      ? r.fulfill({
          contentType: "text/html",
          body: "<!doctype html><body></body>",
        })
      : r.abort(),
  );
  await page.goto("https://forma-benchmark.invalid/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  outer: for (const [i, brief] of briefs.entries()) {
    for (const concurrency of (i % 2 ? [2, 1] : [1, 2]) as (1 | 2)[]) {
      const result = await run(page, brief, concurrency);
      results.push(result);
      console.log(
        result.topic,
        concurrency,
        result.durationMs,
        result.peak,
        result.calls.map((c) => c.error ?? c.outputTokens),
        result.pages.map((p) => [p.layerCount, p.action, p.l1]),
      );
      await writeFile(
        path.join(out, "results.json"),
        JSON.stringify(
          {
            live,
            quota,
            failedProbe,
            scope: "three page drafts, browser compilation and L1 only",
            results,
          },
          null,
          2,
        ),
      );
      const links = results
        .slice()
        .sort((a, b) => a.code.localeCompare(b.code))
        .map(
          (r) =>
            '<li><a href="' +
            r.code +
            '.html">' +
            r.topic +
            " · " +
            r.code +
            "</a></li>",
        )
        .join("");
      await writeFile(
        path.join(samples, "index.html"),
        '<!doctype html><html lang="zh"><meta charset="utf-8"><title>青禾样稿</title><style>body{font:18px/2 system-ui;margin:40px}</style><h1>青禾样稿</h1><p>第一屏为固定参考。后三屏评估层级、可读性、品牌一致、素材语义和可编辑性。仅验证起稿，不含连线、人工评审或返工。</p><ul>' +
          links +
          "</ul></html>",
      );
      if (
        quota ||
        failedProbe ||
        result.calls.every((c) => c.error || c.draftError)
      )
        break outer;
    }
  }
} finally {
  await browser.close();
}
if (
  results.length !== 10 ||
  results.some((r) => r.requests !== 3 || r.peak !== r.concurrency)
)
  process.exitCode = 1;

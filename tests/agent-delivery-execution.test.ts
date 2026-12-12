import test from "node:test";
import { PageDraftControls } from "../server/page-task-controls";
import assert from "node:assert/strict";
import { z } from "zod";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { createStarter } from "../src/domain/seed";
import { HarnessCanvasToolExecutor } from "../src/agent/harness/canvas-tools";
import { ModelRequestBudget } from "../src/agent/harness/delivery-checkpoint";
import {
  parsePageDraft,
  ParallelPages,
} from "../src/agent/harness/parallel-pages";
import {
  runHarnessDesignChat,
  type HarnessStreamEvent,
} from "../src/agent/harness";
import {
  runHarnessAgentLoop,
  type HarnessToolExecutorInterface,
} from "../src/agent/harness/agent-loop";
import type { UnifiedModelAdapter } from "../src/agent/adapters";

const capabilities = inferModelCapabilities("openai", "openai-chat", "gpt-4.1");
const signal = new AbortController().signal;
const block = (html: string, name = "内容") =>
  JSON.stringify({ sections: [{ name, html }] });
test("page worker can use a known asset, local typography and vector paths", () => {
  const draft = block(
    '<article style="padding: 20px"><img src="forma-asset:sku"><svg viewBox="0 0 10 10"><path fill="#a23" d="M0 0L10 10"/></svg></article>',
  );
  assert.equal(parsePageDraft(draft, new Set(["sku"])).sections.length, 1);
});
test("worker accepts product facts, child selectors and an inert button from a Codex draft", () => {
  const html =
    '<section class="tea-detail" data-forma-name="商品"><dl><div><dt>净含量</dt><dd>50g</dd></div></dl><button type="button" aria-label="加入购物袋">加入购物袋</button></section>';
  const draft = JSON.stringify({
    sections: [{ name: "商品", html, css: ".tea-detail > dl { margin:0 }" }],
  });
  assert.equal(parsePageDraft(draft, new Set()).sections[0].html, html);
});
test("geometric poster drafts can declare SVG viewport alignment and per-paint opacity", () => {
  for (const aspect of ["xMidYMid slice", "xMinYMax meet", "none"]) {
    const html =
      '<svg viewBox="0 0 342 176" preserveAspectRatio="' +
      aspect +
      '"><circle cx="120" cy="40" r="18" fill-opacity="50%"/><path d="M0 106H342" stroke="#FAF6EE" stroke-opacity=".55"/></svg>';
    assert.equal(parsePageDraft(block(html), new Set()).sections[0].html, html);
  }
});
test("workers cannot choose target IDs, navigation, component slots, network resources or executable markup", () => {
  const samples = [
    '<div data-forma-nav="other">go</div>',
    '<img src="forma-asset:missing">',
    '<div data-component="a"></div>',
    '<div onclick="log()">bad</div>',
    '<style>@import "https://example.org/style"</style>',
    '<img src="https://some.site/image">',
    '<div style="background:url(x)">x</div>',
    '<div data-image-prompt="buy"></div>',
    '<button type="submit">提交</button>',
    '<button type="button" formaction="https://example.org">支付</button>',
    '<button type="button" onclick="go()">继续</button>',
    '<dd style="background-image:url(https://example.org)">50g</dd>',
    '<svg preserveAspectRatio="url(other)"></svg>',
    '<div preserveAspectRatio="xMidYMid slice">x</div>',
    '<svg><path stroke-opacity="url(other)"/></svg>',
    '<div fill-opacity="0.3"></div>',
  ];
  for (const s of samples)
    assert.throws(() => parsePageDraft(block(s), new Set()), s);
  assert.throws(() =>
    parsePageDraft(
      '{"sections":[{"name":"a","html":"<p>x</p>","artboardId":"other"}]}',
      new Set(),
    ),
  );
});

for (const cancelOne of [false, true])
  test(
    "two workers and independent cancellation: cancelOne=" + cancelOne,
    async () => {
      const controls = new PageDraftControls();
      const ctx = {
        document: { ...createStarter(), nodes: [] },
        selection: null,
        prompt: "列出三页购买流程",
      };
      const releases = new Map<string, () => void>(),
        started: string[] = [];
      let bothReady!: () => void;
      const ready = new Promise<void>((r) => {
        bothReady = r;
      });
      const adapter: UnifiedModelAdapter = {
        complete: async () => {
          throw Error("unused");
        },
        stream: async (req, onDelta) => {
          const assigned = z
            .object({ assigned: z.object({ key: z.string() }) })
            .parse(JSON.parse(req.messages.at(-1)!.text)).assigned.key;
          assert.match(req.messages[0].text, /FORMA_PAGE_DRAFT/);
          started.push(assigned);
          const text = block(
            "<section><p>" + assigned + "</p></section>",
            assigned,
          );
          const split = text.indexOf("</section>");
          onDelta(text.slice(0, split));
          await new Promise<void>((resolve) => {
            releases.set(assigned, resolve);
            if (releases.size === 2) bothReady();
          });
          onDelta(text.slice(split));
          return { structuredModeUsed: "prompt_json", text };
        },
      };
      const events: HarnessStreamEvent[] = [];
      const parallel = new ParallelPages(
        ctx,
        adapter,
        new ModelRequestBudget(),
        (e) => events.push(e),
        controls.open,
      );
      const executor = new HarnessCanvasToolExecutor(ctx, {
        capabilities,
        onEvent: parallel.onEvent,
        allowNetworkMedia: false,
      });
      const call = (name: string, args: unknown) =>
        executor.executeTool(
          { id: crypto.randomUUID(), name, arguments: JSON.stringify(args) },
          1,
          signal,
        );
      const screens = ["首页", "商品", "支付"].map((title, i) => ({
        key: "s" + i,
        title,
        width: 390,
        height: 844,
        role: "primary",
      }));
      await call("set_design_plan", {
        summary: "完整流程",
        screens,
        flows: [],
      });
      const id = z.string().parse(
        (
          await call("create_artboard", {
            name: "首页",
            refId: "s0",
            width: 390,
            height: 844,
          })
        ).result.artboardId,
      );
      await call("append_html_section", {
        artboardId: id,
        sectionName: "首页内容",
        html: "<section>首页</section>",
      });
      executor.planManager.recordQaOutcome(id, { pass: true });
      const run = parallel.run(executor, 2, signal);
      await ready;
      assert.deepEqual(started, ["s1", "s2"]);
      assert.ok(
        events.some(
          (e) =>
            e.type === "working_state" &&
            e.state.tasks?.length === 2 &&
            e.state.tasks.every((t) => t.phase === "preparing"),
        ),
      );
      const previews = () => events.filter((e) => e.type === "section_preview");
      const early = previews();
      assert.equal(early.length, 2);
      assert.equal(new Set(early.map((e) => e.id)).size, 2);
      for (const page of executor.planManager.plan!.screens.slice(1)) {
        assert.equal(page.sectionsBuilt, 0);
        assert.ok(
          early
            .find((e) => e.artboardId === page.artboardId)
            ?.html.includes(page.key),
        );
      }
      if (cancelOne) {
        assert.ok(controls.cancel("s1"));
        assert.deepEqual(
          previews()
            .filter((e) => !e.html)
            .map((e) => e.id),
          [early[0].id],
        );
      }
      releases.get("s2")!();
      await new Promise<void>((r) => setImmediate(r));
      releases.get("s1")!();
      const result = await run;
      assert.match(result!, /已写入 1 个区块/);
      assert.deepEqual(
        previews()
          .filter((e) => !e.html)
          .map((e) => e.id)
          .sort(),
        early.map((e) => e.id).sort(),
      );
      if (cancelOne)
        assert.equal(previews().filter((e) => e.id === early[0].id).length, 2);
      const pages = executor.planManager.plan!.screens;
      for (const s of pages.slice(1)) {
        if (cancelOne && s.key === "s1") {
          assert.equal(s.status, "in_progress");
          assert.equal(s.sectionsBuilt, 0);
          assert.match(result!, /已停止此页并行起稿/);
          continue;
        }
        assert.equal(s.status, "done");
        assert.equal(s.qaPass, true);
        assert.equal(s.visualReview, "skipped");
        assert.equal(s.sectionsBuilt, 1);
        assert.ok(
          executor.workingDocument.nodes.some(
            (n) => n.parentId === s.artboardId && n.name === s.key,
          ),
        );
      }
      assert.equal(await parallel.run(executor, 3, signal), undefined);
    },
  );

const noop: HarnessToolExecutorInterface = {
  listTools: () => [],
  labelForTool: () => ({ label: "检查" }),
  executeTool: async () => ({
    ok: true,
    mutatedCanvas: false,
    result: {},
    status: "ok",
    summary: "只读",
  }),
  getNodeLedger: () => [],
  hasCanvasProgress: () => true,
  getActiveArtboardIds: () => [],
};
for (const [label, maxSteps, recoverAt] of [
  ["watchdog", 100, 8],
  ["segment budget", 2, 2],
] as const)
  test(
    label + " switches context automatically without a second user request",
    async () => {
      let calls = 0;
      const adapter: UnifiedModelAdapter = {
        complete: async () => {
          throw Error("unused");
        },
        stream: async (req) => {
          calls++;
          const continued = req.messages.some((m) => m.text === "checkpoint");
          if (continued) {
            assert.equal(calls, recoverAt + 1);
            return { text: "可交付", structuredModeUsed: "prompt_json" };
          }
          return {
            text: "",
            structuredModeUsed: "tool_call",
            toolCalls: [
              { id: String(calls), name: "inspect_layout", arguments: "{}" },
            ],
          };
        },
      };
      const result = await runHarnessAgentLoop({
        adapter,
        executor: noop,
        capabilities,
        signal,
        maxSteps,
        messages: [{ role: "user", text: "完成购买流程" }],
        checkpoint: () => ({ milestone: 3, text: "checkpoint" }),
      });
      assert.equal(result.stoppedReason, "completed");
      assert.ok(result.timeline.some((t) => t.title === "继续剩余设计"));
    },
  );
test("same checkpoint does not repeat indefinitely, and user abort issues no recovery request", async () => {
  for (const abort of [false, true]) {
    const controller = new AbortController();
    let count = 0;
    const task = runHarnessAgentLoop({
      adapter: {
        complete: async () => {
          throw Error("unused");
        },
        stream: async () => {
          count++;
          if (abort && count === 2) controller.abort();
          return {
            text: "",
            structuredModeUsed: "tool_call",
            toolCalls: [
              { id: String(count), name: "inspect_layout", arguments: "{}" },
            ],
          };
        },
      },
      executor: noop,
      capabilities,
      signal: controller.signal,
      maxSteps: 2,
      messages: [{ role: "user", text: "继续" }],
      checkpoint: () => ({ milestone: 2, text: "checkpoint" }),
    });
    if (abort) {
      await assert.rejects(task, { name: "AbortError" });
      assert.equal(count, 2);
    } else {
      assert.equal((await task).stoppedReason, "step_budget");
      assert.equal(count, 4);
    }
  }
});
test("a shared two-request budget never dispatches a third provider POST", async () => {
  const budget = new ModelRequestBudget(2);
  let count = 0;
  const wrapped = budget.transport(async () => {
    count++;
    return new Response("ok");
  });
  const sends = await Promise.allSettled(
    [1, 2, 3].map(async () =>
      wrapped("https://gateway.invalid", { method: "POST" }),
    ),
  );
  assert.equal(sends.filter((s) => s.status === "fulfilled").length, 2);
  assert.equal(budget.denied, true);
  assert.equal(count, 2);
});
test("real SDK coordinator returns partial output and observed usage at the user's request limit", async () => {
  let count = 0;
  const res = await runHarnessDesignChat(
    {
      document: createStarter(),
      selection: null,
      prompt: "画三页",
      maxModelRequests: 1,
    },
    {
      signal,
      providerName: "local",
      adapterConfig: {
        providerId: "openai",
        model: "gpt-4.1",
        baseUrl: "https://forma.invalid/v1",
        apiKey: "test",
        capabilities,
      },
      fetchImpl: async () => {
        count++;
        return new Response(
          "data: " +
            JSON.stringify({
              choices: [
                {
                  index: 0,
                  delta: {
                    tool_calls: [
                      {
                        id: "x",
                        index: 0,
                        type: "function",
                        function: { name: "inspect_layout", arguments: "{}" },
                      },
                    ],
                  },
                },
              ],
            }) +
            "\n\ndata: " +
            JSON.stringify({
              choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }],
            }) +
            "\n\ndata: [DONE]\n\n",
          { headers: { "content-type": "text/event-stream" } },
        );
      },
    },
  );
  assert.equal(res.stoppedReason, "request_limit");
  assert.equal(res.modelRequests, 1);
  assert.equal(count, 1);
});

test("confirmed scope seeds required page IDs, a prose-only generation cannot finish, and ordinary advice remains chat", async () => {
  const bridge = {
    requestCaptureScreenshot: async () => {
      throw Error("unused");
    },
    requestCompileHtmlSection: async () => {
      throw Error("unused");
    },
  };
  const options = {
    signal,
    providerName: "local",
    bridge,
    adapterConfig: {
      providerId: "openai",
      model: "gpt-4.1",
      baseUrl: "https://forma.invalid/v1",
      apiKey: "test",
      capabilities,
    },
    fetchImpl: async () =>
      new Response(
        "data: " +
          JSON.stringify({
            choices: [{ index: 0, delta: { content: "已完成。" } }],
          }) +
          "\n\ndata: " +
          JSON.stringify({
            choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
          }) +
          "\n\ndata: [DONE]\n\n",
        { headers: { "content-type": "text/event-stream" } },
      ),
  };
  const ctx = {
    document: createStarter(),
    selection: null,
    prompt: "创建四页购买流程",
  };
  const empty = await runHarnessDesignChat(ctx, options);
  assert.notEqual(empty.stoppedReason, "completed");
  assert.match(empty.reply, /尚无本次设计/);
  for (const prompt of [
    "请画 4 页购买流程",
    "做六页购买流程",
    "设计十二页购买流程",
    "设计一套移动电商界面。一共 4 页。",
  ]) {
    const result = await runHarnessDesignChat({ ...ctx, prompt }, options);
    assert.notEqual(result.stoppedReason, "completed", prompt);
    assert.match(result.reply, /尚无本次设计/);
  }
  const advice = await runHarnessDesignChat(
    { ...ctx, prompt: "如何设计四页购买流程？" },
    options,
  );
  assert.equal(advice.stoppedReason, "completed");
  assert.equal(advice.modelRequests, 1);
  const confirmed = await runHarnessDesignChat(
    {
      ...ctx,
      prompt: "按讨论好的方向制作",
      confirmedScope: {
        summary: "购买流程",
        screens: [
          {
            refId: "order",
            name: "订单",
            width: 390,
            height: 844,
            role: "primary",
            summary: "核对金额",
          },
        ],
        reusedAssets: [],
        customModules: [],
      },
    },
    options,
  );
  assert.notEqual(confirmed.stoppedReason, "completed");
  assert.equal(confirmed.designPlan?.screens[0].key, "order");
  assert.equal(confirmed.designPlan?.screens[0].status, "pending");
});

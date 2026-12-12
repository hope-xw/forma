import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { createNode, type DesignDocument } from "../src/domain/document";
import { createStarter } from "../src/domain/seed";
import type {
  AdapterMessage,
  UnifiedModelAdapter,
} from "../src/agent/adapters";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { runHarnessDesignChat } from "../src/agent/harness";
import {
  createAiSdkAdapter,
  createAiSdkLanguageModel,
  createDsmlRecoveryMiddleware,
  parseDsmlToolCalls,
} from "../src/agent/harness/ai-sdk-model";
import { HarnessCanvasToolExecutor } from "../src/agent/harness/canvas-tools";
import {
  compactArtboardHistoryMessages,
  DesignPlanManager,
} from "../src/agent/harness/design-plan";
import { LoopGuard } from "../src/agent/harness/loop-guard";
import type {
  ClientBridgeDispatcher,
  DeterministicQaReport,
  HarnessStreamEvent,
  IconStyleKind,
  VisualCriticDefect,
} from "../src/agent/harness/types";
import { runVisualDesignCritic } from "../src/agent/qa/visual-critic";

const signal = new AbortController().signal;
const capabilities = inferModelCapabilities("openai", "openai-chat", "gpt-4.1");
const config = {
  providerId: "forma-test",
  model: "gpt-4.1",
  apiKey: "test",
  baseUrl: "https://forma.invalid/v1/",
  capabilities,
};
const shot = "data:image/png;base64,AAAA";
const tool = {
  name: "draw",
  description: "Draw a section",
  parameters: {
    type: "object",
    properties: { html: { type: "string" }, width: { type: "number" } },
    required: ["html", "width"],
  },
};
const dsml =
  '<｜DSML｜function_calls><｜DSML｜invoke name="draw"><｜DSML｜parameter name="html" string="true"><p>车厘子</p></｜DSML｜parameter><｜DSML｜parameter name="width" string="false">390</｜DSML｜parameter></｜DSML｜invoke></｜DSML｜function_calls>';
function sse(deltas: object[], finish = "stop") {
  const chunks = [
    ...deltas.map((delta) => ({ choices: [{ index: 0, delta }] })),
    { choices: [{ index: 0, delta: {}, finish_reason: finish }] },
  ];
  return new Response(
    chunks.map((c) => "data: " + JSON.stringify(c) + "\n\n").join("") +
      "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  );
}
function completion(text: string) {
  return Response.json({
    id: "response",
    created: 1,
    model: config.model,
    choices: [
      {
        index: 0,
        message: { role: "assistant", content: text },
        finish_reason: "stop",
      },
    ],
  });
}
const messages: AdapterMessage[] = [
  {
    role: "user",
    text: "绘制",
    images: [{ mimeType: "image/png", dataUrl: shot }],
  },
];
const wireMessages = z.object({
  messages: z.array(
    z.object({
      role: z.string(),
      content: z.unknown(),
      tool_call_id: z.string().optional(),
      reasoning_content: z.string().optional(),
      tool_calls: z
        .array(
          z.object({
            id: z.string(),
            function: z.object({ name: z.string(), arguments: z.string() }),
          }),
        )
        .optional(),
    }),
  ),
});
const bodyOf = (init?: RequestInit) =>
  wireMessages.parse(JSON.parse(String(init?.body)));
test("DSML middleware recovers split full-width tags and typed parameters in both SDK call modes", async () => {
  assert.equal(createDsmlRecoveryMiddleware().specificationVersion, "v4");
  const raw = "前言" + dsml + "结束";
  const parsed = parseDsmlToolCalls(raw);
  assert.equal(parsed.cleanText, "前言结束");
  assert.equal(parsed.toolCalls.length, 1);
  assert.deepEqual(JSON.parse(parsed.toolCalls[0].input), {
    html: "<p>车厘子</p>",
    width: 390,
  });
  assert.equal(parseDsmlToolCalls("only <p>").cleanText, "only <p>");
  assert.deepEqual(parseDsmlToolCalls(dsml.slice(0, 70)).toolCalls, []);
  const adapter = createAiSdkAdapter(config, async (_url, init) =>
    JSON.parse(String(init?.body)).stream
      ? sse([...raw].map((content) => ({ content })))
      : completion(raw),
  );
  for (const streaming of [false, true]) {
    let visible = "";
    const req = { messages, tools: [tool] };
    const result = streaming
      ? await adapter.stream(req, (delta) => (visible += delta), signal)
      : await adapter.complete(req, signal);
    assert.equal(result.text, "前言结束");
    if (streaming) assert.equal(visible, result.text);
    assert.equal(result.finishReason, "tool-calls");
    assert.equal(result.toolCalls?.length, 1);
    assert.equal(result.toolCalls[0].name, "draw");
    assert.deepEqual(JSON.parse(result.toolCalls[0].arguments), {
      html: "<p>车厘子</p>",
      width: 390,
    });
  }
});

test("SDK streams visible prose and reasoning separately and replays native calls, images and tool results", async () => {
  let count = 0;
  const adapter = createAiSdkAdapter(config, async (url, init) => {
    assert.equal(String(url), "https://forma.invalid/v1/chat/completions");
    const body = bodyOf(init);
    assert.match(JSON.stringify(body.messages[0].content), /data:image\/png/);
    if (++count === 1)
      return sse(
        [
          { reasoning_content: "构图" },
          { content: "绘制。" },
          {
            tool_calls: [
              {
                index: 0,
                id: "call-native",
                type: "function",
                function: { name: "draw", arguments: '{"html":"标题",' },
              },
            ],
          },
          {
            tool_calls: [{ index: 0, function: { arguments: '"width":390}' } }],
          },
        ],
        "tool_calls",
      );
    assert.deepEqual(
      body.messages.map((m) => m.role),
      ["user", "assistant", "tool"],
    );
    assert.equal(body.messages[1].reasoning_content, "构图");
    assert.equal(body.messages[1].tool_calls?.[0].id, "call-native");
    assert.equal(body.messages[2].tool_call_id, "call-native");
    assert.equal(body.messages[2].content, '{"ok":true}');
    return sse([{ content: "已完成" }]);
  });
  let text = "",
    thought = "";
  const calls: string[] = [];
  const first = await adapter.stream(
    { messages, tools: [tool] },
    (d) => (text += d),
    signal,
    (i, c) => {
      assert.equal(i, 0);
      assert.equal(c.name, "draw");
      calls.push(c.arguments);
    },
    { onReasoningDelta: (d) => (thought += d) },
  );
  assert.deepEqual(
    [text, thought, calls],
    ["绘制。", "构图", ['{"html":"标题",', '{"html":"标题","width":390}']],
  );
  assert.equal(first.toolCalls?.length, 1);
  const result = await adapter.stream(
    {
      messages: [
        ...messages,
        {
          role: "assistant",
          text: first.text,
          toolCalls: first.toolCalls,
          reasoningContent: first.reasoningContent,
        },
        {
          role: "tool",
          toolCallId: "call-native",
          toolName: "draw",
          text: '{"ok":true}',
        },
      ],
      tools: [tool],
    },
    () => {},
    signal,
  );
  assert.equal(result.text, "已完成");
  assert.equal(count, 2);
});

test("native Anthropic and Gemini models use the configured gateways and model identifiers", async () => {
  for (const protocol of ["anthropic-messages", "gemini-native"] as const) {
    const baseUrl =
      protocol === "anthropic-messages"
        ? "https://forma.invalid/proxy/v1/"
        : "https://forma.invalid/v1beta/";
    const model = createAiSdkLanguageModel(
      { ...config, baseUrl, protocol, extraHeaders: { "x-tenant": "forma" } },
      async (url, init) => {
        assert.equal(new Headers(init?.headers).get("x-tenant"), "forma");
        assert.equal(
          String(url),
          protocol === "anthropic-messages"
            ? "https://forma.invalid/proxy/v1/messages"
            : "https://forma.invalid/v1beta/models/gpt-4.1:generateContent",
        );
        return protocol === "anthropic-messages"
          ? Response.json({
              type: "message",
              role: "assistant",
              id: "m1",
              model: config.model,
              content: [{ type: "text", text: "ok" }],
              stop_reason: "end_turn",
              usage: { input_tokens: 1, output_tokens: 1 },
            })
          : Response.json({
              candidates: [
                {
                  content: { role: "model", parts: [{ text: "ok" }] },
                  finishReason: "STOP",
                },
              ],
            });
      },
    );
    const res = await model.doGenerate({
      prompt: [{ role: "user", content: [{ type: "text", text: "hi" }] }],
    });
    assert.ok(res.content.some((p) => p.type === "text" && p.text === "ok"));
  }
});

const dimensions = { width: 390, height: 844 };
const plan = {
  summary: "完成购买流程",
  screens: ["首页", "详情", "支付"].map((title, i) => ({
    key: "s" + i,
    title,
    ...dimensions,
    role: i === 0 ? ("primary" as const) : ("detail" as const),
  })),
  flows: [
    { from: "s0", to: "s1", trigger: "商品" },
    { from: "s1", to: "s2", trigger: "支付" },
  ],
};
function emptyDoc(): DesignDocument {
  return { ...createStarter(), nodes: [] };
}
function l1(_doc: DesignDocument, artboardId: string): DeterministicQaReport {
  return {
    artboardId,
    artboardName: "首页",
    pass: true,
    p0Count: 0,
    p1Count: 0,
    issues: [],
    summary: "已检查",
    metrics: {
      totalNodes: 1,
      textNodes: 0,
      imageNodes: 0,
      uniqueAssets: 0,
      coverageRatio: 1,
      tokenBoundRatio: 0,
    },
  };
}
test("completion gate names each empty, active and pending board, including unplanned roots and hidden children", () => {
  const manager = new DesignPlanManager();
  assert.equal(manager.computeDynamicStepBudget({ hasSelection: false }), 48);
  manager.setPlan(plan);
  assert.equal(manager.computeDynamicStepBudget({ hasSelection: false }), 90);
  assert.equal(
    manager.computeDynamicStepBudget({ hasSelection: false, baseMaxSteps: 52 }),
    90,
  );
  assert.equal(manager.computeDynamicStepBudget({ hasSelection: true }), 90);
  const doc = emptyDoc();
  plan.screens.forEach((screen) => {
    const board = createNode("frame");
    board.id = screen.key;
    doc.nodes.push(board);
    if (screen.key !== "s2") manager.bindArtboard(screen.title, board.id);
  });
  const visible = createNode("text", "s0"),
    invisible = createNode("text", "s1");
  invisible.hidden = true;
  doc.nodes.push(visible, invisible);
  manager.recordSectionBuilt("s0");
  manager.recordQaOutcome("s0", { pass: true, score: 9 });
  manager.recordQaOutcome("s1", { pass: false, incrementRepair: true });
  const roots = plan.screens.map((s) => s.key);
  let result = manager.evaluateCompletionGate(doc, roots, new Set(["s1"]));
  assert.equal(result.allowStop, false);
  assert.deepEqual(result.emptyArtboardIds, ["s1", "s2"]);
  assert.deepEqual(result.unfinishedScreens, ["详情", "支付"]);
  assert.match(result.reminderMessage!, /s1/);
  manager.setPlan({ ...plan, summary: "修改说明" });
  assert.equal(manager.plan?.screens[1].repairRounds, 1);
  for (const key of ["s1", "s2"]) {
    manager.bindArtboard(key, key);
    manager.recordSectionBuilt(key);
    doc.nodes.push(createNode("text", key));
    manager.recordQaOutcome(key, { pass: true });
  }
  assert.match(
    manager.evaluateCompletionGate(doc, roots, new Set()).reminderMessage!,
    /wire_prototype/,
  );
  visible.interactions = [{ actions: [{ kind: "navigate", target: "s0" }] }];
  assert.equal(
    manager.evaluateCompletionGate(doc, roots, new Set()).allowStop,
    false,
  );
  visible.interactions = [
    { actions: [{ kind: "overlay", target: "s1", position: "center" }] },
  ];
  assert.deepEqual(
    manager.evaluateCompletionGate(doc, roots, new Set()).missingFlows,
    [plan.flows[1]],
  );
  doc.nodes.find((n) => n.id === "s1")!.interaction = {
    actions: [{ kind: "navigate", target: "s2" }],
  };
  assert.ok(manager.evaluateCompletionGate(doc, roots, new Set()).allowStop);
  assert.equal(
    manager.evaluateCompletionGate(doc, roots, new Set(["s1"])).allowStop,
    false,
  );
  result = manager.evaluateCompletionGate(doc, [...roots, "extra"], new Set());
  assert.deepEqual(result.emptyArtboardIds, ["extra"]);
  const guard = new LoopGuard();
  assert.ok(guard.shouldInjectSoftWrapUp(19, 22));
  assert.equal(guard.shouldInjectSoftWrapUp(19, 22), false);
  assert.ok(guard.shouldInjectSoftWrapUp(43, 46));
});

test("HTML history compression preserves call/result linkage, small fields, other screens and the original batch", () => {
  const content = "a".repeat(1900);
  const call = (id: string, html: string, css: string) => ({
    id,
    name: "append_html_section",
    arguments: JSON.stringify({
      artboardId: id,
      html,
      css,
      sectionName: "hero",
    }),
  });
  const original: AdapterMessage[] = [
    {
      role: "assistant",
      text: "",
      toolCalls: [
        call("s0", content, content),
        call("s1", content, "h1{}"),
        call("s0", "<b/>", "b{}"),
      ],
    },
    {
      role: "tool",
      text: "ok",
      toolCallId: "s0",
      toolName: "append_html_section",
    },
  ];
  const compact = compactArtboardHistoryMessages(
    original,
    "s0",
    "首页",
    "完成首页",
  );
  assert.match(compact[0].toolCalls![0].arguments, /已完成画板 首页/);
  assert.deepEqual(
    compact[0].toolCalls!.slice(1),
    original[0].toolCalls!.slice(1),
  );
  assert.equal(compact[1], original[1]);
  assert.match(original[0].toolCalls![0].arguments, /a{1900}/);
  assert.ok(
    JSON.stringify(compact).length < JSON.stringify(original).length - 3000,
  );
});

const toolPacket = (name: string, args: unknown, id: string) => ({
  tool_calls: [
    {
      index: 0,
      type: "function",
      id,
      function: { name, arguments: JSON.stringify(args) },
    },
  ],
});
test("built-in SDK harness steers a premature summary past screen one and finishes all three screens above the initial budget", async () => {
  const boards: string[] = [],
    sections: string[] = [];
  const events: HarnessStreamEvent[] = [];
  const html = "<section>" + "车厘子".repeat(180) + "</section>";
  let step = 0;
  const result = await runHarnessDesignChat(
    {
      document: emptyDoc(),
      selection: null,
      prompt: "创建首页、详情和支付三屏，连线。",
      engineMode: "builtin",
    },
    {
      providerName: "Fixture",
      adapterConfig: config,
      signal,
      allowNetworkMedia: false,
      maxSteps: 4,
      deterministicQa: l1,
      onEvent: (e) => events.push(e),
      fetchImpl: async (_url, init) => {
        const body = bodyOf(init);
        const last = body.messages.at(-1)!;
        const act = (name: string, args: unknown) =>
          sse([toolPacket(name, args, "t" + step)], "tool_calls");
        const toolResult = () =>
          z
            .record(z.string(), z.unknown())
            .parse(JSON.parse(String(last.content)));
        switch (++step) {
          case 1:
            return act("set_design_plan", plan);
          case 2:
          case 3:
          case 4: {
            if (step > 2)
              boards.push(z.string().parse(toolResult().artboardId));
            const s = plan.screens[step - 2];
            return act("create_artboard", {
              refId: s.key,
              name: s.title,
              ...dimensions,
            });
          }
          case 5:
            boards.push(z.string().parse(toolResult().artboardId));
            return act("append_html_section", {
              artboardId: boards[0],
              sectionName: "商品",
              html,
            });
          case 6:
          case 9:
          case 11: {
            sections.push(z.string().parse(toolResult().sectionNodeId));
            return act("finish_artboard", {
              artboardId: boards[sections.length - 1],
            });
          }
          case 7:
            return sse([{ content: "首页已完成。" }]);
          case 8:
            assert.match(String(last.content), /详情.*支付/);
            assert.ok(
              body.messages.some(
                (m) => m.role === "assistant" && m.content === "首页已完成。",
              ),
            );
            assert.ok(
              body.messages
                .flatMap((m) => m.tool_calls ?? [])
                .some((c) => c.function.arguments.includes("已归档压缩")),
            );
            return act("append_html_section", {
              artboardId: boards[1],
              sectionName: "详情",
              html,
            });
          case 10:
            return act("append_html_section", {
              artboardId: boards[2],
              sectionName: "支付",
              html,
            });
          case 12:
            return act("wire_prototype", {
              links: [
                { sourceNodeId: sections[0], targetArtboardId: boards[1] },
                { sourceNodeId: sections[1], targetArtboardId: boards[2] },
              ],
            });
          case 13:
            assert.equal(toolResult().ok, true);
            return sse([{ content: "三屏及流程均已完成。" }]);
          default:
            throw Error("多余的模型调用");
        }
      },
    },
  );
  assert.equal(result.stoppedReason, "completed");
  assert.equal(step, 13);
  assert.deepEqual(
    result.designPlan?.screens.map((s) => [
      s.status,
      s.sectionsBuilt,
      s.qaPass,
    ]),
    Array(3).fill(["done", 1, true]),
  );
  assert.equal(result.qaReports?.l1.length, 3);
  assert.equal(result.htmlDraft?.artboards?.length, 3);
  assert.equal(
    events.filter((e) => e.type === "qa_result" && e.tier === "L1" && e.pass)
      .length,
    3,
  );
  assert.ok(
    events.some(
      (e) =>
        e.type === "plan_updated" &&
        e.plan.screens.every((s) => s.status === "pending"),
    ),
  );
});

function startExecutor(
  options: Partial<
    ConstructorParameters<typeof HarnessCanvasToolExecutor>[1]
  > = {},
  search?: boolean,
) {
  const events: HarnessStreamEvent[] = [];
  const ctx = {
    document: emptyDoc(),
    selection: null,
    prompt: "制作车厘子商品详情",
    webSearchEnabled: search,
  };
  const executor = new HarnessCanvasToolExecutor(ctx, {
    capabilities,
    allowNetworkMedia: false,
    ...options,
    onEvent: (e) => events.push(e),
  });
  const call = (name: string, args: unknown) =>
    executor.executeTool(
      { name, arguments: JSON.stringify(args), id: crypto.randomUUID() },
      1,
      signal,
    );
  return { executor, call, events };
}
test("finish_artboard enforces the empty-board baseline even with an injected passing L1 and rechecks after repair", async () => {
  const { executor, call, events } = startExecutor({ deterministicQa: l1 });
  await call("set_design_plan", {
    ...plan,
    screens: [plan.screens[0]],
    flows: [],
  });
  const id = z
    .string()
    .parse(
      (await call("create_artboard", { name: "首页", ...dimensions })).result
        .artboardId,
    );
  const failed = await call("finish_artboard", { artboardId: id });
  assert.equal(failed.ok, false);
  assert.equal(failed.result.qaFailed, true);
  assert.equal(failed.result.tier, "L1");
  assert.match(JSON.stringify(failed.result.p0Issues), /empty_artboard/);
  assert.equal(executor.planManager.plan?.screens[0].status, "qa_failed");
  assert.ok(executor.workingArtboardIds.has(id));
  await call("append_html_section", {
    artboardId: id,
    sectionName: "商品",
    html: "<div>车厘子</div>",
  });
  assert.ok((await call("finish_artboard", { artboardId: id })).ok);
  assert.deepEqual(executor.getActiveArtboardIds(), []);
  assert.deepEqual(
    executor.qaReports.l1.map((q) => q.pass),
    [false, true],
  );
  assert.equal(executor.planManager.plan?.screens[0].status, "done");
  assert.equal(executor.planManager.plan?.screens[0].repairRounds, 1);
  assert.deepEqual(
    events.flatMap((e) =>
      e.type === "qa_result" && e.tier === "L1" ? [e.round] : [],
    ),
    [1, 2],
  );
});

const p0: VisualCriticDefect = {
  severity: "p0",
  category: "visual_copy_alignment",
  sectionName: "商品",
  description: "车厘子配了咖啡图",
  action: "regenerate_asset",
  fixInstruction: "替换为车厘子实拍图",
};
function critique(value: number, defects: VisualCriticDefect[] = []) {
  return {
    scores: {
      visualCopyAlignment: value,
      typographyCleanliness: value,
      hierarchyWhitespace: value,
      domainAuthenticity: value,
      flowCompleteness: value,
    },
    summary: "检查商品图与文字",
    defects,
  };
}
for (const repairPasses of [true, false])
  test(
    "independent screenshot critic " +
      (repairPasses
        ? "accepts the targeted replacement on round two"
        : "caps failed repairs at two and keeps the negative score"),
    async () => {
      let captures = 0,
        reviews = 0;
      const bridge: ClientBridgeDispatcher = {
        async requestCompileHtmlSection(payload) {
          const node = createNode("text", payload.artboardId);
          node.text = payload.html.includes("实拍") ? "车厘子实拍" : "车厘子";
          node.name = payload.sectionName;
          return {
            sectionNodeId: node.id,
            createdNodeIds: [node.id],
            nodeCount: 1,
            measuredWidth: 390,
            measuredHeight: 100,
            artboardWidth: 390,
            artboardHeight: 844,
            usedHeight: 100,
            remainingHeight: 744,
            componentsInserted: 0,
            tokensBound: 0,
            layoutWarnings: [],
            appliedOperations: [
              ...(payload.replaceNodeId
                ? [{ type: "remove" as const, id: payload.replaceNodeId }]
                : []),
              { type: "create", node },
            ],
          };
        },
        async requestCaptureScreenshot({ artboardId, scale }) {
          assert.equal(scale, 1.5);
          captures++;
          return { artboardId, name: "首页", ...dimensions, dataUrl: shot };
        },
      };
      const { call, executor, events } = startExecutor({
        bridge,
        capabilities: { ...capabilities, supportsVision: false },
        deterministicQa: l1,
        criticModelConfig: {
          ...config,
          model: "isolated-vlm",
          protocol: "openai-chat",
        },
        fetchImpl: async (_url, init) => {
          const body = bodyOf(init);
          assert.deepEqual(
            body.messages.map((m) => m.role),
            ["system", "user"],
          );
          assert.match(
            JSON.stringify(body.messages[1].content),
            /data:image\/png/,
          );
          assert.equal(JSON.parse(String(init?.body)).model, "isolated-vlm");
          assert.doesNotMatch(
            JSON.stringify(body.messages),
            /GENERATING_SESSION_SENTINEL/,
          );
          assert.equal(JSON.parse(String(init?.body)).tools, undefined);
          const bad = ++reviews === 1 || !repairPasses;
          return completion(
            "评审结果\n```json\n" +
              JSON.stringify(critique(bad ? 6 : 9, bad ? [p0] : [])) +
              "\n```",
          );
        },
      });
      await call("set_design_plan", {
        ...plan,
        screens: [plan.screens[0]],
        flows: [],
      });
      const id = z
        .string()
        .parse(
          (await call("create_artboard", { name: "首页", ...dimensions }))
            .result.artboardId,
        );
      let built = await call("append_html_section", {
        artboardId: id,
        sectionName: "商品",
        html: "<p>GENERATING_SESSION_SENTINEL</p>",
      });
      const finish = () => call("finish_artboard", { artboardId: id });
      const first = await finish();
      assert.equal(first.ok, false);
      assert.equal(first.result.tier, "L2");
      assert.deepEqual(first.result.defects, [p0]);
      assert.match(String(first.result.repairInstruction), /replaceNodeId/);
      assert.ok(executor.workingArtboardIds.has(id));
      built = await call("append_html_section", {
        artboardId: id,
        sectionName: "商品",
        html: "<p>车厘子实拍</p>",
        replaceNodeId: built.result.sectionNodeId,
      });
      assert.ok(built.ok, built.error);
      const second = await finish();
      assert.equal(second.ok, repairPasses);
      if (!repairPasses) {
        const capped = await finish();
        assert.equal(capped.ok, false);
        assert.equal(executor.evaluateCompletionGate().allowStop, false);
        assert.equal(capped.result.qaPass, false);
        assert.ok(capped.result.repairLimitReached);
      }
      assert.deepEqual([captures, reviews], [2, 2]);
      assert.equal(
        executor.planManager.plan?.screens[0].status,
        repairPasses ? "done" : "qa_failed",
      );
      assert.equal(executor.planManager.plan?.screens[0].qaPass, repairPasses);
      assert.equal(
        executor.planManager.plan?.screens[0].repairRounds,
        repairPasses ? 1 : 2,
      );
      assert.deepEqual(
        executor.qaReports.l2.map((r) => r.round),
        [1, 2],
      );
      assert.deepEqual(
        events.flatMap((e) =>
          e.type === "qa_result" && e.tier === "L2" ? [e.p0Count] : [],
        ),
        [1, repairPasses ? 0 : 1],
      );
    },
  );

test("critic derives weighted pass independently, skips malformed output and propagates user cancellation", async () => {
  let report = critique(8);
  report.scores.visualCopyAlignment = 4;
  const adapter: UnifiedModelAdapter = {
    stream: async () => {
      throw Error("unexpected stream");
    },
    complete: async () => ({
      text: JSON.stringify(report),
      structuredModeUsed: "prompt_json",
    }),
  };
  const input = {
    adapter,
    screenshotDataUrl: shot,
    artboardId: "b1",
    artboardName: "商品",
    userPrompt: "设计",
    round: 1,
    signal,
  };
  const weighted = await runVisualDesignCritic(input);
  assert.equal(weighted.overallScore, 39 / 5.5);
  assert.equal(weighted.pass, false);
  report = critique(10, [p0]);
  assert.equal((await runVisualDesignCritic(input)).pass, false);
  report.scores.flowCompleteness = 11;
  const skipped = await runVisualDesignCritic(input);
  assert.equal(skipped.pass, false);
  assert.ok(skipped.skippedReason);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    runVisualDesignCritic({ ...input, signal: controller.signal }),
    { name: "AbortError" },
  );
});

test("search tools require explicit enablement and callback, including direct tool invocation", async () => {
  let searches = 0,
    reads = 0;
  const options = {
    webSearch: async (query: string) => {
      searches++;
      return {
        query,
        provider: "test",
        results: [
          { title: "设计参考", url: "https://example.org", snippet: "摘要" },
        ],
      };
    },
    fetchReference: async (url: string) => {
      reads++;
      return { url, title: "设计参考", excerpt: "参考内容" };
    },
  };
  for (const enabled of [false, undefined, true]) {
    const { executor, call, events } = startExecutor(options, enabled);
    for (const name of ["web_search", "fetch_reference"])
      assert.equal(
        executor.listTools().some((t) => t.name === name),
        enabled === true,
      );
    assert.equal(
      (await call("web_search", { query: "车厘子包装" })).ok,
      enabled === true,
    );
    assert.equal(
      (await call("fetch_reference", { url: "https://example.org" })).ok,
      enabled === true,
    );
    if (enabled)
      assert.ok(
        events.some(
          (e) =>
            e.type === "web_search_result" &&
            e.provider === "test" &&
            e.topTitles[0] === "设计参考",
        ),
      );
  }
  assert.deepEqual([searches, reads], [1, 1]);
  assert.equal(
    startExecutor({}, true)
      .executor.listTools()
      .some((t) => t.name === "web_search"),
    false,
  );
});

test("asset batches register reusable bitmaps, pass placeholder IDs to L1, and support three local icon styles", async () => {
  const placeholderId = "img-" + "a".repeat(64);
  let calls = 0;
  const { call, executor } = startExecutor({
    assetResolver: async ({ subject }) => {
      calls++;
      return {
        assetId: placeholderId,
        kind: "placeholder",
        source: "placeholder",
        placeholder: true,
        asset: { name: subject, width: 1, height: 1, data: shot },
      };
    },
    deterministicQa: (doc, id, options) => {
      assert.ok(options?.placeholderAssetIds?.has(placeholderId));
      return l1(doc, id);
    },
  });
  const slot = { slotRole: "product_photo", subject: "红色车厘子" };
  const batch = await call("resolve_visual_asset", { items: [slot, slot] });
  assert.ok(batch.ok, batch.error);
  assert.equal(calls, 2);
  assert.equal(executor.mediaRegistry.get(placeholderId)?.name, slot.subject);
  assert.match(JSON.stringify(batch.result), /forma-asset:img-/);
  assert.doesNotMatch(JSON.stringify(batch.result), /base64/);
  assert.equal(
    (await call("resolve_visual_asset", { items: Array(9).fill(slot) })).ok,
    false,
  );
  assert.equal(calls, 2);
  assert.ok((await call("resolve_visual_asset", slot)).ok);
  const board = (await call("create_artboard", { name: "测试", ...dimensions }))
    .result.artboardId;
  await call("append_html_section", {
    artboardId: board,
    sectionName: "商品",
    html: `<img src="forma-asset:${placeholderId}" />`,
  });
  assert.ok((await call("finish_artboard", { artboardId: board })).ok);
  assert.equal(
    executor.latestLegacyHtmlDraft?.images?.[placeholderId]?.data,
    shot,
  );
  assert.match(
    executor.latestLegacyHtmlDraft?.html ?? "",
    /data-forma-asset-id/,
  );
  for (const style of [
    "outline",
    "duotone",
    "color-badge",
  ] satisfies IconStyleKind[]) {
    const result = await call("resolve_icon", { query: "gift", style });
    assert.ok(result.ok);
    assert.match(
      JSON.stringify(result.result.items),
      style === "outline" ? /<svg/ : /<rect/,
    );
  }
});

test("mixed native/DSML responses execute each distinct invocation once", async () => {
  const native = "draw";
  const args = { html: "<p>车厘子</p>", width: 390 };
  const text = dsml + dsml.replace("<p>车厘子</p>", "<p>糕点</p>");
  const toolkit = createAiSdkAdapter(config, async (_url, init) => {
    const call = {
      id: "native",
      type: "function",
      function: { name: native, arguments: JSON.stringify(args) },
    };
    if (JSON.parse(String(init?.body)).stream)
      return sse(
        [{ content: text }, { tool_calls: [{ index: 0, ...call }] }],
        "tool_calls",
      );
    return Response.json({
      choices: [
        {
          message: { content: text, tool_calls: [call] },
          finish_reason: "tool_calls",
        },
      ],
    });
  });
  for (const result of [
    await toolkit.complete({ messages, tools: [tool] }, signal),
    await toolkit.stream({ messages, tools: [tool] }, () => {}, signal),
  ]) {
    assert.equal(result.text, "");
    assert.deepEqual(
      result.toolCalls?.map((c) => JSON.parse(c.arguments).html).sort(),
      ["<p>糕点</p>", "<p>车厘子</p>"].sort(),
    );
  }
});

test("SDK transport renews the idle deadline on hidden DSML bytes and fails on a genuinely stalled stream", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const turn = () => new Promise<void>((resolve) => setImmediate(resolve));
  const controllers: ReadableStreamDefaultController<Uint8Array>[] = [];
  const adapter = createAiSdkAdapter(
    config,
    async () =>
      new Response(
        new ReadableStream<Uint8Array>({
          start(c) {
            controllers.push(c);
          },
        }),
        { headers: { "content-type": "text/event-stream" } },
      ),
  );
  const req = { messages, tools: [tool] };
  const work = adapter.stream(req, () => {}, signal, undefined, {
    idleTimeoutMs: 50,
  });
  await turn();
  const send = (data: string) =>
    controllers[0].enqueue(new TextEncoder().encode("data: " + data + "\n\n"));
  for (const content of [
    dsml.slice(0, 80),
    dsml.slice(80, 120),
    dsml.slice(120, 150),
    dsml.slice(150),
  ]) {
    t.mock.timers.tick(30);
    send(JSON.stringify({ choices: [{ delta: { content } }] }));
    await turn();
  }
  send("[DONE]");
  controllers[0].close();
  assert.equal((await work).toolCalls?.length, 1);
  const failure = assert.rejects(
    adapter.stream(req, () => {}, signal, undefined, { idleTimeoutMs: 50 }),
    { name: "IdleTimeoutError" },
  );
  await turn();
  t.mock.timers.tick(51);
  await failure;
});

test("gate steering is bounded even if the provider ignores every unfinished screen", async () => {
  let steps = 0;
  const result = await runHarnessDesignChat(
    {
      document: emptyDoc(),
      selection: null,
      prompt: "设计三屏",
      engineMode: "builtin",
    },
    {
      providerName: "Fixture",
      adapterConfig: config,
      signal,
      fetchImpl: async () =>
        ++steps === 1
          ? sse([toolPacket("set_design_plan", plan, "plan")], "tool_calls")
          : sse([{ content: "完成。" }]),
    },
  );
  assert.equal(steps, 6);
  assert.equal(result.stoppedReason, "step_budget");
  assert.match(result.reply, /首页.*详情.*支付/);
  assert.ok(result.designPlan?.screens.every((s) => s.status === "pending"));
});

test("built-in finish uses Track 1 L1 on a populated but underfilled board, then passes the repaired native layers", async () => {
  const doc = emptyDoc();
  const board = createNode("frame");
  board.name = "商品详情";
  Object.assign(board.style, dimensions, { layout: "free" });
  const panel = createNode("rectangle", board.id);
  panel.name = "商品卡";
  Object.assign(panel.style, {
    x: 12,
    y: 12,
    width: 80,
    height: 60,
    fill: "#ff5544",
  });
  doc.nodes.push(board, panel);
  const caps = { ...capabilities, supportsVision: false };
  let step = 0;
  const result = await runHarnessDesignChat(
    {
      document: doc,
      selection: board.id,
      prompt: "检查并修复商品详情画板",
      engineMode: "builtin",
    },
    {
      adapterConfig: { ...config, capabilities: caps },
      providerName: "Fixture",
      signal,
      fetchImpl: async (_url, init) => {
        const last = bodyOf(init).messages.at(-1)!;
        switch (++step) {
          case 1:
          case 3:
            return sse(
              [
                toolPacket(
                  "finish_artboard",
                  { artboardId: board.id },
                  "finish" + step,
                ),
              ],
              "tool_calls",
            );
          case 2:
            assert.match(String(last.content), /underfilled_artboard/);
            return sse(
              [
                toolPacket(
                  "mutate_nodes",
                  {
                    edits: [
                      {
                        op: "update",
                        id: panel.id,
                        style: { width: 340, height: 500 },
                      },
                    ],
                  },
                  "repair",
                ),
              ],
              "tool_calls",
            );
          case 4:
            assert.match(String(last.content), /"qaPass":true/);
            return sse([{ content: "画板已通过检查。" }]);
          default:
            throw Error("unexpected turn");
        }
      },
    },
  );
  assert.equal(result.stoppedReason, "completed");
  assert.deepEqual(
    result.qaReports?.l1.map((report) => report.pass),
    [false, true],
  );
  assert.ok(result.qaReports?.l1[1].metrics.coverageRatio! > 0.4);
});

test("compatible streaming consumes JSON text, indexed tool calls and usage, and rejects reasoning-only output", async () => {
  for (const kind of ["text", "tools", "empty"]) {
    const adapter = createAiSdkAdapter(config, async () =>
      Response.json({
        choices: [
          {
            index: 0,
            message:
              kind === "tools"
                ? {
                    role: "assistant",
                    content: null,
                    tool_calls: [
                      {
                        id: "one",
                        type: "function",
                        function: {
                          name: "draw",
                          arguments: '{"width":42,"html":"<p>hi</p>"}',
                        },
                      },
                    ],
                  }
                : {
                    role: "assistant",
                    content: kind === "text" ? "你好" : "  ",
                    reasoning_content: "internal",
                  },
            finish_reason: kind === "tools" ? "tool_calls" : "stop",
          },
        ],
        usage: { prompt_tokens: 4, completion_tokens: 3, total_tokens: 7 },
      }),
    );
    const run = adapter.stream({ messages, tools: [tool] }, () => {}, signal);
    if (kind === "empty") {
      await assert.rejects(
        run,
        /模型本轮未返回有效文本或工具调用，请重试或切换模型/,
      );
    } else {
      const result = await run;
      assert.equal(result.usage?.inputTokens, 4);
      if (kind === "text") assert.equal(result.text, "你好");
      else assert.equal(result.toolCalls?.[0].id, "one");
    }
  }
});

test("compatible streaming reports an empty JSON choices array", async () => {
  const adapter = createAiSdkAdapter(config, async () =>
    Response.json({ choices: [] }),
  );
  await assert.rejects(
    adapter.stream({ messages }, () => {}, signal),
    /模型本轮未返回有效文本或工具调用，请重试或切换模型/,
  );
});

test("Anthropic retains a user-supplied gateway prefix when posting messages", async () => {
  const model = createAiSdkLanguageModel(
    {
      ...config,
      protocol: "anthropic",
      baseUrl: "https://gateway.example.com/anthropic/",
    },
    async (url) => {
      assert.equal(
        String(url),
        "https://gateway.example.com/anthropic/messages",
      );
      return Response.json({
        type: "message",
        role: "assistant",
        id: "m1",
        model: config.model,
        content: [{ type: "text", text: "ok" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1 },
      });
    },
  );
  await model.doGenerate({
    prompt: [{ role: "user", content: [{ type: "text", text: "test" }] }],
  });
});

test("the canvas tool routes eight slots through the real batch resolver and excludes earlier run assets", async () => {
  const { createVisualAssetRouter } = await import("../src/agent/asset-router");
  const { createProceduralBackdropAsset } =
    await import("../src/agent/media-assets");
  const usedAssetIds = new Set<string>();
  let active = 0,
    peak = 0;
  const bitmap = createProceduralBackdropAsset("catalog photo");
  const router = createVisualAssetRouter({
    allowNetwork: false,
    usedAssetIds,
    async generateBitmap() {
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 3));
      active--;
      return bitmap;
    },
  });
  const { call } = startExecutor({
    usedAssetIds,
    assetBatchResolver: router.resolveBatch,
    assetResolver: async () => assert.fail("bypassed batch resolver"),
  });
  const slot = { slotRole: "product_photo", subject: "x-photo-custom" };
  const single = await call("resolve_visual_asset", slot);
  assert.equal(single.result.assetId, bitmap.assetId);
  const batch = await call("resolve_visual_asset", {
    items: Array.from({ length: 8 }, (_, i) => ({
      ...slot,
      subject: slot.subject + i,
    })),
  });
  assert.equal(batch.ok, true, batch.summary);
  const items = z
    .array(z.object({ assetId: z.string(), kind: z.string() }))
    .parse(batch.result.items);
  assert.ok(
    items.every(
      (item) => item.kind === "placeholder" && item.assetId !== bitmap.assetId,
    ),
  );
  assert.equal(new Set(items.map((item) => item.assetId)).size, 8);
  assert.equal(peak, 4);
});

test("an explicitly disabled critic never captures via a vision-capable routed fallback", async () => {
  const { call, executor, events } = startExecutor({
    capabilities: { ...capabilities, supportsVision: true },
    adapterConfig: config,
    criticModelConfig: null,
    deterministicQa: l1,
    bridge: {
      async requestCompileHtmlSection(payload) {
        const node = createNode("text", payload.artboardId);
        return {
          sectionNodeId: node.id,
          createdNodeIds: [node.id],
          nodeCount: 1,
          measuredWidth: 390,
          measuredHeight: 100,
          artboardWidth: 390,
          artboardHeight: 844,
          usedHeight: 100,
          remainingHeight: 744,
          componentsInserted: 0,
          tokensBound: 0,
          layoutWarnings: [],
          appliedOperations: [{ type: "create", node }],
        };
      },
      async requestCaptureScreenshot() {
        captures++;
        throw Error("unexpected capture");
      },
    },
  });
  let captures = 0;
  const created = await call("create_artboard", {
    name: "画板",
    ...dimensions,
  });
  const artboardId = created.result.artboardId;
  assert.ok(
    (
      await call("append_html_section", {
        artboardId,
        sectionName: "商品",
        html: "<section>商品</section>",
      })
    ).ok,
  );
  assert.ok((await call("finish_artboard", { artboardId })).ok);
  assert.equal(captures, 0);
  assert.ok(executor.qaReports.l2.at(-1)?.skippedReason);
  assert.ok(
    events.some(
      (e) =>
        e.type === "qa_result" &&
        e.tier === "L2" &&
        !e.pass &&
        !!e.skippedReason,
    ),
  );
});

test("step budgets respect declared screens with or without a selection, including explicit ceilings", () => {
  const manager = new DesignPlanManager();
  for (const count of [0, 1, 2, 3, 4, 6, 7, 32]) {
    if (count)
      manager.setPlan({
        summary: "春节",
        flows: [],
        screens: Array.from({ length: count }, (_, i) => ({
          ...plan.screens[0],
          key: String(i),
        })),
      });
    for (const hasSelection of [false, true]) {
      const multi = Math.min(200, Math.max(80, 30 * count));
      assert.equal(
        manager.computeDynamicStepBudget({ hasSelection }),
        count > 1 ? multi : hasSelection ? 24 : 48,
      );
      assert.equal(
        manager.computeDynamicStepBudget({ hasSelection, explorationCount: 3 }),
        count > 1 ? multi : 60,
      );
      assert.equal(
        manager.computeDynamicStepBudget({ hasSelection, baseMaxSteps: 0 }),
        count > 1 ? multi : 0,
      );
      assert.equal(
        manager.computeDynamicStepBudget({ hasSelection, baseMaxSteps: 220 }),
        220,
      );
    }
  }
});

test("default selected iPhone 16 runs the full four-screen plan through 28 healthy model turns", async () => {
  const document = emptyDoc();
  const initial = createNode("frame");
  initial.name = "iPhone 16";
  document.nodes.push(initial);
  const screens = ["春节首页", "年货详情", "订单确认", "支付成功"].map(
    (title, i) => ({ ...plan.screens[0], title, key: "s" + i }),
  );
  const boards: string[] = [];
  let step = 0;
  const result = await runHarnessDesignChat(
    { document, selection: initial.id, selectionCount: 1, prompt: "春节四页" },
    {
      providerName: "Fixture",
      adapterConfig: config,
      signal,
      deterministicQa: l1,
      fetchImpl: async (_url, init) => {
        const body = bodyOf(init);
        assert.doesNotMatch(
          JSON.stringify(body.messages),
          /已连续多轮未产生|本轮即将达到步数上限/,
        );
        const act = (name: string, args: unknown) =>
          sse([toolPacket(name, args, "t" + step)], "tool_calls");
        step++;
        const last = body.messages.at(-1)!;
        const previous =
          last.role === "tool"
            ? z
                .record(z.string(), z.unknown())
                .parse(JSON.parse(String(last.content)))
            : undefined;
        if (previous) assert.equal(previous.ok, true, JSON.stringify(previous));
        if (step === 1)
          return act("set_design_plan", {
            summary: "春节四页",
            screens,
            flows: [{ from: "s0", to: "s1", trigger: "点击" }],
          });
        const i = Math.floor((step - 2) / 6);
        if (i < 4) {
          const phase = (step - 2) % 6;
          if (phase === 0)
            return act("create_artboard", {
              name: screens[i].title,
              refId: screens[i].key,
              ...dimensions,
            });
          if (phase === 1) boards.push(z.string().parse(previous?.artboardId));
          if (phase === 5)
            return act("finish_artboard", { artboardId: boards[i] });
          return act("append_html_section", {
            artboardId: boards[i],
            sectionName: "区块" + phase,
            html: "<section>新春好礼</section>",
          });
        }
        if (step === 26)
          return act("wire_prototype", {
            links: boards.slice(1).map((id, i) => ({
              sourceNodeId: boards[i],
              targetArtboardId: id,
            })),
          });
        if (step === 27) return act("inspect_layout", { rootId: boards[3] });
        assert.equal(step, 28);
        return sse([{ content: "四页已完成" }]);
      },
    },
  );
  assert.equal(result.stoppedReason, "completed");
  assert.equal(boards[0], initial.id);
  assert.equal(new Set(boards).size, 4);
  assert.deepEqual(
    result.designPlan?.screens.map((s) => [
      s.status,
      s.qaPass,
      s.sectionsBuilt,
    ]),
    Array(4).fill(["done", true, 4]),
  );
  assert.equal(result.timeline?.filter((t) => t.kind === "warning").length, 0);
});

test("a selected empty root receives all 48 steps before declaring a plan", async () => {
  const document = emptyDoc();
  const board = createNode("frame");
  document.nodes.push(board);
  let steps = 0;
  const result = await runHarnessDesignChat(
    { document, selection: board.id, selectionCount: 1, prompt: "绘制首页" },
    {
      providerName: "Fixture",
      adapterConfig: config,
      signal,
      fetchImpl: async (_url, init) => {
        steps++;
        const body = bodyOf(init);
        assert.equal(
          body.messages.some(
            (m) =>
              m.role === "user" &&
              String(m.content).includes("本轮即将达到步数上限"),
          ),
          steps >= 45,
        );
        return sse(
          [
            toolPacket(
              "append_html_section",
              {
                artboardId: board.id,
                sectionName: "区块" + steps,
                html: "<section>商品</section>",
              },
              "t" + steps,
            ),
          ],
          "tool_calls",
        );
      },
    },
  );
  assert.equal(steps, 48);
  assert.equal(result.stoppedReason, "step_budget");
});

test("partial turns include QA failures, prior-format plans and interruptions without a plan", async () => {
  const { incompleteTurnSummary, buildResumePrompt } =
    await import("../src/editor/agent/incomplete-turn");
  const manager = new DesignPlanManager();
  manager.setPlan(plan);
  manager.bindArtboard("s0", "root");
  manager.recordQaOutcome("root", { pass: true });
  manager.bindArtboard("s1", "detail");
  manager.recordQaOutcome("detail", { pass: false });
  manager.markDone("detail");
  const remaining = incompleteTurnSummary({ designPlan: manager.plan });
  assert.deepEqual(remaining, {
    completedScreens: 1,
    totalScreens: 3,
    remainingScreenTitles: ["详情", "支付"],
  });
  assert.equal(
    buildResumePrompt(remaining!.remainingScreenTitles),
    "请接着刚才的多页计划，继续完成剩余未画完的画板（详情、支付），保留画布上已完成的内容不要重画，完成后对每页调用 finish_artboard 质检并连好原型。",
  );
  for (const stoppedReason of [
    "step_budget",
    "idle_timeout",
    "doom_loop",
    "aborted",
  ] as const)
    assert.deepEqual(incompleteTurnSummary({ stoppedReason }), {
      completedScreens: 0,
      totalScreens: 0,
      remainingScreenTitles: [],
    });
  assert.equal(
    buildResumePrompt([]),
    "请继续完成刚才未结束的设计任务，补齐剩余区块并调用 finish_artboard 完成质检。",
  );
  assert.equal(
    incompleteTurnSummary({ designPlan: manager.plan, rolledBack: true }),
    null,
  );
  for (const stoppedReason of [
    undefined,
    "completed",
    "scope_clarify",
  ] as const)
    assert.equal(incompleteTurnSummary({ stoppedReason }), null);
});

test("resuming reuses a partial board, retains finished pages on re-planning and unbinds deleted boards", async () => {
  const document = emptyDoc();
  const board = createNode("frame");
  document.nodes.push(board, createNode("text", board.id));
  const manager = new DesignPlanManager();
  manager.setPlan(plan);
  manager.bindArtboard("s0", "deleted");
  manager.recordQaOutcome("deleted", { pass: true });
  manager.bindArtboard("s1", board.id);
  manager.recordSectionBuilt(board.id);
  const last = createNode("frame");
  document.nodes.push(last, createNode("text", last.id));
  manager.bindArtboard("s2", last.id);
  manager.recordQaOutcome(last.id, { pass: true });
  const executor = new HarnessCanvasToolExecutor(
    {
      document,
      selection: null,
      prompt: "继续",
      resumeDesignPlan: manager.plan,
    },
    { capabilities },
  );
  const invoke = (name: string, args: unknown) =>
    executor.executeTool(
      { id: crypto.randomUUID(), name, arguments: JSON.stringify(args) },
      1,
      signal,
    );
  const rejected = await invoke("set_design_plan", {
    ...plan,
    screens: plan.screens.slice(0, 2),
    flows: [],
  });
  assert.equal(rejected.ok, false);
  assert.match(String(rejected.error), /缩减计划/);
  const state = executor.planManager.plan!;
  assert.deepEqual(
    state.screens.map((s) => [s.status, s.artboardId]),
    [
      ["pending", undefined],
      ["in_progress", board.id],
      ["done", last.id],
    ],
  );
  assert.deepEqual(state.flows, plan.flows);
  const reused = await invoke("create_artboard", {
    refId: "s1",
    name: "详情",
    ...dimensions,
  });
  assert.equal(reused.result.artboardId, board.id);
  assert.equal(reused.mutatedCanvas, false);
  assert.deepEqual(executor.workingDocument.nodes, document.nodes);
});

test("delivery verifies exact interaction direction, source label, visible ancestors, trigger and actual overlay return", () => {
  const doc = emptyDoc(),
    manager = new DesignPlanManager();
  const [home, detail, overlay] = plan.screens.map((screen) => ({
    ...createNode("frame"),
    id: screen.key,
  }));
  const group = createNode("frame", home.id),
    buy = createNode("frame", group.id),
    label = createNode("text", buy.id);
  label.text = "立即购买";
  const product = createNode("text", detail.id),
    close = createNode("text", overlay.id);
  product.text = "规格";
  close.text = "关闭";
  doc.nodes.push(home, detail, overlay, group, buy, label, product, close);
  const flows = [
    { from: "s0", to: "s1", trigger: "click", sourceLabel: "立即购买" },
    { from: "s1", to: "s2", trigger: "hover", sourceLabel: "规格" },
    { from: "s2", to: "s1", trigger: "click", sourceLabel: "关闭" },
  ];
  manager.setPlan({ ...plan, flows });
  for (const s of plan.screens) {
    manager.bindArtboard(s.key, s.key);
    manager.recordQaOutcome(s.key, { pass: true });
  }
  const gate = () => manager.evaluateCompletionGate(doc, [], new Set());
  buy.interaction = {
    trigger: "click",
    actions: [{ kind: "navigate", target: detail.id }],
  };
  product.interaction = {
    trigger: "hover",
    actions: [{ kind: "overlay", target: overlay.id, position: "center" }],
  };
  close.interaction = { actions: [{ kind: "close" }] };
  assert.equal(gate().allowStop, true);
  group.hidden = true;
  assert.deepEqual(gate().missingFlows, [flows[0]]);
  group.hidden = false;
  buy.name = label.name = "立即购买";
  label.text = "加入购物车";
  assert.deepEqual(gate().missingFlows, [flows[0]]);
  product.name = "规格";
  product.text = "错误按钮";
  assert.deepEqual(gate().missingFlows, flows.slice(0, 2));
  product.text = "规格";
  label.text = "立即购买";
  buy.interaction.trigger = "delay";
  assert.deepEqual(gate().missingFlows, [flows[0]]);
  buy.interaction.trigger = "click";
  buy.interaction.actions = [{ kind: "navigate", target: overlay.id }];
  assert.deepEqual(gate().missingFlows, [flows[0]]);
  buy.interaction = { otherwise: [{ kind: "navigate", target: detail.id }] };
  assert.deepEqual(gate().missingFlows, [flows[0]]);
  delete buy.interaction;
  home.interaction = { actions: [{ kind: "navigate", target: detail.id }] };
  assert.deepEqual(gate().missingFlows, [flows[0]]);
  product.interaction.actions = [{ kind: "navigate", target: overlay.id }];
  assert.deepEqual(gate().missingFlows, [flows[0], flows[2]]);
});

test("updating a plan cannot silently rename a deliverable, drop an edge, or reset known QA failure", () => {
  const manager = new DesignPlanManager();
  manager.setPlan(plan);
  manager.bindArtboard("s1", "b");
  manager.recordQaOutcome("b", {
    pass: false,
    incrementRepair: true,
    visualReview: "failed",
  });
  assert.throws(
    () => manager.setPlan({ ...plan, flows: plan.flows.slice(0, 1) }),
    /缩减/,
  );
  assert.throws(
    () =>
      manager.setPlan({
        ...plan,
        screens: plan.screens.map((s) => ({ ...s, title: "已完成" })),
      }),
    /缩减/,
  );
  manager.setPlan(plan);
  manager.markDone("b");
  assert.equal(manager.plan!.screens[1].status, "qa_failed");
  assert.equal(manager.plan!.screens[1].visualReview, "failed");
});

test("declared primary frame stays the export start even when detail was built first; other prototype triggers survive rewiring", async () => {
  const { executor, call } = startExecutor({ deterministicQa: l1 });
  assert.ok((await call("set_design_plan", plan)).ok);
  const create = async (i: number) =>
    z.string().parse(
      (
        await call("create_artboard", {
          refId: plan.screens[i].key,
          name: plan.screens[i].title,
          ...dimensions,
        })
      ).result.artboardId,
    );
  const detail = await create(1),
    home = await create(0),
    pay = await create(2);
  assert.equal(await create(0), home);
  assert.equal(executor.createdRootIds.length, 3);
  const linked = await call("wire_prototype", {
    links: [
      { sourceNodeId: home, targetArtboardId: detail },
      {
        sourceNodeId: home,
        targetArtboardId: pay,
        trigger: "delay",
        delayMs: 800,
      },
      { sourceNodeId: detail, targetArtboardId: pay, trigger: "hover" },
    ],
  });
  assert.ok(linked.ok, linked.error);
  const { pageForExport, prototypeProgram } =
    await import("../src/compiler/runtime");
  const program = prototypeProgram(pageForExport(executor.workingDocument));
  assert.ok(program);
  assert.equal(program.flows[0].id, home);
  assert.equal(program.multiRules?.[home].length, 2);
  assert.equal(
    program.multiRules?.[home].find((r) => r.trigger === "delay")?.delayMs,
    800,
  );
  assert.equal(program.rules[detail].trigger, "hover");
});

test("resuming a failed visual review with the critic disabled keeps the defect open", async () => {
  const doc = emptyDoc(),
    board = createNode("frame"),
    child = createNode("text", board.id);
  doc.nodes.push(board, child);
  const manager = new DesignPlanManager();
  manager.setPlan({ ...plan, screens: [plan.screens[0]], flows: [] });
  manager.bindArtboard("s0", board.id);
  manager.recordQaOutcome(board.id, {
    pass: false,
    visualReview: "failed",
    incrementRepair: true,
  });
  const executor = new HarnessCanvasToolExecutor(
    {
      document: doc,
      selection: null,
      prompt: "继续",
      resumeDesignPlan: manager.plan,
    },
    { capabilities, deterministicQa: l1, criticModelConfig: null },
  );
  const out = await executor.executeTool(
    {
      name: "finish_artboard",
      id: "r",
      arguments: JSON.stringify({ artboardId: board.id }),
    },
    1,
    signal,
  );
  assert.equal(out.ok, false);
  assert.equal(executor.planManager.plan?.screens[0].visualReview, "failed");
  assert.equal(executor.evaluateCompletionGate().allowStop, false);
});

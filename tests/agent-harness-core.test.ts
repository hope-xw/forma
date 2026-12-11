import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";
import {
  AdapterIdleTimeoutError,
  createModelAdapter,
  type AdapterConfig,
  type AdapterMessage,
  type AdapterToolCall,
  type UnifiedModelAdapter,
} from "../src/agent/adapters";
import { inferModelCapabilities } from "../src/agent/capabilities";
import {
  createProceduralBackdropAsset,
  MediaAssetRegistry,
  resolveMediaAssetsForHtml,
} from "../src/agent/media-assets";
import {
  scoreSkillRelevance,
  type SkillRuntimeProvider,
  type SkillCatalogEntry,
} from "../src/agent/skills";
import {
  runHarnessAgentLoop,
  type HarnessToolExecutionOutcome,
  type HarnessToolExecutorInterface,
} from "../src/agent/harness/agent-loop";
import {
  buildHarnessSystemPrompt,
  compactConversationIfNeeded,
  estimateMessagesTokens,
  estimateTokens,
  maskOldToolObservations,
} from "../src/agent/harness/context-manager";
import { LoopGuard } from "../src/agent/harness/loop-guard";
import { ProgressiveSkillLoader } from "../src/agent/harness/skill-loader";
import type {
  HarnessNodeLedgerEntry,
  HarnessStreamEvent,
} from "../src/agent/harness/types";
import { createStarter } from "../src/domain/seed";

const capabilities = inferModelCapabilities(
  "custom",
  "openai-chat",
  "test-model",
);
const signal = new AbortController().signal;
const request = {
  messages: [{ role: "user" as const, text: "画首页" }],
  tools: [{ name: "draw", description: "Draw", parameters: {} }],
};
const config: AdapterConfig = {
  providerId: "custom",
  baseUrl: "https://example.test/v1",
  apiKey: "",
  model: "test",
  capabilities,
};

function sse() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
    cancel() {
      cancelled = true;
    },
  });
  return {
    fetch: async () =>
      new Response(stream, {
        headers: { "Content-Type": "text/event-stream" },
      }),
    send: (event: unknown) =>
      controller.enqueue(
        new TextEncoder().encode("data: " + JSON.stringify(event) + "\n\n"),
      ),
    end: () => controller.close(),
    cancelled: () => cancelled,
  };
}

test("OpenAI thought and split DSML parameters arrive before stream end; only visible prose reaches text", async () => {
  for (const bars of ["｜", "|", "｜｜"]) {
    const channel = sse();
    const adapter = createModelAdapter(config, channel.fetch);
    const text: string[] = [],
      thoughts: string[] = [],
      snapshots: AdapterToolCall[] = [];
    const result = adapter.stream(
      request,
      (s) => text.push(s),
      signal,
      (_index, c) => snapshots.push(c),
      { onReasoningDelta: (s) => thoughts.push(s) },
    );
    const send = (delta: object) => channel.send({ choices: [{ delta }] });
    send({ reasoning_content: "构图" });
    send({ reasoning: "配色" });
    const tag = (kind: string, close = false) =>
      "<" + (close ? "/" : "") + bars + "DSML" + bars + " " + kind + ">";
    const partial =
      "可以。" +
      tag("function_calls") +
      tag('invoke name="draw"') +
      tag('parameter name="html"') +
      '<h1 title="hero">首页</h1>';
    for (const char of partial) send({ content: char });
    await nextTurn();
    assert.deepEqual(thoughts, ["构图", "配色"]);
    assert.equal(text.join(""), "可以。");
    assert.equal(snapshots[0]?.name, "draw");
    assert.match(snapshots.at(-1)!.arguments, /首页<\/h1>/);
    send({
      content:
        tag("parameter", true) +
        tag('parameter name="ids" string="false"') +
        '["a"]' +
        tag("parameter", true) +
        tag("invoke", true) +
        tag('invoke name="inspect"') +
        tag("invoke", true) +
        tag("function_calls", true) +
        "好了。",
    });
    channel.end();
    const response = await result;
    assert.equal(response.reasoningContent, "构图配色");
    assert.equal(response.text, "可以。好了。");
    assert.equal(text.join(""), response.text);
    assert.deepEqual(
      response.toolCalls?.map((call) => [
        call.id,
        call.name,
        JSON.parse(call.arguments),
      ]),
      [
        [
          "dsml_call_1",
          "draw",
          { html: '<h1 title="hero">首页</h1>', ids: ["a"] },
        ],
        ["dsml_call_2", "inspect", {}],
      ],
    );
  }
});

test("Anthropic and Gemini thinking uses the reasoning channel without requiring native tools", async () => {
  for (const protocol of ["anthropic-messages", "gemini-native"] as const) {
    const channel = sse();
    const adapter = createModelAdapter(
      { ...config, capabilities: { ...capabilities, protocol } },
      channel.fetch,
    );
    const text: string[] = [],
      thought: string[] = [];
    const work = adapter.stream(
      { messages: request.messages },
      (s) => text.push(s),
      signal,
      undefined,
      { onReasoningDelta: (s) => thought.push(s) },
    );
    if (protocol === "anthropic-messages") {
      channel.send({
        type: "content_block_delta",
        delta: { type: "thinking_delta", thinking: "hierarchy" },
      });
      channel.send({
        type: "content_block_delta",
        delta: { type: "text_delta", text: "done" },
      });
    } else
      channel.send({
        candidates: [
          {
            content: {
              parts: [{ thought: true, text: "hierarchy" }, { text: "done" }],
            },
          },
        ],
      });
    channel.end();
    assert.equal((await work).text, "done");
    assert.deepEqual(text, ["done"]);
    assert.deepEqual(thought, ["hierarchy"]);
  }
});

test("each SSE chunk renews its idle deadline; a stalled read is cancelled with a typed error", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const channel = sse();
  const work = createModelAdapter(config, channel.fetch).stream(
    request,
    () => {},
    signal,
    undefined,
    { idleTimeoutMs: 50 },
  );
  const rejected = assert.rejects(
    work,
    (error) =>
      error instanceof AdapterIdleTimeoutError &&
      error.code === "IdleTimeoutError" &&
      error.name === error.code,
  );
  await nextTurn();
  for (let i = 0; i < 4; i++) {
    t.mock.timers.tick(40);
    assert.equal(channel.cancelled(), false);
    channel.send({ choices: [] });
    await nextTurn();
  }
  t.mock.timers.tick(50);
  await rejected;
  assert.equal(channel.cancelled(), true);
});

test("caller abort cancels a stalled reader and preserves its abort reason", async () => {
  const controller = new AbortController(),
    channel = sse();
  const work = createModelAdapter(config, channel.fetch).stream(
    request,
    () => {},
    controller.signal,
  );
  await nextTurn();
  controller.abort(new Error("designer stopped"));
  await assert.rejects(work, /designer stopped/);
  assert.ok(channel.cancelled());
});

test("HTML localization fills four download slots, reuses free slots, and commits assets in document order", async () => {
  const registry = new MediaAssetRegistry();
  const sources = Array.from({ length: 7 }, (_, i) =>
    createProceduralBackdropAsset("asset" + i, { width: 48, height: 48 }),
  );
  const releases: (() => void)[] = [];
  const starts: number[] = [];
  let active = 0,
    peak = 0;
  const work = resolveMediaAssetsForHtml(
    sources
      .map(
        (_, i) =>
          '<img src="https://images.unsplash.com/' +
          i +
          '" alt="slot' +
          i +
          '">',
      )
      .join(""),
    {
      registry,
      fetchImpl: async (url) => {
        const i = Number(String(url).split("/").at(-1));
        starts.push(i);
        peak = Math.max(peak, ++active);
        await new Promise<void>((resume) => {
          releases[i] = resume;
        });
        active--;
        return new Response(
          Buffer.from(sources[i].asset.data.split(",")[1], "base64"),
        );
      },
    },
  );
  assert.deepEqual(starts, [0, 1, 2, 3]);
  for (const i of [3, 4, 5]) {
    releases[i]();
    await nextTurn();
  }
  assert.deepEqual(starts, [0, 1, 2, 3, 4, 5, 6]);
  for (const i of [6, 2, 1, 0]) releases[i]();
  const output = await work;
  assert.equal(peak, 4);
  assert.equal(output.resolvedCount, 7);
  assert.equal(output.fallbackCount, 0);
  const ids = sources.map((s) => s.assetId);
  assert.deepEqual(Object.keys(output.images), ids);
  assert.deepEqual(Object.keys(registry.toRecord()), ids);
  assert.deepEqual(
    [...output.html.matchAll(/data-forma-asset-id="([^"]+)"/g)].map(
      (m) => m[1],
    ),
    ids,
  );
});

test("shared HTML image deadline defaults to 5 seconds and can be overridden, including stalled body reads", async (t) => {
  const calls: number[] = [];
  let current = new AbortController();
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    calls.push(ms);
    return current.signal;
  });
  for (const perImageTimeoutMs of [undefined, 29]) {
    current = new AbortController();
    let cancelled = false;
    const work = resolveMediaAssetsForHtml(
      '<img src="https://images.unsplash.com/a"><img src="https://images.unsplash.com/a">',
      {
        perImageTimeoutMs,
        fetchImpl: async () =>
          new Response(
            new ReadableStream({
              cancel() {
                cancelled = true;
              },
            }),
          ),
      },
    );
    await nextTurn();
    current.abort();
    const output = await work;
    assert.ok(cancelled);
    assert.equal(output.resolvedCount, 2);
    assert.equal(output.fallbackCount, 2);
    assert.equal(Object.keys(output.images).length, 1);
  }
  assert.deepEqual(calls, [5000, 29]);
});

test("LoopGuard normalizes nested argument order, steers on repeat, breaks on three failures and resets after progress", () => {
  const guard = new LoopGuard();
  const fail = (rawArgs: string) =>
    guard.recordToolOutcome({
      name: "append_html_section",
      rawArgs,
      ok: false,
      mutatedCanvas: false,
      error: "图片过多",
    });
  assert.equal(fail('{"x":2,"a":{"b":1,"a":2}}').action, "continue");
  assert.match(
    fail(' { "a":{"a":2,"b":1}, "x":2 }').steeringMessage!,
    /mutate_nodes/,
  );
  assert.equal(fail('{"a":0}').action, "abort_doom_loop");
  guard.recordToolOutcome({
    name: "mutate_nodes",
    rawArgs: "{}",
    ok: true,
    mutatedCanvas: true,
  });
  assert.equal(guard.consecutiveFailures, 0);
  assert.equal(guard.totalCanvasMutations, 1);
  assert.equal(guard.stepsUsed, 4);
  assert.equal(
    guard.historyOfCalls[0].signature,
    guard.historyOfCalls[1].signature,
  );
  assert.equal(fail('{"x":2,"a":{"b":1,"a":2}}').action, "continue");
  assert.equal(guard.shouldInjectSoftWrapUp(1, 3), false);
  assert.equal(guard.shouldInjectSoftWrapUp(2, 5), true);
  assert.equal(guard.shouldInjectSoftWrapUp(2, 5), false);
  assert.match(guard.softWrapUpMessage(), /finish_artboard/);
});

const ledger: HarnessNodeLedgerEntry[] = [
  {
    nodeId: "board12",
    kind: "artboard",
    name: "淘宝",
    parentId: null,
    width: 390,
    height: 844,
    turnIndex: 1,
    updatedAt: "now",
  },
  {
    nodeId: "section34",
    kind: "section",
    name: "顶部",
    parentId: "board12",
    turnIndex: 1,
    updatedAt: "now",
  },
];
const user = (text: string): AdapterMessage => ({ role: "user", text });
const assistant = (text: string): AdapterMessage => ({
  role: "assistant",
  text,
});

test("token estimates distinguish CJK from ASCII and include tool arguments and replayed reasoning", () => {
  assert.equal(estimateTokens(""), 0);
  assert.equal(estimateTokens("排".repeat(13)), 10);
  assert.equal(estimateTokens("a".repeat(38)), 10);
  assert.ok(
    estimateMessagesTokens([
      {
        ...assistant(""),
        reasoningContent: "a".repeat(76),
        toolCalls: [{ id: "call", name: "inspect", arguments: "{}" }],
      },
    ]) > 24,
  );
});

test("masking keeps two entire tool batches and replaces old L3 content with a one-line receipt and IDs", async () => {
  const evidence = {
    ok: true,
    artboardId: "board12",
    sectionNodeId: "section34",
    createdNodeIds: ["n"],
    error: "example",
    total: 18,
  };
  const large = JSON.stringify({ ...evidence, content: "资料".repeat(12000) });
  const batch = (i: number): AdapterMessage[] => [
    {
      ...assistant(""),
      toolCalls: ["read_skill_resource", "inspect_layout"].map((name, j) => ({
        name,
        id: i + "-" + j,
        arguments: "{}",
      })),
    },
    ...[0, 1].map((j) => ({
      role: "tool" as const,
      toolCallId: i + "-" + j,
      text: i ? "x".repeat(500) : large,
    })),
  ];
  const messages = [...batch(0), ...batch(1), ...batch(2)];
  const masked = maskOldToolObservations(messages);
  assert.equal(masked.maskedCount, 2);
  assert.ok(masked.savedTokens > 1000);
  assert.deepEqual(masked.messages.slice(3), messages.slice(3));
  const receipt = JSON.parse(masked.messages[1].text);
  assert.match(receipt.note, /L3.*evicted/);
  assert.equal(receipt.toolName, "read_skill_resource");
  for (const [key, value] of Object.entries(evidence))
    assert.deepEqual(receipt[key], value);
  const compact = await compactConversationIfNeeded({
    messages,
    maxContextTokens: 10000,
    maxOutputTokens: 2000,
    summarize: async () => assert.fail("masking suffices"),
  });
  assert.equal(compact.compacted, false);
  assert.deepEqual(compact.messages, masked.messages);
});

test("threshold and manual compaction retain system, latest four messages, prior decisions, goal and ledger", async () => {
  const system: AdapterMessage = { role: "system", text: "Forma" };
  const tail = [
    user("稍加留白"),
    assistant("好的"),
    user("底部导航"),
    assistant("导航已加"),
  ];
  for (const force of [false, true]) {
    let summarized = 0;
    const result = await compactConversationIfNeeded({
      messages: [
        system,
        user("电商首页"),
        assistant("暖橙色 " + "a".repeat(force ? 0 : 30000)),
        ...tail,
      ],
      maxContextTokens: 10000,
      maxOutputTokens: 2000,
      existingSummary: "保留店名",
      nodeLedger: ledger,
      force,
      summarize: async (transcript) => {
        assert.match(transcript, /电商首页/);
        summarized++;
        if (force) throw new Error("offline");
        return "待完善商品卡片";
      },
    });
    assert.equal(summarized, 1);
    assert.equal(result.compacted, true);
    assert.equal(result.removedTurns, 2);
    assert.deepEqual(result.messages.slice(-4), tail);
    assert.equal(result.messages[0], system);
    assert.equal(result.messages[1].text, result.summary);
    for (const part of [
      "<session_summary>",
      "保留店名",
      "电商首页",
      "暖橙色",
      "board12",
      "section34",
      "Open tasks",
    ])
      assert.ok(result.summary?.includes(part), part);
    if (!force) {
      assert.ok(result.tokensAfter < result.tokensBefore);
      assert.match(result.summary!, /待完善商品卡片/);
    }
  }
});

test("compaction backs up to the assistant call when its tool results cross the retention boundary", async () => {
  const call = { id: "c", name: "inspect", arguments: "{}" };
  const pair: AdapterMessage[] = [
    { ...assistant(""), toolCalls: [call] },
    { role: "tool", toolCallId: "c", text: "{}" },
  ];
  const tail = [...pair, user("see"), assistant("yes"), user("next")];
  const result = await compactConversationIfNeeded({
    messages: [user("goal"), ...tail],
    force: true,
    maxContextTokens: 20000,
    maxOutputTokens: 1000,
  });
  assert.equal(result.removedTurns, 1);
  assert.deepEqual(result.messages.slice(1), tail);
});

test("skill suggestions rank CJK, Latin and tag matches; only explicit pins preload and L3 respects disclosure", () => {
  const entries: SkillCatalogEntry[] = [
    { id: "color", name: "色彩", description: "色彩搭配", source: "builtin" },
    {
      id: "type",
      name: "Type",
      description: "排版字号",
      source: "user",
      tags: ["editorial"],
    },
    ...Array.from({ length: 90 }, (_, i) => ({
      id: "extra-" + i,
      name: "Extra " + i,
      description: "x".repeat(120),
      source: "workspace" as const,
    })),
  ];
  const activated: string[] = [],
    reads: unknown[] = [];
  const provider: SkillRuntimeProvider = {
    listEnabledSkills: () => entries,
    activateSkill: (id) => {
      const entry = entries.find((e) => e.id === id)!;
      activated.push(id);
      return {
        ...entry,
        instructions: "L2 secret " + id,
        resources: ["themes/ink.md"],
      };
    },
    readSkillResource: (id, path, options) => {
      reads.push([id, path, options]);
      return { path, content: "ink" };
    },
    searchSkillResources: (_id, _query, options) => ({
      matches: ["themes/ink.md", "data/hidden.csv"].map((path) => ({
        path,
        score: 1,
        location: "1",
        excerpt: options?.pathPrefix ?? "",
      })),
      searchedFiles: 1,
    }),
  };
  assert.ok(scoreSkillRelevance(entries[1], "EDITORIAL") > 0);
  assert.equal(scoreSkillRelevance(entries[1], "prototype"), 0);
  const loader = new ProgressiveSkillLoader(provider, {
    prompt: "editorial 色彩",
    pinnedSkillIds: ["色彩", "extra-2"],
    activeSkills: ["color"],
    excludedSkillIds: ["extra-2"],
  });
  const catalog = loader.buildTier1CatalogPrompt();
  assert.deepEqual(
    new Set(loader.suggestedSkillIds),
    new Set(["color", "type"]),
  );
  assert.ok(catalog.length <= 3200);
  assert.match(catalog, /- type \(Type\).*\[suggested\]/);
  assert.doesNotMatch(catalog, /L2 secret|extra-2 \(/);
  assert.deepEqual(activated, ["color"]);
  assert.deepEqual(
    loader.preloadedSkills.map((s) => s.id),
    ["color"],
  );
  const note = loader.preloadedSkills[0].formaAdaptationNote!;
  assert.match(note, /append_html_section/);
  assert.match(note, /propose_design_changes/);
  assert.doesNotMatch(note, /Never output HTML/);
  assert.equal(loader.activate("extra-2"), null);
  assert.equal(loader.activate("色彩")?.newlyActivated, false);
  assert.deepEqual(
    loader
      .searchResources("Type", "ink", { pathPrefix: "themes/" })
      ?.matches.map((m) => m.path),
    ["themes/ink.md"],
  );
  assert.deepEqual(activated, ["color", "type"]);
  assert.equal(loader.readResource("Type", "../ink.md"), null);
  assert.equal(loader.readResource("Type", "data/hidden.csv"), null);
  assert.equal(
    loader.readResource("Type", "themes/ink.md", { offset: 2 })?.content,
    "ink",
  );
  assert.deepEqual(reads, [["type", "themes/ink.md", { offset: 2 }]]);
  assert.deepEqual(
    loader.preloadedSkills.map((s) => s.id),
    ["color"],
  );
});

test("prompt keeps a stable cached prefix and supplies current artboard, style guide, library, diffs and skill tiers", () => {
  const ctx = {
    prompt: "首页",
    document: createStarter(),
    selection: null,
    nodeLedger: ledger,
    targetLibraryId: "target-lib",
    manualEditDiff: [
      {
        kind: "updated" as const,
        nodeId: "s1",
        name: "Logo",
        detail: "designer renamed brand",
      },
    ],
  };
  const input = {
    ctx,
    capabilities,
    skillCatalogPrompt: "- L1-index",
    preloadedSkills: [
      {
        id: "type",
        name: "type",
        description: "",
        instructions: "Use L2 typography",
        resources: [],
      },
    ],
    emptyArtboards: [{ id: "b1", name: "iPhone 16", width: 393, height: 852 }],
    supportsClientBridge: true,
    enableScopePlan: false,
  };
  const first = buildHarnessSystemPrompt(input);
  const second = buildHarnessSystemPrompt({
    ...input,
    ctx: { ...ctx, designDirection: { markdown: "PROMPT-INK" } },
    supportsClientBridge: false,
  });
  assert.equal(first.staticPrefix, second.staticPrefix);
  assert.ok(second.fullPrompt.startsWith(first.staticPrefix));
  for (const fragment of [
    "create_artboard",
    "append_html_section",
    "inspect_layout",
    "mutate_nodes",
    "finish_artboard",
    "data-icon",
    "data-forma-nav",
    "8pt",
  ])
    assert.ok(first.staticPrefix.includes(fragment), fragment);
  for (const fragment of [
    "DESIGN.md",
    "PROMPT-INK",
    "target-lib",
    "iPhone 16",
    "reuseArtboardId",
    "b1",
    "board12",
    "section34",
    "ManualEditDiff",
    "designer renamed brand",
    "L1-index",
    "Use L2 typography",
  ])
    assert.ok(second.dynamicWorkingState.includes(fragment), fragment);
});

type TestExecutor = HarnessToolExecutorInterface & { finished: number[] };
function executor(
  run: (call: AdapterToolCall, step: number) => HarnessToolExecutionOutcome,
): TestExecutor {
  let progress = false;
  const finished: number[] = [];
  return {
    finished,
    finishRemainingArtboards: (step) => finished.push(step),
    listTools: () => request.tools,
    labelForTool: (name) => ({ label: "执行 " + name, targetSummary: "首页" }),
    executeTool: async (call, step) => {
      const outcome = run(call, step);
      progress ||= outcome.mutatedCanvas;
      return outcome;
    },
    hasCanvasProgress: () => progress,
    getNodeLedger: () => ledger,
    getActiveArtboardIds: () => (progress ? ["board12"] : []),
  };
}
function mockAdapter(
  stream: UnifiedModelAdapter["stream"],
): UnifiedModelAdapter {
  return {
    complete: () => {
      throw new Error("unexpected complete");
    },
    stream,
  };
}
const call = (name: string, id: string): AdapterToolCall => ({
  name,
  id,
  arguments: "{}",
});
const ok = (
  summary: string,
  mutatedCanvas = false,
): HarnessToolExecutionOutcome => ({
  ok: true,
  status: "ok",
  summary,
  result: { ok: true, summary },
  mutatedCanvas,
});

test("loop records real events, replays provider metadata, and sends screenshots after complete tool batches only to vision models", async () => {
  for (const supportsVision of [true, false]) {
    const first = call("draw", "a"),
      second = call("capture_screenshot", "b");
    const parts = [
      {
        functionCall: { name: "draw", id: "a" },
        thoughtSignature: "native-signature",
      },
    ];
    const imageAttachment = {
      name: "首页",
      mimeType: "image/png",
      dataUrl: "data:image/png;base64,AAAA",
    };
    const events: HarnessStreamEvent[] = [],
      calls: string[] = [];
    const tools = executor((c) => {
      calls.push(c.id);
      return c.id === "a"
        ? ok("已创建首页", true)
        : { ...ok("截图"), imageAttachment };
    });
    let step = 0;
    const adapter = mockAdapter(async (req, text, _signal, _tool, opts) => {
      assert.equal(opts?.idleTimeoutMs, 45000);
      if (!step++) {
        opts?.onReasoningDelta?.("思");
        opts?.onReasoningDelta?.("考");
        opts?.onReasoningDelta?.("中");
        text(" \n");
        text("{");
        text('"internal":"markup"}');
        return {
          structuredModeUsed: "tool_call",
          text: "",
          reasoningContent: "思考中",
          geminiParts: parts,
          toolCalls: [first, second],
        };
      }
      assert.deepEqual(
        req.messages.map((m) => m.role),
        [
          "user",
          "assistant",
          "tool",
          "tool",
          ...(supportsVision ? ["user"] : []),
        ],
      );
      assert.deepEqual(req.messages[1].toolCalls, [first, second]);
      assert.deepEqual(req.messages[1].geminiParts, parts);
      assert.equal(req.messages[1].reasoningContent, "思考中");
      assert.equal(req.messages[2].toolCallId, "a");
      assert.equal(req.messages[3].toolCallId, "b");
      assert.deepEqual(
        req.messages.at(-1)?.images,
        supportsVision ? [imageAttachment] : undefined,
      );
      text("已");
      text("完成。");
      text("<");
      text("|DS");
      text("ML|invoke");
      return { structuredModeUsed: "tool_call", text: "已完成。" };
    });
    const res = await runHarnessAgentLoop({
      adapter,
      executor: tools,
      messages: [user("画首页")],
      signal,
      capabilities: { ...capabilities, supportsVision },
      onEvent: (e) => events.push(e),
    });
    assert.deepEqual(calls, ["a", "b"]);
    assert.equal(res.reply, "已完成。");
    assert.equal(res.summary, res.reply);
    assert.equal(res.stoppedReason, "completed");
    assert.deepEqual(tools.finished, [2]);
    assert.equal(
      events
        .filter((e) => e.type === "thought_delta")
        .map((e) => e.delta)
        .join(""),
      "思考中",
    );
    assert.equal(
      res.timeline.find((item) => item.kind === "thought")?.detail,
      "思考中",
    );
    assert.deepEqual(
      events
        .filter((e) => e.type === "tool_start" || e.type === "tool_result")
        .map((e) => [e.type, e.callId]),
      [
        ["tool_start", "a"],
        ["tool_result", "a"],
        ["tool_start", "b"],
        ["tool_result", "b"],
      ],
    );
    assert.equal(
      events
        .filter((e) => e.type === "text_delta")
        .map((e) => e.delta)
        .join(""),
      res.reply,
    );
    assert.ok(
      events
        .filter((e) => e.type === "tool_result")
        .every(
          (e) =>
            Number.isInteger(e.durationMs) &&
            e.durationMs >= 0 &&
            e.status === "ok",
        ),
    );
  }
});

test("loop steers after repeated errors, then clears working indicators and preserves the successful canvas operation", async () => {
  const tools = executor((c) => {
    if (c.name === "draw") return ok("完成顶部导航", true);
    throw new Error("图片超过上限");
  });
  let turns = 0;
  const adapter = mockAdapter(async (req) => {
    turns++;
    if (turns === 4)
      assert.match(req.messages.at(-1)!.text, /相同参数.*mutate_nodes/);
    return {
      structuredModeUsed: "tool_call",
      text: "",
      toolCalls: [
        call(turns === 1 ? "draw" : "append_html_section", String(turns)),
      ],
    };
  });
  const out = await runHarnessAgentLoop({
    adapter,
    executor: tools,
    messages: [user("draw")],
    capabilities,
    signal,
  });
  assert.equal(turns, 4);
  assert.equal(out.stoppedReason, "doom_loop");
  assert.match(out.summary, /完成顶部导航/);
  assert.match(out.summary, /图片超过上限/);
  assert.equal(
    out.timeline.filter((item) => item.status === "error").length,
    3,
  );
  assert.deepEqual(tools.finished, [4]);
});

test("loop distinguishes idle timeouts before and after canvas progress", async () => {
  for (const drawFirst of [false, true]) {
    const tools = executor(() => ok("已完成头图", true));
    const adapter = mockAdapter(async (_req, _text, _signal, _tool, opts) => {
      assert.equal(opts?.idleTimeoutMs, 22);
      if (drawFirst && !tools.hasCanvasProgress())
        return {
          structuredModeUsed: "tool_call",
          text: "",
          toolCalls: [call("draw", "d")],
        };
      throw new AdapterIdleTimeoutError();
    });
    const work = runHarnessAgentLoop({
      adapter,
      executor: tools,
      messages: [user("draw")],
      capabilities,
      signal,
      idleTimeoutMs: 22,
    });
    if (drawFirst) {
      const out = await work;
      assert.equal(out.stoppedReason, "idle_timeout");
      assert.match(out.summary, /已完成头图/);
    } else await assert.rejects(work, /尚未绘制画板.*重试/);
    assert.equal(tools.finished.length, 1);
  }
});

test("manual compaction emits once; scope clarification stops the batch immediately", async () => {
  const seen: string[] = [],
    events: HarnessStreamEvent[] = [];
  const tools = executor((c) => {
    seen.push(c.name);
    return { ...ok("请确认页面范围"), stopWithClarify: true };
  });
  const adapter = mockAdapter(async (req) => {
    assert.ok(req.messages.some((m) => m.text.includes("<session_summary>")));
    return {
      text: "",
      structuredModeUsed: "tool_call",
      toolCalls: [call("propose_scope_plan", "p"), call("draw", "d")],
    };
  });
  const res = await runHarnessAgentLoop({
    adapter,
    executor: tools,
    capabilities,
    signal,
    forceCompact: true,
    onEvent: (e) => events.push(e),
    messages: [
      user("first"),
      assistant("first"),
      user("second"),
      assistant("second"),
      user("third"),
      assistant("third"),
    ],
  });
  assert.equal(res.stoppedReason, "scope_clarify");
  assert.ok(res.compacted && res.sessionSummary);
  assert.deepEqual(seen, ["propose_scope_plan"]);
  assert.deepEqual(
    events.filter((e) => e.type === "compaction").map((e) => e.reason),
    ["manual"],
  );
});

test("loop injects wrap-up once at maxSteps - 3 and stops at the exact step budget", async () => {
  let turns = 0;
  const tools = executor(() => ok("检查完毕"));
  const adapter = mockAdapter(async (req) => {
    turns++;
    const steering = req.messages.filter(
      (m) => m.role === "user" && m.text.includes("finish_artboard"),
    );
    assert.equal(steering.length, turns >= 2 ? 1 : 0);
    return {
      text: "",
      structuredModeUsed: "tool_call",
      toolCalls: [call("inspect", String(turns))],
    };
  });
  const res = await runHarnessAgentLoop({
    adapter,
    executor: tools,
    capabilities,
    signal,
    messages: [user("检查")],
    maxSteps: 5,
  });
  assert.equal(res.stoppedReason, "step_budget");
  assert.equal(turns, 5);
  assert.deepEqual(tools.finished, [5]);
});

test("manual checkpoint with exactly four messages preserves their full working context", async () => {
  const messages = [
    user("画首页"),
    assistant("使用暖色"),
    user("加导航"),
    assistant("已添加"),
  ];
  const result = await compactConversationIfNeeded({
    messages,
    maxContextTokens: 16000,
    maxOutputTokens: 1000,
    force: true,
    nodeLedger: ledger,
  });
  assert.equal(result.compacted, true);
  assert.equal(result.removedTurns, 0);
  assert.deepEqual(result.messages.slice(-4), messages);
  assert.match(result.summary!, /使用暖色/);
});

test("native text preserves literal angle brackets and non-DSML delimiters across packet boundaries", async () => {
  const channel = sse();
  const deltas: string[] = [];
  const response = createModelAdapter(config, channel.fetch).stream(
    request,
    (d) => deltas.push(d),
    signal,
  );
  for (const content of ["A <", "div> B <", "|literal ", "C</"])
    channel.send({ choices: [{ delta: { content } }] });
  channel.end();
  const text = "A <div> B <|literal C</";
  assert.equal((await response).text, text);
  assert.equal(deltas.join(""), text);
});

test("loop preserves Markdown links while suppressing a split JSON block after visible prose", async () => {
  const pieces = [
    "[",
    "首页",
    "](forma://board)\n",
    "`",
    "``j",
    'son\n{"raw":"tool"}\n```',
  ];
  const adapter = mockAdapter(async (_req, onDelta) => {
    pieces.forEach(onDelta);
    return { text: pieces.join(""), structuredModeUsed: "tool_call" };
  });
  const output: string[] = [];
  const result = await runHarnessAgentLoop({
    adapter,
    executor: executor(() => ok("")),
    capabilities,
    signal,
    messages: [user("首页")],
    onEvent: (e) => {
      if (e.type === "text_delta") output.push(e.delta);
    },
  });
  assert.equal(output.join("").trim(), "[首页](forma://board)");
  assert.equal(result.reply, output.join("").trim());
});

test("stall watchdog steers on the fifth tool turn and stops on the eighth, counting each batch once", async () => {
  let turns = 0;
  const tools = executor(() => ok("检查完毕"));
  const adapter = mockAdapter(async (req) => {
    turns++;
    assert.equal(
      req.messages.filter((m) => m.text.includes("已连续多轮未产生")).length,
      turns >= 6 ? 1 : 0,
    );
    return {
      text: "",
      structuredModeUsed: "tool_call",
      toolCalls: [
        call("inspect_layout", "a" + turns),
        call("search_nodes", "b" + turns),
      ],
    };
  });
  const result = await runHarnessAgentLoop({
    adapter,
    executor: tools,
    capabilities,
    signal,
    messages: [user("设计")],
    maxSteps: 120,
  });
  assert.equal(turns, 8);
  assert.equal(result.stoppedReason, "doom_loop");
  assert.match(result.reply, /连续 8 轮/);
  assert.equal(
    result.timeline.filter(
      (item) =>
        item.kind === "warning" &&
        item.title === "长时间无画布进展，已自动停止",
    ).length,
    1,
  );
});

test("watchdog resets its streak when any tool records progress", () => {
  const guard = new LoopGuard();
  const idle = () =>
    guard.recordTurnProgress({ madeCanvasOrPlanProgress: false }).action;
  for (let cycle = 0; cycle < 2; cycle++) {
    assert.deepEqual(Array.from({ length: 7 }, idle), [
      "continue",
      "continue",
      "continue",
      "continue",
      "steer",
      "continue",
      "continue",
    ]);
    assert.equal(
      guard.recordTurnProgress({ madeCanvasOrPlanProgress: true }).action,
      "continue",
    );
  }
  assert.equal(Array.from({ length: 8 }, idle)[7], "abort_stalled");
});

test("successful plan, QA, prototype and token tools each reset read-only rounds without a canvas mutation", async () => {
  for (const name of [
    "set_design_plan",
    "finish_artboard",
    "wire_prototype",
    "set_design_tokens",
    "draw",
  ]) {
    let turns = 0;
    const tools = executor((c) => ok("已执行", c.name === "draw"));
    const adapter = mockAdapter(async (req) => {
      turns++;
      if (turns === 14)
        return { text: "完成", structuredModeUsed: "tool_call" };
      const action = turns === 7 ? name : "inspect_layout";
      assert.equal(
        req.messages.filter((m) => m.text.includes("已连续多轮未产生")).length,
        Number(turns > 5) + Number(turns > 12),
      );
      return {
        text: "",
        structuredModeUsed: "tool_call",
        toolCalls: [call(action, String(turns))],
      };
    });
    const result = await runHarnessAgentLoop({
      adapter,
      executor: tools,
      capabilities,
      signal,
      messages: [user("继续")],
      maxSteps: 80,
    });
    assert.equal(result.stoppedReason, "completed", name);
    assert.equal(turns, 14);
  }
});

test("live prose precedes tool execution, hides split private tags, and retracts just a failed completion", async () => {
  const events: Extract<HarnessStreamEvent, { type: "text_delta" }>[] = [];
  let turn = 0;
  const adapter = mockAdapter(async (_req, emit) => {
    turn++;
    if (turn === 1) {
      emit("先看茶单。<th");
      assert.equal(events.map((e) => e.delta).join(""), "先看茶单。");
      for (const chunk of [
        "ink>秘密</th",
        "ink><Rea",
        "soning>不可见</rea",
        "soning>选取标题。",
      ])
        emit(chunk);
      assert.equal(events.map((e) => e.delta).join(""), "先看茶单。选取标题。");
      return {
        text: "先看茶单。选取标题。",
        structuredModeUsed: "tool_call",
        toolCalls: [call("inspect_layout", "a")],
      };
    }
    if (turn === 2) {
      emit("全部完成");
      assert.equal(events.at(-1)?.delta, "全部完成");
      return { text: "全部完成", structuredModeUsed: "tool_call" };
    }
    assert.deepEqual(events.at(-1), {
      type: "text_delta",
      step: 2,
      discardStep: true,
      delta: "",
    });
    emit("补好");
    assert.equal(events.at(-1)?.delta, "补好");
    emit("了。<think>不要显示");
    return { text: "补好了。<think>不要显示", structuredModeUsed: "tool_call" };
  });
  const result = await runHarnessAgentLoop({
    adapter,
    executor: executor(() => ok("已检查")),
    messages: [user("设计一页茶单")],
    capabilities,
    signal,
    evaluateCompletionGate: () => ({ allowStop: turn === 3 }),
    onEvent: (e) => {
      if (e.type === "text_delta") events.push(e);
    },
  });
  assert.equal(result.reply, "补好了。");
  assert.equal(result.stoppedReason, "completed");
  assert.equal(
    events
      .filter((e) => e.step === 3)
      .map((e) => e.delta)
      .join(""),
    result.reply,
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { AgentConfigStore } from "../server/agent-config-store";
import { createModelAdapter } from "../src/agent/adapters";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { runDesignChat } from "../src/agent/design-engine";
import {
  assessDesignTaskComplexity as assess,
  selectRoutedModel,
} from "../src/agent/model-routing";
import { IncrementalDesignStreamParser } from "../src/agent/streaming-parser";
import { createStarter } from "../src/domain/seed";
import { transact } from "../src/domain/commands";

const local = { prompt: "Change button label to Continue", hasSelection: true };
const fast = assess(local);
const flagship = assess({ ...local, explorationCount: 3 });
const capabilities = inferModelCapabilities("openai", "openai-chat", "gpt-4.1");
const model = (id: string, vision = false, reasoning = false) => ({
  id,
  label: id,
  capabilities: {
    ...capabilities,
    supportsVision: vision,
    isReasoning: reasoning,
  },
});
const routing = {
  selectedModel: "primary",
  capabilities: { ...capabilities, supportsVision: false },
  models: [
    model("reasoning-mini", true, true),
    model("quick-flash"),
    model("custom-fast"),
    model("vision-pro", true),
  ],
};
test("local edits use one-shot policy and complexity takes precedence over speed", () => {
  assert.deepEqual(
    [fast.tier, fast.skipTools, fast.skipCritique, fast.maxToolTurns],
    ["fast", true, true, 0],
  );
  assert.equal(
    assess({ prompt: "将选区圆角改为 12", hasSelection: true }).tier,
    "fast",
  );
  for (const input of [
    { prompt: "Build three screens with matching colors" },
    { hasConfirmedScope: true },
    { explorationCount: 2 },
    { hasAttachments: true },
    { prompt: "Recreate this screenshot" },
  ]) {
    const result = assess({ ...local, ...input, preference: "fast" });
    assert.deepEqual(
      [result.tier, result.skipTools, result.skipCritique],
      ["flagship", false, false],
    );
  }
  assert.equal(
    assess({ ...local, selectionCount: 2, prompt: "统一配色与圆角" }).tier,
    "balanced",
  );
  assert.equal(
    assess({ ...local, selectionCount: 2, prompt: "圆角改为 12px" }).tier,
    "fast",
  );
  assert.ok(assess({ ...local, hasAttachments: true }).requiresVision);
  assert.equal(assess({ ...local, hasSelection: false }).tier, "balanced");
  assert.equal(assess({ ...local, preference: "flagship" }).tier, "flagship");
  assert.equal(
    assess({
      prompt: "Suggest a palette",
      hasSelection: false,
      preference: "fast",
    }).tier,
    "fast",
  );
});

test("routing uses active provider inventory, capability snapshots and allowed overrides", () => {
  assert.equal(selectRoutedModel(routing, fast).model, "quick-flash");
  assert.deepEqual(
    selectRoutedModel({ ...routing, fastModel: "custom-fast" }, fast),
    {
      model: "custom-fast",
      capabilities: routing.models[2].capabilities,
      routedFrom: "primary",
    },
  );
  assert.equal(
    selectRoutedModel({ ...routing, fastModel: "primary" }, fast).model,
    "primary",
  );
  assert.equal(
    selectRoutedModel({ ...routing, fastModel: "foreign-mini" }, fast).model,
    "quick-flash",
  );
  assert.equal(
    selectRoutedModel({ ...routing, flagshipModel: "foreign-pro" }, flagship)
      .model,
    "primary",
  );
  assert.equal(
    selectRoutedModel({ ...routing, flagshipModel: "vision-pro" }, flagship)
      .model,
    "vision-pro",
  );
  assert.equal(
    selectRoutedModel(
      { ...routing, fastModel: "quick-flash" },
      { ...fast, requiresVision: true },
    ).model,
    "reasoning-mini",
  );
  const vision = assess({ ...local, hasAttachments: true });
  assert.equal(
    selectRoutedModel({ ...routing, flagshipModel: "custom-fast" }, vision)
      .model,
    "vision-pro",
  );
  assert.deepEqual(selectRoutedModel({ ...routing, models: [] }, vision), {
    model: "primary",
    capabilities: routing.capabilities,
  });
});

test("cumulative HTML arguments yield complete boards, ignoring nested keys and escaped punctuation", () => {
  const parser = new IncrementalDesignStreamParser();
  const first = { name: 'a"b', html: '<section title="}]">First</section>' };
  const prefix =
    '{"metadata":{"artboards":[{}]},"artboards":[' + JSON.stringify(first);
  const feed = (s: string) => parser.feedToolDelta("propose_html_design", s);
  assert.equal(feed(prefix.slice(0, -1)), null);
  assert.equal(feed(prefix)?.partialDraft?.artboards?.[0].name, first.name);
  assert.equal(feed(prefix + ","), null);
  const next = feed(
    prefix + "," + JSON.stringify({ name: "B", html: "<main>B</main>" }),
  );
  assert.deepEqual(
    [next?.kind, next?.sequence, next?.boardIndex, next?.boardName],
    ["artboard", 2, 1, "B"],
  );
  assert.equal(next?.partialDraft?.artboards?.length, 2);
});

test("single-board HTML preview closes wrappers, decodes split escapes and removes unsafe markup", () => {
  const parser = new IncrementalDesignStreamParser();
  const html =
    '<main><header title="look > here" onclick="bad()">' +
    "hello ".repeat(24) +
    '\\ " λ<script>bad()</script></header><section>unfinished';
  const prefix = JSON.stringify({
    width: 420,
    height: 800,
    name: "首页",
    css: ".a{color:red}",
    html,
  })
    .slice(0, -2)
    .replace("λ", "\\u03bb");
  const first = prefix.indexOf("03bb") + 1;
  assert.equal(
    parser.feedToolDelta("propose_html_design", prefix.slice(0, first)),
    null,
  );
  const partial = parser.feedToolDelta("propose_html_design", prefix);
  assert.equal(partial?.kind, "html-chunk");
  const draft = partial?.partialDraft;
  assert.ok(draft);
  assert.deepEqual(
    [draft.name, draft.width, draft.height, draft.css],
    ["首页", 420, 800, ".a{color:red}"],
  );
  assert.match(draft.html, /λ<\/header><\/main><\/div>$/);
  assert.doesNotMatch(draft.html, /bad\(\)|onclick|script|unfinished/);
  assert.equal(parser.feedToolDelta("propose_html_design", prefix), null);
});

test("text and tool Blueprint streams publish completed array objects and tolerate malformed input", () => {
  const item = { op: "update", patch: { text: '},] "edits" \\' } };
  for (const key of ["edits", "artboards"]) {
    const parser = new IncrementalDesignStreamParser();
    for (const c of '{"' + key + '":[' + JSON.stringify(item).slice(0, -1))
      assert.equal(parser.feedTextDelta(c), null);
    assert.deepEqual(parser.feedTextDelta("}")?.partialEdits, [item]);
    assert.equal(parser.feedTextDelta(',{"broken":"\\uX'), null);
    assert.equal(parser.feedTextDelta('"}]}'), null);
    assert.deepEqual(
      new IncrementalDesignStreamParser().feedToolDelta(
        "propose_design_changes",
        '{"' + key + '":[' + JSON.stringify(item),
      )?.partialEdits,
      [item],
    );
  }
});

const event = (payload: unknown) => "data: " + JSON.stringify(payload) + "\n\n";
test("all three adapters expose indexed tool updates while preserving final arguments", async () => {
  const name = "propose_design_changes",
    args = '{"edits":[]}';
  const fixtures = {
    "openai-chat": [
      {
        choices: [
          {
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: "t",
                  function: { name, arguments: '{"edits":' },
                },
              ],
            },
          },
        ],
      },
      {
        choices: [
          {
            delta: {
              tool_calls: [{ index: 0, function: { arguments: "[]}" } }],
            },
          },
        ],
      },
    ],
    "anthropic-messages": [
      {
        index: 0,
        content_block: { type: "tool_use", id: "t", name, input: {} },
      },
      { index: 0, delta: { partial_json: '{"edits":' } },
      { index: 0, delta: { partial_json: "[]}" } },
    ],
    "gemini-native": [
      {
        candidates: [
          {
            content: {
              parts: [{ functionCall: { id: "t", name, args: { edits: [] } } }],
            },
          },
        ],
      },
    ],
  };
  for (const protocol of [
    "openai-chat",
    "anthropic-messages",
    "gemini-native",
  ] as const) {
    const adapter = createModelAdapter(
      {
        baseUrl: "https://example.invalid",
        apiKey: "local",
        providerId: "fixture",
        model: "fixture",
        capabilities: { ...capabilities, protocol },
      },
      async () =>
        new Response(fixtures[protocol].map(event).join(""), {
          headers: { "content-type": "text/event-stream" },
        }),
    );
    const snapshots: string[] = [];
    const response = await adapter.stream(
      {
        messages: [{ role: "user", text: "Edit" }],
        tools: [{ name, description: "", parameters: { type: "object" } }],
      },
      () => {},
      new AbortController().signal,
      (i, call) => {
        assert.equal(i, 0);
        assert.equal(call.name, name);
        snapshots.push(call.arguments);
      },
    );
    assert.deepEqual(
      snapshots,
      protocol === "gemini-native"
        ? [args]
        : protocol === "anthropic-messages"
          ? ["", '{"edits":', args]
          : ['{"edits":', args],
    );
    assert.equal(response.toolCalls?.[0].arguments, args);
  }
});

test(
  "validated fast edit arrives in one HTTP request and previews before SSE closes",
  { timeout: 5000 },
  async () => {
    const document = createStarter();
    const selection = document.nodes[0].id,
      edit = { op: "update", id: selection, patch: { name: "Updated" } };
    const send = (content: string) =>
      new TextEncoder().encode(event({ choices: [{ delta: { content } }] }));
    let requests = 0,
      previews = 0,
      closed = false;
    let stream: ReadableStreamDefaultController<Uint8Array>;
    const result = await runDesignChat(
      { prompt: "Rename selection to Updated", selection, document },
      {
        adapterConfig: {
          providerId: "openai",
          apiKey: "fixture",
          model: "primary",
          capabilities,
          baseUrl: "https://example.invalid",
        },
        models: routing.models,
        providerName: "local",
        signal: new AbortController().signal,
        fetchImpl: async (_url, init) => {
          requests++;
          const body = JSON.parse(String(init?.body));
          assert.equal(body.tools, undefined);
          assert.equal(body.model, "quick-flash");
          assert.ok(body.response_format);
          return new Response(
            new ReadableStream({
              start(controller) {
                stream = controller;
                controller.enqueue(
                  send('{"mode":"edit","edits":[' + JSON.stringify(edit)),
                );
              },
            }),
            { headers: { "content-type": "text/event-stream" } },
          );
        },
        onPartial(snapshot) {
          assert.equal(closed, false);
          assert.deepEqual(snapshot.partialEdits, [edit]);
          previews++;
          stream.enqueue(send('],"reply":"Updated"}'));
          closed = true;
          stream.close();
        },
      },
    );
    assert.deepEqual(
      [
        requests,
        previews,
        result.routeInfo?.fastPath,
        result.routeInfo?.modelUsed,
      ],
      [1, 1, true, "quick-flash"],
    );
    assert.ok(result.transaction);
    assert.equal(
      transact(document, result.transaction).nodes[0].name,
      "Updated",
    );
  },
);

test("v1 profile without routing loads and later routing choices survive restart", () => {
  const configDir = mkdtempSync(path.join(tmpdir(), "forma-routing-"));
  try {
    const open = () => new AgentConfigStore({ configDir, env: {} });
    const saved = open().createProfile({
      ...routing,
      providerId: "openai",
      providerName: "Fixture",
      apiKey: "secret",
      baseUrl: "https://example.invalid",
      protocol: "openai-chat",
    });
    const file = readFileSync(
      path.join(configDir, "agent-profiles.json"),
      "utf8",
    );
    assert.doesNotMatch(file, /routingPreference|fastModel|flagshipModel/);
    const store = open();
    assert.equal(store.getResolvedProfile()?.id, saved.id);
    const fields = {
      routingPreference: "auto",
      fastModel: "quick-flash",
      flagshipModel: "vision-pro",
    } as const;
    store.updateProfile(saved.id, fields);
    const reloaded = open();
    for (const p of [
      reloaded.getResolvedProfile(),
      reloaded.getStatus().activeProfile,
    ]) {
      assert.ok(p);
      assert.deepEqual(
        [p.routingPreference, p.fastModel, p.flagshipModel],
        Object.values(fields),
      );
    }
    assert.equal(
      reloaded.updateProfile(saved.id, { label: "Renamed" }).fastModel,
      fields.fastModel,
    );
  } finally {
    rmSync(configDir, { recursive: true, force: true });
  }
});

test(
  "native HTML tool previews each completed artboard before the tool response closes",
  { timeout: 5000 },
  async () => {
    const boards = ["Home", "Details"].map((name) => ({
      name,
      width: 390,
      height: 844,
      html: "<main>" + name + "</main>",
    }));
    let closed = false;
    let stream: ReadableStreamDefaultController<Uint8Array>;
    const sequences: number[] = [];
    const send = (args: string, first = false) =>
      stream.enqueue(
        new TextEncoder().encode(
          event({
            choices: [
              {
                delta: {
                  tool_calls: [
                    {
                      index: 0,
                      ...(first && { id: "draft" }),
                      function: {
                        ...(first && { name: "propose_html_design" }),
                        arguments: args,
                      },
                    },
                  ],
                },
              },
            ],
          }),
        ),
      );
    const result = await runDesignChat(
      {
        prompt: "Design two screens",
        selection: null,
        document: createStarter(),
      },
      {
        adapterConfig: {
          providerId: "openai",
          apiKey: "fixture",
          model: "primary",
          capabilities,
          baseUrl: "https://example.invalid",
        },
        models: routing.models,
        flagshipModel: "vision-pro",
        providerName: "local",
        signal: new AbortController().signal,
        maxToolTurns: 1,
        fetchImpl: async (_url, init) => {
          const body = JSON.parse(String(init?.body));
          assert.ok(body.tools);
          assert.equal(body.model, "vision-pro");
          return new Response(
            new ReadableStream({
              start(controller) {
                stream = controller;
                send(
                  '{"reply":"Ready","artboards":[' + JSON.stringify(boards[0]),
                  true,
                );
              },
            }),
            { headers: { "content-type": "text/event-stream" } },
          );
        },
        onPartial(snapshot) {
          assert.equal(closed, false);
          sequences.push(snapshot.sequence);
          assert.equal(snapshot.kind, "artboard");
          assert.deepEqual(
            snapshot.partialDraft?.artboards?.map((b) => b.name),
            boards.slice(0, sequences.length).map((b) => b.name),
          );
          if (sequences.length === 1) send("," + JSON.stringify(boards[1]));
          else {
            send("]}");
            closed = true;
            stream.close();
          }
        },
      },
    );
    assert.deepEqual(sequences, [1, 2]);
    assert.equal(result.routeInfo?.fastPath, false);
    assert.equal(result.htmlDraft?.artboards?.length, 2);
  },
);

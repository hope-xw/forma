import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { createStarter } from "../src/domain/seed";
import { createAiSdkAdapter } from "../src/agent/harness/ai-sdk-model";
import { HarnessCanvasToolExecutor } from "../src/agent/harness/canvas-tools";
import { runHarnessAgentLoop } from "../src/agent/harness/agent-loop";
import {
  ToolSectionPreviews,
  PageSectionPreviews,
} from "../src/agent/harness/section-preview";
import type { HarnessStreamEvent } from "../src/agent/harness/types";
import { IncrementalDesignStreamParser } from "../src/agent/streaming-parser";

type Preview = Extract<HarnessStreamEvent, { type: "section_preview" }>;
const capabilities = inferModelCapabilities("openai", "openai-chat", "gpt-4.1");
const config = {
  providerId: "test",
  model: "gpt-4.1",
  baseUrl: "https://forma.invalid/v1",
  apiKey: "test",
  capabilities,
};
const name = "append_html_section";
function starter() {
  const doc = createStarter();
  const board = doc.nodes.find((n) => !n.parentId)!;
  doc.nodes = [board];
  const executor = new HarnessCanvasToolExecutor(
    {
      prompt: "绘制首页",
      document: doc,
      selection: board.id,
      selectionCount: 1,
    },
    { capabilities, allowNetworkMedia: false },
  );
  return { board, executor };
}
for (const dsml of [false, true])
  test(
    "real SDK delivers two inert blocks before the same " +
      (dsml ? "DSML" : "native") +
      " call is complete",
    { timeout: 5000 },
    async () => {
      const { board, executor } = starter();
      let upstream!: ReadableStreamDefaultController<Uint8Array>;
      const adapter = createAiSdkAdapter(
        config,
        async () =>
          new Response(
            new ReadableStream({
              start(c) {
                upstream = c;
              },
            }),
            { headers: { "content-type": "text/event-stream" } },
          ),
      );
      const controller = new AbortController();
      const events: Preview[] = [];
      let notify!: () => void;
      function waitForBlock() {
        return new Promise<void>((r) => {
          notify = r;
        });
      }
      const ready = waitForBlock();
      const run = runHarnessAgentLoop({
        executor,
        adapter,
        capabilities,
        signal: controller.signal,
        messages: [{ role: "user", text: "绘制首页" }],
        getMaxSteps: () => 1,
        onEvent(event) {
          if (event.type === "section_preview") {
            events.push(event);
            notify();
          }
        },
      });
      const emit = (delta: object, finish_reason: string | null = null) =>
        upstream.enqueue(
          new TextEncoder().encode(
            "data: " +
              JSON.stringify({
                choices: [{ index: 0, delta, finish_reason }],
              }) +
              "\n\n",
          ),
        );
      const delta = (bytes: string, first = false) =>
        dsml
          ? emit({ content: bytes })
          : emit({
              tool_calls: [
                {
                  index: 0,
                  ...(first ? { id: "paint", type: "function" } : {}),
                  function: { ...(first ? { name } : {}), arguments: bytes },
                },
              ],
            });
      await new Promise<void>((r) => setImmediate(r));
      const h =
        '<section><header onclick="unsafe()">第一段<img src="https://attacker.invalid"></header><p>第二';
      const head = dsml
        ? '<|DSML|function_calls><|DSML|invoke name="append_html_section"><|DSML|parameter name="artboardId">' +
          board.id +
          '</|DSML|parameter><|DSML|parameter name="sectionName">测试</|DSML|parameter><|DSML|parameter name="html">' +
          h
        : JSON.stringify({
            artboardId: board.id,
            sectionName: "测试",
            html: h,
          }).slice(0, -2);
      try {
        delta(head, true);
        await ready;
        assert.equal(events.length, 1);
        assert.equal(events[0].artboardId, board.id);
        assert.equal(events[0].sectionName, "测试");
        assert.match(events[0].html, /第一段/);
        assert.doesNotMatch(events[0].html, /unsafe|https|第二段/);
        assert.match(events[0].html, /第二<\/p>/);
        assert.equal(executor.workingDocument.nodes.length, 1);
        const second = waitForBlock();
        delta("段</p>");
        await second;
        assert.equal(events.length, 2);
        assert.equal(events[1].id, events[0].id);
        assert.match(events[1].html, /第二段/);
        assert.equal(executor.workingDocument.nodes.length, 1);
        delta(
          dsml
            ? "</section></|DSML|parameter></|DSML|invoke></|DSML|function_calls>"
            : '</section>"}',
        );
        emit({}, dsml ? "stop" : "tool_calls");
        upstream.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
        upstream.close();
        const result = await run;
        assert.equal(
          result.timeline.filter((t) => t.toolName === name).length,
          1,
        );
        assert.equal(executor.workingDocument.nodes.length, 2);
        assert.equal(
          executor.workingDocument.nodes.filter((n) => n.parentId === board.id)
            .length,
          1,
        );
        assert.equal(events.at(-1)?.html, "");
        assert.equal(events.at(-1)?.id, events[0].id);
        assert.equal(events.filter((e) => !e.html).length, 1);
      } finally {
        controller.abort();
      }
    },
  );
test("worker sections are incremental, board-bound and cleared independently even when braces and escapes split", async () => {
  const events: Preview[] = [];
  const page = new PageSectionPreviews("actual", (e) => events.push(e));
  const feed = (value: string) => {
    for (const ch of value) page.receive(ch);
  };
  const h = JSON.stringify({
    name: "页首",
    artboardId: "forged",
    html: '<main><h2>你好 } ] " 🌱 </h2><p>tail</p></main>',
  });
  feed('```json\n{"sections":[' + h.slice(0, h.indexOf("<p>")));
  await sleep(65);
  assert.ok(events.length >= 1);
  assert.equal(events[0].artboardId, "actual");
  assert.match(events.at(-1)!.html, /你好/);
  assert.doesNotMatch(events[0].html, /tail/);
  feed(
    h.slice(h.indexOf("<p>")) +
      ',{"name":"底部","html":"<section>第二块</section>',
  );
  await sleep(65);
  const second = events.at(-1)!;
  assert.match(second.html, /第二块/);
  assert.notEqual(second.id, events[0].id);
  page.finish(0);
  assert.equal(events.at(-1)?.id, events[0].id);
  page.clear();
  assert.equal(events.at(-1)?.id, second.id);
  const count = events.length;
  feed('迟到</section>"}]}');
  await sleep(100);
  assert.equal(events.length, count);
});
test("interleaved preview IDs never retarget; locked or nonexistent roots, nested metadata and partial tags are ignored", async () => {
  const { board, executor } = starter();
  const events: Preview[] = [];
  const inputs = new ToolSectionPreviews(
    (e) => events.push(e),
    executor.canPreviewSection.bind(executor),
  );
  const send = (id: string, args: string) =>
    inputs.receive(0, { id, name, arguments: args });
  const prefix = JSON.stringify({
    artboardId: board.id,
    html: '<main title="</div>"><!-- </div> --><p title="hello',
  }).slice(0, -2);
  send("one", prefix);
  send(
    "nested",
    JSON.stringify({
      meta: { artboardId: board.id },
      html: "<div>bad</div>",
    }).slice(0, -1),
  );
  send(
    "missing",
    JSON.stringify({ artboardId: "bad", html: "<p>bad</p>" }).slice(0, -1),
  );
  assert.equal(events.length, 0);
  const closed = prefix + '\\">正文</p>';
  send("one", closed);
  send(
    "two",
    JSON.stringify({
      html: "<div>other</div>",
      artboardId: board.id,
      css: "@import url(https://x)",
    }).slice(0, -1),
  );
  assert.equal(events.length, 2);
  assert.notEqual(events[1].id, events[0].id);
  assert.equal(events[1].css, "");
  send("one", closed + "<div>late</div>");
  inputs.finish("one");
  inputs.clear();
  executor.workingDocument.nodes[0].locked = true;
  send("one", closed);
  await sleep(100);
  assert.deepEqual(
    events.slice(2).map((e) => [e.id, e.html]),
    [
      [events[0].id, ""],
      [events[1].id, ""],
    ],
  );
});

for (const abort of [false, true])
  test(
    "in-flight previews retire on " +
      (abort ? "cancellation" : "provider failure") +
      " and ignore late bytes",
    async () => {
      const { board, executor } = starter();
      const controller = new AbortController();
      const events: Preview[] = [];
      let stale!: () => void;
      const run = runHarnessAgentLoop({
        executor,
        adapter: {
          complete: async () => {
            throw Error("unused");
          },
          stream: async (_req, _delta, _signal, onToolDelta) => {
            const prefix = JSON.stringify({
              artboardId: board.id,
              html: "<main><p>中断前</p>",
            }).slice(0, -2);
            const push = (args: string) =>
              onToolDelta!(0, { id: "paint", name, arguments: args });
            push(prefix);
            assert.equal(events.length, 1);
            stale = () => push(prefix + "<p>不应显示</p>");
            stale();
            if (abort) controller.abort(new Error("测试中止"));
            throw Error("网关中断");
          },
        },
        capabilities,
        signal: controller.signal,
        messages: [{ role: "user", text: "draw" }],
        onEvent(event) {
          if (event.type === "section_preview") events.push(event);
        },
      });
      await assert.rejects(run, abort ? /测试中止/ : /网关中断/);
      stale();
      await sleep(100);
      assert.equal(events.length, 2);
      assert.equal(events[1].id, events[0].id);
      assert.equal(events[1].html, "");
      assert.equal(executor.workingDocument.nodes.length, 1);
    },
  );

for (const partial of [false, true])
  test(
    "Gemini streamGenerateContent forwards " +
      (partial
        ? "native partialArgs"
        : "only the single args object supplied upstream"),
    async () => {
      const { executor, board } = starter();
      const args = {
        artboardId: board.id,
        sectionName: "首页",
        html: "<section><p>第一部分</p><p>第二部分</p></section>",
      };
      const pieces = partial
        ? [
            {
              id: "page",
              name,
              partialArgs: [
                { jsonPath: "$.artboardId", stringValue: board.id },
                { jsonPath: "$.sectionName", stringValue: "首页" },
                {
                  jsonPath: "$.html",
                  stringValue: "<section><p>第一部分</p>",
                  willContinue: true,
                },
              ],
              willContinue: true,
            },
            {
              partialArgs: [
                {
                  jsonPath: "$.html",
                  stringValue: "<p>第二部分</p></section>",
                },
              ],
            },
          ]
        : [{ id: "page", name, args }];
      const gateway = createAiSdkAdapter(
        {
          ...config,
          protocol: "gemini-native",
          model: "gemini-3-pro",
          capabilities: inferModelCapabilities(
            "google",
            "gemini-native",
            "gemini-3-pro",
          ),
        },
        async (url, init) => {
          assert.match(String(url), /streamGenerateContent/);
          assert.doesNotMatch(
            String(init?.body),
            /streamFunctionCallArguments/,
          );
          const lines = pieces.map(
            (functionCall, i) =>
              "data: " +
              JSON.stringify({
                candidates: [
                  {
                    index: 0,
                    content: { role: "model", parts: [{ functionCall }] },
                    ...(i + 1 === pieces.length && { finishReason: "STOP" }),
                  },
                ],
              }) +
              "\n\n",
          );
          return new Response(lines.join(""), {
            headers: { "content-type": "text/event-stream" },
          });
        },
      );
      const snapshots: string[] = [];
      const result = await gateway.stream(
        {
          messages: [{ role: "user", text: "绘制" }],
          tools: executor.listTools(),
        },
        () => {},
        new AbortController().signal,
        (_i, c) => snapshots.push(c.arguments),
      );
      assert.equal(result.toolCalls?.length, 1);
      assert.deepEqual(JSON.parse(result.toolCalls[0].arguments), args);
      if (partial) {
        assert.match(snapshots[0], /第一部分/);
        assert.doesNotMatch(snapshots[0], /第二部分/);
      } else assert.equal(snapshots.length, 1);
      assert.deepEqual(JSON.parse(snapshots.at(-1)!), args);
    },
  );

test("complete tool and page packets bypass preview, while a partial first packet ending in a CSS brace still paints", () => {
  const events: Preview[] = [];
  const tools = new ToolSectionPreviews(
    (e) => events.push(e),
    () => true,
  );
  const page = new PageSectionPreviews("root", (e) => events.push(e));
  const args = {
    artboardId: "root",
    sectionName: "首屏",
    html: "<section><p>首段</p></section>",
  };
  const full = JSON.stringify(args);
  tools.receive(0, { id: "full", name, arguments: full });
  tools.receive(1, { id: "header", name, arguments: full.slice(0, 10) });
  tools.receive(1, { id: "header", name, arguments: full });
  page.receive(
    JSON.stringify({ sections: [{ name: "首屏", html: args.html }] }),
  );
  assert.equal(events.length, 0);
  tools.receive(2, {
    id: "early",
    name,
    arguments: full.slice(0, -2) + "<style>.tag{color:red}",
  });
  assert.equal(events.length, 1);
  assert.match(events[0].html, /首段/);
  tools.clear();
  assert.equal(events.at(-1)?.html, "");
});

test("a live text run advances inside a paragraph and holds broken tags, escapes and entities", () => {
  const parser = new IncrementalDesignStreamParser(true);
  const feed = (s: string) => parser.feedSectionDelta(s)?.html;
  assert.equal(
    feed('{"artboardId":"anchor","html":"<main><p title=\\"'),
    undefined,
  );
  assert.match(feed('ok\\">新')!, /新<\/p><\/main>/);
  assert.match(feed("茶&amp")!, /新茶<\/p>/);
  assert.equal(feed(""), undefined);
  assert.match(feed(";\\ud83c")!, /新茶&amp;<\/p>/);
  assert.match(feed("\\udf31")!, /新茶&amp;🌱<\/p>/);
  assert.equal(feed("<script>unsafe"), undefined);
  assert.doesNotMatch(feed("</script>上架")!, /unsafe|script/);
  assert.equal(feed('<img src=\\"https://private'), undefined);
});

test("a visible draft catches up to canonical tool input before compile and never replays late deltas", () => {
  const events: Preview[] = [];
  const tools = new ToolSectionPreviews(
    (e) => events.push(e),
    (id) => id === "x",
  );
  const push = (args: string) =>
    tools.receive(0, { id: "draft", name, arguments: args });
  const start = '{"artboardId":"x","html":"<p>开';
  push(start);
  push(start + "始");
  const end = JSON.stringify({ html: "<p>开始旅程</p>", artboardId: "x" });
  push(end);
  push(end);
  assert.equal(events.length, 2);
  assert.match(events[0].html, /开<\/p>/);
  assert.match(events[1].html, /开始旅程/);
  assert.equal(events[1].id, events[0].id);
  tools.finish("draft");
  assert.equal(events.at(-1)?.html, "");
});

import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as tick } from "node:timers/promises";
import { PageDraftControls } from "../server/page-task-controls";
import {
  AdapterHttpError,
  AdapterIdleTimeoutError,
  type UnifiedModelAdapter,
} from "../src/agent/adapters";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { HarnessCanvasToolExecutor } from "../src/agent/harness/canvas-tools";
import { ModelRequestBudget } from "../src/agent/harness/delivery-checkpoint";
import {
  ParallelPages,
  parallelPageScopeAllowed,
} from "../src/agent/harness/parallel-pages";
import type {
  ClientBridgeDispatcher,
  HarnessChatContext,
  HarnessStreamEvent,
} from "../src/agent/harness/types";
import { createNode } from "../src/domain/document";

const capabilities = inferModelCapabilities("openai", "openai-chat", "gpt-4.1");
const draft = (name: string) => ({
  text: JSON.stringify({
    sections: [{ name, html: "<main><h1>" + name + "</h1></main>" }],
  }),
  structuredModeUsed: "prompt_json" as const,
});
const compile: ClientBridgeDispatcher["requestCompileHtmlSection"] = async (
  payload,
) => {
  const node = createNode("text", payload.artboardId);
  node.text = node.name = payload.sectionName;
  return {
    sectionNodeId: node.id,
    createdNodeIds: [node.id],
    nodeCount: 1,
    measuredWidth: 390,
    measuredHeight: 160,
    artboardWidth: 390,
    artboardHeight: 844,
    usedHeight: 160,
    remainingHeight: 684,
    componentsInserted: 0,
    tokensBound: 0,
    layoutWarnings: [],
    appliedOperations: [{ type: "create", node }],
  };
};
type Options = {
  limit?: 2 | 3 | 4;
  count?: number;
  cap?: number;
  compile?: typeof compile;
  stream?: UnifiedModelAdapter["stream"];
};
const assigned = (req: Parameters<UnifiedModelAdapter["stream"]>[0]): string =>
  JSON.parse(req.messages.at(-1)!.text).assigned.key;
async function fixture(opts: Options = {}) {
  const events: HarnessStreamEvent[] = [];
  const controls = new PageDraftControls();
  const controller = new AbortController();
  const signal = controller.signal;
  const root = createNode("frame");
  root.style.width = 390;
  root.style.height = 844;
  const ctx: HarnessChatContext = {
    document: {
      schemaVersion: 1,
      id: "demo",
      name: "试验",
      revision: 0,
      nodes: [root],
      tokens: { main: { name: "主色", value: "#004411" } },
    },
    selection: root.id,
    selectionCount: 1,
    selectionIds: [root.id],
    prompt: "青禾购买流程",
    parallelPages: true,
    parallelPageLimit: opts.limit,
  };
  const budget = new ModelRequestBudget(opts.cap);
  const mockPost = budget.transport(async () => new Response("ok"));
  const started: string[] = [];
  const calls: string[] = [];
  const parallel = new ParallelPages(
    ctx,
    {
      complete: async () => {
        throw Error("unused");
      },
      async stream(req, delta, sig, tools, settings) {
        const key = assigned(req);
        started.push(key);
        calls.push(req.messages.at(-1)!.text);
        await mockPost("https://model.invalid", { method: "POST" });
        return opts.stream
          ? opts.stream(req, delta, sig, tools, settings)
          : draft(key);
      },
    },
    budget,
    (e) => events.push(e),
    controls.open,
  );
  const executor = new HarnessCanvasToolExecutor(ctx, {
    capabilities,
    onEvent: parallel.onEvent,
    allowNetworkMedia: false,
    criticModelConfig: null,
    bridge: {
      requestCompileHtmlSection: opts.compile ?? compile,
      requestCaptureScreenshot: async () => {
        throw Error("unused");
      },
    },
  });
  const call = async (name: string, args: unknown) => {
    const reply = await executor.executeTool(
      { name, id: crypto.randomUUID(), arguments: JSON.stringify(args) },
      0,
      signal,
    );
    assert.ok(reply.ok, reply.summary);
    return reply.result;
  };
  const screens = Array.from({ length: opts.count ?? 4 }, (_, i) => ({
    title: "画板" + i,
    key: "s" + i,
    width: 390,
    height: 844,
    role: i ? "detail" : "primary",
  }));
  await call("set_design_plan", { summary: "同题", screens, flows: [] });
  const create = (i: number) =>
    call("create_artboard", {
      refId: "s" + i,
      name: "画板" + i,
      width: 390,
      height: 844,
      fill: "#defabc",
    });
  const anchor = await create(0);
  assert.equal(anchor.artboardId, root.id);
  await call("append_html_section", {
    artboardId: root.id,
    sectionName: "参考内容",
    html: "<main>参考内容</main>",
  });
  const approve = () => call("finish_artboard", { artboardId: root.id });
  const run = () => parallel.run(executor, 1, signal);
  const pages = () => executor.planManager.plan!.screens;
  return {
    ctx,
    events,
    controls,
    controller,
    executor,
    started,
    calls,
    create,
    approve,
    run,
    pages,
    budget,
  };
}

function hold() {
  let release!: () => void;
  const wait = new Promise<void>((r) => {
    release = r;
  });
  return { wait, release };
}
test("three streams refill freed lanes across waves without waiting for slow peers or another coordinator round", async () => {
  const waits = Array.from({ length: 7 }, hold);
  let compiling = 0,
    peak = 0;
  const f = await fixture({
    limit: 3,
    count: 7,
    stream: async (req) => {
      const key = assigned(req);
      await waits[Number(key.slice(1))].wait;
      return draft(key);
    },
    compile: async (payload, signal) => {
      peak = Math.max(peak, ++compiling);
      await tick();
      compiling--;
      return compile(payload, signal);
    },
  });
  assert.equal(await f.run(), undefined);
  const first = await f.create(1);
  await f.approve();
  const run = f.run();
  assert.equal(
    await f.run(),
    undefined,
    "a second callback must not start a new pool during allocation",
  );
  await tick();
  assert.deepEqual(f.started, ["s1", "s2", "s3"]);
  assert.equal(f.pages()[1].artboardId, first.artboardId);
  waits[2].release();
  await tick();
  await tick();
  assert.deepEqual(f.started, ["s1", "s2", "s3", "s4"]);
  assert.equal(f.pages()[2].status, "done");
  assert.equal(f.pages()[1].sectionsBuilt, 0);
  assert.ok(
    f.events.some(
      (e) =>
        e.type === "working_state" &&
        e.state.tasks?.some((t) => t.taskId === "s4" && t.lane === 2),
    ),
  );
  waits.forEach((w) => w.release());
  const result = await run;
  assert.match(result!, /三路绘制结果/);
  assert.equal((result!.match(/程序检查通过/g) ?? []).length, 6);
  assert.deepEqual(f.started, ["s1", "s2", "s3", "s4", "s5", "s6"]);
  assert.equal(peak, 1, "only one bridge compilation may own a revision");
  assert.equal(f.executor.evaluateCompletionGate().allowStop, true);
  assert.equal(new Set(f.pages().map((p) => p.artboardId)).size, 7);
  assert.equal(
    f.executor.workingDocument.nodes.filter((n) => !n.parentId).length,
    7,
  );
  assert.ok(
    f.calls.every(
      (t) =>
        t.includes("参考内容") &&
        t.includes("#defabc") &&
        t.includes("#004411"),
    ),
  );
  assert.ok(
    f.events.some(
      (e) =>
        e.type === "working_state" &&
        e.state.tasks?.some((t) => t.phase === "checking"),
    ),
  );
  assert.equal(await f.run(), undefined);
});

test("a stalled or truncated draft cannot publish late content or delay its replacement", async () => {
  const holdFirst = hold();
  const f = await fixture({
    limit: 2,
    count: 5,
    stream: async (req, delta) => {
      const key = assigned(req);
      delta(
        '{"sections":[{"name":"' + key + '","html":"<main><h1>' + key + "</h1>",
      );
      if (key === "s1") await holdFirst.wait;
      if (key === "s2") throw new AdapterIdleTimeoutError();
      if (key === "s3") return { ...draft(key), finishReason: "length" };
      return draft(key);
    },
  });
  await f.approve();
  const run = f.run();
  await tick();
  assert.ok(f.controls.cancel("s1"));
  const receipt = await run;
  assert.match(receipt!, /已停止此页并行起稿/);
  assert.match(receipt!, /不完整内容/);
  assert.deepEqual(
    f.pages().map((s) => s.sectionsBuilt),
    [1, 0, 0, 0, 1],
  );
  const prior = f.events.length;
  holdFirst.release();
  await tick();
  assert.equal(f.events.length, prior);
  const preview = f.events.filter((e) => e.type === "section_preview");
  assert.ok(preview.length);
  assert.deepEqual(
    new Set(preview.filter((e) => e.html).map((e) => e.id)),
    new Set(preview.filter((e) => !e.html).map((e) => e.id)),
  );
  assert.equal(f.executor.evaluateCompletionGate().allowStop, false);
  assert.equal(await f.run(), undefined);
});

test("abort cancels all four active workers and leaves queued boards unallocated", async () => {
  const gate = hold();
  const f = await fixture({
    limit: 4,
    count: 8,
    stream: async (req) => {
      await gate.wait;
      return draft(assigned(req));
    },
  });
  await f.approve();
  const run = f.run();
  await tick();
  assert.equal(f.started.length, 4);
  f.controller.abort();
  await assert.rejects(run, { name: "AbortError" });
  gate.release();
  await tick();
  assert.equal(f.started.length, 4);
  assert.equal(f.pages().filter((s) => s.artboardId).length, 5);
  assert.equal(f.executor.completedSections, 1);
  assert.ok(f.started.every((k) => !f.controls.cancel(k)));
  assert.ok(
    !f.events.filter((e) => e.type === "working_state").at(-1)?.state.tasks
      ?.length,
  );
});

test("workers only fan out from an unrestricted session or a single editable blank", async () => {
  const { ctx } = await fixture();
  assert.equal(parallelPageScopeAllowed(ctx), true);
  const unscoped = {
    ...ctx,
    selection: null,
    selectionCount: 0,
    selectionIds: [],
  };
  assert.equal(parallelPageScopeAllowed(unscoped), true);
  for (const change of [
    { selectionCount: 2 },
    { selectionIds: ["mismatch"] },
    { selectionIds: [ctx.selection!, "extra"] },
    { selection: null },
    { explorationCount: 3 },
    { supportsClientBridge: false },
  ])
    assert.equal(parallelPageScopeAllowed({ ...ctx, ...change }), false);
  const root = ctx.document.nodes[0];
  for (const extra of [{ hidden: true }, { locked: true }]) {
    assert.equal(
      parallelPageScopeAllowed({
        ...ctx,
        document: { ...ctx.document, nodes: [{ ...root, ...extra }] },
      }),
      false,
    );
  }
  ctx.document.nodes.push(createNode("text", root.id));
  assert.equal(parallelPageScopeAllowed(ctx), false);
});

test("worker transport retries cannot take the last coordinator request", async () => {
  const budget = new ModelRequestBudget(3);
  let posted = 0;
  const send = async () => {
    posted++;
    return new Response("ok");
  };
  const worker = budget.transport(send, "worker");
  const post = () => worker("https://model.invalid", { method: "POST" });
  await Promise.all([post(), post()]);
  assert.throws(post, /保留额度/);
  assert.equal(posted, 2);
  assert.equal(budget.denied, false);
  await budget.transport(send)("https://model.invalid", { method: "POST" });
  assert.equal(budget.remaining, 0);
  assert.equal(posted, 3);
});

test("worker caps keep a coordinator slot, and a provider throttle suspends the pending queue", async () => {
  for (const cap of [2, 3, 5]) {
    const f = await fixture({ limit: 4, count: 7, cap });
    await f.approve();
    await f.run();
    assert.equal(f.started.length, cap === 2 ? 0 : cap - 1);
    assert.ok(f.budget.remaining >= 1);
    assert.equal(f.budget.denied, false);
  }
  const f = await fixture({
    count: 7,
    stream: async (req) => {
      if (assigned(req) === "s1") throw new AdapterHttpError(429);
      return draft(assigned(req));
    },
  });
  await f.approve();
  const receipt = await f.run();
  assert.match(receipt!, /尚未分派/);
  assert.equal(await f.run(), undefined);
  assert.ok(f.started.length <= 2);
});

test("malformed bridge operations are rejected atomically and other page QA remains independent", async () => {
  const f = await fixture({
    limit: 3,
    compile: async (payload, signal) => {
      const result = await compile(payload, signal);
      if (payload.sectionName === "s1") {
        result.appliedOperations.push({
          type: "update",
          id: f.ctx.selection!,
          patch: { name: "跨板修改" },
        });
      }
      if (payload.sectionName === "s2") {
        const first = result.appliedOperations[0];
        if (first.type === "create") first.node.hidden = true;
      }
      return result;
    },
  });
  await f.approve();
  const receipt = await f.run();
  assert.match(receipt!, /超出当前画板/);
  assert.deepEqual(
    f.pages().map((s) => s.status),
    ["done", "in_progress", "qa_failed", "done"],
  );
  assert.deepEqual(
    f.pages().map((s) => s.sectionsBuilt),
    [1, 0, 1, 1],
  );
  assert.equal(f.executor.workingDocument.nodes[0].name, "画板0");
  assert.equal(f.executor.evaluateCompletionGate().allowStop, false);
});

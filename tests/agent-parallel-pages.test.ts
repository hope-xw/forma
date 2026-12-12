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
  DesignTaskPlan,
  HarnessChatContext,
  HarnessStreamEvent,
} from "../src/agent/harness/types";
import { createNode } from "../src/domain/document";
import { nodeInteractions } from "../src/domain/prototype";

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
  flows?: DesignTaskPlan["flows"];
  planOnly?: boolean;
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
  await call("set_design_plan", {
    summary: "同题",
    screens,
    flows: opts.flows ?? [],
  });
  const create = (i: number) =>
    call("create_artboard", {
      refId: "s" + i,
      name: "画板" + i,
      width: 390,
      height: 844,
      fill: "#defabc",
    });
  if (!opts.planOnly) {
    const anchor = await create(0);
    assert.equal(anchor.artboardId, root.id);
    await call("append_html_section", {
      artboardId: root.id,
      sectionName: "参考内容",
      html: "<main>参考内容</main>",
    });
  }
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
test("a new two-page plan shares its brief, reuses the selected blank and can finish the detail first", async () => {
  const primary = hold();
  const f = await fixture({
    planOnly: true,
    count: 2,
    cap: 3,
    stream: async (req, delta) => {
      const key = assigned(req);
      delta(
        '{"sections":[{"name":"' + key + '","html":"<main><h1>' + key + "</h1>",
      );
      if (key === "s0") await primary.wait;
      return draft(key);
    },
  });
  const running = f.run();
  await tick();
  assert.deepEqual(f.started, ["s0", "s1"]);
  assert.equal(f.pages()[0].artboardId, f.ctx.selection);
  assert.equal(f.pages()[1].status, "done");
  assert.equal(f.pages()[0].sectionsBuilt, 0);
  assert.equal(f.budget.remaining, 1);
  assert.equal(
    f.calls.every(
      (t) => JSON.parse(t).plan === "同题" && !JSON.parse(t).reference,
    ),
    true,
  );
  primary.release();
  assert.match((await running)!, /双路绘制结果/);
  assert.equal(
    f.executor.workingDocument.nodes.filter((n) => !n.parentId).length,
    2,
  );
  assert.equal(f.executor.evaluateCompletionGate().allowStop, true);
  assert.equal(await f.run(), undefined);
});
async function buttonCycle(
  mode: "click" | "duplicate" | "hover" | "failed" | "hidden",
  targets: number[] = [1, 0],
) {
  const labels =
    targets.length === 2
      ? ["查看详情", "返回清单"]
      : targets.length === 3
        ? ["预约参观", "确认预约", "返回展览"]
        : ["下一步", "预览", "提交", "返回资料"];
  return fixture({
    count: targets.length,
    limit: targets.length === 4 ? 4 : targets.length === 3 ? 3 : 2,
    planOnly: true,
    flows: targets
      .map((to, index) => ({
        from: "s" + index,
        to: "s" + to,
        trigger: index && mode === "hover" ? "hover" : "click",
        sourceLabel: labels[index],
      }))
      .reverse(),
    compile: async (payload, signal) => {
      const result = await compile(payload, signal);
      const first = payload.sectionName === "s0";
      if (!first && mode === "failed") throw Error("详情起稿中断");
      const section = createNode("frame", payload.artboardId);
      section.id = result.sectionNodeId;
      section.style.width = 390;
      section.style.height = 360;
      result.appliedOperations[0] = { type: "create", node: section };
      const buttons = [0, 1].map((index) => {
        const node = createNode("button", section.id);
        node.text = labels[Number(payload.sectionName.slice(1))];
        node.hidden =
          (index === 1 && (first || mode !== "duplicate")) ||
          (!first && mode === "hidden");
        node.style.y = 180 + index * 80;
        return node;
      });
      for (const node of buttons) {
        result.createdNodeIds.push(node.id);
        result.appliedOperations.push({ type: "create", node });
        result.nodeCount++;
      }
      return result;
    },
  });
}
test("the coordinator connects both validated click buttons together, even with a hidden duplicate", async () => {
  const f = await buttonCycle("click");
  const receipt = (await f.run())!;
  assert.match(receipt, /已按计划连接两个按钮/);
  assert.equal(f.executor.evaluateCompletionGate().allowStop, true);
  for (const button of f.executor.workingDocument.nodes.filter(
    (n) => n.type === "button",
  )) {
    const rules = nodeInteractions(button);
    if (button.hidden) assert.equal(rules.length, 0);
    else {
      const target = f.pages()[button.text === "查看详情" ? 1 : 0].artboardId;
      assert.deepEqual(rules[0].actions, [
        { kind: "navigate", target, transition: undefined },
      ]);
    }
  }
});
test("the museum and signup plans connect end to end even with unordered edges", async () => {
  for (const targets of [
    [1, 2, 0],
    [1, 2, 3, 0],
  ]) {
    const f = await buttonCycle("click", targets);
    const receipt = (await f.run())!;
    assert.match(receipt, /已按计划连接全部/);
    assert.equal(f.executor.evaluateCompletionGate().allowStop, true, receipt);
    const nodes = f.executor.workingDocument.nodes;
    for (const [index, to] of targets.entries()) {
      const source = f.pages()[index].artboardId;
      const section = nodes.find((n) => n.parentId === source)!;
      const button = nodes.find(
        (n) => n.type === "button" && n.parentId === section.id && !n.hidden,
      )!;
      assert.deepEqual(nodeInteractions(button)[0].actions, [
        {
          kind: "navigate",
          target: f.pages()[to].artboardId,
          transition: undefined,
        },
      ]);
    }
  }
});
test("two disconnected pairs and a cycle that skips a page get no automatic wiring", async () => {
  for (const targets of [
    [1, 0, 3, 2],
    [1, 0, 1],
    [1, 2, 1],
  ]) {
    const f = await buttonCycle("click", targets);
    const receipt = (await f.run())!;
    assert.doesNotMatch(receipt, /已按计划连接/);
    for (const button of f.executor.workingDocument.nodes.filter(
      (n) => n.type === "button",
    ))
      assert.equal(nodeInteractions(button).length, 0);
  }
});
test("no partial button wiring for other triggers, canceled pages or missing controls", async () => {
  for (const mode of ["hover", "failed", "hidden"] as const) {
    const f = await buttonCycle(mode);
    const receipt = (await f.run())!;
    assert.doesNotMatch(receipt, /已按计划连接两个按钮/);
    assert.equal(f.executor.evaluateCompletionGate().allowStop, false);
    for (const button of f.executor.workingDocument.nodes.filter(
      (n) => n.type === "button",
    ))
      assert.equal(nodeInteractions(button).length, 0);
  }
});
test("receipts identify the unique visible planned button on each page and leave ambiguous wiring to the coordinator", async () => {
  const f = await buttonCycle("duplicate");
  const receipt = (await f.run())!;
  const buttons = f.executor.workingDocument.nodes.filter(
    (n) => n.type === "button",
  );
  assert.equal(buttons.length, 4, receipt);
  for (const n of buttons)
    assert.equal(
      receipt.includes(n.id),
      !n.hidden && n.text === "查看详情",
      receipt,
    );
  assert.equal(f.executor.evaluateCompletionGate().allowStop, false);
});
test("a clipped page illustration keeps its path coordinate system during coordinator repairs", async () => {
  const path =
    "polygon(0px 58%, 40% 50%, 51% 63%, 32% 77%, 56% 100%, 34% 100%, 22% 78%, 46% 62%, 39% 53%, 0px 68%)";
  const f = await fixture({
    count: 2,
    planOnly: true,
    compile: async (payload, signal) => {
      const result = await compile(payload, signal);
      const node = createNode("rectangle", payload.artboardId);
      node.id = result.sectionNodeId;
      node.name = "海报公路";
      Object.assign(node.style, { width: 334, height: 254, clipPolygon: path });
      result.appliedOperations[0] = { type: "create", node };
      return result;
    },
  });
  await f.run();
  const roads = () =>
    f.executor.workingDocument.nodes.filter((n) => n.style.clipPolygon);
  assert.equal(roads().length, 2);
  const modify = (style: Record<string, unknown>) =>
    f.executor.executeTool(
      {
        id: crypto.randomUUID(),
        name: "mutate_nodes",
        arguments: JSON.stringify({
          edits: [
            { op: "update", id: roads()[1].id, patch: { name: "远处公路" } },
            { op: "update", id: roads()[0].id, style },
          ],
        }),
      },
      3,
      f.controller.signal,
    );
  for (const clipPolygon of [undefined, "url(http://invalid.test)"]) {
    const rejected = await modify({
      x: 0,
      y: 206,
      width: 150,
      height: 24,
      clipPolygon,
    });
    assert.equal(rejected.ok, false);
    assert.match(rejected.error!, /clipPolygon/);
    assert.equal(roads()[0].style.width, 334);
    assert.equal(roads()[1].name, "海报公路");
    assert.equal(f.executor.evaluateCompletionGate().allowStop, true);
  }
  assert.equal((await modify({ width: 167, height: 127 })).ok, true);
  const replacement = "polygon(0% 0%, 100% 5%, 80% 100%)";
  assert.equal(
    (await modify({ width: 150, height: 24, clipPolygon: replacement })).ok,
    true,
  );
  assert.equal(roads()[0].style.clipPolygon, replacement);
  assert.equal(roads()[0].style.height, 24);
  assert.equal(roads()[1].name, "远处公路");
});
test("all three or four fresh screens can start while the first is still waiting", async () => {
  for (const count of [3, 4] as const) {
    const primary = hold();
    const f = await fixture({
      planOnly: true,
      limit: count,
      count,
      cap: count + 1,
      stream: async (req, delta) => {
        const key = assigned(req);
        delta(
          '{"sections":[{"name":"' +
            key +
            '","html":"<main><h1>' +
            key +
            "</h1>",
        );
        if (key === "s0") await primary.wait;
        return draft(key);
      },
    });
    const running = f.run();
    try {
      await tick();
      assert.deepEqual(
        f.started,
        Array.from({ length: count }, (_, i) => "s" + i),
      );
      assert.equal(f.pages()[0].artboardId, f.ctx.selection);
      assert.equal(new Set(f.pages().map((s) => s.artboardId)).size, count);
      assert.equal(f.pages()[0].sectionsBuilt, 0);
      assert.ok(
        f
          .pages()
          .slice(1)
          .every((s) => s.status === "done"),
      );
      assert.equal(f.budget.remaining, 1);
      assert.ok(
        f.calls.every(
          (t) => JSON.parse(t).plan === "同题" && !JSON.parse(t).reference,
        ),
      );
    } finally {
      primary.release();
    }
    assert.match(
      (await running)!,
      count === 3 ? /三路绘制结果/ : /四路绘制结果/,
    );
    assert.ok(f.pages().every((s) => s.status === "done"));
    assert.equal(await f.run(), undefined);
    assert.equal(f.started.length, count);
  }
});
test("a fresh plan never launches a partial batch or supplants a reference under construction", async () => {
  for (const opts of [
    { count: 4, limit: 3 },
    { count: 4, limit: 4, cap: 4 },
    { count: 3, limit: 4, cap: 3 },
  ] as const) {
    const f = await fixture({ ...opts, planOnly: true });
    assert.equal(await f.run(), undefined);
    assert.deepEqual(f.started, []);
    assert.equal(f.executor.workingDocument.nodes.length, 1);
  }
  const inProgress = await fixture({ count: 4, limit: 4 });
  assert.equal(await inProgress.run(), undefined);
  assert.deepEqual(inProgress.started, []);
  const overlay = await fixture({ count: 3, limit: 3, planOnly: true });
  overlay.pages()[1].role = "overlay";
  assert.equal(await overlay.run(), undefined);
  assert.deepEqual(overlay.started, []);
});
test("drafting without a reference cannot consume the last request or extend an existing design", async () => {
  for (const opts of [{ count: 1 }, { count: 3 }, { count: 2, cap: 2 }]) {
    const f = await fixture({ ...opts, planOnly: true });
    assert.equal(await f.run(), undefined);
    assert.equal(f.started.length, 0);
  }
  const f = await fixture({ count: 2, planOnly: true });
  f.ctx.document.nodes.push(createNode("frame"));
  assert.equal(await f.run(), undefined);
  assert.equal(f.started.length, 0);
  const edited = await fixture({ count: 2 });
  assert.equal(await edited.run(), undefined);
  assert.equal(edited.started.length, 0);
});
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

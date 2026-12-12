import { test } from "node:test";
import assert from "node:assert/strict";
import { runManagedDelivery } from "../server/managed-delivery";
import type { DesignTaskPlan } from "../src/agent/harness/types";
const plan: DesignTaskPlan = {
  summary: "三页预约",
  flows: [],
  screens: [
    {
      key: "s",
      title: "时间选择",
      width: 390,
      height: 844,
      role: "primary",
      status: "pending",
      sectionsBuilt: 0,
      repairRounds: 0,
    },
  ],
  updatedAt: "2026-12-11",
};
test("managed CLI retries unfinished obligations in a new context, and stops when verified", async () => {
  const requests = [] as (string | undefined)[];
  let resumes = 0;
  await runManagedDelivery({
    signal: new AbortController().signal,
    invoke: async (next) => {
      requests.push(next);
      return { stoppedReason: "completed" };
    },
    inspect: () => ({
      plan,
      allowStop: requests.length === 2,
      reminderMessage: "缺少可点击的确认按钮",
    }),
    onContinue: () => resumes++,
  });
  assert.equal(requests.length, 2);
  assert.match(requests[1]!, /确认按钮/);
  assert.match(requests[1]!, /时间选择/);
  assert.equal(resumes, 1);
});
test("managed CLI stops charging for repetitive stalled or cancelled work", async () => {
  for (const [reason, expected] of [
    ["completed", 2],
    ["aborted", 1],
  ] as const) {
    let calls = 0;
    await runManagedDelivery({
      signal: new AbortController().signal,
      invoke: async () => {
        calls++;
        return { stoppedReason: reason };
      },
      inspect: () => ({
        plan,
        allowStop: false,
        reminderMessage: "仍缺少入口",
      }),
      onContinue: () => {},
    });
    assert.equal(calls, expected);
  }
});

test("a CLI closing without an artifact gets one fresh attempt to create a plan", async () => {
  const attempts: (string | undefined)[] = [];
  await runManagedDelivery({
    signal: new AbortController().signal,
    invoke: async (next) => {
      attempts.push(next);
      return { stoppedReason: "completed" };
    },
    inspect: () => ({
      allowStop: false,
      reminderMessage: "需求要求实际设计稿",
    }),
    onContinue: () => {},
  });
  assert.equal(attempts.length, 2);
  assert.match(attempts[1]!, /原需求/);
});

test("new wording or changes to plan labels do not authorize a stalled CLI to keep running", async () => {
  let calls = 0;
  await runManagedDelivery({
    signal: new AbortController().signal,
    invoke: async () => {
      calls++;
      return { stoppedReason: "completed" };
    },
    inspect: () => ({
      allowStop: false,
      plan: { ...plan, summary: "try " + calls },
      reminderMessage: "未完成的页面 " + calls,
    }),
    onContinue: () => {},
  });
  assert.equal(calls, 2);
});

test("free-text brief retains explicit screen count around dimensions and later sentences", async () => {
  const { requestedPages } =
    await import("../src/agent/harness/delivery-checkpoint");
  assert.equal(
    requestedPages("设计一个点单应用。做四张393×852页面，包含茶单与详情。"),
    4,
  );
  assert.equal(requestedPages("设计 393 × 852 页面"), 1);
  assert.equal(requestedPages("怎么设计四页点单应用？"), 0);
  for (const [prompt, pages] of [
    ["请画 4 页购买流程", 4],
    ["做六页购买流程", 6],
    ["设计十二页购买流程", 12],
    ["设计二十一屏购买流程", 21],
    ["设计一套移动电商界面。一共 4 页。", 4],
    ["如何设计四页购买流程？", 0],
    ["请解释怎么做 4 页，不要创建。", 0],
    ["请设计第十二页", 1],
    ["Design four screens", 4],
  ] as const)
    assert.equal(requestedPages(prompt), pages, prompt);
});

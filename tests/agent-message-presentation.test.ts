import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "./support/editor-server";
import type { DesignPlanScreen } from "../src/agent/harness/types";
import { DesignPlanBar } from "../src/editor/agent/DesignPlanBar";
import { DeliveryFilesCard } from "../src/editor/agent/DeliveryFilesCard";

function plan(busy: boolean, screen: Partial<DesignPlanScreen>) {
  return renderToStaticMarkup(
    createElement(DesignPlanBar, {
      busy,
      plan: {
        summary: "商品详情",
        updatedAt: "2026-12-19",
        flows: [],
        screens: [
          {
            key: "item",
            title: "商品详情",
            role: "primary",
            width: 390,
            height: 844,
            artboardId: "board",
            status: "in_progress",
            sectionsBuilt: 1,
            repairRounds: 0,
            ...screen,
          },
        ],
      },
      tasks: [
        {
          artboardId: "board",
          taskId: "job",
          lane: 2,
          title: "商品详情",
          phase: "preparing",
        },
      ],
      onFocusNode() {},
      async onStop() {},
    }),
  );
}

test("paused plans never present a stale worker as active or stoppable", () => {
  const running = plan(true, {});
  assert.match(running, /商品详情 · 正在起稿/);
  assert.match(running, /停止商品详情的并行起稿/);
  for (const status of ["in_progress", "qa_failed"] as const) {
    const paused = plan(false, { status });
    assert.match(paused, /页面进度 0\/1/);
    assert.match(paused, /商品详情 · 待继续/);
    assert.doesNotMatch(paused, /正在起稿|绘制中|返工中|停止商品详情/);
  }
});

test("the compact plan reflects real QA outcomes and keeps skipped review visible", () => {
  const failed = plan(false, { status: "done", qaPass: false });
  assert.match(failed, /<details[^>]+ open=""/);
  assert.match(failed, /页面进度 0\/1/);
  assert.match(failed, /商品详情 · 待复核/);
  const done = plan(false, {
    status: "done",
    qaPass: true,
    visualReview: "skipped",
  });
  assert.doesNotMatch(done, /<details[^>]+ open=""/);
  assert.match(done, /<summary>.*页面进度 1\/1.*1 页视觉未复核.*<\/summary>/s);
});

test("delivery keeps valid files downloadable and identifies the file that failed", () => {
  const card = renderToStaticMarkup(
    createElement(DeliveryFilesCard, {
      delivery: {
        revision: 3,
        files: [
          {
            kind: "editable_design",
            filename: "商品.forma",
            blob: new Blob(["test"]),
          },
          { kind: "react_project", filename: "商品.zip", error: "生成失败" },
        ],
      },
    }),
  );
  assert.match(card, /aria-label="下载可编辑设计稿"/);
  assert.doesNotMatch(card, /下载 React 工程|定位当前画板|试玩当前原型/);
  assert.match(card, /role="status".*React 工程未生成 · 生成失败/s);
});

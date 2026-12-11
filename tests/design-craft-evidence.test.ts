import assert from "node:assert/strict";
import test from "node:test";
import { createNode } from "../src/domain/document";
import { createStarter } from "../src/domain/seed";
import type { DesignTaskPlan } from "../src/agent/harness/types";
import { collectVisualEvidence } from "../src/agent/qa/visual-evidence";
import { runVisualDesignCritic } from "../src/agent/qa/visual-critic";

function sample() {
  const make = (
    type: Parameters<typeof createNode>[0],
    parentId: string | null,
    name: string,
  ) => ({ ...createNode(type, parentId), name });
  const detail = make("frame", null, "商品详情"),
    home = make("frame", null, "首页"),
    unrelated = make("frame", null, "另一活动");
  const illustration = make("frame", detail.id, "产品示意");
  const fill = {
    assetId: "img-" + "a".repeat(64),
    fit: "cover" as const,
    x: 50,
    y: 50,
    zoom: 1,
  };
  illustration.image = fill;
  illustration.style.width = 140;
  illustration.style.height = 120;
  const shared = make("frame", home.id, "首页主图");
  shared.image = fill;
  const copy = make("text", detail.id, "规格数量");
  copy.text = "4 种茶，各 2 袋";
  const hidden = make("frame", detail.id, "隐藏的方案");
  hidden.hidden = true;
  const secret = make("text", hidden.id, "不可见");
  secret.text = "不应发出的文案";
  const sibling = make("text", home.id, "活动概要");
  sibling.text = "相邻页面文案";
  const outside = make("frame", unrelated.id, "无关详情");
  outside.image = fill;
  const doc = {
    ...createStarter(),
    nodes: [
      detail,
      home,
      unrelated,
      illustration,
      shared,
      copy,
      hidden,
      secret,
      sibling,
      outside,
    ],
    images: {
      [fill.assetId]: {
        name: "四季茶包装",
        width: 240,
        height: 200,
        data: "绝不传输的字节",
      },
    },
  };
  const screens = [detail, home].map((board, i) => ({
    key: board.id,
    title: board.name,
    width: 390,
    height: 844,
    role: i === 0 ? ("detail" as const) : ("primary" as const),
    status: "in_progress" as const,
    artboardId: board.id,
    sectionsBuilt: 1,
    repairRounds: 0,
  }));
  const plan: DesignTaskPlan = {
    summary: "四季茶购买流程",
    flows: [],
    screens,
    updatedAt: "2026-12-11",
  };
  return { detail, doc, copy, plan };
}
test("the critic sees target copy, real node IDs and scoped cross-board reuse without images or unrelated copy", () => {
  const { doc, detail, copy, plan } = sample();
  const info = collectVisualEvidence(doc, detail.id, plan);
  assert.equal(info.role, "detail");
  assert.deepEqual(info.visibleCopy, [{ nodeId: copy.id, text: copy.text }]);
  assert.deepEqual(info.prominentImages[0].alsoOn, ["首页"]);
  assert.doesNotMatch(
    JSON.stringify(info),
    /绝不传输|不应发出|无关详情|相邻页面文案|隐藏的方案|另一活动/,
  );
  assert.deepEqual(
    collectVisualEvidence(doc, detail.id).prominentImages[0].alsoOn,
    [],
  );
});
test("invalid review or absence of a screenshot does not pass or fabricate a defect", async () => {
  const check = await runVisualDesignCritic({
    artboardId: "b",
    artboardName: "b",
    round: 1,
    signal: new AbortController().signal,
    userPrompt: "审图",
    screenshotDataUrl: "",
  });
  assert.equal(check.status, "skipped");
  assert.equal(check.pass, false);
  assert.equal(check.defects.length, 0);
});
test("review request includes the real section and the last defect as evidence; credentials or sibling copy never appear", async () => {
  const { doc, detail, copy, plan } = sample();
  let message = "";
  const result = await runVisualDesignCritic({
    artboardId: detail.id,
    artboardName: detail.name,
    round: 2,
    signal: new AbortController().signal,
    userPrompt: "设计详情",
    screenshotDataUrl: "data:image/png;base64,AAAA",
    document: doc,
    plan,
    previousDefects: [
      {
        severity: "p1",
        category: "visual_copy_alignment",
        sectionName: "产品示意",
        description: "外包装重复",
        action: "replace_section",
        fixInstruction: "画内容明细",
      },
    ],
    adapter: {
      async complete(req) {
        message = req.messages[1].text;
        return {
          structuredModeUsed: "prompt_json",
          text: JSON.stringify({
            scores: {
              visualCopyAlignment: 9,
              typographyCleanliness: 9,
              hierarchyWhitespace: 9,
              domainAuthenticity: 9,
              flowCompleteness: 9,
            },
            summary: "内容明细清楚",
            defects: [],
          }),
        };
      },
      async stream() {
        throw Error("unused");
      },
    },
  });
  assert.equal(result.status, "passed");
  assert.deepEqual(JSON.parse(message).boardEvidence.visibleCopy, [
    { nodeId: copy.id, text: copy.text },
  ]);
  assert.match(message, /外包装重复/);
  assert.doesNotMatch(message, /相邻页面文案|绝不传输|不应发出/);
});

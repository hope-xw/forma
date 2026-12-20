import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { build } from "esbuild";
import { chromium } from "playwright";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  estimateTextWidthPx,
  runDeterministicArtboardQa,
} from "../src/agent/qa/deterministic-qa";
import type { QaIssueCode } from "../src/agent/qa/types";
import { nodeCss, exportReact } from "../src/compiler/react";
import { transact } from "../src/domain/commands";
import {
  createNode,
  parseDocument,
  type DesignDocument,
  type DesignNode,
  type NodeStyle,
} from "../src/domain/document";
import { CanvasNode } from "../src/editor/CanvasNode";
import {
  formaPackageBlob,
  readNativeDocument,
} from "../src/infrastructure/native-document";
import type { compileHtmlDraftInBrowser } from "../src/infrastructure/html-forma-sandbox";

const empty: DesignDocument = {
  id: "shop",
  name: "年货商城",
  revision: 0,
  schemaVersion: 1,
  nodes: [],
  tokens: {},
};
declare const sandbox: {
  compileHtmlDraftInBrowser: typeof compileHtmlDraftInBrowser;
};

test("Chinese storefront labels survive HTML measurement, transactions, save/reopen and render on the canvas and in exported React at 61% and 65%", async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  try {
    const page = await browser.newPage();
    await page.route("http://127.0.0.1/", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><body></body>",
      }),
    );
    await page.goto("http://127.0.0.1/");
    const adapter = await build({
      entryPoints: ["src/infrastructure/html-forma-sandbox.ts"],
      bundle: true,
      write: false,
      format: "iife",
      globalName: "sandbox",
    });
    await page.addScriptTag({ content: adapter.outputFiles[0].text });
    const html = `<main class="flex flex-col">
      <header class="flex"><div data-forma-name="优惠列" class="flex flex-col items-start">
        <span>888元红包</span><span>年货礼盒</span><span>春节包邮</span>
      </div><div class="card flex flex-col items-start" data-forma-name="定宽卡片"><span>四字标题</span></div></header>
      <div class="relative" data-forma-name="分类" style="height:60px">
        <span class="absolute" style="left:3.4px;top:2px">食品生鲜</span>
        <span class="absolute" style="left:85px;top:2px">坚果零食</span>
      </div>
      <div class="flex items-start"><button style="padding:2px 6px;background:#ffe1bd;border-radius:12px">立减140</button>
        <span class="whitespace-nowrap">限时优惠</span>
        <span style="width:50.25px">定宽</span></div>
      <div class="flex" data-forma-name="限制行"><span style="width:198.75px">边界</span></div>
      <div class="flex"><span class="whitespace-nowrap grow">伸展</span></div>
      <button class="w-full" style="white-space:nowrap;padding:0;background:#eeeeee">通栏操作</button>
      <div class="flex"><button style="padding:1px 5px">透明按钮</button></div>
      <p class="line-clamp-2 leading-tight" style="width:68px">这段较长的介绍最多显示两行文字</p>
      <p class="line-clamp-1 leading-none">单行截断</p><p class="line-clamp-3 leading-snug">三行截断</p>
      <span class="truncate leading-normal">截断徽标</span><p class="whitespace-pre-wrap">保留  空格</p>
      </main>`;
    const draft = {
      name: "年货商城",
      width: 390,
      height: 500,
      html,
      css: ".card{width:64px} [data-forma-name=限制行]{width:200px}",
    };
    const compiled = await page.evaluate(
      ({ draft, baseDocument }) =>
        sandbox.compileHtmlDraftInBrowser(draft, { baseDocument }),
      { draft, baseDocument: empty },
    );
    const saved = transact(empty, compiled.transaction);
    const doc = await readNativeDocument(formaPackageBlob(saved));
    assert.deepEqual(
      doc,
      await readNativeDocument(new Blob([JSON.stringify(saved)])),
    );
    function named(value: string) {
      const node = doc.nodes.find((n) => n.text === value || n.name === value);
      assert.ok(node, value);
      return node;
    }
    const labels = [
      "888元红包",
      "年货礼盒",
      "春节包邮",
      "食品生鲜",
      "坚果零食",
      "立减140",
      "限时优惠",
    ];
    for (const label of labels) {
      const n = named(label);
      assert.equal(n.style.widthMode, "hug", label);
      assert.equal(nodeCss(n, doc).whiteSpace, "nowrap", label);
    }
    assert.equal(named("食品生鲜").style.absolutePosition, true);
    assert.equal(named("坚果零食").style.absolutePosition, true);
    assert.equal(named("分类").style.layout, "free");
    assert.equal(named("优惠列").style.widthMode, "hug");
    assert.equal(named("定宽卡片").style.widthMode, "fixed");
    assert.equal(named("定宽卡片").style.width, 64);
    assert.equal(named("定宽").style.width, 53);
    assert.equal(named("边界").style.width, 200);
    assert.equal(named("伸展").style.widthMode, "fill");
    assert.equal(named("限时优惠").style.textWrap, "nowrap");
    assert.match(
      named("限时优惠").style.fontFamily ?? "",
      /Inter.*PingFang SC/,
    );
    const pill = named("立减140");
    assert.equal(pill.type, "button");
    assert.deepEqual(pill.style.insets, {
      top: 2,
      right: 6,
      bottom: 2,
      left: 6,
    });
    assert.equal(nodeCss(pill, doc).padding, "2px 6px 2px 6px");
    const full = named("通栏操作");
    assert.equal(full.style.widthMode, "fill");
    assert.equal(full.style.textWrap, "nowrap");
    assert.equal(nodeCss(full, doc).padding, "0px 0px 0px 0px");
    assert.equal(named("透明按钮").type, "button");
    assert.equal(nodeCss(named("透明按钮"), doc).padding, "1px 5px 1px 5px");
    const clamped = named("这段较长的介绍最多显示两行文字");
    assert.equal(clamped.style.maxLines, 2);
    assert.equal(clamped.style.lineHeight, 20);
    assert.equal(nodeCss(clamped, doc).whiteSpace, "pre-wrap");
    assert.equal(named("单行截断").style.maxLines, 1);
    assert.equal(named("单行截断").style.lineHeight, 16);
    assert.equal(named("三行截断").style.maxLines, 3);
    assert.equal(named("三行截断").style.lineHeight, 22);
    assert.equal(named("截断徽标").style.lineHeight, 24);
    assert.equal(named("截断徽标").style.textWrap, "nowrap");
    assert.equal(named("保留  空格").text, "保留  空格");

    const root = doc.nodes.find((n) => !n.parentId)!;
    const report = runDeterministicArtboardQa(doc, root.id);
    assert.deepEqual(
      report.issues.filter(
        (i) =>
          labels.includes(i.nodeName) &&
          (i.code === "orphan_wrap_risk" || i.code === "text_overflow_clip"),
      ),
      [],
    );
    const canvas = renderToStaticMarkup(
      createElement(CanvasNode, {
        node: root,
        document: doc,
        selection: [],
        editing: null,
      }),
    );
    await page.setContent('<main id="world">' + canvas + "</main>");
    await page.addStyleTag({
      content: await readFile("src/editor/styles.css", "utf8"),
    });
    const checkedLabels = [...labels, "通栏操作"];
    const ids = checkedLabels.map((label) => named(label).id);
    async function measure(selector: "data-node-id" | "data-design-id") {
      for (const zoom of [0.61, 0.65]) {
        const rows = await page.evaluate(
          ({ zoom, ids, selector }) => {
            const world = document.getElementById("world")!;
            world.style.transformOrigin = "top left";
            world.style.transform = "scale(" + zoom + ")";
            return ids.map((id) => {
              const layer = document.querySelector<HTMLElement>(
                `[${selector}="${id}"]`,
              )!;
              const walk = document.createTreeWalker(
                layer,
                NodeFilter.SHOW_TEXT,
              );
              const text = walk.nextNode()!;
              const range = document.createRange();
              range.selectNodeContents(text);
              const bounds = range.getBoundingClientRect();
              const box = layer.getBoundingClientRect();
              return {
                lines: new Set([...range.getClientRects()].map((r) => r.top))
                  .size,
                fits:
                  bounds.left >= box.left - 1 && bounds.right <= box.right + 1,
              };
            });
          },
          { zoom, ids, selector },
        );
        const [button, parent] = await Promise.all(
          [full.id, full.parentId].map((id) =>
            page.locator(`[${selector}="${id}"]`).boundingBox(),
          ),
        );
        assert.ok(button && parent);
        assert.ok(
          Math.abs(button.width - parent.width) < 1,
          `${selector} full-width CTA at ${zoom}: ${button.width}/${parent.width}`,
        );
        rows.forEach((row, i) =>
          assert.deepEqual(
            row,
            { lines: 1, fits: true },
            `${selector} ${zoom} ${checkedLabels[i]}`,
          ),
        );
      }
    }
    await measure("data-node-id");
    await page.setContent('<div id="world"></div>');
    const app = await build({
      stdin: {
        contents:
          exportReact(doc) +
          '\nimport {createRoot} from "react-dom/client"; createRoot(document.getElementById("world")).render(<DesignPage/>);',
        loader: "tsx",
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      format: "iife",
      jsx: "automatic",
    });
    await page.addScriptTag({ content: app.outputFiles[0].text });
    await page.locator("[data-design-id]").first().waitFor();
    await measure("data-design-id");
  } finally {
    await browser.close();
  }
});

test("optional wrapping preserves legacy documents and manual button padding, newlines and line clamps", () => {
  const button = createNode("button");
  const old = { ...empty, nodes: [button] };
  assert.deepEqual(parseDocument(JSON.parse(JSON.stringify(old))), old);
  assert.equal(button.style.textWrap, undefined);
  assert.equal(nodeCss(button, old).padding, 8);
  button.style.padding = 16;
  assert.equal(nodeCss(button, old).padding, 8);
  button.style.insets = { top: 0, right: 0, bottom: 0, left: 0 };
  assert.equal(nodeCss(button, old).padding, "0px 0px 0px 0px");
  button.style.widthMode = "hug";
  button.text = "上\n下";
  assert.equal(nodeCss(button, old).whiteSpace, "pre-wrap");
  button.text = "上";
  button.style.maxLines = 1;
  assert.equal(nodeCss(button, old).whiteSpace, "pre-wrap");
  assert.equal(nodeCss(button, old).overflowWrap, "break-word");
  button.style.textWrap = "wrap";
  assert.equal(parseDocument(old).nodes[0].style.textWrap, "wrap");
  const bad = { ...button, style: { ...button.style, textWrap: "invalid" } };
  assert.throws(() => parseDocument({ ...old, nodes: [bad] }));
});

function layer(
  id: string,
  type: DesignNode["type"],
  parentId: string | null,
  style: Partial<NodeStyle> = {},
  text = "",
): DesignNode {
  const n = createNode(type, parentId);
  return {
    ...n,
    id,
    name: id,
    text,
    style: {
      ...n.style,
      x: 0,
      y: 0,
      width: 100,
      height: 40,
      padding: 0,
      ...style,
    },
  };
}
const board = (style: Partial<NodeStyle> = {}) =>
  layer("board", "frame", null, {
    width: 400,
    height: 400,
    fill: "#ffffff",
    ...style,
  });
const qa = (...nodes: DesignNode[]) =>
  runDeterministicArtboardQa({ ...empty, nodes }, "board");
const codes = (report: ReturnType<typeof qa>, code: QaIssueCode) =>
  report.issues.filter((i) => i.code === code);
const image = (assetId: string) => ({
  assetId,
  fit: "cover" as const,
  x: 50,
  y: 50,
  zoom: 1,
});

test("missing, hidden and empty boards block; hidden subtrees do not participate in the gate", () => {
  const hidden = { ...layer("hidden", "frame", "board"), hidden: true };
  const label = layer("bad", "text", "hidden", {}, "TODO");
  for (const result of [
    qa(),
    qa(board()),
    qa(board(), hidden, label),
    qa({ ...board(), hidden: true }, label),
  ]) {
    assert.equal(result.pass, false);
    assert.equal(result.metrics.totalNodes, 0);
    assert.deepEqual(
      result.issues.map((i) => i.code),
      ["empty_artboard"],
    );
  }
});

test("coverage uses clipped content bounds in artboard coordinates and excludes backgrounds and transparent wrappers", () => {
  const root = board({ x: 2400, y: 3200 });
  const wrapper = layer("wrapper", "frame", "board", {
    width: 400,
    height: 400,
    fillOpacity: 0,
  });
  const bg = {
    ...layer("背景", "rectangle", "wrapper", { width: 400, height: 400 }),
    image: image("back"),
  };
  const box = layer("card", "frame", "wrapper", {
    x: 316,
    y: 300,
    width: 120,
    height: 80,
  });
  const spacer = layer("spacer", "rectangle", "wrapper", {
    width: 300,
    height: 300,
    fillOpacity: 0,
  });
  const report = qa(root, wrapper, bg, box, spacer);
  assert.equal(report.metrics.coverageRatio, (84 * 80) / (400 * 400));
  assert.equal(codes(report, "underfilled_artboard")[0].severity, "p0");
  assert.equal(
    codes(
      qa(board({ width: 199 }), { ...box, parentId: "board" }),
      "underfilled_artboard",
    ).length,
    0,
  );
});

test("orphan risk uses CJK, Latin, digit, tracking and weight estimates and button content width", () => {
  assert.equal(estimateTextWidthPx("食品", 10), 20.4);
  assert.ok(
    Math.abs(estimateTextWidthPx("A1", 10, 700, 1) - (11.8 * 1.06 + 1)) <
      0.00001,
  );
  const estimate = estimateTextWidthPx("立减140", 16);
  const pill = layer(
    "pill",
    "button",
    "board",
    {
      widthMode: "fixed",
      width: estimate + 12,
      height: 24,
      lineHeight: 20,
      insets: { top: 2, right: 6, bottom: 2, left: 6 },
    },
    "立减140",
  );
  assert.equal(codes(qa(board(), pill), "orphan_wrap_risk")[0].severity, "p0");
  const safe = (style: Partial<NodeStyle>, text = pill.text) =>
    qa(board(), { ...pill, text, style: { ...pill.style, ...style } });
  assert.equal(
    codes(safe({ width: estimate + 15 }), "orphan_wrap_risk").length,
    0,
  );
  for (const style of [
    { textWrap: "nowrap" },
    { widthMode: "hug" },
    { maxLines: 1 },
  ] as const)
    assert.equal(codes(safe(style), "orphan_wrap_risk").length, 0);
  assert.equal(codes(safe({}, "立减\n140"), "orphan_wrap_risk").length, 0);
  const wide = layer(
    "wide",
    "text",
    "board",
    {
      width: estimateTextWidthPx("年货礼盒", 24) + 1.8,
      widthMode: "fixed",
      lineHeight: 20,
      height: 40,
      fontSize: 24,
    },
    "年货礼盒",
  );
  assert.equal(codes(qa(board(), wide), "orphan_wrap_risk").length, 1);
});

test("fixed height and clipped text detect excess rendered lines, including explicit breaks; clamps and nowrap suppress soft wrapping", () => {
  const p = layer(
    "copy",
    "text",
    "board",
    { width: 35, height: 21, lineHeight: 20, heightMode: "fixed" },
    "年货礼盒",
  );
  assert.equal(codes(qa(board(), p), "text_overflow_clip").length, 1);
  p.style.heightMode = "hug";
  assert.equal(codes(qa(board(), p), "text_overflow_clip").length, 0);
  p.style.clipContent = true;
  assert.equal(codes(qa(board(), p), "text_overflow_clip").length, 1);
  p.style.textWrap = "nowrap";
  assert.equal(codes(qa(board(), p), "text_overflow_clip").length, 0);
  delete p.style.textWrap;
  p.text = "年\n货";
  assert.equal(codes(qa(board(), p), "text_overflow_clip").length, 1);
  p.style.maxLines = 1;
  assert.equal(codes(qa(board(), p), "text_overflow_clip").length, 0);
});

test("clipping checks bottom and right beyond 6px, including absolute content; excludes decorative bleeds and scroll frames", () => {
  const root = board({ width: 100, height: 100, clipContent: true });
  const label = layer(
    "caption",
    "text",
    "board",
    { x: 17, y: 0, width: 90, height: 20, absolutePosition: true },
    "限时",
  );
  const footer = layer(
    "footer",
    "button",
    "board",
    { y: 87, height: 20 },
    "查看",
  );
  const bleed = {
    ...layer("bleed", "rectangle", "board", {
      x: -10,
      y: -10,
      width: 130,
      height: 130,
    }),
    image: image("photo"),
  };
  const circle = layer("circle", "ellipse", "board", {
    x: 95,
    width: 30,
    absolutePosition: true,
  });
  assert.deepEqual(
    codes(qa(root, label, footer, bleed, circle), "card_bottom_clip").map(
      (i) => i.nodeId,
    ),
    ["caption", "footer"],
  );
  label.style.x = 16;
  assert.equal(codes(qa(root, label), "card_bottom_clip").length, 0);
  root.interaction = { scroll: "vertical" };
  assert.equal(codes(qa(root, label, footer), "card_bottom_clip").length, 0);
});

test("masked poster mountains may bleed but cropped content and actions still block delivery", () => {
  const root = board();
  const poster = layer("山间来信", "frame", root.id, {
    width: 342,
    height: 332,
    clipContent: true,
  });
  const peak = layer("主峰", "frame", poster.id, {
    x: 0,
    y: 110,
    width: 342,
    height: 242,
    absolutePosition: true,
    clipPolygon:
      "polygon(0px 165.24px, 150px 0px, 342px 135px, 342px 100%, 0px 100%)",
  });
  const clipped = (node: DesignNode, ...extra: DesignNode[]) =>
    codes(qa(root, poster, node, ...extra), "card_bottom_clip").map(
      (i) => i.nodeId,
    );
  assert.deepEqual(clipped(peak), []);
  const rotated = layer("左侧远山", "frame", poster.id, {
    width: 220,
    height: 220,
    x: 38,
    y: 178,
    fill: "#526f59",
    absolutePosition: true,
    rotation: 45,
    stackIndex: 1,
  });
  assert.deepEqual(clipped(rotated), []);
  assert.deepEqual(
    clipped(rotated, layer("时间", "text", rotated.id, {}, "14:00")),
    [rotated.id],
  );
  for (const n of [
    { ...peak, type: "button" as const, text: "预约参观" },
    { ...peak, type: "text" as const, text: "预约参观" },
    {
      ...peak,
      interaction: {
        actions: [{ kind: "navigate" as const, target: root.id }],
      },
    },
    { ...peak, image: image("museum") },
    { ...peak, style: { ...peak.style, y: 350 } },
    { ...peak, style: { ...peak.style, clipPolygon: undefined } },
    { ...peak, style: { ...peak.style, absolutePosition: false } },
  ])
    assert.deepEqual(clipped(n), [peak.id]);
  assert.deepEqual(
    clipped(peak, layer("标题", "text", peak.id, {}, "山间来信")),
    [peak.id],
  );
});

test("free sibling overlap uses intersection over the smaller area, with strict cutoff and overlay exclusions", () => {
  const a = layer("A", "text", "board", { width: 100, height: 24 }, "A");
  const b = layer(
    "B",
    "button",
    "board",
    { x: 74, width: 100, height: 24 },
    "B",
  );
  assert.equal(codes(qa(board(), a, b), "sibling_overlap").length, 1);
  assert.equal(
    codes(qa(board({ layout: "row" }), a, b), "sibling_overlap").length,
    0,
  );
  b.style.x = 75;
  assert.equal(codes(qa(board(), a, b), "sibling_overlap").length, 0);
  b.style.x = 0;
  b.style.absolutePosition = true;
  const scrim = layer("背景蒙版", "frame", "board", {
    width: 400,
    height: 400,
  });
  assert.equal(codes(qa(board(), a, b, scrim), "sibling_overlap").length, 0);
});

test("asset reuse groups visible nodes per board; pairs warn only for product/hero artwork, triples block", () => {
  const pics = [1, 2, 3].map((i) => ({
    ...layer("商品" + i, "rectangle", "board", { x: 100 * (i - 1) }),
    image: image("shared"),
  }));
  assert.equal(
    codes(qa(board(), ...pics), "duplicate_asset")[0].severity,
    "p0",
  );
  const pair = qa(board(), pics[0], pics[1], { ...pics[2], hidden: true });
  assert.equal(codes(pair, "duplicate_asset")[0].severity, "p1");
  assert.equal(pair.metrics.uniqueAssets, 1);
  assert.equal(pair.metrics.imageNodes, 2);
  assert.equal(
    codes(
      qa(board(), pics[0], { ...pics[1], name: "买家头像" }),
      "duplicate_asset",
    ).length,
    0,
  );
});

test("unresolved asset IDs and placeholder copy block and report an actionable node; layout warnings remain contextual", () => {
  const copy = ["Lorem ipsum", "TBD", "todo", "占位文案", "图片加载中"].map(
    (t, i) => layer("t" + i, "text", "board", { y: i * 40 }, t),
  );
  const img = {
    ...layer("pending", "rectangle", "board", { y: 220 }),
    image: image("pending"),
  };
  const report = runDeterministicArtboardQa(
    { ...empty, nodes: [board(), ...copy, img] },
    "board",
    {
      placeholderAssetIds: new Set(["pending"]),
      layoutWarnings: ["检查图片区块"],
    },
  );
  assert.equal(codes(report, "unresolved_placeholder").length, 6);
  assert.ok(
    report.issues.every((i) => i.nodeName && i.message && i.suggestedFix),
  );
  assert.match(report.summary, /检查图片区块/);
});

test("both prototype rule lists and conditional branches resolve targets across all pages", () => {
  const source = layer("go", "button", "board", {}, "详情");
  source.interaction = {
    actions: [{ kind: "navigate", target: "detail" }],
    otherwise: [
      { kind: "overlay", target: "missing-panel", position: "bottom" },
    ],
  };
  source.interactions = [
    { actions: [{ kind: "navigate", target: "missing-page" }] },
  ];
  const detail = layer("detail", "frame", null);
  const doc: DesignDocument = {
    ...empty,
    nodes: [board(), source],
    activePage: "p1",
    pages: [
      { id: "p1", name: "商品" },
      { id: "p2", name: "详情", nodes: [detail] },
    ],
  };
  const issues = codes(
    runDeterministicArtboardQa(doc, "board"),
    "broken_prototype_link",
  );
  assert.equal(issues.length, 2);
  assert.ok(issues.every((i) => i.nodeId === "go" && i.severity === "p0"));
  assert.equal(
    codes(runDeterministicArtboardQa(doc, "detail"), "empty_artboard").length,
    1,
  );
});

test("contrast uses the nearest solid background, body and large-text thresholds and skips photographic backdrops", () => {
  const card = layer("card", "frame", "board", { fill: "#ffffff" });
  const label = layer(
    "label",
    "text",
    "card",
    { color: "#888888", fontSize: 16 },
    "详情",
  );
  const root = board({ fill: "#000000" });
  assert.equal(codes(qa(root, card, label), "low_contrast")[0].severity, "p1");
  label.style.fontSize = 18;
  assert.equal(codes(qa(root, card, label), "low_contrast").length, 0);
  label.style.fontSize = 14;
  label.style.fontWeight = 700;
  assert.equal(codes(qa(root, card, label), "low_contrast").length, 0);
  label.style.fontWeight = 400;
  card.image = image("photo");
  assert.equal(codes(qa(root, card, label), "low_contrast").length, 0);
});

test("token binding needs three tokens and six eligible layers; a clean artboard passes with deterministic metrics", () => {
  const tokens = Object.fromEntries(
    ["ink", "brand", "accent"].map((id) => [
      id,
      { name: id, value: "#141414" },
    ]),
  );
  const labels = Array.from({ length: 6 }, (_, i) =>
    layer(
      "label" + i,
      "text",
      "board",
      {
        x: 24,
        y: 24 + i * 48,
        width: 320,
        height: 36,
        widthMode: "hug",
        color: "#141414",
        lineHeight: 24,
      },
      "分类" + i,
    ),
  );
  function report() {
    return runDeterministicArtboardQa(
      parseDocument({ ...empty, tokens, nodes: [board(), ...labels] }),
      "board",
    );
  }
  const unbound = report();
  assert.equal(unbound.pass, true);
  assert.equal(codes(unbound, "low_token_binding")[0].severity, "p1");
  labels[0].fillToken = "ink";
  const clean = report();
  assert.equal(clean.pass, true);
  assert.equal(clean.p0Count, 0);
  assert.deepEqual(clean.issues, []);
  assert.equal(clean.metrics.totalNodes, 6);
  assert.equal(clean.metrics.textNodes, 6);
  assert.equal(clean.metrics.tokenBoundRatio, 1 / 6);
  assert.deepEqual(report(), clean);
});

test("legacy Forma examples survive JSON and native package reopen", async () => {
  for (const name of ["aura-showcase", "mobile-studio"]) {
    const json = await readFile(`public/examples/${name}.forma.json`, "utf8");
    const legacy = await readNativeDocument(new Blob([json]));
    const reopened = await readNativeDocument(
      formaPackageBlob(legacy, { includePreview: false }),
    );
    assert.deepEqual(reopened, legacy, name);
    assert.ok(reopened.nodes.every((n) => n.style.textWrap === undefined));
  }
});

test("clipping follows auto-layout placements for appended sections with identical stored origins", () => {
  const root = board({
    width: 100,
    height: 100,
    layout: "column",
    clipContent: true,
  });
  const header = layer("head", "frame", "board", { height: 70, width: 100 });
  const footer = layer("foot", "frame", "board", { height: 55, width: 100 });
  assert.equal(footer.style.y, 0);
  assert.deepEqual(
    codes(qa(root, header, footer), "card_bottom_clip").map((i) => i.nodeId),
    ["foot"],
  );
});

test("near-threshold contrast is compared before rounding for display", () => {
  const label = layer(
    "label",
    "text",
    "board",
    { color: "#5d7c82", fontSize: 16 },
    "详情",
  );
  assert.equal(codes(qa(board(), label), "low_contrast").length, 1);
});

test("a legacy button uses 16px horizontal padding in L1 regardless of style.padding", () => {
  const text = "查看商品";
  const btn = layer(
    "cta",
    "button",
    "board",
    {
      widthMode: "fixed",
      width: estimateTextWidthPx(text, 16) + 22,
      fontSize: 16,
      fontWeight: 400,
      padding: 14,
      height: 50,
    },
    text,
  );
  assert.equal(nodeCss(btn, { ...empty, nodes: [board(), btn] }).padding, 8);
  assert.equal(codes(qa(board(), btn), "orphan_wrap_risk").length, 0);
  btn.style.insets = { left: 14, right: 14, top: 0, bottom: 0 };
  assert.equal(codes(qa(board(), btn), "orphan_wrap_risk").length, 1);
});

test("six empty frames and distant painted boxes cannot disguise an underfilled artboard", () => {
  const frames = Array.from({ length: 6 }, (_, i) =>
    layer("blank" + i, "frame", "board", {
      x: i * 20,
      width: 200,
      height: 200,
      fillOpacity: 0,
      strokeWidth: 1,
      strokeOpacity: 0,
    }),
  );
  const before = qa(board(), ...frames);
  assert.equal(before.metrics.coverageRatio, 0);
  assert.equal(codes(before, "underfilled_artboard").length, 1);
  const a = layer("top", "rectangle", "board", {
    x: 0,
    y: 0,
    width: 20,
    height: 20,
  });
  const b = layer("bottom", "rectangle", "board", {
    x: 380,
    y: 380,
    width: 20,
    height: 20,
  });
  assert.equal(
    qa(board(), ...frames, a, b).metrics.coverageRatio,
    800 / 160000,
  );
});

// Run from the repository root. Start the local production preview first.
// FORMA_URL=http://127.0.0.1:5327 node docs/evidence/2026-12-19/interface-review/geometry/replay.mjs
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { unzipSync } from "fflate";
import { tsImport } from "tsx/esm/api";
import { resolve } from "node:path";
const origin = new URL(process.env.FORMA_URL || "http://127.0.0.1:5327");
if (!["localhost", "127.0.0.1"].includes(origin.hostname))
  throw Error("Use a local preview");
const root = resolve(
  process.env.GEOMETRY_OUTPUT || "output/interface-review/geometry",
);
await mkdir(root, { recursive: true });
const sample = JSON.parse(
  await readFile(
    new URL("../../inspector/inspector.forma.json", import.meta.url),
  ),
);
const { createNode, parseDocument } = await tsImport(
  "../../../../../src/domain/document.ts",
  import.meta.url,
);
function fixture() {
  const nodes = [];
  const add = (
    id,
    type,
    parentId,
    x,
    y,
    width,
    height,
    style = {},
    patch = {},
  ) => {
    const n = createNode(type, parentId);
    Object.assign(n, { id, name: id }, patch);
    Object.assign(n.style, { x, y, width, height, radius: 0, ...style });
    nodes.push(n);
  };
  add(
    "board",
    "frame",
    null,
    80,
    80,
    393,
    852,
    { clipContent: true },
    { name: "iPhone 16" },
  );
  add("a", "rectangle", "board", 20, 20, 80, 40, { fill: "#2161cc" });
  add("b", "ellipse", "board", 140, 120, 80, 40, { fill: "#8531cc" });
  add("c", "rectangle", "board", 200, 255, 80, 40, { fill: "#ee7830" });
  add("d", "rectangle", "board", 20, 120, 80, 40);
  add("e", "rectangle", "board", 140, 20, 80, 40);
  add("copy", "rectangle", "board", 40, 35, 70, 42, { fill: "#d7e0fa" });
  add(
    "photo",
    "rectangle",
    "board",
    50,
    55,
    100,
    80,
    {},
    { image: sample.nodes.find((n) => n.image).image },
  );
  add("over", "rectangle", "board", 60, 70, 110, 80);
  add("flow", "frame", null, 560, 80, 460, 240, {
    layout: "row",
    padding: 16,
    gap: 12,
  });
  add("x", "rectangle", "flow", 0, 0, 60, 32);
  add("y", "rectangle", "flow", 0, 0, 60, 32);
  add("grid", "frame", null, 560, 400, 480, 360, {
    layout: "grid",
    columns: 2,
  });
  add("g", "rectangle", "grid", 0, 0, 80, 40);
  add("h", "rectangle", "grid", 0, 0, 80, 40);
  add("slice", "slice", null, 80, 80, 180, 120, {}, { name: "图标/检查" });
  add(
    "compound",
    "group",
    null,
    80,
    1000,
    120,
    120,
    {},
    { booleanOperation: "compound" },
  );
  add("operand", "rectangle", "compound", 0, 0, 80, 80);
  add("other", "ellipse", "compound", 40, 20, 80, 80);
  const designSystem = {
    collections: {
      m: {
        id: "m",
        name: "布局",
        defaultModeId: "desktop",
        modes: [
          { id: "desktop", name: "桌面" },
          { id: "compact", name: "紧凑" },
        ],
      },
    },
    variables: Object.fromEntries(
      [
        ["width", "卡片宽", 132, 96],
        ["gap", "小间距", 16, 8],
      ].map(([id, name, desktop, compact]) => [
        id,
        {
          id,
          name,
          type: "number",
          collectionId: "m",
          values: { desktop, compact },
        },
      ]),
    ),
    styles: {},
    activeModes: {},
  };
  return parseDocument({
    schemaVersion: 1,
    id: "demo",
    revision: 0,
    name: "属性栏审阅",
    tokens: {},
    nodes,
    designSystem,
    images: sample.images,
  });
}
const doc = fixture();
const reviews = [];
const section = (key, name, run, narrow = false) =>
  reviews.push({ key, name, run, narrow });
async function execute({ key, name, run, narrow }) {
  const p = await browser.newPage({
    viewport: { width: narrow ? 1180 : 1400, height: narrow ? 548 : 980 },
    colorScheme: narrow ? "dark" : "light",
    acceptDownloads: true,
  });
  p.setDefaultTimeout(4800);
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin.origin
      ? r.continue()
      : r.abort(),
  );
  const app = p.locator(".app:visible"),
    panel = app.locator(".right-panel");
  const cases = [];
  const btn = (n, scope = panel) =>
    scope.getByRole("button", { name: n, exact: true });
  const button = (n) => btn(n, p);
  const field = (n, scope = panel) => scope.getByLabel(n, { exact: true });
  const val = (n) => field(n).inputValue();
  const node = (id) =>
    app.locator('.canvas-stage [data-node-id="' + id + '"]').first();
  const row = (id) => app.locator('[data-layer-id="' + id + '"] .layer-main');
  const select = async (...ids) => {
    for (const [i, id] of ids.entries()) {
      if (!(await row(id).count())) {
        const parent = doc.nodes.find((n) => n.id === id)?.parentId;
        if (parent)
          await app
            .locator('[data-layer-id="' + parent + '"] .tree-toggle')
            .click();
      }
      await row(id).click({ modifiers: i ? ["ControlOrMeta"] : [] });
    }
  };
  const settle = () =>
    p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const edit = async (n, v, k = "Enter", scope = panel) => {
    const t = field(n, scope);
    await t.fill(String(v));
    await t.press(k);
  };
  const display = async (n) =>
    field(n).evaluate((el) => el.selectedOptions[0]?.text || el.value);
  const undo = () => button("撤销").click();
  const values = async (...ns) =>
    (await Promise.all(ns.map((n) => val(n)))).join(" / ");
  const css = async (id, ...props) =>
    node(id).evaluate(
      (el, keys) => keys.map((k) => getComputedStyle(el)[k]).join(" / "),
      props,
    );
  const open = async (q) => {
    const el = panel.locator(q);
    if (!(await el.evaluate((a) => a.open)))
      await el.locator("summary").click();
  };
  const shot = async (id, scope = panel) => {
    await p.mouse.move(430, 100);
    await settle();
    const file = key + "-" + id + ".png";
    await scope.screenshot({
      path: resolve(root, file),
      animations: "disabled",
    });
    return file;
  };
  const log = (control, action, observed, status = "通过", shot) => {
    cases.push({
      group: name,
      control,
      action,
      observed,
      status,
      ...(shot ? { shot } : {}),
    });
  };
  const check = (control, action, observed, ok, shot) =>
    log(control, action, observed, ok ? "通过" : "问题", shot);
  const input = async (n, v, k = "Enter") => {
    await edit(n, v, k);
    const seen = await val(n);
    check(
      n,
      "输入 " + (v === "" ? "空值" : v) + "，按 " + k,
      "提交后字段为 " + (seen || "空"),
      seen === String(v),
    );
  };
  const option = async (n, v) => {
    const t = field(n);
    const label = await t.evaluate(
      (x, v) => Array.from(x.options).find((o) => o.value === v)?.text,
      v,
    );
    await t.selectOption(v);
    const shown = await display(n);
    check(
      n,
      "选择「" + label + "」",
      "当前显示「" + shown + "」",
      (await val(n)) === v,
    );
  };
  const summary = async (selector, title) => {
    await open(selector);
    log(
      title,
      "点击展开",
      "已显示 " +
        (await panel
          .locator(selector)
          .locator("input:visible,button:visible,select:visible")
          .count()) +
        " 个输入、选择或按钮控件",
    );
  };
  const toggle = async (n) => {
    const t = field(n),
      was = await t.isChecked();
    await t.click();
    check(
      n,
      "点击复选框",
      (await t.isChecked()) ? "已勾选" : "已取消勾选",
      (await t.isChecked()) !== was,
    );
  };
  const attr = async (n, key = "aria-pressed") => btn(n).getAttribute(key);
  const diagnostics = [];
  p.on("pageerror", (e) => diagnostics.push(e.message));
  try {
    await p.goto(new URL("?editor=1", origin).href);
    await app.locator('[data-testid="design-file-input"]').setInputFiles(
      {
        name: "review.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      },
      { timeout: 16000 },
    );
    await row("board").waitFor({ timeout: 10000 });
    if (!narrow && (await app.getAttribute("data-theme")) !== "light")
      await button("切换浅色主题").click();
    if (narrow) {
      if ((await app.getAttribute("data-theme")) !== "dark")
        await button("切换深色主题").click();
      await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    }
    await run({
      p,
      app,
      panel,
      btn,
      button,
      field,
      val,
      node,
      row,
      select,
      settle,
      edit,
      display,
      undo,
      values,
      css,
      open,
      shot,
      log,
      check,
      input,
      option,
      summary,
      toggle,
      attr,
    });
  } catch (e) {
    diagnostics.push(String(e.stack));
    await p
      .screenshot({ path: resolve(root, key + "-error.png") })
      .catch(() => {});
  } finally {
    if (diagnostics.length) process.exitCode = 1;
    const data = {
      key,
      version: browser.version(),
      cases,
      diagnostics,
      screen: await panel.ariaSnapshot({ timeout: 1200 }).catch(() => ""),
    };
    await writeFile(
      resolve(root, key + ".json"),
      JSON.stringify(data, null, 2),
    );
    console.log(
      key,
      cases.length,
      diagnostics.length ? diagnostics.join(" ").slice(0, 500) : "ok",
    );
    await p.close();
  }
}

section(
  "name",
  "对象页头",
  async ({
    p,
    app,
    btn,
    button,
    select,
    field,
    val,
    edit,
    input,
    attr,
    check,
    log,
    shot,
    undo,
    settle,
    panel,
  }) => {
    await select("board");
    await input("名称", "设计规范 / 画板");
    await edit("名称", "放弃这次编辑", "Escape");
    check(
      "名称",
      "输入后 Esc",
      "显示 " + (await val("名称")),
      (await val("名称")) === "设计规范 / 画板",
    );
    await edit("名称", "   ");
    log(
      "名称",
      "以空格替换名称并回车",
      "恢复为 " + (await val("名称")) + "，没有解释为何未采用",
      "部分",
    );
    await btn("切换待开发状态").click();
    check(
      "待开发",
      "点击代码图标",
      "按下状态 " + (await attr("切换待开发状态")) + "，代码图标转为绿色",
      (await attr("切换待开发状态")) === "true",
      await shot("ready"),
    );
    await undo();
    check(
      "待开发",
      "撤销",
      "按下状态 " + (await attr("切换待开发状态")),
      (await attr("切换待开发状态")) === "false",
    );
    for (const n of ["切换图层可见性", "切换图层锁定"]) {
      const action = await attr(n, "data-tip");
      await btn(n).click();
      check(
        n,
        "点击" + action,
        "下次操作提示为「" +
          (await attr(n, "data-tip")) +
          "」，宽度框" +
          ((await field("宽度").isDisabled()) ? "不可编辑" : "可编辑"),
        (await attr(n, "data-tip")) !== action,
        await shot(n.endsWith("锁定") ? "locked" : "hidden"),
      );
      if (n.endsWith("锁定")) {
        for (const key of [
          "名称",
          "X",
          "Y",
          "宽度",
          "高度",
          "裁剪内容",
          "导出格式",
        ]) {
          const off = await field(key).isDisabled();
          log(
            "锁定后 · " + key,
            "检查禁用状态",
            off ? "禁用" : "仍可编辑",
            off ? "禁用" : "问题",
          );
        }
      }
      await btn(n).click();
      check(
        n,
        "再次点击",
        "恢复「" + (await attr(n, "data-tip")) + "」",
        (await attr(n, "data-tip")) === action,
      );
    }
    await select("a", "b");
    log(
      "多选名称",
      "在图层树多选矩形和椭圆",
      (await val("名称")) +
        "，名称框" +
        ((await field("名称").isDisabled()) ? "禁用" : "可编辑"),
      "禁用",
    );
    await select("a");
    const divider = app.getByRole("separator", { name: "属性栏宽度" });
    for (const [key, width] of [
      ["Home", 256],
      ["ArrowLeft", 264],
      ["Shift+ArrowLeft", 296],
      ["ArrowRight", 288],
      ["End", 400],
    ]) {
      await divider.press(key);
      await settle();
      const actual = (await panel.boundingBox()).width;
      check(
        "属性栏分隔线",
        key,
        "属性栏宽度 " + actual + " px",
        actual === width,
      );
    }
    await btn("用 AI 生成或编辑选中图层").click();
    await settle();
    log(
      "AI",
      "点击选中图层的 AI 按钮，未输入或发送内容",
      "焦点进入 " +
        (await p.evaluate(
          () =>
            document.activeElement.getAttribute("aria-label") ||
            document.activeElement.tagName,
        )),
      "部分",
      await shot("ai", p),
    );
  },
);
section(
  "position",
  "位置与尺寸",
  async ({
    p,
    panel,
    btn,
    button,
    select,
    field,
    val,
    edit,
    input,
    values,
    attr,
    check,
    log,
    shot,
    undo,
    settle,
    css,
  }) => {
    await select("board");
    for (const [n, v, exp] of [
      ["X", "-16", "-16"],
      ["Y", "(100 - 4) / 2", "48"],
      ["旋转角度", "45°", "45"],
      ["旋转角度", "500", "360"],
    ]) {
      await edit(n, v);
      check(
        n,
        "输入 " + v + " 回车",
        "变为 " + (await val(n)),
        (await val(n)) === exp,
      );
    }
    for (const key of [
      "ArrowUp",
      "ArrowDown",
      "Alt+ArrowUp",
      "Shift+ArrowUp",
    ]) {
      const v = Number(await val("X"));
      await field("X").press(key);
      const now = await val("X");
      check(
        "X",
        "按 " + key,
        v + " → " + now,
        Number(now) ===
          Math.round(
            (v +
              {
                ArrowUp: 1,
                ArrowDown: -1,
                "Alt+ArrowUp": 0.1,
                "Shift+ArrowUp": 10,
              }[key]) *
              10,
          ) /
            10,
      );
    }
    await field("X").press("Enter");
    await edit("宽度", "5/0");
    const err = await field("宽度").getAttribute("aria-invalid");
    log(
      "宽度",
      "输入 5/0 并回车",
      "保留 " +
        (await val("宽度")) +
        "，aria-invalid=" +
        err +
        "，错误原因须悬停获取",
      "部分",
      await shot("invalid"),
    );
    await field("宽度").press("Escape");
    check(
      "宽度",
      "按 Esc 退回",
      "恢复 " + (await val("宽度")),
      (await val("宽度")) === "393",
    );
    await edit("高度", "436", "Tab");
    check(
      "高度",
      "输入 436 后 Tab",
      "高度 " + (await val("高度")),
      (await val("高度")) === "436",
    );
    await undo();
    check(
      "撤销",
      "撤销上次高度修改",
      "宽高 " + (await values("宽度", "高度")),
      (await val("高度")) === "852",
    );
    await btn("锁定宽高比").click();
    await edit("宽度", "393 * 2");
    check(
      "锁定宽高比",
      "点击链条后把宽度翻倍",
      "宽高 " + (await values("宽度", "高度")),
      (await val("高度")) === "1704",
    );
    await undo();
    check(
      "同比缩放撤销",
      "撤销一次",
      "宽高 " + (await values("宽度", "高度")),
      (await val("高度")) === "852",
    );
    await btn("锁定宽高比").click();
    await edit("旋转角度", 0);
    await btn("顺时针旋转 90°").click();
    check(
      "顺时针旋转",
      "点击一次",
      "角度 " + (await val("旋转角度")),
      (await val("旋转角度")) === "90",
    );
    for (const n of ["水平翻转", "垂直翻转"]) {
      const old = await css("board", "transform");
      await btn(n).click();
      const now = await css("board", "transform");
      check(n, "点击翻转", "画板矩阵 " + now, old !== now);
    }
    const prefix = field("X").locator("..").locator(".field-prefix");
    await prefix.scrollIntoViewIfNeeded();
    const r = await prefix.boundingBox();
    const before = await val("X");
    await p.mouse.move(r.x + 5, r.y + 8);
    await p.mouse.down();
    await p.mouse.move(r.x + 35, r.y + 8, { steps: 8 });
    const preview = await val("X");
    await p.mouse.up();
    await settle();
    await p.waitForTimeout(250);
    const final = await val("X"),
      canvas = await css("board", "left");
    await shot("drag", p);
    await undo();
    check(
      "X 前缀",
      "右拖 30 px 并松手，再撤销",
      "原值 " +
        before +
        "，预览 " +
        preview +
        "，松手 " +
        final +
        "，画板 left=" +
        canvas +
        "，撤销 " +
        (await val("X")) +
        "，撤销后画板 left=" +
        (await css("board", "left")),
      final !== before && (await val("X")) === before,
      "position-drag.png",
    );
    await edit("宽度", "-5");
    log(
      "宽度下界",
      "输入 -5",
      "回车后宽度 " + (await val("宽度")) + "，未显示合法范围",
      "部分",
    );
  },
  true,
);
section(
  "pin",
  "约束",
  async ({
    p,
    btn,
    panel,
    select,
    log,
    check,
    display,
    val,
    option,
    edit,
    css,
    shot,
  }) => {
    await select("a");
    const pinClick = async (n, shift = false) => {
      const pin = btn(n + "约束");
      await panel.locator(".constraint-diagram").scrollIntoViewIfNeeded();
      const pt = await pin.evaluate((el) => {
        const t = el.getScreenCTM();
        const x = el.x1.baseVal.value * 0.7 + el.x2.baseVal.value * 0.3;
        const y = el.y1.baseVal.value * 0.7 + el.y2.baseVal.value * 0.3;
        const p = new DOMPoint(x, y).matrixTransform(t);
        return { x: p.x, y: p.y };
      });
      if (shift) await p.keyboard.down("Shift");
      await p.mouse.click(pt.x, pt.y);
      if (shift) await p.keyboard.up("Shift");
    };
    for (const [n, axis, v] of [
      ["右侧", "水平", "end"],
      ["左侧", "水平", "start"],
      ["顶部", "垂直", "start"],
      ["底部", "垂直", "end"],
      ["水平居中", "水平", "center"],
      ["垂直居中", "垂直", "center"],
    ]) {
      await pinClick(n);
      check(
        n + "约束",
        "点击约束图热区",
        axis + "菜单显示" + (await display(axis + "约束")),
        (await val(axis + "约束")) === v,
      );
    }
    await btn("左侧约束").press("Enter");
    await pinClick("右侧", true);
    check(
      "左右拉伸",
      "左侧回车，再按 Shift 点右侧",
      "当前" + (await display("水平约束")),
      (await val("水平约束")) === "stretch",
    );
    await btn("顶部约束").press("Space");
    await btn("底部约束").press("Shift+Enter");
    check(
      "上下拉伸",
      "顶部空格，再按 Shift+Enter 触发底部",
      "当前" + (await display("垂直约束")),
      (await val("垂直约束")) === "stretch",
      await shot("both"),
    );
    await select("board");
    await edit("宽度", 493);
    await edit("高度", 952);
    const size = await css("a", "width", "height");
    check(
      "父容器变化",
      "父画板宽高各增加 100",
      "子层从 80×40 变为 " + size,
      size === "180px / 140px",
    );
    await select("a");
    for (const n of ["水平约束", "垂直约束"])
      for (const v of ["start", "center", "end", "stretch", "scale"])
        await option(n, v);
    log(
      "按宽高缩放",
      "选择两个缩放选项",
      "对照两轴下拉与图示，中心线点亮",
      "部分",
      await shot("scale"),
    );
  },
  true,
);
section(
  "page",
  "空选区",
  async ({
    p,
    app,
    panel,
    btn,
    button,
    log,
    check,
    shot,
    val,
    field,
    select,
    input,
    settle,
  }) => {
    await panel.locator(".page-inspector").waitFor();
    log(
      "页面",
      "导入临时稿，不选对象",
      "显示 " +
        (await panel.locator(".section-title").allTextContents()).join(" / "),
      "通过",
      await shot("empty"),
    );
    await btn("隐藏页面背景").click();
    check(
      "页面背景可见性",
      "点击眼睛图标",
      "下次操作变为显示页面背景",
      await btn("显示页面背景").isVisible(),
    );
    await input("页面背景色 HEX", "87AAFF");
    await input("页面背景色不透明度", 62);
    await btn("编辑页面背景色颜色").click();
    const color = p.getByRole("dialog", { name: "颜色 · 页面背景色" });
    await color.waitFor();
    log(
      "页面取色器",
      "点色块",
      "弹出色板，百分比 " +
        (await field("颜色不透明度百分比", color).inputValue()),
      "通过",
      await shot("color", color),
    );
    await btn("关闭颜色选择器", color).click();
    await btn("显示页面背景").click();
    check(
      "保持隐藏",
      "隐藏中修改颜色后显示",
      "颜色为 " + (await val("页面背景色 HEX")),
      (await val("页面背景色 HEX")) === "87AAFF",
    );
    const frame = panel.locator(".page-inspector");
    log(
      "空选区入口",
      "检查空选区",
      "可操作项 " + (await frame.getByRole("button").count()) + " 个",
    );
    await btn("批量导出资源").click();
    const modal = p.getByRole("dialog", { name: "批量导出素材" });
    await modal.waitFor();
    log(
      "批量导出资源",
      "点击导出标题的文件夹",
      "打开列表，含 " + (await modal.locator(".fp-batch-item").count()) + " 项",
      "通过",
      await shot("batch", modal),
    );
    await p.keyboard.press("Escape");
    await frame
      .locator(".local-system-button")
      .filter({ hasText: "批量导出" })
      .click();
    await button("关闭批量导出").click();
    check(
      "批量导出文字入口",
      "打开后点右上角关闭",
      "关闭后返回页面属性",
      !(await modal.isVisible()),
    );
    await p.keyboard.press("f");
    await settle();
    const summaries = panel.locator(".page-inspector summary");
    const titles = await summaries.allTextContents();
    log(
      "画板预设",
      "按 F",
      "分类 " + titles.join(" / "),
      titles.length ? "通过" : "问题",
      await shot("preset"),
    );
    for (const s of await summaries.all()) {
      await s.click();
      const open = await s.evaluate((el) => el.parentElement.open);
      if (!open) await s.click();
      log(
        "画板预设 · " + (await s.innerText()),
        "点击分类标题展开",
        "可选 " +
          (await s.locator("..").locator(".preset-row-btn").count()) +
          " 项",
      );
    }
    if (titles.length) {
      const preset = panel.locator(".preset-row-btn:visible").last();
      const text = await preset.innerText();
      await preset.click();
      await settle();
      log(
        "应用预设",
        "选择 " + text.replace(/\n/g, " "),
        "生成 " +
          (await val("名称")) +
          " " +
          (await val("宽度")) +
          "×" +
          (await val("高度")),
      );
    }
  },
);

section(
  "flow",
  "自动布局",
  async ({
    panel,
    btn,
    field,
    attr,
    css,
    val,
    values,
    select,
    input,
    edit,
    undo,
    toggle,
    check,
    log,
    shot,
    option,
  }) => {
    await select("board");
    await toggle("裁剪内容");
    await toggle("跟随视口宽度");
    await select("flow");
    for (const n of ["垂直排列", "自由定位", "网格布局", "水平排列"]) {
      await btn(n).click();
      check(
        n,
        "切换布局",
        "画板 display / flex-direction 为 " +
          (await css("flow", "display", "flexDirection")),
        (await attr(n)) === "true",
      );
    }
    await input("间距", -8);
    const childGap = () =>
      panel.page().evaluate(() => {
        const el = (id) =>
          document.querySelector('.canvas-stage [data-node-id="' + id + '"]');
        return el("y").offsetLeft - el("x").offsetLeft - el("x").offsetWidth;
      });
    const beforeGap = await childGap();
    await btn("自动换行").click();
    const wrap = await css("flow", "flexWrap", "columnGap", "rowGap");
    log(
      "负间距转换行",
      "间距 -8 时打开自动换行",
      "面板间距 " +
        (await values("间距", "行间距")) +
        "，画板 " +
        wrap +
        "，图层实测间距 " +
        beforeGap +
        " → " +
        (await childGap()),
      (await childGap()) === -8 ? "通过" : "问题",
      await shot("wrap"),
    );
    await input("间距", 14);
    await input("行间距", 20);
    await btn("自动换行").click();
    await input("内边距", 12);
    await btn("独立内边距").click();
    const edges = ["左边距", "上边距", "右边距", "下边距"];
    check(
      "独立内边距",
      "展开",
      "左上右下 " + (await values(...edges)),
      (await attr("独立内边距")) === "true",
    );
    for (const [i, e] of edges.entries()) await input(e, 10 + i * 4);
    check(
      "内边距映射",
      "依次调整四边",
      "CSS 上右下左 " + (await css("flow", "padding")),
      (await css("flow", "padding")) === "14px 18px 22px 10px",
      await shot("edges"),
    );
    await btn("独立内边距").click();
    log(
      "合并内边距",
      "四边不相等时收起",
      "统一值恢复到 " + (await val("内边距")) + "，四边差异收起时被改写",
      "部分",
    );
    await undo();
    check(
      "合并内边距撤销",
      "撤销合并",
      "左上右下 " + (await values(...edges)),
      (await val("左边距")) === "10",
    );
    for (const row of ["上", "中", "下"])
      for (const col of ["左", "中", "右"]) {
        const n = row + col + "对齐";
        await btn(n).click();
        check(
          "对齐矩阵 · " + n,
          "点击对齐点",
          "按下态 " +
            (await attr(n)) +
            "，主轴 / 交叉轴 " +
            (await css("flow", "justifyContent", "alignItems")),
          (await attr(n)) === "true",
        );
      }
    const dist = "两端对齐间距 (Space between)";
    await btn(dist).click();
    check(
      "两端对齐间距",
      "打开",
      "主轴 " +
        (await css("flow", "justifyContent")) +
        "，间距框禁用 " +
        (await field("间距").isDisabled()),
      (await css("flow", "justifyContent")) === "space-between",
      await shot("space"),
    );
    const between = await childGap();
    await edit("间距", 24);
    log(
      "两端对齐调间距",
      "两端对齐时把间距改为 24",
      "间距框 " +
        (await val("间距")) +
        "，图层实际间距 " +
        between +
        " → " +
        (await childGap()) +
        "，主轴 " +
        (await css("flow", "justifyContent")),
      "部分",
    );
    await btn(dist).click();
    await select("x");
    for (const n of ["X", "Y"])
      log(
        "自动布局子项 " + n,
        "检查输入框",
        "父容器自动定位，禁用=" + (await field(n).isDisabled()),
        "禁用",
      );
    for (const n of ["宽度模式", "高度模式"]) {
      await option(n, "fill");
      await option(n, "fixed");
      const off = await field(n).locator('option[value="hug"]').isDisabled();
      log(
        n + " · 适应内容",
        "矩形子项展开尺寸选项",
        "适应内容选项禁用=" + off,
        off ? "禁用" : "部分",
      );
    }
    const abs = "忽略自动布局（绝对定位）";
    await btn(abs).click();
    check(
      "绝对定位",
      "对自动布局子项启用绝对定位",
      "X 可修改=" + (await field("X").isEnabled()),
      await field("X").isEnabled(),
    );
    await input("X", 23);
    await btn(abs).click();
    check(
      "回归布局流",
      "关闭绝对定位",
      "X 禁用=" + (await field("X").isDisabled()),
      await field("X").isDisabled(),
    );
    await select("flow");
    await option("宽度模式", "hug");
    await option("高度模式", "hug");
    log(
      "容器适应内容",
      "宽高切换适应内容",
      "面板宽高 " +
        (await values("宽度", "高度")) +
        "，画板 " +
        (await css("flow", "width", "height")) +
        "，两个子项实际尺寸分别 " +
        (await css("x", "width", "height")) +
        " 和 " +
        (await css("y", "width", "height")),
      "部分",
      await shot("hug"),
    );
  },
  true,
);
section(
  "grid",
  "网格与单元格",
  async ({
    p,
    panel,
    btn,
    val,
    select,
    attr,
    input,
    edit,
    summary,
    field,
    check,
    log,
    shot,
    css,
    option,
  }) => {
    await select("grid");
    await input("列数", 3);
    await summary(".track-editor", "网格轨道");
    for (const [axis, t] of [
      ["column", "列"],
      ["row", "行"],
    ]) {
      if (axis === "row") await option("轨道方向", axis);
      const count = () => panel.locator(".track-row").count();
      const was = await count();
      await btn("添加" + t + "轨道").click();
      check(
        "添加" + t + "轨道",
        "点击加号",
        was + " → " + (await count()),
        (await count()) === was + 1,
      );
      const key = "第 1 " + t;
      for (const [unit, value] of [
        ["px", 78],
        ["fr", 2],
        ["auto", null],
      ]) {
        await option(key + "模式", unit);
        if (value !== null) await input(key + "尺寸", value);
        else
          log(
            key + "尺寸",
            "切换到适应内容",
            "输入框禁用 " + (await field(key + "尺寸").isDisabled()),
            "禁用",
            await shot(axis),
          );
      }
      await btn("删除第 2 " + t).click();
      check(
        "删除" + t + "轨道",
        "删除第 2 条",
        "剩余 " + (await count()),
        (await count()) === was,
      );
      await btn(t === "列" ? "恢复等宽列" : "恢复默认行高").click();
      log(
        "恢复" + t + "轨道",
        "点击恢复",
        "第一个轨道模式 " + (await val(key + "模式")),
      );
    }
    await option("轨道方向", "column");
    await option("网格行高模式", "fixed");
    await input("每行高度", 72);
    await option("网格行高模式", "auto");
    await input("自适应最小列宽", 130);
    log(
      "自适应列",
      "设置最小列宽 130 后查看",
      "手工轨道入口 " +
        (await panel.locator(".track-editor").count()) +
        " 个。列宽 " +
        (await css("grid", "gridTemplateColumns")),
      "通过",
      await shot("auto"),
    );
    await input("自适应最小列宽", 0);
    await select("g");
    await input("跨列数", 2);
    await input("跨行数", 2);
    await option("单元格位置", "explicit");
    await input("起始行", 2);
    await input("起始列", 2);
    log(
      "手工定位",
      "检查列与行",
      "画布 grid-column / grid-row 为 " +
        (await css("g", "gridColumn", "gridRow")),
      "通过",
      await shot("cell"),
    );
    await option("单元格位置", "auto");
    check(
      "取消单元格定位",
      "切回自动排列",
      "起始列输入框隐藏",
      !(await field("起始列").count()),
    );
  },
  true,
);
section(
  "break",
  "容器断点",
  async ({
    p,
    panel,
    btn,
    val,
    select,
    summary,
    field,
    check,
    edit,
    input,
    log,
    shot,
    undo,
    css,
  }) => {
    await select("board");
    await summary(".breakpoint-editor", "自由布局断点");
    await btn("添加断点").click();
    log(
      "添加外观断点",
      "自由定位画板添加一条",
      "上限 " +
        (await val("断点 1 最大宽度")) +
        "，间距输入框 " +
        (await field("断点 1 间距").count()) +
        " 个",
      "通过",
      await shot("free"),
    );
    await select("grid");
    await summary(".breakpoint-editor", "网格断点");
    await btn("添加断点").click();
    for (const [n, v] of [
      ["最大宽度", 600],
      ["列数", 3],
      ["间距", 11],
      ["行间距", 13],
      ["内边距", 16],
      ["圆角", 8],
      ["不透明度", 75],
      ["填充 HEX", "ADBEEF"],
    ])
      await input("断点 1 " + n, v);
    log(
      "断点生效",
      "宽 480 的画板匹配 ≤600 断点",
      "画布列宽 / 列距 / 行距 / 内边距 / 圆角 / 透明度 / 颜色为 " +
        (await css(
          "grid",
          "gridTemplateColumns",
          "columnGap",
          "rowGap",
          "padding",
          "borderRadius",
          "opacity",
          "backgroundColor",
        )),
      "通过",
      await shot("active"),
    );
    await btn("断点 1 恢复继承填充").click();
    check(
      "恢复继承填充",
      "点击回转箭头",
      "当前 HEX " + (await val("断点 1 填充 HEX")),
      (await val("断点 1 填充 HEX")) === "FFFFFF",
    );
    await input("断点 1 间距", "");
    await btn("添加断点").click();
    const n = "断点 2 最大宽度",
      old = await val(n);
    await edit(n, 600);
    log(
      "重复断点",
      "把第二条断点改为与首条相同的 600",
      "显示 " + old + " → " + (await val(n)) + "，未出现解释",
      "问题",
      await shot("duplicate"),
    );
    for (let i = 2; i < 8; i++) await btn("添加断点").click();
    check(
      "断点上限",
      "添加至 8 个",
      "加号禁用=" + (await btn("添加断点").isDisabled()),
      await btn("添加断点").isDisabled(),
      await shot("eight"),
    );
    await btn("移除断点 8").click();
    check(
      "删除断点",
      "点击第 8 条减号",
      "剩余 " + (await panel.locator(".breakpoint-editor fieldset").count()),
      (await panel.locator(".breakpoint-editor fieldset").count()) === 7,
    );
    await undo();
    check(
      "撤销删除断点",
      "按撤销",
      "恢复至 " +
        (await panel.locator(".breakpoint-editor fieldset").count()) +
        " 条",
      (await panel.locator(".breakpoint-editor fieldset").count()) === 8,
    );
  },
  true,
);
section(
  "limits",
  "尺寸范围",
  async ({
    p,
    panel,
    btn,
    select,
    edit,
    summary,
    check,
    input,
    val,
    values,
    log,
    shot,
    field,
    css,
  }) => {
    await select("a");
    await summary(".size-limits", "尺寸范围");
    for (const [n, v] of [
      ["最小宽度", 72],
      ["最大宽度", 140],
      ["最小高度", 32],
      ["最大高度", 90],
    ])
      await input(n, v);
    await edit("最小宽度", 141);
    log(
      "最大最小冲突",
      "最小宽度超过最大宽度",
      "最小宽度回到 " +
        (await val("最小宽度")) +
        "，提示 " +
        (await p.locator(".toast").allTextContents()),
      "部分",
      await shot("conflict", p),
    );
    await edit("最小高度", 0);
    log(
      "最小值越界",
      "最小高度输入 0 回车",
      "恢复 " + (await val("最小高度")) + "，不显示范围",
      "问题",
    );
    await edit("最大高度", 10001);
    log(
      "最大值越界",
      "最大高度输入 10001 回车",
      "恢复 " + (await val("最大高度")) + "，不显示范围",
      "问题",
    );
    await edit("宽度", 200);
    log(
      "限制生效",
      "最大宽度 140 时主宽度输入 200",
      "面板宽度 " + (await val("宽度")) + "，画板 " + (await css("a", "width")),
      "部分",
      await shot("limit"),
    );
    await input("最大宽度", "");
    log(
      "清空限制",
      "清空最大宽度后回车",
      "面板宽度 " + (await val("宽度")) + "，画板 " + (await css("a", "width")),
    );
    await select("a", "b");
    await summary(".size-limits", "多选尺寸范围");
    const n = "最小宽度";
    log(
      "混合范围",
      "选择有下限和无下限的图层",
      "占位符 " + (await field(n).getAttribute("placeholder")),
    );
    await input(n, 55);
  },
);

section(
  "scrub",
  "拖动与历史记录",
  async ({
    p,
    select,
    btn,
    button,
    field,
    shot,
    val,
    log,
    check,
    undo,
    css,
    settle,
    edit,
  }) => {
    await select("a");
    await edit("Y", 30);
    const observe = async () =>
      "框 " +
      (await val("X")) +
      " / " +
      (await val("Y")) +
      "。画布 " +
      (await css("a", "left", "top"));
    const before = await observe();
    const prefix = field("X").locator("..").locator(".field-prefix");
    await prefix.scrollIntoViewIfNeeded();
    const r = await prefix.boundingBox();
    await p.mouse.move(r.x + 5, r.y + 8);
    await p.mouse.down();
    await p.mouse.move(r.x + 35, r.y + 8, { steps: 10 });
    await p.waitForTimeout(200);
    const preview = await observe();
    await p.mouse.up();
    await p.waitForTimeout(400);
    check(
      "X 松手",
      "矩形 Y 先改为 30，右拖 X 前缀 30px",
      before + " → 预览 " + preview + " → 松手 " + (await observe()),
      (await val("X")) === "35" && (await css("a", "left")) === "35px",
      await shot("release", p),
    );
    await undo();
    await p.waitForTimeout(300);
    check(
      "第一次撤销",
      "拖动完成后撤销一次",
      await observe(),
      (await val("X")) === "20" && (await css("a", "left")) === "20px",
      await shot("first", p),
    );
    if (await button("撤销").isEnabled()) {
      await undo();
      await p.waitForTimeout(300);
      check(
        "第二次撤销",
        "继续撤销一次",
        await observe(),
        (await val("Y")) === "20",
        await shot("second", p),
      );
    }
    if (await button("撤销").isEnabled()) {
      await undo();
      await p.waitForTimeout(200);
      log("第三次撤销", "继续撤销一次", await observe(), "部分");
    }
  },
);
section(
  "align",
  "对齐与分布",
  async ({
    p,
    panel,
    btn,
    select,
    row,
    check,
    log,
    undo,
    shot,
    val,
    css,
    input,
    field,
  }) => {
    await select("board");
    for (const n of [
      "左对齐",
      "水平居中",
      "右对齐",
      "顶对齐",
      "垂直居中",
      "底对齐",
      "水平分布",
      "垂直分布",
    ]) {
      const off = await btn(n).isDisabled();
      log(
        "根画板 · " + n,
        "选择单个根画板，查看操作条件",
        off
          ? "禁用，提示 " + (await btn(n).getAttribute("data-tip-desc"))
          : "可用",
        off ? "禁用" : "部分",
      );
    }
    for (const [name, axis, value] of [
      ["左对齐", "X", 0],
      ["水平居中", "X", 156.5],
      ["右对齐", "X", 313],
      ["顶对齐", "Y", 0],
      ["垂直居中", "Y", 406],
      ["底对齐", "Y", 812],
    ]) {
      await select("a");
      await btn(name).click();
      check(
        name,
        "将 80×40 子层对齐 393×852 的画板",
        axis + " 为 " + (await val(axis)),
        Number(await val(axis)) === value,
      );
      await undo();
    }
    for (const [name, axis] of [
      ["左对齐", "left"],
      ["水平居中", "left"],
      ["右对齐", "left"],
      ["顶对齐", "top"],
      ["垂直居中", "top"],
      ["底对齐", "top"],
      ["水平分布", "left"],
      ["垂直分布", "top"],
    ]) {
      await select("a", "b", "c");
      await btn(name).click();
      const pos = await Promise.all(["a", "b", "c"].map((id) => css(id, axis)));
      const coords = pos.map((x) => parseFloat(x));
      check(
        "三选 · " + name,
        "同尺寸图层按选区边界操作",
        axis + " 坐标 " + pos.join("，"),
        name.endsWith("分布")
          ? Math.abs(coords[0] + coords[2] - 2 * coords[1]) < 1
          : new Set(pos).size === 1,
      );
      await undo();
    }
    await select("a", "b");
    log(
      "双选分布",
      "只选两项",
      "水平分布禁用=" + (await btn("水平分布").isDisabled()),
      "禁用",
    );
    await select("a", "b", "d", "e");
    await btn("智能整理").click();
    log(
      "智能整理",
      "选择四个图层并点整理",
      (await css("a", "left", "top")) +
        " 至 " +
        (await css("b", "left", "top")),
      "通过",
      await shot("smart"),
    );
    await input("选区水平间距", 24);
    await input("选区垂直间距", 18);
    check(
      "智能整理后调间距",
      "选区间距改为横 24、竖 18",
      "右下图层坐标 " + (await css("b", "left", "top")),
      (await css("b", "left", "top")) === "124px / 78px",
    );
  },
);
section(
  "bool",
  "布尔与蒙版",
  async ({
    p,
    btn,
    select,
    check,
    undo,
    shot,
    val,
    option,
    field,
    log,
    panel,
  }) => {
    for (const [name, v] of [
      ["联集", "union"],
      ["减去顶层", "subtract"],
      ["交集", "intersect"],
      ["排除重叠", "exclude"],
    ]) {
      await select("a", "copy");
      await btn(name).click();
      check(
        name,
        "选择两个重叠矩形并组合",
        "运算结果 " + (await val("布尔运算类型")),
        (await val("布尔运算类型")) === v,
      );
      await undo();
    }
    await select("a", "copy");
    await btn("联集").click();
    for (const v of ["subtract", "intersect", "exclude", "union"])
      await option("布尔运算类型", v);
    await btn("拼合为矢量").click();
    log(
      "拼合为矢量",
      "在布尔组点拼合",
      "矢量路径面板 " +
        (await panel.getByText("矢量路径", { exact: true }).count()) +
        " 个",
      "通过",
      await shot("flat"),
    );
    await undo();
    await select("operand");
    for (const v of ["union", "subtract", "intersect", "exclude", "compound"])
      await option("子路径运算", v);
    await select("a", "copy");
    await btn("用作矢量蒙版").click();
    await p.locator(".toast").first().waitFor();
    log(
      "布尔组内部蒙版",
      "在联集内选择两个子层，再点用作矢量蒙版",
      "允许点击，随后提示「" +
        (await p.locator(".toast").first().innerText()) +
        "」",
      "问题",
      await shot("inside", p),
    );
    for (const [id, type] of [
      ["d", "矢量"],
      ["photo", "位图"],
    ]) {
      await select(id, id === "d" ? "e" : "over");
      await btn("用作" + type + "蒙版").click();
      check(
        type + "蒙版",
        "选择源和遮罩对象并点用作蒙版",
        "出现解除蒙版按钮",
        await btn("解除蒙版").isVisible(),
        await shot(id),
      );
      if (id === "photo")
        for (const mode of ["vector", "alpha", "luminance"])
          await option("蒙版类型", mode);
      await btn("解除蒙版").click();
      check(
        "解除" + type + "蒙版",
        "点击解除蒙版",
        "关联按钮消失=" + !(await btn("解除蒙版").count()),
        !(await btn("解除蒙版").count()),
      );
    }
  },
);
section(
  "scale",
  "比例缩放",
  async ({
    p,
    btn,
    field,
    select,
    attr,
    val,
    edit,
    values,
    log,
    check,
    undo,
    shot,
    panel,
  }) => {
    await select("a");
    await p.keyboard.press("k");
    await field("缩放倍率").waitFor();
    log("K 入口", "按 K", "显示等比缩放工具");
    for (const m of [0.5, 0.75, 1.5, 2, 3]) {
      await btn(m + "×").click();
      check(
        m + "×",
        "点击倍率预设",
        "草稿宽高 " + (await values("目标宽度", "目标高度")),
        Number(await val("目标宽度")) === 80 * m,
      );
    }
    for (const name of [
      "左上",
      "上中",
      "右上",
      "左中",
      "中心",
      "右中",
      "左下",
      "下中",
      "右下",
    ]) {
      const b = name + "基准点";
      await btn(b).click();
      check(
        b,
        "点击基准点",
        "按下状态 " + (await attr(b)),
        (await attr(b)) === "true",
      );
    }
    await btn("应用等比缩放").click();
    check(
      "应用等比缩放",
      "右下基准点应用 3 倍",
      "宽高 " +
        (await values("宽度", "高度")) +
        "，位置 " +
        (await values("X", "Y")),
      (await val("宽度")) === "240",
    );
    await undo();
    check(
      "缩放撤销",
      "点撤销",
      "宽高 " + (await values("宽度", "高度")),
      (await val("宽度")) === "80",
    );
    await edit("目标宽度", 100, "Escape");
    check(
      "目标宽度",
      "输入 100 再按 Esc",
      "草稿恢复 " + (await val("目标宽度")),
      (await val("目标宽度")) === "80",
    );
    await edit("目标高度", 50);
    check(
      "目标高度",
      "输入 50 回车",
      "宽高 " + (await values("宽度", "高度")),
      (await val("宽度")) === "100",
    );
    await field("缩放倍率").fill("0");
    log(
      "非法倍率",
      "输入 0 不失焦",
      "应用按钮禁用=" +
        (await btn("应用等比缩放").isDisabled()) +
        "，提示 " +
        (await panel.locator(".fp-scale-note").innerText()),
      "部分",
      await shot("invalid"),
    );
    await edit("缩放倍率", 1.5);
    check(
      "缩放倍率",
      "输入 1.5 回车",
      "宽高 " + (await values("宽度", "高度")),
      (await val("宽度")) === "150",
    );
    await btn("退出缩放模式").click();
    check(
      "顶部退出",
      "点叉",
      "缩放工具关闭",
      !(await field("缩放倍率").count()),
    );
    await p.keyboard.press("k");
    await btn("退出缩放 (V)").click();
    check(
      "底部退出",
      "点击退出缩放",
      "缩放工具关闭",
      !(await field("缩放倍率").count()),
    );
  },
  true,
);
section(
  "token",
  "属性变量与模式",
  async ({
    p,
    panel,
    btn,
    button,
    field,
    edit,
    val,
    select,
    summary,
    option,
    log,
    check,
    shot,
    undo,
    css,
  }) => {
    await option("模式 布局", "compact");
    await select("a");
    await field("宽度").focus();
    await p.keyboard.press("Tab");
    const focus = await p.evaluate(() =>
      document.activeElement.getAttribute("aria-label"),
    );
    check(
      "变量入口",
      "聚焦宽度，按 Tab",
      "焦点 " + focus,
      focus === "绑定变量 width",
    );
    await p.keyboard.press("Enter");
    const box = p.getByRole("dialog", { name: "选择变量 width" });
    await box.waitFor();
    const target = field("搜索变量 width", p);
    await target.fill("zzzz");
    check(
      "变量搜索空态",
      "搜索 zzzz",
      await box.innerText(),
      (await box.innerText()).includes("无匹配变量"),
    );
    await target.fill("卡片");
    await box.locator(".binding-option").first().waitFor();
    log(
      "变量搜索",
      "搜索卡片",
      "结果 " + (await box.innerText()).replace(/\n/g, " "),
      "通过",
      await shot("popup", p),
    );
    await box.locator(".binding-option").first().click();
    check(
      "绑定宽度",
      "选择卡片宽变量",
      "宽度 " + (await val("宽度")) + "，画布 " + (await css("a", "width")),
      (await val("宽度")) === "96",
      await shot("bound"),
    );
    await option("模式 布局", "desktop");
    check(
      "覆盖紧凑模式",
      "图层切桌面",
      "宽度 " + (await val("宽度")),
      (await val("宽度")) === "132",
    );
    await option("模式 布局", "");
    await btn("解除变量 width").click();
    check(
      "解除绑定",
      "从继承模式解除绑定",
      "保留宽度 " + (await val("宽度")),
      (await val("宽度")) === "96",
    );
    await select("grid");
    await summary(".size-limits", "范围变量");
    for (const key of [
      "width",
      "height",
      "gap",
      "rowGap",
      "padding",
      "minWidth",
      "maxWidth",
      "minHeight",
      "maxHeight",
    ]) {
      const button = btn("绑定变量 " + key);
      await button.locator("..").hover();
      await button.click();
      const dialog = p.getByRole("dialog", { name: "选择变量 " + key });
      const b = await dialog.boundingBox();
      const count = await dialog.locator(".binding-option").count();
      const inBounds =
        b.x >= 11 &&
        b.y >= 11 &&
        b.y + b.height <= p.viewportSize().height - 11;
      check(
        key + " 变量列表",
        "点击变量按钮",
        "显示 " +
          count +
          " 个候选，距上边 " +
          Math.round(b.y) +
          "，距下边 " +
          Math.round(p.viewportSize().height - b.y - b.height) +
          " px",
        inBounds,
      );
      if (key === "height")
        await p.getByRole("button", { name: "关闭变量列表" }).click();
      else await p.keyboard.press("Escape");
    }
    await panel.locator("summary").filter({ hasText: "更多属性" }).click();
    await btn("绑定变量 visible").click();
    log(
      "可见性变量",
      "打开绑定列表，当前只有数值变量",
      "内容 " + (await p.locator(".binding-popover").innerText()),
      "通过",
      await shot("visible", p),
    );
    await p.keyboard.press("Escape");
    await option("父容器", "board");
    await undo();
    check(
      "撤销层级",
      "撤销父容器修改",
      "父容器值为 " + (await val("父容器")),
      (await val("父容器")) === "",
    );
  },
  true,
);

section(
  "blur",
  "拖动后失焦",
  async ({ p, select, field, shot, val, log, check, undo, css, settle }) => {
    await select("a");
    const prefix = field("X").locator("..").locator(".field-prefix");
    await prefix.scrollIntoViewIfNeeded();
    const r = await prefix.boundingBox();
    await p.mouse.move(r.x + 5, r.y + 8);
    await p.mouse.down();
    await p.mouse.move(r.x + 35, r.y + 8, { steps: 10 });
    await p.waitForTimeout(200);
    await p.mouse.up();
    await p.waitForTimeout(400);
    const observe = async () =>
      "X 框 " +
      (await val("X")) +
      "，画布 " +
      (await css("a", "left")) +
      "，焦点 " +
      (await p.evaluate(() =>
        document.activeElement.getAttribute("aria-label"),
      ));
    const before = await observe();
    await field("Y").click();
    await p.waitForTimeout(300);
    check(
      "X 拖动后切换输入框",
      "向右拖 30 px，松手后点击 Y 框",
      before + " → " + (await observe()),
      (await val("X")) === "35" && (await css("a", "left")) === "35px",
      await shot("y", p),
    );
    await undo();
    await settle();
    check(
      "失焦撤销",
      "在切到 Y 框后按撤销",
      await observe(),
      (await val("X")) === "20" && (await css("a", "left")) === "20px",
    );
  },
);
section(
  "delete",
  "删除与恢复",
  async ({ p, panel, select, btn, undo, check, shot, row }) => {
    await select("slice");
    await btn("删除切片").click();
    check(
      "删除切片",
      "点删除切片",
      "切片已从图层树消失=" + !(await row("slice").count()),
      !(await row("slice").count()),
    );
    await btn("批量导出资源").click();
    const dialog = p.getByRole("dialog", { name: "批量导出素材" });
    await dialog.waitFor();
    check(
      "空导出",
      "删除仅有的切片后打开批量导出",
      "操作按钮禁用=" + (await dialog.locator(".primary").isDisabled()),
      await dialog.locator(".primary").isDisabled(),
      await shot("empty", dialog),
    );
    await p.keyboard.press("Escape");
    await undo();
    check(
      "恢复切片",
      "按撤销",
      "切片已恢复=" + (await row("slice").isVisible()),
      await row("slice").isVisible(),
    );
    await select("a");
    await panel.locator("summary").filter({ hasText: "更多属性" }).click();
    await btn("删除所选图层").click();
    check(
      "删除所选图层",
      "点更多属性下的删除",
      "矩形已从图层树消失=" + !(await row("a").count()),
      !(await row("a").count()),
    );
    await undo();
    check(
      "恢复矩形",
      "按撤销",
      "矩形已恢复=" + (await row("a").isVisible()),
      await row("a").isVisible(),
    );
  },
);
section(
  "export",
  "导出与切片",
  async ({
    p,
    panel,
    btn,
    field,
    val,
    select,
    shot,
    edit,
    option,
    input,
    undo,
    check,
    log,
  }) => {
    const download = async (b) => {
      const [dl] = await Promise.all([
        p.waitForEvent("download", { timeout: 8000 }),
        b.click(),
      ]);
      return {
        name: dl.suggestedFilename(),
        file: await readFile(await dl.path()),
      };
    };
    await select("a");
    const off = await btn("移除导出配置").isDisabled();
    log(
      "默认导出行",
      "检查首条未保存配置",
      "移除按钮禁用=" + off,
      off ? "禁用" : "问题",
    );
    await btn("切换导出预览").click();
    await panel.locator(".fp-export-preview-stage img").waitFor();
    const meta = async () =>
      (await panel.locator(".fp-export-preview-meta").innerText()).replace(
        /\n/g,
        " ",
      );
    log(
      "导出预览",
      "点击预览",
      "预览 " + (await meta()),
      "通过",
      await shot("preview"),
    );
    for (const scale of ["0.5", "1", "1.5", "3", "4", "2"])
      await option("导出倍率", scale);
    await edit("导出后缀", "临时", "Escape");
    check(
      "导出后缀",
      "填入临时再按 Esc",
      "显示「" + (await val("导出后缀")) + "」",
      (await val("导出后缀")) === "",
    );
    await input("导出后缀", "*?/:");
    log("文件名安全替换", "输入 *?/:", "预览 " + (await meta()));
    await input("导出后缀", "");
    for (const format of ["jpeg", "webp", "svg", "png"]) {
      await option("导出格式", format);
      const { name, file } = await download(btn("导出所选图层"));
      const valid = {
        jpeg: file.subarray(0, 2).toString("hex") === "ffd8",
        webp: file.toString("ascii", 8, 12) === "WEBP",
        svg: file.toString().includes("<svg"),
        png: file.subarray(0, 4).toString("hex") === "89504e47",
      }[format];
      check(
        format + " 实际下载",
        "点击导出所选图层",
        "预览 " +
          (await meta()) +
          "，下载 " +
          name +
          "，文件头正确=" +
          valid +
          (format === "png"
            ? "，尺寸 " + file.readUInt32BE(16) + "×" + file.readUInt32BE(20)
            : ""),
        valid,
      );
    }
    await btn("添加导出配置").click();
    const suffix = await val("导出后缀 2");
    log(
      "多规格",
      "点击 +",
      "新增 " + (await val("导出倍率 2")) + "x，后缀 " + suffix,
    );
    await option("导出倍率 2", "4");
    log(
      "切换自动生成的倍率",
      "第二行改为 4x",
      "后缀仍为 " +
        (await val("导出后缀 2")) +
        "，下方预览仍是首行 " +
        (await meta()),
      "问题",
      await shot("suffix"),
    );
    await option("导出倍率 2", "2");
    await input("导出后缀 2", "");
    const zip = await download(btn("导出所选图层"));
    const entries = Object.keys(unzipSync(zip.file));
    check(
      "重复规格",
      "两行同为 2x PNG，空后缀，点导出",
      "压缩包内 " + entries.join("，"),
      entries.length === 2,
    );
    await btn("移除导出配置 2").click();
    check(
      "移除规格",
      "点第二行减号",
      "剩余 " + (await panel.locator(".fp-export-row").count()) + " 行",
      (await panel.locator(".fp-export-row").count()) === 1,
    );
    await undo();
    check(
      "撤销移除",
      "按撤销",
      "剩余 " + (await panel.locator(".fp-export-row").count()) + " 行",
      (await panel.locator(".fp-export-row").count()) === 2,
    );
    const dialog = p.getByRole("dialog", { name: "批量导出素材" });
    await btn("批量导出切图与切片").click();
    await dialog.waitFor();
    const all = dialog.locator(".fp-modal-toolbar input"),
      primary = dialog.locator(".primary");
    const files = await dialog.locator(".fp-batch-filename").allTextContents();
    log(
      "批量素材",
      "打开批量导出",
      "文件列表 " + files.join("，") + "，同层直接导出为 " + entries.join("，"),
      "问题",
    );
    await all.click();
    check(
      "取消全选",
      "点全选框",
      "下载按钮禁用=" + (await primary.isDisabled()),
      await primary.isDisabled(),
    );
    await dialog.locator(".fp-batch-item input").first().click();
    log(
      "部分选择",
      "仅勾选第一项",
      "全选勾选=" +
        (await all.isChecked()) +
        "，半选=" +
        (await all.evaluate((el) => el.indeterminate)) +
        "，" +
        (await primary.innerText()),
      "部分",
      await shot("partial", dialog),
    );
    await btn("取消", dialog).click();
    await btn("批量导出切图与切片").click();
    await dialog.waitFor();
    await p.waitForTimeout(150);
    log("关闭重开", "点击取消，再次打开", "全选=" + (await all.isChecked()));
    if (!(await all.isChecked())) await all.click();
    const batch = await download(primary);
    const paths = Object.keys(unzipSync(batch.file));
    check(
      "批量导出 ZIP",
      "全选并下载",
      "实际文件 " + paths.join("，"),
      paths.length === files.length && paths.some((s) => s.startsWith("图标/")),
    );
    if (await dialog.isVisible()) await p.keyboard.press("Escape");
    for (let i = 2; i < 16; i++) await btn("添加导出配置").click();
    check(
      "导出规格上限",
      "添加至 16 条",
      "加号禁用=" + (await btn("添加导出配置").isDisabled()),
      await btn("添加导出配置").isDisabled(),
      await shot("max"),
    );
  },
  true,
);
section(
  "guides",
  "布局参考网格",
  async ({
    p,
    panel,
    btn,
    field,
    val,
    select,
    shot,
    edit,
    option,
    input,
    undo,
    check,
    log,
  }) => {
    await select("board");
    const add = btn("添加布局参考网格"),
      type = "参考网格 1 类型",
      hex = "参考网格 1 色值";
    await add.click();
    check(
      "添加布局参考网格",
      "点 +",
      "自动展开 " + (await val("列数")) + " 列",
      (await val("列数")) === "12",
      await shot("default"),
    );
    await btn("收起网格参数").click();
    check(
      "收起网格参数",
      "点击折叠",
      "列数框消失=" + !(await field("列数").count()),
      !(await field("列数").count()),
    );
    await btn("展开网格参数").click();
    await edit(hex, "abc");
    check(
      hex,
      "输入 abc",
      "色值 " + (await val(hex)),
      (await val(hex)) === "#AABBCC",
    );
    await edit(hex, "badbad", "Escape");
    check(
      hex,
      "输入 badbad 按 Esc",
      "色值 " + (await val(hex)),
      (await val(hex)) === "#AABBCC",
    );
    await edit(hex, "GHI");
    log(hex, "输入 GHI", "恢复 " + (await val(hex)) + "，未提示错误", "部分");
    await input("参考网格 1 不透明度", 25);
    await input("列数", 6);
    await input("网格边距", 24);
    await input("槽宽", 8);
    for (const [v, n] of [
      ["columns", "列宽"],
      ["rows", "行高"],
    ]) {
      if (v === "rows") {
        await option(type, v);
        await input("行数", 4);
      }
      for (const a of ["min", "max", "center", "stretch"]) {
        await option("参考网格对齐方式", a);
        if (a === "min") {
          await input(n, 40);
          await input("网格偏移", 20);
        }
        if (a === "center")
          check(
            "居中时的偏移",
            "将" + n + "对应的对齐方式改成居中",
            "偏移编辑框隐藏=" + !(await field("网格偏移").count()),
            !(await field("网格偏移").count()),
            await shot(v),
          );
      }
    }
    await option(type, "grid");
    await input("网格大小", 8.25);
    await edit("网格大小", 0);
    log(
      "网格大小下限",
      "输入 0",
      "自动改至 " + (await val("网格大小")) + "，未提示",
      "部分",
    );
    await btn("隐藏参考网格").click();
    check(
      "隐藏参考网格",
      "点击眼睛",
      "出现显示按钮=" + (await btn("显示参考网格").isVisible()),
      await btn("显示参考网格").isVisible(),
    );
    await btn("显示参考网格").click();
    await option(type, "columns");
    await edit("列数", 65);
    log(
      "列数上限",
      "输入 65",
      "变为 " + (await val("列数")) + "，超过画板可容纳数量",
      "部分",
      await shot("crowded", p),
    );
    for (let i = 1; i < 16; i++) await add.click();
    check(
      "参考网格上限",
      "添加 16 组",
      "加号禁用=" + (await add.isDisabled()),
      await add.isDisabled(),
    );
    await btn("移除参考网格 16").click();
    check(
      "移除参考网格",
      "移除第 16 个",
      "剩余 " + (await panel.locator(".fp-guide-card").count()) + " 组",
      (await panel.locator(".fp-guide-card").count()) === 15,
    );
    await undo();
    check(
      "恢复参考网格",
      "点击撤销",
      "剩余 " + (await panel.locator(".fp-guide-card").count()) + " 组",
      (await panel.locator(".fp-guide-card").count()) === 16,
    );
  },
  true,
);
section(
  "gridstyle",
  "网格样式",
  async ({
    p,
    panel,
    btn,
    field,
    val,
    select,
    shot,
    edit,
    option,
    input,
    undo,
    check,
    log,
  }) => {
    await select("grid");
    await btn("创建grid样式").click();
    await field("新样式名称").fill("卡片列表");
    log(
      "新建网格样式",
      "在网格样式右侧点击 +，键入名称",
      "打开内嵌编辑行",
      "通过",
      await shot("name"),
    );
    await btn("创建").click();
    const pick = field("grid样式"),
      detach = btn("解除grid样式");
    check(
      "创建并应用",
      "点击创建",
      "选中 " +
        (await pick.evaluate((el) => el.selectedOptions[0].text)) +
        "，列数输入禁用=" +
        (await field("列数").isDisabled()),
      await detach.isVisible(),
      await shot("saved"),
    );
    await detach.click();
    check(
      "解除网格样式",
      "点击解链",
      "当前样式 ID 为空=" + !(await pick.inputValue()),
      !(await pick.inputValue()),
    );
    await pick.selectOption({ label: "卡片列表" });
    check(
      "重选网格样式",
      "选择卡片列表",
      "出现解链按钮=" + (await detach.isVisible()),
      await detach.isVisible(),
    );
  },
  true,
);
section(
  "system",
  "本地变量与样式",
  async ({
    p,
    panel,
    btn,
    field,
    val,
    select,
    shot,
    edit,
    option,
    input,
    undo,
    check,
    log,
  }) => {
    const d = p.getByRole("dialog", { name: "变量与样式" });
    const b = (n) => btn(n, d),
      f = (n) => field(n, d);
    await btn("管理变量与样式").click();
    await d.waitFor();
    log(
      "本地变量图标",
      "点击管理变量与样式",
      "表中 " + (await d.locator("tbody tr").count()) + " 个变量",
      "通过",
      await shot("vars", d),
    );
    await f("搜索变量或样式").fill("卡片");
    check(
      "搜索变量",
      "搜卡片",
      "表中 " + (await d.locator("tbody tr").count()) + " 个变量",
      (await d.locator("tbody tr").count()) === 1,
    );
    await f("搜索变量或样式").fill("");
    await edit("卡片宽 桌面", 135, "Enter", d);
    check(
      "编辑变量",
      "将卡片宽桌面值改为 135",
      "显示 " + (await f("卡片宽 桌面").inputValue()),
      (await f("卡片宽 桌面").inputValue()) === "135",
    );
    await b("撤销设计系统修改").click();
    check(
      "撤销设计系统修改",
      "点撤销",
      "卡片宽 " + (await f("卡片宽 桌面").inputValue()),
      (await f("卡片宽 桌面").inputValue()) === "132",
    );
    await b("重做设计系统修改").click();
    check(
      "重做设计系统修改",
      "点重做",
      "卡片宽 " + (await f("卡片宽 桌面").inputValue()),
      (await f("卡片宽 桌面").inputValue()) === "135",
    );
    await f("引用 卡片宽 桌面").selectOption("gap");
    check(
      "引用变量",
      "把卡片宽指向小间距",
      "引用 " + (await f("引用 卡片宽 桌面").inputValue()),
      (await f("引用 卡片宽 桌面").inputValue()) === "gap",
    );
    await f("引用 卡片宽 桌面").selectOption("");
    await b("添加模式").click();
    log(
      "添加模式",
      "在已有两种模式的集合添加",
      "新模式 " + (await f("模式名称 Mode 3").inputValue()),
    );
    await b("删除模式 Mode 3").click();
    check(
      "删除模式",
      "删掉第三列",
      "第三模式已删除=" + !(await f("模式名称 Mode 3").count()),
      !(await f("模式名称 Mode 3").count()),
    );
    await b("新建集合").click();
    log(
      "新建集合",
      "点击新建集合",
      "集合名称 " + (await f("集合名称").inputValue()),
    );
    for (const t of ["number", "color", "string", "boolean"]) {
      await f("新变量类型").selectOption(t);
      const prev = await d.locator("tbody tr").count();
      await b("创建变量").click();
      check(
        "新建变量 " + t,
        "选择类型后点击创建",
        "表中 " + (await d.locator("tbody tr").count()) + " 行",
        (await d.locator("tbody tr").count()) === prev + 1,
      );
    }
    if (await b("关闭变量详情").isVisible()) {
      await b("关闭变量详情").click();
      log(
        "关闭变量详情",
        "点击关闭详情",
        "详情消失=" + !(await b("关闭变量详情").count()),
      );
    }
    const [dl] = await Promise.all([
      p.waitForEvent("download"),
      b("导出设计系统").click(),
    ]);
    const json = JSON.parse(await readFile(await dl.path()));
    log(
      "导出设计系统",
      "点击下载，解析 JSON",
      "文件名 " +
        dl.suggestedFilename() +
        "，顶级键 " +
        Object.keys(json).join("，"),
    );
    await b("关闭变量与样式").click();
    await panel
      .locator(".local-system-button")
      .filter({ hasText: "变量与样式" })
      .click();
    check(
      "变量与样式文字入口",
      "点变量与样式整行",
      "重新打开管理弹窗=" + (await d.isVisible()),
      await d.isVisible(),
    );
    await p.keyboard.press("Escape");
    await btn("管理样式").click();
    await f("新建样式类型").selectOption("grid");
    await b("新建样式").click();
    await p.waitForTimeout(180);
    if (!(await f("样式名称").count())) {
      log(
        "空选区新建网格样式",
        "在管理样式中选择网格样式，点击新建",
        "未生成样式，提示 " +
          (await d.innerText())
            .split("\n")
            .filter((t) => t.includes("不支持"))
            .join(" "),
        "问题",
        await shot("gridfail", d),
      );
      await b("清除设计系统错误").click();
      await f("新建样式类型").selectOption("paint");
      await b("新建样式").click();
    }
    await edit("样式名称", "页面布局", "Enter", d);
    check(
      "样式库",
      "创建 " +
        (await f("新建样式类型").inputValue()) +
        " 样式，改名为页面布局",
      "当前名称 " + (await f("样式名称").inputValue()),
      (await f("样式名称").inputValue()) === "页面布局",
      await shot("style", d),
    );
    for (const n of ["应用样式", "从选区更新样式"])
      log(
        n,
        "未选中对象",
        "禁用=" + (await b(n).isDisabled()),
        (await b(n).isDisabled()) ? "禁用" : "问题",
      );
    await b("删除样式").click();
    check(
      "删除样式",
      "删除未绑定的样式",
      "样式名称输入已隐藏=" + !(await f("样式名称").count()),
      !(await f("样式名称").count()),
    );
    await b("关闭变量与样式").click();
  },
);
section(
  "hug",
  "尺寸模式回显",
  async ({
    p,
    panel,
    btn,
    field,
    val,
    select,
    shot,
    edit,
    option,
    input,
    undo,
    check,
    log,
    values,
    css,
    settle,
  }) => {
    await select("flow");
    const size = async () =>
      "面板 " +
      (await values("宽度", "高度")) +
      "，画布 " +
      (await css("flow", "width", "height"));
    await option("宽度模式", "hug");
    await option("高度模式", "hug");
    await p.waitForTimeout(350);
    check(
      "内容适配",
      "根容器有两个 60×32 子层、间距 12、四边 16，宽高改为适应内容",
      (await size()) + "，预期 164×64",
      (await css("flow", "width", "height")) === "164px / 64px",
      await shot("root", p),
    );
    await select("board");
    await select("flow");
    log(
      "内容适配回选",
      "切换其他图层再切回",
      (await size()) + "，宽高模式 " + (await values("宽度模式", "高度模式")),
    );
    await panel.locator("summary").filter({ hasText: "更多属性" }).click();
    await option("父容器", "board");
    await p.waitForTimeout(280);
    await field("宽度").scrollIntoViewIfNeeded();
    check(
      "嵌套适配",
      "把水平容器放入 iPhone 16",
      (await size()) + "，预期 164×64",
      (await css("flow", "width", "height")) === "164px / 64px",
      await shot("nested", p),
    );
    await select("x");
    const fill = field("宽度模式").locator('option[value="fill"]');
    log(
      "填满限制",
      "父容器为适应内容时查看子层",
      "填满容器禁用=" + (await fill.isDisabled()),
      (await fill.isDisabled()) ? "禁用" : "问题",
    );
    await select("flow");
    await option("宽度模式", "fixed");
    await option("高度模式", "fixed");
    await select("x");
    await option("宽度模式", "fill");
    await select("flow");
    const hug = field("宽度模式").locator('option[value="hug"]');
    log(
      "适应内容限制",
      "子层为填满时查看父容器",
      "适应内容禁用=" + (await hug.isDisabled()),
      (await hug.isDisabled()) ? "禁用" : "问题",
    );
  },
);
section(
  "mixed",
  "多选与切换对象",
  async ({
    p,
    panel,
    btn,
    field,
    val,
    select,
    shot,
    edit,
    option,
    input,
    undo,
    check,
    log,
    values,
    css,
    settle,
  }) => {
    await select("a", "b");
    const mixed = async (n) =>
      [await val(n), await field(n).getAttribute("placeholder")]
        .filter(Boolean)
        .join(" ");
    log(
      "多选",
      "选择 X 与 Y 不同的两个图层",
      "水平与垂直显示 " + (await mixed("X")) + " / " + (await mixed("Y")),
      "部分",
      await shot("initial"),
    );
    await edit("X", 40);
    const both = async () =>
      (await css("a", "left")) + " 和 " + (await css("b", "left"));
    check(
      "多选改值",
      "在 X 混合框中输入 40",
      "坐标 " + (await both()),
      (await both()) === "40px 和 40px",
    );
    await undo();
    check(
      "多选撤销",
      "撤销一次",
      "坐标 " + (await both()),
      (await both()) === "20px 和 140px",
    );
    await select("a");
    await field("X").fill("50+2");
    await select("b");
    check(
      "输入后切层",
      "a 的 X 输入 50+2，直接点击 b",
      "画布 " + (await both()) + "，b 的 X " + (await val("X")),
      (await both()) === "52px 和 140px" && (await val("X")) === "140",
    );
    await field("X").fill("1/0");
    await select("a");
    log(
      "非法输入后切层",
      "b 的 X 输入 1/0，直接点击 a",
      "画布 " +
        (await both()) +
        "，a 的 X " +
        (await val("X")) +
        "，错误标记 " +
        (await field("X").getAttribute("aria-invalid")),
      "部分",
    );
    await btn("切换图层锁定").click();
    await select("a", "b");
    log(
      "混合锁定",
      "选择锁定和未锁定的两个图层",
      "X 禁用=" +
        (await field("X").isDisabled()) +
        "，解锁提示 " +
        (await btn("切换图层锁定").getAttribute("data-tip")),
      "部分",
      await shot("locked"),
    );
  },
  true,
);
section(
  "gridbound",
  "网格边界",
  async ({
    p,
    panel,
    btn,
    field,
    val,
    select,
    shot,
    edit,
    option,
    input,
    undo,
    check,
    log,
    values,
    css,
    settle,
    summary,
  }) => {
    await select("grid");
    await summary(".track-editor", "列轨道转换");
    await option("第 1 列模式", "px");
    await input("第 1 列尺寸", 124);
    await input("自适应最小列宽", 120);
    log(
      "自适应列与轨道",
      "有手工列时指定自适应最小列宽",
      "列编辑器剩余 " +
        (await panel.locator(".track-editor").count()) +
        " 个，画布列宽 " +
        (await css("grid", "gridTemplateColumns")),
    );
    await input("自适应最小列宽", 0);
    await summary(".track-editor", "返回手工轨道");
    log(
      "恢复手工列",
      "清空自适应最小列宽",
      "首列单位和数值 " + (await values("第 1 列模式", "第 1 列尺寸")),
      "通过",
      await shot("restore"),
    );
    await select("g");
    await option("单元格位置", "explicit");
    await edit("起始列", 10);
    log(
      "越界列位置",
      "仅有两列时输入起始列 10",
      "面板 " +
        (await val("起始列")) +
        "，画布列定位 " +
        (await css("g", "gridColumn")) +
        "，提示 " +
        (await p.locator(".toast").allTextContents()),
      "问题",
      await shot("start"),
    );
    await edit("跨列数", 20);
    log(
      "越界跨列",
      "仅有两列时输入跨列数 20",
      "面板 " +
        (await val("跨列数")) +
        "，画布列定位 " +
        (await css("g", "gridColumn")) +
        "，提示 " +
        (await p.locator(".toast").allTextContents()),
      "问题",
      await shot("span"),
    );
  },
  true,
);
section(
  "presets",
  "画板预设",
  async ({ p, panel, select, shot, val, undo, check, log, values, settle }) => {
    await p.keyboard.press("f");
    const rows = panel.locator(".preset-row-btn");
    const expected = await rows.evaluateAll((els) =>
      els.map((el) => [
        el.querySelector("span").textContent,
        el.querySelector("small").textContent,
      ]),
    );
    for (const [i, [name, size]] of expected.entries()) {
      if (!(await rows.count())) await p.keyboard.press("f");
      const row = rows.nth(i);
      const group = row.locator("../..");
      if (!(await group.evaluate((el) => el.open)))
        await group.locator("summary").click();
      await row.click();
      const actual = (await val("宽度")) + "×" + (await val("高度"));
      check(
        name,
        "在预设中选取 " + size,
        "生成 " + (await val("名称")) + "，尺寸 " + actual,
        actual === size,
      );
      await undo();
      await p.keyboard.press("Escape");
      await settle();
    }
  },
  true,
);
section(
  "lost",
  "输入取消与恢复",
  async ({
    p,
    panel,
    btn,
    field,
    select,
    shot,
    val,
    undo,
    check,
    log,
    values,
    settle,
    css,
  }) => {
    await select("a");
    const f = field("X");
    const state = async () =>
      (await val("X")) + "，画布 left=" + (await css("a", "left"));
    await f.focus();
    for (let i = 0; i < 5; i++) await f.press("ArrowUp");
    const preview = await state();
    await f.press("Escape");
    await settle();
    log(
      "方向键编辑",
      "X 连按 5 次上键，Esc",
      "按键后 " + preview + "。Esc 后 " + (await state()) + "，逐次生效",
      "部分",
    );
    const stepped = Number(await val("X"));
    for (let i = 0; i < 3; i++) await f.press("ArrowUp");
    await f.press("Tab");
    await settle();
    check(
      "方向键连续调节",
      "X 从 " + stepped + " 连按 3 次上键，Tab",
      "变更后 " + (await state()),
      Number(await val("X")) === stepped + 3 &&
        (await css("a", "left")) === stepped + 3 + "px",
    );
    await undo();
    await settle();
    log(
      "方向键撤销",
      "点撤销",
      "撤销后 " + (await state()) + "，一次只退一格",
      "部分",
    );
    const prefix = f.locator("..").locator(".field-prefix");
    await prefix.scrollIntoViewIfNeeded();
    const r = await prefix.boundingBox();
    const before = await val("X");
    await p.mouse.move(r.x + 5, r.y + 8);
    await p.mouse.down();
    await p.mouse.move(r.x + 35, r.y + 8, { steps: 10 });
    await p.waitForTimeout(120);
    await p.keyboard.press("Escape");
    await p.mouse.up();
    await p.waitForTimeout(200);
    check(
      "拖动取消",
      "X 前缀拖动 30px，未松手时按 Esc",
      "起始 a 的 X=" +
        before +
        "，松手后选中 " +
        (await val("名称")) +
        "，其 X=" +
        (await val("X")) +
        "，原图层 a 的 left=" +
        (await css("a", "left")),
      (await val("名称")) === "a" && (await css("a", "left")) === before + "px",
      await shot("cancel", p),
    );
  },
  true,
);
const browser = await launchQaBrowser("chromium");
try {
  const selected = reviews.filter(
    (r) => !process.argv[2] || new RegExp(process.argv[2]).test(r.key),
  );
  const queue = [...selected];
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (queue.length) await execute(queue.shift());
    }),
  );
  const cases = [];
  for (const r of selected) {
    const info = await readFile(resolve(root, r.key + ".json"), "utf8")
      .then(JSON.parse)
      .catch(() => null);
    if (info) cases.push(...info.cases);
  }
  await writeFile(
    resolve(root, process.argv[2] ? "selection.json" : "cases.json"),
    JSON.stringify(cases, null, 2),
  );
  console.log(cases.length + " checks");
} finally {
  await browser.close();
}

// Run from the repository root against a local Forma editor. No profile, no remote calls.
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { strict as assert } from "node:assert";
import { unzipSync } from "fflate";
import { tsImport } from "tsx/esm/api";
import { resolve } from "node:path";

const origin = new URL(process.env.FORMA_URL || "http://127.0.0.1:5342");
if (!["localhost", "127.0.0.1"].includes(origin.hostname))
  throw Error("Use a local editor");
const engine = process.env.ENGINE || "chromium";
const root = resolve(
  process.env.GEOMETRY_OUTPUT || "output/interface-delivery/geometry",
  engine,
);
await mkdir(root, { recursive: true });
const { createNode, parseDocument } = await tsImport(
  "../../../../../src/domain/document.ts",
  import.meta.url,
);
const layer = (
  id,
  type,
  parentId,
  x,
  y,
  width,
  height,
  style = {},
  rest = {},
) => {
  const n = createNode(type, parentId);
  Object.assign(n, { id, name: id }, rest);
  Object.assign(n.style, { x, y, width, height, radius: 0, ...style });
  return n;
};
const doc = parseDocument({
  schemaVersion: 1,
  id: "geometry",
  name: "布局与导出验收",
  tokens: {},
  revision: 0,
  nodes: [
    layer(
      "board",
      "frame",
      null,
      80,
      80,
      393,
      852,
      { clipContent: true },
      { name: "iPhone 16" },
    ),
    layer("a", "rectangle", "board", 20, 20, 80, 40, {
      fill: "#2161cc",
      radius: 6,
      corners: { tl: 1, tr: 2, bl: 3, br: 4 },
      stroke: "#ff4455",
      strokeWidth: 2,
      strokeSides: { top: 3, right: 4, bottom: 5, left: 6 },
    }),
    layer("title", "text", "board", 20, 120, 160, 36, {}, { text: "验收" }),
    layer("flow", "frame", null, 560, 80, 460, 240, {
      layout: "row",
      padding: 12,
      gap: 12,
      insets: { left: 10, top: 14, right: 18, bottom: 22 },
    }),
    layer("x", "rectangle", "flow", 0, 0, 60, 32),
    layer("y", "rectangle", "flow", 0, 0, 60, 32),
    layer("grid", "frame", null, 560, 410, 480, 360, {
      layout: "grid",
      columns: 2,
    }),
    layer("g", "rectangle", "grid", 0, 0, 80, 40),
    layer("h", "rectangle", "grid", 0, 0, 80, 40),
    layer(
      "union",
      "group",
      null,
      560,
      850,
      120,
      120,
      {},
      { booleanOperation: "union" },
    ),
    layer("operand", "rectangle", "union", 0, 0, 80, 80),
    layer("other", "ellipse", "union", 40, 20, 80, 80),
  ],
});
const browser = await launchQaBrowser(engine);
const results = [];
async function test(key, run, narrow = false) {
  if (process.env.CASES && !process.env.CASES.split(",").includes(key)) return;
  const p = await browser.newPage({
    viewport: { width: narrow ? 1180 : 1400, height: narrow ? 548 : 980 },
    acceptDownloads: true,
  });
  const save = await observeUiIcons(
    p.context(),
    "geometry-" + engine + "-" + key,
  );
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin.origin
      ? r.continue()
      : r.abort(),
  );
  p.setDefaultTimeout(6500);
  const pageErrors = [];
  p.on("pageerror", (e) => pageErrors.push(e.message));
  const app = p.locator(".app:visible"),
    panel = app.locator(".right-panel");
  const button = (name, scope = p) =>
    scope.getByRole("button", { name, exact: true });
  const field = (name, scope = panel) =>
    scope.getByLabel(name, { exact: true });
  const row = (id) => app.locator('[data-layer-id="' + id + '"] .layer-main');
  const canvas = (id) =>
    app.locator('.canvas-stage [data-node-id="' + id + '"]').first();
  const select = async (...ids) => {
    for (const [i, id] of ids.entries()) {
      if (!(await row(id).count())) {
        const parent = doc.nodes.find((n) => n.id === id).parentId;
        if (parent)
          await app
            .locator('[data-layer-id="' + parent + '"] .tree-toggle')
            .click();
      }
      await row(id).click({ modifiers: i ? ["ControlOrMeta"] : [] });
    }
  };
  const edit = async (name, v, key = "Enter", scope = panel) => {
    const input = field(name, scope);
    await input.fill(String(v));
    await input.press(key);
  };
  const value = (name) => field(name).inputValue();
  const settle = () =>
    p.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        ),
    );
  const frames = [];
  const shot = async (name, target = panel) => {
    await p.mouse.move(390, 94);
    await settle();
    const file = key + "-" + name + ".png";
    await target.screenshot({
      path: resolve(root, file),
      animations: "disabled",
    });
    frames.push(file);
  };
  const undo = () => button("撤销").click();
  const result = { key, narrow, frames };
  try {
    await p.goto(new URL("?editor=1", origin).href);
    await app.locator('[data-testid="design-file-input"]').setInputFiles(
      {
        name: "geometry.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      },
      { timeout: 18000 },
    );
    await row("board").waitFor({ timeout: 12000 });
    if ((await app.getAttribute("data-theme")) !== (narrow ? "dark" : "light"))
      await button(narrow ? "切换深色主题" : "切换浅色主题").click();
    if (narrow)
      await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    const measurements = await run({
      p,
      app,
      panel,
      button,
      field,
      canvas,
      select,
      edit,
      value,
      settle,
      shot,
      undo,
    });
    assert.deepEqual(pageErrors, []);
    assert.ok(await panel.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    Object.assign(result, { pass: true, measurements });
  } catch (error) {
    Object.assign(result, {
      pass: false,
      error: String(error.stack),
      pageErrors,
    });
    await p
      .screenshot({ path: resolve(root, key + "-error.png") })
      .catch(() => {});
    process.exitCode = 1;
  } finally {
    save();
    await p.close();
  }
  results.push(result);
  console.log(JSON.stringify(result));
}
try {
  await test("drag", async ({
    p,
    select,
    field,
    value,
    edit,
    canvas,
    undo,
    shot,
    settle,
  }) => {
    await select("a");
    await edit("Y", 30);
    const coords = async () => [
      await value("X"),
      await value("Y"),
      ...(await canvas("a").evaluate((el) => [
        getComputedStyle(el).left,
        getComputedStyle(el).top,
      ])),
    ];
    const drag = async () => {
      const prefix = field("X").locator("..").locator(".field-prefix");
      await prefix.scrollIntoViewIfNeeded();
      const r = await prefix.boundingBox();
      await p.mouse.move(r.x + 5, r.y + 8);
      await p.mouse.down();
      await p.mouse.move(r.x + 35, r.y + 8, { steps: 8 });
      await settle();
    };
    await drag();
    const preview = await coords();
    await p.mouse.up();
    await settle();
    const release = await coords();
    await field("Y").click();
    const blur = await coords();
    for (const v of [preview, release, blur])
      assert.deepEqual(v, ["35", "30", "35px", "30px"]);
    await shot("blur", p);
    await undo();
    const first = await coords();
    assert.deepEqual(first, ["20", "30", "20px", "30px"]);
    await undo();
    const second = await coords();
    assert.deepEqual(second, ["20", "20", "20px", "20px"]);
    await drag();
    await p.keyboard.press("Escape");
    await p.mouse.up();
    await settle();
    assert.deepEqual(await coords(), second);
    return { preview, release, blur, first, second, cancelled: await coords() };
  });
  await test(
    "sides",
    async ({ select, button, value, edit, undo, shot, field }) => {
      const values = {};
      for (const [id, toggle, main, edges, expected] of [
        [
          "a",
          "独立圆角",
          "圆角",
          ["左上圆角", "右上圆角", "左下圆角", "右下圆角"],
          ["1", "2", "3", "4"],
        ],
        [
          "a",
          "独立边描边",
          "粗细",
          ["上描边", "右描边", "下描边", "左描边"],
          ["3", "4", "5", "6"],
        ],
        [
          "flow",
          "独立内边距",
          "内边距",
          ["左边距", "上边距", "右边距", "下边距"],
          ["10", "14", "18", "22"],
        ],
      ]) {
        await select(id);
        const read = () => Promise.all(edges.map(value));
        assert.deepEqual(await read(), expected);
        const flip = () => button(toggle).click();
        await flip();
        assert.equal(await value(main), "");
        assert.equal(await field(main).getAttribute("placeholder"), "多值");
        await field(main).evaluate((el) =>
          el.scrollIntoView({ block: "center" }),
        );
        await shot(main);
        await flip();
        assert.deepEqual(await read(), expected);
        await flip();
        await edit(main, 8);
        assert.equal(await value(main), "8");
        await undo();
        await flip();
        values[main] = await read();
        assert.deepEqual(values[main], expected);
      }
      return values;
    },
    true,
  );
  await test(
    "flow",
    async ({
      select,
      button,
      field,
      edit,
      canvas,
      value,
      shot,
      panel,
      settle,
    }) => {
      await select("flow");
      await edit("间距", -8);
      const gap = async () => {
        await settle();
        return (
          (await canvas("y").evaluate((e) => e.offsetLeft)) -
          (await canvas("x").evaluate((e) => e.offsetLeft + e.offsetWidth))
        );
      };
      assert.equal(await gap(), -8);
      const wrap = () => button("自动换行").click();
      await wrap();
      assert.equal(await gap(), 0);
      assert.equal(await value("间距"), "0");
      assert.equal(await value("行间距"), "0");
      assert.match(
        await field("间距").getAttribute("aria-description"),
        /最小间距为 0/,
      );
      await shot("wrap");
      await wrap();
      assert.equal(await value("间距"), "-8");
      await edit("间距", 24);
      await button("两端对齐间距 (Space between)").click();
      const current = await gap();
      assert.match(
        await field("间距").getAttribute("aria-description"),
        new RegExp("当前 " + current + " px"),
      );
      assert.match(await panel.innerText(), /最小间距/);
      await shot("space");
      return {
        wrap: 0,
        restored: -8,
        minimum: await value("间距"),
        actual: current,
      };
    },
    true,
  );
  await test("limits", async ({
    select,
    panel,
    field,
    edit,
    value,
    shot,
    button,
    undo,
  }) => {
    await select("a");
    await panel.locator("details.size-limits summary").click();
    await edit("最大宽度", 140);
    await edit("宽度", 200);
    assert.equal(await value("宽度"), "140");
    const hint = await field("宽度").getAttribute("aria-description");
    assert.match(hint, /设定 200.*最大 140/);
    for (const [name, n] of [
      ["最小宽度", 180],
      ["最小高度", 0],
      ["最大高度", 10001],
    ]) {
      await edit(name, n);
      assert.equal(await field(name).getAttribute("aria-invalid"), "true");
      assert.equal(await value(name), String(n));
      await field(name).press("Escape");
      assert.equal(await value(name), "");
    }
    await edit("最大宽度", "");
    assert.equal(await value("宽度"), "200");
    await undo();
    assert.equal(await value("宽度"), "140");
    await select("grid");
    await panel.locator(".breakpoint-editor summary").click();
    await button("添加断点").click();
    await button("添加断点").click();
    await edit("断点 2 最大宽度", 768);
    const repeated =
      await field("断点 2 最大宽度").getAttribute("aria-description");
    assert.match(repeated, /已存在 768/);
    await shot("duplicate");
    await field("断点 2 最大宽度").press("Escape");
    assert.equal(await value("断点 2 最大宽度"), "480");
    assert.match(
      await panel.locator(".breakpoint-editor summary").innerText(),
      /当前 ≤ 480/,
    );
    return { hint, repeated };
  });
  await test(
    "grid",
    async ({ select, field, edit, value, shot, panel, button, undo }) => {
      await select("g");
      await field("单元格位置").selectOption("explicit");
      await edit("起始列", 10);
      await edit("跨列数", 20);
      const summary = await field("起始列").getAttribute("aria-description");
      assert.match(summary, /当前 2 列，从第 1 列起跨 2 列/);
      await shot("span");
      await button("采用当前值").click();
      assert.deepEqual(
        [await value("起始列"), await value("跨列数")],
        ["1", "2"],
      );
      await undo();
      assert.deepEqual(
        [await value("起始列"), await value("跨列数")],
        ["10", "20"],
      );
      await select("grid");
      await panel.locator(".track-editor summary").click();
      await field("第 1 列模式").selectOption("auto");
      assert.equal(await field("第 1 列尺寸").count(), 0);
      await shot("auto");
      return { summary, adopted: [1, 2], undo: [10, 20] };
    },
    true,
  );
  await test("fonts", async ({
    select,
    panel,
    button,
    field,
    edit,
    value,
    shot,
    undo,
  }) => {
    await select("title");
    await panel.getByText("高级字体设置", { exact: true }).click();
    for (const [name, bad, good] of [
      ["可变字体轴", "abc", '"wght" 650'],
      ["OpenType 特性", '"liga" 1, "liga" 2', '"liga" 1'],
    ]) {
      for (const [text, key] of [
        [bad, "Enter"],
        ["a".repeat(513), "Tab"],
      ]) {
        await edit(name, text, key);
        assert.equal(await field(name).getAttribute("aria-invalid"), "true");
        assert.equal(await value(name), text);
        if (text === "abc") {
          await field(name).evaluate((el) =>
            el.scrollIntoView({ block: "center" }),
          );
          await shot("warning");
        }
        await field(name).press("Escape");
      }
      await button("填入" + name + "示例", panel).click();
      assert.match(await value(name), name === "可变字体轴" ? /wght/ : /liga/);
      await field(name).press("Escape");
      assert.equal(await value(name), "");
      await edit(name, good);
      assert.equal(await value(name), good);
      await undo();
      assert.equal(await value(name), "");
    }
    return { bad: "rejected", example: "discarded", valid: "undo" };
  });
  await test("styles", async ({ p, panel, field, button, shot, select }) => {
    await select("operand", "other");
    assert.ok(await button("用作矢量蒙版", panel).isDisabled());
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    await button("管理样式", panel).click();
    const modal = p.getByRole("dialog", { name: "变量与样式" });
    await field("新建样式类型", modal).selectOption("grid");
    await button("新建样式", modal).click();
    const style = await field("样式名称", modal).inputValue();
    assert.match(style, /网格样式/);
    await shot("created", modal);
    return { style, maskDisabled: true };
  });
  await test("export", async ({
    p,
    select,
    button,
    field,
    value,
    edit,
    panel,
    shot,
  }) => {
    await select("a");
    await field("导出倍率").selectOption("2");
    await button("添加导出配置").click();
    await button("切换导出预览").click();
    await field("导出倍率 2").selectOption("4");
    assert.equal(await value("导出后缀 2"), "");
    assert.equal(await field("导出后缀 2").getAttribute("placeholder"), "@4x");
    const preview = panel.locator(".fp-export-preview-meta .truncate");
    assert.equal(await preview.innerText(), "a@4x.png");
    await edit("导出后缀 2", "-mobile");
    await field("导出倍率 2").selectOption("2");
    assert.equal(await preview.innerText(), "a-mobile.png");
    await edit("导出后缀 2", "");
    assert.equal(await preview.innerText(), "a@2x-2.png");
    await preview.scrollIntoViewIfNeeded();
    await shot("preview");
    const download = async (target) => {
      const event = p.waitForEvent("download");
      await target.click();
      const zip = unzipSync(await readFile(await (await event).path()));
      return Object.entries(zip).map(([path, data]) => [
        path,
        Buffer.from(data).readUInt32BE(16),
        Buffer.from(data).readUInt32BE(20),
      ]);
    };
    const direct = await download(button("导出所选图层"));
    const dialog = p.getByRole("dialog", { name: "批量导出素材" });
    await button("批量导出切图与切片").click();
    await dialog.waitFor();
    const all = dialog.locator(".fp-modal-toolbar input");
    await dialog.locator(".fp-batch-item input").first().click();
    assert.ok(await all.evaluate((el) => el.indeterminate));
    await shot("partial", dialog);
    await all.click();
    const batch = await download(dialog.locator(".primary"));
    assert.deepEqual(direct, [
      ["a@2x.png", 160, 80],
      ["a@2x-2.png", 160, 80],
    ]);
    assert.deepEqual(batch, direct);
    return { direct, batch, partial: true };
  });
} finally {
  await browser.close();
}
await writeFile(
  resolve(root, "results.json"),
  JSON.stringify({ engine, results }, null, 2) + "\n",
);

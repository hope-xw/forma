// From the repository root, run npm run build and then node scripts/check-mixed-revision.mjs.
// All inputs are local. Only freshly exported Forma projects are built and run.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { register } from "tsx/esm/api";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { preview } from "vite";
import { launchQaBrowser } from "./qa-browser.mjs";
const widths = [375, 390, 768, 1024, 1440],
  themes = ["light", "dark"];
const viewport = { width: 1720, height: 1024 };
const engine = process.env.BROWSER_ENGINE || "chromium";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const start = (root) =>
  preview({
    root,
    configFile: false,
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 0 },
  });
const url = (host) => "http://127.0.0.1:" + host.httpServer.address().port;
const button = (page, name) =>
  page
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .last();
const screen = (page, id) =>
  page.locator('[data-active-screen] [data-design-id="' + id + '"]');
const textAfter = "已付款";
// Developer-owned callback and a separate local module survive a second
// delivery. Record actual click order, including accidental double dispatch.
const business = {
  "src/business.ts": `import type { DesignAction } from "./FormaRuntime";
import { record } from "./order-events";
export const onDesignAction: DesignAction = (id) => record(id);
`,
  "src/order-events.ts": `export function record(id: string) {
  const state = document.body.dataset;
  state.orderEvents = [state.orderEvents, id].filter(Boolean).join(",");
}
`,
};
const errors = [];
const output = process.env.FORMA_MIXED_OUTPUT;
async function archive(file, bytes) {
  if (!output) return;
  await mkdir(output, { recursive: true });
  await writeFile(path.join(output, file), bytes);
}

async function fixture() {
  const unregister = register();
  try {
    const { createNode, parseDocument } =
      await import("../src/domain/document.ts");
    const { transact } = await import("../src/domain/commands.ts");
    const { promoteSelectionToLibrary } =
      await import("../src/domain/library-promotion.ts");
    const { instantiateComponent } = await import("../src/domain/library.ts");
    const { designSystem } = JSON.parse(
      await readFile("public/examples/aura-showcase.forma.json", "utf8"),
    );
    const node = (
      id,
      type,
      parentId,
      style,
      text = "",
      variableBindings = {},
    ) => {
      const n = createNode(type, parentId);
      Object.assign(n, { id, name: id, text, variableBindings });
      Object.assign(n.style, {
        padding: 0,
        gap: 0,
        radius: 0,
        width: 180,
        height: 28,
        fontSize: 16,
        ...style,
      });
      return n;
    };
    const fluid = {
      width: 1024,
      height: 580,
      viewportWidth: true,
      layout: "column",
      gap: 16,
      padding: 32,
      layoutBreakpoints: [
        { maxWidth: 768, padding: 24 },
        { maxWidth: 480, padding: 16, gap: 12 },
      ],
    };
    const link = (id, parentId, text, action) => ({
      ...node(
        id,
        "button",
        parentId,
        { width: 140, height: 44, radius: 10, color: "#ffffff" },
        text,
        { fill: "brandPrimary" },
      ),
      interaction: { actions: [action] },
    });
    let doc = parseDocument({
      schemaVersion: 1,
      id: "mixed-orders",
      name: "订单跟踪",
      revision: 0,
      tokens: {},
      designSystem,
      nodes: [
        {
          ...node("Orders", "frame", null, fluid, "", { fill: "bgCanvas" }),
          interaction: { flow: "订单中心" },
        },
        node(
          "Title",
          "text",
          "Orders",
          { widthMode: "fill", fontWeight: 700, fontSize: 24, height: 36 },
          "订单中心",
          { color: "textPrimary" },
        ),
        node(
          "Intro",
          "text",
          "Orders",
          { widthMode: "fill", lineHeight: 22, height: 68 },
          "订单状态改变后会在这里更新。如需修改收件地址或配送时间，请进入订单详情联系商家。",
          { color: "textSecondary" },
        ),
        node("List", "frame", "Orders", {
          layout: "column",
          widthMode: "fill",
          height: 110,
          gap: 8,
          fillOpacity: 0,
        }),
        link("Open", "Orders", "查看详情", {
          kind: "navigate",
          target: "Detail",
        }),
        node(
          "OrderCard",
          "frame",
          null,
          {
            layout: "row",
            gap: 12,
            width: 330,
            height: 96,
            padding: 14,
            alignY: "center",
            radius: 12,
          },
          "",
          { fill: "bgSurface" },
        ),
        node(
          "OrderRef",
          "text",
          "OrderCard",
          { widthMode: "fill", height: 28, fontWeight: 600 },
          "订单 A-1024",
          { color: "textPrimary" },
        ),
        node(
          "Badge",
          "frame",
          null,
          {
            layout: "row",
            width: 96,
            height: 36,
            alignX: "center",
            alignY: "center",
            radius: 18,
          },
          "",
          { fill: "brandSoft" },
        ),
        node(
          "State",
          "text",
          "Badge",
          { width: 72, height: 24, fontSize: 14, textAlign: "center" },
          "待付款",
          { color: "brandPrimary" },
        ),
      ],
      activePage: "orders",
      pages: [
        { id: "orders", name: "订单中心" },
        {
          id: "details",
          name: "交易明细",
          nodes: [
            {
              ...node("Detail", "frame", null, fluid, "", { fill: "bgCanvas" }),
              interaction: { flow: "交易明细" },
            },
            node(
              "DetailTitle",
              "text",
              "Detail",
              { widthMode: "fill", height: 32 },
              "订单 A-1024 详情",
              { color: "textPrimary" },
            ),
            link("Home", "Detail", "所有订单", {
              kind: "navigate",
              target: "Orders",
            }),
            link("Back", "Detail", "上一步", { kind: "back" }),
          ],
        },
      ],
    });
    function apply(operations) {
      doc = transact(doc, { baseRevision: doc.revision, operations });
    }
    for (const [source, parent] of [
      ["Badge", "OrderCard"],
      ["OrderCard", "List"],
    ]) {
      const component = promoteSelectionToLibrary(doc, source, {
        projectId: "orders",
        componentName: source,
      });
      apply(component.operations);
      const instance = instantiateComponent(
        doc,
        doc.libraries[component.library.id],
        component.componentId,
        component.variantId,
        parent,
        { x: 0, y: 0 },
      );
      apply(instance.operations);
      apply([{ type: "remove", id: source }]);
      if (parent === "List")
        apply([
          {
            type: "update",
            id: instance.id,
            patch: {},
            style: { widthMode: "fill" },
          },
        ]);
    }
    const outer = doc.nodes.find((n) => n.name === "OrderCard");
    const badge = doc.nodes.find((n) => n.name === "Badge");
    assert.ok(outer?.instance && badge?.nestedSlot && badge?.nestedSource);
    return doc;
  } finally {
    unregister();
  }
}

async function menu(page, item) {
  await page.getByLabel("文件菜单", { exact: true }).last().click();
  await button(page, item).click();
}
async function choose(page, item, name, bytes) {
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    menu(page, item),
  ]);
  await picker.setFiles({
    name,
    mimeType: name.endsWith(".json") ? "application/json" : "application/zip",
    buffer: Buffer.from(bytes),
  });
}
async function download(page, item) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    menu(page, item),
  ]);
  return readFile(await file.path());
}
const project = (page) => download(page, "导出整个文件为 React 项目…");
const save = (page) => download(page, "保存本地副本 (.forma)");
const native = (bytes) =>
  JSON.parse(strFromU8(unzipSync(bytes)["document.json"]));
async function fresh(browser) {
  const p = await browser.newPage({ viewport });
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
async function open(browser, host, name, bytes) {
  const page = await fresh(browser);
  await page.goto(url(host) + "/?editor=1");
  await page.locator(".editor-canvas:visible").waitFor();
  await choose(page, "打开设计文件…", name, bytes);
  await page
    .locator('[data-layer-id="Orders"]')
    .last()
    .waitFor({ state: "attached" });
  await page.getByLabel("模式 Theme", { exact: true }).last().waitFor();
  return page;
}
async function writeBack(page, state) {
  const files = unzipSync(await project(page));
  for (const [name, source] of Object.entries(business))
    files[name] = strToU8(source);
  const originalProject = zipSync(files);
  const before = JSON.parse(strFromU8(files["design.forma.json"]));
  for (const key of ["src/Page1.tsx", "src/Page2.tsx"]) {
    const src = strFromU8(files[key]);
    const block = src.match(/const nodes: RuntimeNode\[\] = (\[[\s\S]+?\n\]);/);
    assert.ok(block, key);
    const tree = JSON.parse(block[1]);
    const flat = (rows) => rows.flatMap((n) => [n, ...flat(n.children)]);
    const row = flat(tree).find((n) => n.id === state);
    assert.equal(row.text, "待付款");
    row.text = textAfter;
    files[key] = strToU8(src.replace(block[1], JSON.stringify(tree, null, 2)));
  }
  const modified = zipSync(files);
  const review = async () => {
    await choose(page, "从 React 工程回写设计稿…", "orders.zip", modified);
    const dialog = page.getByRole("dialog", { name: "React 工程回写" });
    await dialog.waitFor();
    const reviewText = await dialog.innerText();
    assert.doesNotMatch(reviewText, /与当前设计冲突/);
    const skipped = reviewText.split("未映射的代码")[1];
    assert.ok(skipped);
    assert.deepEqual(
      skipped.match(/src\/[^ ]+\.ts(x)?/g)?.sort(),
      Object.keys(business).sort(),
    );
    return dialog;
  };
  const dialog = await review();
  const summary = await dialog.innerText();
  assert.match(summary, /1 项改动/);
  await button(dialog, "仅应用已识别改动").click();
  const repeat = await review();
  assert.match(await repeat.innerText(), /0 项改动/);
  await button(repeat, "关闭").click();
  return { summary, before, originalProject };
}
async function updateProject(page, original) {
  const pending = page.waitForEvent("download");
  await choose(page, "更新已有 React 工程…", "developer.zip", original);
  const revised = await readFile(await (await pending).path());
  const files = unzipSync(revised);
  for (const [name, source] of Object.entries(business))
    assert.equal(strFromU8(files[name]), source, name);
  return revised;
}
async function build(root, bytes) {
  const files = unzipSync(bytes);
  for (const [file, content] of Object.entries(files)) {
    if (file.endsWith("/")) continue;
    const dest = path.resolve(root, file);
    assert.ok(dest.startsWith(root + path.sep));
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, content);
  }
  const components = Object.keys(files).filter((file) =>
    file.startsWith("src/components/"),
  );
  assert.ok(components.length >= 2);
  for (const args of [
    [
      "install",
      "--offline",
      "--ignore-scripts",
      "--no-fund",
      "--no-audit",
      "--include=dev",
    ],
    ["run", "build"],
  ])
    execFileSync("npm", args, { cwd: root, stdio: "pipe" });
  return { components, sha256: hash(bytes), built: true };
}

async function measure(page, ids, width, theme, source) {
  const canvas = source === "canvas";
  const attr = canvas ? "data-node-id" : "data-design-id";
  const selector = canvas
    ? '.editor-canvas:visible [data-node-id="Orders"]'
    : '[data-active-screen] [data-design-id="Orders"]';
  const board = page.locator(selector).last();
  await board.waitFor({ state: "attached" });
  const result = await board.evaluate(
    async (root, { attr, ids, width }) => {
      await document.fonts.ready;
      const byId = (id) =>
        id === root.getAttribute(attr)
          ? root
          : root.querySelector("[" + attr + '="' + id + '"]');
      const frame = () =>
        new Promise((resolve) => requestAnimationFrame(resolve));
      for (let n = 0; n < 60; n++) {
        await frame();
        if (
          root.offsetWidth === width &&
          byId(ids.State) &&
          parseFloat(getComputedStyle(root).paddingLeft) ===
            (width <= 480 ? 16 : width <= 768 ? 24 : 32)
        )
          break;
      }
      await frame();
      const box = root.getBoundingClientRect(),
        scale = box.width / root.offsetWidth;
      const round = (x) => Math.round((x / scale) * 100) / 100;
      const rgb = (c) => {
        const ctx = document.createElement("canvas").getContext("2d");
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
        return (
          "#" +
          Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (v) =>
            v.toString(16).padStart(2, "0"),
          ).join("")
        );
      };
      const rows = {};
      for (const [name, id] of Object.entries(ids)) {
        const el = byId(id);
        if (!el) throw Error("Missing layer " + id);
        const rect = el.getBoundingClientRect(),
          style = getComputedStyle(el);
        const row = {
          box: [rect.x - box.x, rect.y - box.y, rect.width, rect.height].map(
            round,
          ),
        };
        if (["Orders", "OrderCard", "Badge", "Open"].includes(name))
          row.fill = rgb(style.backgroundColor);
        if (["Title", "Intro", "OrderRef", "State"].includes(name)) {
          row.text = el.textContent;
          row.color = rgb(style.color);
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const lines = new Set();
          let current;
          while ((current = walker.nextNode())) {
            if (!current.textContent.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(current);
            for (const r of range.getClientRects())
              if (r.width && r.height)
                lines.add(Math.round((r.y - rect.y) / scale));
          }
          row.lines = lines.size;
        }
        rows[name] = row;
      }
      return rows;
    },
    { attr, ids, width },
  );
  const colors =
    theme === "dark"
      ? ["#0b0d14", "#131724", "#221b47", "#7c5cff", "#f5f7ff", "#96a0bc"]
      : ["#f7f8fc", "#ffffff", "#eeebff", "#6344f5", "#111629", "#5c6682"];
  const prefix = source + " " + theme + " " + width;
  assert.deepEqual(
    [
      result.Orders.fill,
      result.OrderCard.fill,
      result.Badge.fill,
      result.State.color,
      result.Title.color,
      result.Intro.color,
    ],
    colors,
    prefix,
  );
  assert.equal(result.Open.fill, colors[3], prefix);
  assert.equal(result.State.text, textAfter, prefix);
  assert.equal(result.State.lines, 1, prefix);
  assert.ok(result.Intro.lines >= 1, prefix);
  const pad = width <= 480 ? 16 : width <= 768 ? 24 : 32;
  assert.equal(result.Orders.box[2], width, prefix);
  assert.ok(
    Math.abs(result.OrderCard.box[2] - (width - 2 * pad)) <= 1,
    prefix + " " + JSON.stringify(result.OrderCard),
  );
  assert.ok(Math.abs(result.OrderCard.box[0] - pad) <= 1, prefix);
  return result;
}
function compare(expected, actual, context) {
  let max = 0;
  for (const [key, { box, ...attrs }] of Object.entries(expected)) {
    const { box: other, ...values } = actual[key];
    assert.deepEqual(values, attrs, context + " " + key);
    for (const [i, v] of box.entries())
      max = Math.max(max, Math.abs(v - other[i]));
  }
  assert.ok(
    max <= 1,
    context + " max CSS px " + max + " " + JSON.stringify({ expected, actual }),
  );
  return Number(max.toFixed(2));
}
async function measureCanvas(page, ids, theme) {
  const result = {};
  await button(page, "选择图层 Orders").click();
  const field = page.getByRole("textbox", { name: "宽度", exact: true }).last();
  for (const width of widths) {
    await field.fill(String(width));
    await field.press("Enter");
    result[width] = await measure(page, ids, width, theme, "canvas");
  }
  return result;
}
async function measureRuntime(page, host, ids, theme) {
  const result = {};
  for (const entry of ["Orders", "Detail"]) {
    if (!host) {
      if (entry === "Detail")
        await page
          .locator(".page-name:visible")
          .filter({ hasText: "交易明细" })
          .click();
      await button(page, "预览").click();
      await page.getByLabel("缩放模式", { exact: true }).selectOption("100");
    }
    for (const width of widths) {
      result[width] ??= {};
      const record = result[width];
      if (host) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(url(host) + "/?width=" + width + "#screen=" + entry);
      } else {
        await page
          .getByLabel("预览视口宽度", { exact: true })
          .selectOption(String(width));
        await page.getByLabel("预览流程", { exact: true }).selectOption(entry);
      }
      if (entry === "Detail") await screen(page, "Home").click();
      const read = () =>
        measure(page, ids, width, theme, host ? "react" : "preview");
      record[entry === "Orders" ? "direct" : "cross"] = await read();
      if (entry === "Orders") {
        if (output && host && (width === 390 || width === 1440)) {
          await archive(
            "orders-" + theme + "-" + width + ".png",
            await screen(page, "Orders").screenshot({
              animations: "disabled",
              scale: "css",
            }),
          );
        }
        await screen(page, "Open").click();
        await screen(page, "Back").click();
        record.back = await read();
      }
      if (host)
        assert.equal(
          await page.evaluate(() => document.body.dataset.orderEvents),
          entry === "Orders" ? "Open,Back" : "Home",
        );
    }
    if (!host) await button(page, "关闭预览").click();
  }
  return result;
}

async function run(browser, editor, work) {
  const doc = await fixture();
  const ids = Object.fromEntries(doc.nodes.map((n) => [n.name, n.id]));
  assert.equal(Object.keys(ids).length, doc.nodes.length);
  const report = {
    version: JSON.parse(await readFile("package.json", "utf8")).version,
    browser: browser.version(),
    engine,
    arch: process.arch,
    platform: process.platform,
    editorViewport: viewport,
    widths,
    ids,
    entries: ["direct", "cross", "back"],
    themes: {},
    cells: [],
  };
  const first = await open(
    browser,
    editor,
    "orders.forma.json",
    Buffer.from(JSON.stringify(doc)),
  );
  await button(first, "选择图层 Title").click();
  await first.getByText("文本内容", { exact: true }).last().click();
  const text = first.locator(".advanced-properties textarea:visible").last();
  await text.fill("我的订单");
  await text.blur();
  const { summary, before, originalProject } = await writeBack(
    first,
    ids.State,
  );
  report.review = summary;
  assert.equal(before.nodes.find((n) => n.id === ids.Title).text, "我的订单");
  const saved = await save(first);
  const reviewed = native(saved);
  await first.close();
  const changed = reviewed.nodes.find((n) => n.id === ids.State);
  assert.equal(changed.text, textAfter);
  assert.ok(changed.instanceOverrides.includes("text"));
  assert.deepEqual(reviewed.libraries, before.libraries);
  assert.deepEqual(reviewed.designSystem, before.designSystem);
  assert.deepEqual(
    reviewed.nodes.filter((n) => n.id !== ids.State),
    before.nodes.filter((n) => n.id !== ids.State),
  );
  report.override = {
    text: changed.text,
    fields: changed.instanceOverrides,
    nestedSource: reviewed.nodes.find((n) => n.id === ids.Badge).nestedSource,
  };
  for (const theme of themes) {
    const pick = await open(browser, editor, "reviewed.forma", saved);
    const mode = pick.getByLabel("模式 Theme", { exact: true }).last();
    await mode.selectOption(theme);
    const bytes = await save(pick);
    await pick.close();
    const page = await open(browser, editor, theme + ".forma", bytes);
    const out = await updateProject(page, originalProject);
    const check = JSON.parse(strFromU8(unzipSync(out)["design.forma.json"]));
    assert.deepEqual(check.nodes, reviewed.nodes);
    assert.deepEqual(check.pages, reviewed.pages);
    assert.deepEqual(check.libraries, reviewed.libraries);
    assert.deepEqual(
      check.designSystem.variables,
      reviewed.designSystem.variables,
    );
    assert.equal(check.designSystem.activeModes.theme, theme);
    const folder = path.join(work, theme);
    const details = (report.themes[theme] = {
      savedSha256: hash(bytes),
      reopened: true,
      react: await build(folder, out),
    });
    await archive("orders-" + theme + ".forma", bytes);
    await archive("orders-" + theme + "-react.zip", out);
    const host = await start(folder);
    const runtime = await fresh(browser);
    try {
      const canvas = await measureCanvas(page, ids, theme);
      const previewPage = await open(
        browser,
        editor,
        "play-" + theme + ".forma",
        bytes,
      );
      const previewRows = await measureRuntime(previewPage, null, ids, theme);
      await previewPage.close();
      const reactRows = await measureRuntime(runtime, host, ids, theme);
      details.business = {
        preserved: Object.keys(business),
        perWidth: [["Open", "Back"], ["Home"]],
        widths,
      };
      details.canvas = canvas;
      assert.ok(canvas[375].Intro.lines > canvas[1440].Intro.lines);
      for (const width of widths)
        for (const entry of report.entries) {
          const p = previewRows[width][entry],
            r = reactRows[width][entry];
          const label = theme + " " + width + " " + entry;
          report.cells.push({
            theme,
            width,
            entry,
            canvasToPreview: compare(
              canvas[width],
              p,
              label + " canvas-preview",
            ),
            previewToReact: compare(p, r, label + " preview-react"),
            canvasToReact: compare(canvas[width], r, label + " canvas-react"),
            lines: p.Intro.lines,
            status: p.State.text,
            card: p.OrderCard.box,
            previewSha256: hash(JSON.stringify(p)),
            reactSha256: hash(JSON.stringify(r)),
          });
        }
    } finally {
      await runtime.close();
      await page.close();
      await host.close();
    }
  }
  assert.deepEqual(errors, []);
  assert.equal(report.cells.length, 30);
  report.maxCssPx = Math.max(
    ...report.cells.flatMap((x) => [
      x.canvasToPreview,
      x.previewToReact,
      x.canvasToReact,
    ]),
  );
  report.pageErrors = errors;
  return report;
}
const work = await mkdtemp(path.join(tmpdir(), "forma-mixed-"));
let editor, browser;
try {
  editor = await start(process.cwd());
  browser = await launchQaBrowser(engine);
  const report = await run(browser, editor, work);
  const json = JSON.stringify(report, null, 2) + "\n";
  if (process.env.FORMA_MIXED_REPORT)
    await writeFile(process.env.FORMA_MIXED_REPORT, json);
  console.log(json);
} finally {
  await browser?.close();
  await editor?.close();
  await rm(work, { recursive: true, force: true });
}

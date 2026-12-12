// Run from the repository root after npm run build. Uses only the local build,
// an Aura fixture and its own exports. npm install uses the offline cache.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { strToU8, strFromU8, zipSync, unzipSync } from "fflate";
import { preview } from "vite";
import { launchQaBrowser } from "./qa-browser.mjs";

const local = (root) =>
  preview({
    root,
    configFile: false,
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 0 },
  });
const url = (server) => "http://127.0.0.1:" + server.httpServer.address().port;
const engine = process.env.BROWSER_ENGINE || "chromium";
// This test hashes whole PNGs. In Chrome, GPU tiles can round the same
// overlapping glows differently after scrolling. Keep exact equality and
// use a single raster path for both the preview and the delivered project.
const softwareRaster =
  engine === "chromium" && process.env.FORMA_FLOW_RASTER !== "default";
const button = (page, name) =>
  page
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .last();
const layer = (page, id) =>
  page.locator('[data-active-screen] [data-design-id="' + id + '"]').first();
const desktop = "mkt-desktop",
  workspace = "ws-desktop",
  mobile = "mkt-mobile";
const hash = (data) => createHash("sha256").update(data).digest("hex");
const readNative = (data) =>
  JSON.parse(strFromU8(unzipSync(data)["document.json"]));
const frame = (doc) => doc.nodes.find((n) => n.id === desktop);
const fileMenu = async (page, item) => {
  await page.getByLabel("文件菜单", { exact: true }).last().click();
  await button(page, item).click();
};
async function download(page, item) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    fileMenu(page, item),
  ]);
  return readFile(await file.path());
}
const project = (page) => download(page, "导出整个文件为 React 项目…");
const native = (page) => download(page, "保存本地副本 (.forma)");
async function choose(page, item, name, bytes) {
  const [input] = await Promise.all([
    page.waitForEvent("filechooser"),
    fileMenu(page, item),
  ]);
  await input.setFiles({
    name,
    mimeType: name.endsWith(".json") ? "application/json" : "application/zip",
    buffer: Buffer.from(bytes),
  });
}
async function open(browser, host, name, bytes) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(12000);
  await page.goto(url(host) + "/?editor=1");
  await page.locator(".editor-canvas:visible").waitFor();
  await choose(page, "打开设计文件…", name, bytes);
  await page
    .locator('[data-layer-id="scope-outer"]')
    .last()
    .waitFor({ state: "attached" });
  return page;
}

async function fixture() {
  const doc = JSON.parse(
    await readFile("public/examples/aura-showcase.forma.json", "utf8"),
  );
  const board = frame(doc);
  const section = (id, parentId, theme) => ({
    id,
    parentId,
    name: id,
    type: "section",
    hidden: false,
    locked: false,
    text: "",
    style: {
      x: 0,
      y: 0,
      width: 1450,
      height: 2150,
      fill: "#f0f0f0",
      color: "#222222",
      fontSize: 16,
      padding: 0,
      gap: 0,
      radius: 0,
      layout: "free",
    },
    variableModes: { theme },
  });
  doc.nodes.unshift(
    section("scope-outer", null, "dark"),
    section("scope-inner", "scope-outer", "light"),
  );
  board.parentId = "scope-inner";
  board.style.height = 760; // Give the vertical scroller real overflow.
  board.interaction = {
    ...board.interaction,
    scroll: "vertical",
    actions: [{ kind: "navigate", target: workspace }],
  };
  return Buffer.from(JSON.stringify(doc));
}

function program(files, index) {
  const key = "src/Page" + index + ".tsx";
  const source = strFromU8(files[key]);
  const match = source.match(/const program: Program = ([\s\S]+?\n\});/);
  assert.ok(match);
  return { key, source, raw: match[1], value: JSON.parse(match[1]) };
}
function change(files, diverge = false) {
  const changed = { ...files };
  for (const i of [1, 2]) {
    const { key, source, raw, value } = program(files, i);
    const action = value.rules[desktop].actions[0];
    assert.equal(action.target, workspace);
    action.target = diverge && i === 2 ? "ws-deploy-modal" : mobile;
    changed[key] = strToU8(source.replace(raw, JSON.stringify(value, null, 2)));
  }
  return zipSync(changed);
}
async function review(page, bytes) {
  await choose(page, "从 React 工程回写设计稿…", "edited.zip", bytes);
  const dialog = page.getByRole("dialog", { name: "React 工程回写" });
  await dialog.waitFor();
  return dialog;
}

async function verifyBoard(page) {
  const el = layer(page, desktop);
  await el.waitFor();
  const values = await el.evaluate(async (root) => {
    await document.fonts.ready;
    const style = getComputedStyle(root);
    const rgba = (color) => {
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    };
    root.scrollTop = 96;
    await new Promise((r) => requestAnimationFrame(r));
    const scrolled = root.scrollTop;
    root.scrollTop = 0;
    await new Promise((r) => requestAnimationFrame(r));
    return {
      overflowY: style.overflowY,
      scrolled,
      background: rgba(style.backgroundColor),
      title: rgba(
        getComputedStyle(
          root.querySelector('[data-design-id="mkt-brand-name"]'),
        ).color,
      ),
    };
  });
  assert.deepEqual(values, {
    overflowY: "auto",
    scrolled: 96,
    background: [247, 248, 252, 255],
    title: [17, 22, 41, 255],
  });
  // The preview fits to its dialog while the exported route fills the
  // browser. Check each surface against its own direct-entry screenshot.
  const image = await el.screenshot({ animations: "disabled", scale: "css" });
  values.image = {
    width: image.readUInt32BE(16),
    height: image.readUInt32BE(20),
    pngSha256: hash(image),
  };
  return values;
}
async function play(page, viaWorkspace) {
  if (viaWorkspace) await layer(page, "ws-brand-row").click();
  const entered = await verifyBoard(page);
  await layer(page, desktop).click({ position: { x: 8, y: 8 } });
  await layer(page, mobile).waitFor();
  await layer(page, "mkt-mob-cta").click();
  await layer(page, workspace).waitFor();
  await layer(page, "ws-brand-row").click();
  const returned = await verifyBoard(page);
  assert.deepEqual(entered, returned);
  return {
    route: [
      ...(viaWorkspace ? [workspace] : []),
      desktop,
      mobile,
      workspace,
      desktop,
    ],
    entered,
    returned,
  };
}
async function verifyReact(browser, bytes, root) {
  const files = unzipSync(bytes);
  for (const [file, content] of Object.entries(files)) {
    if (file.endsWith("/")) continue;
    const dest = path.resolve(root, file);
    assert.ok(dest.startsWith(root + path.sep));
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, content);
  }
  for (const args of [
    [
      "install",
      "--offline",
      "--include=dev",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
    ],
    ["run", "build"],
  ])
    execFileSync("npm", args, { cwd: root, stdio: "pipe" });
  const host = await local(root);
  try {
    const result = { sha256: hash(bytes), built: true };
    for (const id of [desktop, workspace]) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      page.setDefaultTimeout(12000);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(url(host) + "/#screen=" + id);
      result[id] = await play(page, id === workspace);
      assert.deepEqual(errors, []);
      await page.close();
    }
    assert.deepEqual(result[desktop].entered, result[workspace].entered);
    return result;
  } finally {
    await host.close();
  }
}

async function run(browser, host, work) {
  const page = await open(browser, host, "flow.forma.json", await fixture());
  const files = unzipSync(await project(page));
  const before = JSON.parse(strFromU8(files["design.forma.json"]));
  const baseline = frame(before).interaction;
  const expected = {
    ...baseline,
    actions: [{ kind: "navigate", target: mobile }],
  };
  const report = {
    version: JSON.parse(await readFile("package.json", "utf8")).version,
    browser: browser.version(),
    raster: softwareRaster ? "software" : "default",
    engine,
    platform: process.platform,
    arch: process.arch,
    viewport: [1440, 900],
    baseline,
  };
  const conflict = await review(page, change(files, true));
  report.conflict = await conflict.innerText();
  assert.match(report.conflict, /与当前设计冲突/);
  assert.ok(await button(conflict, "应用到原设计稿").isDisabled());
  await button(conflict, "关闭").click();
  const modified = change(files);
  const dialog = await review(page, modified);
  report.review = await dialog.innerText();
  assert.doesNotMatch(report.review, /与当前设计冲突|未映射的代码/);
  assert.match(report.review, /1 项改动/);
  await button(dialog, "应用到原设计稿").click();
  await button(page, "撤销").click();
  report.undo = frame(readNative(await native(page))).interaction;
  assert.deepEqual(report.undo, baseline);
  await button(page, "重做").click();
  const saved = await native(page);
  report.saved = frame(readNative(saved)).interaction;
  assert.deepEqual(report.saved, expected);
  await page.close();
  const reopened = await open(browser, host, "flow.forma", saved);
  const repeat = await review(reopened, modified);
  report.repeat = await repeat.innerText();
  assert.match(report.repeat, /0 项改动/);
  assert.doesNotMatch(report.repeat, /与当前设计冲突|未映射的代码/);
  await button(repeat, "关闭").click();
  const bytes = await project(reopened);
  const output = unzipSync(bytes);
  const after = JSON.parse(strFromU8(output["design.forma.json"]));
  frame(before).interaction = expected;
  for (const key of ["nodes", "pages", "designSystem"])
    assert.deepEqual(after[key], before[key]);
  report.reopened = {
    interaction: frame(after).interaction,
    layers:
      after.nodes.length +
      after.pages.reduce((sum, p) => sum + (p.nodes?.length ?? 0), 0),
  };
  report.flows = program(output, 1).value.flows;
  assert.equal(report.flows.length, 3);
  for (const index of [1, 2]) {
    const generated = program(output, index).value;
    assert.deepEqual(generated.flows, program(files, index).value.flows);
    assert.deepEqual(generated.rules[desktop].actions, expected.actions);
  }
  report.preview = {};
  for (const id of [desktop, workspace]) {
    if (id === workspace)
      await reopened
        .locator(".page-name:visible")
        .filter({ hasText: "SaaS Analytics" })
        .click();
    await button(reopened, "预览").click();
    report.preview[id] = await play(reopened, id === workspace);
    await button(reopened, "关闭预览").click();
  }
  assert.deepEqual(
    report.preview[desktop].entered,
    report.preview[workspace].entered,
  );
  await reopened.close();
  report.react = await verifyReact(browser, bytes, work);
  return report;
}
const work = await mkdtemp(path.join(tmpdir(), "forma-flow-qa-"));
let host, browser;
try {
  host = await local(process.cwd());
  browser = await launchQaBrowser(engine, { softwareRaster });
  const report = await run(browser, host, work);
  const json = JSON.stringify(report, null, 2) + "\n";
  if (process.env.FORMA_FLOW_REPORT)
    await writeFile(process.env.FORMA_FLOW_REPORT, json);
  console.log(json);
} finally {
  await browser?.close();
  await host?.close();
  await rm(work, { recursive: true, force: true });
}

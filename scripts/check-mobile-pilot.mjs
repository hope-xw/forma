import {
  runtimeModules,
  playerModules,
  sourcePath,
} from "../src/compiler/runtime-sources.ts";
// Run after npm run build. Generate all five ZIPs from the editor in this run.
// See the 3B pilot report for physical-device exclusions and simulator steps.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cp, mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { constants, runInThisContext } from "node:vm";
import { strFromU8, unzipSync } from "fflate";
import { preview } from "vite";
import { devices } from "playwright";
import { launchQaBrowser } from "./qa-browser.mjs";
import { checkOrders } from "./mobile-pilot-orders.mjs";

const dir = path.resolve("output/playwright/mobile-pilot");
const samples = "docs/evidence/2026-12-12/delivery-reliability/samples";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const button = (page, name) =>
  page.getByRole("button", { name, exact: true }).last();
const layer = (page, id) =>
  page.locator('[data-active-screen] [data-design-id="' + id + '"]');
const projects = {};
const errors = [];
const start = (root) =>
  preview({
    root,
    configFile: false,
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 0 },
  });
const url = (host) =>
  "http://127.0.0.1:" + host.httpServer.address().port + "/";

async function menu(page, name) {
  await page.getByLabel("文件菜单", { exact: true }).last().click();
  await button(page, name).click();
}
async function open(browser, host, file, root) {
  const page = await browser.newPage({
    viewport: { width: 1560, height: 730 },
    hasTouch: true,
  });
  page.setDefaultTimeout(8500);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url(host) + "?editor=1");
  await page.locator(".editor-canvas:visible").waitFor();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    menu(page, "打开设计文件…"),
  ]);
  await chooser.setFiles(file);
  await page
    .locator('[data-layer-id="' + root + '"]:visible')
    .last()
    .waitFor();
  return page;
}
async function download(page, file, action = "导出整个文件为 React 项目…") {
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    menu(page, action),
  ]);
  await dl.saveAs(path.join(dir, file));
  return path.join(dir, file);
}
async function select(page, ...ids) {
  const row = (id) => page.locator('.app:visible [data-layer-id="' + id + '"]');
  for (const id of ids.slice(0, -1)) {
    const toggle = row(id).locator(".tree-toggle");
    if ((await toggle.getAttribute("aria-label")).startsWith("展开 "))
      await toggle.click();
  }
  await row(ids.at(-1)).locator(".layer-main").click();
}
async function position(page) {
  return page.evaluate(() => {
    const owner =
      document.querySelector(".runtime-stage") ?? document.scrollingElement;
    const focus = document.activeElement;
    return {
      screen: document.querySelector("[data-active-screen]")?.dataset.screen,
      x: owner.scrollLeft,
      y: owner.scrollTop,
      focus:
        focus.closest("[data-design-id]")?.dataset.designId ??
        focus.dataset.screen ??
        focus.tagName,
    };
  });
}
async function journey(page, scroll) {
  const move = async (id, to) => {
    await layer(page, id).tap();
    await layer(page, to).waitFor();
    return position(page);
  };
  await layer(page, "mkt-mobile").waitFor();
  await scroll(120);
  const before = await position(page);
  const workspace = await move("mkt-mob-cta", "ws-desktop");
  assert.ok(before.y > 0);
  assert.deepEqual(
    [workspace.x, workspace.y, workspace.focus],
    [0, 0, "ws-desktop"],
  );
  const back = await move("ws-brand-row", "mkt-mobile");
  assert.deepEqual(
    [back.x, back.y, back.focus],
    [before.x, before.y, "mkt-mob-cta"],
  );
  await scroll(-65);
  const continued = await position(page);
  assert.ok(continued.y < back.y);
  return { before, workspace, back, continued };
}
async function editor(browser, host) {
  // Use the existing editable grid, business hook and project update workflow.
  const form = await browser.newPage();
  form.setDefaultTimeout(10000);
  form.on("pageerror", (e) => errors.push(e.message));
  await form.goto(url(host) + "?editor=1");
  await form.locator(".editor-canvas:visible").waitFor();
  const fileName = "scripts/check-designer-delivery.browser.js";
  const feedback = runInThisContext(await readFile(fileName, "utf8"), {
    filename: fileName,
    importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
  });
  await feedback(form, { feedbackZip: path.join(dir, "form.zip") });
  await form.close();
  for (const theme of ["light", "dark"]) {
    const file = samples + "/orders-" + theme + ".forma";
    const page = await open(browser, host, file, "Orders");
    await download(page, theme + ".zip");
    await page.close();
  }
  const p = await open(
    browser,
    host,
    "public/examples/aura-showcase.forma.json",
    "mkt-mobile",
  );
  await download(p, "original.zip");
  await select(p, "mkt-mobile", "mkt-mob-cta");
  await button(p, "原型").click();
  await p.getByLabel("重置目标滚动位置").last().check();
  await p
    .locator(".page-name:visible")
    .filter({ hasText: "SaaS Analytics" })
    .click();
  await select(p, "ws-desktop", "ws-sidebar", "ws-brand-row");
  if (!(await p.getByLabel("动作类型").last().isVisible()))
    await button(p, "原型").click();
  await p.getByLabel("动作类型").last().selectOption("back");
  await p
    .locator(".page-name:visible")
    .filter({ hasText: "Marketing Landing" })
    .click();
  await select(p, "mkt-mobile");
  const saved = await download(p, "aura-back.forma", "保存本地副本 (.forma)");
  await p.close();
  const reopened = await open(browser, host, saved, "mkt-mobile");
  await select(reopened, "mkt-mobile");
  const zip = await download(reopened, "aura.zip");
  const doc = JSON.parse(
    strFromU8(unzipSync(await readFile(zip))["design.forma.json"]),
  );
  assert.deepEqual(
    doc.nodes.find((n) => n.id === "mkt-mob-cta").interaction.actions,
    [{ kind: "navigate", target: "ws-desktop", resetScroll: true }],
  );
  assert.deepEqual(
    doc.pages
      .find((n) => n.id === "workspace")
      .nodes.find((n) => n.id === "ws-brand-row").interaction.actions,
    [{ kind: "back" }],
  );
  await button(reopened, "预览").click();
  await reopened.getByLabel("缩放模式").selectOption("100");
  const result = await journey(reopened, (dy) =>
    reopened
      .locator(".runtime-stage")
      .evaluate((el, y) => el.scrollBy(0, y), dy),
  );
  await button(reopened, "重置预览").click();
  result.restart = await position(reopened);
  assert.equal(result.restart.y, 0);
  await reopened.close();
  return result;
}

async function build(name, source) {
  const bytes = await readFile(source);
  const root = await mkdtemp(path.join(tmpdir(), "forma-pilot-"));
  try {
    const archive = unzipSync(bytes);
    for (const module of [
      ...runtimeModules,
      ...(name === "form" ? [] : playerModules),
    ])
      assert.equal(
        strFromU8(archive[module]),
        await readFile(sourcePath(module), "utf8"),
        "stale runtime in " + source,
      );
    for (const [file, data] of Object.entries(archive)) {
      if (file.endsWith("/")) continue;
      const dest = path.resolve(root, file);
      assert.ok(dest.startsWith(root + path.sep));
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, data);
    }
    for (const args of [
      [
        "install",
        "--offline",
        "--include=dev",
        "--ignore-scripts",
        "--no-fund",
        "--no-audit",
      ],
      ["run", "build"],
    ])
      execFileSync("npm", args, { cwd: root, stdio: "pipe" });
    projects[name] = { sha256: sha(bytes), built: true };
    await cp(path.join(root, "dist"), path.join(dir, name, "dist"), {
      recursive: true,
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
await mkdir(dir, { recursive: true });
const browser = await launchQaBrowser("chromium");
const host = await start(process.cwd());
try {
  const result = await editor(browser, host);
  console.log({ editor: result });
  await writeFile(
    path.join(dir, "editor.json"),
    JSON.stringify(result, null, 2),
  );
} finally {
  await browser.close();
  await host.close();
}
for (const name of ["light", "dark", "aura", "form", "original"]) {
  console.log("Building", name);
  await build(name, path.join(dir, name + ".zip"));
}
await writeFile(
  path.join(dir, "projects.json"),
  JSON.stringify(projects, null, 2),
);

async function checkForm(page) {
  const posts = [];
  await page.route("**/api/feedback", async (route) => {
    const req = route.request();
    posts.push([req.method(), req.postDataJSON().email]);
    await route.fulfill({ status: 201, body: "" });
  });
  const input = page.getByRole("textbox", { name: "联系邮箱" });
  const metrics = await input.evaluate((el) => {
    const row = el.parentElement.getBoundingClientRect(),
      rect = el.getBoundingClientRect();
    return {
      width: row.width,
      input: rect.width,
      x: rect.left - row.left,
      font: getComputedStyle(el).fontSize,
      xTap: row.right - 22,
      yTap: row.top + row.height / 2,
    };
  });
  assert.deepEqual(
    [metrics.input, metrics.x, metrics.font],
    [metrics.width - 24, 12, "16px"],
  );
  await page.touchscreen.tap(metrics.xTap, metrics.yTap);
  const focused = () => input.evaluate((el) => el === document.activeElement);
  assert.ok(await focused());
  const viewport = page.viewportSize();
  // Layout pressure only. No virtual keyboard is launched by Playwright.
  await page.setViewportSize({ ...viewport, height: viewport.height - 300 });
  await page.keyboard.type("designer@example.test");
  assert.ok(await focused());
  assert.ok(
    await input.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= visualViewport.height;
    }),
  );
  await page.locator("[data-design-id=Card]").tap();
  assert.ok(!(await focused()));
  await page.setViewportSize(viewport);
  await button(page, "提交表单").tap();
  await page.getByText("已收到反馈", { exact: true }).waitFor();
  assert.deepEqual(posts, [["POST", "designer@example.test"]]);
  return {
    ...metrics,
    focusedAndVisible: true,
    blurred: true,
    posts,
    status: "已收到反馈",
    heightReduction: 300,
    softwareKeyboard: false,
  };
}

// Chromium accepts touch drags through CDP. WebKit's automation API here
// supplies taps only, so exercise native swipes separately in iOS Simulator.
async function swipe(page, dy) {
  const session = await page.context().newCDPSession(page);
  const send = (type, y) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: y === undefined ? [] : [{ x: 176, y }],
    });
  try {
    await send("touchStart", 510);
    for (let step = 1; step <= 10; step++) {
      await send("touchMove", 510 - (dy * step) / 10);
      await page.waitForTimeout(20);
    }
    await page.waitForTimeout(160);
    await send("touchEnd");
    await page.waitForTimeout(180);
  } finally {
    await session.detach();
  }
}
async function checkOriginal(page) {
  await layer(page, "mkt-mobile").waitFor();
  await page.evaluate(() => scrollTo(0, 120));
  const steps = [await position(page)];
  for (const [id, to] of [
    ["mkt-mob-cta", "ws-desktop"],
    ["ws-brand-row", "mkt-desktop"],
    ["mkt-cta-secondary", "mkt-mobile"],
  ]) {
    await layer(page, id).tap();
    await layer(page, to).waitFor();
    steps.push(await position(page));
  }
  assert.deepEqual(
    steps.map((step) => step.y),
    [120, 0, 0, 120],
  );
  return steps;
}
const results = { physicalDevices: 0, projects, profiles: {}, errors };
for (const [engine, profile] of [
  ["chromium", "Pixel 7"],
  ["webkit", "iPhone 14"],
]) {
  const mobile = await launchQaBrowser(engine);
  const outputDir = path.join(dir, engine);
  await mkdir(outputDir, { recursive: true });
  const chrome = engine === "chromium";
  const run = (results.profiles[engine] = {
    profile,
    device: devices[profile],
    engineVersion: mobile.version(),
    scroll: chrome ? "CDP touch drag" : "window.scrollBy",
  });
  try {
    for (const name of Object.keys(projects)) {
      const server = await start(path.join(dir, name));
      const page = await mobile.newPage(devices[profile]);
      page.on("pageerror", (e) => errors.push(e.message));
      page.setDefaultTimeout(8000);
      try {
        const baseURL = url(server);
        if (name === "light" || name === "dark")
          run[name] = await checkOrders(page, {
            baseURL,
            theme: name,
            landscape: chrome,
            outputDir,
          });
        else {
          await page.goto(
            baseURL + (name === "form" ? "" : "#screen=mkt-mobile"),
          );
          if (name === "form") run.form = await checkForm(page);
          else if (name === "original")
            run.original = await checkOriginal(page);
          else
            run.aura = await journey(page, (dy) =>
              chrome
                ? swipe(page, dy)
                : page.evaluate((y) => scrollBy(0, y), dy),
            );
          await page.screenshot({
            path: path.join(outputDir, name + ".png"),
            scale: "css",
          });
        }
        console.log(engine, name, "passed");
      } finally {
        await page.close();
        await server.close();
      }
    }
  } finally {
    await mobile.close();
  }
}
assert.deepEqual(errors, []);
await writeFile(
  path.join(dir, "emulation.json"),
  JSON.stringify(results, null, 2) + "\n",
);

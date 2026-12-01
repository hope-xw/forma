// Opt-in real-model acceptance. Run with node --import tsx and an isolated Forma preview.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:net";
import { _electron } from "playwright";
import { launchQaBrowser } from "./qa-browser.mjs";
import { decodeFormaPackage } from "../src/infrastructure/forma-package.ts";
import { subtreeIds } from "../src/domain/tree.ts";

const run = promisify(execFile);
const output = path.resolve(
  process.env.FORMA_CODEX_EVIDENCE ?? "output/playwright/codex-order-flow",
);
const prompt =
  "用一个可点击的中文移动 Web 流程管理山岚工作室的订单。入口「订单列表」仅有一笔待处理的摄影服务订单 SL-1042，显示项目、预约日期和金额；点「查看详情」到「订单详情」，点「取消订单」打开「取消确认」浮层，浮层有独立标题和风险说明。「保留订单」关闭浮层。「确认取消」联网成功进入「暂无待处理订单」空态，订单从列表移除。断网时进入「取消失败」，展示原因；「重试」离线继续提示失败，恢复网络后取消成功进入同一空态。不要添加重置订单的按钮。所有标题和按钮用引号中的原文。使用原生组件实例和设计 Token。";
const refine =
  "仅改当前确认弹窗。把标题文案「取消确认」改为「确定取消这笔订单吗？」，把主操作按钮文案「确认取消」改为「确认取消订单」。保留风险说明、当前按钮动作和其他所有图层。";
const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const browser = await launchQaBrowser("chromium");
const context = await browser.newContext({
  viewport: { width: 1440, height: 950 },
  acceptDownloads: true,
});
// Electron writes native downloads through its session. Capture the finished bytes
// while exercising the same menu actions as a browser installation.
const desktopBin = process.env.FORMA_DESKTOP_EXECUTABLE;
const profile = desktopBin
  ? await fs.mkdtemp(path.join(os.tmpdir(), "forma-order-desktop-"))
  : null;
const desktopEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([k]) => !k.startsWith("MODEL_") && k !== "AGENT_PORT",
  ),
);
const desktop = desktopBin
  ? await _electron.launch({
      executablePath: desktopBin,
      args: ["--forma-offscreen-qa", "--user-data-dir=" + profile],
      cwd: profile,
      env: desktopEnv,
      timeout: 30000,
    })
  : null;
const page = desktop ? await desktop.firstWindow() : await context.newPage();
async function nextDownload() {
  if (!desktop) return page.waitForEvent("download");
  const { file, state } = await desktop.evaluate(() =>
    globalThis.nextOrderDownload(),
  );
  assert.equal(state, "completed");
  return { path: async () => file, saveAs: (to) => fs.copyFile(file, to) };
}
page.setDefaultTimeout(14000);
const visibleButton = (name) =>
  page
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .last();
const menu = () =>
  page
    .getByLabel("文件菜单", { exact: true })
    .filter({ visible: true })
    .last()
    .click();
const panel = page.locator(".agent-panel-root:visible");
const hud = page.getByRole("region", { name: "AI 预览操作栏" });
const requests = [];
const pageErrors = [];
page.on("pageerror", (e) => pageErrors.push(e.message));
page.on("request", (r) => {
  if (r.url().endsWith("/local-codex/chat")) {
    const data = r.postDataJSON();
    requests.push({
      prompt: data.prompt,
      selection: data.selection,
      selectionCount: data.selectionCount,
    });
  }
});
async function save(file) {
  await menu();
  const [download] = await Promise.all([
    nextDownload(),
    visibleButton("保存本地副本 (.forma)").click(),
  ]);
  const bytes = await fs.readFile(await download.path());
  if (file) await fs.writeFile(path.join(output, file), bytes);
  return await decodeFormaPackage(bytes);
}
async function generate(message) {
  await visibleButton("AI 设计助手").click();
  await panel.getByLabel("设计助手来源").selectOption("codex");
  await panel.getByLabel("设计需求", { exact: true }).fill(message);
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/local-codex/chat"), {
      timeout: 190000,
    }),
    panel.getByRole("button", { name: "生成设计", exact: true }).click(),
  ]);
  if (!response.ok())
    throw Error(
      "Codex " +
        response.status() +
        " " +
        (await response.text()).slice(0, 400),
    );
  // Electron's custom protocol does not guarantee CDP response body retention.
  // Both hosts expose the proposal and any failure through the editor.
  await hud
    .or(panel.locator(".inline-error:visible"))
    .first()
    .waitFor({ timeout: 190000 });
  if (!(await hud.isVisible()))
    throw Error(await panel.locator(".inline-error:visible").innerText());
}
async function pick(node) {
  await visibleButton("图层").click();
  const search = page.getByRole("textbox", { name: "搜索图层", exact: true });
  await search.fill(node.name);
  await page
    .locator('[data-layer-id="' + node.id + '"]:visible .layer-main')
    .click();
}
async function manualText(node, value) {
  await pick(node);
  const input = page.locator('textarea[aria-label="文本内容"]').last();
  const details = input.locator("xpath=ancestor::details[1]");
  if (!(await input.isVisible()))
    await details.locator("summary").first().click();
  await input.fill(value);
  await input.press("Tab");
}
function frame(doc, name) {
  const n = doc.nodes.find(
    (n) => n.type === "frame" && n.parentId === null && n.name === name,
  );
  assert.ok(n, "缺少画板 " + name);
  return n;
}
function named(doc, board, text, type) {
  const ids = subtreeIds(doc, [board.id]);
  const n = doc.nodes.find(
    (n) => ids.has(n.id) && n.text === text && (!type || n.type === type),
  );
  assert.ok(n, text);
  return n;
}
function diff(a, b) {
  assert.deepEqual(
    a.nodes.map((n) => n.id),
    b.nodes.map((n) => n.id),
  );
  return b.nodes
    .filter((n, i) => digest(n) !== digest(a.nodes[i]))
    .map((n) => n.id)
    .sort();
}
function layers(doc, board) {
  const ids = subtreeIds(doc, [board.id]);
  return doc.nodes.filter((n) => ids.has(n.id));
}
function bindings(doc) {
  return doc.nodes.map((n) => ({
    id: n.id,
    instance: n.instance,
    templateKey: n.templateKey,
    fillToken: n.fillToken,
    variableBindings: n.variableBindings,
    styleBindings: n.styleBindings,
    variableModes: n.variableModes,
  }));
}
async function artifactExport(doc, ids) {
  await menu();
  const [download] = await Promise.all([
    nextDownload(),
    visibleButton("导出整个文件为 React 项目…").click(),
  ]);
  const zip = path.join(output, "Orders-React.zip");
  await download.saveAs(zip);
  const work = await fs.mkdtemp(path.join(os.tmpdir(), "forma-orders-react-"));
  let server;
  const app = await context.newPage();
  await app.setViewportSize({ width: 390, height: 844 });
  app.setDefaultTimeout(12000);
  const errors = [];
  app.on("pageerror", (e) => errors.push(e.message));
  try {
    await run("unzip", ["-q", zip, "-d", work]);
    const source = JSON.parse(
      await fs.readFile(path.join(work, "design.forma.json"), "utf8"),
    );
    for (const key of ["nodes", "designSystem", "libraries", "tokens"])
      assert.deepEqual(source[key], doc[key]);
    const theme = JSON.parse(
      await fs.readFile(path.join(work, "design-system.json"), "utf8"),
    );
    assert.deepEqual(theme.system, doc.designSystem);
    const componentFiles = await fs.readdir(path.join(work, "src/components"));
    const pageSource = await fs.readFile(
      path.join(work, "src/Page1.tsx"),
      "utf8",
    );
    for (const component of new Set(
      doc.nodes.filter((n) => n.instance).map((n) => n.instance.componentId),
    )) {
      const file = componentFiles.find(
        (f) => f.startsWith(component + "-") && f.endsWith(".tsx"),
      );
      assert.ok(
        file && pageSource.includes("./components/" + file.slice(0, -4)),
        component,
      );
    }
    const css = await fs.readFile(path.join(work, "src/tokens.css"), "utf8");
    for (const id of new Set(
      doc.nodes.flatMap((n) => Object.values(n.variableBindings ?? {})),
    )) {
      const variable = doc.designSystem.variables[id].codeSyntax;
      assert.ok(
        variable &&
          css.includes(variable + ":") &&
          pageSource.includes("var(" + variable),
        id,
      );
    }
    await run("npm", ["install", "--offline", "--no-audit", "--no-fund"], {
      cwd: work,
    });
    await run("npm", ["run", "build"], { cwd: work });
    const sock = createServer();
    await new Promise((r) => sock.listen(0, "127.0.0.1", r));
    const port = sock.address().port;
    await new Promise((r) => sock.close(r));
    server = spawn(
      path.join(work, "node_modules/.bin/vite"),
      [
        "preview",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
      ],
      { cwd: work, stdio: "ignore" },
    );
    const url = "http://127.0.0.1:" + port;
    for (let i = 0; i < 100; i++) {
      if (
        await fetch(url)
          .then((r) => r.ok)
          .catch(() => false)
      )
        break;
      await new Promise((r) => setTimeout(r, 100));
    }
    await app.goto(url);
    await journey(app, ids, true);
    await app.reload();
    await journey(app, ids, false);
    assert.deepEqual(errors, []);
    return {
      embeddedSourceMatches: true,
      componentFiles,
      tokenReferencesVerified: true,
      offlineInstall: true,
      typescriptAndProductionBuild: true,
      openedDefaultRoute: true,
      viewport: app.viewportSize(),
      onlineCancel: true,
      offlineRetry: true,
      retryAfterReconnect: true,
      pageErrors: errors,
      sha256: createHash("sha256")
        .update(await fs.readFile(zip))
        .digest("hex"),
    };
  } finally {
    await context.setOffline(false);
    await app.close();
    server?.kill();
    await fs.rm(work, { recursive: true, force: true });
  }
}
async function journey(view, ids, fail) {
  const capture = async (key, id) => {
    if (view !== page && fail)
      await view
        .locator('[data-active-screen][data-screen="' + id + '"]:visible')
        .screenshot({ path: path.join(output, key + ".png") });
  };
  const active = (id) =>
    view.locator('[data-active-screen][data-screen="' + id + '"]:visible');
  const button = (board, id) =>
    active(board).locator('[data-design-id="' + id + '"]');
  const on = (id) => active(id).waitFor();
  await on(ids.list);
  await capture("list", ids.list);
  assert.match(await active(ids.list).innerText(), /待处理订单 · 工作室/);
  await button(ids.list, ids.open).click();
  await on(ids.detail);
  await capture("detail", ids.detail);
  assert.match(await active(ids.detail).innerText(), /摄影服务订单明细/);
  await button(ids.detail, ids.cancel).click();
  await on(ids.modal);
  await capture("dialog", ids.modal);
  assert.match(await active(ids.modal).innerText(), /确定取消这笔订单吗/);
  const overlay = active(ids.modal).locator(
    'xpath=ancestor::*[@role="dialog"][1]',
  );
  assert.ok(
    (await overlay.count()) ||
      (await view.locator('[role="dialog"]:visible').count()),
  );
  await button(ids.modal, ids.keep).click();
  await on(ids.detail);
  await button(ids.detail, ids.cancel).click();
  await on(ids.modal);
  if (fail) await view.context().setOffline(true);
  try {
    await button(ids.modal, ids.submit).click();
    if (fail) {
      await on(ids.error);
      await capture("failure", ids.error);
      await button(ids.error, ids.retry).click();
      await on(ids.error);
      await view.context().setOffline(false);
      await button(ids.error, ids.retry).click();
    }
    await on(ids.empty);
    await capture("empty", ids.empty);
    assert.match(await active(ids.empty).innerText(), /暂无待处理订单/);
    assert.equal(await button(ids.empty, ids.open).count(), 0);
  } finally {
    await view.context().setOffline(false);
  }
}
try {
  await fs.mkdir(output, { recursive: true });
  let desktopVersion;
  if (desktop) {
    await desktop.evaluate(({ session }, dir) => {
      const queue = [],
        waiting = [];
      let sequence = 0;
      session.defaultSession.on("will-download", (_event, item) => {
        const file = dir + "/download-" + ++sequence;
        item.setSavePath(file);
        item.once("done", (_e, state) => {
          const result = { file, state };
          if (waiting.length) waiting.shift()(result);
          else queue.push(result);
        });
      });
      globalThis.nextOrderDownload = () =>
        queue.length
          ? queue.shift()
          : new Promise((resolve) => waiting.push(resolve));
    }, profile);
    await page.locator(".workspace-home").waitFor();
    desktopVersion = await page.evaluate(() => window.formaDesktop.version);
    assert.equal(
      desktopVersion,
      JSON.parse(await fs.readFile("package.json", "utf8")).version,
    );
  }
  await page.goto(
    desktop
      ? "forma://app/"
      : new URL("/", process.env.FORMA_URL || "http://127.0.0.1:5173").href,
  );
  const gatewayConfigured = await page.evaluate(
    async () => (await (await fetch("/api/agent/status")).json()).configured,
  );
  assert.equal(gatewayConfigured, false);
  await Promise.all([
    page.waitForURL(/file=forma\.file\./),
    visibleButton("新建设计").click(),
  ]);
  await page.locator(".app:visible .editor-canvas").waitFor();
  const filename = page
    .getByLabel("文件名", { exact: true })
    .filter({ visible: true })
    .last();
  await filename.fill("山岚工作室 · 订单管理");
  await filename.press("Enter");
  const before = await save();
  assert.equal(before.name, "山岚工作室 · 订单管理");
  assert.equal(before.nodes.length, 0, "从新建的空白文件开始");
  await generate(prompt);
  console.log("Codex 已生成流程提案");
  assert.deepEqual((await save()).nodes, before.nodes);
  await hud.getByRole("button", { name: "采纳到画布" }).click();
  await hud.waitFor({ state: "hidden" });
  const initial = await save("Orders-generated.forma");
  const list = frame(initial, "订单列表"),
    detail = frame(initial, "订单详情"),
    modal = frame(initial, "取消确认"),
    empty = frame(initial, "暂无待处理订单"),
    error = frame(initial, "取消失败");
  const listTitle = named(initial, list, list.name, "text"),
    detailTitle = named(initial, detail, detail.name, "text"),
    modalTitle = named(initial, modal, modal.name, "text"),
    submit = named(initial, modal, "确认取消", "button");
  await manualText(listTitle, "待处理订单 · 工作室");
  await manualText(detailTitle, "摄影服务订单明细");
  const manual = await save("Orders-manual.forma");
  assert.deepEqual(
    diff(initial, manual),
    [listTitle.id, detailTitle.id].sort(),
  );
  await pick(modal);
  await generate(refine);
  console.log("Codex 已生成独立浮层改稿");
  assert.deepEqual((await save()).nodes, manual.nodes);
  await hud.getByRole("button", { name: "采纳到画布" }).click();
  await hud.waitFor({ state: "hidden" });
  const final = await save("Orders.forma");
  const changed = diff(manual, final);
  assert.deepEqual(changed, [modalTitle.id, submit.id].sort());
  assert.equal(
    final.nodes.find((n) => n.id === submit.id).control.label,
    "确认取消订单",
  );
  assert.deepEqual(layers(final, list), layers(manual, list));
  assert.deepEqual(layers(final, detail), layers(manual, detail));
  for (const key of ["tokens", "designSystem", "libraries"])
    assert.deepEqual(final[key], manual[key]);
  assert.deepEqual(bindings(manual), bindings(final));
  const instances = final.nodes.filter((n) => n.instance),
    bound = final.nodes.filter(
      (n) => Object.keys(n.variableBindings ?? {}).length,
    );
  assert.ok(instances.length >= 5 && bound.length >= 10);
  for (const n of instances) {
    const ref = n.instance;
    assert.ok(
      final.libraries[ref.libraryId].components
        .find((c) => c.id === ref.componentId)
        ?.variants.some((v) => v.id === ref.variantId),
    );
  }
  for (const n of bound)
    for (const id of Object.values(n.variableBindings))
      assert.ok(final.designSystem.variables[id]);
  await visibleButton("撤销").click();
  assert.deepEqual((await save()).nodes, manual.nodes);
  await visibleButton("重做").click();
  assert.deepEqual((await save()).nodes, final.nodes);
  await menu();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    visibleButton("打开设计文件…").click(),
  ]);
  await chooser.setFiles(path.join(output, "Orders.forma"));
  await visibleButton("选择图层 订单列表").waitFor();
  const reopened = await save();
  assert.deepEqual(reopened.nodes, final.nodes);
  assert.deepEqual(reopened.designSystem, final.designSystem);
  assert.deepEqual(reopened.libraries, final.libraries);
  const ids = {
    list: list.id,
    detail: detail.id,
    modal: modal.id,
    error: error.id,
    empty: empty.id,
    open: named(final, list, "查看详情", "button").id,
    cancel: named(final, detail, "取消订单", "button").id,
    keep: named(final, modal, "保留订单", "button").id,
    submit: submit.id,
    retry: named(final, error, "重试", "button").id,
  };
  for (const fail of [false, true]) {
    await pick(list);
    await visibleButton("预览").click();
    await journey(page, ids, fail);
    await visibleButton("关闭预览").click();
  }
  const exported = await artifactExport(final, ids);
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(
    requests.map((r) => r.selection),
    [null, modal.id],
  );
  const report = {
    realCodex: true,
    cli: (await run("codex", ["--version"])).stdout.trim(),
    source: new URL(page.url()).protocol,
    desktopVersion,
    gatewayConfigured,
    requests,
    platform: process.platform + " " + process.arch,
    browser: browser.version(),
    ids,
    boards: final.nodes.filter((n) => n.parentId === null).length,
    nodes: final.nodes.length,
    manualEdited: [listTitle.id, detailTitle.id],
    modalEdited: changed,
    unchangedListLayers: layers(final, list).length,
    unchangedDetailLayers: layers(final, detail).length,
    instanceCount: instances.length,
    boundLayers: bound.length,
    bindingCount: bound.reduce(
      (t, n) => t + Object.keys(n.variableBindings).length,
      0,
    ),
    variableCount: Object.keys(final.designSystem.variables).length,
    bindingsDigest: digest(bindings(final)),
    libraryDigest: digest(final.libraries),
    systemDigest: digest(final.designSystem),
    unchangedOutsideModal: true,
    unchangedInteractiveRules: final.nodes.every(
      (n, i) =>
        digest([n.interaction, n.interactions]) ===
        digest([manual.nodes[i].interaction, manual.nodes[i].interactions]),
    ),
    undoRedo: true,
    reopened: true,
    preview: {
      dismiss: true,
      success: true,
      offlineFailure: true,
      offlineRetry: true,
      onlineRetry: true,
    },
    exported,
  };
  assert.ok(report.unchangedInteractiveRules);
  await fs.writeFile(
    path.join(output, "verification.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
} catch (e) {
  await page
    .screenshot({ path: path.join(output, "debug.png") })
    .catch(() => {});
  throw e;
} finally {
  if (desktop) {
    await desktop
      .evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().forEach((win) => win.destroy()),
      )
      .catch(() => {});
    await desktop.close().catch(() => {});
  }
  if (profile) await fs.rm(profile, { recursive: true, force: true });
  await browser.close();
}

// Exercises the actual Electron menu and bridge in disposable offscreen windows.
// Focus, picker cancellation, and IME composition are simulated. The OS menu
// bar, native keyboard events and hardware layout require separate checks.
import assert from "node:assert/strict";
import path from "node:path";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { _electron } from "playwright";

const output = path.resolve("output/playwright/desktop-menu");
await mkdir(output, { recursive: true });
const profile = await mkdtemp(path.join(output, "profile-"));
const executablePath = process.env.FORMA_DESKTOP_EXECUTABLE;
const app = await _electron.launch({
  executablePath,
  args: [
    "--forma-offscreen-qa=tabs",
    "--user-data-dir=" + profile,
    ...(executablePath ? [] : [process.env.FORMA_DESKTOP_DIR || "."]),
  ],
});
const page = await app.firstWindow();
page.setDefaultTimeout(6500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.text().includes("user activation")) errors.push(m.text());
});
const report = { mode: "offscreen", packaged: !!executablePath, checks: [] };
const finish = (name) => {
  report.checks.push(name);
  console.log("✓", name);
};
const read = (id) =>
  app.evaluate(({ Menu }, id) => {
    const item = Menu.getApplicationMenu().getMenuItemById(id);
    return item
      ? {
          label: item.label,
          enabled: item.enabled,
          checked: item.checked,
          accelerator: item.accelerator,
          visible: item.visible,
        }
      : null;
  }, id);
async function waitFor(check, description) {
  const until = Date.now() + 6000;
  while (Date.now() < until) {
    if (await check()) return;
    await pause(35);
  }
  throw Error("未满足菜单状态 " + description);
}
const state = (id, value, key = "enabled") =>
  waitFor(
    async () => (await read(id))?.[key] === value,
    id + "." + key + "=" + value,
  );
async function click(id) {
  await state(id, true);
  await app.evaluate(({ Menu, BrowserWindow }, id) => {
    const m = Menu.getApplicationMenu().getMenuItemById(id);
    if (!m?.enabled) throw Error(id);
    m.click(undefined, BrowserWindow.getFocusedWindow(), {});
  }, id);
}
// Hold actual main-process messages before delivery without inventing a
// request number or a session/version. A second captured command can then
// prove that the editor published a fresh context, even for unchanged labels.
async function hold(id) {
  await state(id, true);
  return app.evaluate(({ BrowserWindow, Menu }, id) => {
    const win = BrowserWindow.getFocusedWindow();
    const wc = win.webContents;
    const send = wc.send;
    let request;
    wc.send = function (channel, ...args) {
      if (channel === "forma:menu-request" && args[0].id === id) {
        request = args[0];
        globalThis.delayedMenu ??= new Map();
        globalThis.delayedMenu.set(request.request, () =>
          send.call(wc, channel, ...args),
        );
      } else send.call(wc, channel, ...args);
    };
    try {
      Menu.getApplicationMenu().getMenuItemById(id).click(undefined, win, {});
      if (!request) throw Error("未捕获菜单请求 " + id);
      return request;
    } finally {
      wc.send = send;
    }
  }, id);
}
const deliver = ({ request }) =>
  app.evaluate((_, n) => {
    const replay = globalThis.delayedMenu.get(n);
    globalThis.delayedMenu.delete(n);
    replay();
  }, request);
async function focus(id) {
  await app.evaluate(({ BrowserWindow }, id) => {
    const prev = BrowserWindow.getFocusedWindow();
    const next = id === null ? null : BrowserWindow.fromId(id);
    BrowserWindow.getFocusedWindow = () => next;
    prev?.emit("blur");
    next?.emit("focus");
  }, id);
}
const dialog = (name) => page.getByRole("dialog", { name, exact: true });
const button = (name, scope = page) =>
  scope.getByRole("button", { name, exact: true });
const canvas = page.locator(".editor-canvas:visible").first();
const layer = page.locator(
  '[data-layer-id="atlas-tablet-search"]:visible .layer-main',
);
const tabs = page.locator(".workspace-tabbar [role=tab]");
const nodes = page.locator(".editor-canvas:visible .design-node");
const waitCount = (locator, count) =>
  waitFor(async () => (await locator.count()) === count, "count=" + count);
try {
  await page.locator(".workspace-home").waitFor();
  const first = await app.evaluate(({ BrowserWindow, app }) => {
    const win = BrowserWindow.getAllWindows()[0];
    return {
      id: win.id,
      offscreen: win.webContents.isOffscreen() && !win.isVisible(),
      electron: process.versions.electron,
      version: app.getVersion(),
    };
  });
  assert.ok(first.offscreen);
  Object.assign(report, { electron: first.electron, version: first.version });
  await focus(first.id);
  const catalog = JSON.parse(
    await readFile("src/application/menu-catalog.json", "utf8"),
  );
  const titles = await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu().items.map((i) => i.label),
  );
  assert.deepEqual(titles, Object.keys(catalog));
  await state("save", false);
  await state("closeTab", "关闭窗口", "label");
  await state("closeWindow", false, "visible");
  await click("theme");
  await state("theme", "切换深色主题", "label");
  await click("notes");
  await button("关闭版本日志").waitFor();
  await state("closeTab", false);
  await button("关闭版本日志").click();
  finish("工作台、主题、版本日志、模态禁用");
  await click("atlas");
  await canvas.waitFor();
  await state("plugin.size", true);
  await state("closeTab", "关闭标签页", "label");
  const actual = await app.evaluate(({ Menu }) => {
    function walk(menu, path = []) {
      return menu.items.flatMap((m) =>
        m.submenu && !m.role
          ? walk(m.submenu, [...path, m.label])
          : m.id
            ? [{ id: m.id, path }]
            : m.submenu
              ? walk(m.submenu, [...path, m.label])
              : [],
      );
    }
    return walk(Menu.getApplicationMenu());
  });
  function walk(items, path) {
    return items.flatMap((m) =>
      m?.children
        ? walk(m.children, [...path, m.name])
        : m
          ? [{ id: m.id, path }]
          : [],
    );
  }
  const expected = Object.entries(catalog).flatMap(([label, items]) =>
    walk(items, [label]),
  );
  const staticMenu = actual.filter(
    (item) =>
      !["newTab.alias", "plugin.size", "plugin.prefix"].includes(item.id),
  );
  assert.deepEqual(staticMenu, expected);
  report.headings = titles;
  report.entries = actual.length;
  report.staticEntries = staticMenu.length;
  report.uniqueStaticEntries = new Set(expected.map((row) => row.id)).size;
  for (const id of [
    "search",
    "group",
    "rename",
    "frameTool",
    "guides",
    "next",
    "outlineText",
  ])
    assert.equal((await read(id)).accelerator, null);
  assert.equal((await read("newTab.alias")).accelerator, "CmdOrCtrl+T");
  assert.equal(await tabs.count(), 2);
  finish("13 项菜单与全部路径、快捷键归属、样例进新标签");
  // Let transient user activation expire. A renderer-only click could mask
  // missing activation when opening a picker from a native menu.
  await pause(6100);
  for (const id of ["replace", "writeback", "update", "image"]) {
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      click(id),
    ]);
    await picker.setFiles([]);
  }
  finish("静置后的替换、回写、更新、图片选择器");
  await click("rulers");
  await state("rulers", true, "checked");
  await click("prototype");
  await state("prototype", true, "checked");
  await click("prototype");
  await state("prototype", false, "checked");
  await click("inspect");
  await state("inspect", true, "checked");
  await state("plugin.prefix", false);
  await state("plugin.size", true);
  await state("delete", false);
  await click("inspect");
  await state("inspect", false, "checked");
  finish("标尺、原型、开发检查与受限插件");
  await click("search");
  const search = page.getByRole("combobox", { name: "搜索命令" });
  await search.fill("React");
  await state("newTab", false);
  await click("selectAll");
  assert.equal(
    await search.evaluate((el) => el.selectionEnd - el.selectionStart),
    5,
  );
  await search.press("Escape");
  await search.waitFor({ state: "hidden" });
  const expander = page.locator(
    '[data-layer-id="atlas-tablet-root"]:visible .tree-toggle[aria-label^="展开"]',
  );
  if (await expander.count()) await expander.click();
  await layer.click();
  await state("plugin.prefix", true);
  await page.evaluate(() =>
    document.activeElement.dispatchEvent(
      new CompositionEvent("compositionstart", { bubbles: true }),
    ),
  );
  await state("plugin.prefix", false);
  await page.evaluate(() =>
    document.activeElement.dispatchEvent(
      new CompositionEvent("compositionend", { bubbles: true }),
    ),
  );
  await state("plugin.prefix", true);
  finish("模态搜索框、文本全选和组合输入隔离");
  await click("plugin.size");
  await button("定位 地图搜索", dialog("检查控件尺寸")).waitFor();
  await button("完成", dialog("检查控件尺寸")).click();
  await click("plugin.prefix");
  const prefix = dialog("批量添加名称前缀");
  await prefix.getByLabel("名称前缀").fill("QA · ");
  await button("预览更改", prefix).click();
  await button("确认改名", prefix).click();
  await layer.getByText("QA · 地图搜索", { exact: true }).waitFor();
  await canvas.focus();
  await click("undo");
  await layer.getByText("地图搜索", { exact: true }).waitFor();
  finish("菜单读取控件、预览改名、确认及单次撤销");
  await pause(6100);
  await click("plugin.install");
  const installer = dialog("安装本机插件");
  await installer.waitFor();
  await pause(6100);
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    button("选择规则文件…", installer).click(),
  ]);
  const manifest = {
    api: 1,
    id: "test.local",
    name: "本机测试",
    author: "QA",
    version: "1.0.0",
    commands: [
      {
        id: "measure",
        label: "尺寸测试",
        requires: ["selection.size.read"],
        rule: { kind: "minSize", width: 60, height: 60 },
      },
    ],
  };
  await picker.setFiles({
    name: "test.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(manifest)),
  });
  await button("授权并安装", installer).click();
  const manage = dialog("管理插件");
  await button("完成", manage).click();
  const dynamic = "plugin.local.test.local:measure";
  await click(dynamic);
  await button("定位 地图搜索", dialog("尺寸测试")).waitFor();
  await button("完成", dialog("尺寸测试")).click();
  // Simulate another window replacing an identical grant or running another
  // enabled plugin. No document changes, tab changes, or focus events should
  // make these tests pass if the menu scope ignores either storage value.
  for (const [id, key, title] of [
    [dynamic, "forma.plugins.v1", "尺寸测试"],
    ["plugin.last", "forma.last-plugin-command", "检查控件尺寸"],
  ]) {
    await state(id, true);
    const previous = await read(id);
    const stale = await hold(id);
    const old = await page.evaluate(async (key) => {
      const oldValue = localStorage.getItem(key);
      if (!oldValue) throw Error("缺少测试授权 " + key);
      const newValue =
        key === "forma.plugins.v1"
          ? JSON.stringify({
              ...JSON.parse(oldValue),
              generation: crypto.randomUUID(),
            })
          : "plugin.size";
      if (oldValue === newValue) throw Error("测试未改变授权或最近命令");
      localStorage.setItem(key, newValue);
      window.dispatchEvent(
        new StorageEvent("storage", {
          key,
          oldValue,
          newValue,
          storageArea: localStorage,
        }),
      );
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
      return key === "forma.last-plugin-command" ? oldValue : null;
    }, key);
    if (id === "plugin.last") assert.equal(old, dynamic);
    assert.deepEqual(await read(id), previous);
    const fresh = await hold(id);
    assert.equal(fresh.session, stale.session);
    assert.ok(fresh.version > stale.version, key + " 未更新原生菜单代次");
    await deliver(stale);
    await pause(300);
    assert.equal(
      await page.locator('[aria-modal="true"]:visible').count(),
      0,
      key + " 过期命令打开了弹窗",
    );
    await deliver(fresh);
    await button("定位 地图搜索", dialog(title)).waitFor();
    await button("完成", dialog(title)).click();
  }
  finish("授权代次或最近命令变化后拒绝同名旧请求，新请求正常运行");
  await click("plugin.manage");
  const row = manage.locator('[data-plugin-id="test.local"]');
  await button("停用", row).click();
  await button("启用", row).waitFor();
  await button("完成", manage).click();
  assert.equal(await read(dynamic), null);
  finish("本地安装、授权、原生菜单动态命令、停用后移除");
  // Hold one real menu request across a tab round trip. Re-delivery must
  // not act on the same tab's next activation, even if the selection matches.
  const before = await nodes.count();
  const delayedDuplicate = await hold("duplicate");
  await tabs.first().click();
  await page.locator(".workspace-home").waitFor();
  await state("duplicate", false);
  await tabs.nth(1).click();
  await canvas.waitFor();
  await state("duplicate", true);
  await deliver(delayedDuplicate);
  await pause(420);
  assert.equal(await nodes.count(), before);
  await click("duplicate");
  await waitFor(async () => (await nodes.count()) > before, "复制后新增图层");
  await click("undo");
  await waitCount(nodes, before);
  finish("切走切回前的迟到命令失效，当前命令正常执行");
  const otherReady = app.waitForEvent("window");
  await click("newWindow");
  const other = await otherReady;
  await other.locator(".workspace-home").waitFor();
  const second = await app.evaluate(
    ({ BrowserWindow }, id) =>
      BrowserWindow.getAllWindows().find((w) => w.id !== id).id,
    first.id,
  );
  await focus(second);
  await state("save", false);
  await state("closeTab", "关闭窗口", "label");
  const secondTabs = other.locator(".workspace-tabbar [role=tab]");
  const restored = await secondTabs.count();
  await click("newTab.alias");
  await other.locator(".editor-canvas").waitFor();
  await state("save", true);
  await state("plugin.size", false);
  assert.equal(await secondTabs.count(), restored + 1);
  const secondUrl = other.url();
  const secondBefore = await secondTabs.allTextContents();
  await focus(null);
  await state("save", false);
  await focus(first.id);
  await state("plugin.size", true);
  await click("newTab");
  await waitCount(tabs, 3);
  await state("save", true);
  await state("plugin.size", false);
  await click("prev");
  await state("plugin.size", true);
  await click("closeRight");
  await waitCount(tabs, 2);
  await click("reopenTab");
  await waitCount(tabs, 3);
  await state("save", true);
  await state("plugin.size", false);
  await click("closeOther");
  await waitCount(tabs, 2);
  assert.deepEqual(await secondTabs.allTextContents(), secondBefore);
  assert.equal(other.url(), secondUrl);
  finish("双窗口、失焦、切签、关闭右侧与其他标签及恢复");
  assert.deepEqual(errors, []);
  await rm(path.join(output, "debug.txt"), { force: true });
  console.log(JSON.stringify(report, null, 2));
  await writeFile(
    path.join(output, "result.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
} catch (error) {
  console.error(errors);
  await writeFile(
    path.join(output, "debug.txt"),
    await page.locator("body").ariaSnapshot(),
  );
  throw error;
} finally {
  await app
    .evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().forEach((win) => win.destroy()),
    )
    .catch(() => {});
  await app.close();
  await rm(profile, { force: true, recursive: true });
}

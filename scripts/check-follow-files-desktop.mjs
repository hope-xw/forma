// Run with node --import tsx scripts/check-follow-files-desktop.mjs. Offscreen only. Stubs picker choices and focus routing, never touches personal files.
import { _electron } from "playwright";
import path from "node:path";
import { mkdir, readFile, writeFile, mkdtemp } from "node:fs/promises";
import { zipSync, strToU8 } from "fflate";
import assert from "node:assert/strict";
import {
  formaPackageBlob,
  readNativeDocument,
} from "../src/infrastructure/native-document.ts";
const dir = path.resolve("output/playwright/desktop-files");
await mkdir(dir, { recursive: true });
const root = await mkdtemp(dir + "/desktop-"),
  doc = {
    schemaVersion: 1,
    revision: 0,
    id: "desktop-qa",
    nodes: [],
    name: "桌面初稿",
    tokens: {},
  };
const files = ["a.forma", "b.forma.json", "c.fig", "d.sketch"].map((name) =>
  path.join(root, name),
);
await writeFile(
  files[0],
  new Uint8Array(await formaPackageBlob(doc).arrayBuffer()),
);
await writeFile(files[1], JSON.stringify({ ...doc, name: "JSON稿" }));
await writeFile(
  files[2],
  await readFile("docs/evidence/2026-11-22/design-import/shared-paint.fig"),
);
const archive = {
  "meta.json": { version: 144 },
  "document.json": { do_objectID: "doc", pages: [{ _ref: "pages/p" }] },
  "pages/p.json": {
    _class: "page",
    name: "P",
    do_objectID: "p",
    layers: [
      {
        _class: "rectangle",
        do_objectID: "rect",
        name: "矩形",
        frame: { x: 0, y: 0, width: 50, height: 24 },
      },
    ],
  },
};
await writeFile(
  files[3],
  zipSync(
    Object.fromEntries(
      Object.entries(archive).map(([k, v]) => [k, strToU8(JSON.stringify(v))]),
    ),
  ),
);
const version = JSON.parse(await readFile("package.json", "utf8")).version;
const executablePath = process.env.FORMA_DESKTOP_EXECUTABLE;
const app = await _electron.launch({
  executablePath,
  args: [
    "--forma-offscreen-qa",
    "--user-data-dir=" + root + "/user",
    ...(executablePath ? [] : [process.env.FORMA_DESKTOP_DIR || "."]),
  ],
});
const first = await app.firstWindow();
first.setDefaultTimeout(12000);
const record = async (id, result, state = "离屏验证通过") => {
  console.log(id, result);
  await writeFile(
    root + "/" + id + ".json",
    JSON.stringify({
      state,
      result,
      proof: "scripts/check-follow-files-desktop.mjs",
      version,
      packaged: !!executablePath,
    }),
  );
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const call = (command) =>
  app.evaluate(({ Menu, BrowserWindow }, id) => {
    const m = Menu.getApplicationMenu().getMenuItemById(id);
    if (!m?.enabled) throw Error("菜单命令不可用 " + id);
    m.click(undefined, BrowserWindow.getFocusedWindow(), {});
    return m.accelerator;
  }, command);
const b = (name) => first.getByRole("button", { name, exact: true }),
  tabs = () => first.locator(".workspace-tabbar [role=tab]"),
  title = () => first.getByRole("textbox", { name: "文件名", exact: true });
const rename = async (n) => {
  await title().fill(n);
  await title().press("Enter");
  await pause(490);
};
const choose = (file) =>
  app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () =>
      file ? { filePath: file, canceled: false } : { canceled: true };
    dialog.showOpenDialog = async () =>
      file ? { filePaths: [file], canceled: false } : { canceled: true };
  }, file);
const read = async (file) =>
  (await readNativeDocument(new Blob([await readFile(file)]))).name;
async function test(n, fn) {
  try {
    await fn();
  } catch (e) {
    process.exitCode = 1;
    console.error(n, e.message.slice(0, 375));
    await writeFile(
      root + "/desktop-" + n + ".txt",
      await first.locator("body").ariaSnapshot(),
    );
  }
}
try {
  await first.locator(".workspace-home").waitFor();
  assert.equal(
    await first.evaluate(() => window.formaDesktop.version),
    version,
  );
  await app.evaluate(({ BrowserWindow, dialog }) => {
    const main = BrowserWindow.getAllWindows()[0];
    BrowserWindow.getFocusedWindow = () => main;
    main.emit("focus");
    dialog.showErrorBox = () => {};
  });
  await b("新建移动端设计").click();
  await first.locator(".editor-canvas").waitFor();
  await test("save", async () => {
    const a = root + "/save.forma",
      b = root + "/as.forma";
    await rename("首次保存");
    await choose(a);
    console.log(await call("save"));
    await pause(850);
    assert.equal(await read(a), "首次保存");
    await choose(null);
    await rename("更新");
    await call("save");
    await pause(750);
    assert.equal(await read(a), "更新");
    await call("saveAs");
    await pause(350);
    await rename("取消后");
    await call("save");
    await pause(650);
    assert.equal(await read(a), "取消后");
    await choose(b);
    await call("saveAs");
    await pause(800);
    assert.equal(await read(b), "取消后");
    await app.evaluate(
      ({ session }, path) =>
        session.defaultSession.once("will-download", (_, item) =>
          item.setSavePath(path),
        ),
      root + "/copy.forma",
    );
    await first.getByLabel("文件菜单", { exact: true }).click();
    await first.getByRole("button", { name: /保存本地副本/ }).click();
    await pause(850);
    await rename("另存后");
    await call("save");
    await pause(700);
    assert.deepEqual(
      await Promise.all([read(a), read(b), read(root + "/copy.forma")]),
      ["取消后", "另存后", "取消后"],
    );
    await record(
      "01.13-R03",
      "隔离环境原生菜单保存、原路径更新、取消另存再保存、另存、保存本地副本、再次保存后解包三份文件，原/副本保留取消后，新路径为另存后。选择器返回值由测试注入，未操作系统快捷键与真实保存窗口。",
    );
  });
  await test("tabs", async () => {
    const n = await tabs().count();
    for (const [cmd, want] of [
      ["newTab", n + 1],
      ["newTab", n + 2],
      ["closeTab", n + 1],
      ["reopenTab", n + 2],
    ]) {
      console.log(cmd, await call(cmd));
      await pause(600);
      assert.equal(await tabs().count(), want);
    }
    const p = app.waitForEvent("window", { timeout: 4000 });
    await call("newWindow");
    const other = await p;
    await other.locator(".workspace-home").waitFor({ timeout: 4000 });
    const oldCount = await other
      .locator(".workspace-tabbar [role=tab]")
      .count();
    await call("closeTab");
    await pause(450);
    assert.equal(await tabs().count(), n + 1);
    assert.equal(
      await other.locator(".workspace-tabbar [role=tab]").count(),
      oldCount,
    );
    await other.close();
    await record(
      "01.13-R04",
      "离屏环境触发新标签、关闭、重开、新窗口，指定焦点时仅目标窗口减少一签。尚未验证真实前台快捷键与系统窗口关闭。",
    );
  });
  await test("edit", async () => {
    await b("收起引导")
      .click({ timeout: 400 })
      .catch(() => {});
    await first.locator(".editor-canvas:visible").first().focus();
    await b("添加画板").click();
    const nodes = first.locator(".editor-canvas:visible .design-node");
    const count = await nodes.count();
    await call("undo");
    await pause(200);
    assert.equal(await nodes.count(), count - 1);
    await call("redo");
    await pause(200);
    assert.equal(await nodes.count(), count);
    await call("rulers");
    await pause(200);
    assert.equal(await first.getByLabel("水平标尺").isVisible(), true);
    await call("zoom100");
    await pause(200);
    await title().focus();
    await call("selectAll");
    await pause(240);
    assert.ok(
      await title().evaluate(
        (e) => e.selectionEnd === e.value.length && e.selectionStart === 0,
      ),
    );
    await record(
      "01.13-R05",
      "离屏环境原生菜单撤销、重做后画板数分别减一、恢复，标尺显示，触发 100% 缩放，输入框全选。未操作系统剪贴板、全屏与实际前台焦点。",
    );
  });
  await test("open", async () => {
    for (const file of files) {
      const ready = app.waitForEvent("window", { timeout: 5000 });
      await app.evaluate(
        ({ app }, path) => app.emit("open-file", { preventDefault() {} }, path),
        file,
      );
      const pg = await ready;
      pg.setDefaultTimeout(5200);
      if (/\.(fig|sketch)$/.test(file))
        await pg.getByRole("button", { name: "导入为新文件" }).click();
      await pg.locator(".editor-canvas").waitFor();
      console.log(path.extname(file), pg.url());
      await pg.close();
    }
    await choose(null);
    const url = first.url();
    await call("open");
    await pause(300);
    assert.equal(first.url(), url);
    await record(
      "01.13-R02",
      "离屏环境注入 open-file，四种文件均在独立窗口进入画布，菜单取消保留原地址。未操作 Finder、冷启动关联及真实系统快捷键。",
    );
  });
} finally {
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().forEach((w) => w.destroy()),
  );
  await app.close();
}

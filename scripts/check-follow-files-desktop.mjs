// Independent packaged 0.29.0 profile. Offscreen only. Stubs picker choices and focus routing, never touches personal files.
import { _electron } from "playwright";
import path from "node:path";
import { mkdir, readFile, writeFile, stat, mkdtemp } from "node:fs/promises";
import { zipSync, strToU8 } from "fflate";
import assert from "node:assert/strict";
import {
  formaPackageBlob,
  readNativeDocument,
} from "../src/infrastructure/native-document.ts";
const dir = path.resolve("tmp/ui-238/files"),
  root = await mkdtemp(dir + "/desktop-"),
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
const app = await _electron.launch({
  executablePath: "/Applications/Forma.app/Contents/MacOS/Forma",
  args: ["--forma-offscreen-qa", "--user-data-dir=" + root + "/user"],
});
const first = await app.firstWindow();
first.setDefaultTimeout(4000);
const record = async (id, result, state = "待验") => {
  console.log(id, result);
  await writeFile(
    dir + "/" + id + ".json",
    JSON.stringify({
      state,
      result,
      proof: "scripts/check-follow-files-desktop.mjs（安装版 0.29.0）",
    }),
  );
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const call = (label) =>
  app.evaluate(({ Menu, BrowserWindow }, name) => {
    const m = Menu.getApplicationMenu()
      .items.flatMap((m) => m.submenu?.items ?? [])
      .find((m) => m.label === name);
    if (!m) throw Error(name);
    m.click(undefined, BrowserWindow.getFocusedWindow(), {});
    return m.accelerator;
  }, label);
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
    console.error(n, e.message.slice(0, 275));
    await writeFile(
      dir + "/desktop-" + n + ".txt",
      await first.locator("body").ariaSnapshot(),
    );
  }
}
try {
  await first.locator(".workspace-home").waitFor();
  assert.equal(
    await first.evaluate(() => window.formaDesktop.version),
    "0.29.0",
  );
  await app.evaluate(({ BrowserWindow, dialog }) => {
    const main = BrowserWindow.getAllWindows()[0];
    BrowserWindow.getFocusedWindow = () => main;
    dialog.showErrorBox = () => {};
  });
  await b("新建移动端设计").click();
  await first.locator(".editor-canvas").waitFor();
  await test("save", async () => {
    const a = root + "/save.forma",
      b = root + "/as.forma";
    await rename("首次保存");
    await choose(a);
    console.log(await call("保存"));
    await pause(850);
    assert.equal(await read(a), "首次保存");
    await choose(null);
    await rename("更新");
    await call("保存");
    await pause(750);
    assert.equal(await read(a), "更新");
    await call("另存为 .forma…");
    await pause(350);
    await rename("取消后");
    await call("保存");
    await pause(650);
    assert.equal(await read(a), "取消后");
    await choose(b);
    await call("另存为 .forma…");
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
    await call("保存");
    await pause(700);
    assert.deepEqual(
      await Promise.all([read(a), read(b), read(root + "/copy.forma")]),
      ["取消后", "另存后", "取消后"],
    );
    await record(
      "01.13-R03",
      "隔离安装版原生菜单保存、原路径更新、取消另存再保存、另存、保存本地副本、再次保存后解包三份文件，原/副本保留取消后，新路径为另存后。选择器返回值由测试注入，未操作系统快捷键与真实保存窗口。",
    );
  });
  await test("tabs", async () => {
    const n = await tabs().count();
    for (const [cmd, want] of [
      ["新建设计标签页", n + 1],
      ["新建设计标签页", n + 2],
      ["关闭标签页", n + 1],
      ["重新打开已关闭标签页", n + 2],
    ]) {
      console.log(cmd, await call(cmd));
      await pause(600);
      assert.equal(await tabs().count(), want);
    }
    const p = app.waitForEvent("window", { timeout: 4000 });
    await call("新建窗口");
    const other = await p;
    await other.locator(".workspace-home").waitFor({ timeout: 4000 });
    const oldCount = await other
      .locator(".workspace-tabbar [role=tab]")
      .count();
    await call("关闭标签页");
    await pause(450);
    assert.equal(await tabs().count(), n + 1);
    assert.equal(
      await other.locator(".workspace-tabbar [role=tab]").count(),
      oldCount,
    );
    await other.close();
    await record(
      "01.13-R04",
      "离屏安装版触发新标签、关闭、重开、新窗口，指定焦点时仅目标窗口减少一签。尚未验证真实前台快捷键与系统窗口关闭。",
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
    await call("撤销");
    await pause(200);
    assert.equal(await nodes.count(), count - 1);
    await call("重做");
    await pause(200);
    assert.equal(await nodes.count(), count);
    await call("显示或隐藏标尺");
    await pause(200);
    assert.equal(await first.getByLabel("水平标尺").isVisible(), true);
    await call("缩放至 100%");
    await pause(200);
    await title().focus();
    await call("全选");
    await pause(240);
    assert.ok(
      await title().evaluate(
        (e) => e.selectionEnd === e.value.length && e.selectionStart === 0,
      ),
    );
    await record(
      "01.13-R05",
      "离屏安装版原生菜单撤销、重做后画板数分别减一、恢复，标尺显示，触发 100% 缩放，输入框全选。未操作系统剪贴板、全屏与实际前台焦点。",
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
    await call("打开设计文件…");
    await pause(300);
    assert.equal(first.url(), url);
    await record(
      "01.13-R02",
      "离屏安装版注入 open-file，四种文件均在独立窗口进入画布，菜单取消保留原地址。未操作 Finder、冷启动关联及真实系统快捷键。",
    );
  });
} finally {
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().forEach((w) => w.destroy()),
  );
  await app.close();
}

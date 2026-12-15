// Run after npm run build with a dedicated Vite preview and an empty profile.
import { launchQaBrowser } from "./qa-browser.mjs";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { unzipSync, strFromU8 } from "fflate";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
const server = new URL(process.env.FORMA_URL || "http://127.0.0.1:5241/");
assert.equal(server.hostname, "127.0.0.1");
const cases = new Set(["switch", "full", "home", "delete", "replace"]);
for (const arg of process.argv.slice(2)) assert.ok(cases.has(arg), arg);
const out = await mkdtemp(path.join(tmpdir(), "forma-safety-"));
console.log("Output", out);
const browser = await launchQaBrowser("chromium");
const digest = (d) =>
  createHash("sha256").update(JSON.stringify(d)).digest("hex");
function docInfo(doc) {
  return {
    name: doc.name,
    revision: doc.revision,
    nodes: doc.nodes.length,
    frames: doc.nodes
      .filter((n) => n.type === "frame")
      .map((n) => [n.name, n.style.width, n.style.height]),
    nodeHash: digest(doc.nodes),
  };
}
async function run(name, steps) {
  if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) return;
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 800 },
    acceptDownloads: true,
  });
  const report = {
    name,
    browser: browser.version(),
    environment: "isolated Web, 1360x800",
    dialogs: [],
    pageErrors: [],
    observations: {},
  };
  const record = (what, v) => {
    report.observations[what] = v;
    console.log(name, what, JSON.stringify(v).slice(0, 250));
  };
  async function open(url = server.href) {
    const p = await ctx.newPage();
    p.setDefaultTimeout(7600);
    p.on("dialog", (d) => {
      report.dialogs.push([d.type(), d.message()]);
      d.dismiss();
    });
    p.on("pageerror", (e) => report.pageErrors.push(e.message));
    await p.goto(url);
    const b = (label) =>
      p
        .getByRole("button", { name: label, exact: true })
        .filter({ visible: true });
    const click = (label) => b(label).click();
    const tabs = p.locator(".workspace-tabbar [role=tab]");
    const title = p.getByRole("textbox", { name: "文件名", exact: true });
    const home = () =>
      p.getByRole("tab", { name: "返回工作台", exact: true }).click();
    const menu = () => p.getByLabel("文件菜单", { exact: true }).click();
    const waitSaved = async (n) => {
      await title.waitFor();
      if (n)
        await p.waitForFunction(
          (expected) =>
            [...document.querySelectorAll('input[aria-label="文件名"]')].some(
              (el) => el.offsetWidth && el.value === expected,
            ),
          n,
        );
      await p.locator('[title="已保存到此浏览器"]:visible').first().waitFor();
    };
    const rename = async (n) => {
      await title.fill(n);
      await title.press("Enter");
      await waitSaved(n);
    };
    const download = async (label) => {
      const [file] = await Promise.all([
        p.waitForEvent("download"),
        click(label),
      ]);
      return {
        name: file.suggestedFilename(),
        mimeType: "application/octet-stream",
        buffer: await readFile(await file.path()),
      };
    };
    const read = async () =>
      docInfo(
        JSON.parse(
          strFromU8(
            unzipSync((await download("设计文件")).buffer)["document.json"],
          ),
        ),
      );
    const backup = async () => {
      await menu();
      const bytes = await download("下载存储备份");
      const raw = JSON.parse(bytes.buffer.toString("utf8"));
      if (await b("下载存储备份").isVisible()) await p.keyboard.press("Escape");
      return {
        current: docInfo(raw.current),
        previous: raw.previous ? docInfo(raw.previous) : null,
      };
    };
    const shot = async (id) => {
      await p.mouse.move(5, 1);
      await p.waitForTimeout(150);
      const file = id + ".png";
      await p.screenshot({ path: path.join(out, file) });
      (report.screenshots ??= []).push(file);
    };
    const start = async (label, btn = "新建移动端设计") => {
      await click(btn);
      await p
        .locator('.design-node[data-node-type="frame"]:visible')
        .first()
        .waitFor();
      await rename(label);
    };
    const choose = async (label, buf) => {
      const [picker] = await Promise.all([
        p.waitForEvent("filechooser"),
        click(label),
      ]);
      await picker.setFiles(buf);
    };
    const fresh = async (label) => {
      const before = p.url();
      await click("新建设计标签页");
      await p.waitForURL((u) => u.href !== before);
      await p.locator(".editor-canvas:visible").first().waitFor();
      await rename(label);
    };
    return {
      p,
      b,
      click,
      home,
      tabs,
      title,
      menu,
      waitSaved,
      rename,
      download,
      read,
      backup,
      shot,
      start,
      choose,
      fresh,
    };
  }
  try {
    await steps(await open(), open, record);
    assert.deepEqual(report.pageErrors, []);
    report.completed = true;
    await writeFile(
      path.join(out, name + ".json"),
      JSON.stringify(report, null, 2) + "\n",
    );
  } finally {
    await ctx.close();
  }
}
try {
  for (const capacity of [false, true]) {
    await run(capacity ? "full" : "switch", async (a, open, record) => {
      await a.start("同步原稿");
      const url = a.p.url();
      const first = a.p.getByRole("tab", { name: "同步原稿", exact: true });
      const orig = await a.read();
      record("initial", orig);
      const peer = await open(url);
      await peer.waitSaved("同步原稿");
      await peer.rename("另窗新版本");
      const live = await peer.read();
      record("peer", live);
      await a.click("添加画板");
      await a.p.waitForTimeout(540);
      const dirty = async () => first.getAttribute("aria-description");
      const status = async () => ({
        count: await a.tabs.count(),
        unsaved: await dirty(),
        warning: (await a.p.locator("body").innerText())
          .split("\n")
          .filter((v) => /更新|打开文件|未保存|重新打开|冲突|保存失败/.test(v)),
      });
      record("failure", await status());
      await a.shot(capacity ? "04-conflict-full" : "01-conflict");
      const unsaved = await a.read();
      record("rescueDownload", unsaved);
      assert.ok(unsaved.nodes > orig.nodes);
      await a.fresh("新稿 02");
      record("switched", await status());
      if (capacity) {
        for (let i = 3; i <= 23; i++)
          await a.fresh("新稿 " + String(i).padStart(2, "0"));
        record("atCapacity", await status());
        await a.shot("05-capacity");
        await a.fresh("新稿 24");
        const after = () =>
          a.tabs.evaluateAll((els) => ({
            count: els.length,
            first: els[1].ariaLabel,
            last: els.at(-1).ariaLabel,
            active: els.find(
              (el) => el.getAttribute("aria-selected") === "true",
            ).ariaLabel,
          }));
        record("opened", await after());
        await a.p.locator(".editor-canvas:visible").first().focus();
        await a.p.keyboard.press("Meta+Shift+t");
        await a.p.waitForTimeout(400);
        record("reopenShortcut", await after());
        await a.shot("06-eviction");
        await a.click("打开本机工作空间文件列表");
        await a.b("删除 另窗新版本").waitFor();
        record("catalog", await a.b("删除 另窗新版本").count());
        await a.click("关闭本机文件");
        const reloaded = await open(url);
        await reloaded.waitSaved();
        record("persisted", await reloaded.backup());
      } else {
        await a.shot("02-after-switch");
        await first.click();
        await a.waitSaved();
        record("returned", await a.read());
        record("stored", await a.backup());
        await a.shot("03-returned");
      }
    });
  }
  await run("home", async (a, open, record) => {
    await a.start("双窗原稿");
    const peer = await open(a.p.url());
    await peer.waitSaved("双窗原稿");
    await peer.rename("同步后稿名");
    const marker = "本窗未落盘改名";
    await a.title.fill(marker);
    await a.title.press("Enter");
    const tab = a.p.getByRole("tab", { name: marker, exact: true });
    await tab.waitFor();
    await a.p.waitForTimeout(350);
    record("beforeHome", {
      tabCount: await a.tabs.count(),
      title: await a.title.inputValue(),
      unsaved: await tab.getAttribute("aria-description"),
    });
    await a.shot("07-home-start");
    await a.home();
    await a.b("新建移动端设计").waitFor();
    record("inHome", {
      tabCount: await a.tabs.count(),
      marker: await tab.count(),
      unsaved: await tab.getAttribute("aria-description"),
    });
    await a.shot("08-home-tab");
    await tab.click();
    await a.waitSaved();
    record("afterHome", {
      title: await a.title.inputValue(),
      undo: await a.b("撤销").isEnabled(),
      copies: await a.backup(),
    });
    await a.shot("09-home-reopen");
  });
  await run("delete", async (a, _open, record) => {
    const name = "临时稿件";
    const rm = "删除 " + name + " 副本";
    await a.start(name);
    const initial = await a.read();
    record("initial", initial);
    const browse = async () => {
      await a.click("打开本机工作空间文件列表");
      await a.b("关闭本机文件").waitFor();
    };
    await browse();
    await a.click("复制 " + name);
    await a.b(rm).waitFor();
    record("before", {
      count: await a.b(rm).count(),
      original: await a.b("删除 " + name).count(),
    });
    await a.shot("10-delete");
    await a.click(rm);
    await a.p.waitForTimeout(400);
    record("after", {
      count: await a.b(rm).count(),
      confirmation: await a.b("确认删除").count(),
      restoration: (await a.p.locator("body").innerText())
        .split("\n")
        .filter((s) => /回收|已删除|恢复|撤回/.test(s)),
    });
    await a.shot("11-deleted");
    await a.click("关闭本机文件");
    await a.p.reload();
    await a.waitSaved(name);
    await browse();
    record("afterReload", {
      count: await a.b(rm).count(),
      original: await a.b("删除 " + name).count(),
    });
    await a.shot("12-delete-reload");
    await a.click("关闭本机文件");
    const remaining = await a.read();
    assert.equal(remaining.nodeHash, initial.nodeHash);
    record("remaining", remaining);
  });
  await run("replace", async (a, _open, record) => {
    const A = "手机原件",
      B = "桌面来稿";
    await a.start(B, "新建桌面端设计");
    const native = await a.download("设计文件");
    await a.home();
    await a.start(A);
    const original = await a.read();
    record("mobile", original);
    const count = await a.tabs.count(),
      before = a.p.url();
    const replace = async () => {
      await a.choose("导入设计文件", native);
      await a.waitSaved(B);
    };
    await a.shot("13-before");
    await replace();
    record("imported", {
      sameUrl: before === a.p.url(),
      sameTabs: count === (await a.tabs.count()),
      rollback: await a.b("撤销").isEnabled(),
      backup: await a.backup(),
    });
    await a.shot("14-import");
    await a.click("撤销");
    await a.waitSaved(A);
    const recovered = await a.read();
    assert.equal(recovered.nodeHash, original.nodeHash);
    record("undo", recovered);
    await replace();
    await a.rename("桌面来稿 第二次保存");
    await a.p.reload();
    await a.waitSaved("桌面来稿 第二次保存");
    record("postSave", {
      undo: await a.b("撤销").isEnabled(),
      backup: await a.backup(),
    });
    await a.menu();
    await a.click("恢复上次保存版本");
    await a.waitSaved(B);
    record("postRestore", await a.read());
    await a.shot("15-restored");
    await a.home();
    await a.start("独立打开对照");
    const tabCount = await a.tabs.count(),
      beforeOpen = a.p.url(),
      control = await a.read();
    await a.menu();
    await a.choose("打开设计文件…", native);
    await a.waitSaved(B);
    record("menuOpen", {
      newUrl: a.p.url() !== beforeOpen,
      tabDelta: (await a.tabs.count()) - tabCount,
      details: await a.read(),
    });
    await a.p.getByRole("tab", { name: "独立打开对照", exact: true }).click();
    await a.waitSaved("独立打开对照");
    const after = await a.read();
    record("controlRetained", after.nodeHash === control.nodeHash);
  });
} finally {
  await browser.close();
}

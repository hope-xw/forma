// Run against an isolated local Vite instance. No user profile or remote services.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { unzipSync, strFromU8 } from "fflate";
import { launchQaBrowser } from "./qa-browser.mjs";

const server = new URL(process.env.FORMA_URL || "http://127.0.0.1:5262/");
assert.equal(server.hostname, "127.0.0.1");
const out =
  process.env.QA_OUT || (await mkdtemp(path.join(tmpdir(), "forma-delete-")));
await mkdir(out, { recursive: true });
console.info("输出", out);
const engine = process.env.QA_ENGINE || "chromium";
const browser = await launchQaBrowser(engine);
const viewport = { width: 1280, height: 760 };
const context = await browser.newContext({ viewport, acceptDownloads: true });
const page = await context.newPage();
const report = {
  id: "01.02-R05",
  issue: "UI-01",
  version: JSON.parse(await readFile("package.json")).version,
  engine,
  browser: browser.version(),
  platform: process.platform + " " + process.arch,
  viewport,
  screens: [],
  results: {},
  errors: [],
};
const add = (key, value) => {
  report.results[key] = value;
  console.info(key, JSON.stringify(value).slice(0, 200));
};
const b = (name, p = page) =>
  p.getByRole("button", { name, exact: true }).filter({ visible: true });
const input = (name, p = page) =>
  p.getByLabel(name, { exact: true }).filter({ visible: true });
const click = (name, p = page) => b(name, p).click();
const saved = async (p = page) =>
  p
    .getByTitle("已保存到此浏览器", { exact: true })
    .filter({ visible: true })
    .first()
    .waitFor();
const shot = async (id, p = page) => {
  await p.mouse.move(0, 0);
  await p.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  await p.screenshot({
    path: path.join(out, id + ".png"),
    animations: "disabled",
  });
  report.screens.push(id + ".png");
};
async function rename(name, p = page) {
  const title = input("文件名", p);
  await title.fill(name);
  await title.press("Enter");
  await saved(p);
  assert.equal(await title.inputValue(), name);
}
const digest = (value) => createHash("sha256").update(value).digest("hex");
async function snapshot(name, p = page) {
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    click("下载 " + name, p),
  ]);
  const bytes = await readFile(await download.path());
  const packed = unzipSync(bytes);
  const doc = JSON.parse(strFromU8(packed["document.json"]));
  return {
    name: doc.name,
    id: doc.id,
    revision: doc.revision,
    pages: doc.pages?.length,
    activeNodes: doc.nodes.length,
    nodeHash: digest(JSON.stringify(doc.nodes)),
    libraryHash: digest(JSON.stringify(doc.libraries ?? {})),
    designHash: digest(JSON.stringify([doc.designSystem, doc.tokens])),
    assetHashes: Object.entries(packed)
      .filter(([file]) => file.startsWith("assets/"))
      .map(([, bytes]) => digest(bytes)),
    previewHash: digest(packed["preview.svg"]),
    documentHash: digest(packed["document.json"]),
  };
}
const openFiles = async (p = page) => {
  await click("打开本机工作空间文件列表", p);
  await b("关闭本机文件", p).waitFor();
};
const confirmation = page.getByRole("alertdialog");
async function verifyPrompt(name, permanent = false) {
  await confirmation.waitFor();
  const message = await confirmation.innerText();
  assert.ok(message.includes("「" + name + "」"), message);
  const focus = await page.evaluate(() => document.activeElement?.innerText);
  assert.equal(focus, "取消");
  assert.ok(message.includes(permanent ? "此操作无法撤销" : "可在本机"));
  return { message, focus };
}
async function trash(name) {
  await click("删除 " + name);
  await verifyPrompt(name);
  await click("移至最近删除");
  await confirmation.waitFor({ state: "detached" });
  await b("删除 " + name).waitFor({ state: "detached" });
}
async function restore(name) {
  await click("恢复 " + name);
  await b("恢复 " + name).waitFor({ state: "detached" });
  return page
    .getByRole("dialog", { name: "最近删除" })
    .getByRole("status")
    .innerText();
}
async function cover(name) {
  const thumb = b("打开 " + name).locator("img");
  await thumb.scrollIntoViewIfNeeded();
  await thumb.waitFor();
  return thumb.evaluate(async (img) => {
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  });
}
const source = "移动组件库校对";
const project = "产品设计";
const copy = source + " 副本";
page.on("pageerror", (e) => report.errors.push(e.message));
page.setDefaultTimeout(12000);
try {
  await page.goto(server.href);
  await click("新建项目");
  await input("项目名称").fill(project);
  await click("创建项目");
  await page.getByRole("heading", { name: project, exact: true }).waitFor();
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    click("导入设计文件"),
  ]);
  await picker.setFiles(
    "docs/evidence/2026-12-14/ui-audit/mobile-studio.forma",
  );
  await page.locator(".editor-canvas:visible").first().waitFor();
  await saved();
  await rename(source);
  await openFiles();
  await click(project);
  await click("复制 " + source);
  await b("删除 " + copy).waitFor();
  const before = await snapshot(copy);
  const dimensions = await cover(copy);
  const originalKey = await b("删除 " + copy).evaluate(
    (el) => el.closest("[data-file-key]").dataset.fileKey,
  );
  add("before", { ...before, cover: dimensions });
  await click("删除 " + copy);
  add("prompt", await verifyPrompt(copy));
  await shot("01-confirm");
  await page.keyboard.press("Escape");
  await confirmation.waitFor({ state: "detached" });
  assert.deepEqual(await snapshot(copy), before);
  await click("删除 " + copy);
  await click("取消");
  assert.deepEqual(await snapshot(copy), before);
  add("cancelAndEscapeUnchanged", true);

  // Fail the recovery write before the live record can be removed.
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (
        this.name === "documents" &&
        String(key).startsWith("__forma_internal_trash__:")
      ) {
        IDBObjectStore.prototype.add = add;
        throw new DOMException("模拟空间不足", "QuotaExceededError");
      }
      return add.apply(this, arguments);
    };
  });
  await click("删除 " + copy);
  await click("移至最近删除");
  const alert = confirmation.getByRole("alert");
  await alert.waitFor();
  assert.match(await alert.innerText(), /空间不足/);
  await shot("02-no-space");
  await click("取消");
  assert.deepEqual(await snapshot(copy), before);
  add("quotaAbortPreservedSource", true);

  const stale = await context.newPage();
  await stale.goto(new URL("?file=" + originalKey, server).href);
  await saved(stale);
  await trash(copy);
  await shot("03-removed");
  await page.reload();
  await saved();
  await openFiles();
  await b("删除 " + source).waitFor();
  assert.equal(await b("删除 " + copy).count(), 0);
  await click("最近删除");
  await b("恢复 " + copy).waitFor();
  await shot("04-after-reload");
  await click("永久删除 " + copy);
  add("purgePrompt", await verifyPrompt(copy, true));
  await page.keyboard.press("Escape");
  await confirmation.waitFor({ state: "detached" });
  await b("恢复 " + copy).waitFor();
  add("restoreMessage", await restore(copy));
  await click("关闭最近删除");
  await click(project);
  await b("删除 " + copy).waitFor();
  const restoredKey = await b("删除 " + copy).evaluate(
    (el) => el.closest("[data-file-key]").dataset.fileKey,
  );
  assert.notEqual(restoredKey, originalKey);
  assert.deepEqual(await snapshot(copy), before);
  assert.deepEqual(await cover(copy), dimensions);
  add("restored", {
    newKey: true,
    project,
    cover: dimensions,
    allHashesMatch: true,
  });
  await shot("05-restored");

  const staleName = input("文件名", stale);
  await staleName.fill("旧窗口覆盖尝试");
  await staleName.press("Enter");
  const conflict = stale.getByRole("alert").filter({ visible: true }).first();
  await conflict.waitFor({ timeout: 5500 });
  add("conflict", await conflict.innerText());
  assert.match(
    await conflict.innerText(),
    /其他窗口|另一个标签页|已不存在|保存失败|已删除|其他标签页/,
  );
  await shot("06-stale", stale);
  assert.deepEqual(await snapshot(copy), before);
  await stale.close();
  add("staleWriterRejected", true);
  await trash(copy);
  await click("关闭本机文件");
  await page.getByRole("tab", { name: "返回工作台", exact: true }).click();
  await click("最近删除");
  await click("永久删除 " + copy);
  await verifyPrompt(copy, true);
  await shot("07-purge");
  await click("永久删除");
  await confirmation.waitFor({ state: "detached" });
  await b("恢复 " + copy).waitFor({ state: "detached" });
  await click("关闭最近删除");
  await page.goto(server.href);
  await click("最近删除");
  await page.getByText("没有待恢复的文件", { exact: true }).waitFor();
  await shot("08-empty");
  add("manualPurgeSurvivedReload", true);
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  console.error(
    error.message,
    (await page.locator("body").innerText()).slice(-380),
  );
  console.error(await page.locator(".file-trash-dialog").allInnerTexts());
  throw error;
} finally {
  await writeFile(
    path.join(out, engine + ".json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  await browser.close();
}

// Exercise the file picker from the Web UI. Only the named failure scenario injects an IDB write fault.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { strFromU8, unzipSync } from "fflate";
import { launchQaBrowser } from "./qa-browser.mjs";

const origin = new URL(process.env.FORMA_URL ?? "http://127.0.0.1:5261/");
assert.equal(origin.hostname, "127.0.0.1");
const out = process.argv.includes("--archive")
  ? "docs/evidence/2026-12-15/p0/import"
  : await mkdtemp(path.join(tmpdir(), "forma-import-"));
await mkdir(out, { recursive: true });
console.log("Evidence", out);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const browser = await launchQaBrowser("chromium");
const viewport = { width: 1360, height: 800 };
const context = await browser.newContext({ viewport, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(9000);
const report = {
  browser: browser.version(),
  viewport,
  errors: [],
  paths: {},
  screenshots: [],
};
page.on("pageerror", (e) => report.errors.push(e.message));
const record = (k, v) => {
  report.paths[k] = v;
  console.log(k, JSON.stringify(v).slice(0, 136));
};
const b = (name) =>
  page.getByRole("button", { name, exact: true }).filter({ visible: true });
const tab = (name) => page.getByRole("tab", { name, exact: true });
const menu = () => page.getByLabel("文件菜单", { exact: true }).click();
const title = page.getByRole("textbox", { name: "文件名", exact: true });
const dialog = page.getByRole("alertdialog", { name: "替换当前设计" });
const shot = async (name) => {
  await page.mouse.move(5, 1);
  await page.waitForTimeout(150);
  const file = name + ".png";
  await page.screenshot({ path: path.join(out, file) });
  report.screenshots.push(file);
};
const saved = async (name) => {
  await page.waitForFunction(
    (expected) =>
      [...document.querySelectorAll('input[aria-label="文件名"]')].some(
        (el) => el.offsetWidth && el.value === expected,
      ),
    name,
  );
  await page.locator('[title="已保存到此浏览器"]:visible').first().waitFor();
};
const rename = async (name) => {
  await title.fill(name);
  await title.press("Enter");
  await saved(name);
};
const start = async (label, name) => {
  await b(label).click();
  await page
    .locator(".design-node[data-node-type=frame]:visible")
    .first()
    .waitFor();
  await rename(name);
};
const download = async () => {
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    b("设计文件").click(),
  ]);
  return {
    name: d.suggestedFilename(),
    mimeType: "application/octet-stream",
    buffer: await readFile(await d.path()),
  };
};
const packInfo = ({ buffer }) => {
  const files = unzipSync(buffer),
    doc = JSON.parse(strFromU8(files["document.json"]));
  const assets = Object.entries(files)
    .filter(([key]) => key.startsWith("assets/"))
    .map(([key, data]) => ({ key, bytes: data.length, sha256: hash(data) }));
  return {
    name: doc.name,
    revision: doc.revision,
    nodeCount: doc.nodes.length,
    frames: doc.nodes
      .filter((n) => n.type === "frame")
      .map((n) => [n.style.width, n.style.height]),
    nodeHash: hash(JSON.stringify(doc.nodes)),
    assets,
  };
};
const choose = async (label, file) => {
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    b(label).click(),
  ]);
  await picker.setFiles(file);
};
const chooseReplacement = async (file) => {
  await menu();
  await choose("替换当前设计…", file);
};
const fileState = () =>
  page.evaluate(async () => {
    const request = indexedDB.open("forma-studio");
    const query = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    const db = await query(request);
    try {
      const tx = db.transaction(["documents", "files"]),
        files = await query(tx.objectStore("files").getAll());
      const result = await Promise.all(
        files.map(async (f) => {
          const r = await query(tx.objectStore("documents").get(f.key));
          return {
            key: f.key,
            name: f.name,
            generation: r.generation,
            revision: r.current.revision,
            previous: r.previous?.revision ?? null,
            epoch: r.replacementEpoch,
          };
        }),
      );
      return result;
    } finally {
      db.close();
    }
  });
const oldName = "春日手机稿",
  newName = "桌面活动页";
const current = async () => packInfo(await download());
try {
  await page.goto(origin.href);
  await start("新建桌面端设计", newName);
  const incoming = await download();
  const target = packInfo(incoming);
  record("incoming", target);
  await tab("返回工作台").click();
  await start("新建移动端设计", oldName);
  const asset = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAA0AAAAHCAIAAABcElBNAAAAFUlEQVR4nGP0MFRkIAIwEaNoGKkDALAjAKhevskuAAAAAElFTkSuQmCC",
    "base64",
  );
  await choose("置入图像或 SVG", {
    name: "test-leaf.png",
    mimeType: "image/png",
    buffer: asset,
  });
  await page.locator(".design-node:visible").nth(1).waitFor();
  await saved(oldName);
  await b("添加画板").click();
  await saved(oldName);
  const original = await current();
  assert.equal(original.frames.length, 2);
  assert.equal(original.assets.length, 1);
  assert.equal(original.assets[0].sha256, hash(asset));
  record("original", original);
  const before = page.url(),
    tabs = page.locator(".workspace-tabbar [role=tab]"),
    count = await tabs.count();
  await choose("导入设计文件", incoming);
  await saved(newName);
  assert.notEqual(page.url(), before);
  assert.equal(await tabs.count(), count + 1);
  assert.equal((await current()).nodeHash, target.nodeHash);
  await shot("01-import");
  await tab(oldName).click();
  await saved(oldName);
  assert.equal(page.url(), before);
  assert.deepEqual(await current(), original);
  record("defaultOpen", { newTab: true, originalUnchanged: true });
  await menu();
  await choose("打开设计文件…", incoming);
  await saved(newName);
  assert.notEqual(page.url(), before);
  assert.equal(await tabs.count(), count + 2);
  assert.equal((await current()).nodeHash, target.nodeHash);
  await tab(oldName).click();
  await saved(oldName);
  assert.deepEqual(await current(), original);
  record("fileMenuOpen", { newTab: true, originalUnchanged: true });
  const baseline = await fileState();
  const unchanged = async (name) => {
    assert.equal(page.url(), before);
    assert.deepEqual(await current(), original);
    assert.deepEqual(await fileState(), baseline);
    record(name, { unchanged: true, files: baseline.length });
  };
  const confirm = async () => {
    await chooseReplacement(incoming);
    await dialog.waitFor();
    const text = await dialog.innerText();
    assert.ok(
      [oldName, newName, incoming.name, "本机文件", "替换前"].every((s) =>
        text.includes(s),
      ),
      text,
    );
    assert.equal(await dialog.locator("button:focus").textContent(), "取消");
    return text;
  };
  record("confirm", await confirm());
  await shot("02-confirm");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await unchanged("escape");
  await confirm();
  await dialog.getByRole("button", { name: "取消" }).click();
  await unchanged("cancel");
  await chooseReplacement({
    ...incoming,
    buffer: incoming.buffer.subarray(0, 72),
  });
  await page
    .getByText(/导入失败/)
    .first()
    .waitFor();
  await shot("03-corrupt");
  await unchanged("truncatedPackage");
  await confirm();
  // Throw after the new backup has been prepared and staged but before the
  // original record can be overwritten. The whole transaction must roll back.
  await page.evaluate((name) => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, ...args) {
      if (this.name === "documents" && value?.current?.name === name) {
        IDBObjectStore.prototype.put = put;
        throw new DOMException("simulated full storage", "QuotaExceededError");
      }
      return put.call(this, value, ...args);
    };
  }, newName);
  await b("备份并替换").click();
  await dialog.getByRole("alert").waitFor();
  const fault = await dialog.getByRole("alert").innerText();
  assert.match(fault, /空间不足/);
  record("injectedQuotaError", fault);
  await shot("04-quota");
  await page.keyboard.press("Escape");
  await unchanged("quotaRollback");
  await confirm();
  await b("备份并替换").click();
  await saved(newName);
  assert.equal(page.url(), before);
  const replaced = await current();
  assert.equal(replaced.nodeHash, target.nodeHash);
  record("replaced", replaced);
  const after = await fileState();
  assert.equal(after.length, baseline.length + 1);
  const backup = after.find((f) => !baseline.some((o) => o.key === f.key));
  assert.ok(backup.name.startsWith("替换前 · " + oldName + " · "));
  await shot("05-replaced");
  await b("撤销").click();
  await saved(oldName);
  const undo = await current();
  assert.equal(undo.nodeHash, original.nodeHash);
  assert.deepEqual(undo.assets, original.assets);
  record("undo", undo);
  await b("重做").click();
  await saved(newName);
  assert.equal((await current()).nodeHash, target.nodeHash);
  await rename("桌面改版一");
  await rename("桌面改版二");
  await page.reload();
  await saved("桌面改版二");
  const final = await current();
  assert.equal(final.nodeHash, target.nodeHash);
  record("twoSavesAndReload", final);
  await b("打开本机工作空间文件列表").click();
  const reopen = b("打开 " + backup.name);
  await reopen.waitFor();
  await shot("06-catalog");
  await reopen.click();
  await saved(backup.name);
  assert.notEqual(page.url(), before);
  const restored = await current();
  assert.equal(restored.nodeHash, original.nodeHash);
  assert.deepEqual(restored.assets, original.assets);
  record("independentCopy", restored);
  await shot("07-reopened");
  await tab("桌面改版二").click();
  await saved("桌面改版二");
  assert.deepEqual(await current(), final);
  record("replacedPreserved", true);
  // A peer commits while the confirmation dialog is open. Neither revision
  // may be silently replaced, and no orphan copy should be added.
  const peer = await context.newPage();
  await peer.goto(page.url());
  const peerTitle = peer.getByRole("textbox", { name: "文件名", exact: true });
  await peerTitle.waitFor();
  await chooseReplacement(incoming);
  await dialog.waitFor();
  await peerTitle.fill("另窗修改");
  await peerTitle.press("Enter");
  await peer.locator('[title="已保存到此浏览器"]:visible').first().waitFor();
  const remote = await fileState();
  assert.equal(remote.filter((f) => f.name === "另窗修改").length, 1);
  await b("备份并替换").click();
  const warning = await dialog.getByRole("alert").innerText();
  assert.match(warning, /另一个标签页|其他窗口/);
  await shot("08-conflict");
  await page.keyboard.press("Escape");
  assert.deepEqual(await current(), final);
  assert.deepEqual(await fileState(), remote);
  await page.reload();
  await saved("另窗修改");
  record("concurrentUpdate", { warning, noOrphan: true, peerPreserved: true });
  assert.deepEqual(report.errors, []);
  await writeFile(
    path.join(out, "import.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
} catch (err) {
  console.error((await page.locator("body").innerText()).slice(0, 470));
  throw err;
} finally {
  await browser.close();
}

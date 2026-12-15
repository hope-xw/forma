// Exercise navigation from two live editor windows sharing an isolated Web profile.
import { launchQaBrowser } from "./qa-browser.mjs";
import { mkdir, readFile, writeFile, mkdtemp } from "node:fs/promises";
import { createHash } from "node:crypto";
import { unzipSync, strFromU8 } from "fflate";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
const base = new URL(process.env.FORMA_URL || "http://127.0.0.1:5260/");
assert.equal(base.hostname, "127.0.0.1");
const out =
  process.env.QA_OUT || (await mkdtemp(path.join(tmpdir(), "forma-tabs-")));
await mkdir(out, { recursive: true });
console.log("Tab evidence", out);
const b = await launchQaBrowser("chromium");
const report = {
  requirement: "01.09-R07",
  browser: b.version(),
  version: JSON.parse(await readFile("package.json")).version,
  viewport: { width: 1360, height: 800 },
  cases: [],
};
async function run(full) {
  const ctx = await b.newContext({ viewport: report.viewport });
  const errors = [];
  const page = async (url) => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    await p.goto(url);
    const button = (name) =>
      p
        .getByRole("button", { name, exact: true })
        .filter({ visible: true })
        .first();
    const title = p
      .getByLabel("文件名", { exact: true })
      .filter({ visible: true })
      .first();
    const saved = async (name) => {
      await title.waitFor();
      if (name)
        await p.waitForFunction(
          (n) =>
            [...document.querySelectorAll('input[aria-label="文件名"]')].some(
              (i) => i.offsetWidth && i.value === n,
            ),
          name,
        );
      await p.locator('[title="已保存到此浏览器"]:visible').first().waitFor();
    };
    const rename = async (name) => {
      await title.fill(name);
      await title.press("Enter");
      await saved(name);
    };
    const download = async (label = "设计文件") => {
      const [file] = await Promise.all([
        p.waitForEvent("download"),
        button(label).click(),
      ]);
      const doc = JSON.parse(
        strFromU8(
          unzipSync(await readFile(await file.path()))["document.json"],
        ),
      );
      return {
        name: doc.name,
        nodes: doc.nodes.length,
        frames: doc.nodes
          .filter((n) => n.type === "frame")
          .map((n) => [n.style.width, n.style.height]),
        hash: createHash("sha256")
          .update(JSON.stringify(doc.nodes))
          .digest("hex"),
      };
    };
    return { p, button, title, rename, saved, download };
  };
  const a = await page(base.href),
    { p, button } = a;
  const shot = async (name) => {
    await p.mouse.move(3, 3);
    await p.waitForTimeout(140);
    await p.screenshot({
      path: path.join(out, (full ? "full-" : "two-") + name + ".png"),
    });
  };
  const row = { full, paths: [] };
  try {
    await button("新建移动端设计").click();
    await p
      .locator('.design-node[data-node-type="frame"]:visible')
      .first()
      .waitFor();
    await a.rename("双窗原稿");
    const url = p.url();
    const original = p.getByRole("tab", { name: "双窗原稿", exact: true });
    const home = p.getByRole("tab", { name: "返回工作台", exact: true });
    const tabs = p.locator(".workspace-tabbar [role=tab]");
    const fresh = async (i) => {
      const prev = p.url();
      await button("新建设计标签页").click();
      await p.waitForURL((u) => u.href !== prev);
      await a.rename("其他设计 " + i);
    };
    if (full) {
      for (let i = 2; i <= 23; i++) await fresh(i);
      await original.click();
      await a.saved("双窗原稿");
    }
    row.startTabs = await tabs.count();
    assert.equal(row.startTabs, full ? 24 : 2);
    const peer = await page(url);
    await peer.saved("双窗原稿");
    await peer.rename("另窗新版本");
    row.peer = await peer.download();
    await button("添加画板").click();
    await p
      .getByText(/此文件已在另一个标签页更新/)
      .first()
      .waitFor();
    row.draft = await a.download();
    assert.equal(row.draft.frames.length, 2);
    const dialog = p.getByRole("dialog", { name: "保留未保存的修改" });
    const guard = async (key, attempt) => {
      await attempt();
      await dialog.waitFor();
      assert.equal(p.url(), url);
      assert.equal(await tabs.count(), row.startTabs);
      assert.equal(await original.getAttribute("aria-selected"), "true");
      assert.equal(
        await dialog.evaluate((d) => d.contains(document.activeElement)),
        true,
      );
      row.paths.push(key);
    };
    await guard("工作台", () => home.click());
    await shot("guard");
    await p.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.ok(await button("撤销").isEnabled());
    await button("撤销").click();
    assert.equal((await a.download()).frames.length, 1);
    await button("重做").click();
    assert.deepEqual(await a.download(), row.draft);
    await guard("关闭", () => button("关闭标签页 双窗原稿").click());
    await button("留在这里").click();
    await guard("新建", () => button("新建设计标签页").click());
    await button("留在这里").click();
    await p.locator(".editor-canvas:visible").first().focus();
    await guard("Alt+W", () => p.keyboard.press("Alt+w"));
    await button("留在这里").click();
    await guard("Ctrl+Tab", () => p.keyboard.press("Control+Tab"));
    await button("留在这里").click();
    await guard("关闭其他", async () => {
      await home.click({ button: "right" });
      await p.getByText("关闭其他标签页", { exact: true }).click();
    });
    await button("放弃本窗修改…").click();
    await button("留在这里").click();
    await guard("保留本窗", () => home.click());
    if (!full) {
      await p.evaluate(() => {
        const proto = IDBObjectStore.prototype,
          put = proto.put;
        proto.put = function (...args) {
          if (this.name === "documents") {
            proto.put = put;
            throw new DOMException("Test quota", "QuotaExceededError");
          }
          return put.apply(this, args);
        };
      });
      await button("保留为新文件").click();
      await dialog.getByText(/副本未能完整保存/).waitFor();
      await shot("quota");
      row.quota = "blocked";
      assert.equal(p.url(), url);
    }
    row.download = await a.download("下载当前稿");
    assert.deepEqual(row.download, row.draft);
    assert.ok(await dialog.isVisible());
    await button("保留为新文件").click();
    await dialog.waitFor({ state: "hidden" });
    await a.saved("双窗原稿 · 保留副本");
    const copyUrl = p.url();
    assert.notEqual(copyUrl, url);
    row.copy = await a.download();
    await p.reload();
    await a.saved("双窗原稿 · 保留副本");
    assert.deepEqual(await a.download(), row.copy);
    assert.equal(row.copy.hash, row.draft.hash);
    row.finalTabs = await tabs.count();
    assert.equal(row.finalTabs, full ? 24 : 3);
    await shot("reopened");
    await peer.p.reload();
    await peer.saved("另窗新版本");
    row.peerAfter = await peer.download();
    assert.deepEqual(row.peerAfter, row.peer);
    assert.deepEqual(errors, []);
    report.cases.push(row);
    console.log("Passed", row.paths, row.finalTabs);
  } catch (e) {
    console.log(
      "errors",
      errors,
      await p
        .locator("body")
        .innerText()
        .then((t) => t.slice(-380)),
    );
    await shot("error");
    throw e;
  } finally {
    await ctx.close();
  }
}
try {
  await run(false);
  await run(true);
  await writeFile(
    path.join(out, "tabs.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
} finally {
  await b.close();
}

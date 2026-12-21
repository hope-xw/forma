// Recheck the delivered file itself in clean browser profiles, including reloads.
// Run against a disposable local Forma production preview from the project root.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";

const url = new URL(process.env.FORMA_URL || "http://127.0.0.1:5173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
url.search = "?editor=1";
const file = "field-atlas-glass.forma";
const sampleFile = fileURLToPath(new URL(file, import.meta.url));
const bytes = await readFile(sampleFile);
const digest = createHash("sha256").update(bytes).digest("hex");
const sample = JSON.parse(
  await readFile(new URL("sample.json", import.meta.url), "utf8"),
);
assert.equal(digest, sample.result.designSha256);
const local = new URL("./index.html", import.meta.url).href;

async function getFile(browser) {
  const page = await browser.newPage({ acceptDownloads: true });
  try {
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(local);
    await page.evaluate(() => document.fonts.ready);
    const items = page.locator("nav button");
    assert.equal(await items.count(), 15);
    const widths = [1440, 1024, 650, 390, 320];
    for (const width of widths) {
      await page.setViewportSize({ width, height: width > 650 ? 960 : 690 });
      for (let i = 0; i < 15; i++) {
        await items.nth(i).click();
        const screen = await page.evaluate(async () => {
          const figures = [...document.querySelectorAll("figure img")];
          await Promise.all([...document.images].map((e) => e.decode()));
          await new Promise((r) => requestAnimationFrame(r));
          const b = document.querySelector(".sample").getBoundingClientRect();
          const d = document
            .querySelector(".top strong")
            .getBoundingClientRect();
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            header:
              b.left - d.right >= 5 && b.right <= innerWidth && d.height <= 30,
            loaded:
              figures.length === 2 &&
              [...document.images].every(
                (el) => el.complete && el.naturalWidth && el.width > 0,
              ),
            index: [...document.querySelectorAll("nav button")].findIndex(
              (el) => el.ariaCurrent === "true",
            ),
          };
        });
        assert.deepEqual(
          screen,
          { overflow: 0, header: true, loaded: true, index: i },
          JSON.stringify({ width, i, screen }),
        );
      }
      await page.keyboard.press("ArrowRight");
      assert.equal(await items.nth(0).getAttribute("aria-current"), "true");
    }
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.locator("a.sample").click(),
    ]);
    const buffer = await readFile(await download.path());
    assert.equal(download.suggestedFilename(), file);
    assert.ok(bytes.equals(buffer));
    assert.deepEqual(errors, []);
    return { widths, buffer };
  } finally {
    await page.close();
  }
}

async function replay(browser, selection) {
  const page = await browser.newPage({
    viewport: { width: 1438, height: 920 },
    deviceScaleFactor: 2,
  });
  try {
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url.href);
    const app = page.locator(".app:visible");
    const section = app.locator(".right-panel .effect-inspector");
    const rows = section.locator(".effect-name");
    const popup = page.locator(".effect-popup:visible");
    const button = (name, parent = app) =>
      parent.getByRole("button", { name, exact: true });
    const click = (name, parent) => button(name, parent).click();
    const close = async () => {
      await click("关闭效果设置", popup);
      await popup.waitFor({ state: "hidden" });
    };
    const root = app.locator('.selected[data-node-id="atlas-tablet-root"]');
    const plate = root.locator("[data-liquid-glass]").first();
    const select = async () => {
      await app
        .getByRole("button", { name: /04 Field Atlas/ })
        .first()
        .click();
      await click("选择图层 iPad · 雾岭路线规划");
      await root.waitFor();
      await section.waitFor({ state: "attached" });
      assert.equal(await app.locator(".file-page").count(), 4);
    };
    const field = (name) => popup.getByLabel(name, { exact: true });
    const checkGlass = async () => {
      assert.deepEqual(await rows.allTextContents(), ["液态玻璃"]);
      await plate.waitFor({ state: "attached" });
      await click("编辑液态玻璃", section);
      for (const [name, n] of [
        ["透光", 83],
        ["折射", 56],
        ["高光", 84],
      ]) {
        assert.equal(await field("液态玻璃" + name).inputValue(), String(n));
      }
      await close();
    };
    // Distinguish the file menu's independent open from legacy in-place
    // imports. A cancelled picker followed by automation injecting a File
    // directly into the input is not an accepted picker selection.
    const tabs = page.locator('.workspace-tabbar [role="tab"]');
    const input = app.getByTestId("design-file-input");
    await input.waitFor({ state: "attached" });
    const initial = await tabs.allTextContents();
    assert.equal(initial.length, 2);
    const eventLog = await input.evaluateHandle((el) => {
      const log = [];
      for (const type of ["click", "cancel", "change"])
        el.addEventListener(type, () => log.push(type));
      return log;
    });
    await app.getByLabel("文件菜单", { exact: true }).click();
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      click("打开设计文件…"),
    ]);
    await chooser.setFiles(selection);
    const events = await eventLog.jsonValue();
    await eventLog.dispose();
    assert.deepEqual(events, ["click", "change"]);
    await tabs.nth(initial.length).waitFor({ state: "attached" });
    await select();
    const opened = await tabs.allTextContents();
    assert.deepEqual(opened.slice(0, initial.length), initial);
    assert.equal(opened.length, initial.length + 1);
    const key = new URL(page.url()).searchParams.get("file");
    assert.match(key, /^forma\.file\./);
    await checkGlass();
    const reload = async () => {
      await app
        .getByTitle(/^已保存到(此浏览器|本机)$/)
        .first()
        .waitFor({ state: "attached" });
      await page.reload();
      await select();
      assert.equal(new URL(page.url()).searchParams.get("file"), key);
    };
    await click("隐藏液态玻璃", section);
    await plate.waitFor({ state: "detached" });
    await reload();
    assert.deepEqual(await rows.allTextContents(), ["液态玻璃"]);
    await button("显示液态玻璃", section).waitFor({ state: "attached" });
    assert.equal(await plate.count(), 0);
    await click("显示液态玻璃", section);
    await checkGlass();
    await click("编辑液态玻璃", section);
    await click("切换效果类型", popup);
    await page
      .getByRole("menuitemradio", { name: "背景模糊", exact: true })
      .click();
    const blur = field("背景模糊");
    await blur.fill("18");
    await blur.press("Enter");
    await close();
    await reload();
    assert.deepEqual(await rows.allTextContents(), ["背景模糊"]);
    assert.equal(await plate.count(), 0);
    await click("编辑背景模糊", section);
    assert.equal(await blur.inputValue(), "18");
    await close();
    await click("移除背景模糊", section);
    await button("编辑背景模糊", section).waitFor({ state: "hidden" });
    await reload();
    assert.equal(await rows.count(), 0);
    assert.equal(await plate.count(), 0);
    assert.equal((await section.boundingBox()).height, 37);
    assert.deepEqual(errors, []);
    return {
      events,
      previousTabsPreserved: true,
      sameFileAfterReload: true,
      retainedHiddenGlass: true,
      restored: [83, 56, 84],
      reloadedBlur: 18,
      emptyAfterRemoval: true,
      reloads: 3,
      errors,
    };
  } finally {
    await page.close();
  }
}
for (const engine of process.argv.length > 2
  ? process.argv.slice(2)
  : ["chromium", "webkit", "firefox"]) {
  const browser = await launchQaBrowser(engine);
  try {
    const { widths, buffer } = await getFile(browser);
    const fromDownload = await replay(browser, {
      name: file,
      mimeType: "application/vnd.forma.design+zip",
      buffer,
    });
    const fromDisk = await replay(browser, sampleFile);
    assert.deepEqual(fromDownload, fromDisk);
    assert.ok(bytes.equals(await readFile(sampleFile)));
    console.log(
      JSON.stringify({
        engine,
        version: browser.version(),
        sha256: digest,
        widths,
        comparisons: 15,
        fromDownload,
        fromDisk,
      }),
    );
  } finally {
    await browser.close();
  }
}

// Offline review UI. These tests exercise the demo only, not the application editor.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { launchQaBrowser } from "./qa-browser.mjs";
const out =
  process.env.QA_OUT || (await mkdtemp(path.join(tmpdir(), "forma-product-")));
await mkdir(out, { recursive: true });
const here = new URL(
  "../docs/initiatives/2026-12-15-forma-product/index.html",
  import.meta.url,
);
const report = [];
for (const engine of ["chromium", "webkit"]) {
  const b = await launchQaBrowser(engine);
  try {
    const page = await b.newPage({ offline: true });
    const errors = [];
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("requestfailed", (r) => errors.push(r.url()));
    const click = (id) => page.locator("#" + id).click();
    const check = async (original, current) => {
      assert.deepEqual(
        await page.locator("#originalTitle,#currentTitle").allTextContents(),
        [original, current],
      );
      await page.evaluate(() =>
        Promise.all(Array.from(document.images, (img) => img.decode())),
      );
    };
    const fit = async () =>
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
        page.url(),
      );
    const review = new URL(
      "../../evidence/2026-12-15/product-review/ledger/index.html",
      here,
    );
    await page.goto(
      new URL("../../evidence/2026-12-14/ui-audit/index.html", here).href,
    );
    await page.getByText("12.15 复审与方案").click();
    await page.locator("#review").waitFor();
    await page.goto(review.href);
    assert.equal(await page.locator("#list details").count(), 6);
    assert.equal(await page.locator("#supplement article").count(), 1);
    for (const [status, n] of [
      ["", 609],
      ["通过", 556],
      ["未满足", 39],
      ["待补证", 3],
      ["待验", 10],
      ["需要澄清", 1],
    ]) {
      await page.locator('[data-status="' + status + '"]').click();
      assert.equal(
        await page.locator("#list details,#supplement article").count(),
        n,
      );
    }
    await page.goto(review.href + "?baseline=1#01.10-R03");
    assert.match(await page.locator("#list .state").innerText(), /未满足/);
    const groupSizes = [99, 83, 84, 119, 38, 44, 41, 100];
    for (const [i, size] of groupSizes.entries()) {
      const group = "0" + (i + 1);
      await page.goto(review.href + "#" + group);
      await page.waitForFunction(
        (g) => document.getElementById("group")?.value === g,
        group,
      );
      assert.equal(await page.locator("#list details").count(), size);
      assert.equal(
        await page.locator("#supplement article").count(),
        group === "08" ? 1 : 0,
      );
    }
    for (const [width, height] of [
      [1320, 928],
      [1080, 540],
      [390, 844],
      [320, 600],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(here.href);
      await check("确认订单", "下单成功");
      await fit();
      if (engine === "chromium" && [1320, 390].includes(width))
        await page.screenshot({
          path: path.join(out, `flow-${width}.png`),
          fullPage: true,
        });
      await click("detail");
      await check("茶品详情", "茶品详情");
      await click("currentButton");
      await check("确认订单", "下单成功");
      await click("originalButton");
      await check("下单成功", "下单成功");
      await click("currentButton");
      await check("茶单首页", "茶单首页");
      await click("result");
      await click("repair");
      await check("确认订单", "确认订单");
      await fit();
      await click("repair");
      await check("茶单首页", "茶单首页");
      for (const title of ["茶品详情", "确认订单", "下单成功", "茶单首页"]) {
        await click("currentButton");
        await check(title, title);
      }
      await click("undo");
      await check("确认订单", "下单成功");
      await page.keyboard.press("Enter");
      await check("确认订单", "确认订单");
      await page.locator(".top [href='#direction']").click();
      await page.locator("#direction").waitFor();
      await fit();
      if (engine === "chromium" && width === 1320)
        await page.screenshot({
          path: path.join(out, "direction.png"),
          fullPage: true,
        });
      await page.locator(".top [href='#review']").click();
      await page.locator("#review").waitFor();
      await fit();
      await page.locator("[href='#UI-16']").first().click();
      await page.locator("#UI-16.highlight").waitFor();
      await fit();
      await page.locator("#rank").selectOption("P0");
      assert.equal(await page.locator("#tasks .row").count(), 5);
      if (engine === "chromium" && width === 1320)
        await page.screenshot({
          path: path.join(out, "plan.png"),
          fullPage: true,
        });
      await page.locator("#query").fill("08.06-R04");
      assert.equal(await page.locator("#tasks .row").count(), 1);
      await page.locator("#RV-06 a").filter({ hasText: "08.06-R04" }).click();
      await page.locator("#supplement article").waitFor();
      await page.locator("#supplement a").filter({ hasText: "RV-06" }).click();
      await page.locator("#RV-06.highlight").waitFor();
      await page.locator("#stage").selectOption("B");
      assert.equal(await page.locator("#tasks .row").count(), 21);
      await click("reset");
      assert.equal(await page.locator("#tasks .row").count(), 45);
      await fit();
      await page.locator(".top nav a").last().click();
      await page.locator(".word").waitFor();
      await page.evaluate(() =>
        Promise.all(Array.from(document.images, (img) => img.decode())),
      );
      await fit();
      report.push({
        engine,
        version: b.version(),
        width,
        height,
        offline: true,
        checks:
          "3 variants, 4 steps, restore, undo, keyboard, filters, supplemental link, return, brand, direction, overflow, archive link & 8 module groups",
        errors: [...errors],
      });
      assert.deepEqual(errors, []);
    }
  } finally {
    await b.close();
  }
}
await writeFile(
  path.join(out, "checks.json"),
  JSON.stringify(report, null, 2) + "\n",
);
console.log(out, report.length, "offline cases passed");

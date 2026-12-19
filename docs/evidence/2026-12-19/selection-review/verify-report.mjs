import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import assert from "node:assert/strict";
const b = await launchQaBrowser("chromium");
try {
  const p = await b.newPage({ viewport: { width: 1370, height: 820 } });
  p.setDefaultTimeout(5500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(new URL("index.html", import.meta.url).href);
  const ids = await p
    .locator("#selection option")
    .evaluateAll((es) => es.map((e) => e.value));
  assert.equal(ids.length, 52);
  if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
  let figures = 0,
    records = 0;
  for (const theme of ["light", "dark"]) {
    await p.locator("#themes [value=" + theme + "]").click();
    for (const id of ids) {
      await p.locator("#selection").selectOption(id);
      await p.locator("figure img").evaluateAll(async (es) => {
        for (const e of es) {
          await e.decode();
          if (!e.naturalWidth || !e.naturalHeight) throw Error(e.src);
        }
      });
      figures += 2;
      for (const tab of ["design", "prototype", "deep"]) {
        await p.locator("#tabs [value=" + tab + "]").click();
        const n = await p.locator("#list tr").count();
        assert(n > 0);
        if (tab !== "deep") records += n;
      }
    }
  }
  assert.equal(records, await p.evaluate(() => window.review.stats.rows));
  await p.locator("#brand").click();
  for (const id of ["home", "editor", "picker", "invalid"]) {
    await p.locator("#page").selectOption(id);
    for (let j = 0; j < 2; j++) {
      await p.locator("#switch").click();
      await p.locator("#product").evaluate((e) => e.decode());
    }
  }
  await p.keyboard.press("Escape");
  await p.locator("#tabs [value=design]").click();
  await p.locator("#selection").selectOption("rectangle");
  await p.locator("#q").fill("填充");
  await p.locator("tbody details summary").first().click();
  assert(await p.locator("tbody details[open] pre").first().textContent());
  await p.setViewportSize({ width: 390, height: 792 });
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth === innerWidth),
  );
  assert.deepEqual(errors, []);
  console.log(b.version(), figures, records, "all loaded");
} finally {
  await b.close();
}

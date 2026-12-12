// node docs/evidence/2026-12-12/observed-workflows/verify-view.mjs [--baseline]
// Run from the production build root with an isolated preview at FORMA_URL.
import { strict as assert } from "node:assert";
import { writeFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const { launchQaBrowser } = await import(
  pathToFileURL(resolve("scripts/qa-browser.mjs")).href
);
const engine = process.env.BROWSER_ENGINE || "chromium";
const baseline = process.argv.includes("--baseline");
const sample = fileURLToPath(new URL("pair/after/pair.forma", import.meta.url));
const output = resolve(
  "output/playwright/preview-view",
  engine,
  baseline ? "before" : "after",
);
await mkdir(output, { recursive: true });
const browser = await launchQaBrowser(engine);
const results = { engine, version: browser.version(), baseline, tests: [] };
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 600 },
    deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(12000);
  const btn = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  await page.goto(
    new URL("/?editor=1", process.env.FORMA_URL || "http://127.0.0.1:4173/")
      .href,
  );
  await page.locator(".editor-canvas:visible").waitFor();
  await page.getByLabel("文件菜单", { exact: true }).last().click();
  const [input] = await Promise.all([
    page.waitForEvent("filechooser"),
    btn("打开设计文件…").click(),
  ]);
  await input.setFiles(sample);
  await page.waitForURL((url) => url.searchParams.has("file"));
  await page
    .locator(".editor-canvas:visible")
    .getByText("查看详情", { exact: true })
    .first()
    .waitFor();
  const active = page.locator("[data-active-screen]").first();
  const bounds = async (label, shot) => {
    await active.getByText(label, { exact: true }).waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (let i = 0; i < 5; i++)
        await new Promise((resolve) => requestAnimationFrame(resolve));
    });
    const box = await active.locator("[data-design-id]").first().boundingBox();
    const summary = await page
      .locator(".theater-dialog > footer")
      .allTextContents();
    if (shot) await page.screenshot({ path: resolve(output, shot + ".png") });
    return { box, summary: summary.join("") };
  };
  for (const [width, height, zoom] of [
    [1200, 600, "fit"],
    [1440, 1170, "100"],
    [1440, 900, "fit"],
  ]) {
    await page.setViewportSize({ width, height });
    await btn("预览").click();
    await page.getByLabel("缩放模式", { exact: true }).selectOption(zoom);
    const first = await bounds("查看详情", height === 600 ? "list" : "");
    await active.getByText("查看详情", { exact: true }).click();
    const next = await bounds("返回清单", height === 600 ? "detail" : "");
    await active.getByText("返回清单", { exact: true }).click();
    const back = await bounds("查看详情");
    await btn("重置预览").click();
    const reset = await bounds("查看详情");
    const max = Math.max(
      ...[next, back, reset].flatMap(({ box }) =>
        Object.keys(first.box).map((k) => Math.abs(box[k] - first.box[k])),
      ),
    );
    results.tests.push({ width, height, zoom, first, next, back, reset, max });
    console.log(engine, zoom, height, first.box, next.box, max);
    if (height === 600) {
      results.bezels = [];
      for (const bezel of ["iphone16", "ipad-pro", "browser", "none"]) {
        await page.getByLabel("设备外框", { exact: true }).selectOption(bezel);
        const state = await bounds(
          "查看详情",
          bezel === "iphone16" ? "phone" : "",
        );
        const size = await page
          .locator(".theater-frame-wrap")
          .evaluate((el) => {
            const parent = el.parentElement;
            const box = el.getBoundingClientRect();
            const stage = parent.getBoundingClientRect();
            return {
              width: box.width,
              height: box.height,
              extraWidth: parent.scrollWidth - parent.clientWidth,
              extraHeight: parent.scrollHeight - parent.clientHeight,
              spaceBelow: stage.bottom - box.bottom,
            };
          });
        results.bezels.push({ bezel, box: state.box, ...size });
        console.log(bezel, size.extraWidth, size.extraHeight, size.spaceBelow);
      }
    }
    await btn("关闭预览").click();
  }
  await writeFile(
    resolve(output, "result.json"),
    JSON.stringify(results, null, 2) + "\n",
  );
  if (!baseline)
    for (const sample of results.bezels)
      assert.ok(
        sample.extraWidth === 0 &&
          sample.extraHeight === 0 &&
          sample.spaceBelow >= 0,
        JSON.stringify(sample),
      );
  for (const { first, next, back, reset, max } of results.tests) {
    assert.ok(!first.summary && next.summary && back.summary && !reset.summary);
    if (!baseline) assert.ok(max <= 0.1, String(max));
  }
} finally {
  await browser.close();
}

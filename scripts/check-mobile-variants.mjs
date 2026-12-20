import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import { launchQaBrowser } from "./qa-browser.mjs";
import { mobileLibrary } from "../src/design-system/mobile.ts";

const engine = process.env.BROWSER_ENGINE ?? "chromium";
const browser = await launchQaBrowser(engine);
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const url = new URL(process.env.FORMA_URL ?? "http://127.0.0.1:5173/");
  url.searchParams.set("editor", "1");
  await page.goto(url.href);
  await page.getByTitle("新建空白文件", { exact: true }).click();
  await page.waitForURL((u) => u.searchParams.has("file"));
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("资源").click();
  const checked = [];
  const overflow = [];
  const glassVariants = [];
  const continuousVariants = [];
  for (const component of mobileLibrary.components) {
    await page.getByLabel("搜索组件", { exact: true }).fill(component.name);
    await button("查看 " + component.name).click();
    const dialog = page.locator(".library-dialog");
    for (const variant of component.variants) {
      for (const [key, value] of Object.entries(variant.properties)) {
        const select = dialog.getByLabel("预览 " + key, { exact: true });
        if ((await select.inputValue()) !== value)
          await select.selectOption(value);
      }
      const root = variant.nodes.find((n) => n.parentId === null);
      const view = dialog
        .locator(".asset-preview.large [data-node-id]")
        .first();
      const surfaces = variant.nodes.filter(
        (n) => n.style.liquidGlass?.visible,
      );
      // A scaled, clipped plate projects its background on the first
      // visible animation frame after the selected variant mounts.
      if (surfaces.length)
        await view
          .locator('[data-refraction="live"]')
          .nth(surfaces.length - 1)
          .waitFor({ state: "attached" });
      const { actual, clipped, optics, curved } = await view.evaluate((el) => {
        const nodes = [el, ...el.querySelectorAll("[data-node-id]")];
        return {
          actual: [el.offsetWidth, el.offsetHeight, nodes.length],
          curved: nodes
            .filter((n) => {
              const face = n.querySelector(":scope > [data-corner-face]") ?? n;
              return /^(path|shape)\(/.test(getComputedStyle(face).clipPath);
            })
            .map((n) => n.dataset.nodeId),
          optics: Array.from(
            el.querySelectorAll("[data-liquid-glass]"),
            (n) => n.dataset.refraction,
          ),
          clipped: nodes
            .filter(
              (n) =>
                !n.querySelector("[data-node-id]") &&
                n.innerText?.trim() &&
                (n.scrollHeight > n.offsetHeight + 1 ||
                  n.scrollWidth > n.offsetWidth + 1),
            )
            .map((n) => [
              n.innerText,
              n.scrollWidth,
              n.offsetWidth,
              n.scrollHeight,
              n.offsetHeight,
            ]),
        };
      });
      const name = component.name + " " + variant.name;
      const continuous = variant.nodes.filter(
        (n) => !n.hidden && n.style.cornerCurve === "continuous",
      );
      for (const n of continuous)
        assert.ok(
          curved.includes(n.id),
          name + " · " + n.name + " continuous corners",
        );
      if (continuous.length)
        continuousVariants.push([component.id, variant.id, continuous.length]);
      assert.deepEqual(
        optics,
        surfaces.map(() => "live"),
        name + " glass",
      );
      if (optics.length)
        glassVariants.push([component.id, variant.id, optics.length]);
      if (clipped.length) overflow.push([component.id, variant.id, clipped]);
      assert.deepEqual(
        actual,
        [
          root.style.width,
          root.style.height,
          variant.nodes.filter((n) => !n.hidden).length,
        ],
        component.name + " " + variant.name,
      );
      for (const [key, value] of Object.entries(variant.properties))
        assert.equal(
          await dialog.getByLabel("预览 " + key, { exact: true }).inputValue(),
          value,
          component.name + " " + key,
        );
      checked.push([component.id, variant.id]);
    }
    await button("插入组件").click();
    await dialog.waitFor({ state: "hidden" });
  }
  await page.getByTitle("已保存到此浏览器", { exact: true }).waitFor();
  await page.reload();
  await page.locator(".editor-canvas").waitFor();
  await page.getByLabel("文件菜单", { exact: true }).click();
  const download = page.waitForEvent("download");
  await button("保存本地副本 (.forma)").click();
  const bytes = await readFile(await (await download).path());
  const doc = JSON.parse(strFromU8(unzipSync(bytes)["document.json"]));
  for (const c of mobileLibrary.components) {
    const instance = doc.nodes.find(
      (n) =>
        n.instance?.componentId === c.id &&
        n.instance.libraryId === mobileLibrary.id,
    );
    assert.equal(instance?.instance.variantId, c.variants.at(-1).id, c.name);
  }
  console.log(
    JSON.stringify({
      overflow,
      engine,
      components: mobileLibrary.components.length,
      verifiedVariants: checked,
      glassVariants,
      continuousVariants,
      insertedAndReopened: mobileLibrary.components.length,
    }),
  );
} finally {
  await browser.close();
}

import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import bundle from "playwright-core/lib/utilsBundle";

const { PNG } = bundle;
const read = (buffer) => PNG.sync.read(buffer);

// Sample the same artboard coordinates at the export (1x) and critic (1.5x)
// resolutions. Keep the count and threshold in the test report.
export function comparePoster(reference, image, [x, y, w, h]) {
  let different = 0,
    over16 = 0;
  const scale = image.width / reference.width;
  assert.equal(image.height, reference.height * scale);
  assert.ok(
    x >= 0 &&
      y >= 0 &&
      w > 0 &&
      h > 0 &&
      x + w <= reference.width &&
      y + h <= reference.height,
  );
  for (let row = y; row < y + h; row++)
    for (let column = x; column < x + w; column++) {
      const a = 4 * (row * reference.width + column);
      const b =
        4 *
        (Math.floor((row + 0.5) * scale) * image.width +
          Math.floor((column + 0.5) * scale));
      let max = 0;
      for (let k = 0; k < 4; k++)
        max = Math.max(
          max,
          Math.abs(image.data[b + k] - reference.data[a + k]),
        );
      if (max) different++;
      if (max > 16) over16++;
    }
  return { scale, pixels: w * h, different, over16 };
}

async function sourceLayout(newSourcePage, section, file) {
  const source = await newSourcePage();
  try {
    await source.setViewportSize({ width: 390, height: 844 });
    await source.route("**/*", (r) => r.abort());
    await source.setContent(
      '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>body{margin:0}*{box-sizing:border-box} :where(h1,h2,h3,h4,h5,h6,p,figure,ul,ol){margin:0} :where(button){font:inherit;color:inherit;padding:0;border:0;background:transparent}' +
        section.css +
        "</style>" +
        section.html,
    );
    const bounds = await source.evaluate(() => {
      const rect = (tag) => {
        const b = document.querySelector(tag).getBoundingClientRect();
        return [b.left, b.top, b.width, b.height].map(Math.round);
      };
      return { figure: rect("figure"), action: rect("button") };
    });
    await source.screenshot({ path: file });
    return bounds;
  } finally {
    await source.close();
  }
}

export const pairBoards = (page) =>
  page
    .locator(
      ".editor-canvas:visible .design-node:not(.design-node .design-node)",
    )
    .evaluateAll((ns) => ns.map((n) => n.dataset.nodeId));

export async function checkPosters({
  page,
  newSourcePage = () => page.context().newPage(),
  captureDownload,
  poster,
  scenario,
  shots,
  btn,
  evidenceDir,
}) {
  const file = (i, part) =>
    path.join(evidenceDir, scenario + "-" + i + "-" + part);
  const initial = page.viewportSize();
  const ids = await pairBoards(page);
  assert.equal(ids.length, 2);
  assert.equal(shots.length, 2);
  const reports = [];
  const source = [];
  const layer = (id) =>
    page.locator('[data-layer-id="' + id + '"]:visible .layer-main');
  await btn("图层").click();
  for (const [i, id] of ids.entries()) {
    source.push(
      await sourceLayout(
        newSourcePage,
        poster[i].sections[0],
        file(i, "source.png"),
      ),
    );
    await layer(id).click();
    for (const format of ["png", "svg"]) {
      await page
        .getByLabel("导出格式", { exact: true })
        .last()
        .selectOption(format);
      await page
        .getByLabel("导出倍率", { exact: true })
        .last()
        .selectOption("1");
      const target = file(i, "export." + format);
      const button = btn("导出所选图层");
      if (captureDownload) await captureDownload(button, target);
      else {
        const dl = page.waitForEvent("download");
        await button.click();
        await (await dl).saveAs(target);
      }
    }
    const svg = await readFile(file(i, "export.svg"), "utf8");
    assert.ok(svg.includes("<polygon points="));
  }
  await layer(ids[0]).click();
  await page.setViewportSize({ width: 1440, height: 1170 });
  await btn("预览").click();
  await page.getByLabel("缩放模式", { exact: true }).selectOption("100");
  let initialBox;
  for (const [i, id] of ids.entries()) {
    const screen = page.locator(
      '[data-active-screen][data-screen="' + id + '"]',
    );
    const frame = screen.locator('[data-design-id="' + id + '"]').first();
    await frame.waitFor();
    const action = screen.getByText(i ? "返回清单" : "查看详情", {
      exact: true,
    });
    const button = action.locator(
      "xpath=ancestor-or-self::*[@data-design-id][1]",
    );
    const box = await frame.boundingBox(),
      b = await button.boundingBox();
    // The first interaction reveals the action log. Two identically sized
    // screens must not move to make room for it, even by half a pixel.
    assert.equal(box.width, 390);
    assert.equal(box.height, 844);
    initialBox ??= box;
    assert.deepEqual(box, initialBox);
    const actionBox = [b.x - box.x, b.y - box.y, b.width, b.height].map(
      Math.round,
    );
    const ref = read(
      await frame.screenshot({
        path: file(i, "preview.png"),
        animations: "disabled",
        scale: "css",
      }),
    );
    const png = read(await readFile(file(i, "export.png")));
    const region = source[i].figure;
    const raster = comparePoster(ref, png, region);
    // QA requests may finish in either order. Match the poster regions, then
    // remove each unique match so a duplicate cannot satisfy both screens.
    const match = shots
      .map((data, index) => ({
        index,
        delta: comparePoster(ref, read(data), region),
      }))
      .sort((a, b) => a.delta.over16 - b.delta.over16)[0];
    const [critic] = shots.splice(match.index, 1);
    await writeFile(file(i, "critic.png"), critic);
    const report = {
      source: source[i],
      actionBox,
      raster,
      critic: match.delta,
    };
    reports.push(report);
    assert.equal(raster.scale, 1);
    assert.equal(match.delta.scale, 1.5);
    for (const result of [raster, match.delta])
      assert.ok(result.over16 < result.pixels * 0.04, JSON.stringify(report));
    assert.ok(
      actionBox.every((v, k) => Math.abs(v - source[i].action[k]) <= 1),
      JSON.stringify(report),
    );
    await action.click();
  }
  await page
    .locator('[data-active-screen][data-screen="' + ids[0] + '"]')
    .waitFor();
  await page.setViewportSize({ width: 1200, height: 600 });
  await page.getByLabel("缩放模式", { exact: true }).selectOption("fit");
  for (const device of ["iphone16", "ipad-pro", "browser", "none"]) {
    await page.getByLabel("设备外框", { exact: true }).selectOption(device);
    await page.waitForFunction((device) => {
      const frame = document.querySelector(".theater-frame-wrap");
      if (frame?.dataset.deviceBezel !== device) return false;
      const stage = frame.parentElement;
      return (
        stage.scrollHeight === stage.clientHeight &&
        stage.scrollWidth === stage.clientWidth &&
        frame.offsetHeight > stage.clientHeight / 2
      );
    }, device);
  }
  await btn("关闭预览").click();
  await page.setViewportSize(initial);
  return reports;
}

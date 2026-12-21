// Local gallery checks use isolated browsers and never visit the source links.
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import assert from "node:assert/strict";
const url = new URL("./paths.html", import.meta.url).href;
for (const engine of process.argv.length > 2
  ? process.argv.slice(2)
  : ["chromium", "webkit", "firefox"]) {
  const browser = await launchQaBrowser(engine);
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 910 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (!r.url().startsWith("file:")) errors.push("external " + r.url());
    });
    page.setDefaultTimeout(5200);
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(errors, []);
    const stats = page.locator("#stats");
    assert.equal(await page.locator("#matrix td button").count(), 169);
    assert.match(await stats.textContent(), /3,031/);
    assert.match(
      await page.locator("#status h2").textContent(),
      /没有引用路径/,
    );
    const hit = async (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const screens = [];
    for (const width of [1440, 1180, 1101, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width < 400 ? 704 : 910 });
      await page.emulateMedia({
        colorScheme: width === 1180 || width === 390 ? "dark" : "light",
      });
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
      );
      const dim = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        clipped: [
          ...document.querySelectorAll(
            "td button, .presets button,.stats span,.modes button, .trace a",
          ),
        ]
          .filter((b) => b.scrollWidth - b.clientWidth > 1)
          .map((b) => b.textContent),
        tableOverflow:
          document.querySelector(".scroll").scrollWidth -
          document.querySelector(".scroll").clientWidth,
      }));
      assert.equal(dim.overflow, 0, JSON.stringify({ width, dim }));
      assert.deepEqual(dim.clipped, [], JSON.stringify({ width, dim }));
      screens.push([width, dim.tableOverflow]);
    }
    await page.setViewportSize({ width: 1440, height: 930 });
    await hit("文件与记忆");
    assert.match(
      await page.locator("#status h2").textContent(),
      /没有引用路径/,
    );
    await hit("交换来源与目标");
    assert.match(
      await page.locator("#status h2").textContent(),
      /没有引用路径/,
    );
    await hit("库目录");
    assert.match(
      await page.locator("#status h2").textContent(),
      /没有引用路径/,
    );
    await hit("恢复文件");
    assert.equal(await page.locator(".trace a").count(), 3);
    await hit("效果规则");
    assert.equal(await page.locator(".trace a").count(), 3);
    await hit("导出源码");
    assert.match(await page.locator("#status h2").textContent(), /直接引用/);
    assert.match(
      await page.locator(".trace small").first().textContent(),
      /按文本读取/,
    );
    await hit("含类型");
    assert.match(
      await page.locator("#status h2").textContent(),
      /没有引用路径/,
    );
    await hit("面板与存储");
    await page.locator('#matrix [aria-pressed="true"]').focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#toLayer").inputValue(), "7");
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "cell-1-7",
    );
    await page.locator("#fromLayer").selectOption("4");
    await page.locator("#toLayer").selectOption("5");
    assert.equal(
      await page.locator("#matrix [aria-pressed=true]").getAttribute("id"),
      "cell-4-5",
    );
    let n = 0;
    for (let mode = 0; mode < 3; mode++) {
      await page.locator("#scope button").nth(mode).click();
      for (let d = 0; d < 2; d++) {
        await page.locator("#distance button").nth(d).click();
        const res = await page.evaluate(
          ({ mode, d }) => {
            let total = 0,
              N = 0;
            for (let i = 0; i < 13; i++)
              for (let j = 0; j < 13; j++) {
                const b = document.getElementById("cell-" + i + "-" + j);
                const val = Number(
                  b.textContent.replaceAll(",", "").replace("·", "0"),
                );
                total += val;
                b.click();
                N++;
                if (
                  document.querySelector("#fromLayer").value != i ||
                  document.querySelector("#toLayer").value != j
                )
                  throw Error("layer mismatch");
                if (val > 0) {
                  const links = [...document.querySelectorAll(".trace a")];
                  if (
                    (d === 0 && links.length !== 2) ||
                    (d === 1 && links.length < 3)
                  )
                    throw Error("click " + [mode, d, i, j, val, links.length]);
                  if (
                    links
                      .slice(0, -1)
                      .some((a) => !a.href.includes("/v0.38.0/") || !a.hash)
                  )
                    throw Error("link missing");
                }
              }
            return { total, N };
          },
          { mode, d },
        );
        assert.equal(
          res.total,
          [
            [2293, 16255],
            [3031, 33067],
            [3064, 33185],
          ][mode][d],
        );
        n += res.N;
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        engine,
        version: browser.version(),
        screens,
        cells: n,
        presets: 6,
        errors,
      }),
    );
  } finally {
    await browser.close();
  }
}

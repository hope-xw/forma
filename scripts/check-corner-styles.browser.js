async (page) => {
  const { strict: assert } = await import("node:assert");
  const { PNG } = (await import("playwright-core/lib/utilsBundle")).default;
  const { readFile } = await import("node:fs/promises");
  const { resolve } = await import("node:path");
  const { pathToFileURL } = await import("node:url");
  const { createRequire } = await import("node:module");
  const source = pathToFileURL(
    resolve(
      process.env.FORMA_REPO_ROOT ?? process.cwd(),
      "scripts/browser-checks/corner-study.mjs",
    ),
  );
  const { cornerStudy } = await import(source);
  const { unzipSync, strFromU8 } = createRequire(source)("fflate");
  const output = "output/playwright/corner-styles";
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(18000);
  const button = (name, scope = page) =>
    scope.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const canvas = page.locator(".editor-canvas:visible");
  const layer = (id) => canvas.locator('[data-node-id="' + id + '"]');
  const select = async (id) => {
    const row = page.locator('[data-layer-id="' + id + '"]:visible');
    await row.getByRole("button", { name: /^选择图层 / }).click();
  };
  const group = page.getByRole("group", { name: "圆角类型" });
  const choose = async (name) => {
    await button(name, group).click();
    assert.equal(
      await button(name, group).getAttribute("aria-pressed"),
      "true",
    );
  };
  const style = (el) =>
    el.evaluate((n) => [
      getComputedStyle(n).borderTopLeftRadius,
      getComputedStyle(n).clipPath,
    ]);
  const edit = async (name, v) => {
    await field(name).fill(String(v));
    await field(name).press("Enter");
  };
  const file = async (action, ext) => {
    await field("文件菜单").click();
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      button(action).click(),
    ]);
    await dl.saveAs(output + ext);
    return unzipSync(await readFile(await dl.path()));
  };
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          ),
        ),
    );
  const save = () =>
    page
      .getByTitle(/^已保存到(此浏览器|本机)$/)
      .first()
      .waitFor();
  await page.setViewportSize({ width: 1470, height: 956 });
  const study = cornerStudy();
  // Begin with the old form of a smoothed corner and exercise the upgrade
  // from an ordinary radius through a real editor transaction.
  const icon = study.nodes.find((n) => n.id === "continuous");
  delete icon.style.cornerCurve;
  const custom = study.nodes.find((n) => n.id === "custom");
  delete custom.style.cornerCurve;
  await page.getByTestId("design-file-input").setInputFiles({
    name: "corner-study.forma.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(study)),
  });
  await layer("continuous").waitFor();
  await select("continuous");
  assert.deepEqual(await style(layer("continuous")), ["52px", "none"]);
  assert.equal(
    await button("常规圆角", group).getAttribute("aria-pressed"),
    "true",
  );
  await group.scrollIntoViewIfNeeded();
  await page.mouse.move(5, 5);
  await settle();
  await page.screenshot({ path: output + "-before.png" });
  await choose("iOS 连续圆角");
  const continuous = await style(layer("continuous"));
  assert.match(continuous[1], /^path\(/);
  assert.equal(await field("圆角").inputValue(), "52");
  await button("撤销").click();
  assert.deepEqual(await style(layer("continuous")), ["52px", "none"]);
  await button("重做").click();
  assert.deepEqual(await style(layer("continuous")), continuous);
  await button("iOS 连续圆角", group).focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(
    await button("超椭圆角", group).getAttribute("aria-pressed"),
    "true",
  );
  assert.deepEqual(
    await style(layer("continuous")),
    await style(layer("squircle")),
  );
  await page.keyboard.press("ArrowLeft");
  assert.deepEqual(await style(layer("continuous")), continuous);
  await page.mouse.move(5, 5);
  await group.scrollIntoViewIfNeeded();
  await settle();
  await page.screenshot({ path: output + "-editor.png" });
  await select("custom");
  const slider = field("圆角平滑");
  assert.equal(await slider.inputValue(), "85");
  await slider.press("ArrowRight");
  assert.equal(await slider.inputValue(), "86");
  await choose("iOS 连续圆角");
  await choose("常规圆角");
  await choose("自定义圆角");
  assert.equal(await slider.inputValue(), "86");
  await slider.press("ArrowLeft");
  await page.setViewportSize({ width: 1280, height: 630 });
  await select("music");
  await edit("右上圆角", 18);
  await choose("超椭圆角");
  await choose("iOS 连续圆角");
  for (const [key, v] of [
    ["左上", 44],
    ["右上", 18],
    ["右下", 44],
    ["左下", 14],
  ])
    assert.equal(await field(key + "圆角").inputValue(), String(v));
  assert.ok(
    await group.evaluate(
      (g) =>
        g.scrollWidth <= g.clientWidth + 1 &&
        Array.from(g.querySelectorAll("button")).every(
          (b) => b.scrollWidth <= b.clientWidth + 1,
        ),
    ),
  );
  await group.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await page.mouse.move(7, 4);
  await settle();
  await page.screenshot({ path: output + "-short.png" });
  await save();
  const saved = await file("保存本地副本 (.forma)", ".forma");
  const doc = JSON.parse(strFromU8(saved["document.json"]));
  assert.deepEqual(doc.nodes.find((n) => n.id === "music").style.corners, {
    tl: 44,
    tr: 18,
    br: 44,
    bl: 14,
  });
  assert.equal(
    doc.nodes.find((n) => n.id === "continuous").style.cornerCurve,
    "continuous",
  );
  assert.equal(
    doc.nodes.find((n) => n.id === "custom").style.cornerSmoothing,
    0.85,
  );
  assert.equal(
    doc.nodes.find((n) => n.id === "custom").variableBindings.radius,
    "icon-radius",
  );
  assert.equal(
    doc.nodes.find((n) => n.id === "music").variableBindings["corners.tl"],
    "music-radius",
  );
  await page.reload();
  await layer("continuous").waitFor();
  assert.deepEqual(await style(layer("continuous")), continuous);
  await select("music");
  assert.equal(await field("右上圆角").inputValue(), "18");
  await page.setViewportSize({ width: 1360, height: 920 });
  await select("corners");
  await button("预览").click();
  await field("缩放模式").selectOption("100");
  const board = page.locator('.preview-dialog [data-design-id="corners"]');
  await board.locator('[data-refraction="live"]').nth(1).waitFor();
  assert.deepEqual(
    await style(board.locator('[data-design-id="continuous"]')),
    continuous,
  );
  const paths = await board.evaluate((el) =>
    Array.from(el.querySelectorAll(":scope > [data-design-id]"))
      .slice(0, 12)
      .filter((e) => e.clientWidth === 168)
      .map((e) => getComputedStyle(e).clipPath),
  );
  assert.equal(new Set(paths).size, 4);
  assert.equal(await board.locator("[data-corner-stroke]").count(), 2);
  assert.equal(
    await board.locator('[data-corner-face] [data-design-id="badge"]').count(),
    0,
  );
  assert.equal(
    await board.locator('[data-corner-face] [data-design-id="cover"]').count(),
    1,
  );
  await page.mouse.move(1, 1);
  await settle();
  await board.screenshot({ path: output + "-preview.png", scale: "css" });
  // A CSS path alone can clip the fill but leave a rectangular patch of
  // saturated wallpaper around the glass. Compare pixels outside both
  // left corners against an otherwise identical unfiltered pass.
  const weather = board.locator('[data-design-id="weather"]');
  const shot = async (style) =>
    PNG.sync.read(await weather.screenshot({ scale: "css", style }));
  const lensShot = await shot();
  const untreated = await shot(
    '[data-design-id="weather"] > [data-corner-face]{backdrop-filter:none !important;-webkit-backdrop-filter:none !important}',
  );
  const { width, height } = lensShot;
  let outside = 0,
    inside = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (x + width * y);
      const diff = Math.max(
        ...[0, 1, 2].map((j) =>
          Math.abs(lensShot.data[i + j] - untreated.data[i + j]),
        ),
      );
      if (x < 6 && (y < 6 || y >= height - 6))
        outside = Math.max(outside, diff);
      if (x > 40 && y > 40 && y < height - 40) inside = Math.max(inside, diff);
    }
  assert.ok(outside <= 2, "Backdrop leaked past the corner: " + outside);
  if (await weather.locator('[data-sampler="backdrop"]').count())
    assert.ok(inside > 10, "Expected an active backdrop filter on the glass");
  await button("关闭预览").click();
  await field("导出格式").selectOption("svg");
  const [svg] = await Promise.all([
    page.waitForEvent("download"),
    button("导出所选图层").click(),
  ]);
  await svg.saveAs(output + ".svg");
  const sourceText = await readFile(await svg.path(), "utf8");
  assert.equal(sourceText.split("<feDisplacementMap").length - 1, 2);
  assert.ok(sourceText.includes("M0 79.4906C"));
  const project = await file("导出整个文件为 React 项目…", "-check.zip");
  assert.ok(project["src/CornerSurface.tsx"]);
  assert.ok(project["domain/smooth-corners.ts"]);
  assert.ok(project["domain/stroke-geometry.ts"]);

  // Also inspect actual instances in the large multi-page file. The
  // inspector scrolls independently of the layer tree in a short window.
  await page.setViewportSize({ width: 1280, height: 640 });
  await page.goto(new URL("/?example=forma-mobile", page.url()).href);
  await page
    .locator(".page-name")
    .filter({ hasText: /^08/ })
    .click({ timeout: 45000 });
  const findInstance = async (name, radius) => {
    if (!(await field("搜索图层").isVisible())) await button("图层").click();
    await field("搜索图层").fill(name);
    await page
      .locator("[data-layer-id]:visible")
      .getByRole("button", { name: new RegExp("^选择图层 " + name) })
      .first()
      .click();
    await group.waitFor();
    assert.equal(
      await button("iOS 连续圆角", group).getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(await field("圆角").inputValue(), String(radius));
    await group.evaluate((e) => e.scrollIntoView({ block: "center" }));
    const bounds = await group.boundingBox();
    assert.ok(
      bounds.y >= 0 &&
        bounds.y + bounds.height <= 640 &&
        bounds.x + bounds.width <= 1280,
    );
  };
  await findInstance("应用文件夹", 15);
  await choose("超椭圆角");
  await button("撤销").click();
  assert.equal(
    await button("iOS 连续圆角", group).getAttribute("aria-pressed"),
    "true",
  );
  await findInstance("宽程序坞", 31);
  await page.keyboard.press("Shift+2");
  await page.mouse.move(4, 4);
  await settle();
  await page.screenshot({ path: output + "-ipad.png" });
  assert.deepEqual(errors, []);
  return {
    types: paths.length,
    independent: [44, 18, 44, 14],
    restoredSmoothing: 85,
    lenses: 2,
    cornerPixels: { outside, inside },
  };
};

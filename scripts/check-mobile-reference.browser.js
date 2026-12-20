async (page) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const { unzipSync, strFromU8 } = await import("fflate");
  const { PNG } = (await import("playwright-core/lib/utilsBundle")).default;
  const button = (name, scope = page) =>
    scope.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const dialog = page.getByRole("dialog", { name: "页面预览", exact: true });
  const preview = dialog.locator(".asset-preview [data-node-id]").first();
  const canvas = page.locator(".editor-canvas");
  const selected = canvas.locator(".design-node.selected");
  const save = () =>
    page.getByTitle("已保存到此浏览器", { exact: true }).waitFor();
  const output = "output/playwright/mobile-reference";
  const issues = [];
  page.on("pageerror", (e) => issues.push(e.message));
  page.setDefaultTimeout(25000);
  const file = async (action, ext) => {
    await label("文件菜单").click();
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      button(action).click(),
    ]);
    await dl.saveAs(output + ext);
    return unzipSync(await readFile(await dl.path()));
  };
  const waitForPaint = () =>
    page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
  // A white calendar hides white halos, while the dock wallpaper varies too
  // much to compare brightness directly. Put the same neutral field under each
  // control and measure inside the narrow rim, excluding corners and artwork.
  async function checkTint(index, mode) {
    const surface = preview.locator("[data-liquid-glass]").nth(index);
    const owner = surface.locator("..");
    await owner.scrollIntoViewIfNeeded();
    await owner.evaluate((el) => {
      const field = document.createElement("div");
      field.id = "reference-gray";
      field.style.cssText = "position:absolute;inset:0;background:#8492a1";
      el.before(field);
    });
    try {
      await waitForPaint();
      const image = PNG.sync.read(
        await owner.screenshot({
          scale: "css",
          style:
            "#reference-gray + [data-node-id] > [data-node-id]{visibility:hidden !important}",
        }),
      );
      const { width, height, data } = image;
      const inset = Math.ceil(height * 0.55);
      const band = (from, to) => {
        let sum = 0;
        for (let y = from; y < to; y++)
          for (let x = inset; x < width - inset; x++) {
            const i = (y * width + x) * 4;
            sum +=
              0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          }
        return Number((sum / ((to - from) * (width - 2 * inset))).toFixed(2));
      };
      const end = Math.min(15, Math.round(height * 0.21));
      const center = band(Math.round(height * 0.44), Math.round(height * 0.56));
      const top = band(3, end);
      const bottom = band(height - end, height - 3);
      const result = { mode, width, height, top, center, bottom };
      assert.ok(
        Math.max(Math.abs(top - center), Math.abs(bottom - center)) < 3,
        JSON.stringify(result),
      );
      return result;
    } finally {
      await page.locator("#reference-gray").evaluate((el) => el.remove());
    }
  }
  // Compare actual screenshots. CSS.supports and the presence of a filter
  // both succeed even if a parent clip-path has isolated the backdrop.
  async function checkDock(name) {
    const dock = preview.locator("[data-liquid-glass]").last();
    await dock.locator("feDisplacementMap").waitFor({ state: "attached" });
    const owner = dock.locator("..");
    const sampler = await dock.getAttribute("data-sampler");
    assert.ok(
      await owner.evaluate((e) =>
        getComputedStyle(e).clipPath.startsWith("path("),
      ),
    );
    const scale = await dock.locator("feDisplacementMap").getAttribute("scale");
    assert.ok(Number(scale) > 0);
    const snap = async (value) => {
      await dock.evaluate(
        (e, v) => e.querySelector("feDisplacementMap").setAttribute("scale", v),
        value,
      );
      await waitForPaint();
      return PNG.sync.read(await owner.screenshot({ scale: "css" }));
    };
    const a = await snap(scale),
      b = await snap("0");
    await dock.evaluate(
      (e, v) => e.querySelector("feDisplacementMap").setAttribute("scale", v),
      scale,
    );
    assert.equal(a.height, b.height);
    const diff = (from, to) => {
      let sum = 0,
        count = 0;
      for (
        let y = Math.round(from * a.height);
        y < Math.round(to * a.height);
        y++
      )
        for (let x = 0; x < a.width; x++) {
          for (let c = 0; c < 3; c++) {
            const i = (y * a.width + x) * 4 + c;
            sum += Math.abs(a.data[i] - b.data[i]);
            count++;
          }
        }
      return Number((sum / count).toFixed(3));
    };
    const result = {
      name,
      sampler,
      width: a.width,
      top: diff(0, 0.12),
      middle: diff(0.32, 0.68),
      bottom: diff(0.88, 1),
    };
    assert.ok(
      result.top > 0.55 && result.bottom > 0.3 && result.middle < 0.85,
      JSON.stringify(result),
    );
    return result;
  }
  await page.setViewportSize({ width: 1460, height: 845 });
  await page.getByTitle("新建空白文件", { exact: true }).click();
  await page.waitForURL((u) => u.searchParams.has("file"));
  await canvas.waitFor();
  await button("资源").click();
  await button("页面").click();
  await label("模板体系").selectOption("液态玻璃");
  const screens = [
    ["手机 · 主屏幕与程序坞", 18, 0, -1],
    ["手机 · 月历与浮动工具栏", 5, 465, 3],
    ["平板 · 主屏与日程小组件", 19, 930, -1],
  ];
  const optics = [],
    tint = [],
    boards = [];
  for (const [title, count, x, tintIndex] of screens) {
    await button("预览页面 " + title).click();
    await preview.locator('[data-refraction="live"]').last().waitFor();
    await page.mouse.move(0, 0);
    await waitForPaint();
    if (!x) {
      const dock = preview.locator("[data-liquid-glass]").last();
      await dock
        .locator("[data-refracted] > span")
        .first()
        .waitFor({ state: "attached" });
      const fitted = await checkDock("fitted");
      optics.push(fitted);
      // Move the whole preview outside the viewport. Drop only the projected
      // decorations there, then restore precisely the same refraction.
      const saved = await preview.evaluate((el) => {
        const old = el.style.transform;
        el.style.transform = "translateY(3000px)";
        return old;
      });
      await dock
        .locator("[data-refracted] > span")
        .first()
        .waitFor({ state: "detached" });
      await preview.evaluate((el, old) => (el.style.transform = old), saved);
      await dock
        .locator("[data-refracted] > span")
        .first()
        .waitFor({ state: "attached" });
      const resumed = await checkDock("resumed");
      assert.ok(Math.abs(resumed.top - fitted.top) < 0.4);
      optics.push(resumed);
    }
    // Include the entire board for the all-lenses assertion. WebKit releases
    // projections outside the scrollable preview, even inside a tall window.
    await page.setViewportSize({ width: 1460, height: 1160 });
    await button("原始尺寸", dialog).click();
    for (const mode of ["深色", "浅色"]) {
      await button(mode, dialog).click();
      await page.mouse.move(0, 0);
      await preview
        .locator('[data-refraction="live"]')
        .nth(count - 1)
        .waitFor({ state: "attached" });
      assert.equal(await preview.locator("[data-liquid-glass]").count(), count);
      await waitForPaint();
      if (!x && mode === "浅色") optics.push(await checkDock("actual"));
      tint.push(await checkTint(tintIndex, mode));
      assert.equal(
        await preview
          .locator(
            "[data-refracted] :is([id],[data-design-id],[data-node-id],input,button)",
          )
          .count(),
        0,
      );
    }
    await button("插入页面", dialog).click();
    await dialog.waitFor({ state: "hidden" });
    await selected.waitFor();
    const id = await selected.getAttribute("data-node-id");
    const art = canvas.locator('[data-node-id="' + id + '"]');
    await art
      .locator("[data-liquid-glass]")
      .nth(count - 1)
      .waitFor({ state: "attached" });
    boards.push(id);
    for (const [field, value] of [
      ["X", x],
      ["Y", 0],
    ]) {
      await label(field).fill(String(value));
      await label(field).press("Enter");
    }
    await save();
  }
  await page.keyboard.press("Shift+1");
  await page.reload();
  const home = canvas.locator('[data-node-id="' + boards[0] + '"]');
  await home.getByText("1,024", { exact: true }).first().waitFor();
  // Edit an instance using the same inspector a designer uses.
  const badge = home.getByText("1,024", { exact: true }).first();
  const badgeId = await badge.evaluate(
    (el) =>
      el
        .closest('[data-node-type="text"]')
        .parentElement.closest("[data-node-id]").dataset.nodeId,
  );
  await button("图层").click();
  await label("搜索图层").fill("通知角标");
  await page
    .locator('[data-layer-id="' + badgeId + '"]')
    .getByRole("button", { name: /^选择图层 / })
    .click();
  const count = label("实例属性 未读数");
  assert.equal(await count.inputValue(), "1,024");
  await count.fill("2,048");
  await count.press("Enter");
  await save();
  await page.reload();
  await home.getByText("2,048", { exact: true }).first().waitFor();
  const data = await file("保存本地副本 (.forma)", ".forma");
  const doc = JSON.parse(strFromU8(data["document.json"]));
  const roots = doc.nodes.filter((n) => !n.parentId);
  assert.deepEqual(
    roots.map((n) => [n.id, n.style.x, n.style.y]),
    boards.map((id, i) => [id, screens[i][2], 0]),
  );
  assert.ok(doc.nodes.some((n) => n.text === "2,048"));
  assert.equal(
    doc.nodes.filter((n) => n.style.liquidGlass?.visible).length,
    42,
  );
  await file("导出整个文件为 React 项目…", "-check.zip");
  assert.deepEqual(issues, []);
  return {
    boards: boards.length,
    optics,
    tint,
    layers: doc.nodes.length,
    instances: doc.nodes.filter((n) => n.instance).length,
  };
};

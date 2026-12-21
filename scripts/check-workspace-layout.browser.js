async (page) => {
  const { strict: assert } = await import("node:assert");
  const app = page.locator(".app:visible");
  const button = (name) => app.getByRole("button", { name, exact: true });
  const sample = new URL(
    "?example=mobile-studio&edition=atlas&page=atlas&node=atlas-tablet-root",
    page.url(),
  );
  await page.goto(sample.href);
  await app.locator(".selected[data-node-id=atlas-tablet-root]").waitFor();
  const settle = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    });
  const check = async () => {
    await settle();
    const result = await app.evaluate((el) => {
      const box = (selector) =>
        el.querySelector(selector).getBoundingClientRect();
      const nav = document
        .querySelector(".workspace-tabbar")
        .getBoundingClientRect();
      const header = box("header"),
        workspace = box(".workspace"),
        bar = box(".canvas-top"),
        canvas = box(".editor-canvas");
      const gaps = [
        header.top - nav.bottom,
        workspace.top - header.bottom,
        bar.top - header.bottom,
        canvas.top - bar.bottom,
        innerHeight - canvas.bottom,
      ];
      for (const row of el.querySelectorAll(
        ".left-panel,.right-panel,.panel-divider",
      )) {
        const r = row.getBoundingClientRect();
        if (r.width && r.height)
          gaps.push(r.top - header.bottom, innerHeight - r.bottom);
      }
      const outside = [];
      for (const item of el.querySelectorAll(
        "header summary,header > div button,header input,.header-actions .toolbar-sep,.canvas-top button,.toolbar button",
      )) {
        const r = item.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const parent = item.closest("header,.canvas-top,.toolbar");
        const b = parent.getBoundingClientRect();
        const area = parent.matches("header") ? header : workspace;
        if (
          r.left < area.left - 0.5 ||
          r.right > area.right + 0.5 ||
          r.top < b.top - 0.5 ||
          r.bottom > b.bottom + 0.5
        )
          outside.push(item.ariaLabel || item.className);
        if (item.matches(".toolbar-sep"))
          gaps.push((r.top + r.bottom - b.top - b.bottom) / 2);
      }
      return {
        viewport: [innerWidth, innerHeight],
        theme: el.dataset.theme,
        canvas: canvas.width,
        header: header.height,
        maxGap: Math.max(...gaps.map(Math.abs)),
        name: box(".breadcrumb input").width,
        outside,
      };
    });
    assert.ok(
      result.maxGap <= 0.5 && !result.outside.length && result.name >= 32,
      JSON.stringify(result),
    );
    if (result.viewport[0] >= 950) assert.equal(result.header, 40);
    return result;
  };
  // Check the hit target as well as its position. A drawing toolbar can cover
  // a menu's final action even if the entire menu fits within the viewport.
  const reachable = async (element) => {
    await element.scrollIntoViewIfNeeded();
    assert.ok(
      await element.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= 0 &&
          r.right <= innerWidth &&
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          el.contains(
            document.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2,
            ),
          )
        );
      }),
      await element.innerText(),
    );
  };
  const measurements = [];
  for (const [width, height] of [
    [1438, 920],
    [1024, 620],
    [950, 500],
    [720, 485],
    [640, 500],
    [390, 640],
    [320, 560],
  ]) {
    await page.setViewportSize({ width, height });
    await settle();
    for (const theme of ["light", "dark"]) {
      if ((await app.getAttribute("data-theme")) !== theme)
        await button(
          theme === "dark" ? "切换深色主题" : "切换浅色主题",
        ).click();
      measurements.push(await check());
      await button("导出 React 项目").click({ trial: true });
      await button("预览").click({ trial: true });
    }
    await app.getByLabel("文件菜单", { exact: true }).click();
    const last = app.locator(".file-menu-version");
    await reachable(last);
    if (width === 1024) {
      await last.click();
      await page.getByRole("button", { name: "关闭版本日志" }).click();
    } else await page.keyboard.press("Escape");
    await button("缩放与视图选项").click();
    // A separator with width:100% plus margins creates a horizontal scrollbar.
    // On macOS the overlay scrollbar can intercept the last item's centre.
    const horizontalOverflow = await app
      .locator(".fp-view-menu")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    assert.equal(horizontalOverflow, 0, "缩放菜单不应横向滚动");
    const toggle = app.locator(".fp-view-menu > button").last();
    await reachable(toggle);
    if (width === 950) {
      await toggle.click();
      await app.locator(".left-panel").waitFor({ state: "hidden" });
      await button("缩放与视图选项").click();
      await toggle.click();
      await app.locator(".left-panel").waitFor();
    } else if (width === 320) {
      await toggle.click();
      await app.locator(".left-panel").waitFor();
      await button("图层与资源面板").click();
      await app.locator(".left-panel").waitFor({ state: "hidden" });
    } else await page.keyboard.press("Escape");
    if (width < 950) {
      await button("属性面板").click();
      await app.locator(".right-panel").waitFor();
      measurements.push(await check());
      await button("属性面板").click();
    }
  }
  await page.setViewportSize({ width: 950, height: 500 });
  for (const name of ["图层栏宽度", "属性栏宽度"])
    await app.getByRole("separator", { name }).press("End");
  measurements.push(await check());
  for (const name of [
    "移动与缩放工具",
    "画板与分区工具",
    "形状工具",
    "矢量绘图工具",
  ]) {
    await button(name).click();
    const menu = app.locator(".shape-menu");
    await reachable(menu.getByRole("menuitemradio").last());
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
  }
  return measurements;
};

async (page) => {
  const { strict: assert } = await import("node:assert");
  const target = new URL(
    "?example=mobile-studio&edition=atlas&page=atlas&node=atlas-tablet-root",
    page.url(),
  );
  await page.setViewportSize({ width: 1470, height: 956 });
  await page.goto(target.href);
  await page.locator(".selected[data-node-id=atlas-tablet-root]").waitFor();
  const app = page.locator(".app:visible");
  const group = app.getByRole("group", { name: "圆角类型", exact: true });
  await group.waitFor();
  assert.equal(
    await app.locator(".object-heading input").inputValue(),
    "iPad · 雾岭路线规划",
  );
  assert.equal(
    await app.getByLabel("圆角", { exact: true }).inputValue(),
    "24",
  );
  const measurements = [];
  for (const width of [292, 256]) {
    if (width === 256) {
      await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
      await page.setViewportSize({ width: 1180, height: 520 });
    }
    for (const theme of ["light", "dark"]) {
      if ((await app.getAttribute("data-theme")) !== theme)
        await app
          .getByRole("button", {
            name: theme === "light" ? "切换浅色主题" : "切换深色主题",
          })
          .click();
      assert.equal(await app.getAttribute("data-theme"), theme);
      const layouts = app.getByRole("group", { name: "自动布局", exact: true });
      assert.equal((await layouts.boundingBox()).height, 28);
      for (const choice of ["常规圆角", "自定义圆角"]) {
        const button = group.getByRole("button", { name: choice, exact: true });
        await button.click();
        assert.equal(await button.getAttribute("aria-pressed"), "true");
        await group.evaluate((el) => el.scrollIntoView({ block: "center" }));
        const geometry = await group.evaluate(async (el) => {
          await document.fonts.ready;
          const panel = el.closest(".right-panel");
          const row = el.lastElementChild.getBoundingClientRect();
          const next = (
            el.nextElementSibling ?? el.closest("section").nextElementSibling
          ).getBoundingClientRect();
          const buttons = Array.from(el.querySelectorAll("button"), (btn) => {
            const icon = btn.querySelector("svg").getBoundingClientRect();
            const box = btn.getBoundingClientRect();
            const text = document.createRange();
            text.selectNodeContents(btn.lastChild);
            const label = text.getBoundingClientRect();
            return {
              height: box.height,
              contained:
                icon.top >= box.top &&
                icon.bottom <= label.top + 1 &&
                label.bottom <= box.bottom &&
                label.left >= box.left &&
                label.right <= box.right &&
                label.width > 0 &&
                label.height > 0 &&
                box.bottom <= row.bottom &&
                btn.scrollHeight <= btn.clientHeight + 1,
              clearance: next.top - label.bottom,
            };
          });
          return {
            width: panel.getBoundingClientRect().width,
            height: row.height,
            gap: next.top - row.bottom,
            buttons,
          };
        });
        assert.equal(geometry.width, width);
        assert.equal(geometry.buttons.length, 4);
        assert.ok(
          geometry.buttons.every(
            (b) => b.contained && b.height >= 44 && b.clearance >= 8,
          ),
          JSON.stringify(geometry),
        );
        assert.ok(geometry.height >= 48 && geometry.gap >= 6);
        measurements.push({
          theme,
          width,
          choice,
          row: geometry.height,
          gap: geometry.gap,
          labelGap: Math.min(...geometry.buttons.map((b) => b.clearance)),
        });
      }
    }
  }
  // The native thumb must follow pointer movement, even on WebKit. Cancel
  // without closing the selection or letting the final input write history.
  const slider = app.getByLabel("圆角平滑", { exact: true });
  await slider.scrollIntoViewIfNeeded();
  const before = await slider.inputValue();
  const bounds = await slider.boundingBox();
  const y = bounds.y + bounds.height / 2;
  const drag = async (cancel) => {
    await page.mouse.move(bounds.x + bounds.width * 0.8, y);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.5, y, { steps: 4 });
    assert.notEqual(await slider.inputValue(), before);
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.move(bounds.x + bounds.width * 0.3, y, { steps: 4 });
    await page.mouse.up();
  };
  await drag(true);
  assert.equal(await slider.inputValue(), before);
  await drag(false);
  const changed = Number(await slider.inputValue());
  assert.ok(changed > 15 && changed < 45, "drag: " + changed);
  const undo = app.getByRole("button", { name: "撤销", exact: true });
  await undo.click();
  assert.equal(await slider.inputValue(), before);
  await slider.press("ArrowRight");
  assert.equal(Number(await slider.inputValue()), Number(before) + 1);
  await undo.click();
  assert.equal(await slider.inputValue(), before);
  return measurements;
};

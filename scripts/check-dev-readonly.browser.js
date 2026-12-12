async (page) => {
  // Run only via run-browser-checks.mjs, which supplies a fresh browser context.
  // Use a new blank file and a generated rectangle. Do not touch a pre-existing file.
  const press = (key) => page.keyboard.press(key);
  const canvas = page.locator(".editor-canvas");
  const saved = () =>
    page
      .getByTitle(/^已保存到(此浏览器|本机)$/)
      .first()
      .waitFor();
  const paint = () =>
    page.evaluate(
      () =>
        new Promise((res) =>
          requestAnimationFrame(() => requestAnimationFrame(() => res(true))),
        ),
    );
  const shot = (stage) =>
    page.screenshot({ path: "output/playwright/audit-dev-" + stage + ".png" });
  await page.locator('[aria-label="新建空白文件"]').first().click();
  await page.waitForURL(/file=forma\.file\./);
  await canvas.waitFor();
  await saved();
  if (await canvas.locator("[data-node-id]").count())
    throw Error("Expected blank file");
  await canvas.focus();
  await press("r");
  await press("Enter");
  const rectangle = canvas.locator('[data-node-type="rectangle"]');
  await rectangle.waitFor();
  await saved();
  const id = await rectangle.getAttribute("data-node-id");
  const layer = page.locator('[data-layer-id="' + id + '"] .layer-main');
  await layer.click();
  await canvas.focus();
  await press("Shift+D");
  const panel = page.getByText("开发检查 (Dev Mode)", { exact: true });
  await panel.waitFor();
  const state = async () => {
    await paint();
    return {
      devVisible: await panel.isVisible(),
      rectangles: await rectangle.count(),
      layerRows: await layer.count(),
      left: (await rectangle.count())
        ? await rectangle.evaluate((el) => el.style.left)
        : null,
      selected: (await rectangle.count())
        ? await rectangle.evaluate((el) => el.classList.contains("selected"))
        : false,
    };
  };
  const before = await state();
  await shot("before");
  await canvas.focus();
  await press("ArrowRight");
  const afterNudge = await state();
  await shot("nudge");
  await canvas.focus();
  await press("Backspace");
  const afterBackspace = await state();
  await saved();
  await shot("delete");
  const assert = (await import("node:assert/strict")).default;
  assert.ok(before.devVisible && before.selected);
  assert.deepEqual(afterNudge, before);
  assert.deepEqual(afterBackspace, before);
  for (const key of ["Delete", "Control+z", "Control+d"]) {
    await press(key);
    assert.deepEqual(await state(), before, key);
  }
  await page.getByRole("button", { name: "退出开发模式", exact: true }).click();
  await canvas.focus();
  await press("ArrowRight");
  const edited = await state();
  assert.equal(parseFloat(edited.left), parseFloat(before.left) + 1);
  await press("Control+z");
  const restored = await state();
  assert.equal(restored.left, before.left);
  await saved();
  return { before, afterNudge, afterBackspace, edited, restored };
};

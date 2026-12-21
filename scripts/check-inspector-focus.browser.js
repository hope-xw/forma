async (page) => {
  const { strict: assert } = await import("node:assert");
  const sample = new URL(
    "?example=mobile-studio&edition=atlas&page=atlas&node=atlas-tablet-root",
    page.url(),
  );
  await page.setViewportSize({ width: 1438, height: 920 });
  await page.goto(sample.href);
  const panel = page.locator(".app:visible .right-panel");
  const board = page.locator(".selected[data-node-id=atlas-tablet-root]");
  await board.waitFor();
  const colorChecks = [];
  for (const theme of ["light", "dark"]) {
    const app = page.locator(".app:visible");
    if ((await app.getAttribute("data-theme")) !== theme)
      await app
        .getByRole("button", {
          name: theme === "light" ? "切换浅色主题" : "切换深色主题",
          exact: true,
        })
        .click();
    const token = panel.locator(".base-paint-row .token-binding.bound").first();
    const chip = await token.evaluate((el) => ({
      radius: getComputedStyle(el).borderRadius,
      buttons: Array.from(
        el.querySelectorAll(":scope > button"),
        (button) => getComputedStyle(button).backgroundColor,
      ),
    }));
    assert.equal(chip.radius, "6px");
    assert.equal(chip.buttons.length, 2);
    assert.ok(
      chip.buttons.every(
        (c) => c === "rgba(0, 0, 0, 0)" || c === "transparent",
      ),
    );
    colorChecks.push(theme);
  }
  const button = (name, host = panel) =>
    host.getByRole("button", { name, exact: true }).first();
  const popup = page.getByRole("dialog", { name: "效果设置" });
  const protectedKeys = [];
  async function check(name, target) {
    assert.ok(
      await target.evaluate((el) => el === document.activeElement),
      name +
        " lost focus to " +
        (await page.evaluate(() =>
          document.activeElement.outerHTML.slice(0, 120),
        )),
    );
    for (const key of ["Delete", "Backspace"]) {
      await page.keyboard.press(key);
      assert.equal(await board.count(), 1, name + " / " + key);
      assert.ok(
        await target.evaluate((el) => el === document.activeElement),
        name,
      );
    }
    protectedKeys.push(name);
  }
  async function add(kind) {
    await button("添加效果").click();
    await page.getByRole("menuitem", { name: kind, exact: true }).click();
    await popup.waitFor();
  }
  async function remove(name, focus, useKeyboard = false) {
    const action = button(name);
    if (useKeyboard) await action.press("Enter");
    else await action.click();
    await check(name, button(focus));
  }
  await add("液态玻璃");
  const clear = button("清透", popup);
  await clear.click();
  await check("清透", clear);
  await button("关闭效果设置", popup).click();
  await button("隐藏液态玻璃").click();
  await check("隐藏液态玻璃", button("显示液态玻璃"));
  await remove("移除液态玻璃", "添加效果");
  for (let i = 0; i < 2; i++) {
    await add("投影");
    await button("关闭效果设置", popup).click();
  }
  await remove("移除阴影 1", "编辑投影 1", true);
  await remove("移除阴影 1", "添加效果");
  await button("添加填充层").click();
  await button("添加填充层").click();
  await remove("删除填充层", "填充层 1 设置");
  await remove("删除填充层", "添加填充层", true);
  await button("添加描边").click();
  await button("添加描边层").click();
  await remove("删除描边层", "描边层 1 设置", true);
  await remove("删除描边层", "添加描边");
  await button("添加描边").click();
  await remove("移除描边", "添加描边");
  await remove("移除填充", "添加填充", true);
  // Canvas keys work again after explicitly leaving the inspector.
  await page.locator(".app:visible .editor-canvas").focus();
  await page.keyboard.press("Delete");
  await board.waitFor({ state: "detached" });
  await button("撤销", page).click();
  await page.locator("[data-node-id=atlas-tablet-root]").waitFor();
  return { protectedKeys, colorChecks, canvasDeleteAndUndo: true };
};

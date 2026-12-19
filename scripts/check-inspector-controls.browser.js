async (page) => {
  const { strict: assert } = await import("node:assert");
  const panel = page.locator(".app:visible .right-panel");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const text = (name) => panel.getByRole("textbox", { name, exact: true });
  const edit = async (name, value, key = "Enter") => {
    await text(name).fill(value);
    await text(name).press(key);
  };
  await page.goto(new URL("/", page.url()).href);
  await page.getByRole("button", { name: /新建移动端设计/ }).click();
  await button("选择图层 iPhone 16").click();
  assert.equal(await text("宽度").inputValue(), "393");
  assert.equal(await text("高度").inputValue(), "852");
  const clipping = panel.getByRole("checkbox", { name: "裁剪内容" });
  assert.ok(await clipping.isChecked());
  for (const name of ["裁剪内容", "跟随视口宽度"]) {
    const box = await panel.getByRole("checkbox", { name }).boundingBox();
    assert.deepEqual([box.width, box.height], [14, 14]);
  }
  const groups = await panel.locator(".section-title").evaluateAll((els) =>
    els.map((el) => {
      const title = el.querySelector(":scope > span:first-child") || el;
      const s = getComputedStyle(title);
      return [s.fontSize, s.fontWeight, s.color].join("/");
    }),
  );
  assert.ok(groups.length >= 8);
  assert.equal(new Set(groups).size, 1, groups.join(","));
  const rotation = await text("旋转角度").locator("..").boundingBox();
  const flips = await panel
    .getByRole("group", { name: "旋转与翻转" })
    .boundingBox();
  assert.deepEqual([rotation.y, rotation.height], [flips.y, 28]);
  assert.equal(flips.height, 28);
  const token = button("绑定变量 width");
  await text("宽度").focus();
  await page.keyboard.press("Tab");
  assert.ok(
    await token.evaluate(
      (el) =>
        el === document.activeElement &&
        getComputedStyle(el.parentElement).opacity === "1",
    ),
  );
  await token.press("Enter");
  await button("关闭变量列表").click();
  await edit("宽度", "5/0");
  assert.equal(await text("宽度").getAttribute("aria-invalid"), "true");
  await text("宽度").press("Escape");
  assert.equal(await text("宽度").inputValue(), "393");
  await button("锁定宽高比").click();
  await edit("宽度", "393 * 2");
  assert.equal(await text("高度").inputValue(), "1704");
  await button("撤销").click();
  assert.equal(await text("高度").inputValue(), "852");
  assert.equal(await text("宽度").inputValue(), "393");
  await text("X").press("Alt+ArrowUp");
  assert.equal(await text("X").inputValue(), "80.1");
  await text("X").press("Shift+ArrowUp");
  assert.equal(await text("X").inputValue(), "90.1");
  await edit("不透明度", "75.5%");
  assert.equal(await text("不透明度").inputValue(), "75.5");
  await edit("旋转角度", "45°");
  assert.equal(await text("旋转角度").inputValue(), "45");
  await edit("填充 HEX", "1A547C");
  assert.equal(await text("填充 HEX").inputValue(), "1A547C");
  await page.setViewportSize({ width: 1190, height: 490 });
  await page.getByRole("separator", { name: "属性栏宽度" }).press("Home");
  await text("导出后缀").click();
  await edit("导出后缀", "-mobile");
  assert.ok(await panel.evaluate((el) => el.scrollTop > 0));
  await button("原型").click();
  assert.equal(await panel.evaluate((el) => el.scrollTop), 0);
  const online = panel.getByRole("checkbox", { name: "需要联网", exact: true });
  await online.check();
  const box = await online.boundingBox();
  assert.deepEqual([box.width, box.height], [14, 14]);
  const offline = panel.getByRole("group", { name: "离线时", exact: true });
  await offline.getByRole("button", { name: "添加否则动作" }).click();
  await offline.getByLabel("新动作类型").selectOption("back");
  await button("确认添加").click();
  await online.click();
  await button("取消").click();
  assert.ok(await online.isChecked());
  await online.click();
  await button("确认删除").click();
  assert.equal(await offline.count(), 0);
  await button("撤销").click();
  assert.equal(await offline.getByLabel("动作类型").inputValue(), "back");
  await page.getByTitle(/^已保存到(此浏览器|本机)$/).waitFor();
  await page.reload();
  await button("选择图层 iPhone 16").click();
  assert.equal(await text("导出后缀").inputValue(), "-mobile");
  assert.equal(await text("填充 HEX").inputValue(), "1A547C");
  assert.equal(await text("不透明度").inputValue(), "75.5");
  await button("原型").click();
  assert.ok(await online.isChecked());
  assert.equal(await offline.getByLabel("动作类型").inputValue(), "back");
  await page.goto(new URL("?editor=1", page.url()).href);
  await button("选择图层 标题").first().click();
  await panel.locator("summary").filter({ hasText: "高级字体设置" }).click();
  assert.ok(
    await panel
      .getByLabel("OpenType 特性", { exact: true })
      .locator("..")
      .locator(".field-prefix")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await panel.locator("summary").filter({ hasText: "文本内容" }).click();
  const initial = await text("文本内容").inputValue();
  await edit("文本内容", "丢弃草稿", "Escape");
  assert.equal(await text("文本内容").inputValue(), initial);
  await edit("文本内容", "第一行\n第二行", "ControlOrMeta+Enter");
  assert.equal(await text("文本内容").inputValue(), "第一行\n第二行");
  await button("撤销").click();
  assert.equal(await text("文本内容").inputValue(), initial);
  await button("选择图层 02 / 移动端").click();
  assert.equal(await panel.evaluate((el) => el.scrollTop), 0);
  return {
    headings: groups.length,
    checkbox: box.width,
    invalidCancelled: true,
    ratioUndo: true,
    tokenKeyboard: true,
    branchUndoAndReopen: true,
    textCancelAndUndo: true,
  };
};

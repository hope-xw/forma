export default async ({
  pick,
  panel,
  b,
  f,
  shot,
  note,
  click,
  select,
  value,
  page,
}) => {
  const g = "组件实例",
    box = panel.locator(".instance-inspector");
  await pick("instance-normal");
  note(
    g,
    "组件替换",
    "打开短列表，检查已选与供选项",
    "候选 " +
      (await f("替换实例组件").locator("option").count()) +
      "，当前 " +
      (await f("替换实例组件").locator("option:checked").innerText()),
    (await f("替换实例组件").isDisabled()) &&
      (await f("替换实例组件").locator("option").count()) === 1
      ? "禁用"
      : "问题",
    await shot("instance", box),
  );
  await value(g, "实例属性 文案", "用户文案");
  await value(g, "实例属性 文案", "临时", "用户文案", "Escape");
  await f("实例属性 显示标题").uncheck();
  note(
    g,
    "布尔属性",
    "取消显示标题",
    "画布文本层数量 " +
      (await page.locator('[data-node-id="nested-normal"]').count()),
  );
  await select(g, "实例 状态", "hover");
  note(
    g,
    "变体覆盖",
    "切到 hover 后回读",
    "文案 " +
      (await f("实例属性 文案").inputValue()) +
      "，可见 " +
      (await f("实例属性 显示标题").isChecked()),
  );
  await click("重置覆盖");
  note(
    g,
    "重置覆盖",
    "恢复变体默认",
    "文案 " +
      (await f("实例属性 文案").inputValue()) +
      "，可见 " +
      (await f("实例属性 显示标题").isChecked()),
  );
  await click("撤销");
  note(g, "撤销重置", "撤销一次", await f("实例属性 文案").inputValue());
  await click("分离组件");
  note(g, "分离", "点击分离", "组件属性面板可见 " + (await box.isVisible()));
  await click("撤销");
  await box.waitFor();
  note(
    g,
    "撤销分离",
    "撤销一次",
    "恢复文案 " + (await f("实例属性 文案").inputValue()),
  );
  await select(g, "实例 状态", "normal");
  await pick("instance-normal", "instance-hover");
  const title = f("实例属性 文案"),
    check = f("实例属性 显示标题");
  note(
    g,
    "混合态",
    "混选两个不同变体，比较三类值",
    "文案 " +
      (await title.getAttribute("placeholder")) +
      "，布尔半选 " +
      (await check.evaluate((el) => el.indeterminate)) +
      "，变体 " +
      (await f("实例 状态").locator("option:checked").innerText()),
    (await title.getAttribute("placeholder")) === "多值" &&
      (await check.evaluate((e) => e.indeterminate)) &&
      (await f("实例 状态").locator("option:checked").innerText()) === "多值"
      ? "通过"
      : "问题",
    await shot("mixed", box),
  );
  await value(g, "实例属性 文案", "临时", "", "Escape");
  await value(g, "实例属性 文案", "批量");
  await click("撤销");
  note(
    g,
    "混合撤销",
    "撤销批改",
    "文案占位 " + (await title.getAttribute("placeholder")),
  );
  await pick("instance-hover");
  await click("定位主组件");
  note(
    g,
    "定位主组件",
    "点主组件",
    "当前选中 " +
      (await page.locator(".layer-row.active").getAttribute("data-layer-id")),
  );
  await pick("nested-hover");
  note(
    g,
    "内部图层",
    "选中子标题，检查限制",
    "X 禁用 " +
      (await f("X").isDisabled()) +
      "，字号禁用 " +
      (await f("字号").isDisabled()),
    "禁用",
    await shot("protected", box),
  );
  await panel.getByRole("button", { name: /选择所属组件/ }).click();
  note(
    g,
    "回到实例",
    "点击选择所属组件",
    "选区 " +
      (await page.locator(".layer-row.active").getAttribute("data-layer-id")),
  );
};

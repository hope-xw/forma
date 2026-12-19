export default async ({
  pick,
  f,
  b,
  click,
  panel,
  shot,
  value,
  note,
  select,
  page,
  pressed,
  dlg,
}) => {
  const g = "矢量路径",
    box = panel.locator(".vector-properties");
  await pick("vector");
  for (const [field, v] of [
    ["路径填充 HEX", "FB8024"],
    ["路径填充不透明度", "63"],
    ["路径描边宽度", 5],
    ["路径描边 HEX", "314ECB"],
    ["路径描边不透明度", 82],
  ])
    await value(g, field, v);
  await select(g, "填充规则", "evenodd");
  await select(g, "填充规则", "nonzero");
  for (const n of ["平端", "方端", "圆端", "尖角连接", "斜角连接", "圆角连接"])
    await pressed(g, n);
  for (const field of ["路径填充", "路径描边"]) {
    await click("编辑" + field + "颜色");
    const d = dlg("颜色 · " + field);
    await d.waitFor();
    const pos = await d.boundingBox();
    await page.keyboard.press("Escape");
    note(
      g,
      field + "弹层",
      "点色块后 Esc",
      "弹层顶边 " +
        pos.y +
        "、底边 " +
        (pos.y + pos.height) +
        "，关闭 " +
        !(await d.isVisible()),
      "通过",
    );
  }
  await select(g, "路径", "1");
  note(
    g,
    "第二路径",
    "选中路径 2",
    "描边宽度 " +
      (await f("路径描边宽度").inputValue()) +
      "，填充 " +
      (await f("填充路径").isChecked()),
  );
  await f("填充路径").check();
  await value(g, "路径描边宽度", 101, 1);
  await value(g, "路径描边宽度", 0);
  note(
    g,
    "宽度为零",
    "检查描边和连接组",
    "端点按钮数 " + (await b("平端").count()),
  );
  await select(g, "路径", "0");
  note(
    g,
    "切回路径",
    "检查路径 1 颜色和宽度",
    "填充 " +
      (await f("路径填充 HEX").inputValue()) +
      "，宽度 " +
      (await f("路径描边宽度").inputValue()),
    "通过",
    await shot("vector", box),
  );
  await pressed(g, "编辑锚点");
  await page.locator(".vector-surface").waitFor();
  await pressed(g, "编辑锚点");
  await click("轮廓化描边");
  await page.waitForTimeout(180);
  note(
    g,
    "轮廓化描边",
    "单击，查看选区",
    "选中类型 " +
      (await page
        .locator(".design-node.selected")
        .evaluateAll((ns) => ns.map((n) => n.dataset.nodeType))) +
      "，路径数 " +
      (await panel.locator("select[aria-label=路径] option").count()),
    (await page
      .locator(".design-node.selected")
      .getAttribute("data-node-type")) === "vector" &&
      (await panel.locator("select[aria-label=路径] option").count()) === 3
      ? "通过"
      : "问题",
  );
  await click("撤销");
  note(
    g,
    "撤销",
    "撤销轮廓化描边",
    "宽度 " + (await f("路径描边宽度").inputValue()),
  );
};

export default async ({ pick, panel, click, f, shot, note, select, page }) => {
  const g = "布尔运算",
    box = panel.locator(".object-actions-bar");
  await pick("operand");
  for (const m of ["union", "subtract", "intersect", "exclude", "compound"])
    await select(g, "子路径运算", m);
  note(
    g,
    "子路径",
    "在复合路径内选中子图层",
    "当前 " + (await f("子路径运算").locator("option:checked").innerText()),
    (await f("子路径运算").inputValue()) === "compound" ? "通过" : "问题",
    await shot("operand", box),
  );
  await pick("boolean");
  await select(g, "布尔运算类型", "subtract");
  note(
    g,
    "复合路径",
    "改成减去顶层，检查复合路径选项",
    "选项 " + (await f("布尔运算类型").locator("option").allTextContents()),
    (await f("布尔运算类型").locator('option[value="compound"]').count()) === 1
      ? "通过"
      : "问题",
    await shot("compound", box),
  );
  await click("撤销");
  note(
    g,
    "复合路径",
    "撤销切换",
    "类型 " + (await f("布尔运算类型").inputValue()),
  );
  await f("布尔运算类型").selectOption("subtract");
  await f("布尔运算类型").selectOption("compound");
  if ((await f("布尔运算类型").inputValue()) !== "compound")
    throw Error("无法返回复合路径");
  for (const name of ["交集", "减去顶层", "排除重叠", "联集"]) {
    await pick("rectangle", "ellipse");
    await box.getByRole("button", { name, exact: true }).click();
    note(g, "组合操作", name, "类型 " + (await f("布尔运算类型").inputValue()));
    if (name !== "联集") await click("撤销");
  }
  for (const m of ["intersect", "subtract", "exclude", "union"])
    await select(g, "布尔运算类型", m);
  await click("拼合为矢量");
  const type = await page
    .locator(".design-node.selected")
    .getAttribute("data-node-type");
  note(
    g,
    "拼合",
    "点击拼合为矢量",
    "选中 " + type,
    type === "vector" ? "通过" : "问题",
  );
  await click("撤销");
  note(
    g,
    "拼合撤销",
    "撤销一次",
    "操作 " + (await f("布尔运算类型").inputValue()),
  );
};

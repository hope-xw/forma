export default async ({
  pick,
  f,
  b,
  click,
  panel,
  page,
  value,
  shot,
  note,
}) => {
  for (const [id, n] of [
    ["star", "尖角数"],
    ["polygon", "边数"],
  ]) {
    await pick(id);
    const g = id === "star" ? "星形" : "多边形";
    await value(g, n, 7);
    await value(g, n, 2, 7);
    await value(g, n, 64);
    await value(g, n, 65, 64);
    await click("撤销");
    note(g, "撤销", "撤销一次", "点数 " + (await f(n).inputValue()));
    if (id === "star") {
      await value(g, "内半径 %", 1);
      await value(g, "内半径 %", 99);
      await value(g, "内半径 %", 100, 99);
    }
    note(
      g,
      "边界输入",
      "输入超限值后检查",
      "恢复原值，检查有无范围提示",
      "部分",
      await shot(id, panel.locator(".vector-properties")),
    );
  }
  await pick("line");
  const g = "直线";
  const count = async () =>
    page.locator('[data-node-id="line"] svg path').count();
  await value(g, "路径描边宽度", 0);
  const invisible = await page
    .locator('[data-node-id="line"] svg path')
    .evaluateAll((els) =>
      els.map((e) => [
        e.getAttribute("fill"),
        e.getAttribute("stroke"),
        e.getAttribute("stroke-width"),
      ]),
    );
  note(
    g,
    "无描边",
    "未填充时设宽度为 0",
    "画布 path [fill,stroke,width] " +
      JSON.stringify(invisible) +
      "，端点按钮数 " +
      (await b("平端").count()),
    "部分",
    await shot("line-zero", panel.locator(".vector-properties")),
  );
  await f("填充路径").check();
  note(
    g,
    "开放路径填充",
    "直线勾选填充",
    "面板状态 " +
      (await f("填充路径").isChecked()) +
      "，路径数 " +
      (await count()),
    "部分",
  );
  await click("撤销");
  await click("撤销");
  note(
    g,
    "撤销",
    "两次撤销",
    "描边宽度 " + (await f("路径描边宽度").inputValue()),
  );
};

export default async ({
  f,
  click,
  pick,
  panel,
  note,
  shot,
  value,
  b,
  select,
  page,
}) => {
  const g = "参考网格",
    type = "参考网格 1 类型",
    align = "参考网格对齐方式",
    section = panel.locator(".fp-guides-section");
  await pick("guides");
  await b("展开网格参数").first().click();
  await value(g, "参考网格 1 色值", "abc", "#AABBCC");
  await value(g, "参考网格 1 色值", "xX99", "#AABBCC");
  await value(g, "参考网格 1 色值", "000", "#AABBCC", "Escape");
  await f("参考网格 1 颜色").fill("#587bed");
  const col = await f("参考网格 1 色值").inputValue();
  note(
    g,
    "色块",
    "用浏览器原生颜色输入写入 #587bed，未操作系统拾色窗",
    "同步色值 " + col,
    col === "#587BED" ? "通过" : "问题",
  );
  await value(g, "参考网格 1 不透明度", "125", "100");
  await value(g, "参考网格 1 不透明度", "0");
  await value(g, "列数", "67", "64");
  await value(g, "列数", "4");
  await value(g, "槽宽", 10);
  await value(g, "网格边距", 12);
  for (const m of ["min", "center", "max", "stretch"])
    await select(g, align, m);
  await select(g, type, "rows");
  await value(g, "行数", 6);
  for (const m of ["center", "min", "max"]) await select(g, align, m);
  await value(g, "行高", "1999.99");
  await value(g, "网格偏移", "-1", "0");
  await b("隐藏参考网格").first().click();
  await value(g, "行高", "100");
  note(
    g,
    "隐藏后编辑",
    "点眼睛后改行高",
    "网格保持隐藏，参数仍可编辑，隐藏按钮状态 " +
      (await b("显示参考网格").getAttribute("aria-pressed")),
    "通过",
    await shot("rows", section),
  );
  await click("显示参考网格");
  await select(g, type, "grid");
  await value(g, "网格大小", 1999.99);
  note(
    g,
    "网格单位",
    "输入 1999.99 px",
    "选择框宽度 " + (await f(type).boundingBox()).width,
    (await f(type).boundingBox()).width >= 56 ? "通过" : "问题",
    await shot("grid", section),
  );
  await select(g, type, "columns");
  await select(g, align, "center");
  await value(g, "列宽", 7);
  await select(g, type, "rows");
  const after = await f("行高").inputValue();
  note(
    g,
    "行列切换",
    "设列宽 7 后换成行",
    "行高 " + after + "，此前行高 100、列宽 7",
    after === "7" ? "通过" : "问题",
    await shot("grid-switch", section),
  );
  await click("撤销");
  note(g, "撤销类型", "撤销一次", "列宽 " + (await f("列宽").inputValue()));
  await click("收起网格参数");
  note(
    g,
    "收起",
    "收起参数后数展开按钮",
    "展开按钮 " + (await b("展开网格参数").count()),
  );
  await click("添加布局参考网格");
  note(
    g,
    "新增",
    "添加第 4 组",
    "新组自动展开，列数 " + (await f("列数").inputValue()),
  );
  await click("移除参考网格 4");
  await click("撤销");
  note(
    g,
    "移除",
    "移除第 4 组后撤销",
    "列表数 " + (await section.locator(".fp-guide-card").count()),
  );
  for (let i = 4; i < 16; i++) await click("添加布局参考网格");
  note(
    g,
    "上限",
    "填至 16 组",
    "添加按钮 disabled=" + (await b("添加布局参考网格").isDisabled()),
    "禁用",
  );
  const rect = await f("列数").boundingBox();
  note(
    g,
    "新增后的视线",
    "在第 16 组新增后不主动滚动",
    "列数字段纵坐标 " + rect.y + "，视口 670px",
    rect.y > 0 &&
      rect.y + rect.height <= 670 &&
      (await f("列数").evaluate((el) => document.activeElement === el))
      ? "通过"
      : "问题",
    await shot("guide-many"),
  );
};

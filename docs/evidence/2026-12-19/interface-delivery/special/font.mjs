export default async ({
  page,
  pick,
  b,
  panel,
  f,
  click,
  value,
  open,
  shot,
  note,
  select,
}) => {
  const g = "文件字体";
  await pick("text");
  const file = page.waitForEvent("filechooser");
  await click("导入字体");
  await (await file).setFiles("scripts/fixtures/roboto-flex/RobotoFlex.ttf");
  await f("文件字体")
    .locator("option:checked")
    .filter({ hasText: /Roboto/ })
    .waitFor({ state: "attached", timeout: 10000 });
  note(
    g,
    "导入字体",
    "从文件选择器导入仓库 RobotoFlex.ttf",
    await f("字体").inputValue(),
  );
  const axes = await open(/^字体轴/);
  const sliders = await panel
    .locator(".font-axis input[type=range]")
    .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  for (const name of sliders) {
    const slider = f(name),
      old = await slider.inputValue();
    await slider.press("ArrowRight");
    const result = await slider.inputValue();
    note(
      g,
      name,
      "按方向右键",
      old + " → " + result,
      result !== old ||
        Number(result) === Number(await slider.getAttribute("max"))
        ? "通过"
        : "问题",
    );
  }
  const wrapped = await axes
    .locator(".font-axis span")
    .evaluateAll((els) =>
      els.filter((el) => el.clientHeight > 20).map((el) => el.textContent),
    );
  note(
    g,
    "变量轴数值",
    "检查滑块双向显示",
    "共 " + sliders.length + " 条轴，换行标签数 " + wrapped.length,
    sliders.length === 13 && !wrapped.length ? "通过" : "问题",
    await shot("axes", axes),
  );
  await f("slnt 滑块").press("ArrowLeft");
  note(
    g,
    "slnt 滑块",
    "在上界 0 改按左键",
    "当前 " + (await f("slnt 滑块").inputValue()),
    Number(await f("slnt 滑块").inputValue()) < 0 ? "通过" : "问题",
  );
  await value(g, "wght 轴值", "650");
  await value(g, "wght 轴值", "900", "650", "Escape");
  await value(g, "wght 轴值", "1001", "650");
  await click("撤销");
  note(g, "wght 轴值", "撤销设置为 650", await f("wght 轴值").inputValue());
  const features = await open(/^OpenType 字形/);
  for (const name of await features
    .locator("select")
    .evaluateAll((els) => els.map((e) => e.getAttribute("aria-label"))))
    await select(g, name, "1");
  note(
    g,
    "OpenType 字形",
    "展开、启用可见特性",
    "按文件声明逐项切换",
    "通过",
    await shot("features", features),
  );
  await select(g, "字体特性 liga", "0");
  await select(g, "字体特性 liga", "default");
  const feature = await open("高级字体设置");
  note(
    g,
    "原始特性",
    "检查编辑结果",
    "实际值 " + (await f("OpenType 特性").inputValue()),
    (await feature
      .locator("textarea")
      .evaluateAll(
        (els) =>
          els.length === 2 &&
          els.every(
            (e) =>
              e.scrollWidth <= e.clientWidth + 1 &&
              e.scrollHeight <= e.clientHeight + 1,
          ),
      ))
      ? "通过"
      : "问题",
    await shot("font-raw", feature),
  );
  await pick("text");
  await click("文字转轮廓");
  const glyph = page.locator('[data-node-type="vector"].selected');
  await glyph.waitFor({ timeout: 9000 });
  note(
    g,
    "文字转轮廓",
    "选用嵌入字体的英文文字转矢量",
    "选区出现矢量，路径数 " + (await glyph.locator("svg path").count()),
  );
  await click("撤销");
  note(g, "文字转轮廓", "撤销", "文字字体 " + (await f("字体").inputValue()));
};

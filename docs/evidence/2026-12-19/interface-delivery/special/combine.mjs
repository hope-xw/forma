export default async ({ pick, b, panel, click, f, page, open, shot, note }) => {
  const g = "组合变体";
  await pick("rectangle", "effects");
  const box = await open("组合为变体集");
  note(
    g,
    "空名称",
    "多选两个矩形，展开",
    "按钮 disabled=" + (await b("创建变体集").isDisabled()),
    "禁用",
  );
  await f("组件集名称").fill("按钮样式");
  await f("组件集属性").fill("交互态");
  await f("变体值 rectangle").fill("默认");
  await f("变体值 effects").fill("默认");
  note(
    g,
    "重复值",
    "填写两个重复值",
    "创建 disabled=" +
      (await b("创建变体集").isDisabled()) +
      "，提示 " +
      (await box.getByRole("alert").innerText()),
    (await b("创建变体集").isDisabled()) &&
      (await box.locator('[aria-invalid="true"]').count()) === 2
      ? "通过"
      : "问题",
    await shot("combine-conflict", box),
  );
  await f("变体值 effects").fill("按下");
  await click("创建变体集");
  const size = async () => await page.locator("[data-component-set]").count();
  note(g, "组合", "改成两个不同值再创建", "画布组件集数 " + (await size()));
  await click("撤销");
  note(g, "撤销", "撤销一次", "画布组件集数 " + (await size()));
};

export default async ({
  pick,
  panel,
  b,
  click,
  f,
  dlg,
  page,
  shot,
  note,
  open,
}) => {
  const g = "文字样式";
  await pick("text");
  await click("应用或新建文字样式");
  const pop = dlg("选择文字样式");
  await pop.waitFor();
  note(g, "样式列表", "点四格图标", await pop.innerText(), "通过");
  await page.getByRole("button", { name: "创建text样式" }).click();
  await f("新样式名称").fill("品牌 / 标题");
  note(
    g,
    "创建样式",
    "打开新增表单，输入名称",
    "图标辅助名称是「创建text样式」，与标题「文字样式」中英混用",
    "问题",
    await shot("style-dialog", pop),
  );
  await f("新样式名称").press("Enter");
  const label = async () =>
    await f("text样式").locator("option:checked").textContent();
  note(g, "绑定", "Enter 创建", await label());
  await click("解除text样式");
  await click("应用或新建文字样式");
  await pop.locator("button.binding-option").click();
  note(g, "重新应用", "从列表点选", await label());
  await click("解除text样式");
  await open("文本内容");
  for (const key of [
    "fontFamily",
    "fontWeight",
    "fontSize",
    "lineHeight",
    "letterSpacing",
    "text",
  ]) {
    const label = "绑定变量 " + key;
    await click(label);
    const list = dlg("选择变量 " + key),
      search = f("搜索变量 " + key);
    await search.fill("zzzz");
    const empty = await list.innerText();
    await search.fill("");
    const count = await list.locator(".binding-option").count();
    note(
      "文字变量",
      key,
      "搜索 zzzz 后清除",
      empty.trim() + "；清除后候选 " + count,
      "通过",
      key === "fontSize" ? await shot("font-token", list) : undefined,
    );
    if (key === "fontSize") {
      await list.locator(".binding-option").first().click();
      const v = await f("字号").inputValue();
      await click("解除变量 fontSize");
      note(
        "文字变量",
        key,
        "绑定标题字号后解除",
        v + " → " + (await f("字号").inputValue()),
        v === "28" ? "通过" : "问题",
      );
    } else await page.keyboard.press("Escape");
  }
};

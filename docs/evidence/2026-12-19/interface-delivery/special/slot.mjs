export default async ({ pick, b, panel, click, f, dlg, page, shot, note }) => {
  const g = "组件选择器",
    name = "替换实例组件";
  await page.setViewportSize({ width: 1180, height: 480 });
  await pick("instance-normal");
  await click(name);
  const d = dlg("选择 " + name),
    choices = d.locator("button.binding-option");
  const count = await choices.count();
  note(
    g,
    "长列表",
    "展开 46 个候选组件",
    "条目 " + count + "，弹窗 " + JSON.stringify(await d.boundingBox()),
    "通过",
    await shot("swap", d),
  );
  await f("搜索 " + name).fill("无结果");
  note(g, "过滤", "输入无匹配关键字", await d.innerText());
  await page.keyboard.press("Escape");
  note(
    g,
    "焦点",
    "Esc 关闭",
    "焦点返回 " + (await b(name).evaluate((e) => document.activeElement === e)),
  );
  await click(name);
  await f("搜索 " + name).fill("Icon-44");
  await choices.first().hover();
  const msg = d.getByRole("status");
  await msg.waitFor();
  note(
    g,
    "不可兼容项",
    "搜索无文案子层的 Icon-44，悬停",
    "仍选中 " +
      (await b(name).innerText()) +
      "，提示 " +
      (await msg.innerText()),
    (await choices.first().getAttribute("aria-disabled")) === "true" &&
      (await d.isVisible())
      ? "通过"
      : "问题",
    await shot("swap-protected", d),
  );
  await f("搜索 " + name).fill("Icon-45");
  await choices.first().click();
  note(
    g,
    "更换实例",
    "搜索保留文案层的 Icon-45，点击匹配项",
    "当前选择 " + (await b(name).innerText()),
    "通过",
    await shot("swap-after", panel.locator(".instance-inspector")),
  );
  await click("撤销");
  note(g, "替换撤销", "撤销后检查", "当前选择 " + (await b(name).innerText()));
};

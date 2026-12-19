export default async ({ pick, b, panel, click, f, dlg, page, shot, note }) => {
  const g = "实例插槽",
    name = "实例属性 图标";
  await pick("instance-normal");
  await click(name);
  const d = dlg("选择 " + name),
    choices = d.locator("button.binding-option");
  note(
    g,
    "替换弹窗",
    "展开嵌套实例替换",
    "候选含默认 " +
      (await choices.count()) +
      " 个，顶部 y=" +
      (await d.boundingBox()).y,
  );
  await f("搜索 " + name).fill("Icon-44");
  note(
    g,
    "过滤",
    "搜索 Icon-44",
    await d.innerText(),
    "通过",
    await shot("slot-dialog", d),
  );
  await choices.last().click();
  note(
    g,
    "替换插槽",
    "选择 Icon-44",
    "当前 " + (await b(name).innerText()),
    "通过",
    await shot("slot-selected", panel.locator(".instance-inspector")),
  );
  await click(name);
  await choices.first().click();
  note(g, "恢复默认", "点主组件默认", "当前 " + (await b(name).innerText()));
  await click("撤销");
  note(g, "撤销", "撤销恢复默认", "当前 " + (await b(name).innerText()));
};

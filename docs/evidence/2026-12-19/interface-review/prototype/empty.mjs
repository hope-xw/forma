export default async ({
  panel,
  b,
  f,
  pick,
  tick,
  snap,
  record,
  select,
  edit,
  focus,
  state,
  options,
  p,
  tmp,
  doc,
  assert,
}) => {
  const flow = panel.locator(".prototype-flows summary");
  record(
    "无流程起点",
    "打开只有一个画板且没设流程起点的文档",
    "流程列表数 " +
      (await flow.count()) +
      "，名称框占位符 " +
      (await f("流程名称").getAttribute("placeholder")),
    "通过",
    await snap("60-empty"),
  );
  await edit("流程名称", "首个流程");
  record(
    "创建第一条流程",
    "填入首个流程",
    "出现 " +
      (await flow.innerText()) +
      "，起点行可见 " +
      (await panel.locator(".local-style-row").isVisible()),
  );
  await edit("流程名称", "");
  const exit = await focus();
  await p.keyboard.press("Tab");
  record(
    "清空最后一条流程",
    "名称清空并回车，再按 Tab",
    "列表数 " +
      (await flow.count()) +
      "，回车后焦点 " +
      exit +
      "，Tab 后焦点 " +
      (await focus()),
    exit === "BODY" ? "问题" : "通过",
  );
  record(
    "空文件条件",
    "无变量时检查条件框",
    "选项 " +
      (await options("条件变量"))[0][1] +
      "，禁用 " +
      (await f("条件变量").isDisabled()),
    "禁用",
  );
  await b("添加动作").click();
  record(
    "唯一画板新增动作",
    "画板选中时添加首个动作",
    "直接生成 " +
      (await f("动作类型").inputValue()) +
      "，目标 " +
      (await f("动作目标").inputValue()) +
      "，与当前画板相同",
    "问题",
    await snap("61-self"),
  );
  for (const [key, caption, blocked] of await options("动作类型"))
    if (blocked)
      record(
        "空文件 · " + caption,
        "检查无变量、无控件时的动作菜单",
        "该选项 disabled 为 " + blocked + "，未强制选择",
        "禁用",
      );
  await b("管理原型变量").click();
  const dlg = p.getByRole("dialog", { name: "变量与样式" });
  await dlg.waitFor();
  await tick();
  record(
    "空变量对话框",
    "点管理原型变量",
    "页脚 " +
      (await dlg.locator(".ds-footer").innerText()) +
      "，新建变量禁用 " +
      (await b("创建变量", dlg).isDisabled()),
    "通过",
    await snap("62-empty-dialog", p),
  );
  if (await b("创建变量", dlg).isDisabled()) await b("新建集合", dlg).click();
  await select("新变量类型", "boolean", dlg);
  await b("创建变量", dlg).click();
  await b("关闭变量与样式", dlg).click();
  await tick();
  record(
    "新变量写回",
    "从原型入口创建布尔变量并关闭弹窗",
    "条件框禁用 " +
      (await f("条件变量").isDisabled()) +
      "，候选 " +
      (await options("条件变量")).map((r) => r[1]).join("、") +
      "，动作菜单禁用项 " +
      (await options("动作类型"))
        .filter((r) => r[2])
        .map((r) => r[1])
        .join("、"),
  );
  await select("条件变量", (await options("条件变量"))[1][0]);
  await b("管理原型变量").click();
  await b("删除变量 布尔/New 1", dlg).click();
  await tick();
  record(
    "删除原型条件引用的变量",
    "先用新变量设条件，再打开变量面板尝试删除，无二次确认",
    "页脚 " +
      (await dlg.locator(".ds-footer").innerText()) +
      "，错误 " +
      JSON.stringify(await dlg.locator(".ds-error").allInnerTexts()),
    "问题",
    await snap("63-delete-condition", p),
  );
  await b("关闭变量与样式", dlg).click();
  await tick();
  record(
    "删除条件变量后返回原型",
    "关闭变量面板，检查条件与报错",
    "选中项 " +
      (await f("条件变量").evaluate((e) => e.selectedOptions[0]?.textContent)) +
      "，错误 " +
      JSON.stringify(
        await panel.locator(".prototype-panel > p").allInnerTexts(),
      ),
    "问题",
    await snap("64-after-delete"),
  );
  await panel.locator(".prototype-panel > p").first().scrollIntoViewIfNeeded();
  await tick();
  record(
    "条件报错定位",
    "滚至面板末端",
    "错误为纯文本，定位按钮数 " +
      (await panel.locator(".prototype-panel > p button").count()),
    "问题",
    await snap("65-dangling-id"),
  );
  await b("撤销").click();
  await tick();
  record(
    "恢复条件变量",
    "关闭面板并撤销删除",
    "选中项 " +
      (await f("条件变量").evaluate((e) => e.selectedOptions[0]?.textContent)) +
      "，错误数 " +
      (await panel.locator(".prototype-panel > p").count()),
  );
  await p.keyboard.press("Escape");
  await tick();
  record(
    "空选区",
    "撤销后按 Esc",
    "空选提示 " +
      (await panel.locator(".prototype-empty").allInnerTexts()).join(" ") +
      "，原型选中 " +
      (await b("原型").getAttribute("aria-pressed")),
  );
};

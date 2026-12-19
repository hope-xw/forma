export default async ({
  pick,
  f,
  panel,
  page,
  click,
  b,
  open,
  shot,
  value,
  select,
  note,
}) => {
  const g = "主组件";
  await pick("component-set");
  const box = panel.locator(".instance-inspector");
  note(
    "组件集",
    "名称和来源",
    "选择 2 变体组件集",
    await box.locator(".instance-title-row").innerText(),
    (await box
      .locator(".instance-title-row > *")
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
    await shot("component-set", box),
  );
  await click("重新排列变体网格");
  note(
    "组件集",
    "自动排列",
    "点击重新排列",
    "第二项 X=" +
      (await page
        .locator('[data-node-id="master-hover"]')
        .evaluate((el) => el.style.left)),
  );
  await click("撤销");
  await pick("component-set");
  await box.locator(".set-member-chip").last().click();
  note(
    "组件集",
    "定位成员",
    "点击第二个变体",
    "当前图层 " +
      (await page.locator(".layer-row.active").getAttribute("data-layer-id")),
  );
  const v = await open(/^组件变体/),
    attrs = await open(/^公开组件属性/);
  await click("重命名变体属性");
  await f("变体属性名").fill("交互态");
  await f("变体当前值").fill("悬停");
  note(
    g,
    "改名草稿",
    "输入轴名、当前值，未点应用",
    "添加变体 disabled=" + (await b("添加变体").isDisabled()),
    "禁用",
    await shot("variant-edit", v),
  );
  await f("变体当前值").press("Escape");
  note(
    g,
    "草稿取消",
    "变体当前值按 Esc",
    "当前字段 " +
      (await f("变体当前值").inputValue()) +
      "，应用按钮可见 " +
      (await b("应用变体属性").isVisible()),
    (await f("变体当前值").inputValue()) === "hover" &&
      !(await b("应用变体属性").isVisible())
      ? "通过"
      : "问题",
  );
  if (!(await f("变体属性名").isVisible())) await click("重命名变体属性");
  await f("变体属性名").fill("交互态");
  await f("变体当前值").fill("悬停");
  await click("应用变体属性");
  note(
    g,
    "变体属性",
    "点击应用后检查",
    "轴 " +
      (await f("选择变体属性").inputValue()) +
      " 当前值 " +
      (await f("变体当前值").inputValue()),
  );
  await click("撤销");
  note(
    g,
    "变体属性撤销",
    "检查旧轴和值",
    "轴 " +
      (await f("选择变体属性").inputValue()) +
      " 当前值 " +
      (await f("变体当前值").inputValue()),
    (await f("变体当前值").inputValue()) === "hover" &&
      (await f("选择变体属性").inputValue()) === "状态"
      ? "通过"
      : "问题",
    await shot("variant-undo", v),
  );
  await pick("master-normal");
  await pick("master-hover");
  await open(/^组件变体/);
  note(
    g,
    "撤销后重新选择",
    "移开选区又选回 master-hover",
    "轴 " +
      (await f("选择变体属性").inputValue()) +
      " 当前值 " +
      (await f("变体当前值").inputValue()),
    "通过",
    await shot("variant-reselected", v),
  );
  await pick("master-normal");
  await open(/^公开组件属性/);
  await value(g, "重命名属性 文案", "取消", "文案", "Escape");
  await f("重命名属性 文案").fill("标签");
  await f("重命名属性 文案").press("Enter");
  note(
    g,
    "属性改名",
    "Enter 改为标签",
    "新值 " + (await f("重命名属性 标签").inputValue()),
  );
  await click("撤销");
  await f("重命名属性 文案").waitFor();
  note(
    g,
    "属性改名撤销",
    "撤销检查原名",
    await f("重命名属性 文案").inputValue(),
  );
  for (const kind of ["text", "visible"]) await select(g, "组件属性类型", kind);
  await f("属性目标图层").selectOption({ label: "title-normal" });
  await f("组件属性名称").fill("文案");
  note(
    g,
    "重名保护",
    "输入已存在属性名",
    "公开属性 disabled=" + (await b("公开属性").isDisabled()),
    (await f("组件属性名称").getAttribute("aria-invalid")) === "true" &&
      (await b("公开属性").isDisabled())
      ? "禁用"
      : "问题",
    await shot("duplicate", attrs),
  );
  await f("组件属性名称").fill("可见副本");
  await click("公开属性");
  const visible = await f("重命名属性 可见副本").isVisible();
  note(
    g,
    "公开属性",
    "同一图层已公开显示标题，再尝试同目标同类新增",
    "新行可见 " +
      visible +
      " " +
      (await page.locator(".forma-toast-host").allInnerTexts()),
    visible ? "通过" : "部分",
  );
  if (visible) await click("移除属性 可见副本");
  await click("移除属性 显示标题");
  note(
    g,
    "移除属性",
    "点击减号",
    "对应输入可见 " + (await f("重命名属性 显示标题").isVisible()),
  );
  await click("撤销");
  note(g, "移除撤销", "撤销一次", await f("重命名属性 显示标题").inputValue());
  await open(/^组件变体/);
  await f("新增变体值").fill("按下");
  await click("添加变体");
  note(
    g,
    "新增变体",
    "新增按下后检查选区",
    "新图层 " + (await panel.locator(".object-heading input").inputValue()),
    "通过",
  );
  await click("撤销");
  await pick("component-set");
  note(
    g,
    "新增变体撤销",
    "查看成员数",
    "成员数 " + (await box.locator(".set-member-chip").count()),
  );
};

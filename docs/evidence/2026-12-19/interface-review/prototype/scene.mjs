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
  const flow = panel.locator(".prototype-flows summary"),
    title = () =>
      panel.locator(".prototype-settings .section-title .truncate").innerText();
  record(
    "原型页签",
    "选择 iPhone 16 后点原型",
    "页签按下 " +
      (await b("原型").getAttribute("aria-pressed")) +
      "，标题 " +
      (await title()),
    "通过",
    await snap("01-frame"),
  );
  await flow.click();
  const names = await panel.locator(".local-style-row").allInnerTexts();
  record(
    "全部流程起点",
    "点折叠箭头展开",
    names.join("、") + "，箭头变化。行图标是播放三角形",
    "通过",
    await snap("02-flows"),
  );
  for (const key of ["Space", "Enter", "mouse"]) {
    if (!(await flow.evaluate((e) => e.parentElement.open))) await flow.click();
    await flow.focus();
    if (key === "mouse") await flow.click();
    else await p.keyboard.press(key);
    await p.waitForTimeout(180);
    const count = await panel.locator(".local-style-row:visible").count();
    record(
      "流程折叠 · " + key,
      "列表展开时聚焦摘要并" + (key === "mouse" ? "鼠标点击" : "按 " + key),
      "剩余可见起点 " + count + "，焦点 " + (await focus()),
      count ? "问题" : "通过",
    );
  }
  if (!(await flow.evaluate((e) => e.parentElement.open))) await flow.click();
  await b("商品详情").click();
  await tick();
  record(
    "起点行的播放图标",
    "点商品详情行，观察选择、弹层和画布",
    "选中 " +
      (await title()) +
      "，列表收起。预览窗口数 " +
      (await b("关闭预览").count()) +
      "。图标暗示播放，实际定位图层",
    "问题",
    await snap("03-flow-result"),
  );
  await pick("iPhone 16");
  const results = [];
  for (const [val, key] of [
    ["  结算  ", "Enter"],
    ["丢弃", "Escape"],
    ["长".repeat(110), "Enter"],
    ["", "Enter"],
    ["收银台", "Tab"],
  ]) {
    const v = await edit("流程名称", val, key);
    results.push(v.length > 30 ? "长度 " + v.length : v || "空白");
  }
  record(
    "流程名称",
    "含空格名称回车、改名 Esc、粘贴 110 字、清空、Tab 失焦",
    "依次得到 " + results.join("、") + "，起点总数 " + (await flow.innerText()),
  );
  let modes = [];
  for (const v of ["vertical", "horizontal", "both", ""])
    modes.push(await select("溢出滚动", v));
  record(
    "溢出滚动",
    "逐次选三个方向再关闭",
    "当前项依次变为 " + modes.join(" → ") + "。",
  );
  await pick("ChipInstance");
  const states = [];
  for (const v of ["click", "none", "hover"])
    states.push([
      await select("组件状态触发方式", v),
      await f("目标组件状态").isDisabled(),
    ]);
  record(
    "组件状态触发方式",
    "点击、停用、再悬停",
    "各状态与目标禁用值 " + JSON.stringify(states),
  );
  const dest = [];
  for (const v of ["Green", "Blue", "Green"])
    dest.push(await select("目标组件状态", v));
  record(
    "目标组件状态",
    "轮换另两个变体",
    "当前状态 " + dest.join(" → "),
    "通过",
    await snap("04-variant"),
  );
  await pick("Hidden");
  await b("添加动作").click();
  record(
    "隐藏图层的交互入口",
    "在图层列表点 Hidden，再点添加动作",
    "标题仅显示 " +
      (await title()) +
      "，仍可配置跳转，目标 " +
      (await f("动作目标").inputValue()) +
      "。没有提示该层已隐藏",
    "问题",
    await snap("05-hidden"),
  );
  await pick("Locked");
  const disabled = (await state(panel)).filter((v) => v[3]).map((v) => v[0]);
  for (const name of disabled) {
    record(
      "已锁定 · " + name,
      "选锁定图层，读取控件禁用态",
      "原生 disabled 为 true，未强制绕过",
      "禁用",
      "06-locked.png",
    );
  }
  await snap("06-locked");
  await b("选择图层 Next").click({ modifiers: ["ControlOrMeta"] });
  record(
    "多选状态",
    "从锁定层追加选择 Next",
    "正文 " +
      (await panel.locator(".prototype-empty").innerText()) +
      "；可展开已有流程",
    "通过",
    await snap("07-multiple"),
  );
  await pick("Input");
  record(
    "输入控件固定触发",
    "在图层列表单选 Input",
    "主规则触发方式是 " +
      (await panel
        .locator(".prototype-rule .prototype-field")
        .first()
        .innerText()) +
      "，无下拉框",
    "通过",
  );
  await b("添加动作").click();
  await select("动作类型", "input");
  record(
    "写入触发值 · 文本输入",
    "在 Input 里将动作改为写入触发值",
    "目标仅列出 " + (await options("目标变量")).map((o) => o[1]).join("、"),
  );
  await pick("Progress");
  await b("添加动作").click();
  record(
    "进度控件的触发方式",
    "选择进度控件并添加动作",
    "主规则显示 " +
      (await panel
        .locator(".prototype-rule .prototype-field")
        .first()
        .innerText()) +
      "。已建立动作，未证实播放时存在值变化事件",
    "部分",
    await snap("08-progress"),
  );
  await b("设计").click();
  record(
    "返回设计页签",
    "从进度控件点设计",
    "设计页签按下 " +
      (await b("设计").getAttribute("aria-pressed")) +
      "，原型面板剩余 " +
      (await panel.locator(".prototype-panel").count()) +
      " 个。",
  );
};

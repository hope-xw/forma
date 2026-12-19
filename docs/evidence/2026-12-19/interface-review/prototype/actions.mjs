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
  await pick("Actions");
  const kind = async (v) => select("动作类型", v);
  const opts = async (n) => (await options(n)).map((o) => o[1]).join("、");
  await b("添加动作").click();
  await tick();
  record(
    "添加动作",
    "选非画板子层 Actions，点「动作」右侧加号",
    "直接写入 " +
      (await f("动作类型").inputValue()) +
      "，目标 " +
      (await f("动作目标").inputValue()) +
      " 是所在画板。焦点 " +
      (await focus()) +
      "。未先询问动作或目标",
    "问题",
    await snap("10-default"),
  );
  const goals = [];
  for (const id of ["Sheet", "Detail", "Receipt"])
    goals.push(await select("动作目标", id));
  record(
    "跳转目标",
    "选择同页、跨页画板",
    "读回 " +
      goals.join(" → ") +
      "。选择框闭合后只见名称，页面只在展开选项时分组显示",
  );
  await b("定位目标画板").click();
  await p.locator(".editor-canvas [data-node-id=Receipt].selected").waitFor();
  record(
    "定位目标画板",
    "选 Receipt，点定位图标",
    "切换到第二页，Receipt 选中，右栏出现返回入口",
    "通过",
    await snap("11-locate", p),
  );
  await b("返回连线来源").click();
  await p.locator(".editor-canvas [data-node-id=Actions].selected").waitFor();
  record(
    "返回连线来源",
    "点击原型栏顶部文字按钮",
    "原页 Actions 被选中，目标仍是 " + (await f("动作目标").inputValue()),
  );
  await select("动作目标", "Detail");
  await f("重置目标滚动位置").click();
  record(
    "重置目标滚动位置",
    "点复选框",
    "读回 checked=" +
      (await f("重置目标滚动位置").isChecked()) +
      "，本项只核对配置",
  );
  const transitions = [];
  for (const v of [
    "dissolve",
    "smart-animate",
    "move-in",
    "push",
    "slide-in",
    "instant",
    "push",
  ]) {
    const n = await select("转场动画", v);
    transitions.push(
      n +
        "(" +
        (await f("转场时长毫秒").count()) +
        "/" +
        (await f("转场方向").count()) +
        "/" +
        (await f("缓动曲线").count()) +
        ")",
    );
  }
  record(
    "转场动画",
    "切换六种转场，回到推入",
    "括号内为时长、方向、缓动控件数 " + transitions.join("、"),
  );
  const nums = [];
  for (const value of [0, -1, 5000, 5001, 310])
    nums.push(await edit("转场时长毫秒", value));
  record(
    "转场时长",
    "依次输入 0、-1、5000、5001、310，回车",
    "分别读回 " + nums.join("、") + "。超限时回退，没有范围或原因提示",
    "问题",
  );
  const dir = [];
  for (const v of ["top", "left", "bottom", "right"])
    dir.push(await select("转场方向", v));
  record("转场方向", "选四个方向", "实际选中 " + dir.join(" → "));
  const curves = [];
  for (const v of ["linear", "ease-out", "ease-in-out"])
    curves.push(await select("缓动曲线", v));
  record(
    "缓动曲线",
    "依次选择三种缓动",
    "读回 " + curves.join(" → "),
    "通过",
    await snap("12-motion"),
  );
  const a = await kind("overlay");
  record(
    "动作类型 · 打开浮层",
    "已设置推入、向右、310 ms，改为打开浮层",
    "选中 " +
      a +
      "，目标 " +
      (await f("动作目标").inputValue()) +
      "，转场变为 " +
      (await f("转场动画").inputValue()) +
      "，时长控件数 " +
      (await f("转场时长毫秒").count()) +
      "。共享转场配置被重置",
    "问题",
    await snap("13-overlay"),
  );
  const position = [];
  for (const v of ["bottom", "center", "bottom"])
    position.push(await select("浮层位置", v));
  record("浮层位置", "组合选择底部、居中，再回底部", position.join(" → "));
  await kind("navigate");
  record(
    "动作类型 · 跳转至画板",
    "浮层改回跳转",
    "画板目标 " +
      (await f("动作目标").inputValue()) +
      "，滚动重置勾选 " +
      (await f("重置目标滚动位置").isChecked()) +
      "，前一设置丢失",
    "问题",
  );
  for (const [v, n] of [
    ["close", "关闭浮层"],
    ["back", "返回"],
    ["reset", "重新开始"],
  ]) {
    const current = await kind(v);
    record(
      "动作类型 · " + n,
      "把动作类型改为" + n,
      "选中 " +
        current +
        "，动作组字段数 " +
        (await panel.locator(".prototype-action :is(input,select)").count()) +
        "（含类型选择器）",
    );
  }
  await kind("scrollTo");
  record(
    "动作类型 · 滚动到图层",
    "把动作类型切到滚动到图层",
    "默认目标 " +
      (await f("动作目标").inputValue()) +
      " 是触发层自身。目标列表包含 " +
      (await opts("动作目标")),
    "问题",
  );
  record(
    "滚动目标",
    "选择另一画板的子层 Destination",
    "当前目标 " +
      (await select("动作目标", "Destination")) +
      "。同页其他画板也可选，未出现范围说明",
    "部分",
    await snap("14-scroll"),
  );
  await kind("control");
  record(
    "动作类型 · 设置控件状态",
    "改为设置控件状态",
    "仅出现控件候选 " + (await opts("动作目标")),
  );
  const controls = [];
  for (const v of ["Switch", "Quantity", "Input"])
    controls.push([
      await select("动作目标", v),
      await f("值").evaluate((e) => e.type),
    ]);
  record(
    "目标控件",
    "依次选择开关、计步器、输入框",
    "值控件依次为 " + JSON.stringify(controls),
  );
  record(
    "控件状态 · 字符串",
    "填入「收货」并回车",
    "读回 " + (await edit("值", "收货")),
  );
  await select("动作目标", "Switch");
  record("控件状态 · 布尔", "选择真", "读回 " + (await select("值", "true")));
  await select("动作目标", "Quantity");
  record("控件状态 · 数值", "输入 11 后回车", "读回 " + (await edit("值", 11)));
  await kind("openLink");
  record(
    "动作类型 · 打开外部链接",
    "改为外部链接",
    "默认出现地址 " + (await f("链接地址").inputValue()) + "。未访问该外部地址",
  );
  const urls = [];
  for (const [v, k] of [
    ["https://example.invalid/review", "Enter"],
    ["http://127.0.0.1:5327/demo", "Escape"],
    ["https://", "Enter"],
    ["ftp://bad.invalid", "Enter"],
  ])
    urls.push(await edit("链接地址", v, k));
  record(
    "链接地址",
    "输入有效 HTTPS，Esc 放弃另一个值，再输入缺主机的链接及 FTP",
    "四次结果 " + urls.join("、") + "，无效值恢复原地址",
    "通过",
    await snap("15-url", p),
  );
  await kind("toggle");
  record(
    "动作类型 · 切换布尔变量",
    "改为切换布尔变量",
    "目标候选 " + (await opts("目标变量")),
  );
  record(
    "切换布尔变量 · 目标",
    "选有货",
    "读回 " + (await select("目标变量", "stock")),
  );
  await kind("input");
  record(
    "动作类型 · 写入触发值",
    "在普通矩形选写入触发值",
    "可选 " + (await opts("目标变量")) + "。普通图层写入值的来源没有可见说明",
    "问题",
    await snap("16-input"),
  );
  record(
    "写入触发值 · 目标",
    "改为状态/有货",
    "选中 " + (await select("目标变量", "stock")),
  );
  await kind("set");
  record(
    "动作类型 · 设置变量",
    "选择设置变量",
    "可选赋值类型 " + (await opts("赋值类型")),
  );
  const values = [];
  for (const [type, varId, v] of [
    ["number", "price", "42.5"],
    ["string", "email", "收货"],
    ["boolean", "stock", "true"],
    ["color", "red", "AAbbcc"],
  ]) {
    const typename = await select("赋值类型", type);
    values.push(typename);
    const n = await select("目标变量", varId);
    record(
      "目标变量 · " + typename,
      "切至" + typename + "并选第二个变量",
      "选中 " + n + "，候选 " + (await opts("目标变量")),
    );
    const data =
      type === "boolean"
        ? await select("值", v)
        : await edit(type === "color" ? "赋值 HEX" : "值", v);
    record("赋值 · " + typename, "填入或选择 " + v, "读回 " + data);
  }
  record(
    "赋值类型",
    "轮换全部四类",
    "依次出现 " + values.join(" → ") + " 对应的变量候选",
  );
  await b("编辑赋值颜色").click();
  await p.locator(".color-popover").waitFor();
  record(
    "赋值色块",
    "点击赋值色块",
    "打开 " + (await p.locator(".color-popover").getAttribute("aria-label")),
    "通过",
    await snap("17-set-color", p),
  );
  await b("关闭颜色选择器").click();
  await b("添加动作").click();
  await tick();
  const seq = () =>
    panel
      .locator(".prototype-action-type select")
      .evaluateAll((nodes) =>
        nodes.map((e) => e.selectedOptions[0].textContent).join(" → "),
      );
  record(
    "动作顺序边界",
    "新建第二动作，检查首行上移和末行下移",
    "首行上移禁用 " +
      (await b("上移动作").first().isDisabled()) +
      "，最后一行下移禁用 " +
      (await b("下移动作").last().isDisabled()),
    "禁用",
  );
  await b("上移动作").last().click();
  await tick();
  record(
    "上移动作",
    "点第二行上移",
    "执行顺序 " + (await seq()) + "，焦点 " + (await focus()),
  );
  await b("下移动作").first().click();
  await tick();
  record(
    "下移动作",
    "点第一行下移",
    "执行顺序 " + (await seq()) + "，焦点 " + (await focus()),
    "通过",
    await snap("18-reorder"),
  );
  await b("删除动作").last().click();
  await tick();
  record(
    "删除动作",
    "删除末行",
    "剩余 " + (await seq()) + "，焦点 " + (await focus()),
  );
  await b("撤销").click();
  record("撤销动作删除", "点工具栏撤销", "恢复 " + (await seq()));
};

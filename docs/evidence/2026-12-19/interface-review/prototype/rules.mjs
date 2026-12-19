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
  await pick("Guard");
  const check = f("需要联网"),
    trig = "触发方式",
    delay = "延迟毫秒",
    v = "条件变量",
    test = "比较方式",
    count = () => panel.locator(".prototype-action").count();
  const kinds = [];
  for (const k of ["hover", "click", "delay"])
    kinds.push(await select(trig, k));
  record(
    trig,
    "切至悬停、点击、延迟",
    "依次回显 " +
      kinds.join(" → ") +
      "；延迟初值 " +
      (await f(delay).inputValue()) +
      " ms",
  );
  const values = [];
  for (const n of ["-1", "1.5", "60001", "0", "60000"])
    values.push(await edit(delay, n));
  record(
    delay,
    "输入 −1、1.5、60001、0、60000",
    "读回 " +
      values.join("、") +
      "。非法值没有原因提示，输入框未提示整数及范围",
    "问题",
    await snap("20-delay"),
  );
  await select(trig, "click");
  await select(trig, "delay");
  record(
    "延迟参数记忆",
    "设为 60000，切点击再切延迟",
    "恢复 " + (await f(delay).inputValue()) + " ms，先前设置丢失",
    "问题",
  );
  await select(trig, "click");
  await check.click();
  await tick();
  record(
    "需要联网",
    "有离线动作时取消勾选",
    "勾选状态 " +
      (await check.isChecked()) +
      "，内联提示 " +
      (await panel.locator(".prototype-confirm span").innerText()) +
      "，焦点 " +
      (await panel.locator(".prototype-confirm button:focus").innerText()),
    "通过",
    await snap("21-confirm"),
  );
  await panel.getByRole("button", { name: "取消", exact: true }).click();
  record(
    "取消",
    "点内联取消",
    "保留 " + (await count()) + " 个动作，焦点 " + (await focus()),
  );
  await check.press("Space");
  await p.keyboard.press("Escape");
  record(
    "Esc 取消",
    "按空格取消勾选，在确认区按 Esc",
    "保留 " + (await count()) + " 个动作，焦点 " + (await focus()),
  );
  await check.click();
  await b("确认删除").click();
  record(
    "确认删除",
    "确认移除最后一个条件",
    "联网勾选 " +
      (await check.isChecked()) +
      "，剩 " +
      (await count()) +
      " 个动作，焦点 " +
      (await focus()),
  );
  await b("撤销").click();
  record(
    "撤销条件删除",
    "单次撤销",
    "联网恢复 " +
      (await check.isChecked()) +
      "，动作数 " +
      (await count()) +
      "，备用目标 " +
      (await f("动作目标").last().inputValue()),
  );
  await check.click();
  await b("确认删除").click();
  await b("删除动作").click();
  await select(v, "ready");
  record(
    "变量条件",
    "选已登录",
    "显示 " +
      (await options(test)).map((e) => e[1]).join("、") +
      "，分支 " +
      (await panel
        .locator(".prototype-sequence")
        .evaluateAll((es) =>
          es.map((e) => e.getAttribute("aria-label")).join(" / "),
        )),
  );
  record("条件值 · 布尔", "改为假", "读回 " + (await select("值", "false")));
  await select(v, "count");
  const ops = [];
  for (const k of ["greater", "less", "different", "equals"])
    ops.push(await select(test, k));
  record(
    "比较方式",
    "选择库存后，切换四种数值比较",
    "依次回显 " + ops.join(" → "),
  );
  const num = [];
  for (const [n, k] of [
    [-3.25, "Enter"],
    [7, "Escape"],
    ["", "Enter"],
    [17, "Enter"],
  ])
    num.push(await edit("值", n, k));
  record(
    "条件值 · 数值",
    "输入负小数、Esc 放弃、清空、填 17",
    "分别读回 " + num.join("、"),
  );
  await select(v, "tag");
  record(
    "条件值 · 文本",
    "输入「华东」并回车",
    "读回 " + (await edit("值", "华东")),
  );
  await check.click();
  await b("添加动作").click();
  await b("添加否则动作").click();
  await tick();
  record(
    "添加否则动作",
    "同时设置变量与联网时，单击否则加号",
    "分支共 " +
      (await count()) +
      " 个动作，焦点 " +
      (await focus()) +
      "，未直示离线与变量不匹配是否共用备用动作",
    "部分",
    await snap("22-else"),
  );
  const sets = panel.locator(".prototype-sequence");
  record(
    "两分支的同名控件",
    "分别检查两个动作行的目标、类型与删除按钮可访问名称",
    "动作类型 " +
      (await f("动作类型").count()) +
      " 个、动作目标 " +
      (await f("动作目标").count()) +
      " 个、删除动作 " +
      (await b("删除动作").count()) +
      " 个，需依靠分支上下文判断",
    "部分",
  );
  await check.click();
  await select(v, "");
  await panel.getByRole("button", { name: "确认删除" }).click();
  await b("添加交互").click();
  await tick();
  record(
    "添加交互",
    "主规则为点击时，再加一条交互",
    "直接选中 " +
      (await f("交互 2 触发方式").inputValue()) +
      "，写入 " +
      (await f("交互 2 动作类型").inputValue()) +
      "，目标 " +
      (await f("交互 2 动作目标").inputValue()) +
      "。未等用户选择即生成另一条真实导航",
    "问题",
    await snap("23-extra"),
  );
  record(
    "交互 2 触发方式",
    "改为延迟",
    "回显 " + (await select("交互 2 触发方式", "delay")),
  );
  record(
    "交互 2 延迟",
    "输入 650 回车",
    "读回 " + (await edit("交互 2 延迟毫秒", 650)),
  );
  record(
    "交互 2 条件变量",
    "选择库存",
    "读回 " + (await select("交互 2 条件变量", "count")),
  );
  record(
    "交互 2 比较方式",
    "改为大于",
    "读回 " + (await select("交互 2 比较方式", "greater")),
  );
  record("交互 2 条件值", "输入 18 并提交", "读回 " + (await edit("值", 18)));
  await f("交互 2 需要联网").click();
  record(
    "交互 2 需要联网",
    "点击勾选",
    "第二条 " +
      (await f("交互 2 需要联网").isChecked()) +
      "，第一条 " +
      (await f("需要联网").isChecked()),
  );
  await f("交互 2 重置目标滚动位置").click();
  record(
    "交互 2 重置目标滚动位置",
    "点复选框",
    "读回 checked=" + (await f("交互 2 重置目标滚动位置").isChecked()),
  );
  await select("交互 2 动作目标", "Detail");
  await b("交互 2 定位目标画板").click();
  await p.locator(".editor-canvas [data-node-id=Detail].selected").waitFor();
  record(
    "交互 2 定位目标画板",
    "点 Detail 右侧定位",
    "确认 Detail 被选中，返回连线来源入口可见 " +
      (await b("返回连线来源").isVisible()),
  );
  await b("返回连线来源").click();
  await tick();
  record(
    "交互 2 动作类型",
    "将默认跳转换为打开浮层",
    "读回 " + (await select("交互 2 动作类型", "overlay")),
  );
  record(
    "交互 2 动作目标",
    "选确认画板",
    "读回 " + (await select("交互 2 动作目标", "Sheet")),
  );
  record(
    "交互 2 浮层位置",
    "改到底部",
    "读回 " + (await select("交互 2 浮层位置", "bottom")),
  );
  record(
    "交互 2 转场",
    "选择移入",
    "读回 " + (await select("交互 2 转场动画", "move-in")),
  );
  record(
    "交互 2 方向",
    "改为向下",
    "读回 " + (await select("交互 2 转场方向", "bottom")),
  );
  record(
    "交互 2 时长",
    "改为 400 ms",
    "读回 " + (await edit("交互 2 转场时长毫秒", 400)),
  );
  record(
    "交互 2 缓动",
    "切换线性",
    "读回 " + (await select("交互 2 缓动曲线", "linear")),
  );
  await b("添加交互 2 动作").click();
  record(
    "交互 2 添加动作",
    "点条件成立的加号",
    "附加规则动作数 " + (await f("交互 2 动作类型").count()),
  );
  await b("交互 2 上移动作").last().click();
  record(
    "交互 2 上移",
    "点第二行动作上移",
    "首行变为 " + (await f("交互 2 动作类型").first().inputValue()),
  );
  await b("交互 2 下移动作").first().click();
  record(
    "交互 2 下移",
    "点第一行下移",
    "首行变为 " + (await f("交互 2 动作类型").first().inputValue()),
  );
  await b("删除交互 2 动作").last().click();
  record(
    "交互 2 删除动作",
    "点第二行减号",
    "附加规则动作数 " + (await f("交互 2 动作类型").count()),
  );
  await b("交互 2 添加否则动作").click();
  await tick();
  record(
    "交互 2 添加否则动作",
    "点否则加号",
    "附加规则动作数 " +
      (await f("交互 2 动作类型").count()) +
      "。面板总高度 " +
      (await panel.evaluate((e) => e.scrollHeight)) +
      " px，当前规则没有折叠入口",
    "问题",
    await snap("24-deep"),
  );
  await p.getByTitle("已保存到此浏览器", { exact: true }).waitFor();
  await p.reload();
  await pick("Guard");
  await b("原型").click();
  record(
    "保存后重开",
    "等待本地保存，刷新并重选 Guard",
    "附加规则 " +
      (await f("交互 2 延迟毫秒").inputValue()) +
      " ms，位置 " +
      (await f("交互 2 浮层位置").inputValue()) +
      "，时长 " +
      (await f("交互 2 转场时长毫秒").inputValue()) +
      " ms",
  );
  await b("删除交互 2").click();
  await tick();
  record(
    "删除交互",
    "删除含两个分支的附加交互",
    "无需确认直接移除，剩 " +
      (await panel.locator(".prototype-rule").count()) +
      " 条，焦点 " +
      (await focus()) +
      "。与仅移除备用动作时的确认要求不同",
    "问题",
  );
  await b("撤销").click();
  record(
    "撤销删除交互",
    "单次撤销",
    "恢复附加动作数 " + (await f("交互 2 动作类型").count()),
  );
};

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
  const wire = (id) => p.locator('[data-design-id="' + id + '"]').first();
  await pick("Next");
  record(
    "其他图层报错",
    "选普通按钮 Next 并翻到末尾",
    "底部出现别层的错误「" +
      (await panel.locator(".prototype-panel > p").first().innerText()) +
      "」，没有点击定位入口，易与当前层混淆",
    "问题",
    await snap("40-unrelated"),
  );
  await pick("Dangling");
  const missing = await f("动作目标").evaluate(
    (e) => e.selectedOptions[0].textContent,
  );
  record(
    "目标失效",
    "选包含悬空目标的 Dangling",
    "目标框 " +
      missing +
      "，定位按钮禁用 " +
      (await b("定位目标画板").isDisabled()),
    "通过",
    await snap("41-missing"),
  );
  await select("动作目标", "Detail");
  record(
    "修复目标",
    "改选详情页",
    "当前错误数 " + (await panel.locator(".prototype-panel > p").count()),
  );
  await pick("Limit");
  await b("添加动作").click();
  await tick();
  const total = await f("动作类型").count();
  record(
    "单分支动作上限",
    "63 个动作时再添加一次",
    "现有 " +
      total +
      " 个，添加按钮禁用 " +
      (await b("添加动作").isDisabled()) +
      "，滚动高度 " +
      (await panel.evaluate((el) => el.scrollHeight)) +
      " px。无序号与收起入口",
    "问题",
    await snap("42-64-actions"),
  );
  await b("删除动作").last().click();
  record(
    "从上限恢复",
    "删除末行",
    "动作数 " +
      (await f("动作类型").count()) +
      "，加号重新启用 " +
      (await b("添加动作").isEnabled()),
  );
  await pick("Next");
  for (let i = 0; i < 16; i++) await b("添加交互").click();
  await tick();
  const triggers = await panel
    .locator(".prototype-trigger")
    .evaluateAll((es) => es.map((e) => e.value));
  record(
    "附加交互上限",
    "空按钮连续点 16 次添加交互",
    "触发器 " +
      triggers.length +
      " 个，其中 " +
      triggers.filter((v) => v === "hover").length +
      " 个悬停，添加禁用 " +
      (await b("添加交互").isDisabled()) +
      "，滚动高度 " +
      (await panel.evaluate((el) => el.scrollHeight)) +
      " px。没有重复提示",
    "问题",
    await snap("43-17-rules"),
  );
  await b("删除交互 2").click();
  await tick();
  record(
    "触发器上限后删除",
    "删除第一条附加交互",
    "新增恢复 " +
      (await b("添加交互").isEnabled()) +
      "，焦点 " +
      (await focus()),
  );
  await pick("Guard");
  await b("预览").click();
  await wire("Guard").waitFor();
  await wire("Guard").click();
  await wire("Detail").waitFor();
  record(
    "联网分支预览",
    "选 Guard，打开预览并点击该控件",
    "详情画板 Detail 可见 " + (await wire("Detail").isVisible()),
    "通过",
    await snap("44-online", p),
  );
  await b("关闭预览").click();
  await p.context().setOffline(true);
  await b("预览").click();
  await wire("Guard").click();
  await p.getByRole("dialog", { name: "Sheet", exact: true }).waitFor();
  record(
    "离线分支预览",
    "浏览器网络模拟离线，重新预览并点同一控件",
    "浮层 Sheet 可见 " + (await wire("Sheet").isVisible()),
    "通过",
    await snap("45-offline", p),
  );
  await p.keyboard.press("Escape");
  await tick();
  record(
    "Esc 关闭浮层",
    "播放中按 Esc",
    "浮层数 " +
      (await wire("Sheet").count()) +
      "，预览关闭入口数 " +
      (await b("关闭预览").count()),
  );
  await p.context().setOffline(false);
  await b("关闭预览").click();
  await pick("Progress");
  await b("添加动作").click();
  await select("动作目标", "Detail");
  await b("预览").click();
  await wire("Progress").waitFor();
  const progress = await wire("Progress").evaluate((e) => [
    e.getAttribute("role"),
    e.tabIndex,
    e.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow"),
  ]);
  await wire("Progress").click();
  await tick();
  record(
    "进度控件点击预览",
    "添加值变化时跳转到 Detail，预览中点进度条",
    "控件外层角色、Tab 顺序、进度值为 " +
      JSON.stringify(progress) +
      "，Detail 出现 " +
      (await wire("Detail").isVisible()) +
      "。仅核对点击结果，不外推自动变化",
    "部分",
    await snap("46-progress", p),
  );
  await b("关闭预览").click();
  await pick("Actions");
  await b("添加动作").click();
  await select("动作类型", "control");
  await select("动作目标", "Progress");
  await edit("值", "0.75");
  await b("预览").click();
  await wire("Progress").waitFor();
  const v = () =>
    wire("Progress")
      .locator("[role=progressbar]")
      .getAttribute("aria-valuenow");
  const before = await v();
  await wire("Actions").click();
  await p.waitForTimeout(300);
  const nav = await wire("Detail").isVisible();
  const after = nav ? "已切页" : await v();
  record(
    "进度值变化联动",
    "保持进度条「值变化时 → 详情」规则。让另一控件将进度从 0.5 改为 0.75，预览并点击该控件",
    "进度条 aria-valuenow 从 " +
      before +
      " 到 " +
      after +
      "，进入详情 " +
      nav +
      "。面板未说明哪些更新能触发值变化",
    nav ? "通过" : "问题",
    await snap("47-progress-change", p),
  );
  await b("关闭预览").click();
};

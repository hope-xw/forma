export default async ({
  page,
  panel,
  pick,
  b,
  click,
  by,
  dlg,
  f,
  note,
  shot,
  value,
  pressed,
}) => {
  const g = "文字详情";
  await page.setViewportSize({ width: 1180, height: 480 });
  await pick("text");
  await click("更多文字样式设置");
  const d = dlg(g);
  await d.waitFor();
  note(
    g,
    "浮层边界",
    "480px 短窗打开",
    JSON.stringify(await d.boundingBox()) +
      "，" +
      (await f("最大行数截断").getAttribute("aria-description")),
    (await d.innerText()).includes("不限") &&
      (await d.boundingBox()).height <= 480
      ? "通过"
      : "问题",
    await shot("type-details", d),
  );
  for (const name of [
    "AA",
    "aa",
    "Aa",
    "原样",
    "垂直居中",
    "底部对齐",
    "顶部对齐",
    "自动宽度",
    "自动高度",
    "固定尺寸",
  ])
    await pressed(g, name, d);
  await value(g, "最大行数截断", "3");
  await value(g, "最大行数截断", "101", "100");
  await value(g, "最大行数截断", "-1", "0");
  await by(d, "关闭文字详情").focus();
  await page.keyboard.press("Escape");
  const focus = await b("更多文字样式设置").evaluate(
    (el) => el === document.activeElement,
  );
  note(
    g,
    "焦点",
    "按 Esc 关闭",
    "弹层可见 " + (await d.isVisible()) + "，焦点返回 " + focus,
    focus ? "通过" : "问题",
  );
  await click("更多文字样式设置");
  await by(d, "关闭文字详情").click();
  note(g, "关闭按钮", "点击 ×", "弹层可见 " + (await d.isVisible()));
  await pick("nested-normal");
  await click("更多文字样式设置");
  note(
    g,
    "内部图层",
    "选择受保护文字再打开详情",
    "自动宽度禁用 " + (await by(d, "自动宽度").isDisabled()),
    "禁用",
  );
};

export default async ({ pick, b, f, panel, click, open, shot, note, page }) => {
  const g = "文字输入";
  await pick("text");
  const size = f("字号");
  await size.fill("12/0");
  await size.press("Enter");
  note(
    g,
    "非法算式",
    "输入 12/0 后 Enter",
    "aria-invalid=" +
      (await size.getAttribute("aria-invalid")) +
      "，焦点 " +
      (await size.evaluate((e) => e === document.activeElement)),
    "通过",
    await shot("invalid", size.locator("..")),
  );
  await size.press("Escape");
  note(g, "非法算式取消", "Esc", "回到 " + (await size.inputValue()));
  await size.press("Shift+ArrowUp");
  const first = await size.inputValue();
  await size.press("Escape");
  note(
    g,
    "快捷步进",
    "Shift+↑ 后 Esc",
    "显示 " + first + "，Esc 后 " + (await size.inputValue()),
    first === "26" && (await size.inputValue()) === first ? "通过" : "问题",
  );
  await click("撤销");
  note(g, "快捷步进撤销", "点击撤销", "字号 " + (await size.inputValue()));
  const adv = await open("高级字体设置");
  const raw = f("OpenType 特性");
  await raw.fill("liga=1");
  await raw.press("Enter");
  await page.waitForTimeout(180);
  const message = await raw.getAttribute("aria-description");
  note(
    g,
    "OpenType",
    "输入 liga=1",
    "字段「" + (await raw.inputValue()) + "」；提示 " + message,
    (await raw.getAttribute("aria-invalid")) === "true" &&
      message?.includes("四位标签")
      ? "通过"
      : "问题",
    await shot("invalid-feature", adv),
  );
  await pick("text", "rich-text");
  const text = await open("文本内容");
  note(
    g,
    "混选",
    "选中普通、局部富文本",
    "占位 " + (await f("文本内容").getAttribute("placeholder")),
    (await f("文本内容").getAttribute("placeholder")) === "多值"
      ? "通过"
      : "问题",
    await shot("mixed-text", text),
  );
  await f("文本内容").fill("放弃改动");
  await f("文本内容").press("Escape");
  note(
    g,
    "混合文本",
    "输入后 Esc",
    "占位 " + (await f("文本内容").getAttribute("placeholder")),
  );
  await pick("text");
  await click("切换图层锁定");
  for (const n of ["文字转轮廓", "导入字体", "更多文字样式设置", "斜体"])
    note(
      g,
      n,
      "锁定文字图层后查看按钮",
      "disabled=" + (await b(n).isDisabled()),
      (await b(n).isDisabled()) ? "禁用" : "问题",
    );
};

export default async ({
  page,
  panel,
  pick,
  open,
  shot,
  f,
  b,
  click,
  note,
  value,
  pressed,
}) => {
  const g = "文字";
  await pick("text");
  const txt = b("更多文字样式设置").locator("xpath=ancestor::section[1]");
  await value(g, "字体", "Georgia, serif");
  note(
    g,
    "文件字体",
    "手输 Georgia, serif 后检查下拉框",
    "字体 Georgia, serif，文件字体来源 " +
      (await f("文件字体").locator("option:checked").textContent()),
    (await f("文件字体").locator("option:checked").textContent()) ===
      "自定义字体"
      ? "通过"
      : "问题",
    await shot("font-family", txt),
  );
  await f("文件字体").selectOption("");
  await value(g, "字重", "600");
  await value(g, "字号", "12+6", "18");
  await value(g, "行高", "32");
  await value(g, "字距", "-1.2");
  await value(g, "字距", "25", "-1.2", "Escape");
  for (const [name, v] of [
    ["字号", 501],
    ["字距", -51],
    ["字重", 901],
    ["行高", 0],
  ]) {
    const old = await f(name).inputValue();
    await f(name).fill(String(v));
    await f(name).press("Enter");
    const now = await f(name).inputValue(),
      invalid = await f(name).getAttribute("aria-invalid");
    note(
      g,
      name,
      "超界输入 " + v + " 并按 Enter",
      old + " → " + now + "；aria-invalid=" + String(invalid),
      invalid === "true" ||
        now === { 字号: "500", 字距: "-50", 字重: "900", 行高: "1" }[name]
        ? "通过"
        : "问题",
    );
    await f(name).press("Escape");
  }
  for (const n of [
    "文字居中",
    "文字右对齐",
    "文字两端对齐",
    "文字左对齐",
    "斜体",
    "下划线",
    "删除线",
  ])
    await pressed(g, n);
  for (let i = 1; i <= 4; i++) {
    await click("切换大小写");
    note(
      g,
      "切换大小写",
      "第 " + i + " 次点击",
      "按钮 " + (await b("切换大小写").innerText()),
    );
  }
  await open("高级字体设置");
  await value(g, "可变字体轴", '"wght" 650');
  await value(g, "OpenType 特性", '"liga" 1');
  await open("文本内容");
  await value(
    g,
    "文本内容",
    "Forma\n说明",
    "Forma\n说明",
    "ControlOrMeta+Enter",
  );
  await value(g, "文本内容", "未保存", "Forma\n说明", "Escape");
  await click("撤销");
  note(g, "文本内容", "撤销多行输入", await f("文本内容").inputValue());
  await pick("button");
  await value(g, "字号", "22");
  note(
    g,
    "按钮文字",
    "切到按钮",
    "可编辑字号；转轮廓入口数量 " + (await b("文字转轮廓").count()),
    "通过",
  );
  await pick("rich-text");
  await open("文本内容");
  const spans = () =>
    page.locator('[data-node-id="rich-text"] > span > span').allInnerTexts();
  const old = await spans();
  await value(g, "文本内容", "套餐 ¥199", "套餐 ¥199", "ControlOrMeta+Enter");
  const next = await spans();
  note(
    g,
    "局部富文本",
    "右栏插入 1 后比对画布分段",
    JSON.stringify(old) + " → " + JSON.stringify(next),
    old.length === 2 && next.length === 2 && next[1] === "¥199"
      ? "通过"
      : "问题",
    await shot("rich-text", f("文本内容").locator("..")),
  );
  await click("撤销");
  note(g, "局部富文本", "撤销，检查分段", JSON.stringify(await spans()));
};

export default async ({ pick, click, b, panel, f, shot, note, select }) => {
  const g = "图像工作台",
    prompt = f("AI 生图或换背景提示词"),
    box = panel.locator(".wave-image-studio");
  await pick("rectangle");
  await click("AI 生图到当前图层");
  await box.waitFor();
  for (const name of ["AI 生图", "换背景", "去背抠图"]) {
    note(
      g,
      name,
      "无图像且未接云端，检查禁用状态",
      "disabled=" + (await b(name).isDisabled()),
      "禁用",
    );
  }
  for (const ratio of ["16:9", "9:16", "4:3", "1:1"])
    await select(g, "生图纵横比", ratio);
  await prompt.fill("日落的港口");
  await prompt.press("Enter");
  note(
    g,
    "输入",
    "离线输入描述后按 Enter",
    await box.innerText(),
    (await prompt.inputValue()) === "日落的港口" &&
      (await b("AI 生图").isDisabled())
      ? "通过"
      : "问题",
    await shot("studio-empty", box),
  );
  await pick("image");
  for (const n of ["AI 生图", "换背景", "去背抠图"])
    note(
      g,
      n,
      "切到带图层，未配生图服务",
      "disabled=" + (await b(n).isDisabled()),
      (await b(n).isDisabled()) ? "禁用" : "通过",
    );
  note(
    g,
    "提示词切层",
    "从空矩形切到有图像的矩形",
    "提示词 " + ((await prompt.inputValue()) || "已清空"),
    (await prompt.inputValue()) === "" ? "通过" : "问题",
    await shot("studio-image", box),
  );
  note(
    g,
    "真实模型",
    "未调用云端生图、换背景、网络抠图服务或设置面板",
    "仅核对本地 UI 和禁用状态",
    "未测",
  );
};

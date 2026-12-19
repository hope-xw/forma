export default async ({
  pick,
  click,
  b,
  panel,
  f,
  page,
  shot,
  note,
  value,
  open,
  select,
}) => {
  const g = "图像填充",
    box = panel.locator(".image-inspector"),
    rot = b("图像顺时针旋转 90°");
  await pick("image");
  for (const mode of ["contain", "fill", "tile"])
    await select(g, "图像适配", mode);
  note(
    g,
    "平铺",
    "选择平铺后检查裁切按钮",
    "画布裁切按钮数量 " + (await b("在画布裁切").count()),
    "禁用",
  );
  for (const v of [0.1, 8, 0.5]) await value(g, "图块倍率", v);
  await select(g, "图像适配", "cover");
  await value(g, "水平焦点", 75);
  await value(g, "垂直焦点", 0);
  await value(g, "裁切倍率", 2.2);
  await value(g, "裁切倍率", 8.1, 2.2);
  await select(g, "图像适配", "tile");
  note(
    g,
    "平铺倍率",
    "切换回平铺",
    "图块倍率 " + (await f("图块倍率").inputValue()),
  );
  await select(g, "图像适配", "cover");
  await click("在画布裁切");
  const crop = f("画布裁切");
  await crop.waitFor();
  note(
    g,
    "画布裁切",
    "切换回填充，进入裁切",
    "倍率 " +
      (await f("裁切倍率").inputValue()) +
      "，手柄 " +
      (await crop.locator("[data-crop-handle]").count()),
  );
  for (const [key, name] of [
    ["ArrowRight", "水平焦点"],
    ["Shift+ArrowDown", "垂直焦点"],
    ["=", "裁切倍率"],
    ["-", "裁切倍率"],
  ]) {
    const old = await f(name).inputValue();
    await crop.press(key);
    note(
      g,
      "画布裁切",
      key,
      name + " " + old + " → " + (await f(name).inputValue()),
    );
  }
  await crop.press("Enter");
  note(
    g,
    "画布裁切",
    "Enter 完成",
    "画布裁切是否可见 " + (await crop.isVisible()),
  );
  await page.setViewportSize({ width: 1280, height: 920 });
  for (let i = 1; i <= 5; i++) {
    await rot.click();
    note(
      g,
      "图像旋转",
      "连续第 " + i + " 次旋转",
      "按钮 " + (await rot.innerText()),
    );
  }
  await open("图像调色");
  for (const [n, v] of [
    ["图像不透明度", 64],
    ["亮度", 150],
    ["对比度", 200],
    ["饱和度", 60],
  ])
    await value("图像调色", n, v);
  await value("图像调色", "亮度", 75, 150, "Escape");
  await click("高级调色");
  for (const name of ["曝光", "色温", "色调", "高光", "阴影"]) {
    const el = box.getByLabel(name, { exact: true });
    await el.press("End");
    const max = await el.inputValue();
    await el.press("Home");
    const min = await el.inputValue();
    await el.press("ArrowRight");
    const n = await el.inputValue();
    await click("撤销");
    note(
      "图像调色",
      name,
      "End、Home、右键、撤销",
      [max, min, n, await el.inputValue()].join(" → "),
    );
  }
  const values = async () =>
    [
      await rot.innerText(),
      await f("图像不透明度").inputValue(),
      await f("亮度").inputValue(),
      await f("曝光").inputValue(),
    ].join(" / ");
  const old = await values();
  const shot1 = await shot("image-before", box);
  note(
    "图像调色",
    "旋转和不透明度",
    "检查重置前的角度、透明度、亮度、曝光",
    old,
    "通过",
    shot1,
  );
  await click("重置图像调色");
  const now = await values();
  note(
    "图像调色",
    "调色重置",
    "点重置，复查角度、透明度、亮度、曝光",
    old + " → " + now,
    now === "90° / 64 / 100 / 0" ? "通过" : "问题",
    await shot("image-reset", box),
  );
  await click("撤销");
  note(
    "图像调色",
    "重置撤销",
    "撤销一次",
    await values(),
    (await values()) === old ? "通过" : "问题",
  );
  await click("移除图像");
  note(
    g,
    "移除",
    "点垃圾桶",
    "图像适配可见 " + (await f("图像适配").isVisible()),
  );
  await click("撤销");
  note(g, "移除撤销", "撤销一次", await f("图像适配").inputValue());
  const choose = page.waitForEvent("filechooser");
  await click("选择图像");
  await (await choose).setFiles("scripts/fixtures/p3-red.png");
  await page.waitForTimeout(250);
  note(
    g,
    "换图",
    "通过图片选择器重选 p3-red.png",
    "倍率 " +
      (await f("裁切倍率").inputValue()) +
      "，焦点 " +
      (await f("水平焦点").inputValue()) +
      "，旋转 " +
      (await rot.innerText()),
    (await f("裁切倍率").inputValue()) === "1" &&
      (await f("水平焦点").inputValue()) === "50" &&
      (await rot.innerText()) === "0°"
      ? "通过"
      : "问题",
  );
};

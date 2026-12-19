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
  await pick("Variables");
  await select("条件变量", "blue");
  const pop = p.locator(".color-popover"),
    hex = () => f("条件 HEX").inputValue();
  const changes = [];
  for (const v of ["3344ff", "XYZ", "abc"])
    changes.push(await edit("条件 HEX", v));
  record(
    "条件内联 HEX",
    "输入 3344ff、无效 XYZ、短写 abc",
    "读回 " + changes.join(" → ") + "，无效项恢复旧值",
  );
  await b("编辑条件颜色").click();
  await pop.waitFor();
  await tick();
  const rect = await pop.boundingBox();
  record(
    "条件色块",
    "短窗点色块",
    "弹出 " +
      (await pop.getAttribute("aria-label")) +
      "，范围 " +
      [rect.x, rect.y, rect.width, rect.height].map(Math.round).join(" / ") +
      " px，焦点 " +
      (await focus()),
    "通过",
    await snap("30-color", p),
  );
  const head = pop.locator(".panel-heading"),
    box = await head.boundingBox();
  await p.mouse.move(box.x + 40, box.y + 10);
  await p.mouse.down();
  await p.mouse.move(550, 5, { steps: 5 });
  await p.mouse.up();
  await tick();
  const moved = await pop.boundingBox();
  record(
    "颜色面板标题栏",
    "抓住标题拖到窗口顶部",
    "左上角从 " +
      [rect.x, rect.y].join(",") +
      " 到 " +
      [moved.x, moved.y].join(",") +
      " px，标题仍可见",
  );
  const sv = f("饱和度与亮度", pop);
  await sv.click({ position: { x: 90, y: 60 } });
  const before = await hex();
  await sv.press("ArrowRight");
  await tick();
  record(
    "饱和度与亮度",
    "点击色板，再按右箭头",
    "HEX " +
      before +
      " → " +
      (await hex()) +
      "，当前 " +
      (await sv.getAttribute("aria-valuetext")),
  );
  const hue = f("色相", pop);
  await hue.press("End");
  const end = await hue.inputValue();
  await hue.press("Home");
  const start = await hue.inputValue();
  await hue.click({ position: { x: 65, y: 5 } });
  await tick();
  record(
    "色相",
    "按 End、Home，再点滑轨",
    "滑轨值 " +
      [end, start, await hue.inputValue()].join(" → ") +
      "，条件 HEX " +
      (await hex()),
  );
  const models = [];
  for (const n of ["RGB", "HSL", "HSB", "CSS", "HEX"]) {
    await select("颜色模型", n, pop);
    models.push(n + " " + (await f("颜色值", pop).inputValue()));
  }
  record("颜色模型", "轮换所有五种模型", "回显 " + models.join(" / "));
  const input = f("颜色值", pop);
  await input.fill("ZZZ");
  await input.press("Enter");
  await tick();
  const invalid = await input.getAttribute("aria-invalid");
  await input.fill("123456");
  await input.press("Enter");
  await tick();
  record(
    "颜色值",
    "先输 ZZZ，再输 123456 回车",
    "无效标记 " + invalid + "，修正后内联值 " + (await hex()),
  );
  const ratio = () => f("WCAG 对比度检查", pop).innerText();
  const contrast = await ratio();
  await b("对比度参照背景").click();
  await tick();
  record(
    "对比度参照背景",
    "点击 Aa 背景",
    "对比度读数由 " +
      contrast.replaceAll("\n", " ") +
      " 变为 " +
      (await ratio()).replaceAll("\n", " "),
  );
  const fileColors = pop.locator(".color-swatches button");
  const palette = await fileColors.evaluateAll((es) =>
    es.map((e) => e.getAttribute("title")),
  );
  await b("使用颜色 #000000").click();
  await tick();
  record(
    "文件颜色",
    "检查文件有品牌色和警示色，点黑色色样",
    "候选 " +
      palette.join("、") +
      "，黑色色样写回 " +
      (await hex()) +
      "。未列出已定义的警示色",
    "问题",
    await snap("31-palette", p),
  );
  record(
    "吸管",
    "核对浏览器能力，未采集屏幕像素",
    "按钮 disabled=" + (await b("吸管").isDisabled()) + "，未启动系统级取色",
    (await b("吸管").isDisabled()) ? "禁用" : "未测",
  );
  for (const n of ["颜色透明度", "颜色不透明度百分比"])
    record(
      n,
      "检查纯色变量是否可编辑透明度",
      "可见 " + (await f(n, pop).isVisible()) + "，纯色变量没有透明通道入口",
      "禁用",
    );
  await p.keyboard.press("Escape");
  await tick();
  record(
    "Esc 关闭颜色弹层",
    "改色后按 Esc",
    "弹层余 " +
      (await pop.count()) +
      " 个，焦点 " +
      (await focus()) +
      "，条件仍为 " +
      (await hex()) +
      "。Esc 只关闭弹层",
  );
  await b("编辑条件颜色").click();
  await b("关闭颜色选择器").click();
  await tick();
  record(
    "关闭颜色选择器",
    "重开后点右上角关闭按钮",
    "弹层余 " + (await pop.count()) + " 个，焦点 " + (await focus()),
  );
  await b("编辑条件颜色").click();
  await tick();
  const h = await panel
      .locator(".prototype-rule > .section-title")
      .boundingBox(),
    r = await pop.boundingBox();
  record(
    "短窗弹层遮挡",
    "点色块重开，核对左侧标签是否可见",
    "标题起点 x=" +
      h.x +
      "，弹层右缘 x=" +
      (r.x + r.width) +
      "，交互标题、触发方式等行的左侧被遮住",
    "问题",
    await snap("32-cover", p),
  );
  await panel
    .locator(".prototype-settings .section-title")
    .click({ position: { x: 200, y: 10 } });
  await tick();
  record(
    "颜色弹层外点击",
    "再次打开后点图层名",
    "弹层余 " + (await pop.count()) + " 个",
  );
  await b("撤销").click();
  await tick();
  record("撤销取色", "关闭取色器后点撤销", "条件色值恢复为 " + (await hex()));
};

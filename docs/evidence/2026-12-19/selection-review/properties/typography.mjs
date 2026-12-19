export const ids = [
  "text",
  "button",
  "rich-text",
  "title-normal",
  "title-hover",
  "nested-normal",
  "nested-hover",
  "multi-text",
  "multi-typography",
  "multi-protected",
];
export default async function ({
  id,
  doc,
  targets,
  page,
  app,
  panel,
  b,
  f,
  val,
  click,
  pick,
  enter,
  details,
  save,
  wait,
  note,
  shot,
}) {
  const child = targets.some((x) => x.startsWith("nested-"));
  const other = targets.includes("text") ? "title-hover" : "text";
  const dialog = page.getByRole("dialog", { name: "文字详情", exact: true });
  await page.setViewportSize({ width: 1180, height: 480 });
  await click("更多文字样式设置");
  const bounds = await dialog.boundingBox();
  const disabled = await b("自动宽度", dialog).isDisabled();
  note(
    "文字详情",
    "480 px 短窗打开并检查内部文字尺寸保护",
    { bounds, disabled },
    bounds.x >= 0 &&
      bounds.y >= 0 &&
      bounds.y + bounds.height <= 481 &&
      disabled === child
      ? child
        ? "禁用"
        : true
      : false,
  );
  const max = "最大行数截断";
  const initial = await val(max, dialog);
  await enter(max, 9, "Escape", dialog);
  const afterCancel = await val(max, dialog);
  await enter(max, 5, "Enter", dialog);
  const afterSubmit = await val(max, dialog);
  note(
    max,
    "输入 9 后 Esc，再输入 5 后 Enter",
    { initial, afterCancel, afterSubmit },
    afterCancel === initial && afterSubmit === "5",
  );
  await pick(other);
  note(
    "文字详情",
    "打开时切换至 " + other,
    { open: await dialog.isVisible() },
    !(await dialog.isVisible()),
  );
  await click("撤销");
  await pick(id);
  await click("更多文字样式设置");
  const afterUndo = await val(max, dialog);
  await b("关闭文字详情", dialog).focus();
  await page.keyboard.press("Escape");
  note(
    max,
    "撤销后返回原选区，Esc 关闭并归还焦点",
    { initial, afterUndo, closed: !(await dialog.isVisible()) },
    initial === afterUndo &&
      !(await dialog.isVisible()) &&
      (await b("更多文字样式设置").evaluate(
        (e) => e === document.activeElement,
      )),
  );
  await details("文本内容");
  const txt = "文本内容",
    old = await val(txt);
  await enter(txt, "丢弃", "Escape");
  note(
    txt,
    "输入后取消",
    { old, current: await val(txt) },
    old === (await val(txt)),
  );
  await enter(txt, "保留两行\n" + id, "");
  await pick(other);
  await details("文本内容");
  const file = await save();
  const changed = targets.map((s) => file.nodes.find((n) => n.id === s).text);
  const previousOther = doc.nodes.find((n) => n.id === other).text;
  const currentOther = file.nodes.find((n) => n.id === other).text;
  note(
    txt,
    "输入两行并切到 " + other + " 保存",
    { changed, currentOther, previousOther },
    changed.every((v) => v === "保留两行\n" + id) &&
      currentOther === previousOther,
  );
  await click("撤销");
  await pick(id);
  await details("文本内容");
  note(
    txt,
    "返回原层，核对一次撤销",
    { old, value: await val(txt) },
    old === (await val(txt)),
  );
  const advanced = await details("高级字体设置");
  for (const [field, invalid, valid] of [
    ["可变字体轴", '"wght" 430, "wght" 650', '"wght" 510'],
    ["OpenType 特性", "liga=1", '"liga" 1'],
  ]) {
    const orig = await val(field);
    await enter(field, invalid);
    const failed = (await f(field).getAttribute("aria-invalid")) === "true";
    await f(field).press("Escape");
    const cancel = await val(field);
    await enter(field, valid);
    const committed = await val(field);
    await click("撤销");
    const undo = await val(field);
    note(
      field,
      "拒绝非法值，Esc，提交合法表达式并撤销",
      { orig, failed, cancel, committed, undo },
      failed && orig === cancel && committed === valid && undo === orig,
      id === "multi-text" && field === "可变字体轴"
        ? await shot("type", advanced)
        : undefined,
    );
  }
  await click("切换图层锁定");
  const lock = await Promise.all(
    ["字体", "字号", "文本内容", "OpenType 特性", "文件字体"].map((n) =>
      f(n).isDisabled(),
    ),
  );
  note(
    "锁定",
    "锁定选区并核对字体、字号、内容、高级特性、文件字体",
    lock,
    lock.every(Boolean) ? "禁用" : false,
  );
  await click("撤销");
  const choose = page.waitForEvent("filechooser");
  await click("导入字体");
  await (await choose).setFiles("scripts/fixtures/roboto-flex/RobotoFlex.ttf");
  await f("文件字体")
    .locator("option:checked")
    .filter({ hasText: /Roboto/ })
    .waitFor({ state: "attached", timeout: 7000 });
  await page.setViewportSize({ width: 1280, height: 670 });
  const axes = await details(/^字体轴/);
  const names = await axes
    .locator("input[type=range]")
    .evaluateAll((items) => items.map((i) => i.getAttribute("aria-label")));
  for (const name of names) {
    const s = f(name);
    const from = await s.inputValue();
    await s.press(
      Number(from) >= Number(await s.getAttribute("max"))
        ? "ArrowLeft"
        : "ArrowRight",
    );
    const to = await s.inputValue();
    await click("撤销");
    const undo = await s.inputValue();
    note(
      name,
      "方向键修改一次并撤销",
      { from, to, undo },
      from !== to && undo === from,
    );
  }
  const weight = f("wght 滑块");
  const original = await weight.inputValue();
  await weight.scrollIntoViewIfNeeded();
  const r = await weight.boundingBox();
  await page.mouse.move(r.x + 0.28 * r.width, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + 0.79 * r.width, r.y + r.height / 2, { steps: 4 });
  await wait();
  const draft = await weight.inputValue();
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await wait();
  const result = await weight.inputValue();
  const stored = (await save()).nodes
    .filter((n) => targets.includes(n.id))
    .map((n) => n.style.fontVariationSettings ?? "");
  note(
    "字重轴",
    "拖动中按 Esc，松手保存",
    { original, draft, result, stored },
    original !== draft &&
      result === original &&
      stored.every((s) => !s.includes("wght")),
    id === "text" ? await shot("weight", axes) : undefined,
  );
  if (result !== original) await click("撤销");
  const features = await details(/^OpenType 字形/);
  for (const name of await features
    .locator("select")
    .evaluateAll((xs) => xs.map((x) => x.getAttribute("aria-label")))) {
    const initial = await val(name);
    await f(name).selectOption("1");
    const on = await val(name);
    await click("撤销");
    note(
      name,
      "启用特性，撤销一次",
      { initial, on, back: await val(name) },
      on === "1" && (await val(name)) === initial,
    );
  }
}

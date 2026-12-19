export const ids = [
  "control-button",
  "control-switch",
  "control-checkbox",
  "control-textfield",
  "control-slider",
  "control-stepper",
  "control-progress",
  "control-segmented",
  "multi-controls",
  "multi-values",
  "multi-heterogeneous",
];
export function setup(doc, id) {
  if (id === "multi-controls")
    doc.nodes.find((n) => n.id === "control-checkbox").control.value = false;
}
export default async function ({
  id,
  doc,
  targets,
  page,
  panel,
  b,
  f,
  val,
  click,
  pick,
  enter,
  details,
  save,
  note,
  shot,
}) {
  const area = panel.locator(".control-inspector");
  const a = "可访问名称",
    before = await val(a);
  const multi = targets.length > 1;
  if (multi)
    note(
      a,
      "检查多选占位符",
      { before, placeholder: await f(a).getAttribute("placeholder") },
      before === "" && (await f(a).getAttribute("placeholder")) === "多值",
    );
  await enter(a, "多".repeat(201));
  const blocked = await f(a).getAttribute("aria-invalid");
  await f(a).press("Escape");
  const restored = await val(a);
  await enter(a, "临时编辑");
  const added = await val(a);
  await click("撤销");
  note(
    a,
    "输入 201 字，取消后输入合法名称并撤销",
    { before, blocked, restored, added, undo: await val(a) },
    before === restored &&
      before === (await val(a)) &&
      blocked === "true" &&
      added === "临时编辑",
  );
  if (await f("禁用控件").count()) {
    const name = "禁用控件";
    await f(name).click();
    const current = await f(name).isChecked();
    await click("撤销");
    note(
      name,
      "勾选并撤销",
      { current, undo: await f(name).isChecked() },
      current && !(await f(name).isChecked()),
    );
  } else
    note(
      "禁用控件",
      "包含只读进度条时隐藏",
      { id },
      ["control-progress", "multi-heterogeneous"].includes(id),
    );
  if (["control-switch", "control-checkbox", "multi-controls"].includes(id)) {
    const name = id === "control-switch" ? "初始开启" : "初始选中";
    const read = () => f(name).evaluate((el) => [el.checked, el.indeterminate]);
    const original = await read();
    await f(name).press("Space");
    const current = await read();
    await click("撤销");
    const undo = await read();
    note(
      name,
      "空格切换，检查混合状态并撤销",
      { original, current, undo },
      original[1] === multi &&
        current[0] !== original[0] &&
        !current[1] &&
        String(undo) === String(original),
    );
  }
  if (id === "control-textfield") {
    const n = "初始文本";
    await enter(n, "待取消", "Escape");
    const cancel = await val(n);
    await enter(n, "");
    const empty = await val(n);
    await click("撤销");
    note(
      n,
      "取消后清空，Enter，再撤销",
      { cancel, empty, undo: await val(n) },
      cancel === "输入" && empty === "" && (await val(n)) === cancel,
    );
  }
  if (["control-stepper", "control-slider", "control-progress"].includes(id)) {
    const progress = id === "control-progress",
      n = progress ? "当前值" : "初始值";
    for (const [field, bad] of [
      [n, "101"],
      ["最小值", "6"],
      ["最大值", "4"],
      ...(progress ? [] : [["步长", "0"]]),
    ]) {
      const original = await val(field);
      await enter(field, bad);
      const invalid = await f(field).getAttribute("aria-invalid");
      await f(field).press("Escape");
      note(
        field,
        "输入 " + bad + "，核对越界拒绝并取消",
        { original, invalid, cancelled: await val(field) },
        invalid === "true" && (await val(field)) === original,
      );
    }
    if (!progress) await enter("步长", "5");
    await f(n).press("ArrowUp");
    const draft = await val(n);
    await f(n).press("Enter");
    const result = await save(),
      actual = result.nodes.find((x) => x.id === id).control;
    const expected = progress ? 6 : 10;
    note(
      n,
      "按方向上键，Enter 后保存，回读数值与步长",
      { draft, actual },
      Number(draft) === expected &&
        actual.value === expected &&
        (progress || actual.step === 5),
      id === "control-slider" ? await shot("increment", area) : undefined,
    );
    if (actual.value === expected) await click("撤销");
    else await f(n).press("Escape");
    if (!progress) await click("撤销");
  }
  if (id === "control-segmented") {
    await f("默认选项").selectOption("1");
    const options = await details(/^选项 ·/, area);
    const states = await Promise.all(
      ["上移选项 1", "下移选项 2", "移除选项 2"].map((n) =>
        b(n, area).isDisabled(),
      ),
    );
    note(
      "分段",
      "核对首项上移、末项下移、当前项删除",
      states,
      states.every(Boolean) ? "禁用" : false,
    );
    const first = await val("选项 1"),
      second = await val("选项 2");
    await enter("选项 1", second);
    const invalid = await f("选项 1").getAttribute("aria-invalid");
    await f("选项 1").press("Escape");
    note(
      "选项 1",
      "输入重复值再取消",
      { invalid, first, second },
      invalid === "true" && (await val("选项 1")) === first,
    );
    await click("上移选项 2", area);
    const moved = await val("默认选项");
    await click("撤销");
    note(
      "默认选项",
      "上移后默认项跟随，撤销",
      { moved, undo: await val("默认选项") },
      moved === "0" && (await val("默认选项")) === "1",
    );
    await click("添加选项", area);
    const focused = await f("选项 3").evaluate(
      (el) => document.activeElement === el,
    );
    await enter("选项 3", "晚上");
    await click("移除选项 3", area);
    const removed = !(await f("选项 3").count());
    await click("撤销");
    note(
      "选项 3",
      "新增、自动聚焦、改名为晚上、移除、撤销",
      { focused, removed, undo: await val("选项 3") },
      focused && removed && (await val("选项 3")) === "晚上",
      await shot("items", options),
    );
  }
  if (id === "multi-values" || id === "multi-heterogeneous") {
    const count = await area.locator("input:not([type=checkbox])").count();
    note("多类选区", "不显示不共享的初始值和选项", { count }, count === 1);
  }
  await click("切换图层锁定");
  const writable = await area
    .locator("input:enabled,button:enabled,select:enabled")
    .count();
  note(
    "图层锁定",
    "锁定选区检查全部控件输入、选择与按键",
    { writable },
    writable === 0 ? "禁用" : false,
  );
  await click("撤销");
  await enter(a, "提交" + id, "");
  await pick("rectangle");
  const data = await save();
  const labels = targets.map(
    (x) => data.nodes.find((n) => n.id === x).control.label,
  );
  note(
    a,
    "输入后直接切换至矩形，保存并核对原选区与矩形",
    {
      labels,
      rectangle: data.nodes.find((n) => n.id === "rectangle").control ?? null,
    },
    labels.every((v) => v === "提交" + id) &&
      !data.nodes.find((n) => n.id === "rectangle").control,
  );
  await click("撤销");
  await pick(id);
  note(
    a,
    "跨选区提交后撤销，再回选",
    { before, undo: await val(a) },
    (await val(a)) === before,
  );
}

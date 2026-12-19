export default async ({
  doc,
  pick,
  panel,
  f,
  open,
  note,
  value,
  click,
  shot,
}) => {
  const g = "控件",
    name = "可访问名称";
  const required = {
    switch: ["初始开启", "禁用控件"],
    checkbox: ["初始选中", "禁用控件"],
    textfield: ["初始文本", "禁用控件"],
    button: ["禁用控件"],
    slider: ["初始值", "步长", "最小值", "最大值", "禁用控件"],
    stepper: ["初始值", "步长", "最小值", "最大值", "禁用控件"],
    progress: ["当前值", "最小值", "最大值"],
    segmented: ["默认选项", "禁用控件"],
  };
  for (const n of doc.nodes.filter((n) => n.control)) {
    const k = n.control.kind,
      group = "控件 · " + k;
    await pick(n.id);
    const details = panel.locator(".control-inspector");
    await f(name).waitFor();
    const inputs = await details
      .locator("input:not([type=file]),select,textarea")
      .evaluateAll((els) =>
        els.map((e) => e.getAttribute("aria-label")).sort(),
      );
    const match = [name, ...required[k]].every((x) => inputs.includes(x));
    note(
      group,
      "专有字段",
      "单选，检查图层控件属性",
      "面板字段 " + inputs.join("、"),
      match ? "通过" : "问题",
      k === "segmented" ? await shot("controls", details) : undefined,
    );
    await value(group, name, "新名称 " + k);
    await value(group, name, "草稿", "新名称 " + k, "Escape");
    await click("撤销");
    const undo = await f(name).inputValue();
    note(
      group,
      name,
      "撤销上次改名",
      undo,
      undo === n.control.label ? "通过" : "问题",
    );
  }
  await pick("control-switch", "control-checkbox");
  await value(g, name, "批量控件");
  await click("撤销");
  note(
    g,
    "混选",
    "开关与复选框批量改名后撤销",
    "占位符 " + (await f(name).getAttribute("placeholder")),
  );
  await pick("control-textfield");
  const old = await f(name).inputValue();
  await f(name).fill("A".repeat(201));
  await f(name).press("Enter");
  const result = await f(name).inputValue();
  await panel.page().waitForTimeout(180);
  note(
    g,
    "名称长度",
    "输入 201 个字符并按 Enter",
    "字段长度 " +
      result.length +
      "，原值 " +
      old +
      "，提示 " +
      (await panel.locator(".control-error").allInnerTexts()).join(" "),
    result.length === 201 &&
      (await f(name).getAttribute("aria-invalid")) === "true"
      ? "通过"
      : "问题",
    await shot("control-limit", panel.locator(".control-inspector")),
  );
};

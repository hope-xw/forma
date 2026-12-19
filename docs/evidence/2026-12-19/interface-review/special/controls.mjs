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
  let seen = null;
  for (const n of doc.nodes.filter((n) => n.control)) {
    const k = n.control.kind,
      group = "控件 · " + k;
    await pick(n.id);
    const details = await open("更多属性");
    await f(name).waitFor();
    const inputs = await panel
      .locator("input:not([type=file]),select,textarea")
      .evaluateAll((els) =>
        els.map((e) => e.getAttribute("aria-label")).sort(),
      );
    const match = !seen || JSON.stringify(inputs) === JSON.stringify(seen);
    seen = inputs;
    note(
      group,
      "专有字段",
      "单选，展开更多属性",
      "图层数据含 " +
        Object.keys(n.control).join("、") +
        "。面板可编辑可访问名称，但未见其它对应字段的设计入口。" +
        (match ? "" : "字段与上组不同"),
      "问题",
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
  await open("更多属性");
  await value(g, name, "批量控件");
  await click("撤销");
  note(
    g,
    "混选",
    "开关与复选框批量改名后撤销",
    "占位符 " + (await f(name).getAttribute("placeholder")),
  );
  await pick("control-textfield");
  await open("更多属性");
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
      (await panel.page().locator(".forma-toast-message").allInnerTexts())
        .join(" ")
        .slice(0, 220),
    "问题",
    await shot(
      "control-limit",
      panel.page().locator(".forma-toast-error").first(),
    ),
  );
};

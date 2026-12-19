export default async function ({
  id,
  targets,
  doc,
  page,
  panel,
  f,
  b,
  val,
  click,
  pick,
  enter,
  details,
  save,
  note,
  shot,
}) {
  if (id === "empty") {
    const fields = ["X", "宽度", "高度", "字体", "可访问名称"];
    const counts = await Promise.all(fields.map((n) => f(n).count()));
    note(
      "页面",
      "不选图层，检查图层专有输入",
      Object.fromEntries(fields.map((n, i) => [n, counts[i]])),
      counts.every((v) => !v),
    );
    return;
  }
  const protectedLayer = targets.some(
    (target) => target === "locked" || target.startsWith("nested-"),
  );
  const flow =
    id.startsWith("control-") || ["grid-cell", "rich-text"].includes(id);
  const keys = [
    "X",
    "Y",
    "宽度",
    "高度",
    ...(id === "slice" ? [] : ["旋转角度"]),
  ];
  for (const n of keys) {
    const disabled = await f(n).isDisabled();
    const expected = protectedLayer || (flow && ["X", "Y"].includes(n));
    if (disabled || expected) {
      note(
        n,
        "核对锁定、内部层或自动布局的可编辑性",
        { disabled, expected },
        disabled && expected ? "禁用" : false,
      );
      continue;
    }
    const old = await val(n);
    await enter(n, "18/0");
    const invalid = (await f(n).getAttribute("aria-invalid")) === "true";
    await f(n).press("Escape");
    const restored = await val(n);
    note(
      n,
      "输入 18/0，Enter 后 Esc",
      { old, invalid, restored },
      invalid && restored === old,
    );
  }
  if (id !== "slice") {
    const limit = await details(/^尺寸范围/);
    for (const n of ["最小宽度", "最大宽度", "最小高度", "最大高度"]) {
      const disabled = await f(n).isDisabled();
      if (protectedLayer || disabled) {
        note(
          n,
          "展开尺寸范围，核对禁用",
          { disabled },
          disabled && protectedLayer ? "禁用" : false,
        );
        continue;
      }
      const old = await val(n);
      await enter(n, "0");
      const reason = await f(n).getAttribute("aria-description");
      await f(n).press("Escape");
      note(
        n,
        "输入零并取消",
        { old, reason, restored: await val(n) },
        !!reason && (await val(n)) === old,
      );
    }
    if (!protectedLayer) {
      await enter("最小宽度", 19);
      await enter("最大宽度", 18);
      const reason = await f("最大宽度").getAttribute("aria-description");
      const shotName =
        id === "multi-shape" ? await shot("conflict", limit) : undefined;
      await f("最大宽度").press("Escape");
      const min = await val("最小宽度");
      await click("撤销");
      await details(/^尺寸范围/);
      const undone = await val("最小宽度");
      note(
        "尺寸范围",
        "最小宽度 19，最大宽度 18 冲突后 Esc，撤销一次",
        { min, reason, undone },
        min === "19" && reason?.includes("19") && undone === "",
        shotName,
      );
    }
  }
  if (protectedLayer) return;
  const n = "宽度";
  const before = await val(n);
  await enter(n, 177, "");
  const other = targets.includes("rectangle") ? "image" : "rectangle";
  await pick(other);
  const next = await val(n);
  const actual = await save();
  const layers = targets.map(
    (s) => actual.nodes.find((x) => x.id === s)?.style.width,
  );
  const expectedOther = doc.nodes.find((x) => x.id === other).style.width;
  const writtenOther = actual.nodes.find((x) => x.id === other)?.style.width;
  note(
    n,
    "输入 177 后直接切至 " + other + "，保存并解析设计文件",
    { before, layers, next, writtenOther, expectedOther },
    layers.every((v) => Math.abs(v - 177) < 1e-5) &&
      writtenOther === expectedOther &&
      Number(next) === expectedOther,
  );
  await click("撤销");
  await pick(id);
  const reverted = await val(n);
  note(
    n,
    "切层后撤销一次并重新选择",
    { before, reverted },
    before === reverted,
  );
}

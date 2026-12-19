export default async ({
  pick,
  f,
  b,
  click,
  panel,
  page,
  value,
  shot,
  note,
}) => {
  for (const [id, n] of [
    ["star", "尖角数"],
    ["polygon", "边数"],
  ]) {
    await pick(id);
    const g = id === "star" ? "星形" : "多边形";
    await value(g, n, 7);
    const reject = async (field, attempted, old) => {
      const input = f(field);
      await input.fill(String(attempted));
      await input.press("Enter");
      const reason = await input.getAttribute("aria-description");
      const invalid = await input.getAttribute("aria-invalid");
      const shotName =
        attempted === 65
          ? await shot(id, panel.locator(".vector-properties"))
          : undefined;
      await input.press("Escape");
      note(
        g,
        field,
        "输入 " + attempted + "，按 Enter，Esc",
        reason + "，恢复为 " + (await input.inputValue()),
        reason?.includes("整数") &&
          invalid === "true" &&
          (await input.inputValue()) === String(old)
          ? "通过"
          : "问题",
        shotName,
      );
    };
    await reject(n, 2, 7);
    await value(g, n, 64);
    await reject(n, 65, 64);
    await click("撤销");
    note(g, "撤销", "撤销一次", "点数 " + (await f(n).inputValue()));
    if (id === "star") {
      await value(g, "内半径 %", 1);
      await value(g, "内半径 %", 99);
      await reject("内半径 %", 100, 99);
    }
    note(
      g,
      "边界输入",
      "输入超限值后检查",
      "恢复点数 " +
        (await f(n).inputValue()) +
        "，当前错误数 " +
        (await panel.getByRole("alert").count()),
      (await panel.getByRole("alert").count()) === 0 &&
        (await f(n).inputValue()) === "7"
        ? "通过"
        : "问题",
    );
  }
  await pick("line");
  const g = "直线";
  const count = async () =>
    page.locator('[data-node-id="line"] svg path').count();
  await value(g, "路径描边宽度", 0);
  const invisible = await page
    .locator('[data-node-id="line"] svg path')
    .evaluateAll((els) =>
      els.map((e) => [
        e.getAttribute("fill"),
        e.getAttribute("stroke"),
        e.getAttribute("stroke-width"),
      ]),
    );
  note(
    g,
    "无描边",
    "未填充时设宽度为 0",
    "画布 path [fill,stroke,width] " +
      JSON.stringify(invisible) +
      "，端点按钮数 " +
      (await b("平端").count()),
    invisible[0]?.[1] === "none" &&
      invisible[0]?.[2] === "0" &&
      (await panel.locator(".vector-visibility-note").isVisible())
      ? "通过"
      : "问题",
    await shot("line-zero", panel.locator(".vector-properties")),
  );
  await f("填充路径").check();
  note(
    g,
    "开放路径填充",
    "直线勾选填充",
    "面板状态 " +
      (await f("填充路径").isChecked()) +
      "，路径数 " +
      (await count()) +
      "，提示 " +
      (await panel.locator(".vector-visibility-note").innerText()),
    (await f("填充路径").isChecked()) &&
      (await panel.locator(".vector-visibility-note").isVisible())
      ? "通过"
      : "问题",
  );
  await click("撤销");
  await click("撤销");
  note(
    g,
    "撤销",
    "两次撤销",
    "描边宽度 " + (await f("路径描边宽度").inputValue()),
  );
};

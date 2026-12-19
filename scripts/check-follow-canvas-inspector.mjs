async function lint(t) {
  const { s, ds, load, board, rect, txt, click, p } = t;
  const designSystem = ds("color", "#637196", "#223344");
  designSystem.styles.title = {
    id: "title",
    name: "Title",
    kind: "text",
    properties: { fontSize: 16, fontWeight: 400 },
    bindings: {},
  };
  await load(
    [
      board(),
      rect("B", {}, { name: "Rectangle 1" }),
      rect("C", { x: 150 }, { name: "Rectangle 2", locked: true }),
      txt("T", { color: "#CCCCCC" }, "Faint"),
    ],
    { designSystem },
  );
  await click("设计规范校验");
  const dialog = p.getByRole("dialog", { name: /设计规范/ });
  await dialog.waitFor();
  return dialog;
}
export default (test) => {
  test("04.01-R04", async ({
    load,
    ds,
    click,
    select,
    check,
    label,
    note,
    p,
    finish,
    button,
    settle,
  }) => {
    const designSystem = ds("color", "#637196", "#223344");
    designSystem.styles.card = {
      id: "card",
      name: "Brand card",
      kind: "paint",
      properties: { fill: "#446688" },
      bindings: {},
    };
    await load(undefined, { designSystem });
    await click("管理变量与样式");
    await label("变量名称 Tone").click();
    await button("关闭变量详情").waitFor();
    check(await label("变量名称 Tone").inputValue(), "Tone");
    await click("关闭变量与样式");
    await click("管理样式");
    await p
      .locator(".ds-dialog")
      .getByText("Brand card", { exact: true })
      .first()
      .click();
    const value = await label("样式名称").inputValue();
    note("style", value);
    check(value, "Brand card");
    await click("关闭变量与样式");
    await select("B");
    check(await label("名称").inputValue(), "B");
    check(await button("管理样式").count(), 0);
    await finish(
      "空选区打开 Tone 变量详情和 Brand card 样式详情，关闭后选择矩形，右栏显示 B 及对象属性，管理样式入口退出。",
    );
  });
  test("04.10-R03", async ({
    load,
    board,
    node,
    rect,
    txt,
    select,
    panel,
    click,
    label,
    input,
    p,
    native,
    stage,
    note,
    check,
    finish,
    gap,
  }) => {
    const color = "#4488aa";
    const v = node(
      "V",
      "vector",
      "A",
      { x: 30, y: 20 },
      {
        vector: {
          width: 80,
          height: 64,
          paths: [
            {
              d: "M0 0L80 0L80 64Z",
              fill: true,
              fillColor: color,
              strokeColor: color,
              strokeWidth: 2,
            },
          ],
        },
      },
    );
    const text = txt("T", { color: "#333333" }, "Body", {
      textRuns: [{ start: 0, end: 2, style: { color } }],
    });
    const r = rect("R", {
        x: 150,
        stroke: color,
        strokeSides: { left: 5, right: 0, top: 0, bottom: 0 },
      }),
      lock = rect("L", { x: 260, fill: color }, { locked: true });
    await load([board(), v, text, r, lock]);
    await select("A");
    await panel.getByText("选区纯色", { exact: true }).click();
    const target = p.getByRole("button", {
      name: "选中所有使用颜色 " + color + " 的图层",
    });
    await target.waitFor();
    const counts = await target
      .locator("..")
      .getByTitle("引用位置数")
      .innerText();
    await target.click();
    const ids = await stage
      .locator(".design-node.selected")
      .evaluateAll((els) => els.map((e) => e.dataset.nodeId).sort());
    note("references", { counts, ids });
    check(counts, "4");
    check(ids, ["R", "T", "V"]);
    await input("选区颜色 " + color + " HEX", "913377");
    const data = (await native()).nodes;
    const path = data[1].vector.paths[0];
    const result = [
      path.fillColor,
      path.strokeColor,
      data[2].textRuns[0].style.color,
      data[3].style.stroke,
      data[4].style.fill,
    ];
    note("after", result);
    check(
      result.map((x) => x.toLowerCase()),
      ["#913377", "#913377", "#913377", "#913377", color],
    );
    await finish(
      "同色矢量填充、笔触、富文本片段和单边描边共 4 处，反选 3 层。批量改色后四处变为 #913377，锁定层仍为 #4488AA。",
    );
  });
  test("04.11-R05", async ({
    load,
    board,
    rect,
    ds,
    select,
    panel,
    click,
    input,
    label,
    check,
    button,
    native,
    note,
    finish,
    gap,
  }) => {
    const designSystem = ds("color", "#336699", "#ff7733");
    designSystem.variables.alpha = {
      id: "alpha",
      name: "Alpha",
      type: "number",
      collectionId: "theme",
      values: { day: 0.72, night: 0.25 },
    };
    const stroke = { stroke: "#334455", strokeWidth: 2 };
    await load([board(), rect("B", stroke), rect("C", { ...stroke, x: 160 })], {
      designSystem,
    });
    await select("B");
    await click("独立边描边");
    await input("上描边", 8);
    await input("右描边", 6);
    await label("描边线型").selectOption("dashed");
    await input("虚线样式", "7 3");
    const style = async () => (await native()).nodes[1].style;
    const before = await style();
    note("sides", before);
    check(before.strokeSides.top, 8);
    check(before.strokeDash, "7 3");
    await click("独立边描边");
    check((await style()).strokeSides, before.strokeSides);
    await input("粗细", 5);
    check((await style()).strokeSides, undefined);
    await click("撤销");
    check((await style()).strokeSides, before.strokeSides);
    await click("添加描边层");
    await panel.locator(".stack-editor summary").first().click();
    for (const [name, val] of [
      ["颜色变量", "tone"],
      ["透明度变量", "alpha"],
      ["混合模式", "multiply"],
    ])
      await label("描边层 1 " + name).selectOption(val);
    const item = (await style()).strokePaints[0];
    note("overlay", item);
    check(
      [item.colorVariableId, item.opacityVariableId, item.blendMode],
      ["tone", "alpha", "multiply"],
    );
    await button("删除描边层").first().click();
    const left = (await style()).strokePaints || [];
    check(
      left.some((s) => s.id === item.id),
      false,
    );
    for (let i = left.length; i < 16; i++) await click("添加描边层");
    check(await button("添加描边层").isDisabled(), true);
    await select("C", "Meta");
    const multi = await button("添加描边层").count();
    note("multi", multi);
    if (multi && (await button("添加描边层").isEnabled()))
      return gap(
        "多选两个均有描边的矩形，仍可添加描边层。",
        "多选描边叠层保护不一致",
      );
    await finish(
      "上右边 8、6 px，虚线 7 3，统一再撤销恢复分边。描边叠层保存 tone/alpha 引用与 multiply，删除后叠层消失，16 层及多选时不可添加。",
    );
  });
  test("04.19-R05", async ({
    load,
    select,
    ds,
    note,
    click,
    panel,
    label,
    p,
    layer,
    check,
    finish,
    key,
    stage,
    native,
    button,
    settle,
  }) => {
    await load(undefined, { designSystem: ds("boolean", true, false) });
    await select("B");
    await click("切换图层可见性");
    check(await layer("B").isVisible(), false);
    await click("切换图层可见性");
    check(await layer("B").isVisible(), true);
    await panel.getByText("更多属性", { exact: true }).click();
    await click("绑定变量 visible");
    await p
      .locator(".binding-popover .binding-option")
      .filter({ hasText: "Tone" })
      .click();
    await stage.focus();
    await key("Escape");
    await key("Escape");
    await label("模式 Theme").selectOption("night");
    check(await layer("B").isVisible(), false);
    await select("B");
    if (!(await button("解除变量 visible").isVisible()))
      await panel.getByText("更多属性", { exact: true }).click();
    await click("解除变量 visible");
    const unbound = (await native()).nodes[1];
    note("flat", unbound);
    check(unbound.variableBindings?.visible, undefined);
    check(unbound.hidden, true);
    await click("撤销");
    check((await native()).nodes[1].variableBindings.visible, "tone");
    await stage.focus();
    await key("Escape");
    await key("Escape");
    await label("模式 Theme").selectOption("day");
    check(await layer("B").isVisible(), true);
    await finish(
      "手工隐藏再显示，visible 绑定 Tone，Night 隐藏，解除后仍 hidden，撤销恢复引用，Day 下再次可见。",
    );
  });
  test("04.22-R02", async (t) => {
    const { p, stage, click, check, note, finish, select, settle } = t;
    const dialog = await lint(t);
    const selection = dialog.getByRole("tab", { name: /当前选区/ });
    check(await selection.isDisabled(), true);
    for (const [i, name] of [
      "未绑定颜色",
      "未绑定字体",
      "对比度告警",
      "图层命名",
    ].entries()) {
      if (!(await dialog.isVisible())) await click("设计规范校验");
      await dialog
        .getByRole("button", { name: new RegExp("^" + name) })
        .click();
      const items = dialog.locator(".fp-lint-item");
      const count = await items.count();
      const target = await items
        .first()
        .locator(".fp-lint-layer-btn")
        .innerText();
      await items.first().locator(".fp-lint-layer-btn").click();
      await settle(100);
      const selected = await stage
        .locator(".design-node.selected")
        .getAttribute("data-node-id");
      note(name, { count, target, selected });
      check(
        selected,
        { "Rectangle 1": "B", "Rectangle 2": "C", T: "T" }[target],
      );
      check(count, [2, 1, 1, 2][i]);
    }
    await finish(
      "空选区时当前选区禁用，按颜色、字体、对比度、通用命名筛出 2/1/1/2 项，逐类点选均定位目标。",
    );
  });
  test("04.22-R03", async (t) => {
    const { click, check, native, note, finish, p } = t;
    const dialog = await lint(t);
    await dialog.getByRole("button", { name: /^未绑定颜色/ }).click();
    await dialog.getByRole("button", { name: /全部自动修复/ }).click();
    note(
      "remaining",
      await dialog.locator(".fp-lint-layer-btn").allTextContents(),
    );
    await click("关闭设计规范校验");
    const data = (await native()).nodes;
    note(
      "bindings",
      data.map((n) => [n.id, n.variableBindings, n.styleBindings, n.name]),
    );
    check(data[1].variableBindings.fill, "tone");
    check(data[2].variableBindings?.fill, undefined);
    check(data[3].styleBindings?.text, undefined);
    check(data[3].style.color.toLowerCase(), "#cccccc");
    check(data[1].name, "Rectangle 1");
    await finish(
      "仅筛未绑定颜色后全部自动修复，B 绑定到 tone，锁定 C 和未筛选的文字样式未改，低对比文字与通用命名保留。",
    );
  });
  test("04.23-R03", async ({
    load,
    rowDoc,
    select,
    row,
    stage,
    button,
    click,
    label,
    p,
    key,
    check,
    note,
    finish,
    gap,
    settle,
  }) => {
    await load(rowDoc());
    await select("B");
    await select("C", "Meta");
    const state = async (el) =>
      !(await el.count())
        ? { shown: false }
        : {
            shown: true,
            disabled: await el.first().isDisabled(),
            reason:
              (await el.first().getAttribute("data-tip-desc")) ||
              (await el.first().getAttribute("title")),
          };
    const inspector = await state(button("智能整理"));
    await row("B").click({ button: "right" });
    const more = p.locator('[data-category="对齐与分布"]');
    if (await more.count()) await more.first().hover();
    await settle(300);
    const context = await state(p.getByRole("menuitem", { name: /智能整理/ }));
    await key("Escape");
    await key("Escape");
    await click("操作");
    await label("搜索命令").fill("智能整理");
    const command = await state(p.getByRole("option", { name: /智能整理/ }));
    note("availability", { inspector, context, command });
    if ([inspector, context, command].some((v) => v.shown && !v.disabled))
      return gap(
        "两个自动布局流内对象，智能整理状态 " +
          JSON.stringify({ inspector, context, command }),
        "智能整理禁用入口不一致",
      );
    if (
      [inspector, context, command].every(
        (v) => !v.reason || !v.reason.includes("流"),
      )
    )
      return gap(
        "选择流内 B/C，右栏、右键和操作搜索均不能执行智能整理，各处均未说明自动布局限制。",
        "智能整理无法说明不可用原因",
      );
    await finish(
      "流内 B/C 核对右栏、右键和命令搜索均无法执行，并有不可用原因。",
    );
  });
};

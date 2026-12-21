// Fixtures are built with document transactions and then imported through the file input.
async function fixture(t, n = 4, tag = "entry") {
  const { tsImport, board, node, rect, load, select, button, row } = t;
  const [{ parseDocument }, { instantiateComponent }, { transact }] =
    await Promise.all([
      tsImport("../src/domain/document.ts", import.meta.url),
      tsImport("../src/domain/library.ts", import.meta.url),
      tsImport("../src/domain/commands.ts", import.meta.url),
    ]);
  const nodes = [
    board(),
    rect("B"),
    board("F", { x: 390, clipContent: true }),
    node("V", "rectangle", "F", { x: 330, y: 40 }),
    board("L", { x: 800 }, { locked: true }),
    node("Inner", "frame", "A", { x: 150, y: 110, width: 145, height: 105 }),
    node("Kid", "frame", "Inner", { width: 75, height: 75 }),
  ];
  const doc = parseDocument({
    schemaVersion: 1,
    id: tag,
    name: tag,
    revision: 0,
    tokens: {},
    nodes,
  });
  const root = (id) =>
    node(
      id,
      "frame",
      null,
      { width: 220, height: 175 },
      { templateKey: "root" },
    );
  const template = root("Slot owner"),
    slot = node(
      "slot",
      "frame",
      "Slot owner",
      { x: 10, y: 10, width: 92, height: 70, radius: 4 },
      { templateKey: "slot", nestedSlot: true },
    ),
    text = node(
      "Text",
      "text",
      "Slot owner",
      { x: 25, y: 100, width: 150, height: 40 },
      { text: "Original", templateKey: "text" },
    );
  const variant = (id, nodes = [root("icon-" + id)]) => ({
    id,
    name: id,
    properties: {},
    nodes,
  });
  const component = (
    id,
    variants = [variant(id + "-base")],
    category = "Components",
  ) => ({ id, name: id, description: "", category, variants });
  const library = {
    format: "forma/library",
    version: 1,
    id: "follow-lib",
    name: "Fixture",
    description: "UI test",
    revision: 1,
    source: { name: "Forma", license: "MIT" },
    components: [
      {
        ...component("owner", [variant("default", [template, slot, text])]),
        exposed: [
          { id: "swap", name: "图标", kind: "swap", target: "slot" },
          { id: "text", name: "标题", kind: "text", target: "text" },
        ],
      },
      ...Array.from({ length: n - 1 }, (_, i) =>
        component(
          "Icon-" + (i + 1),
          i === 0 ? [variant("one"), variant("two")] : undefined,
        ),
      ),
      component("Internal", [variant("internal")], "Figma 插槽内容"),
    ],
  };
  const result = instantiateComponent(doc, library, "owner", "default", null, {
    x: 50,
    y: 330,
  });
  const parsed = parseDocument(
    transact(doc, {
      baseRevision: doc.revision,
      operations: result.operations,
    }),
  );
  await load(parsed.nodes, parsed);
  await select(result.id);
  const child = parsed.nodes.find(
    (n) => n.parentId === result.id && n.templateKey === "slot",
  );
  const expand = async () => {
    if (!(await row(child.id).count())) await button("展开 Slot owner").click();
  };
  return { id: result.id, child: child.id, expand };
}
export default (test) => {
  test("04.18-R07", async (t) => {
    const { p, label, click, check, note, finish, key } = t;
    for (const n of [40, 41, 65]) {
      await fixture(t, n, "count" + n);
      for (const name of ["替换实例组件", "实例属性 图标"]) {
        const field = label(name);
        const tag = await field.evaluate((e) => e.tagName);
        note(name, { n, tag });
        check(tag, n === 40 ? "SELECT" : "BUTTON");
        if (n === 40) {
          const choices = await field
            .locator("option:not([disabled])")
            .allTextContents();
          note("choices", choices);
          check(choices.length, name === "替换实例组件" ? 40 : 41);
          check(
            choices.some((c) => c.includes("Internal")),
            false,
          );
        } else {
          await click(name);
          const picker = p.locator(".slot-swap-popover");
          const listed = await picker
            .locator("button.binding-option[title]")
            .count();
          note("visible", listed);
          check(listed, Math.min(n, 60));
          await label("搜索 " + name).fill("Internal");
          check(
            await picker.locator("button.binding-option[title]").count(),
            0,
          );
          await key("Escape");
        }
      }
    }
    await finish(
      "40 项整实例与公开插槽均为下拉，41 项均转为搜索。65 项仅展示前 60，Internal 源稿辅助组件两入口均过滤。",
    );
  });
  test("04.18-R06", async (t) => {
    const {
      p,
      click,
      label,
      native,
      check,
      note,
      finish,
      select,
      settle,
      button,
    } = t;
    const { id } = await fixture(t, 65);
    const read = async () =>
      (await native()).nodes.find((n) => n.id === id).instance;
    await click("实例属性 图标");
    await label("搜索 实例属性 图标").fill("Icon-63");
    await p
      .locator(".slot-swap-popover .binding-option[title]")
      .first()
      .click();
    const custom = await read();
    note("picked", custom);
    check(custom.slots.slot.componentId, "Icon-63");
    await click("实例属性 图标");
    await p.getByText("主组件默认", { exact: true }).click();
    const def = await read();
    note("default", def);
    check(def.slots?.slot, undefined);
    await click("替换实例组件");
    await label("搜索 替换实例组件").fill("Icon-62");
    await p
      .locator(".slot-swap-popover .binding-option[title]")
      .first()
      .click();
    check((await read()).componentId, "Icon-62");
    check(await label("实例属性 图标").count(), 0);
    await finish(
      "搜索列表第 60 项之外的 Icon-63，下载确认插槽引用。主组件默认清空覆盖，换无公开插槽的 Icon-62 后入口消失。",
    );
  });
  test("03.15-R05 04.18-R05", async (t) => {
    const {
      select,
      stage,
      key,
      click,
      input,
      label,
      native,
      check,
      note,
      done,
      settle,
      row,
    } = t;
    const { id, child, expand } = await fixture(t);
    await input("实例属性 标题", "Changed");
    check(await label("实例属性 标题").inputValue(), "Changed");
    await click("重置覆盖");
    check(await label("实例属性 标题").inputValue(), "Original");
    const read = async () => {
      await settle();
      const nodes = (await native()).nodes;
      return [
        !!nodes.find((n) => n.id === "L"),
        !!nodes.find((n) => n.id === id)?.instance,
        !!nodes.find((n) => n.id === child),
      ];
    };
    await expand();
    for (const target of ["L", child]) {
      await select(target);
      await stage.focus();
      await key("Backspace");
      const state = await read();
      note("delete " + target, state);
      check(state, [true, true, true]);
    }
    await select(id);
    await click("分离组件");
    await expand();
    await select(child);
    await stage.focus();
    await key("Backspace");
    const state = await read();
    note("detached-delete", state);
    check(state, [true, false, false]);
    await click("撤销");
    check(await read(), [true, false, true]);
    await click("撤销");
    check(await read(), [true, true, true]);
    await done(
      "03.15-R05",
      "通过",
      "对锁定 L 和受保护插槽执行退格均无结构改变。分离组件后可删子层，分别撤销还原结构与实例。",
    );
    await done(
      "04.18-R05",
      "通过",
      "公开标题 Changed 重置回 Original，分离前内部删除被阻止，分离后可删，两次撤销恢复原子层 ID 与 instance 关系。",
    );
  });
  test("04.19-R03", async (t) => {
    const { select, click, label, panel, native, note, check, finish, gap } = t;
    const { id, child } = await fixture(t);
    await select("Inner");
    await panel.getByText("更多属性", { exact: true }).click();
    const field = label("父容器");
    const values = await field.evaluate((el) =>
      Array.from(el.options).map((e) => e.value),
    );
    check(values.includes("F"), true);
    note("parents", { values, id, child });
    const invalid = ["Inner", "Kid", "L", id, child].filter((v) =>
      values.includes(v),
    );
    if (invalid.length)
      return gap(
        "父容器候选包含不允许的目标 " + invalid.join("、") + "。",
        "父容器候选包含受保护对象",
      );
    const current = async () =>
      (await native()).nodes.find((n) => n.id === "Inner").parentId;
    await field.selectOption("");
    check(await current(), null);
    await field.selectOption("F");
    check(await current(), "F");
    await finish(
      "嵌套画板 Inner 从 A 移到页面根，再移至 F。候选不含自身、Kid、锁定 L、实例根及实例内部。",
    );
  });
  test("04.03-R07", async (t) => {
    const {
      p,
      select,
      expand,
      click,
      label,
      css,
      layer,
      check,
      note,
      finish,
      gap,
      native,
    } = t;
    const f = await fixture(t);
    await select("A");
    await select("F", "Meta");
    const field = p.getByRole("checkbox", { name: "裁剪内容", exact: true });
    check(await field.evaluate((e) => e.indeterminate), true);
    await field.click();
    check(await field.isChecked(), true);
    const obs = await Promise.all(
      ["A", "F"].map((id) => css(layer(id), "overflow")),
    );
    note("clip", obs);
    check(obs, [["hidden"], ["hidden"]]);
    const hidden = await layer("V").evaluate((e) => {
      const b = e.getBoundingClientRect();
      return !document.elementsFromPoint(b.right - 3, b.top + 3).includes(e);
    });
    check(hidden, true);
    await f.expand();
    await select(f.child);
    const disabled = !(await field.isVisible()) || (await field.isDisabled());
    note("protected frame clip", disabled);
    if (!disabled)
      return gap(
        "混选裁剪开关由 Mixed 切为开启，越界像素无法命中；单选受保护实例内画板，裁剪开关仍可操作。",
        "实例内部裁剪开关未禁用",
      );
    await finish(
      "混选两画板显示 indeterminate，点击后均 overflow:hidden，越界点不命中，实例内部无法切换。",
    );
  });
  test("03.17-R04", async (t) => {
    const {
      p,
      load,
      rowDoc,
      select,
      preset,
      input,
      click,
      check,
      note,
      finish,
      gap,
    } = t;
    await load(rowDoc());
    await select("A");
    await preset(100);
    const corner = p.getByTestId("corner-handle-tl"),
      gapHandle = p.getByTestId("autolayout-gap-0");
    await input("高度", 55);
    const a = await corner.isVisible();
    await input("高度", 56);
    const b = await corner.isVisible();
    note("55/56", [a, b]);
    check([a, b], [false, true]);
    await input("高度", 180);
    check(await gapHandle.isVisible(), true);
    await click("两端对齐间距 (Space between)");
    check(await gapHandle.isVisible(), false);
    await click("切换图层锁定");
    check(await corner.isVisible(), false);
    const f = await fixture(t);
    await f.expand();
    await select(f.child);
    await preset(100);
    const visible = await corner.isVisible();
    note("protected corner", visible);
    if (visible)
      return gap(
        "短边阈值和间距显隐正常，单选受保护实例内的子层仍显示圆角拖点。",
        "实例内部圆角手柄保护待核",
      );
    await finish(
      "100% 下短边 55 隐藏、56 显示，space-between 隐藏间距拖点，锁定与受保护插槽均无圆角拖点。",
    );
  });
};

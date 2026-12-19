export const ids = ["deep-swap", "deep-slot", "deep-segment"];
export function setup(doc, id, matrix) {
  if (id === "deep-segment") {
    const source = doc.nodes.find((n) => n.id === "control-segmented");
    source.control.options = ["1", "下午", "晚上"];
    source.control.value = "1";
    for (const [key, options] of [
      ["index", source.control.options],
      ["other", ["另一个", "下午", "晚上"]],
    ]) {
      const clone = structuredClone(source);
      clone.id = "segment-" + key;
      clone.name = clone.id;
      clone.control = { ...clone.control, options, value: 1 };
      doc.nodes.push(clone);
    }
    matrix[id] = ["control-segmented", "segment-index"];
    return;
  }
  matrix[id] = ["instance-normal", "instance-hover"];
  const src = doc.libraries.ui.components[0];
  for (let i = 1; i <= 64; i++) {
    const name = "Item-" + String(i).padStart(2, "0");
    doc.libraries.ui.components.push({
      id: name,
      name,
      category: "图标",
      description: "",
      variants: [
        {
          id: "shape-" + i,
          name: "默认",
          properties: {},
          nodes:
            i === 64
              ? structuredClone(src.variants[0].nodes)
              : [{ ...src.variants[0].nodes[0], id: "root-" + i }],
        },
      ],
    });
  }
  if (id === "deep-slot") {
    src.exposed.push({
      id: "icon",
      name: "图标",
      kind: "swap",
      target: "icon",
    });
    for (const [i, variant] of src.variants.entries()) {
      const slot = {
        ...variant.nodes[0],
        parentId: variant.nodes[0].id,
        id: "slot" + i,
        name: "图标",
        templateKey: "icon",
        nestedSlot: true,
        style: {
          ...variant.nodes[0].style,
          x: 100,
          y: 8,
          width: 40,
          height: 40,
        },
      };
      variant.nodes.push(slot);
      doc.nodes.push(slot, {
        ...slot,
        id: "slot-instance" + i,
        parentId: "instance-" + variant.id,
      });
    }
  }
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
  pick,
  click,
  details,
  save,
  enter,
  selected,
  note,
  shot,
  wait,
}) {
  await page.setViewportSize({ width: 1180, height: 480 });
  if (id === "deep-segment") {
    const area = panel.locator(".control-inspector");
    await details(/^选项 ·/, area);
    const name = "默认选项",
      first = "选项 1",
      second = "选项 2";
    const mixed = await f(name).locator("option:checked").innerText();
    const blocked = await Promise.all(
      ["移除选项 1", "移除选项 2", "移除选项 3"].map((n) =>
        b(n, area).isDisabled(),
      ),
    );
    note(
      "混合默认值",
      "同时选择首项字符串 1 和索引 1，检查两项保护",
      { mixed, blocked },
      mixed === "多值" && String(blocked) === "true,true,false"
        ? "禁用"
        : false,
      await shot("mixed", area),
    );
    const inspect = async () => {
      const data = await save();
      return targets
        .map((t) => data.nodes.find((n) => n.id === t).control)
        .map(({ options, value }) => ({ options, value }));
    };
    const before = await inspect();
    await click("下移选项 1", area);
    const moved = await inspect();
    note(
      "选项排序",
      "把第一个默认项下移，保存后分别核对字符串和数字索引",
      moved,
      moved[0].value === "1" &&
        moved[1].value === 0 &&
        moved.every((c) => c.options.join() === "下午,1,晚上"),
    );
    await enter(second, "重命名", "Escape");
    const cancel = await val(second);
    await enter(second, "重命名");
    const renamed = await inspect();
    note(
      "选项名称",
      "取消后重新提交，回读两种默认值及选项列表",
      { cancel, renamed },
      cancel === "1" && renamed[0].value === "重命名" && renamed[1].value === 0,
    );
    await click("移除选项 3", area);
    const removed = await inspect();
    await click("撤销");
    const undo1 = await inspect();
    await click("撤销");
    const undo2 = await inspect();
    await click("撤销");
    const undo3 = await inspect();
    const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    note(
      "混合撤销",
      "删除未使用的第三项，连续三次撤销，每次保存核对",
      { removed, undo1, undo2, undo3 },
      removed.every((c) => c.options.length === 2) &&
        equal(undo1, renamed) &&
        equal(undo2, moved) &&
        equal(undo3, before),
    );
    await enter(first, "临时草稿", "Escape");
    await pick("control-segmented", "segment-other");
    const text = await area.locator(".control-hint").innerText();
    note(
      "不同选项列表",
      "切换至同类型但选项内容不同的两个控件",
      { text, editable: await f(name).count() },
      text.includes("不同") && !(await f(name).count()) ? "禁用" : false,
    );
    return;
  }
  const isSlot = id === "deep-slot",
    name = isSlot ? "实例属性 图标" : "替换实例组件";
  const dlg = page.getByRole("dialog", { name: "选择 " + name, exact: true }),
    input = dlg.getByLabel("搜索 " + name, { exact: true });
  const options = dlg.locator("button.binding-option");
  const open = async () => {
    await click(name);
    await dlg.waitFor();
  };
  const read = async () => {
    const data = await save();
    return targets.map((t) => {
      const root = data.nodes.find((n) => n.id === t);
      return {
        component: root.instance.componentId,
        variant: root.instance.variantId,
        slot: root.instance.slots?.icon?.componentId ?? null,
        label: data.nodes.find(
          (n) => n.parentId === t && n.templateKey === "label",
        )?.text,
      };
    });
  };
  await open();
  const count = await options.count(),
    info = await dlg.locator(".compact-empty").innerText(),
    rect = await dlg.boundingBox();
  note(
    name,
    "双选后在 480 px 短窗打开并检查前 60 个候选项",
    { count, info, rect },
    count === (isSlot ? 61 : 60) &&
      info.includes(isSlot ? "60 / 64" : "60 / 65") &&
      rect.y >= 0 &&
      rect.y + rect.height <= 481,
  );
  await input.fill("无匹配项");
  const noMatch = await dlg.locator(".compact-empty").innerText();
  await page.keyboard.press("Escape");
  await wait();
  const restored = await b(name).evaluate(
    (el) => el === document.activeElement,
  );
  note(
    name,
    "空结果按 Esc，检查关闭和焦点归还",
    { noMatch, restored },
    noMatch.includes("无匹配") && restored && !(await dlg.isVisible()),
  );
  await open();
  await input.fill("Item-62");
  await pick("instance-hover");
  const closed = !(await dlg.isVisible());
  note(
    name,
    "搜索时点击另一图层，检查浮窗和选区",
    { closed, selected: await selected() },
    closed && (await selected()).join() === "instance-hover",
  );
  if (!closed) await page.keyboard.press("Escape");
  await pick(id);
  if (!isSlot) {
    await enter("实例属性 文案", "保留用户覆盖");
    const before = await read();
    await open();
    await input.fill("Item-63");
    const candidate = options.first();
    await candidate.focus();
    const alert = await dlg.getByRole("status").innerText();
    await page.keyboard.press("Enter");
    await wait();
    const still = await dlg.isVisible();
    const snag = still ? await shot("blocked", dlg) : undefined;
    if (still) await page.keyboard.press("Escape");
    const after = await read();
    note(
      name,
      "选中缺少文案子层的候选组件，按 Enter 后逐实例比对保存文件",
      { alert, still, before, after },
      still && JSON.stringify(before) === JSON.stringify(after)
        ? "禁用"
        : false,
      snag,
    );
    await open();
    await input.fill("Item-64");
    await options.first().focus();
    await page.keyboard.press("Enter");
    await wait();
    const changed = await read();
    note(
      name,
      "搜索前 60 项外的兼容组件，按 Enter 后回读双选实例及原文案",
      changed,
      changed.every(
        (v) => v.component === "Item-64" && v.label === "保留用户覆盖",
      ),
    );
    await click("撤销");
    const reverted = await read();
    note(
      name,
      "一次撤销，同时恢复两个实例原变体及文案",
      reverted,
      JSON.stringify(reverted) === JSON.stringify(before),
    );
  } else {
    await pick("instance-normal");
    await open();
    await input.fill("Item-61");
    await options.last().click();
    await pick(id);
    const initial = await read(),
      label = await b(name).innerText();
    note(
      name,
      "先单独覆盖常规实例，再与悬停实例多选",
      { label, initial },
      label === "多值" &&
        initial[0].slot === "Item-61" &&
        initial[1].slot === null,
    );
    await open();
    await input.fill("Item-62");
    await options.last().focus();
    await page.keyboard.press("Enter");
    await wait();
    const changed = await read();
    note(
      name,
      "键盘提交长列表中的另一项，核对两个插槽",
      changed,
      changed.every((v) => v.slot === "Item-62"),
      await shot("applied", panel.locator(".instance-inspector")),
    );
    await open();
    await options.first().click();
    const reset = await read();
    await click("撤销");
    const undo1 = await read();
    await click("撤销");
    const undo2 = await read();
    note(
      name,
      "恢复主组件默认，再连续撤销两次，逐实例回读",
      { reset, undo1, undo2 },
      reset.every((v) => v.slot === null) &&
        JSON.stringify(undo1) === JSON.stringify(changed) &&
        JSON.stringify(undo2) === JSON.stringify(initial),
    );
  }
  await pick("instance-hover");
  await click("切换图层锁定");
  await pick(id);
  const locked = await b(name).isDisabled();
  note(name, "锁定一个实例后检查多选入口", { locked }, locked ? "禁用" : false);
}

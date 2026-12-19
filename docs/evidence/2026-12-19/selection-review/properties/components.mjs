export const ids = [
  "master-normal",
  "master-hover",
  "component-set",
  "instance-normal",
  "instance-hover",
  "multi-instance",
  "nested-normal",
  "nested-hover",
  "multi-master",
  "title-normal",
  "title-hover",
];
export default async function ({
  id,
  targets,
  doc,
  page,
  panel,
  f,
  b,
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
  const box = panel.locator(".instance-inspector");
  const variant = id.endsWith("hover") ? "hover" : "normal";
  const other = variant === "normal" ? "hover" : "normal";
  const n = "实例属性 文案",
    visible = "实例属性 显示标题",
    axis = "实例 状态";
  if (id === "component-set") {
    const members = box.locator(".set-member-chip");
    const ids = doc.nodes.filter((n) => n.parentId === id).map((n) => n.id);
    await click("重新排列变体网格");
    const data = await save();
    const nodes = data.nodes.filter((n) => n.parentId === id);
    await click("撤销");
    await pick(id);
    const restored = await save();
    note(
      "重新排列变体网格",
      "重新排列后按一次撤销，回读组件集成员坐标",
      { arranged: nodes.map((n) => [n.style.x, n.style.y]), ids },
      nodes.length === 2 &&
        ids.every((k) =>
          ["x", "y"].every(
            (p) =>
              doc.nodes.find((n) => n.id === k).style[p] ===
              restored.nodes.find((n) => n.id === k).style[p],
          ),
        ),
    );
    for (const [i, k] of ids.entries()) {
      await members.nth(i).click();
      await wait();
      note(
        "组件集成员 " + (i + 1),
        "点击定位 " + k,
        await selected(),
        (await selected()).join() === k,
      );
      await pick(id);
    }
    await click("切换图层锁定");
    const locked = await b("重新排列变体网格").isDisabled();
    note("组件集锁定", "核对排列命令", { locked }, locked ? "禁用" : false);
    return;
  }
  if (id === "multi-master") {
    note(
      "多变体",
      "两个变体同选，检查不显示单个变体改名表单",
      { heading: await box.innerText() },
      !(await f("变体当前值").count()) &&
        (await box.innerText()).includes("2 个已选"),
    );
    return;
  }
  if (id.startsWith("master-")) {
    const v = await details(/^组件变体/),
      attrs = await details(/^公开组件属性/);
    const edit = "变体当前值",
      add = "新增变体值";
    await click("重命名变体属性");
    await enter("变体属性名", "交互态", "");
    await enter(edit, "草稿", "");
    const disabled = await b("添加变体").isDisabled();
    await f(edit).press("Escape");
    note(
      edit,
      "改名草稿、检查新增入口、按 Esc",
      { disabled, restored: await val(edit) },
      disabled &&
        (await val(edit)) === variant &&
        !(await b("应用变体属性").count()),
    );
    await enter(edit, "未提交", "");
    await pick("master-" + other);
    await details(/^组件变体/);
    note(
      edit,
      "不点应用，切换同组件的另一变体",
      { expected: other, next: await val(edit) },
      (await val(edit)) === other,
    );
    await pick(id);
    await details(/^组件变体/);
    await details(/^公开组件属性/);
    await click("重命名变体属性");
    await enter("变体属性名", "交互态", "");
    await enter(edit, "已提交", "");
    await click("应用变体属性");
    const newAxis = await val("选择变体属性"),
      newValue = await val(edit);
    await click("撤销");
    const oldAxis = await val("选择变体属性");
    note(
      edit,
      "改轴名及当前值，应用后撤销",
      { newAxis, newValue, oldAxis, restored: await val(edit) },
      newAxis === "交互态" &&
        newValue === "已提交" &&
        oldAxis === "状态" &&
        (await val(edit)) === variant,
    );
    const name = "重命名属性 文案";
    await enter(name, "不保留", "Escape");
    const cancel = await val(name);
    await enter(name, "标签");
    const changed = await val("重命名属性 标签");
    await click("撤销");
    note(
      name,
      "取消、改名为标签、撤销",
      { cancel, changed, restored: await val(name) },
      cancel === "文案" && changed === "标签" && (await val(name)) === "文案",
    );
    await f("组件属性类型").selectOption("visible");
    await enter("组件属性名称", "文案", "");
    const duplicate = await f("组件属性名称").getAttribute("aria-invalid"),
      publish = await b("公开属性").isDisabled();
    note(
      "组件属性名称",
      "输入重复名称后检查发布入口",
      { duplicate, publish },
      duplicate === "true" && publish ? "禁用" : false,
      id === "master-hover" ? await shot("duplicate", attrs) : undefined,
    );
    await enter("组件属性名称", "可见副本", "");
    await click("公开属性");
    const appeared = await f("重命名属性 可见副本").isVisible();
    if (appeared) {
      await click("移除属性 可见副本");
      const removed = !(await f("重命名属性 可见副本").count());
      await click("撤销");
      note(
        "公开属性",
        "新增可见副本、删除及撤销",
        { removed, appeared, restored: await f("重命名属性 可见副本").count() },
        removed && !!(await f("重命名属性 可见副本").count()),
      );
      await click("撤销");
    } else
      note(
        "公开属性",
        "同目标同属性尝试重复公开",
        await page.locator(".forma-toast-host").allInnerTexts(),
        "部分",
      );
    await click("切换图层锁定");
    const lock = await box
      .locator("input:enabled,button:enabled,select:enabled")
      .count();
    note(
      "锁定主组件",
      "核对变体及公开属性禁用",
      { active: lock },
      lock === 0 ? "禁用" : false,
    );
    await click("撤销");
    await enter(add, other, "");
    if (await b("添加变体").isEnabled()) await click("添加变体");
    const current = await selected();
    const data = await save();
    const size = data.nodes.filter(
      (n) => n.parentId === "component-set",
    ).length;
    note(
      add,
      "尝试添加已存在的变体，核对保存后的成员数和选区",
      { size, current },
      size === 2 && current.join() === id,
    );
    if (current.join() !== id) return;
    await enter(add, "按下", "");
    await click("添加变体");
    const created = await save();
    await click("撤销");
    await pick("component-set");
    const count = created.nodes.filter(
      (n) => n.parentId === "component-set",
    ).length;
    const existing = await box.locator(".set-member-chip").count();
    note(
      add,
      "新增按下后保存，撤销，返回组件集",
      { count, existing },
      count === 3 && existing === 2,
    );
    return;
  }
  if (id.startsWith("title-")) {
    await details(/^文本内容/);
    await enter("文本内容", "同步标题", "");
    await pick("instance-" + variant);
    const actual = await val(n);
    await click("撤销");
    await pick("instance-" + variant);
    note(
      "主组件标题",
      "编辑后切到对应实例并撤销",
      { actual, undo: await val(n) },
      actual === "同步标题" && (await val(n)) !== "同步标题",
    );
    return;
  }
  if (id.startsWith("nested-")) {
    const disabled = await Promise.all(
      ["X", "Y", "宽度", "高度", "旋转角度"].map((k) => f(k).isDisabled()),
    );
    note(
      "实例内部几何",
      "检查位置、尺寸和旋转保护",
      disabled,
      disabled.every(Boolean) ? "禁用" : false,
    );
    await box.getByRole("button", { name: /选择所属组件/ }).click();
    await wait();
    note(
      "选择所属组件",
      "点击返回实例",
      await selected(),
      (await selected()).join() === "instance-" + variant,
    );
    return;
  }
  const multi = id === "multi-instance";
  if (multi) {
    await pick("instance-normal");
    await enter(n, "不同文案");
    await f(visible).uncheck();
    await pick(id);
    const mixed = [
      await f(n).getAttribute("placeholder"),
      await f(visible).evaluate((e) => e.indeterminate),
      await f(axis).locator("option:checked").innerText(),
    ];
    note(
      "混合覆盖",
      "检查文字、布尔和状态是否各自展示多值",
      mixed,
      String(mixed) === "多值,true,多值",
      await shot("overrides", box),
    );
  } else
    note(
      "替换实例组件",
      "仅一个组件时禁用",
      { disabled: await f("替换实例组件").isDisabled() },
      (await f("替换实例组件").isDisabled()) ? "禁用" : false,
    );
  const initial = await val(n);
  await enter(n, "取消", "Escape");
  const cancelled = await val(n);
  await enter(n, "批量");
  const edited = await val(n);
  await click("撤销");
  note(
    n,
    "取消、编辑并撤销",
    { initial, cancelled, edited, undo: await val(n) },
    initial === cancelled && edited === "批量" && (await val(n)) === initial,
  );
  await click("切换图层锁定");
  const locked = await Promise.all(
    [n, visible, axis].map((k) => f(k).isDisabled()),
  );
  note(
    "锁定实例",
    "检查文案、可见性和变体禁用",
    locked,
    locked.every(Boolean) ? "禁用" : false,
  );
  await click("撤销");
  await enter(n, "手动覆盖", "");
  await pick("rectangle");
  await pick(id);
  note(
    n,
    "输入后切层，回到原选区",
    { after: await val(n) },
    (await val(n)) === "手动覆盖",
  );
  await f(visible).uncheck();
  await f(axis).selectOption(other);
  const hidden = !(await f(visible).isChecked());
  note(
    axis,
    "切换至 " + other + "，核对文字和可见性覆盖",
    { hidden, text: await val(n), state: await val(axis) },
    hidden && (await val(n)) === "手动覆盖" && (await val(axis)) === other,
  );
  await click("撤销");
  if (multi) return;
  await click("重置覆盖");
  const reset = await val(n);
  await click("撤销");
  note(
    "重置覆盖",
    "点击重置再撤销",
    { reset, undo: await val(n) },
    reset !== "手动覆盖" && (await val(n)) === "手动覆盖",
  );
  await click("分离组件");
  const detached = !(await box.count());
  await click("撤销");
  note(
    "分离组件",
    "分离再撤销",
    { detached, restored: await val(n) },
    detached && (await val(n)) === "手动覆盖",
  );
  await click("定位主组件");
  note(
    "定位主组件",
    "核对选中的变体",
    await selected(),
    (await selected()).join() === "master-" + variant,
  );
}

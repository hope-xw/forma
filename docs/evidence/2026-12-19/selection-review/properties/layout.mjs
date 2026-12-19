export const ids = [
  "frame",
  "grid",
  "row",
  "column",
  "section",
  "guides",
  "master-normal",
  "master-hover",
  "instance-normal",
  "instance-hover",
  "multi-master",
  "multi-instance",
  "multi-layout",
  "grid-cell",
];
export default async function ({
  id,
  targets,
  page,
  app,
  panel,
  f,
  b,
  val,
  wait,
  click,
  pick,
  enter,
  details,
  save,
  note,
  shot,
}) {
  if (id === "grid-cell") {
    for (const n of ["跨列数", "跨行数", "起始行", "起始列"]) {
      const initial = await val(n);
      await enter(n, 3, "Escape");
      const cancelled = await val(n);
      await enter(n, 2);
      const after = await val(n);
      await click("撤销");
      const undone = await val(n);
      note(
        n,
        "输入 3 取消，再输入 2 后撤销",
        { initial, cancelled, after, undone },
        initial === cancelled && after === "2" && undone === initial,
      );
    }
    return;
  }
  const instance = id.includes("instance");
  if (id !== "section") {
    const region = await details(/^容器断点/);
    if (instance) {
      const locked = await b("添加断点").isDisabled();
      note("容器断点", "实例展开断点", { locked }, locked ? "禁用" : false);
    } else {
      await click("添加断点");
      await click("添加断点");
      const first = await val("断点 1 最大宽度"),
        second = await val("断点 2 最大宽度");
      await enter("断点 2 最大宽度", first);
      const duplicate =
        await f("断点 2 最大宽度").getAttribute("aria-description");
      await f("断点 2 最大宽度").press("Escape");
      note(
        "断点冲突",
        "输入与上一断点同宽，按 Esc",
        { first, second, duplicate },
        duplicate?.includes(first) && (await val("断点 2 最大宽度")) === second,
      );
      await enter("断点 1 圆角", 1001);
      const bad = await f("断点 1 圆角").getAttribute("aria-invalid");
      await click("移除断点 1");
      const next = await val("断点 1 圆角");
      const nextMax = await val("断点 1 最大宽度");
      const reason = await f("断点 1 圆角").getAttribute("aria-description");
      note(
        "断点草稿",
        "首个断点输入超限圆角后直接移除，检查原第二项",
        { bad, next, nextMax, reason },
        bad === "true" && !next && nextMax === second && !reason,
        id === "frame" ? await shot("breakpoint", region) : undefined,
      );
      await f("断点 1 圆角").press("Escape");
      await click("撤销");
      const restored = await val("断点 1 最大宽度");
      note("断点撤销", "撤销移除", { first, restored }, restored === first);
      await enter("断点 1 圆角", 26);
      await enter("断点 1 不透明度", 73);
      const actual = await save();
      const rules = targets.map(
        (t) => actual.nodes.find((n) => n.id === t).style.layoutBreakpoints,
      );
      note(
        "断点覆盖",
        "输入圆角 26 和不透明度 73%，回读设计文件",
        rules,
        rules.every((rs) =>
          rs?.some((r) => r.radius === 26 && r.opacity === 0.73),
        ),
      );
      await click("撤销");
      await click("撤销");
      await click("撤销");
      await click("撤销");
    }
  }
  if (targets.length === 1) {
    const section = panel.locator(".fp-guides-section");
    const old = await section.locator(".fp-guide-card").count();
    const add = b("添加布局参考网格");
    if (await add.isDisabled()) {
      note("布局参考网格", "检查添加按钮", "不可编辑", "禁用");
    } else {
      await add.click();
      const field = section.getByLabel("列数", { exact: true });
      const focus = await field.evaluate((e) => document.activeElement === e);
      await enter("列数", 6, "Escape", section);
      const cancelled = await field.inputValue();
      await enter("列数", 9, "Enter", section);
      const count = await field.inputValue();
      await click("撤销");
      const undo = await field.inputValue();
      note(
        "布局参考网格",
        "新建后确认列数聚焦，Esc、合法提交、撤销",
        { old, focus, cancelled, count, undo },
        focus && cancelled === "12" && count === "9" && undo === "12",
      );
      await click("撤销");
      note(
        "布局参考网格",
        "再撤销一次移除新增网格",
        { old, now: await section.locator(".fp-guide-card").count() },
        old === (await section.locator(".fp-guide-card").count()),
      );
    }
  }
  if (id === "section") return;
  const flow = ["row", "column", "grid", "multi-layout"].includes(id);
  if (instance) {
    const disabled = await Promise.all(
      ["水平排列", "垂直排列", "网格布局"].map((s) => b(s).isDisabled()),
    );
    note(
      "布局方向",
      "检查实例布局限制",
      disabled,
      disabled.every(Boolean) ? "禁用" : false,
    );
    return;
  }
  if (!flow) await click("水平排列");
  for (const n of [
    "上左对齐",
    "上中对齐",
    "上右对齐",
    "中左对齐",
    "中中对齐",
    "中右对齐",
    "下左对齐",
    "下中对齐",
    "下右对齐",
  ]) {
    await click(n);
    const pressed = await b(n).getAttribute("aria-pressed");
    note("容器内对齐", n, { pressed }, pressed === "true");
  }
  const edges = ["左边距", "上边距", "右边距", "下边距"];
  if (!(await f(edges[0]).isVisible())) await click("独立内边距");
  for (const [i, n] of edges.entries()) await enter(n, 3 + i);
  const values = () => Promise.all(edges.map((n) => val(n)));
  const before = await values();
  await click("独立内边距");
  const mixed = await f("内边距").getAttribute("placeholder");
  await click("独立内边距");
  const after = await values();
  note(
    "独立内边距",
    "四边分别输入 3、4、5、6，收起再展开",
    { before, mixed, after },
    before.join() === "3,4,5,6" && after.join() === before.join(),
    id === "row" ? await shot("insets") : undefined,
  );
  await click("撤销");
  const undone = await values();
  note(
    "独立内边距",
    "撤销最后一边，检查其余三边",
    undone,
    undone.slice(0, 3).join() === "3,4,5" && undone[3] !== "6",
  );
  if (id !== "grid") await click("网格布局");
  if (await panel.locator(".track-editor").count()) {
    const tracks = await details(/网格轨道/);
    for (const [axis, name] of [
      ["column", "列"],
      ["row", "行"],
    ]) {
      await f("轨道方向").selectOption(axis);
      const before = await tracks.locator(".track-row").count();
      await click("添加" + name + "轨道");
      const end = "第 " + (before + 1) + " " + name;
      await f(end + "模式").selectOption("px");
      await enter(end + "尺寸", 23, "Escape");
      const original = await val(end + "尺寸");
      await enter(end + "尺寸", 36);
      const entered = await val(end + "尺寸");
      await click("撤销");
      const undone = await val(end + "尺寸");
      await click("删除" + end);
      note(
        "网格" + name + "轨道",
        "新增，固定 px，取消、提交、撤销并删除",
        { before, original, entered, undone },
        original === undone &&
          entered === "36" &&
          (await tracks.locator(".track-row").count()) === before,
      );
    }
  }
}

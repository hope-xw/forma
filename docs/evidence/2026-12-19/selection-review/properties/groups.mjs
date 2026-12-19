export const ids = ["group", "mask", "boolean", "component-set"];
export default async function ({
  id,
  doc,
  panel,
  b,
  f,
  page,
  val,
  pick,
  click,
  enter,
  save,
  note,
  shot,
}) {
  const children = doc.nodes.filter((n) => n.parentId === id);
  const read = async () => {
    const data = await save();
    return data.nodes
      .filter((n) => n.id === id || n.parentId === id)
      .map((n) => ({
        id: n.id,
        width: n.style.width,
        height: n.style.height,
        x: n.style.x,
        y: n.style.y,
      }));
  };
  const base = await read();
  await enter("宽度", 177);
  const after = await read();
  const equal = (n, m) => Math.abs(n - m) < 0.00001;
  const child = after.filter((n) => n.id !== id);
  const union =
    Math.max(...child.map((n) => n.x + n.width)) -
    Math.min(...child.map((n) => n.x));
  const height =
    Math.max(...child.map((n) => n.y + n.height)) -
    Math.min(...child.map((n) => n.y));
  note(
    "子层尺寸",
    "输入宽度 177，保存并计算子层边界并集",
    { after, union, height },
    equal(union, 177) &&
      equal(after.find((n) => n.id === id).width, 177) &&
      child.every(
        (n) => n.height === children.find((c) => c.id === n.id).style.height,
      ),
  );
  await click("锁定宽高比");
  await enter("高度", height * 2);
  const doubled = await read();
  note(
    "等比缩放",
    "锁定宽高比，高度翻倍，读取每个子层宽高",
    doubled,
    doubled.every(
      (n) =>
        equal(n.width, 2 * after.find((c) => c.id === n.id).width) &&
        equal(n.height, 2 * after.find((c) => c.id === n.id).height),
    ),
  );
  await click("撤销");
  const first = await read();
  await click("撤销");
  const second = await read();
  note(
    "组合撤销",
    "撤销等比缩放，再撤销宽度，逐层对照坐标与尺寸",
    { first, second },
    JSON.stringify(first) === JSON.stringify(after) &&
      JSON.stringify(second) === JSON.stringify(base),
  );
  await pick(children[0].id);
  await click("切换图层锁定");
  await pick(id);
  const disabled = await Promise.all(
    ["宽度", "高度"].map((n) => f(n).isDisabled()),
  );
  const handles = await page.locator(".app:visible .resize-handle").count();
  note(
    "锁定子层",
    "单独锁定第一个子层，回到外层检查尺寸输入和画布手柄",
    { disabled, handles },
    disabled.every(Boolean) && handles === 0 ? "禁用" : false,
    id === "boolean" ? await shot("locked") : undefined,
  );
  await click("撤销");
  await pick(id);
  note(
    "解锁",
    "撤销锁定后回选检查能编辑",
    await val("宽度"),
    (await f("宽度").isEnabled()) && (await f("高度").isEnabled()),
  );
}

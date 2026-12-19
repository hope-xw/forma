export default async ({ pick, panel, b, click, f, select, shot, note }) => {
  const g = "蒙版",
    box = panel.locator(".object-actions-bar");
  await pick("rectangle", "ellipse");
  await click("用作矢量蒙版");
  note(
    g,
    "矢量蒙版",
    "多选形状设为蒙版",
    "出现解除蒙版 " + (await b("解除蒙版").isVisible()),
  );
  await click("解除蒙版");
  note(
    g,
    "矢量蒙版",
    "解除",
    "解除按钮还显示 " + (await b("解除蒙版").isVisible()),
  );
  await pick("image", "effects");
  await click("用作位图蒙版");
  note(
    g,
    "位图蒙版",
    "选中有图像的底层和矩形",
    "默认 " + (await f("蒙版类型").inputValue()),
    (await f("蒙版类型").inputValue()) === "alpha" ? "通过" : "问题",
    await shot("mask", box),
  );
  for (const m of ["luminance", "vector", "alpha"])
    await select(g, "蒙版类型", m);
  await click("解除蒙版");
  await click("撤销");
  note(
    g,
    "位图蒙版",
    "解除后撤销",
    "类型 " + (await f("蒙版类型").inputValue()),
  );
};

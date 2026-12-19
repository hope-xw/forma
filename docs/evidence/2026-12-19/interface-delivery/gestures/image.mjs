export default async ({
  page,
  app,
  b,
  f,
  click,
  wait,
  key,
  crop,
  pick,
  shot,
  note,
  point,
  drag,
}) => {
  const handle = (x) => crop.locator('[data-crop-handle="' + x + '"]'),
    status = (ok) => (ok ? "通过" : "问题");
  const data = async () =>
    Promise.all(
      ["水平焦点", "垂直焦点", "裁切倍率"].map(
        async (n) => +(await f(n).inputValue()),
      ),
    );
  const state = async () => (await data()).join(" / ");
  const initial = await state(),
    open = async () => {
      if (!(await crop.isVisible())) {
        await click("在画布裁切");
        await crop.waitFor();
      }
    };
  const restore = async (id) => {
    await click("撤销");
    await wait();
    const cur = await state();
    note(
      id,
      "单击撤销",
      "恢复到 " + cur + "，仍在裁切 " + (await crop.isVisible()),
      status(cur === initial),
    );
    if (cur !== initial) throw Error("unexpected crop " + cur);
    await open();
  };
  note(
    "基准",
    "填充图片后设为 2 倍，再点在画布裁切",
    "水平焦点 / 垂直焦点 / 倍率为 " +
      initial +
      "，手柄 " +
      (await crop.locator("[data-crop-handle]").count()),
    "通过",
    await shot("crop-start"),
  );
  const selected = {};
  for (const [id, label] of Object.entries({
    nw: "左上",
    ne: "右上",
    sw: "左下",
    se: "右下",
    n: "上",
    s: "下",
    w: "左",
    e: "右",
  })) {
    const el = handle(id),
      dx = id.includes("w") ? -56 : id.includes("e") ? 56 : 0,
      dy = id.includes("n") ? -36 : id.includes("s") ? 36 : 0;
    const center = await point(el),
      hit = await page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.dataset.cropHandle,
        center,
      );
    let preview;
    await drag(el, dx, dy, {
      held: async () => {
        preview = await state();
      },
    });
    const next = await state();
    selected[id] = next;
    note(
      label + "手柄",
      "自 2 倍向外拖动 (" + dx + ", " + dy + ") px",
      "命中 " + hit + "，拖动预览 " + preview + "，松手 " + next,
      status(hit === id && next === preview && next.endsWith(" / 2.2")),
      ["nw", "se"].includes(id) ? await shot("crop-" + id) : undefined,
    );
    await restore(label + "手柄");
  }
  note(
    "对角缩放",
    "比较四角同百分比向外拖动",
    "左上 " +
      selected.nw +
      "，右下 " +
      selected.se +
      "，左下 " +
      selected.sw +
      "，右上 " +
      selected.ne,
    status(
      selected.nw === "54.2 / 53.9 / 2.2" &&
        selected.ne === "45.8 / 53.9 / 2.2" &&
        selected.sw === "54.2 / 46.1 / 2.2" &&
        selected.se === "45.8 / 46.1 / 2.2",
    ),
  );
  await drag(handle("nw"), -56, -36, { mod: "Alt" });
  note(
    "中心缩放",
    "按住 Alt 拖动左上角",
    "焦点及倍率 " + (await state()),
    status((await state()) === "50 / 50 / 2.2"),
    await shot("crop-center"),
  );
  await restore("中心缩放");
  let dragging;
  await drag(handle("nw"), -56, -36, {
    held: async () => (dragging = await state()),
    press: "Escape",
  });
  note(
    "拖动取消",
    "拖左上角，松鼠标前按 Esc",
    "预览 " +
      dragging +
      "，松开后 " +
      (await state()) +
      "，还在裁切 " +
      (await crop.isVisible()),
    status((await state()) === initial && !(await crop.isVisible())),
  );
  await open();
  await drag(crop, 56, 36);
  const moved = await state();
  note(
    "平移",
    "中央向右 56、向下 36 px",
    "焦点与倍率 " + moved,
    status((await data())[0] < 50 && (await data())[1] < 50),
    await shot("crop-pan"),
  );
  await key("Escape");
  const afterEsc = await state();
  note(
    "松手后退出",
    "松手后按 Esc",
    "退出 " + !(await crop.isVisible()) + "，值 " + afterEsc,
    status(afterEsc === moved && !(await crop.isVisible())),
  );
  await restore("平移");
  await click("重做");
  await wait();
  note(
    "恢复",
    "单击重做",
    "恢复 " + (await state()),
    status((await state()) === moved),
  );
  await restore("重做后");
  const focused = await page.evaluate(() =>
    document.activeElement?.getAttribute("aria-label"),
  );
  const x1 = await f("X").inputValue();
  await key("Shift+ArrowRight");
  const probe = await state(),
    x2 = await f("X").inputValue();
  note(
    "撤销后方向键",
    "撤销后保持当前焦点，按 Shift+右",
    "当前焦点 " +
      focused +
      "，图层 X 从 " +
      x1 +
      " 到 " +
      x2 +
      "，图像焦点和倍率 " +
      probe,
    status(focused === "画布裁切" && x1 === x2 && probe === "60 / 50 / 2"),
    await shot("crop-focus-arrow"),
  );
  await key("Enter");
  const afterEnter = await state();
  note(
    "撤销后的键盘焦点",
    "点击工具栏撤销后，按 Shift+右再按 Enter",
    "焦点 " +
      focused +
      "，回车后图层 X 为 " +
      (await f("X").inputValue()) +
      "，裁切参数 " +
      afterEnter +
      "，裁切仍打开 " +
      (await crop.isVisible()),
    status(!(await crop.isVisible()) && afterEnter === probe),
    await shot("crop-focus"),
  );
  await restore("快捷调整后");
  await click("重做");
  await wait();
  const active = await page.evaluate(() =>
    document.activeElement?.getAttribute("aria-label"),
  );
  note(
    "重做后的键盘焦点",
    "点击重做",
    "焦点 " + active + "，裁切值 " + (await state()),
    status(active === "画布裁切" && (await state()) === probe),
  );
  await restore("再次重做");
  await b("撤销").focus();
  await key("Shift+ArrowRight");
  note(
    "工具栏按键隔离",
    "主动聚焦工具栏撤销按钮后按 Shift+右",
    "图层 X " + (await f("X").inputValue()) + "，裁切值 " + (await state()),
    status((await f("X").inputValue()) === x1 && (await state()) === initial),
  );
  await crop.click();
  await key("Shift+ArrowRight");
  await key("Shift+=");
  note(
    "快捷调整",
    "依次按 Shift+右、Shift+=",
    "焦点及倍率 " + (await state()),
    status((await data())[0] === 60 && (await data())[2] === 3),
  );
  await key("Enter");
  note(
    "确定",
    "按 Enter",
    "退出 " + !(await crop.isVisible()) + "，保留 " + (await state()),
    status(!(await crop.isVisible())),
  );
  await click("撤销");
  await wait();
  note(
    "逐步撤销",
    "一次撤销",
    "值 " + (await state()),
    status((await state()) === "60 / 50 / 2"),
  );
  await restore("第二次撤销");
  await drag(handle("n"), 0, -36);
  const before = await state();
  await pick("rectangle");
  const still = await crop.isVisible();
  await pick("image");
  const now = await state();
  note(
    "切层",
    "拖上边后选矩形，再选回图片",
    "矩形上仍在裁切 " +
      still +
      "，切回图片仍在裁切 " +
      (await crop.isVisible()) +
      "，值 " +
      now,
    status(!still && !(await crop.isVisible()) && now === before),
    await shot("crop-return"),
  );
  await restore("切层后");
  await drag(handle("se"), 56, 36);
  await crop.dblclick();
  await wait();
  note(
    "双击完成",
    "拖右下松手并双击图片",
    "退出 " + !(await crop.isVisible()) + "，值 " + (await state()),
    status(!(await crop.isVisible()) && (await state()) === selected.se),
  );
  await restore("双击后");
  await click("在画布裁切");
  note(
    "再次点击裁切按钮",
    "从右栏退出",
    "退出 " + !(await crop.isVisible()) + "，值 " + (await state()),
    status(!(await crop.isVisible())),
  );
};

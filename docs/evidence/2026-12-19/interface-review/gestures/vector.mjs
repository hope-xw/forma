export default async ({
  page,
  app,
  b,
  f,
  click,
  wait,
  key,
  surf,
  pick,
  shot,
  note,
  point,
  drag,
}) => {
  const anchors = surf.locator(".vector-anchor"),
    a = (i) => anchors.nth(i),
    positions = async () =>
      anchors.evaluateAll((els) =>
        els.map((e) => {
          const b = e.getBoundingClientRect();
          return [
            Math.round(b.x + b.width / 2),
            Math.round(b.y + b.height / 2),
          ];
        }),
      ),
    paths = async () =>
      surf
        .locator("g>path")
        .evaluateAll((els) => els.map((e) => e.getAttribute("d"))),
    attrs = async () =>
      Promise.all(
        ["X", "Y", "宽度", "高度"].map(async (s) => await f(s).inputValue()),
      ),
    status = (v) => (v ? "通过" : "问题");
  const open = async () => {
    if (!(await surf.isVisible())) {
      await click("编辑锚点");
      await surf.waitFor();
      await wait();
    }
  };
  const orig = await positions(),
    initial = await paths(),
    box = await attrs(),
    diff = async () =>
      (await positions()).map(([x, y], i) => [x - orig[i][0], y - orig[i][1]]),
    same = (x, y) => JSON.stringify(x) === JSON.stringify(y),
    changed = (d, idx, dx, dy) =>
      d.length === 5 &&
      d.every(
        ([x, y], i) =>
          Math.abs(x - (idx.includes(i) ? dx : 0)) < 1.1 &&
          Math.abs(y - (idx.includes(i) ? dy : 0)) < 1.1,
      );
  const undo = async (name) => {
    await click("撤销");
    await wait();
    await open();
    const p = await positions(),
      d = await paths(),
      v = await attrs();
    note(
      name,
      "单击撤销",
      "锚点坐标复原 " +
        same(p, orig) +
        "，两条路径复原 " +
        same(d, initial) +
        "，位置和尺寸 " +
        v.join(" / "),
      status(same(p, orig) && same(d, initial) && same(v, box)),
    );
  };
  note(
    "基准",
    "右栏进入编辑锚点，读取两个路径和五个锚点",
    "锚点 " + JSON.stringify(orig) + "，位置尺寸 " + box.join(" / "),
    "通过",
    await shot("vector-start"),
  );
  for (let i = 0; i < 5; i++) {
    const dx = i % 2 === 0 ? -20 : 30,
      dy = i % 2 === 0 ? 20 : -35;
    let preview;
    await drag(a(i), dx, dy, { held: async () => (preview = await diff()) });
    const r = await diff();
    note(
      "路径 " + (i < 3 ? 1 : 2) + " 锚点 " + (i < 3 ? i + 1 : i - 2),
      "拖动 (" + dx + ", " + dy + ") px",
      "拖动中 " +
        preview[i] +
        "，松手后 5 点位移 " +
        JSON.stringify(r) +
        "，位置尺寸 " +
        (await attrs()).join(" / "),
      status(changed(r, [i], dx, dy) && changed(preview, [i], dx, dy)),
      i === 1 ? await shot("vector-move") : undefined,
    );
    await undo("锚点 " + (i + 1));
  }
  let pre;
  await drag(a(1), 30, -35, {
    held: async () => (pre = await diff()),
    press: "Escape",
  });
  const closed = !(await surf.isVisible());
  await open();
  note(
    "进行中取消",
    "松手前按 Esc，再次点编辑锚点",
    "预览 " +
      pre[1] +
      "，已退出 " +
      closed +
      "，重新打开后所有点 " +
      JSON.stringify(await diff()),
    status(closed && same(await positions(), orig)),
  );
  await drag(a(1), 30, -35);
  const moved = await positions();
  await key("Escape");
  const finished = !(await surf.isVisible());
  await open();
  note(
    "松手后退出",
    "松手后按 Esc 再打开",
    "已退出 " + finished + "，保留移动 " + same(await positions(), moved),
    status(finished && same(await positions(), moved)),
  );
  await undo("Esc 退出后");
  await click("重做");
  await wait();
  await open();
  note(
    "恢复",
    "单击重做",
    "第二点位移 " + (await diff())[1],
    status(same(await positions(), moved)),
  );
  await undo("重做后");
  await a(0).click();
  await a(4).click({ modifiers: ["Shift"] });
  await wait();
  const count = await surf.locator("[data-selected=true]").count();
  await drag(a(4), 30, 20);
  const multi = await diff();
  note(
    "跨路径多选",
    "选第一点，Shift 加选第五点，再拖动第五点 30 / 20 px",
    "选中数 " + count + "，位移 " + JSON.stringify(multi),
    status(count === 2 && changed(multi, [0, 4], 30, 20)),
    await shot("vector-multi"),
  );
  await key("Shift+ArrowRight");
  const step = await diff();
  note(
    "多点步进",
    "按 Shift+右",
    "200% 缩放下所选点额外向右移动 " +
      (step[0][0] - multi[0][0]) +
      " px，位移 " +
      JSON.stringify(step),
    status(changed(step, [0, 4], 50, 20)),
  );
  await click("撤销");
  await wait();
  await open();
  note(
    "多点步进",
    "撤销一次",
    "恢复到拖动后 " + JSON.stringify(await diff()),
    status(same(await diff(), multi)),
  );
  await undo("多点拖动");
  const left = await point(a(0)),
    right = await point(a(1));
  const midpoint = left.map((v, j) => (v + right[j]) / 2);
  await drag(midpoint, 0, -42, { mod: "Alt" });
  const bent = await paths(),
    pressed = await b("弯曲工具").getAttribute("aria-pressed");
  note(
    "临时弯曲",
    "按住 Alt 拖第一段的中点向上 42 px，松开 Alt",
    "首路径 " + bent[0] + "，弯曲工具按下 " + pressed,
    status(bent[0].includes("C") && pressed === "false"),
    await shot("vector-bend"),
  );
  await undo("临时弯曲");
  await drag(a(3), 25, -30);
  const fresh = await positions();
  await key("Enter");
  const done = !(await surf.isVisible());
  await open();
  note(
    "确定",
    "拖动第二条路径的首点，按 Enter，再进入编辑",
    "已退出 " + done + "，保留位移 " + same(await positions(), fresh),
    status(done && same(await positions(), fresh)),
  );
  await pick("rectangle");
  await wait(450);
  const off = !(await surf.isVisible());
  note(
    "切换选区",
    "编辑锚点时，从左侧图层树选择矩形",
    "图层树选中矩形，矢量编辑层可见 " +
      !off +
      "，显示锚点 " +
      (await anchors.count()) +
      "，右栏位置 " +
      (await attrs()).join(" / "),
    status(off),
    await shot("vector-other"),
  );
  if (!off && (await anchors.count()) === 5) {
    const start = await positions();
    await drag(a(1), 25, -20);
    const end = await positions();
    const active = await app
      .locator(".layer-row.active")
      .evaluateAll((els) => els.map((e) => e.dataset.layerId));
    note(
      "切层后移动锚点",
      "保持刚才的矩形选区，拖旧矢量第二点 25 / -20 px",
      "锚点从 " +
        start[1] +
        " 到 " +
        end[1] +
        "，图层树当前 " +
        active.join("、"),
      !same(start, end) && active.includes("rectangle") ? "问题" : "部分",
      await shot("vector-other-drag"),
    );
    if (!same(start, end)) {
      await click("撤销");
      await wait();
    }
  }
  await pick("vector");
  const closedBack = !(await surf.isVisible());
  await open();
  note(
    "切层",
    "点矩形再回到矢量，检查路径",
    "矩形退出编辑 " +
      off +
      "，重新选回处于普通模式 " +
      closedBack +
      "，位置保留 " +
      same(await positions(), fresh),
    status(off && closedBack && same(await positions(), fresh)),
  );
  await undo("跨层返回");
};

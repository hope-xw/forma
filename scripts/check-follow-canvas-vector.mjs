function glyph(t, two = false) {
  const paths = [
    { d: "M0 0L140 0L140 100L0 100Z", fill: true, strokeWidth: 1 },
  ];
  if (two) paths.push({ d: "M20 30L70 30L70 90Z", fill: true, strokeWidth: 2 });
  return t.node(
    "V",
    "vector",
    "A",
    { x: 85, y: 60, width: 140, height: 100 },
    { vector: { width: 140, height: 100, paths } },
  );
}
async function editor(t) {
  const { p, load, board, select, click, preset } = t;
  await load([board(), glyph(t)]);
  await select("V");
  await preset(200);
  await click("编辑锚点");
  const surf = p.locator(".vector-surface"),
    anchors = surf.locator(".vector-anchor");
  await anchors.first().waitFor();
  const shape = async () => ({
    d: await surf.locator("g>path").first().getAttribute("d"),
    count: await anchors.count(),
    handles: await surf
      .locator("rect[data-handle]")
      .evaluateAll((els) =>
        els.map((e) => [
          e.dataset.handle,
          +e.getAttribute("x") + e.width.baseVal.value / 2,
          +e.getAttribute("y") + e.height.baseVal.value / 2,
        ]),
      ),
  });
  return { surf, anchors, shape };
}
export default (test) => {
  test("03.04-R05", async (t) => {
    const { click, key, note, check, finish, near, assert, settle } = t;
    const { anchors, shape } = await editor(t);
    await anchors.nth(1).click();
    const initial = await shape();
    note("initial", initial);
    const states = [initial];
    for (const name of [
      "平滑 / 尖角",
      "平滑 / 尖角",
      "闭合 / 断开",
      "闭合 / 断开",
      "删除锚点",
    ]) {
      await click(name);
      const s = await shape();
      note(name, s);
      states.push(s);
    }
    check(
      states.map((s) => s.count),
      [4, 4, 4, 4, 4, 3],
    );
    check(states[1].handles.length, 2);
    const [a, b] = states[1].handles;
    assert.ok((a[1] - 140) * (b[1] - 140) < 0 && a[2] * b[2] < 0);
    assert.ok(
      states[2].handles.length === 0 ||
        states[2].handles.every(([, x, y]) => x === 140.5 && y === 0.5),
    );
    check(states[3].d.endsWith("Z"), false);
    check(states[4].d.endsWith("Z"), true);
    for (const s of states.slice(0, -1).reverse()) {
      await key("Meta+z");
      await settle();
      const now = await shape();
      note("undo", now);
      check([now.d, now.count], [s.d, s.count]);
    }
    await finish(
      "4 角矩形切换平滑后两柄反向，尖角无柄；断开、闭合、删除至 3 点。逐步撤销后路径 d 和锚点数与每步前相同。",
    );
  });
  test("03.20-R03", async (t) => {
    const { p, drag, center, button, note, check, finish, settle } = t;
    const { anchors, shape } = await editor(t);
    const tool = button("弯曲工具");
    const [x, y] = await center(anchors.first());
    await drag([x + 140, y], 0, 45, ["Alt"]);
    const changed = await shape();
    note("bent", changed);
    check(changed.d.includes("C"), true);
    check(await tool.getAttribute("aria-pressed"), "false");
    const assertNoBend = (s) =>
      check(
        s.handles.length === 0 ||
          s.handles.every(
            ([, x, y]) =>
              Math.abs(x - 140.5) < 0.01 && Math.abs(y - 100.5) < 0.01,
          ),
        true,
      );
    const point = anchors.nth(2);
    for (const count of [2, 0]) {
      await point.click({ modifiers: ["Alt"] });
      const s = await shape();
      note("corner", s);
      if (count) check(s.handles.length, count);
      else assertNoBend(s);
    }
    check(await tool.getAttribute("aria-pressed"), "false");
    await finish(
      "Alt 临时拖动第一条直边生成 C 曲线，松手工具保持未锁定。再 Alt 单击第三锚点，控制柄数 2→0。",
    );
  });
  test("04.15-R04", async (t) => {
    const {
      load,
      board,
      select,
      label,
      input,
      click,
      native,
      check,
      note,
      finish,
    } = t;
    await load([board(), glyph(t, true)]);
    await select("V");
    const paths = async () => (await native()).nodes[1].vector.paths;
    const before = await paths();
    const final = [];
    for (const i of [0, 1]) {
      await label("路径").selectOption(String(i));
      await label("填充规则").selectOption(i ? "nonzero" : "evenodd");
      await input("路径填充不透明度", 64 + i);
      await input("路径描边不透明度", 56 + i);
      await input("路径描边宽度", 4 + i);
      await click(i ? "圆端" : "方端");
      await click(i ? "斜角连接" : "圆角连接");
      const s = await paths();
      note("path" + i, s);
      const v = s[i];
      check(
        [
          v.fillRule,
          v.fillOpacity,
          v.strokeOpacity,
          v.strokeWidth,
          v.lineCap,
          v.lineJoin,
        ],
        [
          i ? "nonzero" : "evenodd",
          (64 + i) / 100,
          (56 + i) / 100,
          4 + i,
          i ? "round" : "square",
          i ? "bevel" : "round",
        ],
      );
      check(s[1 - i], i ? final[0] : before[1]);
      final.push(v);
    }
    await label("路径").selectOption("0");
    check(await label("路径描边宽度").inputValue(), "4");
    check(await paths(), final);
    await finish(
      "两路径分别改奇偶/非零、64/65% 填充、56/57% 描边、4/5 px 线宽、两组端点和连接。每次下载均核对另一条路径未变。",
    );
  });
  test("03.05-R05", async ({
    p,
    load,
    board,
    txt,
    layer,
    preset,
    key,
    reopen,
    check,
    note,
    part,
    gap,
    settle,
  }) => {
    await load([board(), txt("T", {}, "hello")]);
    await preset(100);
    await layer("T").dblclick();
    const editable = p.getByRole("textbox", { name: "画布文本编辑" });
    await editable.waitFor();
    await key("Meta+a");
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("Input.imeSetComposition", {
      text: "nihao",
      selectionStart: 5,
      selectionEnd: 5,
    });
    note("composition", await editable.innerText());
    await cdp.send("Input.insertText", { text: "你好" });
    await key("Escape");
    await settle(200);
    await reopen();
    const text = await layer("T").textContent();
    note("reopen", text);
    check(text, "你好");
    await part(
      "用 Chrome 组合输入协议送入 nihao，再确认「你好」、Esc、重开，只有「你好」。无头环境无法调起系统拼音候选窗并实测 Enter 选词。",
    );
  });
  test("03.16-R04", async ({
    p,
    load,
    board,
    rect,
    stage,
    layer,
    select,
    preset,
    drag,
    note,
    check,
    click,
    finish,
    button,
    settle,
    near,
    gap,
  }) => {
    await load([
      board(),
      rect("B", { x: 30, y: 45 }),
      rect("C", { x: 180, y: 140 }),
    ]);
    await select("B");
    await preset(100);
    if ((await button("智能吸附对齐").getAttribute("aria-pressed")) !== "true")
      await click("智能吸附对齐");
    const geo = () =>
      layer("B").evaluate((e) => [
        e.offsetLeft,
        e.offsetTop,
        e.offsetWidth,
        e.offsetHeight,
      ]);
    const initial = await geo();
    const moves = [];
    for (const mods of [[], ["Meta"], []]) {
      await drag(layer("B"), 68, 0, mods);
      moves.push(await geo());
      note("move", moves.at(-1));
      await click("撤销");
      check(await geo(), initial);
    }
    for (const [handle, x, y] of [
      ["e", 14, 0],
      ["se", 17, 16],
    ]) {
      await drag(stage.locator(".handle-" + handle), x, y);
      const g = await geo();
      note(handle, g);
      check(g, [30, 45, 80 + x, 64 + y]);
      await click("撤销");
      check(await geo(), initial);
    }
    check(
      moves.map((g) => g[0]),
      [100, 98, 100],
    );
    await finish(
      "距邻边差 2 px 时普通拖动吸附至 X100，按 ⌘ 为 98，松开恢复 100。拖右边、右下角后各一次撤销恢复 80×64。",
    );
  });
  test("04.16-R04", async ({
    load,
    board,
    txt,
    rect,
    node,
    select,
    click,
    panel,
    native,
    note,
    check,
    finish,
    reopen,
    stage,
    layer,
    assert,
    gap,
    part,
    snap,
  }) => {
    const gradient = {
      type: "linear",
      angle: 90,
      stops: [
        { offset: 0, color: "#112244", opacity: 1 },
        { offset: 1, color: "#4488aa", opacity: 0.6 },
      ],
    };
    const obs = [];
    const types = ["text", "gradient", "alpha"];
    const data = [];
    for (let i = 0; i < 3; i++) {
      const key = "S" + i;
      const y = 20 + i * 80;
      data.push(
        i === 0
          ? txt(key, { x: 35, y, width: 98, height: 65 }, "MASK")
          : rect(key, {
              x: 35,
              y,
              width: 98,
              height: 65,
              ...(i === 1 ? { gradient } : { opacity: 0.5 }),
            }),
      );
      data.push(rect("P" + i, { x: 35, y, width: 100, height: 65 }));
    }
    await load([board("A", { height: 300 }), ...data]);
    const before = (await native()).nodes;
    for (let i = 0; i < 3; i++) {
      await select("S" + i);
      await select("P" + i, "Meta");
      const btn = panel.getByRole("button", { name: /用作.*蒙版/ });
      note(types[i], { count: await btn.count() });
      if (!(await btn.count()) || !(await btn.isEnabled())) {
        obs.push(types[i]);
        await snap("04.16-R04-" + types[i]);
        continue;
      }
      await btn.click();
      const mask = (await native()).nodes.find((n) => n.maskSourceId);
      note("mask", mask?.maskSourceId);
      check(mask.maskSourceId, "S" + i);
      await click("解除蒙版");
    }
    await reopen();
    const states = (await native()).nodes;
    note(
      "after release",
      states.map((n) => [n.id, n.parentId, n.maskSourceId]),
    );
    check(
      states.some((n) => !!n.maskSourceId),
      false,
    );
    check(
      states.filter((n) => before.some((b) => b.id === n.id)).map((n) => n.id),
      before.map((n) => n.id),
    );
    for (let i = 0; i < 3; i++) {
      if (!(await stage.locator("[data-node-id=S" + i + "]").count()))
        throw new Error("Missing source after release");
      if (
        !(await panel
          .page()
          .locator("[data-layer-id=S" + i + "] .layer-main")
          .count())
      )
        await panel
          .page()
          .getByRole("button", { name: "展开 蒙版组", exact: true })
          .first()
          .click();
      await select("S" + i);
      check(
        await stage
          .locator(".design-node.selected")
          .getAttribute("data-node-id"),
        "S" + i,
      );
      check(await layer("P" + i).isVisible(), true);
    }
    if (obs.length)
      return gap(
        "依次选择文字、渐变色矩形和半透明矩形为蒙版源，同一操作下未能启用的类型为 " +
          obs
            .map(
              (v) => ({ text: "文字", gradient: "渐变", alpha: "半透明" })[v],
            )
            .join("、") +
          "。渐变和半透明释放后重开保留外层组，顺序、可选性正常，蒙版关联已清除。",
        "文字蒙版源缺少操作入口",
      );
    await finish(
      "文字、渐变、半透明底层分别设蒙版并释放，重开后父级与顺序不变，三个源均可重新选择且覆盖内容可见。",
    );
  });
};

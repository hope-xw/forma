export default (test) => {
  test("03.01-R04", async ({
    load,
    board,
    stage,
    select,
    key,
    settle,
    box,
    layer,
    near,
    note,
    finish,
    assert,
  }) => {
    await load([board(), board("B", { x: 1050 })]);
    await select("A");
    await stage.focus();
    const a = [];
    for (const k of ["1", "2", "0"]) {
      await key("Shift+Digit" + k);
      await settle(220);
      const b = await box(layer("A")),
        viewport = await box(stage),
        zoom = +(await stage.getAttribute("data-zoom"));
      note(k, { b, viewport, zoom });
      near(b.width, 360 * zoom);
      near(b.height, 240 * zoom);
      if (k === "1") {
        const end = await box(layer("B"));
        assert.ok(
          b.x >= viewport.x && end.x + end.width <= viewport.x + viewport.width,
        );
      }
      if (k === "2") {
        near(b.x + b.width / 2, viewport.x + viewport.width / 2, 3);
        near(b.y + b.height / 2, viewport.y + viewport.height / 2, 30);
      }
      a.push(zoom);
    }
    assert.ok(a[0] < a[1]);
    near(a[2], 1, 0.001);
    await finish(
      "两块画板跨 1410 px。⇧1 全部进入视口，⇧2 将 A 居中，⇧0 还原 360×240，实测倍率 " +
        a.map((n) => n.toFixed(3)).join(" → "),
    );
  });
  test("03.01-R05", async ({
    load,
    p,
    drag,
    panel,
    box,
    reopen,
    note,
    check,
    finish,
  }) => {
    await load();
    const s = p.getByRole("separator", { name: "属性栏宽度" });
    const w = async () => Math.round((await box(panel)).width);
    await s.press("Home");
    const min = await w();
    await drag(s, -48, 0);
    const changed = await w();
    await reopen();
    const a = [await w()];
    for (const k of [
      "ArrowLeft",
      "Shift+ArrowLeft",
      "ArrowRight",
      "Shift+ArrowRight",
      "End",
      "Home",
    ]) {
      await s.press(k);
      a.push(await w());
    }
    note("widths", { min, changed, a });
    check(changed, min + 48);
    check(a, [
      changed,
      changed + 8,
      changed + 40,
      changed + 32,
      changed,
      +(await s.getAttribute("aria-valuemax")),
      min,
    ]);
    await finish(
      "属性栏拖宽 48 后刷新保留，← 和 ⇧← 分别加 8、32，反向还原。Home / End 达 " +
        min +
        " / " +
        a[5] +
        " px。",
    );
  });
  test("03.01-R06", async ({
    load,
    p,
    stage,
    layer,
    select,
    click,
    button,
    panel,
    key,
    drag,
    box,
    note,
    check,
    near,
    finish,
    settle,
  }) => {
    await load();
    await click("绘制矩形 R");
    await stage.focus();
    const b = await box(layer("A")),
      v = await box(stage);
    await drag([v.x + 135, v.y + 182], 38, 29, ["Space"]);
    const a = await box(layer("A"));
    note("pan", {
      b,
      a,
      tool: await button("绘制矩形 R").getAttribute("aria-pressed"),
    });
    near(a.x - b.x, 38);
    near(a.y - b.y, 29);
    check(await button("绘制矩形 R").getAttribute("aria-pressed"), "true");
    await key("v");
    await select("B");
    await click("图层与资源面板");
    for (const hidden of [true, false]) {
      await key("Meta+Backslash");
      await settle(160);
      check(await panel.isVisible(), !hidden);
    }
    check(
      await p.locator('.app:visible [data-layer-id="B"]').isVisible(),
      false,
    );
    check(await panel.getByLabel("名称", { exact: true }).inputValue(), "B");
    await finish(
      "矩形工具下空格平移 38×29 px，松手恢复矩形。收左栏后两次 ⌘\\，左栏仍收起，右栏仍选 B。",
    );
  });
  test("03.11-R02", async ({
    load,
    p,
    button,
    click,
    key,
    note,
    check,
    finish,
    preset,
    stage,
  }) => {
    await load();
    const trigger = button("缩放与视图选项");
    await trigger.focus();
    await key("Enter");
    await p.getByRole("menu").waitFor();
    await key("ArrowDown");
    note(
      "afterArrowDown",
      await p.evaluate(() => document.activeElement.getAttribute("aria-label")),
    );
    await key("Tab");
    const states = [];
    for (const k of ["Home", "ArrowDown", "ArrowUp", "End", "Home", "Escape"]) {
      await key(k);
      states.push(
        await p.evaluate(
          () =>
            document.activeElement.getAttribute("aria-label") ||
            document.activeElement.textContent,
        ),
      );
    }
    note("active", states);
    check(states.slice(0, 3), ["缩放至 25%", "缩放至 50%", "缩放至 25%"]);
    check(states[3].includes("隐藏界面"), true);
    check(states.slice(4), ["缩放至 25%", "缩放与视图选项"]);
    check(await p.getByRole("menu").count(), 0);
    await preset(50);
    check((await trigger.getAttribute("title")).includes("50%"), true);
    await finish(
      "Enter 打开后按 Tab 进入菜单，Home、↓、↑、End 依次聚焦 25%、50%、25%、隐藏界面。Esc 返回触发器，选择 50% 后读数及实际倍率均为 50%。",
    );
  });
  test("03.11-R03", async ({
    load,
    p,
    select,
    native,
    click,
    preview,
    check,
    note,
    finish,
    layer,
    css,
    key,
    stage,
  }) => {
    await load();
    await select("A");
    const before = await native();
    const view = async () => {
      await click("预览");
      await preview("B").waitFor();
      const data = await preview("B").screenshot({ animations: "disabled" });
      await click("关闭预览");
      return data;
    };
    const b = await view();
    await click("缩放与视图选项");
    await p.getByRole("menuitemcheckbox", { name: /轮廓线框视图/ }).click();
    await key("Escape");
    note("class", await stage.getAttribute("class"));
    check(
      (await stage.getAttribute("class")).includes("is-outline-mode"),
      true,
    );
    const a = await view();
    check(a.equals(b), true);
    check((await native()).nodes, before.nodes);
    await finish(
      "切到线框前后预览 B 的 PNG 字节一致，下载的设计节点逐项相同。",
    );
  });
  test("03.12-R05", async ({
    p,
    load,
    board,
    stage,
    size,
    settle,
    box,
    note,
    check,
    finish,
  }) => {
    const map = p.getByTestId("canvas-minimap");
    const samples = [];
    for (const count of [5, 6]) {
      await load(
        Array.from({ length: count }, (_, i) =>
          board("board" + count + "x" + i, { x: i * 420 }),
        ),
      );
      for (const [w, h] of [
        [1080, 540],
        [1079, 540],
        [1080, 539],
        [1080, 540],
      ]) {
        const b = await box(stage),
          s = p.viewportSize();
        await size(
          Math.round(s.width + w - b.width),
          Math.round(s.height + h - b.height),
        );
        await settle(240);
        const v = await box(stage);
        const seen = await map.isVisible();
        note("boundary", { count, w, h, v, seen });
        check([v.width, v.height], [w, h]);
        check(seen, count >= 6 && w >= 1080 && h >= 540);
        samples.push(seen);
      }
    }
    await finish(
      "5 和 6 个根画板各跨 4 次临界值。仅 6 板且绘图区达到 1080×540 时展开。",
    );
  });
  test("03.14-R04", async ({
    load,
    select,
    stage,
    key,
    label,
    note,
    check,
    finish,
  }) => {
    await load();
    await select("A");
    await stage.focus();
    const names = [];
    for (const k of [
      "Enter",
      "Shift+Enter",
      "Enter",
      "Escape",
      "Enter",
      "Tab",
      "Shift+Tab",
      "ArrowRight",
      "Shift+ArrowDown",
    ]) {
      await key(k);
      names.push(await label("名称").inputValue());
      note(k, names.at(-1));
    }
    const first = names[0];
    check(["B", "C"].includes(first), true);
    check(names.slice(0, 7), [
      first,
      "A",
      first,
      "A",
      first,
      first === "B" ? "C" : "B",
      first,
    ]);
    check(
      [await label("X").inputValue(), await label("Y").inputValue()],
      [first === "B" ? "31" : "166", "50"],
    );
    await finish(
      "Enter 两次进入 " +
        first +
        "，⇧Enter 和 Esc 均返回 A。Tab 来回切换兄弟，→ 加 1，⇧↓ 加 10。",
    );
  });
  test("03.16-R03", async ({
    p,
    load,
    simple,
    rect,
    select,
    preset,
    stage,
    layer,
    note,
    check,
    finish,
    settle,
  }) => {
    await load([...simple(), rect("D", { y: 151 })]);
    await select("B");
    for (const z of [100, 200]) {
      await preset(z);
      await p.keyboard.down("Alt");
      for (const [id, expected] of [
        ["A", [30, 40, 136, 250]],
        ["C", [55]],
        ["D", [47]],
      ]) {
        await layer(id).hover({ position: { x: 6, y: 8 } });
        await settle(130);
        const values = (
          await stage.locator(".measure-line span").allTextContents()
        )
          .map(Number)
          .sort((a, b) => a - b);
        note(z + id, values);
        check(values, expected);
      }
      await p.keyboard.up("Alt");
    }
    await finish(
      "100% 和 200% 下父级四边均读到 30、40、250、136；横向净距 55、纵向 47。",
    );
  });
  test("03.17-R05", async ({
    p,
    load,
    rowDoc,
    select,
    preset,
    layer,
    drag,
    key,
    click,
    note,
    css,
    check,
    finish,
    gap,
    button,
  }) => {
    await load(rowDoc());
    await select("A");
    await preset(100);
    const values = async () =>
      (
        await css(
          layer("A"),
          "paddingLeft",
          "paddingRight",
          "paddingTop",
          "paddingBottom",
        )
      ).map(parseFloat);
    const start = await values();
    const pad = p.getByTestId("autolayout-padding-left");
    const samples = [];
    for (const [mods, expected] of [
      [["Alt"], [30, 30, 20, 20]],
      [
        ["Alt", "Shift"],
        [32, 32, 32, 32],
      ],
      [["Shift"], [32, 20, 20, 20]],
    ]) {
      await drag(pad, 11, 0, mods);
      const v = await values();
      note(mods, v);
      samples.push(v);
      await click("撤销");
      check(await values(), start);
    }
    await drag(pad, 9, 0, [], () => key("Escape"));
    check(await values(), start);
    check(await button("重做").isEnabled(), true);
    check(samples, [
      [31, 31, 20, 20],
      [32, 32, 32, 32],
      [32, 20, 20, 20],
    ]);
    await finish(
      "左内距 20 拖 11，Alt 对称 31，Alt+Shift 四边 32，Shift 仅左 32。Esc 保留原值和重做。",
    );
  });
  test("03.03-R04", async ({
    p,
    load,
    board,
    preset,
    key,
    stage,
    box,
    drag,
    note,
    settle,
    check,
    near,
    finish,
    gap,
    layer,
  }) => {
    await load([board("A", { width: 540, height: 390 })]);
    await preset(100);
    const b = await box(layer("A"));
    let i = 0;
    const obs = [];
    for (const k of ["r", "o"]) {
      await key(k);
      const x = b.x + 115 + i * 260,
        y = b.y + 155;
      let mid;
      await drag([x, y], 44, 35, ["Alt"], async () => {
        mid = await stage.innerText();
      });
      const el = stage
        .locator('[data-node-type="' + (i ? "ellipse" : "rectangle") + '"]')
        .last();
      const r = await box(el);
      note(k, { mid, x, y, r });
      obs.push({
        mid,
        w: r.width,
        h: r.height,
        dx: r.x + r.width / 2 - x,
        dy: r.y + r.height / 2 - y,
      });
      i++;
    }
    if (obs.some((o) => Math.abs(o.dx) > 1 || Math.abs(o.dy) > 1))
      return gap(
        "Alt 从中心向右下拖 44×35，矩形和椭圆实测宽高 " +
          obs.map((o) => o.w + "×" + o.h).join("、") +
          "，中心偏移 " +
          obs.map((o) => [o.dx, o.dy]).join(" / ") +
          "。",
        "Alt 从中心绘制偏移",
      );
    for (const o of obs) {
      near(o.w, 88);
      near(o.h, 70);
      check(/88\s*×\s*70/.test(o.mid), true);
    }
    await finish(
      "Alt 拖 44×35，矩形与椭圆读数均为 88×70，松手后均以落笔点为中心。",
    );
  });
};

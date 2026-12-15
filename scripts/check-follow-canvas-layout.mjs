export default (test) => {
  test("04.02-R03", async ({
    load,
    select,
    label,
    input,
    drag,
    click,
    check,
    assert,
    note,
    finish,
    gap,
    native,
    settle,
    layer,
    snap,
  }) => {
    await load();
    await select("B");
    const rows = [],
      failed = [];
    for (const [name, val] of [
      ["X", 31],
      ["Y", 42],
      ["宽度", 90],
      ["高度", 60],
    ]) {
      const el = label(name);
      await input(el, val * 2 + "/2");
      check(+(await el.inputValue()), val);
      const prefix = el.locator("..").locator(".scrubbable");
      await settle(150);
      await prefix.scrollIntoViewIfNeeded();
      let during;
      await drag(prefix, 12, 0, [], async () => {
        during = +(await el.inputValue());
        note("mid", during);
        if (name === "X") await snap("04.02-R03-mid");
      });
      if (name === "X") await snap("04.02-R03-after");
      await settle(150);
      note("after", {
        draft: await el.inputValue(),
        actual: (await native()).nodes.find((n) => n.id === "B").style,
      });
      const changed = +(await el.inputValue());
      check(during, val + 6);
      if (changed === val)
        failed.push(name + " " + val + "→" + during + "→" + changed);
      else await click("撤销");
      const undone = +(await el.inputValue());
      note(name, { val, changed, undone });
      check(undone, val);
      await input(el, "9/0");
      rows.push(+(await el.inputValue()));
    }
    note("invalid", rows);
    check(rows, [31, 42, 90, 60]);
    if (failed.length)
      return gap(
        "四则运算和非法输入回滚正常。横拖标签 12 px 后，以下字段在松手时回到原值，下载 .forma 仍为原数值。" +
          failed.join("，"),
        "属性数值拖动松手后回退",
      );
    await finish(
      "X、Y、宽、高输入除法得到 31、42、90、60。每项拖标签松手后均一次撤销还原。9/0 未改写。",
    );
  });
  test("04.02-R04", async ({
    load,
    select,
    click,
    key,
    stage,
    layer,
    note,
    check,
    center,
    near,
    native,
    finish,
    settle,
  }) => {
    await load();
    await select("B");
    const c = await center(layer("B"));
    const read = async () => {
      const n = (await native()).nodes.find((n) => n.id === "B");
      const [x, y] = await center(layer("B"));
      near(x, c[0]);
      near(y, c[1]);
      return [n.style.rotation || 0, !!n.style.flipX, !!n.style.flipY];
    };
    const steps = [];
    for (const a of [
      "顺时针旋转 90°",
      "垂直翻转",
      "Shift+h",
      "Shift+v",
      "撤销",
      "撤销",
      "撤销",
      "撤销",
    ]) {
      if (a.includes("+")) {
        await stage.focus();
        await key(a);
      } else await click(a);
      await settle();
      steps.push(await read());
      note(a, steps.at(-1));
    }
    check(steps, [
      [90, false, false],
      [90, false, true],
      [90, true, true],
      [90, true, false],
      [90, true, true],
      [90, false, true],
      [90, false, false],
      [0, false, false],
    ]);
    await finish(
      "90°、垂直翻转、⇧H、⇧V 后分别核对 .forma 的旋转和翻转方向，中心未动。4 次撤销逐步复原。",
    );
  });
  test("04.03-R05", async ({
    load,
    select,
    click,
    input,
    p,
    label,
    button,
    layer,
    check,
    note,
    finish,
    gap,
  }) => {
    await load();
    await select("B");
    await click("锁定宽高比");
    await input("宽度", 100);
    check(await label("高度").inputValue(), "80");
    await click("锁定宽高比");
    const pin = async (name) => {
      const [x, y] = await button(name).evaluate((e) => {
        const b = e.getBoundingClientRect();
        return [b.x + b.width / 2, b.y + b.height / 2];
      });
      await p.mouse.click(x, y);
    };
    await pin("右侧约束");
    check(await label("水平约束").inputValue(), "end");
    await p.keyboard.down("Shift");
    await pin("左侧约束");
    await p.keyboard.up("Shift");
    check(await label("水平约束").inputValue(), "stretch");
    const read = async () =>
      layer("B").evaluate((e) => [
        e.offsetLeft,
        e.offsetWidth,
        e.parentElement.offsetWidth - e.offsetLeft - e.offsetWidth,
      ]);
    const before = await read();
    await select("A");
    await input("宽度", 420);
    const after = await read();
    note("size", { before, after });
    check(after, [before[0], 160, before[2]]);
    await finish(
      "锁比例 80×64 改为 100×80，点击右边再 ⇧点左边得到 stretch，父宽加 60 后子宽 160，两边不动。",
    );
  });
  test("04.04-R06", async ({
    load,
    select,
    key,
    stage,
    layer,
    click,
    note,
    check,
    native,
    finish,
    css,
    button,
    settle,
  }) => {
    await load();
    await select("B");
    await select("C", "Shift");
    await stage.focus();
    await key("Shift+a");
    await settle();
    const rows = async () =>
      (await native()).nodes.map((n) => [
        n.id,
        n.parentId,
        n.style.layout,
        n.style.position,
      ]);
    const wrapped = await rows();
    note("wrap", wrapped);
    const parent = wrapped.find(([id]) => !["A", "B", "C"].includes(id))[0];
    check(
      wrapped.filter(([id, p]) => p === parent).map(([id]) => id),
      ["B", "C"],
    );
    const x = () => layer("C").evaluate((e) => e.offsetTop);
    const before = await x();
    await select("B");
    await click("忽略自动布局（绝对定位）");
    const after = await x();
    note("offsetTop", { before, after });
    check(after < before, true);
    check((await css(layer("B"), "position"))[0], "absolute");
    await click("撤销");
    check(await x(), before);
    await click("撤销");
    check(
      (await rows()).map((r) => r.slice(0, 2)),
      [
        ["A", null],
        ["B", "A"],
        ["C", "A"],
      ],
    );
    await finish(
      "⇧A 后 B/C 共同进入新容器。B 绝对定位后 C 上移 " +
        (before - after) +
        " px，两步撤销分别恢复间隙和同级顺序。",
    );
  });
  test("04.05-R04", async ({
    load,
    select,
    click,
    input,
    label,
    panel,
    layer,
    css,
    check,
    note,
    finish,
    gap,
    assert,
  }) => {
    await load();
    await select("A");
    await click("网格布局");
    await panel.locator(".track-editor summary").click();
    for (const [axis, ch] of [
      ["column", "列"],
      ["row", "行"],
    ]) {
      await label("轨道方向").selectOption(axis);
      const add = "添加" + ch + "轨道";
      const n = await panel.locator(".track-row").count();
      await click(add);
      const el = "第 " + (n + 1) + " " + ch;
      check(await panel.locator(".track-row").count(), n + 1);
      const m = label(el + "模式");
      for (const mode of ["px", "fr", "auto"]) {
        await m.selectOption(mode);
        if (mode !== "auto") await input(el + "尺寸", mode === "px" ? 73 : 2);
        check(await m.inputValue(), mode);
        const actual = await css(
          layer("A"),
          axis === "column" ? "gridTemplateColumns" : "gridTemplateRows",
        );
        note(el + mode, actual);
        if (mode === "px") assert.ok(actual[0].includes("73px"));
      }
      await click("删除" + el);
      check(await panel.locator(".track-row").count(), n);
    }
    await select("B");
    for (const n of ["跨列数", "跨行数"]) {
      const values = [];
      for (const x of [1, 64, 65, 0]) {
        await input(n, x);
        values.push(+(await label(n).inputValue()));
      }
      note(n, values);
      check(values.slice(0, 2), [1, 64]);
      if (values.some((v) => v < 1 || v > 64))
        return gap(
          n + " 输入 1/64/65/0 后得到 " + values.join("/") + "。",
          "网格跨格越界",
        );
    }
    await finish(
      "行列均新增并逐项改 73px、2fr、auto，删除恢复初始数量。行列跨度 1/64 可录入，65/0 未越界。",
    );
  });
  test("04.06-R04", async ({
    load,
    board,
    select,
    panel,
    click,
    input,
    button,
    check,
    css,
    layer,
    note,
    finish,
    settle,
    label,
  }) => {
    await load([board("A", { layout: "row" })]);
    await select("A");
    await panel.getByText("容器断点", { exact: true }).click();
    await click("添加断点");
    await input("断点 1 最大宽度", 768);
    await input("断点 1 内边距", 17);
    const data = [];
    for (const w of [767, 768, 769]) {
      await input("宽度", w);
      await settle(120);
      note("width", {
        input: await label("宽度").inputValue(),
        css: await css(layer("A"), "width"),
      });
      data.push((await css(layer("A"), "paddingLeft"))[0]);
    }
    note("padding@767/768/769", data);
    check(data, ["17px", "17px", "0px"]);
    for (let i = 1; i < 8; i++) await click("添加断点");
    check(await button("添加断点").isDisabled(), true);
    await click("移除断点 5");
    check(await button("添加断点").isEnabled(), true);
    await click("添加断点");
    check(await button("添加断点").isDisabled(), true);
    await finish(
      "阈值 768 下，宽度 767/768/769 分别渲染 17/17/0 px 内距。第 8 条禁加，删第 5 条可再添加。",
    );
  });
  test("04.27-R02", async ({
    load,
    board,
    rect,
    select,
    panel,
    label,
    check,
    click,
    finish,
    gap,
    note,
  }) => {
    await load([
      board(),
      rect(
        "B",
        {},
        { control: { kind: "textfield", label: "Email", value: "hello" } },
      ),
      rect("C", { x: 165 }),
    ]);
    await select("B");
    await panel.getByText("更多属性", { exact: true }).click();
    const name = label("可访问名称");
    check(await name.inputValue(), "Email");
    await select("C", "Shift");
    const mixed = await name.isVisible();
    await select("B");
    await click("切换图层锁定");
    const disabled = await name.isDisabled();
    note("controls", { mixed, disabled });
    if (mixed || !disabled)
      return gap(
        "文本框与矩形混选时字段可见=" +
          mixed +
          "；单选锁定文本框时禁用=" +
          disabled +
          "。",
        "混选或锁定时可访问名称仍可写",
      );
    await finish(
      "文本框单选读到 Email，混选普通矩形不显示可访问名称，锁定文本框后输入禁用。",
    );
  });
  test("04.27-R03", async ({
    load,
    board,
    rect,
    select,
    click,
    p,
    preview,
    key,
    note,
    part,
    check,
  }) => {
    await load([
      board(),
      rect(
        "B",
        {},
        { control: { kind: "textfield", label: "Email", value: "hello" } },
      ),
      rect(
        "C",
        { x: 165 },
        { control: { kind: "switch", label: "News", value: true } },
      ),
    ]);
    await select("A");
    await click("预览");
    const el = p.getByRole("textbox", { name: "Email" });
    await el.focus();
    check(await el.inputValue(), "hello");
    await key("Tab");
    const sw = p.getByRole("switch", { name: "News" });
    note("keyboard+AX", {
      snapshot: await sw.ariaSnapshot(),
      active: await p.evaluate(() =>
        document.activeElement.outerHTML.slice(0, 200),
      ),
    });
    check(await sw.getAttribute("aria-checked"), "true");
    await part(
      "预览中聚焦 Email 输入框读到 hello，Tab 后记录焦点及 News 开关无障碍树，aria-checked 为 true。隔离无头浏览器不能核对系统读屏实际播报。",
    );
  });
  test("04.21-R03", async ({
    p,
    load,
    select,
    label,
    click,
    download,
    check,
    note,
    button,
    finish,
    gap,
  }) => {
    await load();
    await select("B");
    await label("导出倍率").selectOption("2");
    for (const fmt of ["jpeg", "webp"]) {
      await label("导出格式").selectOption(fmt);
      const d = await download("导出所选图层");
      const bytes = d.bytes;
      const dimensions = await p.evaluate(
        async (b64) => {
          const blob = await (
            await fetch("data:image/" + b64.type + ";base64," + b64.bytes)
          ).blob();
          const decoded = await createImageBitmap(blob);
          return [decoded.width, decoded.height, blob.type];
        },
        { type: fmt, bytes: bytes.toString("base64") },
      );
      note(fmt, {
        file: d.name,
        dimensions,
        header: bytes.subarray(0, 12).toString("hex"),
      });
      check(dimensions.slice(0, 2), [160, 128]);
      check((fmt === "jpeg" ? /\.jpe?g$/i : /\.webp$/i).test(d.name), true);
      check(
        fmt === "jpeg"
          ? bytes[0] === 255 && bytes[1] === 216
          : bytes.subarray(8, 12).toString() === "WEBP",
        true,
      );
    }
    for (let i = 1; i < 16; i++) await click("添加导出配置");
    check(await label("导出倍率 16").count(), 1);
    if (await button("添加导出配置").isEnabled())
      return gap("已有 16 条配置仍可点击新增。", "导出配置未限制数量");
    await click("移除导出配置 16");
    check(await button("添加导出配置").isEnabled(), true);
    await finish(
      "80×64 图层以 2× 分别导出 JPEG、WebP，文件后缀和签名相符，解码 160×128。第 16 组禁加，删后恢复。",
    );
  });
};

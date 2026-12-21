export default (test) => {
  test("04.08-R03", async ({
    load,
    select,
    input,
    label,
    button,
    click,
    native,
    check,
    note,
    finish,
    settle,
  }) => {
    await load();
    await select("B");
    for (const [i, type] of [
      "linear",
      "radial",
      "angular",
      "diamond",
    ].entries()) {
      await label("填充类型").selectOption(type);
      await input("色标 1 位置", i + 12);
      if ([0, 2].includes(i)) await input("渐变角度", 42 + i);
      const n = (await native()).nodes.find((n) => n.id === "B");
      const g = n.style.gradient;
      note(type, g);
      check(g.type, type);
      check(g.stops[0].offset, (i + 12) / 100);
      if ([0, 2].includes(i)) check(g.angle, 42 + i);
      await click(
        "填充 " + ["线性渐变", "径向渐变", "角度渐变", "菱形渐变"][i],
      );
      check(await button("删除色标 1").isDisabled(), true);
    }
    const add = button("添加色标");
    for (let i = 2; i < 64; i++) await add.click();
    check(await label("色标 64 位置").count(), 1);
    check(await add.isDisabled(), true);
    await click("删除色标 64");
    check(await add.isEnabled(), true);
    await finish(
      "四种渐变首色标逐项写入 12–15%，线性、角度分别写入 42°、44°。两色标禁删，64 个禁加，删到 63 恢复。",
    );
  });
  test("04.08-R04", async ({
    load,
    select,
    click,
    panel,
    label,
    check,
    button,
    native,
    note,
    finish,
    gap,
  }) => {
    await load();
    await select("B");
    await click("添加填充层");
    await click("填充层 1 设置");
    await label("填充层 1 混合模式").selectOption("multiply");
    const paints = async () =>
      (await native()).nodes.find((n) => n.id === "B").style.paints || [];
    const before = await paints();
    note("before", before);
    check(before[0].blendMode, "multiply");
    await click("删除填充层");
    check((await paints()).length, 0);
    await click("撤销");
    check(await paints(), before);
    for (let i = 1; i < 16; i++) await click("添加填充层");
    check((await paints()).length, 16);
    check(await button("添加填充层").isDisabled(), true);
    await finish(
      "将首个叠加填充改为正片叠底，删除后 .forma 无该层，撤销恢复相同 ID 和混合模式，16 层后禁加。",
    );
  });
  test("04.09-R05", async ({
    load,
    select,
    click,
    input,
    panel,
    label,
    p,
    button,
    check,
    note,
    finish,
    settle,
    gap,
  }) => {
    await load();
    await select("B");
    await click("编辑填充颜色");
    const reference = button("对比度参照背景"),
      bar = p.locator(".color-contrast-bar");
    const lum = (x) =>
      x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4;
    const trials = [];
    for (const [rgb, opacity, bg] of [
      [0, 50, 255],
      [0, 50, 30],
      [118, 100, 255],
      [119, 100, 255],
      [89, 100, 255],
      [90, 100, 255],
    ]) {
      if (
        (
          await reference.evaluate((e) => getComputedStyle(e).backgroundColor)
        ).includes("255") !==
        (bg === 255)
      )
        await reference.click();
      await input("颜色值", rgb.toString(16).padStart(2, "0").repeat(3));
      await input("颜色不透明度百分比", opacity);
      await settle();
      const value = Math.round((rgb * opacity + bg * (100 - opacity)) / 100),
        ratio = (lum(bg) + 0.05) / (lum(value) + 0.05),
        expected = [
          ratio.toFixed(2) + ":1",
          ratio >= 4.5 ? "AA ✓" : "AA ✕",
          ratio >= 7 ? "AAA ✓" : "AAA ✕",
        ];
      const actual = await bar.evaluate((el) => {
        const copy = el.cloneNode(true);
        for (const status of copy.querySelectorAll('[role="img"]'))
          status.textContent =
            status.getAttribute("aria-label") === "通过" ? "✓" : "✕";
        return copy.textContent;
      });
      note("contrast", { rgb, opacity, bg, expected, actual });
      trials.push(expected.every((text) => actual.includes(text)));
    }
    if (trials.includes(false))
      return gap(
        "手算灰阶合成后按 WCAG 比较，6 组中 " +
          trials.filter((v) => !v).length +
          " 组与界面不一致，见逐项数据。",
        "透明色对比度或分级异常",
      );
    await finish(
      "黑色 50% 对白和深灰，实测与手算相符。118/119 灰跨 AA，89/90 灰跨 AAA，均按阈值切换。",
    );
  });
  test("04.09-R06", async ({
    load,
    select,
    click,
    label,
    p,
    drag,
    box,
    button,
    check,
    note,
    part,
  }) => {
    await load();
    await select("B");
    await click("编辑填充颜色");
    for (const model of ["RGB", "HSL", "HEX"]) {
      await label("颜色模型").selectOption(model);
      check(await label("颜色模型").inputValue(), model);
    }
    for (const name of ["色相", "颜色透明度"]) {
      const el = label(name);
      const b = await box(el),
        before = await el.inputValue();
      await drag([b.x + b.width / 2, b.y + b.height / 2], -b.width * 0.25, 0);
      const after = await el.inputValue();
      note(name, { before, after });
      check(before !== after, true);
    }
    await click("使用颜色 #ffffff");
    check((await label("颜色值").inputValue()).toUpperCase(), "FFFFFF");
    const supported = await p.evaluate(() => "EyeDropper" in window);
    note("EyeDropper", {
      supported,
      disabled: await button("吸管").isDisabled(),
    });
    check(await button("吸管").isEnabled(), supported);
    const { launchQaBrowser } = await import("./qa-browser.mjs");
    const wk = await launchQaBrowser("webkit");
    try {
      const other = await wk.newPage({
        viewport: { width: 1460, height: 960 },
      });
      other.setDefaultTimeout(8000);
      await other.goto(p.url().split("?")[0] + "?editor=1");
      await other.locator(".editor-canvas [data-node-id]").first().waitFor();
      await other.locator("[data-layer-id] .layer-main").first().click();
      await other
        .getByRole("button", { name: "编辑填充颜色", exact: true })
        .first()
        .click();
      const has = await other.evaluate(() => "EyeDropper" in window);
      const eyedropper = other
        .getByRole("button", { name: /^吸管$|不支持屏幕吸管/ })
        .first();
      const state = await eyedropper.isDisabled();
      note("WebKit", { version: wk.version(), has, state });
      check([has, state], [false, true]);
    } finally {
      await wk.close();
    }
    const initial = await label("颜色值").inputValue();
    await p.evaluate(() => {
      window.EyeDropper = class {
        async open() {
          throw new DOMException("Canceled", "AbortError");
        }
      };
    });
    await click("吸管");
    check(await label("颜色值").inputValue(), initial);
    await p.evaluate(() => {
      window.EyeDropper = class {
        async open() {
          return { sRGBHex: "#1234ab" };
        }
      };
    });
    await click("吸管");
    check((await label("颜色值").inputValue()).toUpperCase(), "1234AB");
    note("controlled API", { cancel: initial, selected: "1234AB" });
    await part(
      "RGB、HSL、HEX、拖动色相和透明度、文件白色均可用。Chrome 吸管启用，WebKit 禁用。受控接口取消保留原色、回填 1234AB；系统取色浮窗实机操作未验。",
    );
  });
  test("04.13-R04", async ({
    load,
    board,
    txt,
    select,
    click,
    input,
    p,
    layer,
    preview,
    css,
    check,
    note,
    finish,
    box,
    label,
    settle,
    assert,
  }) => {
    await load([board(), txt()]);
    await select("T");
    for (const [field, v] of [
      ["字体", "Arial"],
      ["字号", 22],
      ["字重", 700],
      ["行高", 29],
      ["字距", 2],
    ])
      await input(field, v);
    for (const b of [
      "文字右对齐",
      "斜体",
      "下划线",
      "删除线",
      "切换大小写",
      "更多文字样式设置",
    ])
      await click(b);
    await p
      .locator(".type-details-popover")
      .getByRole("button", { name: "底部对齐" })
      .click();
    await p.keyboard.press("Escape");
    const read = async (el) =>
      el.evaluate((e) => {
        const first = document
          .createTreeWalker(e, NodeFilter.SHOW_TEXT)
          .nextNode();
        const s = getComputedStyle(first.parentElement);
        const r = document.createRange();
        r.selectNodeContents(first);
        const a = r.getBoundingClientRect(),
          b = e.getBoundingClientRect();
        return [
          s.fontFamily,
          s.fontSize,
          s.fontWeight,
          s.lineHeight,
          s.letterSpacing,
          s.textAlign,
          s.fontStyle,
          Array.from(e.querySelectorAll("*"))
            .concat(e)
            .map((t) => getComputedStyle(t).textDecorationLine)
            .filter((t) => t !== "none")
            .join(","),
          s.textTransform,
          Math.round((100 * (a.y - b.y)) / b.height),
        ];
      });
    const design = await read(layer("T"));
    note("design", design);
    await click("预览");
    await preview("T").waitFor();
    const live = await read(preview("T"));
    note("preview", live);
    check(design.slice(0, 7), [
      "Arial",
      "22px",
      "700",
      "29px",
      "2px",
      "right",
      "italic",
    ]);
    assert.ok(design[7].includes("line-through"));
    check(design[8], "uppercase");
    assert.ok(design[9] > 45);
    check(live, design);
    await finish(
      "Arial 22 px、700、行高 29、字距 2、靠右底对齐，切换斜体、下划线、删除线、大写，画布与预览文字样式和行框位置一致。",
    );
  });
  test("04.13-R05", async ({
    load,
    board,
    txt,
    select,
    click,
    input,
    p,
    layer,
    preview,
    css,
    check,
    note,
    finish,
    settle,
    button,
    key,
    label,
    assert,
  }) => {
    const text =
      "Line one text here. Line two text here. Line three text here. Line four text here.";
    await load([board(), txt("T", { width: 115, height: 95 }, text)]);
    await select("T");
    await click("更多文字样式设置");
    for (const n of ["自动宽度", "自动高度", "固定尺寸"]) {
      await click(n);
      note(n, await css(layer("T"), "width", "height"));
    }
    await key("Escape");
    await input("宽度", 115);
    await input("高度", 95);
    await click("更多文字样式设置");
    await input("最大行数截断", 2);
    await key("Escape");
    const draw = (el) =>
      el.evaluate((e) =>
        [e, ...e.querySelectorAll("*")]
          .filter((t) => getComputedStyle(t).webkitLineClamp === "2")
          .map((t) => [t.clientWidth, t.clientHeight, t.scrollHeight]),
      );
    const design = await draw(layer("T"));
    note("design", design);
    await click("预览");
    await preview("T").waitFor();
    const live = await draw(preview("T"));
    note("preview", live);
    await click("关闭预览");
    await select("T");
    check(await label("文本内容").inputValue(), text);
    assert.ok(design.length > 0 && design[0][2] > design[0][1]);
    check(live, design);
    await finish(
      "切自动宽度、自动高度、固定尺寸后设 2 行，画布及预览同宽同高、实际文长超出两行，重新打开文本内容 80 余字符完整。",
    );
  });
  test("04.24-R04", async ({
    load,
    board,
    txt,
    select,
    click,
    p,
    layer,
    check,
    note,
    finish,
    part,
    gap,
    settle,
    panel,
  }) => {
    const string = "Missing 字" + String.fromCodePoint(0x10ffff);
    await load([
      board(),
      txt("T", { fontFamily: "Missing Typeface 99999" }, string),
    ]);
    await select("T");
    await click("文字转轮廓");
    await settle(2100);
    const type = await layer("T").getAttribute("data-node-type"),
      alerts = await p.locator(".forma-toast-host").allTextContents();
    note("convert", { type, alerts });
    if (type === "vector")
      return gap(
        "不存在的字体和 U+10FFFF 经文字转轮廓后直接生成矢量，未保留原可编辑文字。",
        "缺字转换未阻止",
      );
    check((await layer("T").textContent()).includes(string), true);
    if (!/缺|字体|字形|轮廓/.test(alerts.join()))
      return part("原文字仍在，未获取转换结束提示，需补本机缺字转换。");
    await finish(
      "字体不可用并含 U+10FFFF，转换被拦截且原文仍完整可编辑。提示为 " +
        alerts.join(" ").slice(0, 100),
      true,
    );
  });
  test("04.25-R02", async ({
    load,
    board,
    rect,
    node,
    select,
    click,
    ds,
    native,
    note,
    check,
    finish,
    layer,
    css,
  }) => {
    const group = node("G", "frame", "A", {
      width: 160,
      height: 160,
      tint: { color: "#ff0000", opacity: 0.6 },
    });
    await load(
      [
        board(),
        group,
        node(
          "B",
          "rectangle",
          "G",
          { fill: "#637196" },
          { variableBindings: { fill: "tone" } },
        ),
      ],
      { designSystem: ds("color", "#637196", "#553311") },
    );
    await select("G");
    const before = await native();
    note("group", before.nodes[1]);
    await click("移除整体着色");
    const removed = await native();
    check(removed.nodes[1].style.tint, undefined);
    check(removed.nodes[2], before.nodes[2]);
    check((await css(layer("B"), "backgroundColor"))[0], "rgb(99, 113, 150)");
    await click("撤销");
    check((await native()).nodes, before.nodes);
    await finish(
      "移除红色整体着色后子层仍以 tone 引用绘制 #637196，.forma 子节点逐字段未变，撤销后所有节点与原稿相同。",
    );
  });
};

export default (test) => {
  test("03.02-R04", async ({
    load,
    board,
    rect,
    preset,
    click,
    select,
    stage,
    layer,
    box,
    note,
    check,
    near,
    finish,
    gap,
    settle,
  }) => {
    await load([board(), rect("B", { rotation: 34, x: 85, y: 80 })]);
    await select("B");
    await preset(100);
    await click("标尺与辅助线");
    await settle();
    const x = await box(stage.locator(".strip-x .ruler-selection")),
      y = await box(stage.locator(".strip-y .ruler-selection")),
      r = await box(layer("B"));
    note("projection", { x, y, r });
    const errors = [
      Math.abs(r.x - x.x),
      Math.abs(r.y - y.y),
      Math.abs(r.x + r.width - x.x - x.width),
      Math.abs(r.y + r.height - y.y - y.height),
    ];
    if (errors.some((v) => v > 1))
      return gap(
        "80×64 的矩形旋转 34°，标尺选区投影与变换外框左上右下偏差 " +
          errors.map((v) => v.toFixed(1)).join("/") +
          " px。",
        "旋转对象的标尺投影未对齐",
      );
    await finish(
      "80×64 的矩形旋转 34° 后，左右与上下标尺投影均在实际外接框 1 px 内。",
    );
  });
  test("03.09-R02", async ({
    p,
    load,
    board,
    txt,
    stage,
    key,
    select,
    label,
    button,
    click,
    native,
    check,
    note,
    finish,
    near,
    settle,
  }) => {
    await load([
      board("A", { x: 400, y: 280, stroke: "#335577", strokeWidth: 3 }),
      txt(),
      board("L", { x: 930 }, { locked: true }),
    ]);
    await select("A");
    const open = async () => {
      if (!(await label("缩放倍率").isVisible())) {
        await stage.focus();
        await key("k");
      }
    };
    const apply = p.getByRole("button", { name: /应用等比缩放/ });
    await open();
    for (const bad of ["0.009", "101"]) {
      await label("缩放倍率").fill(bad);
      check(await apply.isDisabled(), true);
    }
    for (const [i, name] of [
      "左上",
      "上中",
      "右上",
      "左中",
      "中心",
      "右中",
      "左下",
      "下中",
      "右下",
    ].entries()) {
      await open();
      await click(name + "基准点");
      await label(["目标宽度", "目标高度", "缩放倍率"][i % 3]).fill(
        ["720", "480", "2"][i % 3],
      );
      await apply.click();
      const [a, t] = (await native()).nodes;
      const geo = [
        a.style.x,
        a.style.y,
        a.style.width,
        a.style.height,
        a.style.strokeWidth,
        t.style.x,
        t.style.y,
        t.style.fontSize,
      ];
      note(name, geo);
      check(geo, [
        400 - 180 * (i % 3),
        280 - 120 * Math.floor(i / 3),
        720,
        480,
        6,
        40,
        250,
        32,
      ]);
      await click("撤销");
      await select("A");
    }
    await select("L");
    await open();
    check(await apply.isDisabled(), true);
    await finish(
      "九个基准点分别以目标宽 720、高 480、倍率 2 循环缩放，固定点不移，描边 3→6、字号 16→32、子层坐标翻倍。0.009、101、全锁定禁用。",
    );
  });
  test("03.10-R02", async ({
    load,
    board,
    rect,
    node,
    select,
    label,
    input,
    p,
    key,
    stage,
    zip,
    check,
    note,
    finish,
    assert,
  }) => {
    await load([
      board(),
      rect("B", {}, { name: "Icons/Play" }),
      node(
        "Cut",
        "slice",
        null,
        { width: 110, height: 120 },
        { name: "Shots/Card" },
      ),
      rect("X", { x: 165 }, { name: "Ignore/Off" }),
    ]);
    for (const id of ["B", "Cut", "X"]) {
      await select(id);
      await label("导出格式").selectOption("svg");
      await input("导出后缀", "-v2");
    }
    await stage.focus();
    await key("Shift+Meta+e");
    const dlg = p.getByRole("dialog", { name: /批量导出/ });
    await dlg.waitFor();
    const names = await dlg.locator(".fp-batch-filename").allTextContents();
    note("paths", names);
    const items = dlg.locator(".fp-batch-item");
    for (let i = 0; i < names.length; i++)
      await items
        .nth(i)
        .getByRole("checkbox")
        .setChecked(!names[i].includes("Ignore"));
    const files = await zip(() =>
      dlg.getByRole("button", { name: /导出 ZIP/ }).click(),
    );
    const actual = Object.keys(files);
    note("zip", actual);
    check(actual.sort(), ["Icons/Play-v2.svg", "Shots/Card-v2.svg"]);
    for (const n of actual) assert.ok(files[n].length > 0);
    await finish(
      "勾选图层和切片，取消 Ignore/Off，ZIP 只有 Icons/Play-v2.svg 与 Shots/Card-v2.svg，文件均非空。",
    );
  });
  test("03.14-R03", async ({
    load,
    board,
    rect,
    node,
    key,
    stage,
    select,
    check,
    note,
    finish,
    gap,
  }) => {
    await load([
      board(),
      rect("B", {}, { name: "Match" }),
      rect("C", { x: 150 }, { name: "Match" }),
      node("D", "rectangle", null, { x: 480 }, { name: "Match" }),
    ]);
    await stage.focus();
    const ids = async () =>
      stage
        .locator(".design-node.selected")
        .evaluateAll((els) => els.map((e) => e.dataset.nodeId).sort());
    await key("Meta+a");
    const all = await ids();
    note("all", all);
    check(all, ["A", "D"]);
    await select("B");
    await stage.focus();
    await key("Alt+Meta+a");
    const matches = await ids();
    note("match", matches);
    if (matches.includes("D"))
      return gap(
        "选 B 执行 ⌥⌘A，根级 D 混入子层匹配，实际为 " +
          matches.join("、") +
          "。",
        "匹配图层跨越层级",
      );
    check(matches, ["B", "C"]);
    await finish(
      "⌘A 选根级 A、D，选 B 再 ⌥⌘A 仅选 B、C，同名同类根级 D 未混入。",
    );
  });
  test("03.15-R01", async ({
    load,
    select,
    stage,
    key,
    native,
    note,
    check,
    finish,
    click,
    assert,
    gap,
    settle,
  }) => {
    await load();
    const read = async () => {
      await settle(120);
      return (await native()).nodes.map((n) => [
        n.id,
        n.parentId,
        n.style.x,
        n.style.y,
      ]);
    };
    const orig = await read();
    await select("B");
    await stage.focus();
    await key("Meta+c");
    await settle();
    const results = [];
    for (const k of ["Meta+v", "Shift+Meta+v"]) {
      await stage.focus();
      await key(k);
      const all = await read();
      note(k, all);
      check(all.length, 4);
      const copy = all.find((n) => !orig.some((a) => a[0] === n[0]));
      assert.ok(copy);
      results.push(copy.slice(1));
      await click("撤销");
      check(await read(), orig);
    }
    await select("B");
    await stage.focus();
    await key("Meta+x");
    const cut = await read();
    note("cut", cut);
    check(
      cut.map((n) => n[0]),
      ["A", "C"],
    );
    await key("Meta+v");
    const paste = await read();
    note("paste", paste);
    check(paste.length, 3);
    await click("撤销");
    check(await read(), cut);
    await click("撤销");
    check(await read(), orig);
    if (String(results[1]) !== "A,30,40")
      return gap(
        "原位粘贴 B 的父级/坐标为 " + results[1].join("/") + "，期望 A/30/40。",
        "原位粘贴改变父级或位置",
      );
    await finish(
      "复制后普通粘贴、原位粘贴分别为 " +
        results.map((v) => v.join("/")).join("、") +
        "，均新 ID。剪切后粘贴，两步撤销逐级恢复来源。",
    );
  });
  test("03.15-R03", async ({
    load,
    board,
    rect,
    select,
    stage,
    key,
    p,
    click,
    preview,
    note,
    check,
    finish,
    layer,
    settle,
  }) => {
    await load([
      board(),
      rect(),
      rect("C", { fill: "#ff0000" }),
      rect("D", { fill: "#00ff00" }),
    ]);
    await select("B");
    const order = async (what) => {
      const el = what === "play" ? preview("C") : layer("C");
      return el.evaluate((e, w) => {
        const b = e.getBoundingClientRect();
        return document
          .elementsFromPoint(b.x + b.width / 2, b.y + b.height / 2)
          .map((n) => (w === "play" ? n.dataset.designId : n.dataset.nodeId))
          .filter((n) => ["B", "C", "D"].includes(n));
      }, what);
    };
    for (const [k, expected] of [
      ["BracketRight", "DBC"],
      ["BracketLeft", "DCB"],
      ["Meta+BracketRight", "BDC"],
      ["Meta+BracketLeft", "DCB"],
    ]) {
      await stage.focus();
      await key(k);
      await settle();
      const tree = await p
        .locator(".app:visible [data-layer-id]")
        .evaluateAll((els) =>
          els
            .map((e) => e.dataset.layerId)
            .filter((n) => ["B", "C", "D"].includes(n)),
        );
      const canvas = await order("canvas");
      await click("预览");
      await preview("C").waitFor();
      const play = await order("play");
      note(k, { tree, canvas, play });
      await click("关闭预览");
      for (const v of [tree, canvas, play]) check(v.join(""), expected);
    }
    for (const expected of ["BDC", "DCB", "DBC", "DCB"]) {
      await click("撤销");
      check((await order("canvas")).join(""), expected);
    }
    await finish(
      "重叠 B/C/D 上移、下移、置顶、置底后，图层树、画布与预览均为 DBC、DCB、BDC、DCB，四次撤销逐级原样返回。",
    );
  });
  test("03.17-R06", async ({
    load,
    p,
    rowDoc,
    select,
    preset,
    ds,
    native,
    drag,
    note,
    check,
    finish,
    gap,
    settle,
  }) => {
    const obs = [];
    for (const prop of ["radius", "padding"]) {
      const rows = rowDoc();
      rows[0].variableBindings = { [prop]: "tone" };
      const id =
        prop === "radius" ? "corner-handle-tl" : "autolayout-padding-left";
      await load(rows, {
        designSystem: ds("number", rows[0].style[prop], 24, { scopes: [prop] }),
      });
      await select("A");
      await preset(100);
      const start = (await native()).nodes[0];
      await drag(
        p.getByTestId(id),
        13,
        prop === "radius" ? 13 : 0,
        prop === "radius" ? ["Alt"] : [],
      );
      await settle(100);
      const alerts = await p.locator(".forma-toast-host").allTextContents();
      const after = (await native()).nodes[0];
      note(prop, { alerts, after });
      obs.push([
        JSON.stringify(after) === JSON.stringify(start),
        alerts.join(""),
      ]);
    }
    if (obs.some(([kept, error]) => !kept || !/Tone/.test(error)))
      return gap(
        "仅允许 radius 或 padding 的 Tone 拖分项后，保留与提示分别为 " +
          JSON.stringify(obs),
        "作用域冲突提示或引用保留不完整",
      );
    await finish(
      "仅允许 radius 或 padding 的 Tone 分别 Alt 拖单角和拖左内距，均提示变量及分项，导出的原节点完全未变。",
    );
  });
  test("03.19-R03", async ({
    p,
    load,
    click,
    stage,
    note,
    check,
    finish,
    native,
    settle,
    assert,
  }) => {
    await p.getByTitle("新建空白文件").click();
    const welcome = p.locator(".app:visible .canvas-welcome-overlay");
    await welcome.waitFor();
    const before = (await native()).nodes;
    const [chooser] = await Promise.all([
      p.waitForEvent("filechooser"),
      welcome.getByText("导入设计文件", { exact: true }).click(),
    ]);
    await chooser.setFiles([]);
    for (const [i, query] of ["aura-showcase", "mobile-studio"].entries()) {
      const [page] = await Promise.all([
        p.waitForEvent("popup"),
        welcome.getByRole("link").nth(i).click(),
      ]);
      await page
        .locator(".editor-canvas [data-node-id]")
        .first()
        .waitFor({ timeout: 18000 });
      const url = page.url(),
        count = await page.locator(".editor-canvas [data-node-id]").count();
      note("example", { url, count });
      assert.ok(url.includes(query) && count > 0);
      await page.close();
      await welcome.waitFor();
    }
    await welcome.getByText("用 Forma AI 起稿", { exact: true }).click();
    await click("关闭画布 AI 对话栏");
    check((await native()).nodes, before);
    await finish(
      "空白页取消文件选择、打开并关闭快捷 AI 栏，两份示例分别进入新标签且画布有内容，返回后原稿节点逐字段一致。",
    );
  });
};

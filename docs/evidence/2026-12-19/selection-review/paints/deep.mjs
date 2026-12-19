import { assert, run, file, doc } from "./harness.mjs";
await run(
  async ({
    p,
    R,
    D,
    select,
    key,
    active,
    load,
    fld,
    btn,
    edit,
    open,
    shot,
    tick,
    errors,
    undo,
    version,
  }) => {
    const checks = [],
      record = async (action, result) => {
        checks.push({ action, result });
        console.log(action, JSON.stringify(result));
        await file("deep", { version, errors, checks });
      };
    const synthetic = structuredClone(doc),
      vars = synthetic.designSystem.variables;
    for (const prop of ["stroke", "fill"])
      vars[prop] = {
        ...vars.accent,
        id: prop,
        name: prop === "stroke" ? "仅用于描边" : "仅用于填充",
        scopes: [prop],
        values: { default: prop === "stroke" ? "#1062ab" : "#cc3311" },
      };
    vars.fraction = {
      ...vars.accent,
      id: "fraction",
      name: "半透明",
      type: "number",
      scopes: ["strokeOpacity"],
      values: { default: 0.5 },
    };
    await load(synthetic);
    await select("effects");
    const layers = R.locator(".paint-layer"),
      n = async (el) => el.inputValue();
    const click = async (label, s = R) => btn(label, s).click();
    const colorName = "颜色值",
      color = fld(colorName, D),
      model = fld("颜色模型", D),
      esc = () => key("Escape");
    const options = async (q) =>
      q
        .locator("option:not([hidden])")
        .evaluateAll((es) => es.map((e) => e.value));
    await click("添加描边层");
    assert.equal(await layers.count(), 2);
    const layer = layers.nth(0);
    await open(layer.locator("details"));
    const type = layer
      .locator("select")
      .filter({ has: p.locator("option[value=linear]") });
    await type.selectOption("linear");
    const variable = fld("色标 1 颜色变量", layer);
    await record("描边色标适用范围", {
      name: await type.getAttribute("aria-label"),
      values: await options(variable),
    });
    assert.equal(await type.getAttribute("aria-label"), "描边类型");
    assert.deepEqual(await options(variable), ["", "accent", "stroke"]);
    await variable.selectOption("stroke");
    assert.equal(await n(fld("色标 1 HEX", layer)), "1062AB");
    await variable.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot("stroke-scope");
    await variable.selectOption("");
    await fld("描边层 1 颜色变量", layer).selectOption("stroke");
    await fld("描边层 1 透明度变量", layer).selectOption("fraction");
    assert.equal(await n(fld("描边层 1不透明度")), "50");
    await fld("描边层 1 混合模式").selectOption("screen");
    await edit(fld("描边层 1不透明度"), "45");
    assert.equal(await n(fld("描边层 1 透明度变量", layer)), "");
    assert.equal(await n(fld("描边层 1 颜色变量", layer)), "stroke");
    await undo();
    assert.equal(await n(fld("描边层 1不透明度")), "50");
    await record(
      "描边变量与混合模式",
      "颜色绑定与透明度绑定独立，改 45% 仅解除透明度，撤销恢复 50%",
    );
    await click("添加填充层");
    const fill = layers.first();
    await open(fill.locator("details"));
    const ft = fld("填充类型", fill);
    await ft.selectOption("linear");
    assert.deepEqual(await options(fld("色标 1 颜色变量", fill)), [
      "",
      "accent",
      "fill",
    ]);
    await fld("色标 1 颜色变量", fill).selectOption("fill");
    assert.equal(await n(fld("色标 1 HEX", fill)), "CC3311");
    for (const k of ["radial", "angular", "diamond", "linear"]) {
      await ft.selectOption(k);
      assert.equal(await n(fld("色标 1 颜色变量", fill)), "fill");
    }
    await click("添加色标", fill);
    assert.equal(await fill.locator(".gradient-stop-row").count(), 3);
    await edit(fld("色标 3 位置", fill), 67);
    assert.equal(await n(fld("色标 3 位置", fill)), "67");
    await edit(fld("渐变角度", fill), 350);
    assert.equal(await n(fld("渐变角度", fill)), "350");
    await edit(fld("渐变角度", fill), 420);
    await key("Tab");
    assert.equal(await n(fld("渐变角度", fill)), "350");
    await click("删除色标 2", fill);
    assert.ok(await btn("删除色标 2", fill).isDisabled());
    await undo();
    assert.equal(await fill.locator(".gradient-stop-row").count(), 3);
    await record(
      "附加填充层",
      "专用变量，四类渐变，新增色标，设置 67%，角度 350°，越界回退，删除限制与撤销",
    );
    await click("添加填充层");
    await click("下移填充", layers.first());
    assert.ok(await layers.first().locator(".gradient-stop-row").count());
    await click("上移填充", layers.nth(1));
    await click("切换填充可见性", layers.first());
    await click("删除填充层", layers.first());
    await undo();
    assert.equal(await layers.count(), 4);
    await record(
      "图层操作",
      "添加两层、上下移动、显隐、删除后撤销，共两层填充、两层描边",
    );
    await select("rectangle");
    const txt = fld("填充 HEX"),
      alpha = fld("填充不透明度"),
      base = await n(txt);
    const swatch = btn("编辑填充颜色");
    const expectHex = async (v) => assert.equal(await n(txt), v);
    await click("绑定变量 fill");
    const q = fld("搜索变量 fill", D);
    await q.fill("不存在");
    await esc();
    assert.equal(await active(), "绑定变量 fill");
    await click("绑定变量 fill");
    assert.equal(await n(q), "");
    assert.ok(!(await D.innerText()).includes("仅用于描边"));
    await q.fill("仅用于填充");
    await D.locator(".binding-option").click();
    await expectHex("CC3311");
    await click("解除变量 fill");
    await expectHex("CC3311");
    await undo();
    assert.ok(await btn("解除变量 fill").count());
    await undo();
    await expectHex(base);
    await record(
      "变量弹层",
      "无匹配、Esc 回焦及再次打开清空、搜索、绑定、解绑、分两次撤销",
    );
    await swatch.click();
    const samples = {
      HEX: ["gzz", "123abc", "123ABC"],
      RGB: ["r1zz, 20, 24", "rgb(12, 34, 56)", "0C2238"],
      HSL: ["200q,10%,30%", "hsl(120,100%,50%)", "00FF00"],
      HSB: ["40%,50%,12%", "240, 100%, 100%", "0000FF"],
      CSS: ["rgba(12, 34, 56, 1..5)", "rgb(20 30 40 / 50%)", "141E28"],
    };
    for (const [m, [bad, good, hex]] of Object.entries(samples)) {
      await model.selectOption(m);
      const last = await n(txt);
      await edit(color, bad);
      await expectHex(last);
      assert.equal(await color.getAttribute("aria-invalid"), "true");
      if (m === "CSS") await shot("css-validation", "dialog");
      await edit(color, good);
      await expectHex(hex);
      assert.equal(await color.getAttribute("aria-invalid"), "false");
    }
    assert.equal(await n(alpha), "50");
    await model.selectOption("HEX");
    await color.fill("ff00ff");
    await esc();
    await expectHex("141E28");
    assert.equal(await active(), "编辑填充颜色");
    await undo();
    await expectHex("0000FF");
    assert.equal(await n(alpha), "100");
    await record(
      "颜色模型与撤销",
      "五种模型分别拒绝非法输入且接受有效值，Esc 放弃未提交 HEX，撤销 CSS 一次恢复色值和透明度",
    );
    await swatch.click();
    const sv = fld("饱和度与亮度", D),
      hue = fld("色相", D),
      a = fld("颜色透明度", D),
      aText = fld("颜色不透明度百分比", D);
    const b = await sv.boundingBox();
    const drag = async (cancel) => {
      await p.mouse.move(b.x + 24, b.y + 24);
      await p.mouse.down();
      await p.mouse.move(b.x + 118, b.y + 62, { steps: 8 });
      const during = await n(txt);
      if (cancel) await esc();
      await p.mouse.up();
      await tick();
      return during;
    };
    const start = await n(txt),
      during = await drag(true);
    assert.notEqual(during, start);
    await expectHex(start);
    assert.equal(await D.count(), 0);
    await swatch.click();
    const committed = await drag(false);
    await expectHex(committed);
    await esc();
    await undo();
    await expectHex(start);
    await record("颜色拖动", {
      start,
      during,
      committed,
      cancelAndUndo: await n(txt),
    });
    await swatch.click();
    await sv.press("Shift+ArrowLeft");
    const shifted = await n(txt);
    assert.notEqual(shifted, start);
    await hue.press("Home");
    assert.equal(await n(hue), "0");
    await a.press("Home");
    assert.equal(await n(alpha), "0");
    await edit(aText, 72);
    assert.equal(await n(alpha), "72");
    await aText.fill("30");
    await esc();
    assert.equal(await n(alpha), "72");
    if (await D.count()) await esc();
    await record("键盘操作", { shifted, opacity: await n(alpha) });
  },
);

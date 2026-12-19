import { assert, run, file } from "./harness.mjs";
await run(
  async ({
    p,
    R,
    D,
    app,
    select,
    selected,
    key,
    active,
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
    const checks = [];
    const record = async (action, result) => {
      checks.push({ action, result });
      console.log(action, JSON.stringify(result));
      await file("overlap", { version, errors, checks });
    };
    const click = async (label, s = R) => btn(label, s).click();
    await click("切换浅色主题", app);
    await app.getByRole("separator", { name: "属性栏宽度" }).press("End");
    await select("effects");
    await click("添加描边层");
    await click("添加填充层");
    const layers = R.locator(".paint-layer");
    for (const [index, label] of [
      [0, "填充类型"],
      [1, "描边类型"],
    ]) {
      const l = layers.nth(index);
      await open(l.locator("details"));
      await fld(label, l).selectOption("angular");
    }
    const stops = R.locator(".gradient-stop-row:visible");
    assert.equal(await stops.count(), 6);
    const values = () =>
      stops
        .locator('input[aria-label$=" HEX"]')
        .evaluateAll((es) => es.map((e) => e.value));
    const before = await values();
    for (let i = 0; i < 6; i++) {
      const el = stops.nth(i).locator(".paint-swatch");
      const name = await el.getAttribute("aria-label");
      await el.click();
      const model = fld("颜色模型", D);
      await model.selectOption("HEX");
      const hex = "F1A30" + i;
      await edit(fld("颜色值", D), hex);
      const after = await values();
      assert.deepEqual(
        after,
        before.map((value, index) => (index === i ? hex : value)),
      );
      if (i === 4) await shot("repeated-stop", "dialog");
      await key("Escape");
      assert.ok(await el.evaluate((e) => e === document.activeElement));
      await undo();
      assert.deepEqual(await values(), before);
      await record("独立色标 " + i, { name, before, after, undo: true });
    }
    await select("multi-shape");
    await open(
      R.locator("details")
        .filter({ has: p.locator("summary:has-text('选区纯色')") })
        .first(),
    );
    const row = R.locator(".selection-color-row").first();
    const name = await row
      .locator("button[aria-label^=选中所有]")
      .getAttribute("aria-label");
    await row.locator("button[aria-label^=选中所有]").click();
    const ids = await selected();
    assert.ok(ids.length);
    await record("按色筛选", { name, ids });
    await select("guides");
    const guides = R.locator(".fp-guide-card");
    assert.equal(await guides.count(), 3);
    for (let i = 0; i < 3; i++) {
      const guide = guides.nth(i);
      const expand = guide.locator(".fp-guide-expand");
      if ((await expand.getAttribute("aria-expanded")) !== "true")
        await expand.click();
      const name = "参考网格 " + (i + 1),
        input = fld(name + " 色值", guide),
        alpha = fld(name + " 不透明度", guide);
      const before = await input.inputValue();
      const swatch = guide.locator(".paint-swatch");
      await swatch.click();
      await fld("颜色模型", D).selectOption("HEX");
      const changed = "#33BB0" + i;
      await edit(fld("颜色值", D), changed);
      assert.equal(await input.inputValue(), changed);
      assert.equal(await alpha.inputValue(), "12");
      await key("Escape");
      assert.ok(await swatch.evaluate((el) => el === document.activeElement));
      await undo();
      assert.equal(await input.inputValue(), before);
      await record(name, { before, changed, opacity: 12, undo: true });
    }
    await select("rectangle");
    await click("编辑填充颜色");
    const chooser = fld("颜色模型", D);
    await chooser.selectOption("RGB");
    const dragbar = D.locator(".panel-heading");
    const b = await dragbar.boundingBox(),
      beforeBox = await D.boundingBox();
    await p.mouse.move(b.x + 28, b.y + 12);
    await p.mouse.down();
    await p.mouse.move(90, 110, { steps: 5 });
    await p.mouse.up();
    await tick();
    const afterBox = await D.boundingBox();
    assert.ok(afterBox.x < beforeBox.x);
    await p.setViewportSize({ width: 1060, height: 440 });
    await tick();
    const small = await D.boundingBox();
    assert.ok(
      small &&
        small.y >= 0 &&
        small.x >= 0 &&
        small.y + small.height <= 441 &&
        small.x + small.width <= 1061,
    );
    await click("关闭颜色选择器", D);
    assert.equal(await active(), "编辑填充颜色");
    await record("浮窗拖移、缩窗及明确关闭", { beforeBox, afterBox, small });
  },
  1350,
  720,
);

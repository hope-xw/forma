import { assert, run, file } from "./harness.mjs";
await run(
  async ({
    p,
    R,
    D,
    select,
    selected,
    key,
    active,
    fld,
    btn,
    row,
    edit,
    open,
    shot,
    errors,
    undo,
    version,
  }) => {
    const checks = [],
      record = async (action, result) => {
        checks.push({ action, result });
        console.log(action, JSON.stringify(result));
        await file("style", { version, errors, checks });
      };
    const click = (n, s = R) => btn(n, s).click(),
      esc = () => key("Escape"),
      v = async (n) => fld(n).inputValue();
    for (const [id, label] of [
      ["rectangle", "颜色样式"],
      ["effects", "描边样式"],
      ["effects", "效果样式"],
      ["text", "文字样式"],
      ["grid", "网格样式"],
    ]) {
      await select(id);
      const scope = id === "grid" ? R : D,
        trigger = "创建" + label,
        style = "应用或新建" + label,
        detach = "解除" + label;
      const input = fld("新样式名称", scope);
      const add = async () => {
        if (scope === D) await click(style);
        await click(trigger, scope);
      };
      await add();
      const initial = await input.inputValue();
      for (const bad of ["    ", "x".repeat(201)]) {
        await edit(input, bad);
        assert.equal(await input.getAttribute("aria-invalid"), "true");
        assert.ok(await btn("创建", scope).isDisabled());
      }
      await edit(input, initial);
      await btn(detach).waitFor();
      assert.equal(await D.count(), 0);
      await click(detach);
      await add();
      assert.notEqual(await input.inputValue(), initial);
      await edit(input, initial);
      assert.equal(await input.getAttribute("aria-invalid"), "true");
      if (id === "rectangle") await shot("duplicate-style", "dialog");
      await esc();
      assert.equal(await active(), scope === D ? style : trigger);
      if (scope === D) {
        await click(style);
        await D.locator(".binding-option")
          .filter({ hasText: initial })
          .first()
          .click();
      } else await fld(label).selectOption({ label: initial });
      await btn(detach).waitFor();
      await undo();
      assert.ok(!(await btn(detach).count()));
      await record(id + " " + label, {
        created: initial,
        checks:
          "拒绝空格、超长和重复，创建、解绑、避免默认重名、Esc 保留焦点、重绑、撤销",
      });
    }
    await select("effects");
    await open(
      R.locator("details")
        .filter({ has: p.locator("summary:has-text('选区纯色')") })
        .first(),
    );
    const hex = "选区颜色 #223355";
    const pair = async () => [await v("色标 2 HEX"), await v("阴影 1 HEX")];
    await open(
      R.locator("details")
        .filter({ has: p.locator('[aria-label="阴影 1 HEX"]') })
        .last(),
    );
    assert.deepEqual(await pair(), ["223355", "223355"]);
    await click("编辑" + hex);
    await fld("颜色模型", D).selectOption("CSS");
    await edit(fld("颜色值", D), "rgba(74, 45, 12, .3)");
    assert.equal(await fld("颜色值", D).getAttribute("aria-invalid"), "true");
    await esc();
    await edit(fld(hex + " HEX"), "8045EE");
    assert.deepEqual(await pair(), ["8045EE", "8045EE"]);
    assert.equal(await v("阴影 1不透明度"), "20");
    assert.equal(await v("色标 2不透明度"), "60");
    await undo();
    assert.deepEqual(await pair(), ["223355", "223355"]);
    await record(
      "批量替换与撤销",
      "同一颜色在渐变、投影分别保留 60%、20% 透明度；拒绝带透明度输入",
    );
    await click("添加投影");
    await click("隐藏阴影 1");
    await click("显示阴影 1");
    await click("下移阴影 1");
    await click("上移阴影 2");
    await click("删除阴影 1");
    await undo();
    assert.equal(await R.locator("button[aria-label^=删除阴影]").count(), 2);
    await record("效果列表", "添加、隐藏显示、下移上移、删除再撤销");
    await select("rectangle");
    await click("编辑填充颜色");
    const contrast = btn("对比度参照背景", D);
    if (!(await contrast.isDisabled())) {
      const bar = fld("WCAG 对比度检查", D);
      const before = await bar.innerText();
      await contrast.click();
      assert.notEqual(await bar.innerText(), before);
    }
    await click("使用颜色 #ffffff", D);
    assert.equal(await v("填充 HEX"), "FFFFFF");
    await fld("颜色模型", D).selectOption("HEX");
    await fld("颜色值", D).fill("FF8844");
    await row("ellipse").click();
    assert.equal(await D.count(), 0);
    assert.deepEqual(await selected(), ["ellipse"]);
    assert.equal(await v("填充 HEX"), "E5E7EB");
    await select("rectangle");
    assert.equal(await v("填充 HEX"), "FF8844");
    await record("文件颜色和切换图层", {
      afterSwitch: await v("填充 HEX"),
      other: "E5E7EB",
      focus: await active(),
    });
  },
);

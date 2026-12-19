import { assert, run, file, selections } from "./harness.mjs";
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
    open,
    shot,
    tick,
    errors,
    version,
  }) => {
    p.setDefaultTimeout(3200);
    const results = {
      version,
      viewport: p.viewportSize(),
      width: (await R.boundingBox()).width,
      errors,
      series: [],
    };
    const triggers = R.locator(
      "button.paint-swatch:visible,button.binding-trigger:visible,button[aria-label^=应用或新建]:visible,button[aria-label=创建网格样式]:visible",
    );
    const checkDialog = async () => {
      const effect = await D.evaluate((e) => {
        let b = e.getBoundingClientRect();
        return {
          name: e.getAttribute("aria-label"),
          focus: e.contains(document.activeElement),
          clipped:
            b.x < -1 ||
            b.y < -1 ||
            b.right > innerWidth + 1 ||
            b.bottom > innerHeight + 1 ||
            e.scrollWidth > e.clientWidth + 2,
        };
      });
      assert.ok(effect.focus && !effect.clipped, JSON.stringify(effect));
      return effect.name;
    };
    for (const id of Object.keys(selections)) {
      if (process.env.CASES && !process.env.CASES.split(",").includes(id))
        continue;
      await select(id);
      const cases = [];
      results.series.push({ selection: id, cases });
      const sections = R.locator("details").filter({
        has: p.locator(
          "button.paint-swatch,button.binding-trigger,button[aria-label^=应用或新建],button[aria-label=创建网格样式],summary:has-text('选区纯色')",
        ),
      });
      for (let i = 0; i < (await sections.count()); i++)
        await open(sections.nth(i));
      // SelectionColors builds its rows only after the native toggle event.
      await tick();
      const entries = await triggers.evaluateAll((es) =>
        es.map((e, i) => ({
          i,
          label: e.getAttribute("aria-label"),
          kind: e.classList.contains("paint-swatch")
            ? "color"
            : e.classList.contains("binding-trigger")
              ? "token"
              : e.getAttribute("aria-label") === "创建网格样式"
                ? "grid"
                : "style",
          disabled: e.disabled,
        })),
      );
      for (const rec of entries) {
        cases.push(rec);
        const el = triggers.nth(rec.i);
        if (rec.disabled) continue;
        try {
          assert.equal(await el.getAttribute("aria-label"), rec.label);
          await el.evaluate((e) => e.scrollIntoView({ block: "center" }));
          await el.press("Enter");
          if (rec.kind !== "grid") rec.dialog = await checkDialog();
          if (rec.kind === "token") {
            const q = D.locator("input").first();
            assert.equal(await q.inputValue(), "");
            await q.fill("_none_");
            assert.ok((await D.innerText()).includes("无匹配变量"));
            await q.fill("");
            await key("Shift+Tab");
            await checkDialog();
          } else if (rec.kind === "color") {
            const model = fld("颜色模型", D),
              v = fld("颜色值", D);
            rec.models = {};
            for (const m of ["HEX", "RGB", "HSL", "HSB", "CSS"]) {
              await model.selectOption(m);
              rec.models[m] = await v.inputValue();
            }
            await v.fill("rgba(10, 20, 30, 1..5)");
            await key("Enter");
            assert.equal(await v.getAttribute("aria-invalid"), "true");
            await model.selectOption("HEX");
            await v.fill("FA00AD");
          } else {
            if (rec.kind === "style")
              await D.locator("button").first().press("Enter");
            const name = fld("新样式名称", rec.kind === "grid" ? R : D);
            await name.fill("   ");
            await key("Enter");
            assert.equal(await name.getAttribute("aria-invalid"), "true");
            await name.fill("样式 " + id);
            assert.equal(await name.getAttribute("aria-invalid"), "false");
            if (rec.kind !== "grid") await checkDialog();
          }
          await key("Escape");
          assert.equal(await D.count(), 0);
          assert.ok(
            await el.evaluate((e) => e === document.activeElement),
            String(await active()),
          );
          rec.ok = true;
        } catch (err) {
          rec.error = String(err).slice(0, 350);
          console.log(id, rec.i, rec.label, rec.error);
          if (!results.firstError) {
            results.firstError = id;
            await shot("matrix-first-error", (await D.count()) ? "dialog" : R);
          }
          if (await D.count()) await key("Escape");
        }
      }
      assert.deepEqual(await selected(), [...selections[id]].sort());
      await file(process.env.REPORT || "matrix", results);
      console.log(id, entries.length, cases.filter((r) => r.error).length);
    }
    assert.equal(results.firstError, undefined);
  },
);

import { run, assert, selections } from "./paints/harness.mjs";
import { fileURLToPath } from "node:url";
import { writeFileSync, existsSync, readFileSync } from "node:fs";
const out =
  process.env.RESULTS ||
  fileURLToPath(new URL("./edges.json", import.meta.url));
const list = existsSync(out) ? JSON.parse(readFileSync(out)) : [];
let failure = false;
await run(
  async ({
    p,
    R,
    app,
    btn,
    fld,
    select,
    selected,
    key,
    tick,
    edit,
    undo,
    version,
  }) => {
    p.setDefaultTimeout(4200);
    const click = async (name) => {
      await btn(name).click();
      await tick();
    };
    const probe = async (field, value) => {
      const orig = await field.inputValue();
      await edit(field, value, "Escape");
      assert.equal(await field.inputValue(), orig);
      await edit(field, value);
      await tick();
      assert.equal(await field.inputValue(), String(value));
      return { orig, value };
    };
    async function edges(action, names) {
      const trigger = btn(action);
      if (!(await trigger.isVisible())) return "未提供";
      if (await trigger.isDisabled()) return "禁用";
      const visible = () => fld(names[0]).isVisible();
      if (!(await visible())) await click(action);
      const rows = {};
      for (const [i, n] of names.entries()) {
        rows[n] = await probe(fld(n), i + 2);
      }
      await click(action);
      assert.ok(!(await visible()));
      await click(action);
      for (const [i, n] of names.entries())
        assert.equal(await fld(n).inputValue(), String(i + 2));
      return rows;
    }
    for (const theme of (process.env.THEMES || "dark,light").split(",")) {
      if ((await app.getAttribute("data-theme")) !== theme)
        await btn(
          theme === "dark" ? "切换深色主题" : "切换浅色主题",
          app,
        ).click();
      if (theme === "light")
        await app
          .getByRole("separator", { name: "属性栏宽度" })
          .press("ArrowRight");
      for (const id of Object.keys(selections)) {
        if (process.env.ONLY && !new RegExp(process.env.ONLY).test(id))
          continue;
        if (list.some((x) => x.id === id && x.theme === theme && !x.error))
          continue;
        const rec = { theme, id, version };
        try {
          await select(id);
          await tick();
          rec.corners = await edges("独立圆角", [
            "左上圆角",
            "右上圆角",
            "左下圆角",
            "右下圆角",
          ]);
          const smooth = fld("圆角平滑");
          if ((await smooth.isVisible()) && (await smooth.isEnabled())) {
            await smooth.scrollIntoViewIfNeeded();
            const box = await smooth.boundingBox(),
              before = await smooth.inputValue();
            const at = (v) =>
              p.mouse.move(box.x + v * box.width, box.y + box.height / 2);
            await at(0.2);
            await p.mouse.down();
            await at(0.75);
            await tick();
            const during = await smooth.inputValue();
            await key("Escape");
            await at(0.84);
            await p.mouse.up();
            await tick();
            const after = await smooth.inputValue();
            rec.smoothing = { before, during, after };
            assert.notEqual(during, before);
            assert.equal(after, before, "圆角平滑 Esc 未还原");
            await smooth.press("ArrowRight");
            await tick();
            assert.equal(Number(await smooth.inputValue()), Number(before) + 1);
            await undo();
            await tick();
            assert.equal(await smooth.inputValue(), before);
          }
          const add = btn("添加描边");
          if ((await add.isVisible()) && (await add.isEnabled()))
            await click("添加描边");
          rec.sides = await edges("独立边描边", [
            "上描边",
            "右描边",
            "下描边",
            "左描边",
          ]);
          const selectLine = fld("描边线型");
          if (
            (await selectLine.isVisible()) &&
            (await selectLine.isEnabled())
          ) {
            rec.line = [];
            for (const v of ["dashed", "double", "dotted", "solid"]) {
              await selectLine.selectOption(v);
              await tick();
              assert.equal(await selectLine.inputValue(), v);
              if (v === "dashed")
                rec.dashes = await probe(fld("虚线样式"), "4 3");
              rec.line.push(v);
            }
            rec.placements = [];
            for (const label of ["内描边", "居中描边", "外描边"]) {
              await click(label);
              assert.equal(
                await btn(label).getAttribute("aria-pressed"),
                "true",
              );
              rec.placements.push(label);
            }
          }
          assert.deepEqual(await selected(), [...selections[id]].sort());
        } catch (e) {
          rec.error = e.message.slice(0, 165);
          failure = true;
          console.log("CHECK", theme, id, rec.error);
        }
        const old = list.findIndex((x) => x.id === id && x.theme === theme);
        if (old >= 0) list.splice(old, 1);
        list.push(rec);
        writeFileSync(out, JSON.stringify(list) + "\n");
        console.log(theme, id, list.length);
        if (rec.error && process.env.BAIL) break;
      }
    }
  },
  1200,
  618,
);
if (failure) process.exitCode = 1;

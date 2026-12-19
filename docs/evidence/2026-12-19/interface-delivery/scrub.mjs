import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
const load = (path) => import(pathToFileURL(resolve(path)).href);
const { launchQaBrowser } = await load("scripts/qa-browser.mjs");
const dir = fileURLToPath(new URL("./", import.meta.url));
const b = await launchQaBrowser("chromium"),
  p = await b.newPage({
    viewport: { width: 1440, height: 970 },
    colorScheme: "light",
  });
const row = (id) =>
  p.locator('[data-layer-id="' + id + '"] .layer-main').first();
const panel = p.locator(".app:visible .right-panel");
const wait = () => p.waitForTimeout(155);
const cases = [];
p.setDefaultTimeout(3200);
try {
  await p.goto(
    new URL("/?editor=1", process.env.FORMA_URL || "http://127.0.0.1:5346/")
      .href,
  );
  await p
    .locator("[data-testid=design-file-input]")
    .setInputFiles("docs/evidence/2026-12-19/inspector/inspector.forma.json");
  await row("frame").waitFor();
  if (!(await row("rectangle").count()))
    await p.locator("[data-layer-id=frame] .tree-toggle").first().click();
  for (const [id, keys] of [
    ["rectangle", ["Angle", "Radius", "Opacity"]],
    ["text", ["TextLeading", "TextSpacing"]],
    ["effects", ["StrokeWidth", "LayerBlur", "BackdropBlur"]],
    ["row", ["Space"]],
    ["multi-shape", ["Rows3"]],
  ]) {
    const selected =
      id === "multi-shape" ? ["rectangle", "ellipse", "polygon"] : [id];
    for (const [idx, node] of selected.entries())
      await row(node).click({ modifiers: idx ? ["ControlOrMeta"] : [] });
    if (id === "effects") {
      const t = panel.locator("summary").filter({ hasText: "模糊" }).last();
      if (!(await t.evaluate((el) => el.parentNode.open))) await t.click();
    }
    await wait();
    for (const name of keys) {
      const rec = { name, id };
      cases.push(rec);
      try {
        const field = panel
          .locator(".property-field:visible")
          .filter({ has: p.locator('[data-ui-icon="' + name + '"]') })
          .first();
        const prefix = field.locator(".field-prefix").first(),
          input = field.locator("input").first();
        rec.label = await input.getAttribute("aria-label");
        rec.before = await input.inputValue();
        if (name === "StrokeWidth" && rec.before === "") {
          assert.equal(
            await prefix.evaluate((el) => el.classList.contains("scrubbable")),
            false,
          );
          rec.precondition =
            "初始四边不同，前缀不可拖。输入统一值 3 后再拖动。";
          await input.fill("3");
          await input.press("Enter");
          await wait();
          rec.before = await input.inputValue();
        }
        if (
          !(await prefix.evaluate((el) => el.classList.contains("scrubbable")))
        ) {
          rec.mode = "只读前缀";
          continue;
        }
        await prefix.scrollIntoViewIfNeeded();
        await wait();
        const box = await prefix.boundingBox(),
          x = box.x + box.width / 2,
          y = box.y + box.height / 2;
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(x + (name === "Opacity" ? -8 : 8), y, { steps: 4 });
        await p.mouse.up();
        await wait();
        rec.after = await input.inputValue();
        assert.notEqual(rec.after, rec.before);
        await p
          .getByRole("button", { name: "撤销", exact: true })
          .first()
          .click();
        await wait();
        rec.undo = await input.inputValue();
        assert.equal(rec.before, rec.undo);
        rec.mode = "横拖与撤销";
        if (rec.precondition) {
          await p
            .getByRole("button", { name: "撤销", exact: true })
            .first()
            .click();
          await wait();
          assert.equal(await input.inputValue(), "");
          rec.restoredMixed = true;
        }
      } catch (err) {
        rec.error = err.message.split("\n")[0];
      }
    }
  }
} finally {
  await b.close();
  console.log(cases);
  writeFileSync(dir + "scrub.json", JSON.stringify(cases, null, 2) + "\n");
}

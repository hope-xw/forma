import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { launchQaBrowser } = await import(
  pathToFileURL(resolve("scripts/qa-browser.mjs"))
);
const b = await launchQaBrowser("chromium"),
  p = await b.newPage({
    viewport: { width: 1300, height: 910 },
    colorScheme: "light",
  });
const data = {};
try {
  await p.goto(
    new URL("/?editor=1", process.env.FORMA_URL || "http://127.0.0.1:5347/")
      .href,
  );
  await p
    .locator("[data-testid=design-file-input]")
    .setInputFiles("docs/evidence/2026-12-19/inspector/inspector.forma.json");
  const row = (id) =>
    p.locator('[data-layer-id="' + id + '"] .layer-main').first();
  await row("frame").waitFor();
  if (!(await row("vector").count()))
    await p.locator("[data-layer-id=frame] .tree-toggle").first().click();
  for (const id of ["vector", "effects"]) {
    await row(id).click();
    const svgs = await p
      .locator(
        ".right-panel svg:is([data-ui-icon^=strokeAlign-],[data-ui-icon^=lineCap-],[data-ui-icon^=lineJoin-])",
      )
      .evaluateAll((els) =>
        els.map((el) => ({
          name: el.dataset.uiIcon,
          svg: el.outerHTML,
          zh: el.closest("button").ariaLabel,
        })),
      );
    for (const item of svgs) data[item.name] = item;
  }
  assert.equal(Object.keys(data).length, 9);
  writeFileSync(
    new URL("./inline.json", import.meta.url),
    JSON.stringify(data, null, 2) + "\n",
  );
} finally {
  await b.close();
}

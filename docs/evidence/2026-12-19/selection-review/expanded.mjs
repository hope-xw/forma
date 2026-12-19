import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const dir = fileURLToPath(new URL("./", import.meta.url));
const doc = JSON.parse(readFileSync(dir + "../inspector/inspector.forma.json"));
const walks = JSON.parse(readFileSync(dir + "../interface-delivery/walk.json"));
const special = {
  mixed: ["rectangle", "text"],
  "multi-instance": ["instance-normal", "instance-hover"],
  "multi-master": ["master-normal", "master-hover"],
  "multi-shape": ["rectangle", "ellipse", "polygon"],
  empty: [],
};
const out = dir + "expanded/";
mkdirSync(out, { recursive: true });
const shots = [],
  b = await launchQaBrowser("chromium");
try {
  for (const theme of ["light", "dark"]) {
    const p = await b.newPage({
      viewport: { width: 1440, height: 670 },
      colorScheme: theme,
    });
    const app = p.locator(".app:visible"),
      panel = app.locator(".right-panel");
    const row = (id) =>
      app.locator('[data-layer-id="' + id + '"] .layer-main').first();
    async function reveal(id) {
      if (await row(id).count()) return;
      let parent = doc.nodes.find((n) => n.id === id).parentId;
      await reveal(parent);
      await app
        .locator('[data-layer-id="' + parent + '"] .tree-toggle')
        .first()
        .click();
    }
    const layout = () =>
      p.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
    await p.goto(
      new URL("/?editor=1", process.env.FORMA_URL || "http://127.0.0.1:5173/")
        .href,
    );
    await p
      .locator('[data-testid="design-file-input"]')
      .setInputFiles(dir + "../inspector/inspector.forma.json");
    await row("frame").waitFor();
    if ((await app.getAttribute("data-theme")) !== theme)
      await app
        .getByRole("button", {
          name: theme === "dark" ? "切换深色主题" : "切换浅色主题",
          exact: true,
        })
        .click();
    if (theme === "dark")
      await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    for (const { id } of walks) {
      await p.setViewportSize({ width: 1440, height: 670 });
      const targets = special[id] || [id];
      for (const [i, t] of targets.entries()) {
        await reveal(t);
        await row(t).click({ modifiers: i ? ["ControlOrMeta"] : [] });
      }
      await layout();
      assert.deepEqual(
        await app
          .locator(".layer-row.active")
          .evaluateAll((es) => es.map((x) => x.dataset.layerId).sort()),
        [...targets].sort(),
      );
      for (const d of await panel.locator("details > summary").all()) {
        if (
          (await d.isVisible()) &&
          !(await d.evaluate((el) => el.parentElement.open))
        )
          await d.click();
      }
      if (id === "image")
        await panel
          .getByRole("button", { name: "高级调色", exact: true })
          .click();
      if (id === "guides")
        await app
          .getByRole("button", { name: "展开网格参数", exact: true })
          .first()
          .click();
      await layout();
      const bounds = () =>
        panel.evaluate((el) => ({
          width: el.clientWidth,
          outer: el.getBoundingClientRect().width,
          delta: Math.max(0, el.scrollHeight - el.clientHeight),
          over: el.scrollWidth - el.clientWidth,
        }));
      let size = await bounds();
      for (let i = 0; i < 3 && size.delta > 0; i++) {
        await p.setViewportSize({
          width: 1440,
          height: p.viewportSize().height + size.delta + 2,
        });
        await layout();
        size = await bounds();
      }
      assert.equal(size.delta, 0);
      assert.ok(size.over < 2);
      assert.equal(size.outer, theme === "dark" ? 256 : 292);
      shots.push({
        theme,
        id,
        height: p.viewportSize().height,
        width: size.outer,
      });
      await panel.screenshot({
        path: out + theme + "-" + id + ".png",
        animations: "disabled",
      });
    }
    await p.close();
  }
} finally {
  await b.close();
}
writeFileSync(out + "report.json", JSON.stringify(shots, null, 2) + "\n");
console.log(shots.length, "expanded selections");

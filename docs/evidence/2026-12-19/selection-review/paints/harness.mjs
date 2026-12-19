import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { writeFile, readFile, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";
export { assert };
const origin = new URL(process.env.FORMA_URL || "http://127.0.0.1:5350/");
assert.ok(["localhost", "127.0.0.1"].includes(origin.hostname));
export const folder = resolve(
  process.env.PAINT_RESULTS || "output/selection-review/paints",
);
await mkdir(folder, { recursive: true });
export const doc = JSON.parse(
  await readFile(
    new URL("../../inspector/inspector.forma.json", import.meta.url),
  ),
);
export const selections = {
  empty: [],
  ...Object.fromEntries(doc.nodes.map((n) => [n.id, [n.id]])),
  mixed: ["rectangle", "text"],
  "multi-instance": ["instance-normal", "instance-hover"],
  "multi-master": ["master-normal", "master-hover"],
  "multi-shape": ["rectangle", "ellipse", "polygon"],
};
export const file = async (name, result) =>
  writeFile(
    resolve(folder, name + ".json"),
    JSON.stringify(result, null, 2) + "\n",
  );
export async function run(test, width = 1190, height = 510) {
  const b = await launchQaBrowser("chromium");
  const p = await b.newPage({
    viewport: { width, height },
    serviceWorkers: "block",
    acceptDownloads: true,
  });
  await p.route("**/*", (r) => {
    const url = new URL(r.request().url());
    return url.origin === origin.origin && !url.pathname.startsWith("/api/")
      ? r.continue()
      : r.abort();
  });
  // Keep live Vite edits from replacing the initial application mid-scenario.
  await p.routeWebSocket("**/*", () => {});
  p.setDefaultTimeout(2200);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(String(e.message));
    console.log(e.message);
  });
  const app = p.locator(".app:visible"),
    R = app.locator(".right-panel"),
    D = p.locator('[role="dialog"]:visible').last();
  const btn = (n, s = R) =>
    s.getByRole("button", { name: n, exact: true }).first();
  const fld = (n, s = R) => s.locator('[aria-label="' + n + '"]').first();
  const row = (id) => app.locator('[data-layer-id="' + id + '"] .layer-main');
  const selected = () =>
    app
      .locator(".layer-row.active")
      .evaluateAll((els) => els.map((e) => e.dataset.layerId).sort());
  async function reveal(id) {
    if (await row(id).count()) return;
    const parent = doc.nodes.find((n) => n.id === id)?.parentId;
    assert.ok(parent, "Missing " + id);
    await reveal(parent);
    await app.locator('[data-layer-id="' + parent + '"] .tree-toggle').click();
  }
  const key = (k) => p.keyboard.press(k);
  const select = async (id) => {
    const ids = selections[id];
    assert.ok(ids, id);
    if (!ids.length) {
      await key("Escape");
      await key("Escape");
    }
    for (const [i, layer] of ids.entries()) {
      await reveal(layer);
      await row(layer).click({ modifiers: i ? ["ControlOrMeta"] : [] });
    }
    assert.deepEqual(await selected(), [...ids].sort(), id);
  };
  const load = async (data = doc) => {
    await app.locator('[data-testid="design-file-input"]').setInputFiles(
      {
        name: "palette.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      },
      { timeout: 18000 },
    );
    await row("frame").waitFor({ timeout: 9000 });
  };
  const tick = () =>
    p.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r())),
        ),
    );
  const shot = async (name, el = R) => {
    await p.mouse.move(385, 72);
    await tick();
    const path = resolve(folder, name + ".png");
    if (el === "dialog") {
      const a = await D.boundingBox(),
        r = await R.boundingBox(),
        v = p.viewportSize(),
        x = Math.max(0, Math.floor(Math.min(a.x, r.x) - 12));
      await p.screenshot({
        path,
        clip: { x, y: 0, width: v.width - x, height: v.height },
        animations: "disabled",
      });
    } else await el.screenshot({ path, animations: "disabled" });
  };
  const active = () =>
    p.evaluate(
      () =>
        document.activeElement?.getAttribute("aria-label") ||
        document.activeElement?.className ||
        document.activeElement?.tagName,
    );
  const edit = async (el, v, k = "Enter") => {
    await el.fill(String(v));
    await el.press(k);
  };
  const open = async (el) => {
    if (!(await el.evaluate((e) => e.open)))
      await el.locator("summary").first().click();
  };
  const undo = () => btn("撤销", app).click();
  try {
    await p.goto(new URL("?editor=1", origin).href, { timeout: 20000 });
    await load();
    if ((await app.getAttribute("data-theme")) !== "dark")
      await btn("切换深色主题", app).click();
    await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    await test({
      p,
      R,
      D,
      app,
      select,
      selected,
      key,
      active,
      load,
      fld,
      btn,
      row,
      edit,
      open,
      shot,
      tick,
      errors,
      undo,
      version: b.version(),
    });
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}

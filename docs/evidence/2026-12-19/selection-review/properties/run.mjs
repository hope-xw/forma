import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
const dir = path.dirname(fileURLToPath(import.meta.url)),
  read = async (name) =>
    JSON.parse(await readFile(path.join(dir, name), "utf8"));
const source = await read("../../inspector/inspector.forma.json");
const titles = Object.fromEntries(
  await read("../../interface-delivery/rows.json"),
);
const origin = new URL(process.env.FORMA_URL ?? "http://127.0.0.1:5350/")
  .origin;
assert.equal(new URL(origin).hostname, "127.0.0.1");
const matrix = {
  mixed: ["rectangle", "text"],
  "multi-instance": ["instance-normal", "instance-hover"],
  "multi-master": ["master-normal", "master-hover"],
  "multi-shape": ["rectangle", "ellipse", "polygon"],
  empty: [],
  "multi-text": ["text", "rich-text"],
  "multi-typography": ["button", "text"],
  "multi-protected": ["title-normal", "nested-hover"],
  "multi-layout": ["row", "column"],
  "multi-locked": ["rectangle", "locked"],
  "multi-controls": ["control-switch", "control-checkbox"],
  "multi-values": ["control-slider", "control-stepper"],
  "multi-heterogeneous": ["control-textfield", "control-progress"],
};
const resolve = (id) => matrix[id] ?? [id];
const groups = process.argv[2]
  ? [process.argv[2]]
  : ["geometry", "layout", "typography", "controls", "components", "groups"];
const browser = await launchQaBrowser("chromium");
const version = browser.version();
let errorCount = 0;
async function execute(group, id, task, rows) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 670 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
    acceptDownloads: true,
    serviceWorkers: "block",
  });
  await context.route("**/*", (r) => {
    const u = new URL(r.request().url());
    return u.origin === origin &&
      !u.pathname.startsWith("/api/") &&
      r.request().method() === "GET"
      ? r.continue()
      : r.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4200);
  const app = page.locator(".app:visible"),
    panel = app.locator(".right-panel"),
    wait = (ms = 55) => page.waitForTimeout(ms);
  const b = (name, scope = app) =>
    scope.getByRole("button", { name, exact: true });
  const f = (name, scope = panel) => scope.getByLabel(name, { exact: true });
  const row = (s) => app.locator('[data-layer-id="' + s + '"] .layer-main');
  const selected = () =>
    app
      .locator(".layer-row.active")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.layerId).sort());
  const val = (n, scope) => f(n, scope).inputValue();
  const click = async (n, scope) => {
    await b(n, scope).click();
    await wait(28);
  };
  const shot = async (name, target = panel) => {
    await page.mouse.move(552, 67);
    await wait(130);
    const filename = id + "-" + name + ".png";
    await target.screenshot({
      path: path.join(dir, filename),
      animations: "disabled",
    });
    return filename;
  };
  const reveal = async (name) => {
    if (await row(name).count()) return;
    const parent = doc.nodes.find((n) => n.id === name)?.parentId;
    if (!parent) return;
    await reveal(parent);
    await app.locator('[data-layer-id="' + parent + '"] .tree-toggle').click();
  };
  const pick = async (...layers) => {
    const ids = layers.flatMap(resolve);
    if (!ids.length) await page.keyboard.press("Escape");
    for (const [i, name] of ids.entries()) {
      await reveal(name);
      await row(name).click({ modifiers: i ? ["ControlOrMeta"] : [] });
    }
    await wait(35);
    assert.deepEqual(await selected(), ids.slice().sort(), "实际图层选区");
  };
  const enter = async (n, value, key = "Enter", scope) => {
    const input = f(n, scope);
    await input.fill(String(value));
    if (key) await input.press(key);
    return input;
  };
  const details = async (prefix, scope = panel) => {
    const summary = scope
      .locator("summary")
      .filter({ hasText: prefix })
      .first();
    const base = summary.locator("..");
    if (!(await base.evaluate((el) => el.open))) await summary.click();
    return base;
  };
  const save = async () => {
    const event = page.waitForEvent("download");
    await click("设计文件");
    const raw = await readFile(await (await event).path());
    return JSON.parse(
      raw[0] === 80 ? Buffer.from(unzipSync(raw)["document.json"]) : raw,
    );
  };
  const count = () => rows.filter((r) => r.selection === id).length;
  const note = (control, action, observed, ok = true, shot) => {
    const row = {
      selection: id,
      targets: resolve(id),
      group,
      control,
      action,
      observed:
        typeof observed === "string" ? observed : JSON.stringify(observed),
      status: typeof ok === "string" ? ok : ok ? "通过" : "问题",
      ...(shot ? { shot } : {}),
    };
    rows.push(row);
    if (row.status === "问题") {
      console.error("FAIL", id, control, action, row.observed);
      errorCount++;
    }
  };
  const issue = (err) =>
    note(
      "用例执行",
      "未能完成本组选区",
      String(err.stack ?? err).slice(0, 730),
      false,
    );
  page.on("pageerror", issue);
  const doc = structuredClone(source);
  try {
    if (task.setup) await task.setup(doc, id, matrix);
    await page.goto(origin + "/?editor=1");
    await app.locator('[data-testid="design-file-input"]').setInputFiles(
      {
        name: "属性遍历.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      },
      { timeout: 12000 },
    );
    await row("frame").waitFor({ timeout: 10000 });
    await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    await pick(id);
    await task.default({
      id,
      doc,
      targets: resolve(id),
      page,
      app,
      panel,
      b,
      f,
      row,
      val,
      click,
      shot,
      pick,
      enter,
      details,
      save,
      selected,
      wait,
      note,
    });
    console.log(group, id, count());
  } catch (e) {
    issue(e);
  } finally {
    await context.close();
  }
}
try {
  for (const group of groups) {
    const task = await import("./" + group + ".mjs"),
      all = task.ids ?? [...Object.keys(titles), "multi-locked"];
    const ids = process.argv.slice(3).length ? process.argv.slice(3) : all;
    const rows = [];
    for (let i = 0; i < ids.length; i += 2)
      await Promise.all(
        ids.slice(i, i + 2).map((id) => execute(group, id, task, rows)),
      );
    const previous =
      ids === all ? [] : await read(group + ".json").catch(() => []);
    const combined = [
      ...previous.filter((r) => !ids.includes(r.selection)),
      ...rows,
    ].sort((a, b) => all.indexOf(a.selection) - all.indexOf(b.selection));
    await writeFile(
      path.join(dir, group + ".json"),
      JSON.stringify(combined, null, 2) + "\n",
    );
    console.log(version, group, combined.length, errorCount);
  }
} finally {
  await browser.close();
}
if (errorCount) process.exitCode = 1;

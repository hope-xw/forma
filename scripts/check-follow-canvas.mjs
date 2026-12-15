// Usage: FORMA_URL=http://127.0.0.1:5202/ node scripts/check-follow-canvas.mjs [03.01-R04 ...]
import { launchQaBrowser } from "./qa-browser.mjs";
import { unzipSync, strFromU8 } from "fflate";
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { tsImport } from "tsx/esm/api";
const out = "docs/evidence/2026-12-14/ui-audit/recheck/canvas/";
await mkdir(out, { recursive: true });
await mkdir("tmp/ui-238/canvas", { recursive: true });
const base = JSON.parse(await readFile(out + "../baseline.json", "utf8"));
const origin = process.env.FORMA_URL || "http://127.0.0.1:5202/";
const browser = await launchQaBrowser("chromium");
const picks = process.argv.slice(2);
const failures = [];
const cases = new Map();
const test = (ids, fn) => cases.set(ids, fn);
const node = (
  id,
  type = "rectangle",
  parentId = null,
  style = {},
  other = {},
) => ({
  id,
  name: id,
  type,
  parentId,
  hidden: false,
  locked: false,
  text: "",
  style: {
    x: 0,
    y: 0,
    width: 80,
    height: 64,
    layout: "free",
    gap: 0,
    padding: 0,
    radius: 0,
    fill: "#637196",
    color: "#17191f",
    fontSize: 16,
    ...style,
  },
  ...other,
});
const board = (id = "A", style = {}, extra = {}) =>
  node(
    id,
    "frame",
    null,
    { width: 360, height: 240, fill: "#ffffff", ...style },
    extra,
  );
const rect = (id = "B", style = {}, extra = {}) =>
  node(id, "rectangle", "A", { x: 30, y: 40, ...style }, extra);
const txt = (id = "T", style = {}, text = "Hello", extra = {}) =>
  node(
    id,
    "text",
    "A",
    { x: 20, y: 125, fill: "#ffffff", width: 150, ...style },
    { text, ...extra },
  );
const rowDoc = () => [
  board("A", { layout: "row", gap: 16, padding: 20, radius: 6 }),
  rect(),
  rect("C"),
];
const simple = () => [board(), rect(), rect("C", { x: 165 })];
const theme = {
  id: "theme",
  name: "Theme",
  defaultModeId: "day",
  modes: [
    { id: "day", name: "Day" },
    { id: "night", name: "Night" },
  ],
};
const ds = (type, day, night, extra = {}) => ({
  collections: { theme },
  variables: {
    tone: {
      id: "tone",
      name: "Tone",
      type,
      collectionId: "theme",
      values: { day, night },
      ...extra,
    },
  },
  styles: {},
  activeModes: {},
});
const check = (actual, expected) => assert.deepEqual(actual, expected);
const near = (v, w, t = 1) =>
  assert.ok(Math.abs(v - w) <= t, JSON.stringify({ v, w, t }));
const members = (ids) => ids.split(" ");
const fileFor = (id) => out + id + ".json";
async function run([ids, fn]) {
  const ctx = await browser.newContext({
    viewport: { width: 1460, height: 960 },
    acceptDownloads: true,
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(4800);
  const notes = [],
    errors = [];
  const note = (label, value) => {
    notes.push({ label, value });
    console.log(ids, label, JSON.stringify(value)?.slice(0, 320));
  };
  p.on("pageerror", (err) => errors.push(err.message));
  const stage = p.locator(".app:visible .editor-canvas"),
    panel = p.locator(".app:visible .right-panel");
  const button = (name) => p.getByRole("button", { name, exact: true });
  const label = (name) => p.getByLabel(name, { exact: true });
  const click = async (name) => button(name).click();
  const input = async (name, val, key = "Enter") => {
    const el = typeof name === "string" ? label(name) : name;
    await el.fill(String(val));
    await el.press(key);
  };
  const key = (name) => p.keyboard.press(name);
  const layer = (id) => stage.locator('[data-node-id="' + id + '"]');
  const row = (id) =>
    p.locator('.app:visible [data-layer-id="' + id + '"] .layer-main');
  const preview = (id) => p.locator('[data-design-id="' + id + '"]');
  const select = async (id, modifier) => {
    if (!(await row(id).count())) {
      for (const name of ["A", "B", "Slot owner"]) {
        const b = button("展开 " + name);
        if (await b.count()) await b.first().click();
        if (await row(id).count()) break;
      }
    }
    await row(id).click({ modifiers: modifier ? [modifier] : [] });
  };
  const settle = async (ms = 65) => p.waitForTimeout(ms);
  const size = (width, height) => p.setViewportSize({ width, height });
  const saved = () =>
    p
      .getByTitle(/^已保存到(此浏览器|本机)$/)
      .first()
      .waitFor({ state: "attached" });
  const file = p.locator('.app:visible [data-testid="design-file-input"]');
  let seq = 0;
  const load = async (nodes = simple(), extra = {}) => {
    const id = "follow-" + ++seq;
    const doc = {
      schemaVersion: 1,
      id,
      name: id,
      revision: 0,
      tokens: {},
      nodes,
      ...extra,
    };
    await file.setInputFiles({
      name: id + ".forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    if (nodes.length) await layer(nodes[0].id).waitFor({ state: "attached" });
    await saved();
    await settle(90);
  };
  const reopen = async (id = "A") => {
    await saved();
    await settle(120);
    await p.reload();
    await layer(id).waitFor({ state: "attached" });
    await settle(130);
  };
  const download = async (name) => {
    const [d] = await Promise.all([
      p.waitForEvent("download", { timeout: 10000 }),
      typeof name === "string" ? click(name) : name(),
    ]);
    return {
      name: d.suggestedFilename(),
      bytes: await readFile(await d.path()),
    };
  };
  const native = async () =>
    JSON.parse(
      strFromU8(unzipSync((await download("设计文件")).bytes)["document.json"]),
    );
  const zip = async (name = "导出 React 项目") =>
    unzipSync((await download(name)).bytes);
  const preset = async (n) => {
    await click("缩放与视图选项");
    await p
      .getByRole("menuitem", { name: "缩放至 " + n + "%", exact: true })
      .click();
    await settle(110);
    near(+(await stage.getAttribute("data-zoom")), n / 100, 0.001);
  };
  const css = async (el, ...keys) =>
    el.evaluate((e, ks) => ks.map((k) => getComputedStyle(e)[k]), keys);
  const box = async (el) => {
    const b = await el.boundingBox();
    assert.ok(b);
    return b;
  };
  const center = async (el) => {
    const b = await box(el);
    return [b.x + b.width / 2, b.y + b.height / 2];
  };
  const drag = async (el, x, y, mods = [], inner) => {
    const [a, b] = Array.isArray(el) ? el : await center(el);
    await p.mouse.move(a, b);
    for (const k of mods) await p.keyboard.down(k);
    await p.mouse.down();
    await p.mouse.move(a + x, b + y, { steps: 6 });
    await settle(50);
    if (inner) await inner();
    await p.mouse.up();
    for (const k of mods) await p.keyboard.up(k);
    await settle(90);
  };

  const report = {};
  const captures = [];
  const snap = async (id) => {
    const image = id + ".png";
    await p.screenshot({ path: out + image });
    captures.push(image);
    return image;
  };
  const done = async (id, state, result, issue, photo = false) => {
    assert.ok(members(ids).includes(id));
    const fallback = photo || issue ? await snap(id) : undefined;
    const preferred = {
      "03.08-R03": "-menu",
      "04.02-R03": "-mid",
      "04.14-R05": "-after",
      "04.16-R04": "-text",
      "08.09-R03": "-scroll",
    }[id];
    const image =
      preferred && captures.includes(id + preferred + ".png")
        ? id + preferred + ".png"
        : fallback;
    report[id] = {
      state,
      result,
      proof: "scripts/check-follow-canvas.mjs " + id + "，" + id + ".json",
      issue,
      image,
    };
  };
  const finish = (message, photo = false) =>
    done(ids, "通过", message, undefined, photo);
  const gap = (message, issue) => done(ids, "未满足", message, issue);
  const part = (message) => done(ids, base[ids][1], message);
  const context = {
    p,
    stage,
    panel,
    button,
    label,
    click,
    input,
    key,
    layer,
    row,
    preview,
    select,
    settle,
    size,
    saved,
    file,
    load,
    reopen,
    download,
    native,
    zip,
    preset,
    css,
    box,
    center,
    drag,
    note,
    snap,
    done,
    finish,
    gap,
    part,
    test,
    node,
    board,
    rect,
    txt,
    rowDoc,
    simple,
    theme,
    ds,
    check,
    near,
    assert,
    unzipSync,
    strFromU8,
    tsImport,
  };
  try {
    await p.goto(origin + "?editor=1", { timeout: 15000 });
    await stage.waitFor({ timeout: 12000 });
    await fn(context);
    assert.equal(Object.keys(report).length, members(ids).length);
    assert.equal(errors.length, 0);
    console.log("OK", ids);
    for (const id of members(ids)) {
      if (!base[id]) continue;
      await writeFile(
        fileFor(id),
        JSON.stringify(
          {
            browser: browser.version(),
            viewport: p.viewportSize(),
            entry: origin + "?editor=1",
            ids,
            captures,
            notes,
            errors,
            check: report[id],
          },
          null,
          2,
        ) + "\n",
      );
    }
  } catch (e) {
    failures.push(...members(ids));
    console.log("ERROR", ids, e.stack?.slice(0, 720), errors);
    console.log(
      "OBS",
      ids,
      (
        await p
          .locator("body")
          .innerText({ timeout: 500 })
          .catch(() => "")
      ).slice(-510),
    );
    await p
      .screenshot({ path: "tmp/ui-238/canvas/" + ids.split(" ")[0] + ".png" })
      .catch(() => {});
  } finally {
    await p.context().close();
  }
}
for (const file of await readdir("scripts"))
  if (/^check-follow-canvas-.+\.mjs$/.test(file))
    (await import("./" + file)).default(test);

const queue = [...cases].filter(
  ([ids]) => !picks.length || members(ids).some((id) => picks.includes(id)),
);
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (queue.length) await run(queue.shift());
  }),
);
await browser.close();
if (failures.length) {
  console.error("Incomplete scenarios: " + failures.join(", "));
  process.exitCode = 1;
}
{
  const result = {};
  for (const id of Object.keys(base).filter(
    (id) => /^0[34]/.test(id) || ["08.02-R06", "08.09-R03"].includes(id),
  )) {
    if (failures.includes(id)) continue;
    try {
      result[id] = JSON.parse(await readFile(fileFor(id), "utf8")).check;
    } catch {}
  }
  await writeFile(out + "results.json", JSON.stringify(result, null, 2) + "\n");
  console.log("Recorded", Object.keys(result).length);
}

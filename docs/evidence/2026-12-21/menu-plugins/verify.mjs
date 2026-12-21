import fs from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import vm from "node:vm";

const mod = (p) => import(pathToFileURL(resolve(p)).href);
const { editActions } = await mod("src/editor/actions.ts");
const { parseDocument, createNode } = await mod("src/domain/document.ts");
const { openPage } = await mod("src/domain/pages.ts");
const { commitEditorOperations } = await mod(
  "src/application/geometry-preview.ts",
);
const { commit, travel } = await mod("src/application/history.ts");
const { collectExportTargets } = await mod("src/application/export-targets.ts");
const dir = "docs/initiatives/2026-12-21-menu-plugins/";
const out = "output/playwright/menu-plugins/";
fs.mkdirSync(out, { recursive: true });
const menu = vm.runInNewContext(
  fs.readFileSync(dir + "menu.js", "utf8") + ";menus",
);
const entries = Object.values(menu)
  .flat()
  .flatMap((c) => c?.children || [c])
  .filter(Boolean);
const ids = new Set(entries.map((c) => c.id));
assert.deepEqual(
  editActions.map((a) => a.id).filter((id) => !ids.has(id)),
  [],
);
const base = openPage(
  parseDocument(
    JSON.parse(
      fs.readFileSync("public/examples/mobile-studio.forma.json", "utf8"),
    ),
  ),
  "atlas",
);
const scope = ["search", "north", "share"].map((id) =>
  base.nodes.find((n) => n.id === "atlas-tablet-" + id),
);
const ops = scope.map(({ id, name }) => ({
  type: "update",
  id,
  patch: { name: "控件 · " + name },
}));
const next = commitEditorOperations(base, ops, base.revision);
const expected = structuredClone(base);
expected.revision++;
for (const op of ops)
  expected.nodes.find((n) => n.id === op.id).name = op.patch.name;
assert.deepEqual(
  JSON.parse(JSON.stringify(next)),
  JSON.parse(JSON.stringify(expected)),
);
const hist = commit({ past: [], future: [], present: base }, next);
const restored = travel(hist, "undo").present;
assert.deepEqual({ ...restored, revision: base.revision }, base);
assert.throws(
  () => commitEditorOperations(next, ops, base.revision),
  /文件已变化/,
);
const a = { ...createNode("slice"), name: "home" },
  b = { ...createNode("slice"), name: "icons/home" };
const paths = (first) =>
  collectExportTargets({ ...base, nodes: [first, b] }).map((t) => t.path);
const before = paths(a),
  after = paths({ ...a, name: "icons/home" });
assert.notEqual(before[1], after[1]);
const report = {
  date: new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }),
  scope: "review only",
  node: process.version,
  sample: scope.map(({ name, style: { width, height } }) => ({
    name,
    width,
    height,
  })),
  menu: {
    top: Object.keys(menu),
    positions: entries.length,
    distinct: ids.size,
    matched: editActions.length,
  },
  transaction: {
    changed: ops.length,
    otherChangesExcludingRevision: 0,
    undoSteps: hist.past.length,
    staleRevisionRejected: true,
  },
  exportCase: { before, after },
  browsers: [],
};
console.log(report);
fs.writeFileSync(out + "checks.json", JSON.stringify(report, null, 2));
for (const name of ["chromium", "webkit", "firefox"]) {
  const browser = await (
    await mod("scripts/qa-browser.mjs")
  ).launchQaBrowser(name);
  try {
    const page = await browser.newPage({
      viewport: { width: 1265, height: 835 },
    });
    page.setDefaultTimeout(3500);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const network = [];
    page.on("request", (r) => {
      if (r.url().startsWith("http")) network.push(r.url());
    });
    await page.goto(pathToFileURL(resolve(dir + "index.html")).href);
    const get = (s) => page.locator(s),
      click = (s) => get(s).click(),
      has = async (s, t) =>
        assert((await get(s).innerText()).includes(t), s + ": expected " + t);
    const top = (n) =>
      get("#bar").getByRole("button", { name: n, exact: true }).click();
    const within = async (s) => {
      const b = await get(s).boundingBox(),
        v = page.viewportSize();
      assert(
        b &&
          b.x >= 0 &&
          b.y >= 0 &&
          b.x + b.width <= v.width + 1 &&
          b.y + b.height <= v.height + 1,
        JSON.stringify({ s, b, v }),
      );
    };
    await has("#popup", "检查控件尺寸");
    if (name === "chromium")
      await page.screenshot({ path: out + "proposal.png" });
    await get("#popup").getByText("检查控件尺寸").click();
    await has("#panel", "3 / 3");
    await has("#panel", "238 × 42");
    assert(await get("#undo").isDisabled());
    const prefix = () => get("#panel").getByText("批量添加名称前缀…").click();
    await click("#panel .primary");
    await prefix();
    if (name === "chromium")
      await page.screenshot({ path: out + "prefix.png" });
    await has("#panel", "应用 3 处");
    await get("#panel input").fill("bad/");
    assert(await get("#panel .primary").isDisabled());
    await get("#panel input").fill("控件 · ");
    await click("#panel .primary");
    assert.equal(
      await get("#layers")
        .getByText(/^控件 ·/)
        .count(),
      3,
    );
    await click("#undo");
    assert.equal(
      await get("#layers")
        .getByText(/^控件 ·/)
        .count(),
      0,
    );
    await top("编辑");
    await get("#popup").getByText("重做").click();
    assert.equal(
      await get("#layers")
        .getByText(/^控件 ·/)
        .count(),
      3,
    );
    await click("#undo");
    await top("插件");
    await get("#popup")
      .getByText(/再次运行/)
      .click();
    await has("#panel", "应用 3 处");
    assert.equal(
      await get("#layers")
        .getByText(/^控件 ·/)
        .count(),
      0,
    );
    await get("#panel").getByText("取消", { exact: true }).click();
    await prefix();
    await get("#layers input").nth(3).uncheck();
    await has("#panel", "之前的预览作废");
    assert(await get("#undo").isDisabled());
    await click("#reset");
    await click("#none");
    assert.equal(await get("#panel .option:disabled").count(), 2);
    await click("#reset");
    for (const m of ["dev", "locked", "busy"]) {
      await get("#mode").selectOption(m);
      assert(await get("#panel .option").nth(1).isDisabled());
      assert.equal(
        await get("#panel .option").nth(0).isDisabled(),
        m === "busy",
      );
    }
    await click("#reset");
    await get("#panel").getByText("管理插件").click();
    await get("#panel input").nth(1).uncheck();
    await top("插件");
    assert.equal(
      await get("#popup")
        .getByText("批量添加名称前缀…")
        .locator("..")
        .getAttribute("aria-disabled"),
      "true",
    );
    await click("#reset");
    const found = {};
    for (const w of ["React", "组件库", "插件"]) {
      await click("#find");
      await get("#query").fill(w);
      found[w] = await get("#results button").count();
      assert(found[w] > 0);
      await page.keyboard.press("Escape");
    }
    await click("#find");
    await get("#query").fill("前缀");
    await page.keyboard.press("Enter");
    await has("#panel", "应用 3 处");
    await click("#reset");
    for (const size of [
      { width: 1265, height: 835 },
      { width: 900, height: 490 },
    ]) {
      await page.setViewportSize(size);
      for (const title of Object.keys(menu)) {
        await top(title);
        await within("#popup");
        assert.equal(
          await get("#popup button").count(),
          menu[title].filter(Boolean).length,
        );
        const subs = get("#popup [aria-haspopup=true]");
        for (let i = 0; i < (await subs.count()); i++) {
          await subs.nth(i).hover();
          await within("#sub");
          assert.equal(
            await get("#sub button").count(),
            menu[title].filter((c) => c?.children)[i].children.filter(Boolean)
              .length,
          );
          await page.keyboard.press("Escape");
        }
        await page.keyboard.press("Escape");
      }
    }
    await top("交付");
    if (name === "chromium") await page.screenshot({ path: out + "short.png" });
    assert.deepEqual(network, []);
    assert.deepEqual(errors, []);
    report.browsers.push({
      name,
      version: browser.version(),
      found,
      localFile: true,
      dimensions: ["1265x835", "900x490"],
      checks:
        "menu + submenus, size, prefix, invalid prefix, undo, redo, selection change, empty, dev, locked, busy, disable, rerun requires confirmation, search",
      network,
      errors,
    });
    fs.writeFileSync(out + "checks.json", JSON.stringify(report, null, 2));
    console.log(report.browsers.at(-1));
  } finally {
    await browser.close();
  }
}

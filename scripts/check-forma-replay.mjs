// Rebuild an archived export and replay its primary actions. All mutations are in a temporary copy.
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import {
  readFile,
  writeFile,
  mkdtemp,
  mkdir,
  rm,
  copyFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { tmpdir } from "node:os";
import { unzipSync, strFromU8 } from "fflate";
import { build, version as vite } from "vite";
import { launchQaBrowser } from "./qa-browser.mjs";

const require = createRequire(import.meta.url);
const source = "docs/evidence/2026-12-14/ui-audit/recheck/agent";
const archive = "docs/evidence/2026-12-15/product-review/replay";
const viewport = { width: 393, height: 852 };
const hash = (data) => createHash("sha256").update(data).digest("hex");
const inputs = [];
async function load(file, sha256) {
  const data = await readFile(path.join(source, file));
  assert.equal(hash(data), sha256, file);
  inputs.push({ file, sha256, bytes: data.length });
  return unzipSync(data);
}
const files = await load(
  "teahouse-react.zip",
  "f4df3009dad968373081606355053da52f9c01474b045bccd9f8d567f0a1c917",
);
const design = await load(
  "teahouse.forma",
  "eded3f7778e1221f258a49659feca25c60d1663c8549264cd54e5e134bd7c6af",
);
const doc = JSON.parse(strFromU8(design["document.json"]));
assert.deepEqual(JSON.parse(strFromU8(files["design.forma.json"])), doc);
const entry = "src/Page1.tsx",
  dataFile = "src/Page1.nodes.json";
const sourcePage = strFromU8(files[entry]);
const serialized = strFromU8(files[dataFile]);
const nodes = JSON.parse(serialized);
const programBlock = sourcePage.match(
  /const program: Program = (\{[\s\S]+?\});/,
)[1];
const program = JSON.parse(programBlock);
const byId = new Map(doc.nodes.map((node) => [node.id, node]));
const roots = doc.nodes.filter((n) => n.parentId === null);
assert.deepEqual(
  roots.map((n) => n.name),
  ["茶单首页", "茶品详情", "确认订单", "下单成功"],
);
assert.deepEqual(
  roots.map((n) => n.id),
  nodes.map((n) => n.id),
);
assert.equal(program.flows[0].id, roots[0].id);
const declared = doc.nodes.filter((n) => n.interaction?.actions);
assert.deepEqual(
  Object.fromEntries(declared.map((n) => [n.id, n.interaction])),
  program.rules,
);
const screens = ["查看茶品", "加入订单", "确认下单", "返回茶单"].map(
  (label, i) => {
    const btn = declared.find((n) => n.name === label);
    const text = doc.nodes.find(
      (n) => n.parentId === btn.id && n.text === label,
    );
    let root = btn;
    while (root.parentId) root = byId.get(root.parentId);
    assert.equal(root.id, roots[i].id);
    const target = btn.interaction.actions[0].target;
    assert.equal(target, roots[(i + 1) % 4].id);
    return {
      name: root.name,
      rootId: root.id,
      label,
      buttonId: btn.id,
      textId: text.id,
      target,
    };
  },
);
const detail = screens[1];
function collect(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    const found = collect(n.children ?? [], id);
    if (found) return found;
  }
}
const edited = JSON.parse(serialized);
const cta = collect(edited, detail.buttonId);
assert.equal(cta.name, detail.label);
const text = collect(cta.children, detail.textId);
assert.equal(text.text, detail.label);
cta.name = text.name = text.text = "去结算";
const altered = structuredClone(program);
altered.rules[detail.buttonId].actions[0].target = screens[3].rootId;
assert.equal(JSON.stringify(program, null, 2), programBlock);
const originalTarget = program.rules[detail.buttonId].actions[0].target;
const targetChanged = sourcePage.replace(
  programBlock,
  JSON.stringify(altered, null, 2),
);
assert.equal(
  sourcePage.replace(originalTarget, screens[3].rootId),
  targetChanged,
);
const report = {
  inputs,
  document: {
    id: doc.id,
    revision: doc.revision,
    nodes: doc.nodes.length,
    equalsProjectDocument: true,
    matchingInteractionRules: declared.length,
  },
  environment: {
    viewport,
    deviceScaleFactor: 1,
    node: process.version,
    vite,
    react: require("react/package.json").version,
    reactDom: require("react-dom/package.json").version,
  },
  screens,
  variants: {},
};
async function replay(browser, root, mode, indexes) {
  const pageSource = mode === "broken" ? targetChanged : sourcePage;
  const pageData = mode === "original" ? serialized : JSON.stringify(edited);
  await writeFile(path.join(root, entry), pageSource);
  await writeFile(path.join(root, dataFile), pageData);
  await build({
    root,
    configFile: false,
    envFile: false,
    publicDir: false,
    logLevel: "error",
  });
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    serviceWorkers: "block",
  });
  const errors = [];
  const steps = [];
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.on("pageerror", (e) => errors.push(e.message));
  const origin = "http://127.0.0.1:5241";
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (
      url.origin !== origin ||
      !/^(index\.html|assets\/[\w-]+\.(js|css))$/.test(file)
    ) {
      errors.push(url.href);
      return route.abort();
    }
    await route.fulfill({ path: path.join(root, "dist", file) });
  });
  await page.goto(origin);
  const active = page.locator("[data-active-screen]");
  const current = async () => active.getAttribute("data-screen");
  for (const i of indexes) {
    const s = screens[i];
    const label = mode !== "original" && i === 1 ? "去结算" : s.label;
    const target = mode === "broken" && i === 1 ? screens[3].rootId : s.target;
    const hotspot = active.locator(
      `[data-design-id="${s.buttonId}"][data-forma-hotspot]`,
    );
    await hotspot.waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect.getComputedTiming().iterations !== Infinity)
          .map((a) => a.finished.catch(() => {})),
      );
    });
    assert.equal(await current(), s.rootId);
    assert.equal(await active.getAttribute("aria-label"), s.name);
    assert.equal(await hotspot.getAttribute("aria-label"), label);
    assert.equal((await hotspot.innerText()).trim(), label);
    assert.equal(
      await hotspot.locator(`[data-design-id="${s.textId}"]`).textContent(),
      label,
    );
    const rect = await hotspot.boundingBox();
    assert.deepEqual(await active.boundingBox(), { x: 0, y: 0, ...viewport });
    const png = mode + "-" + (steps.length + 1) + ".png";
    const bytes = await page.screenshot({ path: path.join(root, png) });
    assert.equal(bytes.readUInt32BE(16), viewport.width);
    assert.equal(bytes.readUInt32BE(20), viewport.height);
    const center = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    console.log(png, s.name, label, rect, center);
    await page.mouse.click(center.x, center.y);
    await page
      .locator(`[data-active-screen][data-screen="${target}"]`)
      .waitFor();
    const actualTarget = await current();
    assert.equal(actualTarget, target);
    steps.push({
      png,
      sha256: hash(bytes),
      name: s.name,
      rootId: s.rootId,
      buttonId: s.buttonId,
      label,
      rect,
      center,
      declaredTarget: s.target,
      actualTarget,
      agreesWithOriginal: s.target === actualTarget,
    });
  }
  assert.equal(await current(), screens[0].rootId);
  assert.deepEqual(errors, []);
  report.variants[mode] = {
    injectedFault: mode === "broken",
    pageSha256: hash(pageSource),
    nodesSha256: hash(pageData),
    steps,
    returnedHome: true,
    errors,
  };
  await context.close();
}
const root = await mkdtemp(path.resolve(".tea-replay-"));
try {
  for (const [name, data] of Object.entries(files)) {
    const full = path.resolve(root, name);
    assert.ok(full.startsWith(root + path.sep));
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
  }
  const browser = await launchQaBrowser("chromium");
  try {
    report.environment.browser = browser.version();
    await replay(browser, root, "original", [0, 1, 2, 3]);
    await replay(browser, root, "broken", [0, 1, 3]);
    await replay(browser, root, "fixed", [0, 1, 2, 3]);
  } finally {
    await browser.close();
  }
  const { original, broken, fixed } = report.variants;
  assert.equal(broken.nodesSha256, fixed.nodesSha256);
  assert.equal(original.pageSha256, fixed.pageSha256);
  for (const i of [0, 2, 3])
    assert.equal(original.steps[i].sha256, fixed.steps[i].sha256);
  assert.notEqual(original.steps[1].sha256, fixed.steps[1].sha256);
  for (const [i, j] of [
    [0, 0],
    [1, 1],
    [2, 3],
  ])
    assert.equal(broken.steps[i].sha256, fixed.steps[j].sha256);
  const out = process.argv.includes("--archive")
    ? archive
    : await mkdtemp(path.join(tmpdir(), "forma-replay-"));
  await mkdir(out, { recursive: true });
  for (const variant of Object.values(report.variants)) {
    for (const { png } of variant.steps)
      await copyFile(path.join(root, png), path.join(out, png));
  }
  await writeFile(
    path.join(out, "replay.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log("Output", out);
} finally {
  await rm(root, { recursive: true, force: true });
}

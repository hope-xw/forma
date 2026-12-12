import { createStarter } from "./src/domain/seed.ts";
import { createNode, parseDocument } from "./src/domain/document.ts";
import { nativeDesignSystem } from "./src/design-system/tokens.ts";
import { exportReactCode } from "./server/runtime-capabilities.ts";
import { subtreeIds } from "./src/domain/tree.ts";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { preview } from "vite";
import { launchQaBrowser } from "./scripts/qa-browser.mjs";
import assert from "node:assert/strict";
import path from "node:path";
const d = createStarter(),
  s = (d.designSystem = nativeDesignSystem()),
  [b, l] = d.nodes;
const section = createNode("section", null);
section.variableModes = { semantic: "dark" };
d.nodes.unshift(section);
b.parentId = section.id;
b.variableBindings = { fill: "color-surface" };
b.style.x = -2000;
b.style.y = -2300;
const bytes = await readFile("tests/fixtures/forma-geometry-test.ttf");
const font = "font-" + createHash("sha256").update(bytes).digest("hex");
d.fonts = {
  [font]: {
    name: "sample",
    axes: [],
    data: "data:font/ttf;base64," + bytes.toString("base64"),
  },
};
s.styles["custom-style"] = {
  id: "custom-style",
  kind: "text",
  name: "Custom",
  description: "",
  properties: { fontFamily: font },
  bindings: {},
};
l.text = "ABC";
l.styleBindings = { text: "custom-style" };
const doc = parseDocument(d),
  scoped = subtreeIds(doc, [b.id]);
const { files, delivery } = exportReactCode(doc, b.id, scoped, {});
assert.ok(!JSON.stringify(files).includes(section.id));
const dir = await mkdtemp("/private/tmp/forma-agent-mode-font-");
let server, browser;
try {
  for (const [name, content] of Object.entries(files)) {
    const filename = path.join(dir, name);
    assert.ok(filename.startsWith(dir + "/"));
    await mkdir(path.dirname(filename), { recursive: true });
    await writeFile(filename, content);
  }
  for (const args of [
    [
      "install",
      "--offline",
      "--include=dev",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
    ],
    ["run", "build"],
  ])
    execFileSync("npm", args, { cwd: dir, stdio: "pipe", timeout: 120000 });
  server = await preview({
    root: dir,
    configFile: false,
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 0 },
  });
  browser = await launchQaBrowser("chromium");
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:" + server.httpServer.address().port + "/");
  const board = p.locator('[data-design-id="' + b.id + '"]');
  await board.waitFor();
  const actual = await board.evaluate(
    async (el, { font, id }) => {
      const label = el.querySelector('[data-design-id="' + id + '"]');
      const result = await document.fonts.load('16px "' + font + '"');
      await document.fonts.ready;
      const { left, top } = el.getBoundingClientRect();
      return {
        left,
        top,
        bg: getComputedStyle(el).backgroundColor,
        font: getComputedStyle(label).fontFamily,
        fonts: result.map((f) => f.status),
      };
    },
    { font, id: l.id },
  );
  console.log(
    JSON.stringify(
      { browser: browser.version(), delivery, actual, errors },
      null,
      2,
    ),
  );
  const rgb = actual.bg
    .match(/^color\(srgb (.+)\)$/)?.[1]
    ?.split(" ")
    .map((f) => Math.round(Number(f) * 255));
  assert.deepStrictEqual(rgb, [32, 39, 52]);
  assert.equal(actual.left, 0);
  assert.equal(actual.top, 0);
  assert.deepStrictEqual(actual.fonts, ["loaded"]);
  assert.equal(actual.font, font);
  assert.deepStrictEqual(errors, []);
} finally {
  await browser?.close();
  await server?.close();
  await rm(dir, { recursive: true, force: true });
}

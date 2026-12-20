// Reuse the existing conditional Node test body and its fixtures verbatim.
// The isolated page owns the database. Forward assertion data to Node so no
// test framework or file-system polyfill has to ship in the browser bundle.
// Run from the checkout root at v0.36.0, with no running Forma instance needed.
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
const text = readFileSync("tests/project-memory.test.ts", "utf8");
function clip(a, b) {
  const start = text.indexOf(a),
    end = text.indexOf(b, start + 1);
  assert(start >= 0 && end > start);
  return text.slice(start, end);
}
const indexed = clip(
  '(typeof indexedDB === "undefined" ? test.skip : test)(',
  'test("hybrid tokens',
);
const fixtures =
  clip("const date = ", 'test("project CRUD') +
  clip("function layer(", "function checkoutDesign");
const bundle = await build({
  stdin: {
    loader: "ts",
    resolveDir: process.cwd() + "/tests",
    contents: `
import { createNode } from "../src/domain/document";
import { IndexedDbProjectMemoryRepository } from "../src/infrastructure/project-memory-store";
import {BrowserDocumentRepository,createLocalFileWithKey,deleteLocalFile,readLocalDocument} from "../src/infrastructure/storage";
import {designEpisodeSchema,fileScopeId,projectScopeId} from "../src/agent/project-memory";
${fixtures}
const checks=[];
const assert={
  equal(actual,expected){checks.push(["strictEqual",actual,expected]);},
  deepEqual(actual,expected){checks.push(["deepStrictEqual",actual,expected]);},
  async rejects(action,expected){try{await action} catch(e){checks.push(["deepStrictEqual",{message:e.message},expected]);return;} throw Error("missing rejection");}
};
function test(name,fn){globalThis.runCase=async()=>{await fn();return {name,checks}};}
${indexed}`,
  },
  bundle: true,
  format: "iife",
  write: false,
  external: ["path", "fs"],
  platform: "browser",
  define: {
    "process.env.NODE_ENV": '"production"',
    "import.meta.env.DEV": "false",
  },
  logLevel: "silent",
});
for (const engine of ["chromium", "webkit", "firefox"]) {
  const browser = await launchQaBrowser(engine);
  try {
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await ctx.route("**/*", (route) =>
      route.request().isNavigationRequest()
        ? route.fulfill({
            status: 200,
            contentType: "text/html",
            body: "<title>offline test</title>",
          })
        : route.abort(),
    );
    await page.goto("https://forma-test.invalid/");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    assert.deepEqual(errors, []);
    const result = await page.evaluate(() => runCase());
    assert.deepEqual(errors, []);
    assert(result.checks.length >= 14);
    for (const [mode, a, b] of result.checks) assert[mode](a, b);
    console.log(
      JSON.stringify({
        engine,
        version: browser.version(),
        test: result.name,
        assertions: result.checks.length,
        errors,
      }),
    );
    await ctx.close();
  } finally {
    await browser.close();
  }
}

// node --import tsx scripts/check-follow-files-sources.mjs apple|sds|desktop
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { importFigma } from "../src/infrastructure/design-import/figma.ts";
import { parseDocument } from "../src/domain/document.ts";
import { checkFigmaVariantImport } from "./check-figma-variants.mjs";
const dir = "tmp/ui-238/files",
  evidence = "docs/evidence/2026-12-14/ui-audit/recheck/files";
await mkdir(dir, { recursive: true });
await mkdir(evidence, { recursive: true });
const task = process.argv[2];
// Re-use pinned audits. Run only the relevant phases, redirect all local originals and artifacts.
async function run(name, patch) {
  const src = await readFile("scripts/check-" + name + ".mjs", "utf8");
  const file = path.resolve(
    dir,
    "run-" + name + "-" + (process.env.BROWSER_ENGINE || "chromium") + ".mjs",
  );
  await writeFile(
    file,
    patch(src)
      .replaceAll('from "./qa-browser', 'from "../../../scripts/qa-browser')
      .replaceAll(
        'from "./apple-kit-pixels',
        'from "../../../scripts/apple-kit-pixels',
      )
      .replaceAll('from "../src/', 'from "../../../src/'),
  );
  await import(pathToFileURL(file).href);
}
if (task === "apple") {
  process.env.FORMA_URL ??= "http://127.0.0.1:5201/?editor=1";
  process.env.FORMA_APPLE_KIT_OUTPUT = dir + "/apple";
  process.env.FORMA_APPLE_SOURCE_EVIDENCE ??= "output/playwright/apple-kit";
  process.argv[2] =
    process.env.FORMA_SKETCH_FILE ||
    path.join(process.env.HOME, "Downloads/Apple iOS 27 UI Kit.sketch");
  await run(
    "apple-kit-import",
    (s) =>
      s.slice(
        0,
        s.indexOf(
          "  await context.close();\n  context = await browser.newContext(settings);",
        ),
      ) + "} finally {await browser.close();}",
  );
  const report = JSON.parse(await readFile(dir + "/apple/result.json"));
  const a = report.structure;
  const stats = {
    browser: report.browser,
    phases: report.phases,
    sha256: a.sha256,
    pages: a.pages.length,
    source: a.sourceNodes,
    linked: a.linkedInstances,
    invalid: a.invalidInstanceRef,
    mismatches: a.mismatches,
  };
  await writeFile(
    evidence + "/apple.json",
    JSON.stringify(stats, null, 2) + "\n",
  );
  console.log(stats);
  assert.deepEqual(
    [stats.pages, stats.source, stats.linked, stats.invalid],
    [36, 13914, 4798, 0],
  );
  assert.ok(Object.values(stats.mismatches).every((v) => v === 0));
} else if (task === "sds") {
  const filename = "figma-simple-design-system.fig";
  const bytes = await readFile(
    path.join(process.env.FORMA_IMPORT_FIXTURES, filename),
  );
  const raw = await importFigma(bytes, filename);
  const doc = {
    ...parseDocument(raw.document),
    importReport: { issues: raw.issues },
  };
  const report = {
    pages: doc.pages.length,
    layers: doc.pages.reduce((n, p) => n + (p.nodes ?? doc.nodes).length, 0),
    issues: doc.importReport.issues.length,
    checked: await checkFigmaVariantImport(bytes, doc),
    engines: {},
  };
  assert.deepEqual(
    [report.pages, report.layers, report.checked.targetMatches],
    [30, 18360, 227],
  );
  for (const engine of ["chromium", "firefox", "webkit"]) {
    process.env.BROWSER_ENGINE = engine;
    await run("figma-motion", (s) =>
      s.replace("output/playwright/design-import", dir),
    );
    const m = JSON.parse(await readFile(dir + "/" + engine + "/motion.json"));
    assert.equal(m.samples.length, 11);
    report.sha256 = m.sha256;
    report.engines[engine] = {
      browser: m.browser,
      targets: m.samples.map((x) => x.id),
      errors: m.errors,
    };
    await writeFile(
      evidence + "/sds.json",
      JSON.stringify(report, null, 2) + "\n",
    );
  }
}
if (task === "desktop") {
  process.env.FORMA_DESKTOP_EXECUTABLE ??=
    "/Applications/Forma.app/Contents/MacOS/Forma";
  process.env.FORMA_DESKTOP_RESULT_FILE = path.resolve(dir, "desktop.json");
  process.argv[2] = "docs/evidence/2026-11-22/design-import/shared-paint.fig";
  await run("design-import-desktop", (s) =>
    s
      .replace(
        'new URL("../package.json", import.meta.url)',
        'new URL("../../../package.json", import.meta.url)',
      )
      .replace("    pkg.version,", '    "0.29.0",')
      .replace(
        "version: pkg.version,",
        "version: await first.evaluate(() => window.formaDesktop.version),",
      ),
  );
  const stats = JSON.parse(await readFile(dir + "/desktop.json"));
  assert.equal(stats.protocol, "forma:");
  await writeFile(
    evidence + "/desktop.json",
    JSON.stringify(stats, null, 2) + "\n",
  );
}

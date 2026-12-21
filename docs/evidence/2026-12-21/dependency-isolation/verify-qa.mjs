// Run from the repository root. Conservatively add every matching local
// scenario, including scenarios not executed by the default browser suite.
// This is a supplement to the production graph. It loads no test or app code.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  analyzeDependencies,
  cycles,
  sourceLayer,
} from "../../../../scripts/dependency-graph.mjs";

const { files, all, report } = analyzeDependencies(".", {
  tools: true,
  tests: true,
});
assert.deepEqual(report.unresolved, []);
const matching = (re) => [...files].filter((file) => re.test(file));
const browser = matching(/^scripts\/check-[a-z0-9-]+\.browser\.js$/);
const scripts = (names) =>
  names.map((name) => "scripts/check-" + name + ".browser.js");
const local = new Map();
const external = new Map([
  ["tests/library-promotion.test.ts", "vitest | node:test"],
  ["tests/project-memory.test.ts", "vitest | node:test"],
  [
    "tests/release-pipeline.test.ts",
    "data URL of a literal release-notes array",
  ],
]);
function add(entry, targets) {
  assert.ok(files.has(entry) && targets.length, entry);
  assert.ok(!local.has(entry), entry);
  for (const target of targets) {
    assert.ok(files.has(target), target);
    all.get(entry).add(target);
  }
  local.set(entry, targets);
}
add("scripts/run-browser-checks.mjs", [
  ...browser,
  ...matching(/^scripts\/bench-.+\.browser\.js$/),
]);
add("scripts/check-desktop-workflows.mjs", browser);
add("scripts/verify-exports.mjs", browser);
add(
  "scripts/check-follow-canvas.mjs",
  matching(/^scripts\/check-follow-canvas-.+\.mjs$/),
);
const patched = "scripts/check-follow-files-sources.mjs";
const sources = Array.from(
  readFileSync(patched, "utf8").matchAll(/\bawait run\(\s*"([a-z-]+)"/g),
  (m) => "scripts/check-" + m[1] + ".mjs",
);
assert.equal(sources.length, 3);
add(patched, sources);
add(
  "scripts/check-follow-conversation.mjs",
  scripts(["agent-incomplete", "agent-live-stream", "agent-canvas-chat"]),
);
add("scripts/check-follow-wave.mjs", scripts(["agent-wave-ab"]));
add(
  "scripts/check-follow-delivery.mjs",
  scripts(["nested-instances", "workspace-home"]),
);
add(
  "scripts/check-desktop-delivery.mjs",
  scripts(["agent-live-stream", "agent-incomplete"]),
);
add("scripts/check-mobile-pilot.mjs", scripts(["designer-delivery"]));
add("tests/architecture-boundaries.test.ts", [
  "scripts/check-architecture.mjs",
  "scripts/check-renderer-isolation.mjs",
  "scripts/check-built-dependencies.mjs",
  "scripts/report-dependencies.mjs",
]);
add("tests/design-archive.test.ts", ["electron/main.mjs"]);
add("tests/desktop-menu.test.ts", ["electron/menu.mjs"]);
add("tests/system-fonts-and-outline.test.ts", ["electron/system-fonts.mjs"]);
// The Node hooks in this test redirect "electron" to an in-memory stub.
add("tests/agent-http-integration.test.ts", ["electron/main.mjs"]);
add(
  "tests/support/storage-tab.ts",
  ["storage", "project-memory-store", "library-catalog-store"].map(
    (n) => "src/infrastructure/" + n + ".ts",
  ),
);
for (const ref of report.opaque)
  assert.ok(local.has(ref.file) || external.has(ref.file), JSON.stringify(ref));
const layers = new Map();
for (const [name, targets] of all) {
  const from = sourceLayer(name);
  if (!layers.has(from)) layers.set(from, new Set());
  for (const target of targets)
    if (sourceLayer(target) !== from) layers.get(from).add(sourceLayer(target));
}
const result = {
  files: files.size,
  layers: report.layers,
  unresolved: report.unresolved,
  computed: report.opaque,
  nonModuleReads: report.computedResources.filter((r) => !local.has(r.file)),
  externalOrGenerated: Object.fromEntries(external),
  sharedBrowserCandidates: browser,
  expanded: Object.fromEntries(
    [...local].map(([name, targets]) => [
      name,
      browser.every((q) => targets.includes(q))
        ? [
            "<sharedBrowserCandidates>",
            ...targets.filter((f) => !browser.includes(f)),
          ]
        : targets,
    ]),
  ),
  cycles: cycles(all),
  layerCycles: cycles(layers),
};
console.log(JSON.stringify(result, null, 2));
assert.deepEqual(result.cycles, []);
assert.deepEqual(result.layerCycles, []);

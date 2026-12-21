// Run with node --import tsx after test:browser. Read ZIPs in memory only.
// This augments the install, build and browser checks in scripts/verify-exports.mjs.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { posix, join } from "node:path";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import ts from "typescript";
import {
  sourceImports,
  cycles,
} from "../../../../scripts/dependency-graph.mjs";
import {
  runtimeModules,
  playerModules,
  sourcePath,
} from "../../../../src/compiler/runtime-sources.ts";
const directory = process.argv[2] ?? "output/playwright";
const fixtures = JSON.parse(
  readFileSync(join(directory, "export-fixtures.json"), "utf8"),
);
assert(Array.isArray(fixtures) && fixtures.length);
assert.equal(new Set(fixtures).size, fixtures.length);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const originals = Object.fromEntries(
  [...runtimeModules, ...playerModules].map((name) => [
    name,
    hash(readFileSync(sourcePath(name))),
  ]),
);
const code = /\.[cm]?[jt]sx?$/;
const summaries = [];
for (const name of fixtures) {
  assert.match(name, /^[a-z0-9-]+$/);
  const zip = readFileSync(join(directory, name + "-check.zip"));
  const inventory = new Set();
  const files = unzipSync(zip, {
    filter: ({ name: path }) => {
      inventory.add(path);
      return code.test(path) || path === "package.json";
    },
  });
  const project = JSON.parse(strFromU8(files["package.json"]));
  const dependencies = new Set([
    ...Object.keys(project.dependencies ?? {}),
    ...Object.keys(project.devDependencies ?? {}),
  ]);
  const graph = new Map();
  const external = new Set();
  let edges = 0,
    types = 0;
  const check = (target, msg) => assert(target, name + ": " + msg);
  const common = Object.keys(originals).filter((k) => files[k]);
  for (const file of common)
    check(
      hash(files[file]) === originals[file],
      "runtime content mismatch " + file,
    );
  for (const file of runtimeModules)
    check(files[file], "missing runtime " + file);
  const players = playerModules.filter((k) => files[k]);
  check(
    !players.length || players.length === playerModules.length,
    "partial prototype runtime",
  );
  for (const [file, bytes] of Object.entries(files)) {
    if (!code.test(file)) continue;
    const source = ts.createSourceFile(
      file,
      strFromU8(bytes),
      ts.ScriptTarget.Latest,
      true,
    );
    const imports = new Set();
    graph.set(file, imports);
    for (const edge of sourceImports(source)) {
      const spec = edge.specifier;
      check(!!spec && !edge.opaque, "nonliteral dependency of " + file);
      if (!spec.startsWith(".")) {
        const dependency = spec
          .split("/")
          .slice(0, spec.startsWith("@") ? 2 : 1)
          .join("/");
        check(
          dependencies.has(dependency),
          "undeclared dependency " + dependency,
        );
        external.add(spec);
        continue;
      }
      const root = posix.join(posix.dirname(file), spec.split(/[?#]/, 1)[0]);
      check(
        !root.startsWith("../") && !posix.isAbsolute(root),
        "outside project " + spec,
      );
      const target = [
        "",
        ".ts",
        ".tsx",
        ".js",
        ".jsx",
        "/index.ts",
        "/index.tsx",
      ]
        .map((s) => root + s)
        .find((k) => inventory.has(k));
      check(target, "unresolved " + file + " -> " + spec);
      if (code.test(target)) {
        imports.add(target);
        edges++;
        if (edge.kind === "type") types++;
      }
    }
  }
  const loops = cycles(graph);
  assert.deepEqual(loops, [], name);
  summaries.push({
    name,
    sha256: hash(zip),
    modules: graph.size,
    localImports: edges,
    typeImports: types,
    external: [...external].sort(),
    runtime: common.length,
    hasPlayer: !!players.length,
    cycles: loops,
  });
}
console.log(
  JSON.stringify(
    { projects: fixtures.length, sharedSources: originals, results: summaries },
    null,
    2,
  ),
);

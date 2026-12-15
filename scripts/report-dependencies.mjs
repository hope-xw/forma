// Read-only source inventory. This deliberately does not infer unused code.
import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import {
  localTarget,
  sourceExtensions,
  sourceImports,
  sourceLayer,
} from "./check-architecture.mjs";

const root = process.cwd();
const files = ts.sys
  .readDirectory(root, sourceExtensions, undefined, [
    "src/**/*",
    "server/**/*",
    "electron/**/*",
    "scripts/**/*",
    "vite.config.ts",
  ])
  .map((file) => path.relative(root, file).split(path.sep).join("/"))
  .sort();
if (!files.some((file) => file.startsWith("src/")))
  throw Error("Missing src directory");
const graph = new Map(files.map((file) => [file, new Set()]));
const options = {
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  allowJs: true,
};
const layers = {};
const imports = {};
const unresolved = [];
for (const file of files) {
  const source = readFileSync(file, "utf8");
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
  const layer = sourceLayer(file);
  layers[layer] = (layers[layer] ?? 0) + 1;
  for (const { specifier, kind } of sourceImports(parsed)) {
    const name = localTarget(file, specifier);
    if (!name || /\.(css|json)$/.test(name)) continue;
    const resolved = ts.resolveModuleName(
      path.resolve(root, name),
      path.resolve(root, file),
      options,
      ts.sys,
    ).resolvedModule;
    const target =
      resolved &&
      path.relative(root, resolved.resolvedFileName).split(path.sep).join("/");
    if (!target || !graph.has(target)) {
      unresolved.push({ file, specifier });
      continue;
    }
    // Vite embeds raw runtime sources as strings in the exported project.
    const mode = /[?&]raw(?:&|$)/.test(specifier) ? "raw" : kind;
    const key = layer + " -> " + sourceLayer(target);
    const counts = (imports[key] ??= {});
    counts[mode] = (counts[mode] ?? 0) + 1;
    if (mode === "static") graph.get(file).add(target);
  }
}

// Group mutually reachable files. Type references and deferred imports cannot
// establish a static initialization cycle by themselves.
const reachable = new Map();
for (const [file, inputs] of graph) {
  const seen = new Set(inputs);
  for (const input of seen) for (const next of graph.get(input)) seen.add(next);
  reachable.set(file, seen);
}
const grouped = new Set();
const cycles = [];
for (const [file, inputs] of reachable) {
  if (!inputs.has(file) || grouped.has(file)) continue;
  const group = [...inputs]
    .filter((other) => reachable.get(other).has(file))
    .sort();
  for (const member of group) grouped.add(member);
  cycles.push(group);
}
console.log(
  JSON.stringify(
    { fileCount: files.length, layers, imports, cycles, unresolved },
    null,
    2,
  ),
);

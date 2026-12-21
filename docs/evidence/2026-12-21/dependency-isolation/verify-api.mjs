// Run in the current checkout. Pass extracted source roots containing tsconfig.json.
// This checks names and whether the export is a value. It is not a signature comparison.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import ts from "typescript";
function exportsIn(root) {
  const config = resolve(root, "tsconfig.json");
  const { config: raw, error } = ts.readConfigFile(config, ts.sys.readFile);
  assert.equal(error, undefined);
  const { options } = ts.parseJsonConfigFileContent(
    raw,
    ts.sys,
    root,
    {},
    config,
  );
  const sources = ts.sys.readDirectory(
    root,
    [".ts", ".tsx", ".mts", ".js", ".mjs", ".cts", ".cjs"],
    undefined,
    ["src/**/*", "server/**/*", "electron/**/*", "shared/**/*"],
  );
  const program = ts.createProgram(sources, { ...options, allowJs: true });
  const checker = program.getTypeChecker();
  const found = new Map();
  for (const file of sources) {
    const source = program.getSourceFile(file);
    assert(source, file);
    const module = checker.getSymbolAtLocation(source);
    if (!module) continue;
    const names = new Map();
    for (const member of checker.getExportsOfModule(module)) {
      const original =
        member.flags & ts.SymbolFlags.Alias
          ? checker.getAliasedSymbol(member)
          : member;
      names.set(
        member.getName(),
        original.flags & ts.SymbolFlags.Value ? "value" : "type",
      );
    }
    found.set(relative(root, file), names);
  }
  return found;
}
const count = (api) =>
  Array.from(api.values()).reduce((sum, group) => sum + group.size, 0);
const current = exportsIn(process.cwd());
const result = Object.create(null);
assert(process.argv.length > 2, "Provide one or more baseline trees");
for (const dir of process.argv.slice(2)) {
  const root = resolve(dir);
  const version =
    "v" +
    JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version;
  const old = exportsIn(root);
  assert(old.size > 0);
  const missing = {},
    mismatch = {},
    added = {};
  for (const [file, names] of old) {
    const now = current.get(file);
    if (!now) {
      missing[file] = "Entire file";
      continue;
    }
    for (const [key, kind] of names) {
      if (!now.has(key)) (missing[file] ??= []).push(key);
      else if (now.get(key) !== kind)
        (mismatch[file] ??= []).push([key, kind, now.get(key)]);
    }
    for (const key of now.keys())
      if (!names.has(key)) (added[file] ??= []).push(key);
  }
  result[version] = {
    files: old.size,
    filesAfter: current.size,
    before: count(old),
    after: count(current),
    missing,
    mismatch,
    added,
  };
  if (Object.keys(missing).length || Object.keys(mismatch).length)
    process.exitCode = 1;
}
console.log(JSON.stringify(result, null, 2));

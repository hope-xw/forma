// Run against the ZIP files downloaded by the production UI, before any
// compiler or package manager can replace their contents.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { unzipSync, strFromU8 } from "fflate";
import ts from "typescript";
import {
  runtimeModules,
  playerModules,
  sourcePath,
} from "../../../../src/compiler/runtime-sources.ts";

const folder = process.argv[2] ?? "output/playwright";
const names = JSON.parse(
  readFileSync(path.join(folder, "export-fixtures.json"), "utf8"),
);
assert.ok(names.length > 0);
assert.equal(new Set(names).size, names.length);
const player = new Set(playerModules);
const modules = [...runtimeModules, ...playerModules];
const hashes = {};
const files = {};
for (const file of modules) {
  const original = readFileSync(sourcePath(file));
  files[file] = original;
  hashes[file] = createHash("sha256").update(original).digest("hex");
}
const result = {
  runtimeOnly: [],
  withPrototype: [],
  sha256: hashes,
  checkedSourceFiles: 0,
  imports: new Set(),
};
for (const name of names) {
  assert.match(name, /^[a-z0-9-]+$/);
  const zip = unzipSync(readFileSync(path.join(folder, name + "-check.zip")));
  const withPrototype = Object.hasOwn(zip, "src/PrototypePlayer.tsx");
  for (const file of modules) {
    if (!withPrototype && player.has(file)) {
      assert(!Object.hasOwn(zip, file), name + " stray " + file);
      continue;
    }
    assert(zip[file], name + " missing " + file);
    assert(
      files[file].equals(zip[file]),
      name + " differs from " + sourcePath(file),
    );
  }
  result[withPrototype ? "withPrototype" : "runtimeOnly"].push(name);
  for (const [file, bytes] of Object.entries(zip)) {
    if (!/^(?:src|domain)\/.*\.[mc]?[jt]sx?$/.test(file)) continue;
    result.checkedSourceFiles++;
    const source = ts.preProcessFile(strFromU8(bytes), true, true);
    for (const { fileName: spec } of source.importedFiles) {
      if (!spec.startsWith(".")) {
        result.imports.add(spec);
        assert.match(
          spec,
          /^react(?:-dom)?(?:\/|$)/,
          name + ": " + file + " imports " + spec,
        );
        continue;
      }
      const target = path.posix.join(
        path.posix.dirname(file),
        spec.replace(/\?raw$/, ""),
      );
      assert(
        /^(?:src|domain)\//.test(target),
        name + " escapes project: " + target,
      );
      assert(
        ["", ".ts", ".tsx", ".js", ".jsx", "/index.ts", "/index.tsx"].some(
          (ext) => Object.hasOwn(zip, target + ext),
        ),
        name + " missing import " + target,
      );
    }
  }
}
console.log(
  JSON.stringify({ ...result, imports: [...result.imports].sort() }, null, 2),
);

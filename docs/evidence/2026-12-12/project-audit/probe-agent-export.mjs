// From the Forma root run node --import tsx <path-to>/probe-agent-export.mjs.
// Check local TypeScript imports against only the returned artifacts in memory.
// No network calls or writing artifacts into a real workspace.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname, relative } from "node:path";
import { pathToFileURL } from "node:url";
const loadModule = (file) => import(pathToFileURL(resolve(file + ".ts")).href);
const require = createRequire(resolve("package.json"));
const { unzipSync, strFromU8 } = require("fflate");
const ts = require("typescript");
const { createStarter } = await loadModule("src/domain/seed");
const { parseDocument } = await loadModule("src/domain/document");
const { exportReactCode } = await loadModule("server/runtime-capabilities");
const root = "docs/evidence/2026-12-11/";
function zipFiles(path) {
  return Object.fromEntries(
    Object.entries(unzipSync(readFileSync(root + path))).map(([key, bytes]) => [
      key,
      strFromU8(bytes),
    ]),
  );
}
const teahouse = parseDocument(
  JSON.parse(zipFiles("teahouse-reopen/teahouse.forma")["document.json"]),
);
const aura = parseDocument(
  JSON.parse(readFileSync("public/examples/aura-showcase.forma.json", "utf-8")),
);
function probe(files) {
  const base = resolve(".virtual-agent-output");
  const virtual = new Map(
    Object.entries(files).map(([path, content]) => [
      resolve(base, path),
      content,
    ]),
  );
  const sources = [...virtual.keys()].filter((k) => /\.tsx?$/.test(k));
  const dirs = new Set([base, ...sources.map((file) => dirname(file))]);
  const host = {
    fileExists: (file) => virtual.has(file),
    readFile: (file) => virtual.get(file),
    directoryExists: (dir) => dirs.has(dir),
  };
  const options = {
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    resolveJsonModule: true,
  };
  const imports = [];
  for (const src of sources) {
    const ast = ts.createSourceFile(
      src,
      virtual.get(src),
      options.target,
      true,
    );
    for (const stmt of ast.statements) {
      const spec = stmt.moduleSpecifier?.text;
      if (!spec?.startsWith(".")) continue;
      const mod = ts.resolveModuleName(
        spec.replace(/\?raw$/, ""),
        src,
        options,
        host,
      );
      imports.push({
        from: relative(base, src),
        spec,
        ok: spec.endsWith(".css")
          ? host.fileExists(resolve(dirname(src), spec))
          : Boolean(mod.resolvedModule),
      });
    }
  }
  return {
    files: Object.keys(files).sort(),
    relativeImports: imports.length,
    unresolved: imports.filter((link) => !link.ok),
  };
}
const results = {};
for (const [name, doc] of [
  ["starter", createStarter()],
  ["aura", aura],
  ["teahouse", teahouse],
]) {
  const { files } = exportReactCode(doc, null, null, {});
  results[name] = probe(files);
}
results.teahouseUiZip = probe(
  zipFiles("agent-delivery/teahouse/teahouse-react.zip"),
);
console.log(JSON.stringify(results, null, 2));

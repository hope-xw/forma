import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { cycles, sourceImports } from "./dependency-graph.mjs";

// Inspect the files actually delivered to the browser, including worker entry
// points. Rollup's module graph alone cannot detect cycles caused by chunking.
export function checkBuiltDependencies(directory) {
  const root = path.resolve(directory);
  const files = new Set(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((item) => item.isFile())
      .map((item) =>
        path
          .relative(root, path.join(item.parentPath, item.name))
          .split(path.sep)
          .join("/"),
      ),
  );
  const scripts = [...files].filter((file) => /\.[cm]?js$/.test(file)).sort();
  if (!scripts.length) throw new Error("No JavaScript output in " + root);
  const graph = () => new Map(scripts.map((file) => [file, new Set()]));
  const eager = graph(),
    all = graph();
  const missing = [],
    opaque = [],
    external = new Set();
  const imports = { static: 0, dynamic: 0, worker: 0, url: 0 };
  for (const file of scripts) {
    const source = ts.createSourceFile(
      file,
      readFileSync(path.join(root, file), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    for (const { specifier, kind, line } of sourceImports(source)) {
      if (kind === "resource") continue;
      if (specifier === undefined) {
        opaque.push({ file, line, kind });
        continue;
      }
      if (kind === "url" && specifier.startsWith("data:")) continue;
      if (
        /^[a-z]+:/i.test(specifier) ||
        (!specifier.startsWith(".") &&
          !specifier.startsWith("/") &&
          kind !== "url" &&
          kind !== "worker")
      ) {
        external.add(specifier);
        continue;
      }
      const local = specifier.split(/[?#]/, 1)[0];
      const target = local.startsWith("/")
        ? path.posix.normalize(local).slice(1)
        : path.posix.join(path.posix.dirname(file), local);
      if (!files.has(target)) {
        missing.push({ file, line, specifier });
        continue;
      }
      if (!all.has(target)) continue;
      imports[kind]++;
      all.get(file).add(target);
      if (kind === "static") eager.get(file).add(target);
    }
  }
  const staticCycles = cycles(eager);
  const allCycles = cycles(all);
  return {
    ok: !missing.length && !opaque.length && !allCycles.length,
    files: scripts.length,
    imports,
    external: [...external].sort(),
    missing,
    opaque,
    staticCycles,
    allCycles,
  };
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const report = checkBuiltDependencies(process.argv[2] ?? "dist");
  console.log(JSON.stringify(report));
  if (!report.ok) process.exitCode = 1;
}

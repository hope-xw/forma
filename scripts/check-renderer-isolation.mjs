// Bundling every entry independently of src/main.tsx also follows lazy imports
// and re-exports. Keep this check separate from the type-only source graph.
import path from "node:path";
import { sourceExtensions } from "./check-architecture.mjs";
import { isStandaloneRendererFile } from "./view-boundaries.mjs";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import ts from "typescript";

export async function checkRendererBundles(root = process.cwd()) {
  const summaries = {};
  for (const layer of ["editor", "runtime", "compiler"]) {
    const entryPoints = ts.sys
      .readDirectory(root, sourceExtensions, undefined, [
        "src/" + layer + "/**/*",
      ])
      .filter((file) => !/\.d\.[mc]?ts$/.test(file))
      .sort();
    if (!entryPoints.length) throw Error("No entries in " + layer);
    const { metafile } = await build({
      absWorkingDir: path.resolve(root),
      entryPoints,
      platform: "browser",
      format: "esm",
      bundle: true,
      splitting: true,
      treeShaking: false,
      outdir: "unused",
      packages: "external",
      loader: { ".css": "empty", ".svg": "text" },
      logLevel: "silent",
      write: false,
      metafile: true,
    });
    const inputs = Object.keys(metafile.inputs);
    const forbidden = inputs.filter((file) => {
      if (layer === "runtime") return !isStandaloneRendererFile(file);
      if (
        layer === "compiler" &&
        (/^src\/editor\//.test(file) || /\.[jt]sx$/.test(file))
      )
        return true;
      return /^(?:src\/(?:infrastructure\/|agent\/|main\.)|server\/|electron\/|scripts\/)/.test(
        file,
      );
    });
    summaries[layer] = {
      entries: entryPoints.length,
      inputs: inputs.length,
      forbidden,
    };
  }
  return summaries;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const result = await checkRendererBundles();
  console.log(JSON.stringify(result, null, 2));
  if (Object.values(result).some(({ forbidden }) => forbidden.length))
    process.exitCode = 1;
}

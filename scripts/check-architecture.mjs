import { analyzeDependencies, sourceLayer } from "./dependency-graph.mjs";
export {
  localTarget,
  sourceExtensions,
  sourceImports,
  sourceLayer,
} from "./dependency-graph.mjs";
import { checkViewAccess } from "./view-access.mjs";
import {
  checkViewBoundaries,
  operationNames,
  viewImportViolation,
} from "./view-boundaries.mjs";
import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

export const MAX_CSS_IMPORTANT = 25;
const adapterLayers = ["editor", "infrastructure", "server", "electron"];
const forbiddenLayers = new Map([
  [
    "domain",
    [
      ...adapterLayers,
      "application",
      "contracts",
      "agent",
      "compiler",
      "runtime",
      "design-system",
    ],
  ],
  [
    "contracts",
    [
      ...adapterLayers,
      "application",
      "agent",
      "compiler",
      "runtime",
      "design-system",
    ],
  ],
  [
    "application",
    [...adapterLayers, "agent", "compiler", "runtime", "design-system"],
  ],
  ["compiler", [...adapterLayers, "application", "agent", "design-system"]],
  [
    "runtime",
    [
      ...adapterLayers,
      "agent",
      "contracts",
      "application",
      "compiler",
      "design-system",
    ],
  ],
  ["agent", adapterLayers],
  [
    "design-system",
    [...adapterLayers, "application", "agent", "compiler", "runtime"],
  ],
  ["infrastructure", ["editor", "server", "electron", "agent"]],
  ["editor", ["infrastructure", "server", "electron", "agent"]],
  ["src", ["server", "electron", "agent"]],
  ["server", ["editor", "infrastructure", "electron"]],
  ["electron", ["server"]],
]);
function forbiddenImport(layer, { specifier, target, kind }) {
  if (kind === "host") return false;
  if (/^react(?:-dom)?(?:\/|$)/.test(specifier))
    return ["domain", "application", "shared", "contracts"].includes(layer);
  if (isBuiltin(specifier) || specifier === "electron")
    return !["server", "electron", "agent"].includes(layer);
  if (!target) return false;
  const to = sourceLayer(target);
  if (to === "scripts" || to === "tests" || target.startsWith("../"))
    return true;
  if (layer === "electron" && target.startsWith("src/")) return true;
  if (layer === "shared") return to !== "shared";
  if (to === "src" && layer !== "src") return true;
  return !!forbiddenLayers.get(layer)?.includes(to);
}

// A forbidden dependency can be hidden in an otherwise legal intermediary.
// Keep the shortest witness per originating layer and forbidden destination.
// A controller may use a port, but just re-exporting the port is not a controller.
function indirectViolations({ files, edges }) {
  const violations = new Map();
  for (const file of files) {
    const layer = sourceLayer(file);
    const view = /\.[jt]sx$/.test(file);
    const seen = new Set([file]);
    const queue = [{ file, path: [file], barrel: view }];
    for (const step of queue) {
      for (const edge of edges.get(step.file)) {
        const { specifier, target, kind } = edge;
        if (kind === "host" || edge.opaque) continue;
        // Stop at a direct violation. Never report the violating module's
        // entire subtree as additional, independent entry points.
        if (!step.first && forbiddenImport(layer, edge)) continue;
        const first = step.first ?? edge;
        const barrel = step.barrel && (step.file === file || edge.reexport);
        if (step.first) {
          const unsafe = forbiddenImport(layer, edge);
          const proxy =
            barrel &&
            viewImportViolation(
              file,
              layer,
              target,
              first.kind === "type" ? "type" : kind,
              files,
            );
          if (unsafe || proxy) {
            const route = [...step.path, target ?? specifier];
            const key =
              (proxy ? file : layer) +
              " -> " +
              (target ? sourceLayer(target) : specifier);
            if ((violations.get(key)?.depth ?? Infinity) > route.length)
              violations.set(key, {
                depth: route.length,
                file,
                line: first.line,
                rule: proxy ? "view-proxy" : "indirect-layer",
                message: (proxy ? proxy + " via " : "") + route.join(" -> "),
              });
            continue;
          }
        }
        if (!target || !files.has(target) || kind === "asset" || kind === "raw")
          continue;
        const key = (barrel ? "barrel:" : "") + target;
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({
          file: target,
          path: [...step.path, target],
          first,
          barrel,
        });
      }
    }
  }
  return [...violations.values()].map(({ file, line, rule, message }) => ({
    file,
    line,
    rule,
    message,
  }));
}

function graphViolations(graph) {
  const { report, edges } = graph;
  const result = [];
  for (const group of report.allCycles) {
    const file = group[0];
    const members = new Set(group);
    const first = edges
      .get(file)
      .find(
        (edge) =>
          members.has(edge.target) && !["raw", "asset"].includes(edge.kind),
      );
    result.push({
      file,
      line: first.line,
      rule: "cycle",
      message: "mutually reachable modules: " + group.join(", "),
    });
  }
  for (const group of report.layerCycles) {
    const members = new Set(group);
    const [file, inputs] = [...edges].find(
      ([file, edges]) =>
        sourceLayer(file) === group[0] &&
        edges.some(
          (edge) =>
            edge.target &&
            !edge.missing &&
            sourceLayer(edge.target) !== group[0] &&
            members.has(sourceLayer(edge.target)) &&
            !["raw", "asset"].includes(edge.kind),
        ),
    );
    const first = inputs.find(
      (edge) =>
        edge.target &&
        sourceLayer(edge.target) !== group[0] &&
        members.has(sourceLayer(edge.target)),
    );
    result.push({
      file,
      line: first.line,
      rule: "layer-cycle",
      message: "mutually dependent layers: " + group.join(", "),
    });
  }
  return [...result, ...indirectViolations(graph)];
}

/** Check source dependencies and repository-wide occurrence budgets without writing files. */
export function checkArchitecture(rootDir, { checkCss = true } = {}) {
  const root = path.resolve(rootDir);
  if (!ts.sys.directoryExists(path.join(root, "src")))
    throw Error(`Missing src directory in ${root}`);
  const violations = [];
  let asAnyCount = 0;
  let importantCount = 0;
  function files(extensions, include) {
    return ts.sys
      .readDirectory(root, extensions, undefined, include)
      .map((file) => path.relative(root, file).split(path.sep).join("/"))
      .sort();
  }

  const operations = operationNames(root);
  const graph = analyzeDependencies(root, {
    inspect({ file, layer, parsed, paths, files: sourceFiles }) {
      const source = parsed.text;
      function report(position, rule, message) {
        const { line } = parsed.getLineAndCharacterOfPosition(position);
        violations.push({ file, line: line + 1, rule, message });
      }
      for (const edge of paths) {
        if (edge.opaque) {
          report(
            edge.position,
            "dynamic-path",
            "a local module path must be statically verifiable",
          );
          continue;
        }
        if (forbiddenImport(layer, edge)) {
          report(
            edge.position,
            "layer",
            layer + " cannot import " + JSON.stringify(edge.specifier),
          );
          continue;
        }
        const problem = viewImportViolation(
          file,
          layer,
          edge.target,
          edge.kind,
          sourceFiles,
        );
        if (problem)
          report(
            edge.position,
            "view-import",
            problem + " (" + edge.specifier + ")",
          );
        else if (edge.missing)
          report(
            edge.position,
            "unresolved",
            "cannot resolve local dependency " + edge.specifier,
          );
      }
      checkViewBoundaries({ parsed, file, layer, report, operations });
      for (const match of source.matchAll(
        /:\s*any\b|\bas\s+any\b|@ts-(?:ignore|expect-error)\b/g,
      )) {
        if (match[0].startsWith("as")) asAnyCount++;
        report(match.index, "type", `${JSON.stringify(match[0])} is forbidden`);
      }
    },
  });
  violations.push(...graphViolations(graph));
  violations.push(...checkViewAccess(root, graph.files, violations));
  if (checkCss) {
    for (const file of files([".css"], ["src/editor/*.css"])) {
      const source = readFileSync(path.join(root, file), "utf8");
      for (const match of source.matchAll(/!\s*important\b/gi)) {
        if (++importantCount > MAX_CSS_IMPORTANT)
          violations.push({
            file,
            line: source.slice(0, match.index).split("\n").length,
            rule: "css",
            message: `!important exceeds the editor CSS limit of ${MAX_CSS_IMPORTANT}`,
          });
      }
    }
  }
  return {
    ok: violations.length === 0,
    violations,
    asAnyCount,
    importantCount,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const checkCss = !process.argv.includes("--skip-css");
  const result = checkArchitecture(process.cwd(), { checkCss });
  console.log(
    `Architecture ${result.ok ? "PASS" : "FAIL"} (${result.violations.length} violations)`,
  );
  console.log(
    `as any: ${result.asAnyCount}/0  |  CSS !important: ${checkCss ? `${result.importantCount}/${MAX_CSS_IMPORTANT}` : "skipped"}`,
  );
  for (const { file, line, rule, message } of result.violations)
    console.error(`${file}:${line} [${rule}] ${message}`);
  if (!result.ok) process.exitCode = 1;
}

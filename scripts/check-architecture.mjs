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
      "agent",
      "compiler",
      "runtime",
      "design-system",
    ],
  ],
  ["application", adapterLayers],
  ["compiler", adapterLayers],
  ["runtime", adapterLayers],
  ["agent", adapterLayers],
  ["design-system", adapterLayers],
  ["infrastructure", ["editor", "server"]],
  ["editor", ["infrastructure", "server", "electron"]],
  ["src", ["server", "electron"]],
  ["server", ["editor", "infrastructure", "electron"]],
  ["electron", ["server"]],
]);
export const sourceExtensions = [
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
];

function importSpecifier(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
    return node.moduleSpecifier;
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
    return node.argument.literal;
  if (
    ts.isImportEqualsDeclaration(node) &&
    ts.isExternalModuleReference(node.moduleReference)
  )
    return node.moduleReference.expression;
  if (
    ts.isCallExpression(node) &&
    (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require"))
  )
    return node.arguments[0];
}

function importKind(node) {
  if (ts.isImportTypeNode(node)) return "type";
  if (
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword
  )
    return "dynamic";
  const clause = node.importClause ?? node;
  if (clause.isTypeOnly) return "type";
  const bindings = clause.namedBindings ?? node.exportClause;
  if (
    !clause.name &&
    bindings?.elements?.length &&
    bindings.elements.every((item) => item.isTypeOnly)
  )
    return "type";
  return "static";
}

export function sourceImports(parsed) {
  const imports = [];
  function visit(node) {
    const spec = importSpecifier(node);
    if (spec && ts.isStringLiteralLike(spec))
      imports.push({
        specifier: spec.text,
        position: spec.getStart(parsed),
        kind: importKind(node),
      });
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  return imports;
}

export function sourceLayer(file) {
  const [root, layer] = file.split("/");
  // A layer may be imported by its directory name, without an explicit index.
  return root === "src" && layer && !path.posix.extname(layer) ? layer : root;
}

export function localTarget(file, specifier) {
  const name = specifier.split(/[?#]/, 1)[0];
  if (name.startsWith("@/")) return path.posix.join("src", name.slice(2));
  if (name.startsWith("src/")) return path.posix.normalize(name);
  if (name.startsWith("."))
    return path.posix.join(path.posix.dirname(file), name);
  if (name.startsWith("/")) return path.posix.normalize(name).slice(1);
}

function forbiddenImport(file, layer, { specifier }) {
  if (/^react(?:-dom)?(?:\/|$)/.test(specifier))
    return layer === "domain" || layer === "application";
  if (isBuiltin(specifier) || specifier === "electron")
    return !["server", "electron", "agent"].includes(layer);
  const target = localTarget(file, specifier);
  if (!target) return false;
  if (sourceLayer(target) === "scripts") return true;
  if (layer === "electron" && target.startsWith("src/")) return true;
  return forbiddenLayers.get(layer).includes(sourceLayer(target));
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
  const sourceFiles = new Set(
    files(sourceExtensions, ["src/**/*", "server/**/*", "electron/**/*"]),
  );
  for (const file of sourceFiles) {
    const source = readFileSync(path.join(root, file), "utf8");
    const layer = sourceLayer(file);
    const parsed = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
    );
    function report(position, rule, message) {
      const { line } = parsed.getLineAndCharacterOfPosition(position);
      violations.push({ file, line: line + 1, rule, message });
    }
    if (forbiddenLayers.has(layer)) {
      function checkPath(edge) {
        if (forbiddenImport(file, layer, edge))
          report(
            edge.position,
            "layer",
            `${layer} cannot import ${JSON.stringify(edge.specifier)}`,
          );
        else {
          const problem = viewImportViolation(
            file,
            layer,
            localTarget(file, edge.specifier),
            edge.kind,
            sourceFiles,
          );
          if (problem)
            report(
              edge.position,
              "view-import",
              problem + " (" + edge.specifier + ")",
            );
        }
      }
      for (const edge of sourceImports(parsed)) checkPath(edge);
      checkViewBoundaries({
        parsed,
        file,
        layer,
        report,
        operations,
        importSpecifier,
        checkPath,
      });
    }
    for (const match of source.matchAll(
      /:\s*any\b|\bas\s+any\b|@ts-(?:ignore|expect-error)\b/g,
    )) {
      if (match[0].startsWith("as")) asAnyCount++;
      report(match.index, "type", `${JSON.stringify(match[0])} is forbidden`);
    }
  }

  violations.push(...checkViewAccess(root, sourceFiles));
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

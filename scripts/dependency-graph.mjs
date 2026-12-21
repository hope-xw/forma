// A single resolver for the read-only inventory, layer checks and cycle gate.
// It never imports code from the project being inspected.
import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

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
const roots = ["src", "server", "electron", "shared"];
const relative = (root, file) =>
  path.relative(root, file).split(path.sep).join("/");
export function sourceLayer(file) {
  const [root, layer] = file.split("/");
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

export function literal(node) {
  if (!node) return;
  if (ts.isStringLiteralLike(node)) return node.text;
  if (
    ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isTypeAssertionExpression(node) ||
    ts.isSatisfiesExpression(node) ||
    ts.isNonNullExpression(node)
  )
    return literal(node.expression);
  if (
    ts.isBinaryExpression(node) &&
    node.operatorToken.kind === ts.SyntaxKind.PlusToken
  ) {
    const left = literal(node.left),
      right = literal(node.right);
    if (left !== undefined && right !== undefined) return left + right;
  }
  if (ts.isTemplateExpression(node)) {
    let result = node.head.text;
    for (const part of node.templateSpans) {
      const value = literal(part.expression);
      if (value === undefined) return;
      result += value + part.literal.text;
    }
    return result;
  }
}

// Non-literal paths are reported as such instead of disappearing from the graph.
export function sourceImports(parsed) {
  const imports = [];
  const workerConstructor =
    /^(?:(?:window|self|globalThis)\.)?(?:Shared)?Worker$/;
  // A relative triple-slash reference is resolved from the declaring file,
  // even without a "./" prefix. Do not treat a types package as a local file.
  for (const { fileName, pos } of parsed.referencedFiles) {
    imports.push({
      specifier: /^[./]/.test(fileName) ? fileName : "./" + fileName,
      position: pos,
      kind: "type",
      line: parsed.getLineAndCharacterOfPosition(pos).line + 1,
    });
  }
  function add(node, value, kind = importKind(node)) {
    const specifier = literal(value);
    const position = (value ?? node).getStart(parsed);
    imports.push({
      specifier,
      position,
      kind,
      line: parsed.getLineAndCharacterOfPosition(position).line + 1,
      ...(ts.isExportDeclaration(node) && { reexport: true }),
    });
  }
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) add(node, node.moduleSpecifier);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
      add(node, node.argument.literal);
    else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    )
      add(node, node.moduleReference.expression);
    else if (ts.isCallExpression(node)) {
      const expression = node.expression;
      if (ts.isIdentifier(expression) && expression.text === "tsImport")
        add(node, node.arguments[0], "dynamic");
      else if (
        (ts.isIdentifier(expression) ||
          ts.isPropertyAccessExpression(expression)) &&
        /^(?:(?:self|globalThis)\.)?importScripts$/.test(
          expression.getText(parsed),
        )
      ) {
        for (const script of node.arguments) add(node, script, "worker");
      } else if (
        expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(expression) && expression.text === "require") ||
        (ts.isPropertyAccessExpression(expression) &&
          /^(?:module\.require|(?:globalThis\.)?process\.getBuiltinModule)$/.test(
            expression.getText(parsed),
          ))
      )
        add(node, node.arguments[0]);
      else if (
        ts.isPropertyAccessExpression(expression) &&
        /^import\.meta\.glob(Eager)?$/.test(expression.getText(parsed))
      )
        add(node, undefined, "dynamic");
    } else if (ts.isNewExpression(node)) {
      const first = node.arguments?.[0];
      const expr = node.expression.getText(parsed);
      if (
        expr === "URL" &&
        node.arguments?.[1]?.getText(parsed) === "import.meta.url"
      ) {
        const worker =
          ts.isNewExpression(node.parent) &&
          workerConstructor.test(node.parent.expression.getText(parsed));
        // A computed file read is not an executable import. Inventory it
        // separately (e.g. the server's manifest of embedded runtime sources).
        const read =
          literal(first) === undefined &&
          ts.isCallExpression(node.parent) &&
          node.parent.arguments[0] === node &&
          /^(?:fs\.)?readFile(?:Sync)?$/.test(
            node.parent.expression.getText(parsed),
          );
        add(node, first, worker ? "worker" : read ? "resource" : "url");
      } else if (
        workerConstructor.test(expr) &&
        !(
          first &&
          ts.isNewExpression(first) &&
          first.expression.getText(parsed) === "URL" &&
          first.arguments?.[1]?.getText(parsed) === "import.meta.url"
        )
      )
        add(node, first, "worker");
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  return imports;
}

export function projectOptions(root) {
  const config = path.join(root, "tsconfig.json");
  const json = ts.sys.fileExists(config)
    ? ts.readConfigFile(config, ts.sys.readFile).config
    : undefined;
  return {
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    ...(json &&
      ts.parseJsonConfigFileContent(json, ts.sys, root, {}, config).options),
    allowJs: true,
  };
}

function resolver(root, files) {
  const options = projectOptions(root);
  const cache = ts.createModuleResolutionCache(root, (x) => x, options);
  function resolve(file, request) {
    const mod = ts.resolveModuleName(
      request,
      path.resolve(root, file),
      options,
      ts.sys,
      cache,
    ).resolvedModule;
    return mod && !mod.isExternalLibraryImport
      ? relative(root, mod.resolvedFileName)
      : undefined;
  }
  const paths = Object.keys(options.paths ?? {}).map((k) => k.split("*"));
  return (file, edge) => {
    const { specifier } = edge;
    if (specifier === undefined)
      return edge.kind === "resource" ? edge : { ...edge, opaque: true };
    const request = specifier.split("?", 1)[0];
    let name = localTarget(file, specifier);
    const alias = paths.some(([prefix, suffix]) =>
      suffix === undefined
        ? request === prefix
        : request.startsWith(prefix) && request.endsWith(suffix),
    );
    if (alias || (name === undefined && options.baseUrl)) {
      name = resolve(file, request) ?? name ?? (alias ? request : undefined);
    }
    if (
      name === undefined &&
      (edge.kind === "worker" || edge.kind === "url") &&
      !/^[a-z]+:/i.test(request)
    )
      name = path.posix.join(path.posix.dirname(file), request);
    if (name === undefined) return edge;
    // These are the two explicit Electron service entry points built by the
    // desktop scripts. The generated JS need not exist in a clean checkout.
    const service =
      file === "electron/main.mjs" &&
      edge.kind === "dynamic" &&
      /^out-electron\/(agent|library)-service\.mjs$/.exec(name);
    if (service) name = "server/" + service[1] + "-service.ts";
    const kind = service
      ? "host"
      : /[?&]raw(?:&|$)/.test(specifier)
        ? "raw"
        : /[?&](?:shared)?worker(?:&|$)/i.test(specifier)
          ? "worker"
          : edge.kind === "url" ||
              /[?&]url(?:&|$)/.test(specifier) ||
              /\.(?:css|json|svg|png|webp|wasm|woff2?)$/i.test(name)
            ? "asset"
            : /\.d\.[cm]?ts$/.test(file)
              ? "type"
              : edge.kind;
    if (kind === "asset" || kind === "raw") {
      const resource = path.resolve(root, name);
      const directory = edge.kind === "url" && request.endsWith("/");
      return {
        ...edge,
        kind,
        target: name,
        missing: directory
          ? !ts.sys.directoryExists(resource)
          : !ts.sys.fileExists(resource),
      };
    }
    // TS normally substitutes a sibling .d.mts for a .mjs. Value edges need
    // to follow the actual implementation, even when declarations are present.
    let target =
      kind !== "type" && files.has(name)
        ? name
        : resolve(file, path.resolve(root, name));
    if (target && kind !== "type" && /\.d\.[cm]?ts$/.test(target)) {
      const executable = target.replace(/\.d\.([cm]?)ts$/, ".$1js");
      if (files.has(executable)) target = executable;
    }
    return {
      ...edge,
      kind,
      target: target ?? name,
      missing: !target || !files.has(target),
    };
  };
}

// Tarjan's algorithm. Include self-loops and return stable, sorted components.
export function cycles(graph) {
  let serial = 0;
  const low = new Map(),
    index = new Map(),
    stack = [],
    active = new Set(),
    result = [];
  function visit(file) {
    low.set(file, serial);
    index.set(file, serial++);
    stack.push(file);
    active.add(file);
    for (const next of graph.get(file) ?? []) {
      if (!index.has(next)) {
        visit(next);
        low.set(file, Math.min(low.get(file), low.get(next)));
      } else if (active.has(next))
        low.set(file, Math.min(low.get(file), index.get(next)));
    }
    if (low.get(file) !== index.get(file)) return;
    const group = [];
    do {
      const item = stack.pop();
      active.delete(item);
      group.push(item);
    } while (group.at(-1) !== file);
    if (group.length > 1 || graph.get(file)?.has(file))
      result.push(group.sort());
  }
  for (const entry of graph.keys()) if (!index.has(entry)) visit(entry);
  return result.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

export function analyzeDependencies(
  rootDir,
  { tools = false, tests = false, inspect } = {},
) {
  const root = path.resolve(rootDir);
  const included = roots.map((dir) => dir + "/**/*");
  if (tools) included.push("scripts/**/*", "vite.config.ts");
  if (tests) included.push("tests/**/*");
  const files = new Set(
    ts.sys
      .readDirectory(root, sourceExtensions, undefined, included)
      .map((f) => relative(root, f))
      .sort(),
  );
  if (![...files].some((file) => file.startsWith("src/")))
    throw Error("Missing src directory in " + root);
  const resolve = resolver(root, files);
  const layers = {},
    imports = {},
    unresolved = [],
    opaque = [],
    resources = [],
    computedResources = [],
    edges = new Map();
  const graph = () => new Map([...files].map((file) => [file, new Set()]));
  const eager = graph(),
    runtime = graph(),
    all = graph(),
    layerEdges = new Map();
  for (const file of files) {
    const source = readFileSync(path.join(root, file), "utf8");
    const parsed = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
    );
    const layer = sourceLayer(file);
    layers[layer] = (layers[layer] ?? 0) + 1;
    if (!layerEdges.has(layer)) layerEdges.set(layer, new Set());
    const paths = sourceImports(parsed).map((edge) => resolve(file, edge));
    edges.set(file, paths);
    for (const {
      specifier,
      line,
      kind,
      target,
      missing,
      opaque: unknown,
    } of paths) {
      if (kind === "resource") {
        computedResources.push({ file, line });
        continue;
      }
      if (unknown) {
        opaque.push({ file, line, kind });
        continue;
      }
      if (!target) continue;
      if (missing) {
        unresolved.push({ file, specifier });
        continue;
      }
      if (kind === "asset") {
        resources.push({ file, target });
        continue;
      }
      const to = sourceLayer(target);
      const counts = (imports[layer + " -> " + to] ??= {});
      counts[kind] = (counts[kind] ?? 0) + 1;
      if (kind === "raw") continue;
      if (layer !== to) layerEdges.get(layer).add(to);
      all.get(file).add(target);
      if (kind !== "type") runtime.get(file).add(target);
      if (kind === "static") eager.get(file).add(target);
    }
    inspect?.({ file, layer, parsed, paths, files });
  }
  return {
    files,
    edges,
    all,
    report: {
      fileCount: files.size,
      layers,
      imports,
      cycles: cycles(eager),
      runtimeCycles: cycles(runtime),
      allCycles: cycles(all),
      layerCycles: cycles(layerEdges),
      unresolved,
      opaque,
      computedResources,
      resourceCount: resources.length,
    },
  };
}

// Read-only by default. Compare Babel syntax and a separate path resolver
// against the TypeScript gate, then validate the offline viewer's snapshot.
// Run in a clean source tree matching v0.38.0, with npm dependencies installed.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { posix as path } from "node:path";
import { parse } from "@babel/parser";
import { analyzeDependencies } from "../../../../scripts/dependency-graph.mjs";

const read = (file) => readFileSync(file, "utf8");
const version = JSON.parse(read("package.json")).version;
assert.equal(version, "0.38.0");
const roots = ["electron", "server", "shared", "src"];
const extensions = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
];
function collect(root) {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(root, entry.name);
    if (entry.isDirectory()) return collect(name);
    return entry.isFile() && extensions.includes(path.extname(name))
      ? [name]
      : [];
  });
}
const files = roots.flatMap(collect).sort();
const index = new Map(files.map((name, i) => [name, i]));
const matches = [];
function link(name, request, kind, line) {
  assert.equal(
    typeof request,
    "string",
    name + " unresolved reference at line " + line,
  );
  if (!request.startsWith(".")) {
    assert.ok(!/^(\/|@\/|src\/)/.test(request), request);
    return;
  }
  const [raw, query] = request.split("?");
  let target = path.join(path.dirname(name), raw);
  if (/\.(css|svg|json|png|webp|wasm|woff2?)$/.test(target)) return;
  if (query) {
    assert.equal(query, "raw");
    kind = "raw";
    if (target === "src/infrastructure/flow-check.mjs.txt") {
      // This is a text template for an exported CLI, not a module inside Forma.
      const before = matches.length;
      walk(target, parse(read(target), { sourceType: "module" }).program);
      assert.equal(matches.length, before);
      matches.push([name, target, kind, line]);
      return;
    }
  }
  if (
    name === "electron/main.mjs" &&
    /^out-electron\/(agent|library)-service\.mjs$/.test(target)
  ) {
    assert.equal(kind, "dynamic");
    kind = "host";
    target = target.replace("out-electron/", "server/").replace(".mjs", ".ts");
  }
  if (/\.d\.[cm]?ts$/.test(name)) kind = "type";
  const declaration = target.replace(/\.mjs$/, ".d.mts");
  if (kind === "type" && index.has(declaration)) target = declaration;
  if (!index.has(target)) {
    const base = target.replace(/\.[cm]?js$/, "");
    const hit = extensions
      .flatMap((ext) => [base + ext, base + "/index" + ext])
      .filter((n) => index.has(n));
    assert.equal(
      hit.length,
      1,
      name + " -> " + request + " " + JSON.stringify(hit),
    );
    target = hit[0];
  }
  matches.push([name, target, kind, line]);
}

function walk(file, node) {
  if (!node?.type) return;
  const line = (expr) => expr.loc.start.line;
  const add = (expr, kind) => link(file, expr.value, kind, line(expr));
  switch (node.type) {
    case "ImportDeclaration":
    case "ExportAllDeclaration":
    case "ExportNamedDeclaration":
      if (node.source) {
        const typed =
          node.importKind === "type" ||
          node.exportKind === "type" ||
          (node.specifiers?.length &&
            node.specifiers.every(
              (s) => s.importKind === "type" || s.exportKind === "type",
            ));
        add(node.source, typed ? "type" : "static");
      }
      break;
    case "TSImportType":
      add(node.argument, "type");
      break;
    case "TSExternalModuleReference":
      add(node.expression, "static");
      break;
    case "ImportExpression":
      add(node.source, "dynamic");
      break;
    case "CallExpression":
      if (node.callee.type === "Import" || node.callee.name === "tsImport")
        add(node.arguments[0], "dynamic");
      else if (node.callee.name === "require") add(node.arguments[0], "static");
      else if (node.callee.name === "importScripts")
        for (const arg of node.arguments) add(arg, "worker");
      break;
    case "NewExpression":
      if (["Worker", "SharedWorker"].includes(node.callee.name)) {
        const arg = node.arguments[0];
        add(arg.type === "NewExpression" ? arg.arguments[0] : arg, "worker");
      }
  }
  for (const [key, child] of Object.entries(node)) {
    if (["loc", "extra", "tokens", "comments"].includes(key)) continue;
    if (Array.isArray(child)) for (const item of child) walk(file, item);
    else if (child?.type) walk(file, child);
  }
}
for (const name of files) {
  const plugins = [];
  if (/\.[cm]?tsx?$/.test(name))
    plugins.push(["typescript", { dts: /\.d\.(mts|ts)$/.test(name) }]);
  if (/x$/.test(name)) plugins.push("jsx");
  const ast = parse(read(name), {
    sourceType: "unambiguous",
    plugins,
    createImportExpressions: true,
    attachComment: false,
  });
  walk(name, ast.program);
}
const gate = analyzeDependencies(".");
assert.deepEqual([...gate.files].sort(), files);
const expected = [];
for (const [file, edges] of gate.edges)
  for (const edge of edges)
    if (edge.target && edge.kind !== "asset")
      expected.push([file, edge.target, edge.kind, edge.line]);
const key = (r) => r.join("|");
const compare = (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
expected.sort(compare);
matches.sort(compare);
const missing = (a, b) => {
  const seen = new Set(b.map(key));
  return a.filter((r) => !seen.has(key(r)));
};
assert.deepEqual(missing(expected, matches), []);
assert.deepEqual(missing(matches, expected), []);
assert.deepEqual(matches, expected);
const textOnly = matches.filter(([, name]) => !index.has(name));
assert.deepEqual(
  textOnly.map(([, name]) => name),
  ["src/infrastructure/flow-check.mjs.txt"],
);
matches.splice(matches.indexOf(textOnly[0]), 1);

// Source files packaged as text are not imports. Record them only in a
// conservative, separate mode. Expansion is pinned to the checked manifest.
const manifest = read("src/compiler/runtime-sources.ts");
const arrays = new Map();
for (const item of parse(manifest, {
  sourceType: "module",
  plugins: ["typescript"],
}).program.body) {
  const entry = item.declaration ?? item;
  if (entry.type !== "VariableDeclaration") continue;
  for (const { id, init } of entry.declarations) {
    if (init?.expression?.type !== "ArrayExpression") continue;
    const names = init.expression.elements.flatMap((e) => {
      if (e.type === "SpreadElement") {
        assert.ok(arrays.has(e.argument.name));
        return arrays.get(e.argument.name);
      }
      assert.equal(e.type, "StringLiteral");
      return [e.value];
    });
    arrays.set(id.name, names);
  }
}
const rawFiles = [
  ...arrays.get("runtimeModules"),
  ...arrays.get("playerModules"),
];
assert.equal(new Set(rawFiles).size, 16);
assert.equal(rawFiles.length, 16);
const rawTargets = new Set(
  matches.filter((r) => r[2] === "raw").map((r) => r[1]),
);
const service = "server/react-sources.ts";
const serviceLine =
  read(service)
    .split("\n")
    .findIndex((l) => l.includes("readFileSync(new URL(")) + 1;
assert.ok(serviceLine);
for (const zipPath of rawFiles) {
  const target = zipPath.startsWith("domain/")
    ? "src/" + zipPath
    : zipPath.replace("src/", "src/runtime/");
  assert.ok(rawTargets.has(target), target);
  matches.push([service, target, "raw", serviceLine]);
}

// Independent Kahn check and file-level closure. Count ordered pairs once,
// regardless of how many different imports or alternate routes reach them.
const editor = files.flatMap((f, i) =>
  f.startsWith("src/editor/") ? [i] : [],
);
const adapters = files.flatMap((f, i) =>
  /^(?:src\/(?:infrastructure|agent)|server|electron)\//.test(f) ? [i] : [],
);
assert.deepEqual([editor.length, adapters.length], [269, 162]);
function summarize(kinds) {
  const rows = matches.filter((r) => kinds.includes(r[2]));
  const outbound = files.map(() => new Set());
  for (const [from, to] of rows) outbound[index.get(from)].add(index.get(to));
  const degree = outbound.map(() => 0);
  for (const dests of outbound) for (const v of dests) degree[v]++;
  const order = degree.flatMap((n, i) => (n ? [] : [i]));
  for (const u of order)
    for (const v of outbound[u]) if (--degree[v] === 0) order.push(v);
  assert.equal(order.length, files.length, "Cycle in " + kinds.join(", "));
  const reach = files.map(() => new Set());
  let direct = 0,
    indirect = 0,
    longest = 0;
  const depth = files.map(() => 0);
  for (const u of order.reverse()) {
    for (const v of outbound[u]) {
      reach[u].add(v);
      for (const w of reach[v]) reach[u].add(w);
      depth[u] = Math.max(depth[u], depth[v] + 1);
    }
    longest = Math.max(depth[u], longest);
    direct += outbound[u].size;
    indirect += reach[u].size - outbound[u].size;
  }
  for (const a of editor) {
    for (const b of adapters) {
      if (reach[a].has(b) || reach[b].has(a))
        assert.fail("Unexpected path between " + files[a] + " and " + files[b]);
    }
  }
  const stores = [
    "storage.ts",
    "library-catalog-store.ts",
    "project-memory-store.ts",
  ].map((name) => index.get("src/infrastructure/" + name));
  for (const a of stores) {
    assert.notEqual(a, undefined);
    for (const b of stores)
      if (a !== b) assert.ok(!reach[a].has(b), files[a] + " -> " + files[b]);
  }
  return {
    references: rows.length,
    direct,
    indirect,
    longest,
    sorted: order.length,
  };
}

const kinds = ["static", "dynamic", "host", "worker", "type", "raw"];
const stats = [4, 5, 6].map((n) => summarize(kinds.slice(0, n)));
const data = { version, files, kinds, stats };
const rows = files.map(() => []);
for (const [a, b, kind, line] of matches)
  rows[index.get(a)].push([index.get(b), kinds.indexOf(kind), line]);
const render = (list) =>
  "[\n" + list.map((item) => "  " + JSON.stringify(item)).join(",\n") + "\n]";
const body = [
  "// v0.38.0. Generated by verify-paths.mjs. Rows are [file id, reference kind id, source line].",
  "const graphSnapshot = {",
  ...Object.entries(data).map(
    ([key, v]) =>
      "  " +
      key +
      ": " +
      (key === "files" ? render(v) : JSON.stringify(v)) +
      ",",
  ),
  "  rows: " + render(rows),
  "};",
  "",
].join("\n");
const output = new URL("./paths-data.js", import.meta.url);
if (process.argv.includes("--record")) writeFileSync(output, body);
assert.equal(read(output), body);
console.log(
  JSON.stringify({
    version,
    files: files.length,
    babelMatches: expected.length,
    manifestReads: rawFiles.length,
    editorToAdapterAndReverse: 2 * editor.length * adapters.length,
    stats,
  }),
);

// From the repository root: node --import tsx path/to/probe-writeback.mjs
// Offline compiler + ZIP + review + recompile. No browser, UI or pixel checks.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { strToU8, zipSync } from "fflate";
const source = (path) => import(pathToFileURL(resolve("src", path)).href);
const { parseDocument } = await source("domain/document.ts");
const { reactFileProject } = await source("compiler/file-project.ts");
const { reviewProjectWriteback } = await source(
  "infrastructure/project-writeback.ts",
);
const { withProjectManifest } = await source(
  "infrastructure/project-revision.ts",
);
const read = (p) => readFileSync(p, "utf8");
const doc = parseDocument(
  JSON.parse(read("public/examples/aura-showcase.forma.json")),
);
const runtime = (p) => read("src/runtime/" + p);
const compile = (d) =>
  reactFileProject(
    d,
    [],
    runtime("FormaRuntime.tsx"),
    {
      "src/PrototypePlayer.tsx": runtime("PrototypePlayer.tsx"),
      "src/prototype-machine.ts": runtime("prototype-machine.ts"),
    },
    runtime("FileRouter.tsx"),
  );
const files = compile(doc);
if (/<(link|style)/i.test(files["index.html"]))
  throw new Error("Stylesheet in index.html requires browser DOM");
globalThis.document = {
  createElement: (tag) => {
    if (tag !== "template") throw new Error("DOM required");
    return { content: { querySelectorAll: () => [] } };
  },
};
const archive = await withProjectManifest(
  Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])),
  { documentId: doc.id, pageId: doc.activePage, scope: "file", selection: [] },
);
const one = "src/Page1.nodes.json",
  two = "src/Page2.nodes.json";
function collect(nodes) {
  return nodes.flatMap((n) => [n, ...collect(n.children)]);
}
const map = (files, path) =>
  new Map(collect(JSON.parse(files[path])).map((n) => [n.id, n]));
const first = map(files, one),
  second = map(files, two);
const counts = {
  page1: first.size,
  page2: second.size,
  sharedIds: [...first.keys()].filter((id) => second.has(id)).length,
};
const cases = [
  ["mkt-logo-badge", "background", "#FF0000"],
  ["mkt-nav-cta", "background", "#FF0000"],
  ["mkt-brand-name", "lineHeight", 1.5],
  ["mkt-nav-link-0", "lineHeight", "22px"],
  ["mkt-nav-link-1", "color", "#ff0000"],
  ["mkt-nav-link-2", "color", "var(--aura-brand-primary)"],
  ["mkt-kpi-1", "borderRadius", 17],
];
async function run(tests) {
  const nodes = JSON.parse(files[one]);
  const flat = collect(nodes);
  for (const [id, key, value] of tests)
    flat.find((n) => n.id === id).style[key] = value;
  const bytes = zipSync({ ...archive, [one]: strToU8(JSON.stringify(nodes)) });
  const { next, ...review } = await reviewProjectWriteback(doc, bytes);
  const exported = compile(next);
  const output = map(exported, one),
    linked = map(exported, two);
  const rows = tests.map(([id, key, edit]) => ({
    id,
    key,
    before: first.get(id).style[key],
    edit,
    ...(key === "lineHeight" ? { fontSize: first.get(id).style.fontSize } : {}),
    after: output.get(id).style[key],
    linkedBefore: second.get(id)?.style[key],
    linkedAfter: linked.get(id)?.style[key],
  }));
  return { review, rows };
}
console.log(
  JSON.stringify(
    {
      version: JSON.parse(read("package.json")).version,
      node: process.version,
      scope:
        "Offline Node compiler, ZIP and review. No UI, no CSS DOM or rendering.",
      counts,
      main: await run(cases.slice(0, 3)),
      controls: await run(cases.slice(3)),
    },
    null,
    2,
  ),
);

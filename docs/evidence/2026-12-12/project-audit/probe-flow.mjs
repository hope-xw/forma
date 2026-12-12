// From the repository root: node --import tsx path/to/probe-flow.mjs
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

const { prototypeProgram } = await source("compiler/runtime.ts");
const { linkedPrototypeScene } = await source("domain/prototype.ts");
const { nodeInteractions } = await source("domain/prototype.ts");
const snapshot = (d) => {
  const n = d.nodes.find((n) => n.id === "mkt-desktop");
  const css = JSON.parse(compile(d)["src/Page1.nodes.json"]).find(
    (n) => n.id === nId,
  ).style;
  const program = prototypeProgram(linkedPrototypeScene(d));
  return {
    interaction: nodeInteractions(n),
    flows: program.flows.map((f) => f.id),
    overflow: css.overflow,
    overflowY: css.overflowY ?? null,
  };
};
const nId = "mkt-desktop";
const edited = parseDocument({
  ...doc,
  nodes: doc.nodes.map((n) =>
    n.id === nId
      ? {
          ...n,
          interaction: {
            ...n.interaction,
            scroll: "vertical",
            actions: [{ kind: "navigate", target: "ws-desktop" }],
          },
        }
      : n,
  ),
});
const files = compile(edited);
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
  {
    documentId: edited.id,
    pageId: edited.activePage,
    scope: "file",
    selection: [],
  },
);
const { next: untouched, ...control } = await reviewProjectWriteback(
  edited,
  zipSync(archive),
);
const modules = ["src/Page1.tsx", "src/Page2.tsx"];
for (const name of modules) {
  const s = files[name].replace(
    /("mkt-desktop":\s*\{[\s\S]*?"target":\s*)"ws-desktop"/,
    '$1"mkt-mobile"',
  );
  if (s === files[name]) throw Error("missing action");
  archive[name] = strToU8(s);
}
const { next, ...review } = await reviewProjectWriteback(
  edited,
  zipSync(archive),
);
console.log(
  JSON.stringify(
    {
      version: JSON.parse(read("package.json")).version,
      node: process.version,
      scope:
        "Offline Node compiler, ZIP and review. No UI, no CSS DOM or rendering.",
      modules,
      target: "mkt-mobile",
      before: snapshot(edited),
      control: { review: control, after: snapshot(untouched) },
      modified: { review, after: snapshot(next) },
    },
    null,
    2,
  ),
);

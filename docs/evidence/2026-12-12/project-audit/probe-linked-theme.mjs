// From the repository root: node --import tsx path/to/probe-linked-theme.mjs
// Offline compiler data only. Does not launch the editor or render pixels.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const source = (path) => import(pathToFileURL(resolve("src", path)).href);
const { createNode, parseDocument } = await source("domain/document.ts");
const { reactFileProject } = await source("compiler/file-project.ts");
const { runtimeNodes, prototypeProgram } = await source("compiler/runtime.ts");
const { linkedPrototypeScene } = await source("domain/prototype.ts");
const { openPage } = await source("domain/pages.ts");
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
const board = "mkt-desktop";
const section = {
  ...createNode("section"),
  id: "probe-marketing",
  name: "Light",
  variableModes: { theme: "light" },
};
Object.assign(section.style, { x: 0, y: 0, width: 1450, height: 2150 });
const grouped = parseDocument({
  ...doc,
  nodes: [
    section,
    ...doc.nodes.map((n) =>
      n.id === board ? { ...n, parentId: section.id } : n,
    ),
  ],
});
function row(document) {
  const files = compile(document);
  const getStyle = (nodes) => nodes.find((n) => n.id === board).style;
  const extract = (style) => ({
    "--aura-bg-canvas": style["--aura-bg-canvas"] ?? null,
    "--aura-text-primary": style["--aura-text-primary"] ?? null,
  });
  const root = files["src/tokens.css"].match(/:root\s*\{([^}]+)\}/)[1];
  const rootTokens = Object.fromEntries(
    [...root.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]),
  );
  return {
    defaultTokens: extract(rootTokens),
    views: ["marketing", "workspace"].map((name, i) => {
      const scene = linkedPrototypeScene(openPage(document, name));
      const program = prototypeProgram(scene);
      const preview = runtimeNodes(scene, undefined, !!program);
      const exported = JSON.parse(files["src/Page" + (i + 1) + ".nodes.json"]);
      return {
        entry: name,
        action: program?.rules["ws-brand-row"],
        previewScopedTokens: extract(getStyle(preview)),
        reactScopedTokens: extract(getStyle(exported)),
        resolvedBackground: getStyle(runtimeNodes(scene, undefined, false))
          .background,
      };
    }),
  };
}
console.log(
  JSON.stringify(
    {
      version: JSON.parse(read("package.json")).version,
      node: process.version,
      scope: "Node preview model + React compiler only. No UI rendering.",
      board,
      control: row(doc),
      withLightSection: row(grouped),
    },
    null,
    2,
  ),
);

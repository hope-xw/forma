// Run from Forma root using node --import tsx <path>/probe-samples.mjs.
// Only the active page of each document is inspected by Dev Mode. Inventory spans all pages.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const source = (file) =>
  import(pathToFileURL(resolve("src", file + ".ts")).href);
const { readNativeDocument } = await source("infrastructure/native-document");
const { nodeCss } = await source("compiler/react");
const { inspectNodeForDev } = await source("compiler/dev-inspect");
const results = [];
for (const file of [
  "public/examples/aura-showcase.forma.json",
  "public/examples/mobile-studio.forma.json",
  "docs/evidence/2026-12-11/teahouse-reopen/teahouse.forma",
]) {
  const doc = await readNativeDocument(new Blob([readFileSync(file)]));
  const nodes = [
    ...doc.nodes,
    ...(doc.pages ?? [])
      .filter((p) => p.id !== doc.activePage)
      .flatMap((p) => p.nodes ?? []),
  ];
  const count = (fn) => nodes.filter(fn).length;
  const frames = nodes.filter((n) => n.type === "frame");
  const flowFrames = frames.filter((n) => n.style.layout !== "free");
  const bound = (n) => Object.keys(n ?? {}).length > 0;
  const buttons = doc.nodes
    .filter((n) => n.type === "button" && n.style.insets)
    .map((n) => ({
      text: n.text,
      mode: n.style.widthMode,
      width: n.style.width,
      height: n.style.height,
      fill: n.style.fill,
      canvasPadding: nodeCss(n, doc, "canvas").padding,
      exportedPadding: nodeCss(n, doc).padding,
      devPadding: inspectNodeForDev(doc, n.id).boxModel.padding,
    }));
  results.push({
    file,
    pages: doc.pages?.length ?? 1,
    roots: count((n) => !n.parentId),
    nodes: nodes.length,
    frames: frames.length,
    flowFrames: flowFrames.length,
    instances: count((n) => n.instance),
    vectors: count((n) => n.vector),
    directVariableBindings: count((n) => bound(n.variableBindings)),
    directStyleBindings: count((n) => bound(n.styleBindings)),
    fillTokenLayers: count((n) => n.fillToken),
    designVariables: Object.keys(doc.designSystem?.variables ?? {}).length,
    legacyTokens: Object.keys(doc.tokens ?? {}).length,
    activePageButtonsWithInsets: buttons,
  });
}
console.log(
  JSON.stringify(
    {
      version: JSON.parse(readFileSync("package.json", "utf8")).version,
      node: process.version,
      results,
    },
    null,
    2,
  ),
);

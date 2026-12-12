// Run from the Forma project root with node --import tsx <path-to>/probe-editor.mjs
// Read-only API checks. The button probe fixes text measurement to remove font differences.
// The swatch probe replays the update operation in AssetsPanel.colorRow, not a UI click.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const source = (file) =>
  import(pathToFileURL(resolve("src", file + ".ts")).href);
const { createNode, parseDocument } = await source("domain/document");
const { BUILTIN_LIBRARIES } = await source("design-system/catalog");
const { nativeDesignSystem } = await source("design-system/tokens");
const { nodeCss } = await source("compiler/react");
const { symbolicNodeCss, exportTokenFiles } = await source(
  "compiler/design-tokens",
);
const { inspectNodeForDev } = await source("compiler/dev-inspect");
const { sizeScene, configureTextMetrics } = await source("domain/sizing");
const { exportNodeToSvg, configureSvgTextWidth } = await source(
  "compiler/svg-export",
);
const { transact } = await source("domain/commands");
const { resolveNode } = await source("domain/design-system");

const designSystem = nativeDesignSystem();
const inventory = BUILTIN_LIBRARIES.map(({ id, library, templates }) => {
  const components = Object.values(library.components);
  return {
    id,
    components: components.length,
    variants: components.reduce(
      (n, x) => n + Object.keys(x.variants).length,
      0,
    ),
    templates: templates.length,
  };
});
const documentFor = (node) =>
  parseDocument({
    schemaVersion: 1,
    id: "probe",
    name: "Probe",
    revision: 0,
    nodes: [node],
    tokens: {},
    designSystem,
  });

const button = createNode("button");
button.id = "button";
button.text = "ABCD";
const insets = { top: 4, right: 12, bottom: 2, left: 32 };
Object.assign(button.style, {
  widthMode: "hug",
  textWrap: "nowrap",
  insets,
  strokeWidth: 0,
});
const doc = documentFor(button);
const textWidth = 40;
configureTextMetrics(() => ({ width: textWidth, height: 14 }));
configureSvgTextWidth((t) => 10 * t.length);
const devButton = inspectNodeForDev(doc, button.id);
const buttonProbe = {
  insets,
  simulatedTextWidth: textWidth,
  expectedHugWidth: textWidth + insets.left + insets.right,
  sizeSceneWidth: sizeScene(doc).nodes[0].style.width,
  canvasPadding: nodeCss(doc.nodes[0], doc, "canvas").padding,
  exportedPadding: nodeCss(doc.nodes[0], doc).padding,
  devBoxPadding: devButton.boxModel.padding,
  devCSS: devButton.snippets.css,
  svgText: exportNodeToSvg(doc, button.id).match(
    /<text\b[^>]*>[\s\S]*?<\/text>/g,
  ),
};

const row = createNode("frame");
row.id = "row";
Object.assign(row.style, { layout: "row", gap: 16, padding: 16 });
row.variableBindings = { gap: "space-md", padding: "space-md" };
const rowDoc = documentFor(row);
const css = symbolicNodeCss(
  rowDoc,
  rowDoc.nodes[0],
  nodeCss(rowDoc.nodes[0], rowDoc),
);
const tokenFiles = exportTokenFiles(rowDoc);
const devRow = inspectNodeForDev(rowDoc, row.id);
const tokenProbe = {
  definitions: tokenFiles["src/tokens.css"].match(/--space-md: [^;]*?;/g),
  exportedPadding: css.padding,
  exportedGap: css.gap,
  devCSS: devRow.snippets.css,
  devReactSuggestion: devRow.tokens[0]?.codeSyntax.react,
  exportedToken: tokenFiles["src/tokens.ts"].match(
    /"space-md": \{[^}]*\}/,
  )?.[0],
};

const shape = createNode("rectangle");
shape.id = "rect";
shape.variableBindings = { fill: "color-accent" };
const original = documentFor(shape);
const swatch = BUILTIN_LIBRARIES.find((entry) => entry.id === "forma-mobile-v1")
  .getAppearanceTokens("Light")
  .find((t) => t.id === "mobile-light-accent");
const edited = transact(original, {
  baseRevision: 0,
  operations: [
    {
      type: "update",
      id: shape.id,
      patch: { fillToken: undefined },
      style: { fill: swatch.value },
    },
  ],
});
function appearances(d) {
  const resolveFill = (mode) => {
    const variant = structuredClone(d);
    variant.designSystem.activeModes.semantic = mode;
    return resolveNode(variant, variant.nodes[0]).style.fill;
  };
  return {
    bindings: d.nodes[0].variableBindings,
    light: resolveFill("light"),
    dark: resolveFill("dark"),
  };
}
const swatchProbe = {
  swatch: swatch.id,
  before: appearances(original),
  after: appearances(edited),
};
console.log(
  JSON.stringify(
    {
      version: JSON.parse(readFileSync("package.json", "utf8")).version,
      node: process.version,
      inventory,
      nativeSystem: Object.fromEntries(
        ["collections", "variables", "styles"].map((k) => [
          k,
          Object.keys(designSystem[k]).length,
        ]),
      ),
      buttonProbe,
      tokenProbe,
      swatchProbe,
    },
    null,
    2,
  ),
);

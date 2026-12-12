// Run from Forma project root using node --import tsx <path>/probe-snippets.mjs.
// Compile only the copied component snippets. No generated code is executed.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const requireFromRepo = createRequire(resolve("package.json"));
const { transformSync } = requireFromRepo("esbuild");
const source = (file) =>
  import(pathToFileURL(resolve("src", file + ".ts")).href);
const { createNode, parseDocument } = await source("domain/document");
const { exportTokenFiles, cssVariableName } = await source(
  "compiler/design-tokens",
);
const { resolveNode } = await source("domain/design-system");
const { inspectNodeForDev } = await source("compiler/dev-inspect");
const base = {
  schemaVersion: 1,
  id: "p",
  name: "Probe",
  revision: 0,
  tokens: {},
};
const snippetProbe = ["增长 1%", "增长 < 1%", "单价 > 20"].map((text) => {
  const txt = createNode("text");
  txt.id = "title";
  txt.text = text;
  const doc = parseDocument({ ...base, nodes: [txt] });
  const tsx = inspectNodeForDev(doc, txt.id).snippets.react;
  try {
    transformSync(tsx, { loader: "tsx" });
    return { text, tsx, compiled: true };
  } catch (e) {
    return { text, tsx, compiled: false, message: e.errors[0].text };
  }
});
const variable = (id, codeSyntax, value) => ({
  id,
  collectionId: "s",
  name: id,
  type: "color",
  description: "",
  codeSyntax,
  scopes: [],
  values: { m: value },
});
const variables = {
  a: variable("a", "", "#ee0000"),
  b: variable("b", "--forma-61", "#00bb00"),
};
const ds = {
  collections: {
    s: {
      id: "s",
      name: "s",
      defaultModeId: "m",
      modes: [{ id: "m", name: "M" }],
    },
  },
  styles: {},
  variables,
  activeModes: { s: "m" },
};
const shape = createNode("rectangle");
shape.id = "rect";
shape.variableBindings = { fill: "a" };
const doc = parseDocument({ ...base, nodes: [shape], designSystem: ds });
const collisionProbe = {
  customNames: { a: variables.a.codeSyntax, b: variables.b.codeSyntax },
  exportedNames: { a: cssVariableName(ds, "a"), b: cssVariableName(ds, "b") },
  boundId: shape.variableBindings.fill,
  resolvedFill: resolveNode(doc, shape).style.fill,
  css: exportTokenFiles(doc)["src/tokens.css"],
};
console.log(
  JSON.stringify(
    {
      version: requireFromRepo("./package.json").version,
      node: process.version,
      esbuild: requireFromRepo("esbuild").version,
      snippetProbe,
      collisionProbe,
    },
    null,
    2,
  ),
);

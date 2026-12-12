import assert from "node:assert/strict";
import { test } from "node:test";
import { transformSync } from "esbuild";
import {
  createNode,
  parseDocument,
  type DesignNode,
} from "../src/domain/document";
import { transact } from "../src/domain/commands";
import { resolveNode } from "../src/domain/design-system";
import { configureTextMetrics, sizeScene } from "../src/domain/sizing";
import {
  BUILTIN_LIBRARIES,
  planFoundationColor,
} from "../src/design-system/catalog";
import { nativeDesignSystem } from "../src/design-system/tokens";
import { nodeCss } from "../src/compiler/react";
import {
  configureSvgTextWidth,
  exportNodeToSvg,
} from "../src/compiler/svg-export";
import { inspectNodeForDev } from "../src/compiler/dev-inspect";
import {
  cssVariableName,
  symbolicNodeCss,
  exportTokenFiles,
} from "../src/compiler/design-tokens";

const file = (nodes: DesignNode[], designSystem = nativeDesignSystem()) =>
  parseDocument({
    id: "handoff",
    name: "Dev handoff",
    schemaVersion: 1,
    revision: 0,
    tokens: {},
    nodes,
    designSystem,
  });

test("SVG and raster source share the poster's local polygon clip across scale, nesting and rotation", () => {
  const parent = createNode("frame");
  Object.assign(parent.style, { width: 390, height: 844, clipContent: true });
  const child = createNode("frame", parent.id);
  Object.assign(child.style, {
    x: 28,
    y: 190,
    width: 334,
    height: 138,
    rotation: 3,
    clipPolygon: "polygon(0px 0px, 67% 0px, 46% 36%, 82% 100%, 0px 100%)",
  });
  const road = createNode("rectangle", child.id);
  Object.assign(road.style, {
    width: 200,
    height: 120,
    clipPolygon: "polygon(-1px 0, 20% 50%, 15.5px 100%)",
  });
  const doc = file([parent, child, road]);
  for (const scale of [1, 3]) {
    const svg = exportNodeToSvg(doc, parent.id, scale);
    assert.ok(
      svg.includes(
        'width="' +
          390 * scale +
          '" height="' +
          844 * scale +
          '" viewBox="0 0 390 844"',
      ),
    );
    const clips = [
      ...svg.matchAll(
        /<clipPath id="(\w+)" clipPathUnits="userSpaceOnUse"><polygon points="([^"]+)"\/><\/clipPath>/g,
      ),
    ];
    assert.deepEqual(clips.map((c) => c[2]).sort(), [
      "-1,0 40,60 15.5,120",
      "0,0 223.78,0 153.64,49.68 273.88,138 0,138",
    ]);
    for (const [, id] of clips)
      assert.ok(svg.includes('clip-path="url(#' + id + ')"'));
    assert.equal(nodeCss(child, doc).clipPath, child.style.clipPolygon);
  }
  for (const clipPolygon of [
    undefined,
    "polygon(0 0, 100% 0)",
    "polygon(2px 0, 20 7%, 3% 1px)",
    "polygon(-px 0, 0 0, 0 0)",
  ]) {
    const n = createNode("rectangle");
    n.style.clipPolygon = clipPolygon;
    assert.doesNotMatch(exportNodeToSvg(file([n]), n.id), /<polygon/);
  }
});

test("Dev Mode CSS uses the export's unitless token and the real React token key", () => {
  const row = createNode("frame");
  Object.assign(row.style, { layout: "row", gap: 16, padding: 16 });
  row.variableBindings = { gap: "space-md", padding: "space-md" };
  const doc = file([row]);
  const result = inspectNodeForDev(doc, row.id);
  const css = symbolicNodeCss(doc, row, nodeCss(row, doc));
  const expression = "calc(var(--space-md) * 1px)";
  assert.equal(css.padding, expression);
  assert.ok(result.snippets.css.includes("padding: " + expression));
  assert.ok(result.snippets.css.includes("gap: " + css.gap));
  assert.equal(result.tokens[0].codeSyntax.web, expression);
  assert.equal(result.tokens[0].codeSyntax.react, 'tokens["space-md"].value');
  const files = exportTokenFiles(doc);
  assert.match(files["src/tokens.css"], /--space-md: 16;/);
  assert.match(files["src/tokens.ts"], /"space-md": \{[^}]*"value": 16/);
});

test("React snippets preserve comparison signs, braces, quotes, newlines and JSX-like text", () => {
  for (const text of ["增长 < 1%", "单价 > 20", 'a{"b"}\n</p> \\ &']) {
    const title = createNode("text");
    title.text = text;
    const { react } = inspectNodeForDev(file([title]), title.id).snippets;
    assert.ok(react.includes("{" + JSON.stringify(text) + "}"));
    transformSync(react, { loader: "tsx" });
  }
});

test("custom CSS token names never shadow generated names, even with repeated suffixes", () => {
  const ds = nativeDesignSystem();
  const source = ds.variables["color-accent"];
  for (const [id, codeSyntax] of Object.entries({
    a: "",
    b: "--forma-61",
    c: "--forma-61-x",
    d: "--duplicate",
    e: "--duplicate",
  })) {
    ds.variables[id] = { ...source, id, name: id, codeSyntax };
  }
  const names = Object.keys(ds.variables).map((id) => cssVariableName(ds, id));
  assert.equal(new Set(names).size, names.length);
  assert.equal(cssVariableName(ds, "b"), "--forma-61");
  const rect = createNode("rectangle");
  rect.variableBindings = { fill: "a" };
  const doc = file([rect], ds);
  const ref = cssVariableName(ds, "a");
  assert.ok(
    inspectNodeForDev(doc, rect.id).snippets.css.includes("var(" + ref + ")"),
  );
  assert.ok(
    exportTokenFiles(doc)["src/tokens.css"].includes(
      ref + ": var(--palette-light-accent);",
    ),
  );
  assert.equal(doc.nodes[0].variableBindings?.fill, "a");
});

test("Hug, canvas, React, Dev Mode and SVG use the same button insets including explicit zeros", () => {
  configureTextMetrics((node) => ({
    width: node.text.length * 10,
    height: 14,
  }));
  configureSvgTextWidth((t) => t.length * 10);
  for (const text of ["ABCD", "A long label for a larger variant"]) {
    for (const insets of [
      undefined,
      { top: 0, right: 0, bottom: 0, left: 0 },
      { top: 4, right: 12, bottom: 2, left: 32 },
    ]) {
      const button = createNode("button");
      button.text = text;
      Object.assign(button.style, {
        widthMode: "hug",
        textWrap: "nowrap",
        strokeWidth: 0,
        insets,
      });
      const doc = file([button]);
      const expected = insets ?? { top: 8, right: 8, bottom: 8, left: 8 };
      const width = text.length * 10 + expected.left + expected.right;
      assert.equal(sizeScene(doc).nodes[0].style.width, width);
      const result = inspectNodeForDev(doc, button.id);
      assert.deepEqual(result.boxModel.padding, expected);
      assert.equal(result.boxModel.width, width);
      const css = nodeCss(button, doc);
      assert.equal(nodeCss(button, doc, "canvas").padding, css.padding);
      assert.equal(
        css.padding,
        insets ? Object.values(insets).join("px ") + "px" : 8,
      );
      const svg = exportNodeToSvg(doc, button.id);
      assert.ok(
        svg.includes('<tspan x="' + (text.length * 5 + expected.left) + '"'),
        svg,
      );
    }
  }
  configureSvgTextWidth(null);
});

test("all four libraries bind semantic swatches to text and shape in a single transaction", () => {
  for (const entry of BUILTIN_LIBRARIES) {
    for (const appearance of ["Light", "Dark"] as const) {
      const tokens = entry.getAppearanceTokens(appearance);
      for (const token of tokens) {
        const { variableId } = token;
        assert.equal(
          entry.library.designSystem?.variables[variableId]?.values[
            appearance.toLowerCase()
          ],
          token.value,
        );
      }
      const shape = createNode("rectangle"),
        text = createNode("text");
      const original = file([shape, text], {
        variables: {},
        collections: {},
        styles: {},
        activeModes: {},
      });
      const token = tokens[0];
      const operations = planFoundationColor(original, original.nodes, token, {
        entry,
        appearance,
        variableId: token.variableId,
      });
      const bound = transact(original, { baseRevision: 0, operations });
      assert.equal(bound.revision, 1);
      assert.equal(Object.keys(bound.designSystem!.variables).length, 1);
      assert.equal(bound.nodes[0].variableBindings?.fill, token.variableId);
      assert.equal(bound.nodes[1].variableBindings?.color, token.variableId);
      assert.equal(resolveNode(bound, bound.nodes[0]).style.fill, token.value);
      assert.equal(resolveNode(bound, bound.nodes[1]).style.color, token.value);
    }
  }
});

test("semantic Mobile aliases stay live, only the explicit literal detaches them", () => {
  const entry = BUILTIN_LIBRARIES.find((e) => e.id === "forma-mobile-v1")!;
  const token = entry
    .getAppearanceTokens("Light")
    .find((t) => t.label === "accent")!;
  const shape = createNode("rectangle");
  shape.variableBindings = { fill: "color-accent" };
  const system = nativeDesignSystem();
  system.activeModes.semantic = "dark";
  const doc = file([shape], system);
  const bound = transact(doc, {
    baseRevision: 0,
    operations: planFoundationColor(doc, doc.nodes, token, {
      entry,
      appearance: "Light",
      variableId: token.variableId,
    }),
  });
  assert.equal(bound.nodes[0].variableBindings?.fill, "color-accent");
  assert.equal(resolveNode(bound, bound.nodes[0]).style.fill, "#77a3ff");
  const literal = transact(bound, {
    baseRevision: 1,
    operations: planFoundationColor(bound, bound.nodes, token),
  });
  assert.equal(literal.nodes[0].variableBindings?.fill, undefined);
  assert.equal(resolveNode(literal, literal.nodes[0]).style.fill, token.value);
});

test("legacy swatches suggest the CSS custom property actually provided by React", () => {
  const layer = createNode("rectangle");
  const doc = file([layer]);
  doc.tokens.brand = { name: "Brand Primary", value: "#246bfd" };
  doc.nodes[0].fillToken = "brand";
  const result = inspectNodeForDev(doc, layer.id);
  assert.equal(result.tokens[0].codeSyntax.react, '"var(--token-brand)"');
  assert.ok(result.snippets.react.includes(result.tokens[0].codeSyntax.react));
});

test("Fill buttons preserve the available row width and their own nested padding variable", () => {
  const row = createNode("frame");
  Object.assign(row.style, { layout: "row", width: 320, padding: 10 });
  const button = createNode("button", row.id);
  Object.assign(button.style, {
    widthMode: "fill",
    insets: { top: 0, right: 12, bottom: 0, left: 16 },
  });
  button.variableBindings = { "insets.left": "space-md" };
  const doc = file([row, button]);
  const result = inspectNodeForDev(doc, button.id);
  assert.equal(result.boxModel.width, 300);
  assert.equal(result.boxModel.padding.left, 16);
  const css = symbolicNodeCss(doc, button, nodeCss(button, doc));
  assert.equal(css.paddingLeft, "calc(var(--space-md) * 1px)");
  assert.ok(result.snippets.css.includes("padding-left: " + css.paddingLeft));
});

test("a swatch never silently replaces an unrelated file variable with the same ID", () => {
  const entry = BUILTIN_LIBRARIES.find((e) => e.id === "forma-material3-v1")!;
  const token = entry.getAppearanceTokens("Light")[0];
  const system = nativeDesignSystem();
  system.variables[token.variableId] = {
    ...system.variables["space-md"],
    id: token.variableId,
    name: "Custom",
  };
  const shape = createNode("rectangle");
  const doc = file([shape], system);
  assert.throws(
    () =>
      planFoundationColor(doc, doc.nodes, token, {
        entry,
        appearance: "Light",
        variableId: token.variableId,
      }),
    /冲突/,
  );
  assert.equal(doc.designSystem!.variables[token.variableId].name, "Custom");
});

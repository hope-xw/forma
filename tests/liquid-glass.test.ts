import { removeEffect } from "../src/domain/effects";
import { lensFor } from "../src/runtime/FormaRuntime";
import { resolveNode } from "../src/domain/design-system";
import { svgAsset } from "../src/compiler/svg-export";
import assert from "node:assert/strict";
import test from "node:test";
import {
  mobileComponentLibrary,
  mobileLibrary,
} from "../src/design-system/mobile";
import { createMobileTemplate } from "../src/design-system/mobile-templates";
import { createStarter } from "../src/domain/seed";
import { transact, type Operation } from "../src/domain/commands";
import {
  createNode,
  parseDocument,
  type DesignDocument,
  type DesignNode,
} from "../src/domain/document";
import {
  installLibrary,
  instantiateComponent,
  switchInstance,
  variantPreview,
} from "../src/domain/library";
import {
  glassPresets,
  supportsLiquidGlass,
  liquidGlassFor,
} from "../src/domain/liquid-glass";
import { liquidGlassPaint } from "../src/compiler/liquid-glass";
import { nodeCss } from "../src/compiler/react";
import { reactProjectFiles, runtimeNodes } from "../src/compiler/runtime";
import { runtimeSources } from "./runtime-sources";
import {
  withProjectManifest,
  readSourceProject,
} from "../src/infrastructure/project-revision";
import { strToU8, zipSync } from "fflate";
import {
  encodeFormaPackage,
  decodeFormaPackage,
} from "../src/infrastructure/forma-package";
import { hasGlass } from "../src/editor/AssetPreview";

const empty = (): DesignDocument => ({ ...createStarter(), nodes: [] });
const apply = (doc: DesignDocument, operations: Operation[]) =>
  transact(doc, { baseRevision: doc.revision, operations });
const library = () => structuredClone(mobileComponentLibrary("ios-live"));
const oldSnapshot = () => {
  const lib = library();
  for (const variant of lib.components[0].variants)
    for (const n of variant.nodes) {
      delete n.style.liquidGlass;
      if (n.variableBindings?.color === "mobile-color-glassTeal")
        n.variableBindings.color = "mobile-color-teal";
    }
  delete lib.designSystem!.variables["mobile-color-glassTeal"];
  return lib;
};
const root = (doc: DesignDocument) =>
  doc.nodes.find((n) => n.parentId === null)!;
function activity(lib = library()) {
  const doc = empty();
  return apply(
    doc,
    instantiateComponent(doc, lib, "ios-live", "Light-EnRoute", null, {
      x: 0,
      y: 0,
    }).operations,
  );
}

test("liquid glass survives native packaging, instance edits, theme changes and resets", async () => {
  const doc = activity();
  const id = root(doc).id;
  const liquidGlass = { ...glassPresets.clear, refraction: 53 };
  const updated = apply(doc, [
    { type: "update", id, patch: {}, style: { liquidGlass } },
  ]);
  const reopened = await decodeFormaPackage(encodeFormaPackage(updated));
  assert.deepEqual(root(reopened).style.liquidGlass, liquidGlass);
  const dark = apply(reopened, switchInstance(reopened, id, "Dark-Arrived"));
  assert.deepEqual(root(dark).style.liquidGlass, liquidGlass);
  assert.notEqual(root(dark).style.fill, root(reopened).style.fill);
  assert.equal(runtimeNodes(dark, [id])[0].liquid?.refraction, 53);
  const reset = apply(dark, switchInstance(dark, id, "Dark-Arrived", true));
  assert.deepEqual(root(reset).style.liquidGlass, glassPresets.regular);
  for (const value of [
    { ...liquidGlass, highlight: 101 },
    { ...liquidGlass, transmission: -1 },
    { ...liquidGlass, refraction: Infinity },
    { ...liquidGlass, visible: 1 },
  ]) {
    const malformed = structuredClone(updated);
    Object.assign(root(malformed).style, { liquidGlass: value });
    assert.throws(() => parseDocument(malformed));
  }
});

test("mobile r2 glass is opt-in by source and preserves old snapshots and explicit overrides", () => {
  const old = oldSnapshot();
  const doc = activity(old);
  const before = JSON.stringify(doc);
  const card = root(doc);
  const preview = variantPreview(old.components[0].variants[0]);
  assert.deepEqual(
    liquidGlassFor(root(preview), preview),
    glassPresets.regular,
  );
  assert.deepEqual(liquidGlassFor(card, doc), glassPresets.regular);
  assert.equal(runtimeNodes(doc)[0].liquid?.refraction, 68);
  assert.equal(JSON.stringify(doc), before);
  // Plain blur, unlinked content, and unrelated component libraries stay untouched.
  assert.equal(
    liquidGlassFor({ ...card, instance: undefined }, doc),
    undefined,
  );
  assert.equal(
    liquidGlassFor(
      { ...card, instance: { ...card.instance!, libraryId: "other" } },
      doc,
    ),
    undefined,
  );
  for (const style of [{ backdropBlur: 4 }, { backdropBlurVisible: false }]) {
    const changed = apply(doc, [
      { type: "update", id: card.id, patch: {}, style },
    ]);
    assert.equal(runtimeNodes(changed)[0].liquid, undefined);
  }
  const solid = mobileComponentLibrary("tab-bar");
  const solidVariant = solid.components[0].variants.find(
    (v) => v.properties.Material === "Solid",
  )!;
  const blank = empty();
  const bar = apply(
    blank,
    instantiateComponent(blank, solid, "tab-bar", solidVariant.id, null, {
      x: 0,
      y: 0,
    }).operations,
  );
  const ordinary = apply(bar, [
    {
      type: "update",
      id: root(bar).id,
      patch: {},
      style: { backdropBlur: 24 },
    },
  ]);
  assert.equal(runtimeNodes(ordinary)[0].liquid, undefined);
  const incoming = library();
  const merged = installLibrary(doc, incoming);
  assert.equal(merged.id, old.id);
  assert.equal(
    merged.components[0].variants[0].nodes[0].style.liquidGlass,
    undefined,
  );
  const disabled = apply(doc, [
    {
      type: "update",
      id: card.id,
      patch: {},
      style: { liquidGlass: { ...glassPresets.clear, visible: false } },
    },
  ]);
  const result = runtimeNodes(disabled)[0];
  assert.equal(result.liquid, undefined);
  assert.equal(result.style.backdropFilter, "blur(24px)");
  incoming.components[0].variants[0].nodes[0].style.liquidGlass!.refraction++;
  assert.notEqual(installLibrary(doc, incoming).id, old.id);
  const custom = activity();
  root(custom).style.liquidGlass!.transmission = 12;
  custom.libraries![
    old.id
  ].components[0].variants[0].nodes[0].style.liquidGlass!.transmission = 12;
  assert.notEqual(installLibrary(custom, library()).id, old.id);
});

test("glass preserves token expressions, border geometry and foreground layers", () => {
  const doc = activity();
  const node = root(doc);
  const css = nodeCss(node, doc);
  const initial = JSON.stringify(node);
  const material = liquidGlassPaint(node, doc, css);
  assert.ok(material);
  assert.equal(material.sample, true);
  assert.ok(material.blur > 0 && material.blur < 10);
  assert.match(String(css.background), /color-mix\(in srgb/);
  assert.match(String(css.backdropFilter), /saturate/);
  assert.equal(JSON.stringify(node), initial);
  const symbolic = runtimeNodes(doc, undefined, true)[0];
  assert.match(String(symbolic.liquid?.base), /var\(/);
  assert.equal(symbolic.children.filter((n) => n.liquid).length, 0);
  const custom = {
    ...node,
    style: { ...node.style, backdropBlurVisible: false },
  };
  const disabled = liquidGlassPaint(custom, doc, nodeCss(custom, doc));
  assert.equal(disabled?.sample, false);
  assert.equal(disabled?.refraction, 0);
  const foreign = (patch: Partial<DesignNode["style"]>) => ({
    ...node,
    style: { ...node.style, ...patch },
  });
  for (const n of [
    { ...node, type: "text" as const },
    foreign({
      gradient: {
        type: "linear",
        angle: 0,
        stops: [
          { offset: 0, color: "#ff0000", opacity: 1 },
          { offset: 1, color: "#000000", opacity: 1 },
        ],
      },
    }),
    foreign({
      paints: [{ id: "one", visible: true, opacity: 1, color: "#fffabc" }],
    }),
    foreign({ fillBlendMode: "multiply" }),
    { ...node, maskSourceId: "mask" },
  ]) {
    assert.equal(supportsLiquidGlass(n), false);
    assert.equal(liquidGlassPaint(n, doc, { background: "#fff" }), undefined);
  }
});

test("glass ink is editable, switches modes and preserves the original solid and legacy bindings", () => {
  const tabs = mobileComponentLibrary("tab-bar").components[0];
  for (const v of tabs.variants) {
    const glass = v.properties.Material === "Glass";
    const selected = ["Home", "Explore", "Profile"].indexOf(
      v.properties.Selected,
    );
    for (let i = 0; i < 3; i++) {
      const role = i === selected ? "accent" : "muted";
      const ink = glass
        ? i === selected
          ? "glassAccent"
          : "glassMuted"
        : role;
      for (const key of ["label-", "icon-"]) {
        const n = v.nodes.find((n) => n.templateKey === key + i)!;
        assert.equal(n.variableBindings?.color, "mobile-color-" + ink);
      }
    }
  }
  const label = (doc: DesignDocument) =>
    doc.nodes.find((n) => n.templateKey === "status")!;
  const current = activity();
  const ink = "mobile-color-glassTeal";
  const variable = current.designSystem!.variables[ink];
  assert.equal(label(current).variableBindings?.color, ink);
  assert.equal(
    resolveNode(current, label(current)).style.color,
    variable.values.light,
  );
  const dark = apply(
    current,
    switchInstance(current, root(current).id, "Dark-EnRoute"),
  );
  assert.equal(
    resolveNode(dark, label(dark)).style.color,
    variable.values.dark,
  );
  variable.values.light = "#193948";
  assert.equal(resolveNode(current, label(current)).style.color, "#193948");
  const old = activity(oldSnapshot());
  const merged = installLibrary(old, library());
  assert.equal(merged.id, mobileLibrary.id);
  assert.equal(
    merged.components[0].variants[0].nodes.find(
      (n) => n.templateKey === "status",
    )!.variableBindings?.color,
    "mobile-color-teal",
  );
  const changed = oldSnapshot();
  changed.components[0].variants[0].nodes.find(
    (n) => n.templateKey === "status",
  )!.variableBindings!.color = "mobile-color-text";
  assert.notEqual(
    installLibrary(activity(changed), library()).id,
    mobileLibrary.id,
  );
});

test("the catalog exposes glass variants, not their solid siblings, and page lenses use editable layers", () => {
  const tabs = mobileComponentLibrary("tab-bar").components[0];
  assert.ok(tabs.variants.length);
  for (const variant of tabs.variants)
    assert.equal(hasGlass(variant), variant.properties.Material === "Glass");
  const variants = mobileLibrary.components.flatMap((c) => c.variants);
  for (const variant of variants) {
    for (const layer of variant.nodes.filter((n) => n.style.liquidGlass)) {
      assert.ok(supportsLiquidGlass(layer), layer.name);
      assert.ok(layer.style.backdropBlur);
    }
  }
  for (const mode of ["Light", "Dark"] as const)
    for (const [key, count] of [
      ["ios-lock", 6],
      ["tablet", 5],
      ["explore", 2],
      ["ipad-journal", 2],
    ] as const) {
      const doc = empty();
      const next = apply(
        doc,
        createMobileTemplate(doc, key, mode, { x: 0, y: 0 }).operations,
      );
      assert.equal(
        next.nodes.filter((n) => n.style.liquidGlass?.visible).length,
        count,
        key,
      );
      if (key !== "explore") {
        const bg = next.nodes.find((n) => n.name === "壁纸 · 潮汐");
        assert.ok(bg);
        assert.ok(
          next.nodes.filter((n) => n.parentId === bg.id && n.vector).length >=
            8,
        );
      }
    }
});

test("effect styles can add, override and remove glass without mutating an instance", () => {
  const doc = activity();
  const node = root(doc);
  doc.designSystem!.styles["surface"] = {
    id: "surface",
    name: "Surface",
    kind: "effect",
    bindings: {},
    description: "",
    properties: { backdropBlur: 18, liquidGlass: { ...glassPresets.clear } },
  };
  node.styleBindings = { effect: "surface" };
  const resolved = resolveNode(doc, node);
  assert.equal(resolved.style.liquidGlass?.transmission, 83);
  assert.equal(root(doc).style.liquidGlass?.transmission, 62);
  node.styleOverrides = ["liquidGlass"];
  assert.equal(resolveNode(doc, node).style.liquidGlass?.transmission, 62);
  delete node.styleOverrides;
  doc.designSystem!.styles.surface.properties = { backdropBlur: 18 };
  assert.equal(liquidGlassFor(resolveNode(doc, node), doc), undefined);
});

test("static artwork keeps the optical field and unfiltered foreground separate", () => {
  const doc = empty();
  const { id, operations } = createMobileTemplate(doc, "ios-lock", "Dark", {
    x: 31,
    y: -50,
  });
  const next = apply(doc, operations);
  const { svg, width, height } = svgAsset(next, id);
  assert.equal(width, 390);
  assert.equal(height, 844);
  assert.equal(svg.split("<feDisplacementMap").length - 1, 6);
  assert.match(svg, /北岸码头/);
  assert.doesNotMatch(
    svg.replace(/data:image\/png;base64,[^"]+/g, ""),
    /NaN|Infinity|undefined/,
  );
  assert.match(svg, /href="data:image\/png;base64,/);
  const live = next.nodes.find((n) => n.instance?.componentId === "ios-live")!;
  const solo = svgAsset(next, live.id).svg;
  assert.doesNotMatch(solo, /feDisplacementMap/);
  assert.match(solo, /北岸码头/);
  assert.match(solo, /href="data:image\/png;base64,/);
});

test("slice exports refract earlier artwork between independent canvas roots", () => {
  const doc = empty();
  const base = createNode("rectangle"),
    pane = createNode("ellipse"),
    slice = createNode("slice");
  Object.assign(base.style, {
    x: 100,
    y: 200,
    width: 180,
    height: 120,
    fill: "#3066de",
  });
  Object.assign(pane.style, {
    x: 140,
    y: 240,
    width: 68,
    height: 68,
    liquidGlass: glassPresets.clear,
  });
  Object.assign(slice.style, { x: 120, y: 212, width: 134, height: 100 });
  for (const [layers, expected] of [
    [[base, pane, slice], true],
    [[pane, base, slice], false],
    [[{ ...base, style: { ...base.style, x: -300 } }, pane, slice], false],
  ] as const) {
    const { svg, width, height } = svgAsset(
      { ...doc, nodes: [...layers] },
      slice.id,
    );
    assert.deepEqual([width, height], [134, 100]);
    assert.equal(svg.includes("<feDisplacementMap"), expected);
  }
});

test("a lens samples opposing sides towards the interior and has a flat, undistorted centre", () => {
  const capture = (ellipse: boolean) => {
    const frames: Uint8ClampedArray[] = [];
    const result = lensFor(121, 69, [12, 12, 12, 12], 2, ellipse, (pixels) => {
      frames.push(pixels);
      return "test";
    });
    assert.ok(result);
    const [field, sheen, body] = frames;
    const index = (x: number, y: number) => 4 * (y * 242 + x);
    assert.ok(field[index(2, 68)] > 128 && field[index(239, 68)] < 128);
    assert.ok(
      field[index(121, 2) + 1] > 128 && field[index(121, 135) + 1] < 128,
    );
    assert.equal(field[index(121, 68)], 128);
    assert.equal(field[index(121, 68) + 1], 128);
    assert.equal(sheen[index(121, 68) + 3], 0);
    assert.ok(body[index(121, 68) + 3] > body[index(121, 2) + 3]);
    return field[index(60, 11)];
  };
  assert.equal(capture(false), 128);
  assert.ok(capture(true) > 128);
  assert.equal(lensFor(1, 10, [], 1, false), undefined);
  assert.equal(lensFor(50000, 5000, [0, 0, 0, 0], 2, false), undefined);
});

test("an even tint and two directional glints replace a uniformly illuminated bevel", () => {
  const doc = activity();
  const layer = root(doc);
  const material = (transmission: number) => {
    const n = {
      ...layer,
      style: {
        ...layer.style,
        liquidGlass: { ...glassPresets.regular, transmission },
      },
    };
    const css = nodeCss(n, doc);
    const result = liquidGlassPaint(n, doc, css)!;
    assert.doesNotMatch(String(css.boxShadow ?? ""), /inset/);
    assert.ok(String(css.background).includes(result.base));
    return result.base;
  };
  assert.match(material(0), / 100%, transparent\)$/);
  assert.match(material(62), / 61\.56%, transparent\)$/);
  assert.match(material(83), / 31\.11%, transparent\)$/);
  assert.match(material(100), / 0%, transparent\)$/);

  const frames: Uint8ClampedArray[] = [];
  const lens = lensFor(352, 132, [26, 26, 26, 26], 2, false, (pixels) => {
    frames.push(pixels);
    return "probe";
  });
  assert.ok(lens);
  const [field, sheen] = frames;
  const at = (x: number, y: number) => 4 * (2 * x + 704 * (2 * y + 1));
  const gloss = (x: number, y: number) => sheen[at(x, y) + 3];
  assert.ok(gloss(40, 0) > gloss(312, 0));
  assert.ok(gloss(40, 131) < gloss(312, 131));
  for (let y = 4; y <= 127; y++)
    assert.equal(gloss(176, y), 0, "no added light in the body");
  // A real curved bevel samples a range of positions. A collapsed range
  // stretches one row of wallpaper across the rim like a vertical smear.
  const sample = (y: number) =>
    y + ((field[at(176, y) + 1] - 128) / 255) * lens.depth * 68 * 0.049;
  assert.ok(sample(1) > sample(4) + 5);
  assert.ok(sample(4) > sample(8) + 3);
  assert.equal(sample(18), 18);
  assert.equal(sample(66), 66);
});

test("the editable React project registers each lens module for subsequent updates", async () => {
  const doc = activity();
  const project = reactProjectFiles(doc, runtimeSources);
  const entries = Object.fromEntries(
    Object.entries(project).map(([file, source]) => [file, strToU8(source)]),
  );
  const identity = {
    documentId: doc.id,
    pageId: "glass-page",
    scope: "selection" as const,
    selection: [root(doc).id],
  };
  const files = await withProjectManifest(entries, identity);
  const { manifest } = readSourceProject(zipSync(files));
  for (const name of Object.keys(runtimeSources))
    assert.ok(manifest.generated[name], name);
  await assert.rejects(
    withProjectManifest(
      {
        ...entries,
        "src/glass-artwork.local.ts": new Uint8Array(),
      },
      identity,
    ),
    /未登记的生成文件/,
  );
});

test("removing inferred mobile glass survives a file round trip, a variant change and an explicit reset", async () => {
  const legacy = activity(oldSnapshot());
  const card = root(legacy);
  const changed = apply(legacy, [
    {
      type: "update",
      id: card.id,
      patch: {},
      style: removeEffect(card, legacy, "liquidGlass"),
    },
  ]);
  const reopened = await decodeFormaPackage(encodeFormaPackage(changed));
  assert.equal(root(reopened).style.backdropBlur, card.style.backdropBlur);
  assert.equal(liquidGlassFor(root(reopened), reopened), undefined);
  const dark = apply(
    reopened,
    switchInstance(reopened, card.id, "Dark-Arrived"),
  );
  assert.equal(liquidGlassFor(root(dark), dark), undefined);
  const reset = apply(
    dark,
    switchInstance(dark, card.id, "Dark-Arrived", true),
  );
  assert.ok(liquidGlassFor(root(reset), reset)?.visible);
  const removedBlur = apply(legacy, [
    {
      type: "update",
      id: card.id,
      patch: {},
      style: removeEffect(card, legacy, "backdropBlur"),
    },
  ]);
  assert.equal(root(removedBlur).style.backdropBlur, undefined);
  assert.deepEqual(
    liquidGlassFor(root(removedBlur), removedBlur),
    liquidGlassFor(card, legacy),
  );
});

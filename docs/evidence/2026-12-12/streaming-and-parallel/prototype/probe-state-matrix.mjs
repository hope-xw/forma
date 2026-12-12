// From the repository root: FORMA_IMPORT_FIXTURES=/path/to/fixtures node --import tsx --input-type=module < probe-state-matrix.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { readFigmaCanvas } from "./src/infrastructure/design-import/figma-kiwi.ts";
import { openDesignArchive } from "./src/infrastructure/design-import/archive.ts";
import { guid } from "./src/infrastructure/design-import/figma-layer.ts";
const dir = process.env.FORMA_IMPORT_FIXTURES,
  data = readFileSync(dir + "/figma-simple-design-system.fig");
const decoded = readFigmaCanvas(
  data[0] === 80 ? openDesignArchive(data).read("canvas.fig") : data,
);
const nodes = decoded.message.nodeChanges,
  layers = nodes.filter((n) => n.prototypeInteractions?.length),
  ix = new Map(nodes.map((n) => [guid(n.guid), n]));
const typeCount = (arr) =>
  arr.reduce((m, v) => {
    m[v] = (m[v] ?? 0) + 1;
    return m;
  }, {});

import { importFigma } from "./src/infrastructure/design-import/figma.ts";
import { runtimeNodes } from "./src/compiler/runtime.ts";
import { openPage } from "./src/domain/pages.ts";
import { parseDocument } from "./src/domain/document.ts";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const sha256 = createHash("sha256").update(data).digest("hex");
assert.equal(
  sha256,
  "baf0a1b1154a8e4ad98b2143482fddbcbeee13415f7fd672af71d973a67e1c2b",
);
const imported = await importFigma(data, "figma-simple-design-system.fig");
const d = parseDocument(imported.document);
const key = (ref) => [ref.libraryId, ref.componentId, ref.variantId].join("/");
const variants = new Map(
  Object.values(d.libraries).flatMap((l) =>
    l.components.flatMap((c) =>
      c.variants.map((v) => [[l.id, c.id, v.id].join("/"), v]),
    ),
  ),
);
const reachable = (edge) => {
  const seen = new Set([key(edge.from)]);
  while (edge && !seen.has(key(edge.to))) {
    seen.add(key(edge.to));
    const target = variants.get(key(edge.to));
    assert.ok(target);
    edge = target.nodes[0].interaction?.variantChange;
  }
  return seen.size;
};
const reach = {};
for (const n of [...variants.values()].flatMap((v) => v.nodes)) {
  const edge = n.interaction?.variantChange;
  if (edge) {
    const size = reachable(edge);
    reach[size] = (reach[size] ?? 0) + 1;
  }
}
const pages = [];
for (const page of d.pages) {
  const doc = openPage(d, page.id),
    changes = doc.nodes.filter((n) => n.interaction?.variantChange);
  if (!changes.length) continue;
  const row = {
    page: page.name,
    changes: changes.length,
    visibility: typeCount(changes.map((n) => (n.hidden ? "hidden" : "shown"))),
    triggers: typeCount(
      changes.map((n) => n.interaction.variantChange.trigger),
    ),
  };
  for (const symbolic of [false, true]) {
    const compiled = runtimeNodes(doc, undefined, symbolic),
      byId = new Map();
    const visit = (n) => {
      byId.set(n.id, n);
      n.children.forEach(visit);
    };
    compiled.forEach(visit);
    const matched = [],
      unchanged = [];
    for (const n of changes) {
      const edge = n.interaction.variantChange;
      const states = byId.get(n.id)?.variantStates;
      assert.ok(states);
      assert.equal(states[0].id, edge.from.variantId);
      assert.equal(states[0].trigger, edge.trigger);
      assert.equal(states[states[0].next].id, edge.to.variantId);
      assert.equal(states.length, reachable(edge));
      matched.push(n.id);
      if (!Object.keys(states[states[0].next].patch ?? {}).length)
        unchanged.push(n.id);
    }
    row[symbolic ? "export" : "preview"] = {
      matched: matched.length,
      unchanged: unchanged.length,
      unchangedIds: unchanged,
    };
  }
  pages.push(row);
}
const result = {
  sha256,
  scope:
    "Whole-source data and compiled page occurrences. Visibility is the layer flag only. No pixel-comparison claim.",
  sourceRecords: nodes.length,
  sourceChanges: layers.length,
  sourceTypes: typeCount(layers.map((n) => n.type)),
  triggerTypes: typeCount(
    layers.map((n) => n.prototypeInteractions[0].event.interactionType),
  ),
  transitions: typeCount(
    layers.map(
      (n) => n.prototypeInteractions[0].actions[0].transitionType ?? "default",
    ),
  ),
  navigationTypes: typeCount(
    layers.map((n) => n.prototypeInteractions[0].actions[0].navigationType),
  ),
  templateChainLengths: reach,
  pages,
};
writeFileSync(dir + "/state-matrix.json", JSON.stringify(result, null, 2));
console.log(
  reach,
  pages.reduce(
    (total, r) => [
      total[0] + r.changes,
      total[1] + r.preview.unchanged,
      total[2] + r.export.unchanged,
    ],
    [0, 0, 0],
  ),
);

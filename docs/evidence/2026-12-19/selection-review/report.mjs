// Run after positions.mjs completes. The viewer is usable offline via file://.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const dir = fileURLToPath(new URL("./", import.meta.url));
const read = (f) => JSON.parse(readFileSync(dir + f + ".json", "utf8"));
const selections = read("visual");
assert.equal(selections.length, 52);
assert.deepEqual(
  selections.map((s) => [s.id, s.label]),
  read("../interface-delivery/rows"),
);
const out = process.env.OUT || "output/positions";
const cases = {};
const all = [];
const byType = {};
let positions = 0;
const keyDir = process.env.KEY_DIR || "output/position-keys";
const paintings = read("paints/matrix").series;
const prototypes = ["matrix", "variants"].flatMap(
  (f) => read("prototype/" + f).records,
);
const details = [
  "geometry",
  "layout",
  "typography",
  "components",
  "controls",
  "groups",
  "exports",
  "coordinates",
  "deep",
].flatMap((f) => read("properties/" + f));
const edges = read("edges");
const dim = read("expanded/report");
for (const s of selections) {
  const { id } = s;
  s.paint = paintings.find((r) => r.selection === id).cases;
  s.prototype = prototypes.filter((r) => r.id === id);
  assert(s.prototype.length);
  s.geometry = details.filter((r) => r.selection === id);
  s.edges = edges.filter((r) => r.id === id);
  assert.equal(s.edges.length, 2);
  assert(!s.edges.some((r) => r.error));
  for (const theme of ["light", "dark"]) {
    const img = theme + "-" + id;
    for (const sub of ["", "../interface-delivery/"])
      assert(existsSync(dir + sub + "expanded/" + img + ".png"), img);
    assert(dim.some((r) => r.id === id && r.theme === theme));
    for (const tab of ["design", "prototype"]) {
      const k = img + "-" + tab;
      const rows = JSON.parse(readFileSync(out + "/" + k + ".json"));
      const keyboard = JSON.parse(readFileSync(keyDir + "/" + k + ".json"));
      const guarded = rows.filter(
        (r) => !r.disabled && ["button", "summary"].includes(r.type),
      );
      assert.deepEqual(
        guarded.map((r) => [r.pos, r.n]),
        keyboard.rows,
        k,
      );
      assert.equal(new Set(rows.map((r) => r.pos)).size, keyboard.count, k);
      for (const r of guarded) r.keyCheck = true;
      const keys = new Set();
      assert(rows.length, k);
      for (const r of rows) {
        const key = r.pos + "-" + r.option;
        assert(!keys.has(key));
        keys.add(key);
        assert(
          !r.issue && !r.rejected && r.action,
          k + " " + JSON.stringify(r),
        );
        byType[r.action] = (byType[r.action] || 0) + 1;
      }
      positions += new Set(rows.map((r) => r.pos)).size;
      all.push(...rows);
      cases[k] = rows;
    }
  }
}
const n = (fn) => all.filter(fn).length;
const stats = {
  screens: Object.keys(cases).length,
  positions,
  rows: all.length,
  operated: n((r) => !r.disabled),
  disabled: n((r) => r.disabled && !r.optionDisabled),
  unavailable: n((r) => r.optionDisabled),
  hidden: n((r) => r.hidden),
  menus: n((r) => r.open),
  undo: n((r) => r.undo),
  reset: n((r) => r.reset),
  keyCheck: n((r) => r.keyCheck),
  guards: n((r) => r.guard),
  byType,
};
const extra = details.filter(
  (r) => !selections.some((s) => s.id === r.selection),
);
const palette = read("states/report").report;
const data = { stats, selections, cases, palette, extra };
console.log(stats, "extra", extra.length);
writeFileSync(dir + "data.js", "window.review=" + JSON.stringify(data) + ";\n");
writeFileSync(dir + "totals.json", JSON.stringify(stats, null, 2) + "\n");

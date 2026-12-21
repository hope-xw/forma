// Compare two isolated runs of ../../2026-12-19/selection-review/positions.mjs.
// Argument 1 is the normal run, argument 2 the KEYS_ONLY=1 run.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
const [pointer, keyboard] = process.argv.slice(2);
const keys = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort();
const read = (dir, name) => JSON.parse(readFileSync(join(dir, name), "utf8"));
const list = keys(pointer);
assert.equal(list.length, 208);
assert.deepEqual(list, keys(keyboard));
const cases = {};
const actions = {};
for (const file of list) {
  const rows = read(pointer, file);
  const guard = read(keyboard, file);
  const positions = new Set(rows.map((r) => r.pos)).size;
  assert.equal(positions, guard.count, file);
  const buttons = rows.filter(
    (r) => !r.disabled && ["button", "summary"].includes(r.type),
  );
  assert.deepEqual(
    buttons.map((r) => [r.pos, r.n]),
    guard.rows,
    file,
  );
  assert.ok(rows.length);
  assert.equal(
    new Set(rows.map((r) => r.pos + "-" + r.option)).size,
    rows.length,
    file,
  );
  for (const r of rows) {
    assert(!r.issue && !r.rejected && r.action, JSON.stringify([file, r]));
    actions[r.action] = (actions[r.action] || 0) + 1;
  }
  const count = (fn) => rows.filter(fn).length;
  cases[file.slice(0, -5)] = {
    positions,
    rows: rows.length,
    operated: count((r) => !r.disabled),
    disabled: count((r) => r.disabled && !r.optionDisabled),
    unavailable: count((r) => r.optionDisabled),
    hidden: count((r) => r.hidden),
    open: count((r) => r.open),
    undo: count((r) => r.undo),
    reset: count((r) => r.reset),
    keyCheck: buttons.length,
    guards: count((r) => r.guard),
  };
}
const ids = new Set(
  Object.keys(cases).map((k) =>
    k.replace(/^(light|dark)-/, "").replace(/-(design|prototype)$/, ""),
  ),
);
assert.equal(ids.size, 52);
for (const id of ids)
  for (const theme of ["light", "dark"])
    for (const tab of ["design", "prototype"])
      assert.ok(cases[[theme, id, tab].join("-")]);
const totals = {};
for (const record of Object.values(cases))
  for (const [key, value] of Object.entries(record))
    totals[key] = (totals[key] || 0) + value;
console.log(
  JSON.stringify(
    { selections: ids.size, screens: list.length, totals, actions, cases },
    null,
    2,
  ),
);

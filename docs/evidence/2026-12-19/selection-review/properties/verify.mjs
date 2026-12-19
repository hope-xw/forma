import assert from "node:assert/strict";
import { readFile, access } from "node:fs/promises";
const read = async (name) =>
  JSON.parse(await readFile(new URL(name + ".json", import.meta.url), "utf8"));
const base = await read("../../interface-delivery/rows");
const doc = await read("../../inspector/inspector.forma");
const all = [];
for (const [group, expected] of Object.entries({
  geometry: 53,
  layout: 14,
  typography: 10,
  components: 11,
  controls: 11,
  groups: 4,
  exports: 60,
})) {
  const rows = await read(group);
  const selections = new Set(rows.map((row) => row.selection));
  assert.equal(selections.size, expected, group);
  for (const row of rows) {
    assert.equal(row.group, group);
    assert.ok(["通过", "禁用"].includes(row.status), JSON.stringify(row));
    if (row.shot) await access(new URL(row.shot, import.meta.url));
  }
  console.log(
    group,
    selections.size,
    rows.length,
    rows.filter((r) => r.status === "通过").length,
    rows.filter((r) => r.status === "禁用").length,
  );
  all.push(...rows);
}
for (const [id] of base)
  assert.ok(
    all.some((r) => r.group === "geometry" && r.selection === id),
    id,
  );
const before = await read("before");
for (const old of before) {
  const newCase = all.find((r) =>
    ["selection", "group", "control", "action"].every(
      (key) => r[key] === old[key],
    ),
  );
  assert.equal(newCase?.status, "通过", JSON.stringify(old));
}
const downloads = [];
for (const node of doc.nodes) {
  const records = all.filter(
    (r) => r.group === "exports" && r.selection === node.id,
  );
  for (const control of [
    "导出预览",
    "单层下载",
    "导出尺寸",
    "批量清单",
    "批量勾选",
    "批量取消",
    "批量下载",
    "隔离还原",
    ...(node.locked ? [] : ["第二行", "后缀取消", "手写后缀", "预览切行"]),
  ]) {
    const row = records.find((r) => r.control === control);
    assert.ok(row, node.id + " / " + control);
    if (control.endsWith("下载")) downloads.push(JSON.parse(row.observed));
  }
}
const zip = downloads.filter((d) => d.name.endsWith(".zip"));
const entries = zip.flatMap((d) => d.assets);
console.log({
  selections: new Set(all.map((r) => r.selection)).size,
  records: all.length,
  passed: all.filter((r) => r.status === "通过").length,
  disabled: all.filter((r) => r.status === "禁用").length,
  before: before.length,
  layers: doc.nodes.length,
  downloads: downloads.length,
  zip: zip.length,
  entries: entries.length,
  byType: Object.fromEntries(
    ["png", "jpeg", "webp", "svg"].map((t) => [
      t,
      entries.filter((a) => a.type === t).length,
    ]),
  ),
});

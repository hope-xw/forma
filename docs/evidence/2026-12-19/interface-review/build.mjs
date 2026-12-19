import { readFileSync as read, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const d = fileURLToPath(new URL("./", import.meta.url));
const get = (f) => JSON.parse(read(d + f + ".json", "utf8"));
const groups = {
  geometry: "位置与布局",
  paint: "外观与颜色",
  special: "专用属性",
  prototype: "原型与变量",
  gestures: "裁切与锚点",
};
const cases = Object.keys(groups).flatMap((area) =>
  existsSync(d + area + "/cases.json")
    ? get(area + "/cases").map((r) => ({ ...r, area }))
    : [],
);
const notes = read(d + "notes.txt", "utf8")
  .trim()
  .split("\n");
const walk = get("walk");
const catalog = get("icons/catalog"),
  studies = get("icons/studies"),
  actions = get("exercise");
const key = (tab, x) => [tab, x.type, x.n].join("|");
const steps = new Map(actions.map((x, i) => [key(x.tab, x), i]));
const panels = walk.map(
  ({ id, label, action, expanded, errors, design, prototype }, i) => {
    if (errors.length || id !== get("rows")[i][0]) throw Error(id);
    const entries = Object.entries({ design, prototype }).flatMap(
      ([tab, controls]) =>
        controls.map((x) => {
          const index = steps.get(key(tab, x));
          if (!x.disabled && index === undefined)
            throw Error("未操作 " + id + " " + x.n);
          return x.disabled ? [tab, x.n] : index;
        }),
    );
    return { id, label, action, expanded, note: notes[i], entries };
  },
);
const photos = new Set(
  cases.filter((x) => x.shot).map((x) => x.area + "/" + x.shot),
);
for (const f of photos) if (!existsSync(d + f)) throw Error(f);
if (
  panels.length !== 52 ||
  notes.length !== 52 ||
  actions.some((x) => x.error) ||
  studies.some((s) => !catalog.some((c) => c.name === s.from))
)
  throw Error("记录不齐");
const obj = { catalog, cases, groups, studies, panels, actions };
if (
  steps.size !== actions.length ||
  !Object.keys(groups).every((g) => cases.some((r) => r.area === g))
)
  throw Error("重复操作或缺少记录");
writeFileSync(d + "data.js", "window.review = " + JSON.stringify(obj) + ";\n");
console.log({
  controls: actions.length,
  cases: cases.length,
  photos: photos.size,
  icons: catalog.length,
  summary: Object.fromEntries(
    Object.entries(Object.groupBy(cases, (r) => r.status)).map(([k, v]) => [
      k,
      v.length,
    ]),
  ),
});

/** 原创审阅样稿，16 × 16 基准。每项依次为语义键、旧图标、用途、线、辅助实面、参照线。 */
import { writeFileSync } from "node:fs";
const samples = [
  [
    "angle",
    "RotateCw",
    "旋转角度",
    "M13.5 12.5h-11l7.7-9.2M8 12.5a5.5 5.5 0 0 0-2-4.2",
    "M11 7.5a1 1 0 1 0 2 0 1 1 0 0 0-2 0",
  ],
  [
    "turn",
    "RotateCw",
    "顺时针转 90°",
    "M13.5 6A5.7 5.7 0 1 0 12 12M13.5 2.5V6H10",
  ],
  [
    "radius",
    "Radius",
    "圆角半径",
    "M2 3.5h4.5a6 6 0 0 1 6 6V14",
    "M5.25 9.5a1.25 1.25 0 1 0 2.5 0 1.25 1.25 0 1 0-2.5 0",
  ],
  [
    "corners",
    "Scan",
    "独立圆角",
    "M2 6V4a2 2 0 0 1 2-2h2m4 0h2a2 2 0 0 1 2 2v2m0 4v2a2 2 0 0 1-2 2h-2m-4 0H4a2 2 0 0 1-2-2v-2",
    "M6.75 8a1.25 1.25 0 1 0 2.5 0 1.25 1.25 0 1 0-2.5 0",
  ],
  ["padding", "Scan", "独立内边距", "M2 2h12v12H2ZM5.5 5.5h5v5h-5Z"],
  [
    "sides",
    "Scan",
    "四边描边",
    "M4.5 2h7M2 4.5v7M14 4.5v7M4.5 14h7",
    "M4 1.25h8v2.5H4Z",
  ],
  [
    "opacity",
    "Blend",
    "不透明度",
    "M2 8a6 6 0 1 0 12 0A6 6 0 1 0 2 8Z",
    "M8 2a6 6 0 0 0 0 12Z",
  ],
  [
    "mask",
    "Blend",
    "用作蒙版",
    "M1.75 1.75h9v9h-9Z",
    "M10.75 5a5.75 5.75 0 0 0-5.75 5.75h5.75Z",
    "M5 10.75a5 5 0 1 0 5.75-5.75",
  ],
  [
    "width",
    "ScanLine",
    "描边宽度",
    "M2 2h12M2 14h12M5.8 6.4 8 4.3l2.2 2.1M8 4.3v7.4m-2.2-2.1L8 11.7l2.2-2.1",
  ],
  [
    "variable",
    "Variable",
    "绑定变量",
    "M8 1.5 13.7 4.7v6.6L8 14.5l-5.7-3.2V4.7Z",
    "M6.25 8a1.75 1.75 0 1 0 3.5 0 1.75 1.75 0 0 0-3.5 0",
  ],
  [
    "style",
    "LayoutGrid",
    "样式库",
    "M2 2h8v8H2ZM13.5 5.5v8h-8",
    "M2 10a8 8 0 0 1 8-8v8Z",
  ],
  [
    "assist",
    "Sparkles",
    "智能辅助",
    "M8 1.8Q8 8 14.2 8 8 8 8 14.2 8 8 1.8 8 8 8 8 1.8Z",
  ],
  ["free", "Move", "自由布局", "M1.8 1.8h5.5v5.5H1.8Zm7 7h5.4v5.4H8.8Z"],
  ["row", "ArrowRight", "水平布局", "M1.8 3.2h4.3v9.6H1.8Zm8.1 0h4.3v9.6H9.9Z"],
  [
    "column",
    "ArrowDown",
    "垂直布局",
    "M3.2 1.8h9.6v4.3H3.2Zm0 8.1h9.6v4.3H3.2Z",
  ],
  ["grid", "Grid2X2", "网格布局", "M2 2h12v12H2ZM8 2v12M2 8h12"],
  ["gap", "Space", "对象间距", "M2 3v10M14 3v10M5 8h6M5 6v4M11 6v4"],
  [
    "absolute",
    "Crosshair",
    "绝对定位",
    "M2 9V2h7m-3 4h7.5v7.5H6Z",
    "M.8 2a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0-2.4 0",
  ],
  ["tidy", "Grid2X2", "智能整理", "M2 2h4v4H2Zm0 8h4v4H2ZM9 4h5m-5 8h5"],
  ["flatten", "Grid2X2", "拼合", "M2 2h8v4h4v8H6v-4H2Z"],
  [
    "combine",
    "Boolean/union",
    "并集",
    "",
    "M2 2h8v4h4v8H6v-4H2Z",
    "M2 2h8v8H2ZM6 6h8v8H6Z",
  ],
  [
    "subtract",
    "Boolean/subtract",
    "减去顶层",
    "",
    "M2 2h8v4H6v4H2Z",
    "M2 2h8v8H2ZM6 6h8v8H6Z",
  ],
  [
    "intersect",
    "Boolean/intersect",
    "交集",
    "",
    "M6 6h4v4H6Z",
    "M2 2h8v8H2ZM6 6h8v8H6Z",
  ],
  [
    "exclude",
    "Boolean/exclude",
    "排除重叠",
    "",
    "M2 2h8v4H6v4H2ZM10 6h4v8H6v-4h4Z",
    "M2 2h8v8H2ZM6 6h8v8H6Z",
  ],
  [
    "anchor",
    "GitCommitHorizontal",
    "平滑锚点",
    "M6 6h4v4H6ZM2 8h4m4 0h4",
    "M.9 8a1.1 1.1 0 1 0 2.2 0 1.1 1.1 0 0 0-2.2 0M12.9 8a1.1 1.1 0 1 0 2.2 0 1.1 1.1 0 0 0-2.2 0",
    "M2 14a6 6 0 0 1 4-6m4 0a6 6 0 0 1 4 6",
  ],
  [
    "path",
    "GitBranch",
    "分岔连线",
    "M2.5 13.5V9a6 6 0 0 1 6-6H13M2.5 13.5a5 5 0 0 1 5-5H11",
    "M11.6 3a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 0 0-2.8 0M9.6 8.5a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 0 0-2.8 0",
  ],
  [
    "locate",
    "Play",
    "定位画板",
    "M3 6.3V3h3.3m3.4 0H13v3.3m0 3.4V13H9.7m-3.4 0H3V9.7",
    "M6.3 8a1.7 1.7 0 1 0 3.4 0 1.7 1.7 0 1 0-3.4 0",
  ],
  ["preview", "Play", "播放原型", "M4 2.3 13.5 8 4 13.7Z"],
  ["stop", "Square", "停止生成", "", "M3 3h10v10H3Z"],
  [
    "master",
    "ArrowUpRight",
    "定位主组件",
    "M6 4.2 10.8 9 6 13.8 1.2 9ZM10.5 2H14v3.5M9.8 6.2 14 2",
  ],
  [
    "unlink",
    "Unlink",
    "分离实例",
    "M5.5 1.5 9 5 5.5 8.5 2 5ZM10.5 7.5 14 11l-3.5 3.5L7 11Z",
  ],
  [
    "export",
    "ArrowUpRight",
    "导出",
    "M8 10V1.8M4.7 5.1 8 1.8l3.3 3.3M2 9.5v4h12v-4",
  ],
  ["locked", "Lock", "锁定图层", "M5 7V5a3 3 0 0 1 6 0v2", "M3 7h10v7H3Z"],
  ["open", "Unlock", "解锁图层", "M5 7V5a3 3 0 0 1 6 0M3 7h10v7H3Z"],
  [
    "flipx",
    "FlipHorizontal2",
    "水平翻转",
    "M8 2v2m0 3v2m0 3v2M5 4 1.5 11H5Zm6 0 3.5 7H11Z",
  ],
  [
    "flipy",
    "FlipVertical2",
    "垂直翻转",
    "M2 8h2m3 0h2m3 0h2M4 5 11 1.5V5Zm0 6 7 3.5V11Z",
  ],
];
const out = samples.map(([id, from, label, stroke, solid, ghost]) => {
  const src = (mode) =>
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' +
    (ghost
      ? '<path d="' + ghost + '" opacity=".48" stroke-width="1.1"/>'
      : "") +
    (stroke ? '<path d="' + stroke + '"/>' : "") +
    (solid
      ? '<path d="' +
        solid +
        '" ' +
        (mode === "line"
          ? 'stroke-width="1.2"'
          : 'fill="currentColor" stroke="none"') +
        "/>"
      : "") +
    "</svg>";
  return { id, from, label, svg: src("mix"), outline: src("line") };
});
writeFileSync(
  new URL("./studies.json", import.meta.url),
  JSON.stringify(out, null, 2) + "\n",
);
writeFileSync(
  new URL("./studies.svg", import.meta.url),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" width="600" height="600">\n' +
    out
      .map(
        ({ id, label, svg }, i) =>
          '<g id="' +
          id +
          '" transform="translate(' +
          (34 + (i % 6) * 100) +
          " " +
          (34 + Math.floor(i / 6) * 100) +
          ') scale(2)"><title>' +
          label +
          "</title>" +
          svg
            .replace(/<svg [^>]*?fill=/, "<g fill=")
            .replace("</svg>", "</g>") +
          "</g>",
      )
      .join("\n") +
    "\n</svg>\n",
);

// 为评审导出可单独拖入设计工具的 16 px 草图。
import { zipSync, strToU8 } from "fflate";
const files = Object.fromEntries(
  out.map((x) => [x.id + ".svg", strToU8(x.svg)]),
);
files["index.txt"] = strToU8(
  "Forma UI · 2026-12-19 · 设计草稿 · 16 px\n" +
    out.map((x) => x.id + ".svg    " + x.label + "    " + x.from).join("\n") +
    "\n",
);
writeFileSync(
  new URL("./forma-studies.zip", import.meta.url),
  zipSync(files, { mtime: new Date(2026, 11, 19) }),
);

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
const dir = fileURLToPath(new URL("./", import.meta.url));
const history = process.env.REVIEW_DIR || path.join(dir, "../interface-review");
const read = (p) => JSON.parse(fs.readFileSync(path.join(dir, p)));
const save = (p, content) => fs.writeFileSync(path.join(dir, p), content);
const old = JSON.parse(
  fs.readFileSync(path.join(history, "icons/catalog.json")),
);
const registry = read("icons/registry.json"),
  inline = read("icons/inline.json");
const visits = Object.fromEntries(
  Object.keys({ ...registry.icons, ...inline }).map((k) => [
    k,
    { visible: [], click: [] },
  ]),
);
for (const folder of (process.env.AUDIT_DIRS || "")
  .split(",")
  .filter(Boolean)) {
  for (const f of fs
    .readdirSync(folder)
    .filter((f) => f.endsWith(".json"))
    .sort()) {
    for (const line of JSON.parse(fs.readFileSync(path.join(folder, f)))) {
      const [kind, zone, k] = line.split("/");
      const trace = visits[k]?.[kind];
      if (!trace) continue;
      const event = f.replace(".json", "") + "/" + zone;
      if (!trace.includes(event)) trace.push(event);
    }
  }
}
if (process.env.AUDIT_DIRS)
  save("icons/events.json", JSON.stringify(visits, null, 2) + "\n");
const events = read("icons/events.json");
const labels = Object.fromEntries(old.map((x) => [x.name, x.zh]));
Object.assign(labels, {
  AbsolutePosition: "绝对定位",
  Angle: "旋转角度",
  BackdropBlur: "背景模糊",
  BranchPath: "分岔路径",
  ColumnLayout: "纵向布局",
  ControlButton: "按钮",
  ControlCheckbox: "复选框",
  ControlInput: "文本框",
  ControlProgress: "进度条",
  ControlSegmented: "分段选择",
  ControlSlider: "滑块",
  ControlStepper: "步进器",
  Corners: "独立圆角",
  DetachInstance: "分离实例",
  DevReady: "待开发",
  EffectStyle: "效果样式",
  Exclude: "排除重叠",
  ExportProject: "导出 React 项目",
  Flatten: "拼合路径",
  FreeLayout: "自由布局",
  Intersect: "交集",
  LayerBlur: "图层模糊",
  LinkEndpoints: "连接端点",
  MainComponent: "定位主组件",
  Mask: "蒙版",
  MatchColor: "定位同色图层",
  MoveDown: "下移",
  MoveUp: "上移",
  Opacity: "不透明度",
  OutlinePath: "轮廓化",
  PaddingSides: "独立内边距",
  PreviewImage: "预览导出图",
  ProgressDot: "绘制中",
  ReleaseMask: "解除蒙版",
  RemoveVariant: "移出变体集",
  RowLayout: "横向布局",
  SelectionSet: "组件集",
  SmoothAnchor: "平滑或尖角",
  SpaceX: "水平两端对齐",
  SpaceY: "垂直两端对齐",
  Stop: "停止生成",
  StrokeSides: "独立边描边",
  StrokeWidth: "描边粗细",
  StyleSwatch: "复用样式",
  Subtract: "减去顶层",
  TextLeading: "行高",
  TextSpacing: "字距",
  Tidy: "智能整理",
  ToggleLeft: "开关或布尔变量",
  TurnClockwise: "顺时针旋转",
  Union: "并集",
  Component: "主组件",
  Diamond: "组件实例 / 默认模式",
  Variable: "变量",
  Sparkles: "AI 操作",
  Play: "播放",
  Grid2X2: "网格布局",
  Space: "间距",
  LocateFixed: "定位目标",
  Radius: "圆角半径",
  Lock: "锁定",
  Unlock: "未锁定",
  ArrowUpRight: "引用或打开样例",
  Plus: "添加",
  X: "关闭",
  Eye: "可见",
  EyeOff: "已隐藏",
});
const scrubs = Object.fromEntries(read("scrub.json").map((x) => [x.name, x]));
const iconRows = Object.values({ ...registry.icons, ...inline }).map((x) => {
  const event = events[x.name],
    scrub = scrubs[x.name];
  let refs = x.refs || [];
  if (!refs.length) {
    const file = x.name.startsWith("strokeAlign")
      ? "Inspector"
      : "VectorInspector";
    const lines = fs
      .readFileSync("src/editor/" + file + ".tsx", "utf8")
      .split("\n");
    refs = [
      {
        file: "src/editor/" + file + ".tsx",
        line: lines.findIndex((t) => t.includes("data-ui-icon=")) + 1,
        tip: x.zh,
        kind: "线型示意",
      },
    ];
  }
  return {
    ...x,
    refs,
    zh: x.zh || labels[x.name],
    event,
    scrub,
    source:
      x.name in inline
        ? "线型示意"
        : x.svg.includes("0 0 16 16")
          ? "Forma"
          : "通用轮廓",
    mode: scrub
      ? "拖动"
      : event.click.length
        ? "点击"
        : event.visible.length
          ? "展示"
          : "未见",
  };
});
const roleMap = {
  AlignHorizontalSpaceAround: "AlignHorizontalSpaceAround SpaceX",
  AlignVerticalSpaceAround: "AlignVerticalSpaceAround SpaceY",
  ArrowDown: "ColumnLayout MoveDown",
  ArrowRight: "ArrowRight RowLayout",
  ArrowUp: "ArrowUp MoveUp",
  ArrowUpRight: "ArrowUpRight MainComponent ExportProject",
  Baseline: "字段保留「字体」文字",
  BetweenHorizontalStart: "保留「内边距」文字与 PaddingSides 操作",
  Blend: "Mask ReleaseMask Opacity",
  Code2: "Code2 DevReady",
  CornerUpLeft: "LinkEndpoints",
  Crosshair: "AbsolutePosition MatchColor",
  Droplets: "LayerBlur",
  GitBranch: "BranchPath",
  GitCommitHorizontal: "SmoothAnchor",
  Grid2X2: "Grid2X2 Tidy Flatten",
  Home: "House",
  Image: "Image PreviewImage",
  LayoutGrid: "LayoutGrid StyleSwatch SelectionSet",
  Loader2: "LoaderCircle",
  MoreHorizontal: "Ellipsis",
  Move: "FreeLayout",
  MoveHorizontal: "TextSpacing",
  MoveVertical: "TextLeading",
  RotateCw: "Angle TurnClockwise",
  Scan: "Corners PaddingSides StrokeSides",
  ScanLine: "ScanLine StrokeWidth",
  Shapes: "Shapes OutlinePath",
  Square: "Square Stop ControlButton",
  Unlink: "Unlink RemoveVariant DetachInstance",
  Layers: "Layers BackdropBlur EffectStyle",
  Sparkles: "Sparkles EffectStyle DevReady",
  Component: "Component SelectionSet Diamond",
  Columns3: "Columns3 RowLayout",
  Rows3: "Rows3 ColumnLayout",
  "Text/×": "关闭用 X，倍率保留 ×",
  "Text/+": "Plus",
  "Text/−": "Minus",
  "Text/◇": "Diamond",
  "Text/◉": "Palette",
  "Text/◑": "ToggleLeft",
  "Text/↗": "ArrowUpRight",
  "Text/○": "Circle",
  "Text/●": "ProgressDot",
  "Text/!": "AlertCircle",
  "Text/✓": "Check",
  "Text/✕": "X",
  "Text/★": "原生下拉框用「推荐」文字",
  "Text/›": "主题折叠箭头",
  "Diagram/constraints": "六个独立响应区，共用键盘和提示规则",
  "Diagram/wireArrow": "保留连线方向和弱化态",
  "CSS/configured": "状态在模型入口与提示说明，标题区去除绿点",
};
const convert = (x) => {
  if (roleMap[x.name]) return roleMap[x.name];
  if (x.name in registry.icons) return x.name;
  const [prefix, kind] = x.name.split("/");
  if (prefix === "Boolean") return kind[0].toUpperCase() + kind.slice(1);
  if (["Join", "Cap", "Stroke"].includes(prefix))
    return (
      { Join: "lineJoin", Cap: "lineCap", Stroke: "strokeAlign" }[prefix] +
      "-" +
      kind
    );
  return (
    {
      Brand: "品牌母版原样保留",
      CSS: "保留随状态变化的示意",
      Text: "保留有含义的文字前缀或大小写",
      Chevron: "12 px 独立箭头路径",
    }[prefix] || "复用既有表达"
  );
};
const mapping = old.map((x) => ({
  name: x.name,
  zh: x.zh,
  source: x.source,
  to: convert(x),
}));
save("icons/migration.json", JSON.stringify(mapping, null, 2) + "\n");
const walk = read("walk.json"),
  items = read("exercise.json");
const index = new Map(items.map((x, i) => [[x.tab, x.type, x.n].join("|"), i]));
const panels = walk.map(({ id, label, expanded, action, errors, ...tabs }) => {
  const available = new Set(),
    disabled = [];
  for (const tab of ["design", "prototype"])
    for (const c of tabs[tab]) {
      if (c.disabled) disabled.push([tab, c.n]);
      else {
        const pos = index.get([tab, c.type, c.n].join("|"));
        if (pos == null) throw Error("未实操 " + c.n);
        available.add(pos);
      }
    }
  return {
    id,
    label,
    expanded,
    action,
    errors,
    available: [...available],
    disabled,
  };
});
const model = { walk: panels, icons: iconRows, items, mapping };
save(
  "data.js",
  "window.audit=" + JSON.stringify(model).replaceAll("<", "\\u003c") + ";\n",
);
console.log(
  "symbols",
  iconRows.length,
  "modes",
  Object.fromEntries(
    ["点击", "拖动", "展示", "未见"].map((mode) => [
      mode,
      iconRows.filter((x) => x.mode === mode).length,
    ]),
  ),
  "old",
  mapping.length,
  "actions",
  items.length,
);

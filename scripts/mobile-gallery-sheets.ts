import { mediaGradient } from "../src/design-system/mobile-media";
import assert from "node:assert/strict";
import { mobileLibrary } from "../src/design-system/mobile";
import {
  mobileThemes,
  mobileTypography,
  type Appearance,
} from "../src/design-system/mobile-foundations";
import { MobilePage } from "../src/design-system/mobile-page";
import { transact } from "../src/domain/commands";
import { createStarter } from "../src/domain/seed";

// Group related pieces at their authored size. Each row fits one 1,600 pt board.
const groups = [
  [
    "iOS · 导航与通信",
    "ios-large-title ios-search-bar ios-primary-action",
    "ios-mail-row ios-mail-tools ios-swipe-actions",
    "ios-contact-header ios-message ios-attachment ios-composer",
  ],
  [
    "iOS · 日程与健康",
    "ios-week ios-agenda ios-calendar-bar",
    "ios-sheet-title ios-form-field ios-date-row",
    "ios-option-row ios-reminder ios-smart-list ios-new-item",
    "ios-metric ios-trend ios-health-tabs",
  ],
  [
    "iOS · 账号与系统",
    "ios-feature ios-permission ios-plan",
    "ios-account ios-code ios-number-pad",
    "ios-banner ios-island ios-live",
    "ios-lock-widget ios-lock-notice ios-lock-controls",
  ],
  [
    "iPadOS · 分栏与文件",
    "ipad-status",
    "ipad-toolbar ipad-file",
    "ipad-path ipad-dock",
    "ipad-sidebar ipad-inspector",
    "ipad-reader-bar ipad-sender",
    "ipad-attachment ipad-note",
  ],
  [
    "iPadOS · 工具与设置",
    "ipad-markup ipad-shortcuts ipad-multitask",
    "ipad-month ipad-calendar-view ipad-event ipad-view-menu",
    "ipad-setting ipad-appearance ipad-brightness",
  ],
  [
    "通用 · 输入与操作",
    "button icon-button toggle checkbox",
    "segmented text-field search",
    "slider stepper progress popup-button",
    "color-picker date-picker time-picker",
  ],
  [
    "通用 · 导航与反馈",
    "navigation tab-bar toolbar",
    "page-control status-bar home-indicator",
    "sidebar card widget",
    "list-row notification",
    "empty-state authentication",
  ],
  [
    "通用 · 浮层与键盘",
    "alert action-sheet popover",
    "menu context-menu keyboard",
    "activity-view sheet",
  ],
  [
    "平板 · 窗口与媒体",
    "menu-bar app-tile",
    "window media-focus",
    "media-album media-feature",
    "media-navigation media-track",
    "media-player",
  ],
  [
    "主屏幕与月历",
    "ios-screen-status ios-month-header",
    "ios-date-button ios-month-tools ios-round-action ios-home-search",
    "ios-home-folder ios-app-icon ios-app-badge ios-home-dock",
    "ipad-agenda-widget ipad-home-dock",
  ],
];
const lookup = new Map(mobileLibrary.components.map((c) => [c.id, c]));
const width = 1600,
  inner = 1488,
  gap = 24;
function heading(b: MobilePage, title: string, detail: string) {
  const dark = b.appearance === "Dark";
  const mode = dark ? "深色" : "浅色";
  b.root.name = title + " · " + mode;
  b.root.style.radius = 24;
  b.label("brand", "Forma Mobile", 56, 52, 420, 22, 650, "accent");
  b.label("section", title, 56, 113, 1120, 46, 700);
  b.label("detail", detail, 56, 171, 1376, 19, 400, "secondaryLabel");
  b.panel("mode", 1400, 47, 144, 52, 26, "tint");
  b.disc("dot", 1424, 63, 20, "accent");
  b.label("label", mode, 1460, 73, 76, 20, 600, "accent");
}

function foundations(mode: Appearance) {
  const rows = Math.ceil(Object.keys(mobileThemes[mode]).length / 4);
  const typeTop = 318 + rows * 100;
  const b = new MobilePage(mode, "设计规范", width, typeTop + 512);
  const t = b.theme;
  const roles = Object.keys(t) as (keyof typeof t)[];
  heading(
    b,
    "颜色与字体",
    `Mobile Appearance  ·  ${roles.length} 个语义色  /  ${mobileTypography.length} 级字体`,
  );
  b.label("colors", "语义色", 56, 238, 500, 24, 650);
  roles.forEach((role, i) => {
    const x = 56 + (i % 4) * 378,
      y = 272 + Math.floor(i / 4) * 100;
    b.panel("token-" + i, x, y, 354, 84, 18, "canvas");
    const chip = b.box("color-" + i, x + 14, y + 14, 56, 56, {
      fill: t[role],
      stroke: t.border,
      strokeWidth: 1,
      radius: 14,
    });
    chip.variableBindings = { fill: "mobile-color-" + role };
    chip.name = "Mobile/" + role;
    b.label("role-" + i, role, x + 88, y + 28, 243, 18, 600);
    b.label(
      "value-" + i,
      t[role].toUpperCase(),
      x + 88,
      y + 56,
      243,
      15,
      450,
      "secondaryLabel",
    );
  });
  b.label("type", "字体层级", 56, typeTop, 380, 24, 650);
  b.label(
    "spec",
    "字号   /   行高   /   字重",
    1024,
    typeTop,
    520,
    16,
    500,
    "secondaryLabel",
    "right",
  );
  mobileTypography.forEach(({ name, size, lineHeight, weight }, i) => {
    const y = typeTop + 72 + i * 60;
    b.separator(y - 30, 56, inner);
    b.label("type-" + i, name, 56, y, 240, 17, 500, "secondaryLabel");
    b.text(
      "example-" + i,
      "沿着湖岸出发    Explore the lake",
      324,
      y - Math.floor(lineHeight / 2),
      832,
      size,
      { height: lineHeight + 4, lineHeight, fontWeight: weight },
    );
    b.label(
      "values-" + i,
      [size, lineHeight, weight].join("    /    "),
      1196,
      y,
      348,
      17,
      500,
      "secondaryLabel",
      "right",
    );
  });
  return b;
}

// Native art behind transparent specimens makes the material readable at rest.
// The backdrop is a sibling so a copied component never brings it along.
function backdrop(
  b: MobilePage,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const dark = b.appearance === "Dark";
  const panel = b.panel(id + "-background", x + 10, y + 52, w - 20, h - 62, 14);
  panel.name = "材质背景 · " + id;
  panel.style.clipContent = true;
  panel.style.gradient = mediaGradient(
    dark
      ? ["#1a1753", "#2647a7", "#387aba", "#382f7a"]
      : ["#417ee9", "#7ee6f9", "#86cffe", "#5759d2"],
    134,
  );
  const ribbon = b.add(
    "vector",
    id + "-ribbon",
    panel.id,
    {
      width: w - 20,
      height: h - 62,
      gradient: mediaGradient(
        dark
          ? ["#211843", "#1b2d79", "#8346b5", "#ff848c"]
          : ["#3e70e1", "#bfa9ff", "#ffbfa6", "#ffe3ca"],
        131,
      ),
    },
    "流光",
  );
  ribbon.vector = {
    width: 320,
    height: 180,
    stretch: true,
    fillFromStyle: true,
    paths: [
      {
        d: "M0 113 C132 236 206 6 320 0 V180 H0 Z",
        fill: true,
        strokeWidth: 0,
      },
    ],
  };
}

function sheet(mode: Appearance, [title, ...rows]: string[]) {
  const b = new MobilePage(mode, title, width, 1);
  const components = rows.flatMap((row) =>
    row.split(" ").map((id) => lookup.get(id)!),
  );
  const variants = components.flatMap((c) => c.variants).length;
  heading(
    b,
    title,
    components.length +
      " 类组件  /  " +
      variants +
      " 个明暗变体    ·    选中实例可在右侧切换变体或修改属性",
  );
  let y = 222;
  for (const row of rows) {
    const items = row.split(" ").map((id) => {
      const c = lookup.get(id)!;
      const options = c.variants.filter(
        (v) => v.properties.Appearance === mode,
      );
      const variant =
        options.find((v) => v.properties.Material === "Glass") ?? options[0];
      const { width: w, height: h } = variant.nodes[0].style;
      const glass = variant.nodes.some((n) => n.style.liquidGlass?.visible);
      return {
        id,
        glass,
        properties: variant.properties,
        name: c.name.replace(/^音乐 · /, "").split(" ")[0],
        w,
        h,
        min: Math.max(238, w + 40),
      };
    });
    const available = inner - (items.length - 1) * gap;
    const equal = items.every((item) => item.min <= available / items.length);
    const rest = available - items.reduce((n, i) => n + i.min, 0);
    assert.ok(rest >= 0, "row wider than artboard: " + row);
    let x = 56;
    const height = Math.max(76, ...items.map((i) => i.h)) + 100;
    items.forEach(({ id, name, min, w, h, glass, properties }, index) => {
      const cell =
        index === items.length - 1
          ? width - 56 - x
          : Math.floor(
              equal ? available / items.length : min + rest / items.length,
            );
      b.panel(id + "-surface", x, y, cell, height, 20, "canvas").name =
        name + " · 展示区";
      b.label(id + "-name", name, x + 20, y + 32, cell - 134, 18, 600);
      b.label(
        id + "-size",
        w + " × " + h,
        x + cell - 114,
        y + 32,
        94,
        14,
        500,
        "secondaryLabel",
        "right",
      );
      if (glass) backdrop(b, id, x, y, cell, height);
      b.place(
        id,
        x + Math.floor((cell - w) / 2),
        y + Math.floor((height - h) / 2) + 18,
        properties,
      );
      x += cell + gap;
    });
    y += height + gap;
  }
  b.root.style.height = y - gap + 56;
  return b;
}

function place(b: MobilePage) {
  const doc = { ...createStarter(), nodes: [] };
  const { operations } = b.assemble(doc, {
    x: b.appearance === "Light" ? 0 : width + 96,
    y: 0,
  });
  return transact(doc, { baseRevision: doc.revision, operations }).nodes;
}
export function gallerySheets(start: number) {
  assert.deepEqual(
    groups
      .flatMap(([, ...rows]) => rows.flatMap((row) => row.split(" ")))
      .sort(),
    [...lookup.keys()].sort(),
  );
  return [["颜色与字体"], ...groups].map((group, i) => ({
    id: "guide-" + i,
    name:
      String(start + i).padStart(2, "0") +
      "  " +
      (i ? "组件 · " : "规范 · ") +
      group[0],
    nodes: (["Light", "Dark"] as const).flatMap((mode) =>
      place(i ? sheet(mode, group) : foundations(mode)),
    ),
  }));
}

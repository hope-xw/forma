import { component } from "./mobile-detail";

const category = "iPadOS · 设置";
export const tabletSettingsDefinitions = [
  component(
    "ipad-setting",
    "设置导航行 Settings Row",
    category,
    "iPad 设置侧边栏，彩色图标与当前行",
    300,
    48,
    {
      Item: [
        "Display",
        "Network",
        "Privacy",
        "Notifications",
        "General",
        "Focus",
      ],
      State: ["Default", "Selected"],
    },
    (b, p, t) => {
      const active = p.State === "Selected",
        i = [
          "Display",
          "Network",
          "Privacy",
          "Notifications",
          "General",
          "Focus",
        ].indexOf(p.Item);
      Object.assign(b.root.style, {
        radius: 12,
        fill: t.tint,
        fillOpacity: active ? 1 : 0,
      });
      b.box("badge", 10, 8, 32, 32, {
        fill: [
          t.accent,
          t.indigo,
          t.teal,
          t.danger,
          t.secondaryLabel,
          t.indigo,
        ][i],
        radius: 8,
      });
      b.icon(
        "icon",
        (["sun", "wifi", "lock", "bell", "settings", "moon"] as const)[i],
        16,
        14,
        20,
        t.onAccent,
      );
      b.label(
        "title",
        ["显示与亮度", "无线局域网", "隐私与安全", "通知", "通用", "专注模式"][
          i
        ],
        54,
        24,
        226,
        16,
        active ? 600 : 400,
        active ? "accent" : "text",
      );
    },
  ),
  component(
    "ipad-appearance",
    "外观预览 Appearance Tile",
    category,
    "iPad 浅色、深色界面缩略图与选中样式",
    242,
    152,
    { Scheme: ["Light", "Dark"], State: ["Selected", "Default"] },
    (b, p, t) => {
      const active = p.State === "Selected",
        light = p.Scheme === "Light";
      b.box("screen", 28, 8, 186, 105, {
        radius: 11,
        fill: light ? "#deeaff" : "#151930",
        stroke: t.border,
        strokeWidth: 1,
      });
      b.box("side", 34, 14, 51, 93, {
        radius: 6,
        fill: light ? "#f7faff" : "#292d4a",
      });
      b.box("detail", 90, 14, 118, 93, {
        radius: 6,
        fill: light ? "#fefefe" : "#343958",
      });
      b.box("choice", 38, 32, 43, 11, { radius: 4, fill: "#4580ed" });
      for (let i = 0; i < 4; i++)
        b.box("item-" + i, 99, 29 + i * 18, i === 3 ? 58 : 93, 6, {
          radius: 3,
          fill: light ? "#ced7e7" : "#737b9f",
        });
      b.disc("radio", 88, 125, 20, active ? "accent" : "muted");
      if (active) b.icon("tick", "check", 90, 127, 16, t.onAccent);
      else b.disc("empty", 90, 127, 16, "surface");
      b.label("title", light ? "浅色" : "深色", 116, 135, 98, 15, 500);
    },
  ),
  component(
    "ipad-brightness",
    "亮度滑块 Brightness",
    category,
    "iPad 可拖动亮度条，低、中、高与禁用态",
    514,
    36,
    { Value: ["50", "25", "75"], State: ["Default", "Disabled"] },
    (b, p, t) => {
      const value = Number(p.Value),
        x = (514 * value) / 100;
      b.root.style.fillOpacity = 0;
      if (p.State === "Disabled") b.root.style.opacity = 0.42;
      b.box("track", 0, 15, 514, 6, { fill: t.secondary, radius: 3 });
      b.box("fill", 0, 15, x, 6, { fill: t.accent, radius: 3 });
      b.box("thumb", x - 14, 4, 28, 28, {
        fill: "#ffffff",
        radius: 14,
        stroke: t.border,
        strokeWidth: 1,
        shadows: [
          {
            x: 0,
            y: 2,
            blur: 7,
            spread: 0,
            color: "#000000",
            opacity: 0.15,
            inset: false,
          },
        ],
      });
      b.control("slider", value, p.State === "Disabled");
      Object.assign(b.root.control!, { min: 0, max: 100, step: 1 });
    },
  ),
  component(
    "ipad-view-menu",
    "视图弹出菜单 View Popover",
    "iPadOS · 工具",
    "iPad 文件视图密度和排序，顶部锚点",
    280,
    254,
    { View: ["Grid", "List"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      const panel = b.panel("menu", 0, 10, 280, 244, 20);
      Object.assign(panel.style, {
        stroke: t.border,
        strokeWidth: 1,
        backdropBlur: 20,
        fillOpacity: 0.93,
      });
      b.box("anchor", 205, 4, 14, 14, { fill: t.surface, rotation: 45 });
      b.label("title", "显示方式", 18, 37, 244, 14, 500, "secondaryLabel");
      ["图标", "列表", "按名称排序", "按修改日期排序"].forEach((text, i) => {
        const y = 76 + i * 46;
        if (i === 2) b.separator(y - 23, 12, 256);
        b.icon(
          "option-" + i,
          (["grid", "list", "document", "clock"] as const)[i],
          18,
          y - 10,
          20,
          t.accent,
        );
        b.label("label-" + i, text, 50, y, 180, 16);
        if (i === (p.View === "Grid" ? 0 : 1) || i === 2)
          b.icon("check-" + i, "check", 238, y - 10, 20, t.accent);
      });
    },
  ),
  component(
    "ipad-multitask",
    "多任务菜单 Multitasking",
    "iPadOS · 工具",
    "iPad 全屏、分屏与浮动窗口模式",
    318,
    102,
    { Mode: ["Split", "Full", "Floating"] },
    (b, p, t) => {
      b.glass();
      b.root.style.radius = 22;
      const selected = ["Full", "Split", "Floating"].indexOf(p.Mode);
      b.box("selection", 9 + selected * 100, 9, 100, 84, {
        radius: 14,
        fill: t.tint,
      });
      ["全屏", "分屏", "浮动"].forEach((title, i) => {
        const x = 35 + i * 100;
        b.box("window-" + i, x, 23, 48, 34, {
          radius: 6,
          fillOpacity: 0,
          stroke: i === selected ? t.accent : t.secondaryLabel,
          strokeWidth: 2,
        });
        b.box("area-" + i, x + (i === 2 ? 24 : 4), 27, i === 0 ? 40 : 19, 26, {
          radius: 3,
          fill: i === selected ? t.accent : t.muted,
        });
        if (i === 1)
          b.box("right", x + 25, 27, 19, 26, { radius: 3, fill: t.border });
        b.label(
          "label-" + i,
          title,
          9 + i * 100,
          75,
          100,
          13,
          500,
          i === selected ? "accent" : "text",
          "center",
        );
      });
    },
  ),
];

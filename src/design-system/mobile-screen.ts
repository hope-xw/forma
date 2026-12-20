import type { NodeStyle } from "../domain/document";
import { component, type DetailBuilder } from "./mobile-detail";
import type { MobileTheme } from "./mobile-foundations";

export const systemFont =
  '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, "PingFang SC", sans-serif';

// The content of these surfaces provides its own contrast. Keep the original
// colour of the wallpaper at the centre, even behind large groups of icons.
export function screenGlass(
  theme: MobileTheme,
  radius: number,
  kind: "control" | "folder" | "dock" | "search",
): Partial<NodeStyle> {
  const control = kind === "control";
  const dock = kind === "dock";
  return {
    fill: control ? theme.chrome : theme.paper,
    fillOpacity: control ? 0.88 : 0.56,
    backdropBlur: control ? 22 : dock ? 37 : 24,
    backdropSaturation: control ? 0.85 : dock ? 1.02 : 0.9,
    radius,
    liquidGlass: {
      visible: true,
      transmission: control ? 69 : dock ? 86 : kind === "folder" ? 87 : 80,
      refraction: control ? 57 : dock ? 96 : 71,
      highlight: control ? 76 : dock ? 98 : 90,
    },
    ...(kind === "folder" || dock
      ? {
          clipContent: true,
          cornerCurve: "continuous",
          cornerSmoothing: 0.65,
          cornerSmoothingModel: "figma",
        }
      : {
          shadows: [
            {
              x: 0,
              y: control ? 3 : 2,
              blur: control ? 11 : 8,
              spread: -2,
              color: "#11131a",
              opacity: control ? 0.04 : 0.025,
              inset: false,
            },
          ],
        }),
  };
}

const calendar = "iOS · 月历";
function ink(
  b: DetailBuilder,
  key: string,
  d: string,
  x: number,
  y: number,
  size: number,
  stroke = 1.9,
  parent = "root",
) {
  const n = b.add("vector", key, parent, {
    x,
    y,
    width: size,
    height: size,
    color: b.theme.ink,
  });
  n.vector = {
    width: 24,
    height: 24,
    paths: [{ d, fill: false, strokeWidth: stroke }],
  };
  return n;
}

export const screenDefinitions = [
  component(
    "ios-screen-status",
    "通信状态栏 Screen Status",
    "iOS · 系统",
    "时间、静音、移动网络与电量，可切换壁纸上的浅色文字",
    393,
    52,
    { Style: ["Default", "Wallpaper"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      const floating = p.Style === "Wallpaper";
      const color = floating ? t.whiteInk : t.ink;
      const style = { fontFamily: systemFont, color, fontWeight: 650 };
      b.text("time", "11:10", 34, 19, 51, 16, {
        ...style,
        height: 20,
        lineHeight: 20,
        textAlign: "right",
        letterSpacing: -0.4,
      });
      const muted = ink(
        b,
        "mute",
        "M2 2L22 22 M5 6Q2 11 3 14L1 17H15Z M8 3Q11 1 14 3T19 10L20 15 M9 20Q12 23 15 20",
        89,
        22,
        14,
        2.3,
      );
      muted.style.color = color;
      [6, 8.5, 11, 13].forEach((h, i) =>
        b.box("signal-" + i, 277 + i * 5.2, 35 - h, 3.5, h, {
          fill: color,
          radius: 1.5,
        }),
      );
      b.text("network", "5G", 299, 21, 25, 12.5, {
        ...style,
        height: 17,
        lineHeight: 17,
        textAlign: "center",
      });
      b.box("battery", 330, 22, 25, 14, {
        fill: color,
        radius: 5,
        fillOpacity: 0.4,
      });
      b.box("charge", 330, 22, 18, 14, { fill: color, radius: 5 });
      b.box("cap", 356, 27, 1.5, 4, {
        fill: color,
        radius: 0.75,
        fillOpacity: 0.65,
      });
      b.text("level", "72", 330, 22, 22, 11.5, {
        ...style,
        height: 14,
        lineHeight: 14,
        color: floating ? t.island : t.paper,
        textAlign: "center",
      });
    },
  ),
  component(
    "ios-month-header",
    "月历顶栏 Month Header",
    calendar,
    "独立返回、切换视图圆钮及可编辑的月份和年份",
    393,
    44,
    { View: ["List", "Grid"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      for (const [key, x] of [
        ["back", 17],
        ["view", 335],
      ] as const)
        b.add(
          "frame",
          key,
          "root",
          { x, y: 2, width: 40, height: 40, ...screenGlass(t, 20, "control") },
          key === "back" ? "返回" : "切换视图",
        );
      ink(b, "arrow", "M15 4.5L7.5 12L15 19.5", 8.5, 8, 24, 2.3, "back");
      const title = {
        color: t.ink,
        fontFamily: systemFont,
        fontWeight: 700,
        height: 30,
        lineHeight: 30,
        letterSpacing: -0.27,
      };
      b.text("month", "January", 67, 7, 142, 24, {
        ...title,
        textAlign: "right",
      });
      b.text("year", "2027", 214, 7, 96, 24, {
        ...title,
        colorOpacity: b.appearance === "Dark" ? 0.55 : 0.24,
      });
      if (p.View === "List") {
        ink(
          b,
          "display",
          "M4 3H20Q22 3 22 5V9Q22 11 20 11H4Q2 11 2 9V5Q2 3 4 3Z M4 14H20Q22 14 22 16V20Q22 22 20 22H4Q2 22 2 20V16Q2 14 4 14Z M6 7H18 M6 18H12",
          8,
          8,
          23,
          1.65,
          "view",
        );
      } else b.icon("display", "grid", 9, 9, 22, t.ink, "view");
    },
  ),
  component(
    "ios-date-button",
    "日期圆钮 Today Button",
    calendar,
    "底栏两行日期按钮，可返回今天",
    44,
    44,
    {},
    (b, _p, t) => {
      Object.assign(b.root.style, screenGlass(t, 22, "control"));
      const text = {
        color: t.ink,
        fontFamily: systemFont,
        textAlign: "center" as const,
      };
      b.text("weekday", "SUN", 3, 8, 38, 9.2, {
        ...text,
        letterSpacing: 0.25,
        fontWeight: 700,
        lineHeight: 11,
        height: 11,
      });
      b.text("date", "20", 3, 18, 38, 17, {
        ...text,
        fontWeight: 600,
        lineHeight: 20,
        height: 20,
      });
    },
  ),
  component(
    "ios-month-tools",
    "月历工具栏 Calendar Tools",
    calendar,
    "悬浮胶囊，月视图、邀请收件箱和搜索",
    149,
    44,
    { View: ["Month", "List"] },
    (b, p, t) => {
      Object.assign(b.root.style, screenGlass(t, 22, "control"));
      if (p.View === "Month") {
        ink(
          b,
          "calendar",
          "M4 4H20Q22 4 22 6V19Q22 21 20 21H4Q2 21 2 19V6Q2 4 4 4Z M3 7H21",
          11,
          10,
          22,
          1.8,
        );
        b.box("head", 13, 14, 18, 2, { fill: t.ink });
        const days = Array.from(
          { length: 11 },
          (_, i) =>
            "M" +
            (6 + (i % 4) * 4) +
            " " +
            (11 + Math.floor(i / 4) * 3.3) +
            "h0.3",
        ).join(" ");
        ink(b, "days", days, 11, 10, 22, 1.65);
      } else b.icon("list", "list", 11, 11, 22, t.ink);
      ink(
        b,
        "inbox",
        "M2 12L7 5H17L22 12V19Q22 21 20 21H4Q2 21 2 19Z M2 12H8Q9 15 12 15Q15 15 16 12H22",
        61,
        9,
        25,
        1.7,
      );
      b.icon(
        "search",
        "search",
        113,
        12,
        21,
        t.ink,
      ).vector!.paths[0].strokeWidth = 2;
    },
  ),
  component(
    "ios-round-action",
    "圆形操作 Round Action",
    calendar,
    "独立悬浮操作，可切换添加、搜索、更多或关闭",
    44,
    44,
    { Action: ["Create", "Search", "More", "Close"] },
    (b, p, t) => {
      Object.assign(b.root.style, screenGlass(t, 22, "control"));
      const icon = (["plus", "search", "more", "close"] as const)[
        ["Create", "Search", "More", "Close"].indexOf(p.Action)
      ];
      b.icon("glyph", icon, 10, 10, 24, t.ink).vector!.paths[0].strokeWidth = 2;
    },
  ),
];

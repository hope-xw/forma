import { appIcon } from "./mobile-apps";
import { component } from "./mobile-detail";
import { placeApps } from "./mobile-home";
import type { MobileLayout } from "./mobile-layout";
import { screenGlass, systemFont } from "./mobile-screen";
import { skyWallpaper } from "./mobile-sky";

const category = "iPadOS · 主屏幕";
export const tabletHomeDefinitions = [
  component(
    "ipad-home-dock",
    "宽程序坞 Wide Dock",
    category,
    "七个常驻应用和三个最近项目，可切换紧凑布局或空白底板",
    836,
    96,
    { Layout: ["Full", "Compact", "Empty"] },
    (b, p, t) => {
      const compact = p.Layout === "Compact";
      Object.assign(b.root.style, screenGlass(t, 31, "dock"), {
        width: compact ? 578 : 836,
      });
      if (p.Layout === "Empty") return;
      const pinned = [
        "Message",
        "Send",
        "Compass",
        "Notes",
        "Weather",
        "Photo",
        "Music",
      ];
      const apps = compact ? pinned : [...pinned, "Video", "Mixer", "Calendar"];
      apps.forEach((app, i) =>
        appIcon(b, "app-" + i, 21 + 79 * i + (i >= 7 ? 22 : 0), 17.5, app),
      );
      if (!compact)
        b.box("divider", 575, 16, 1, 64, { fill: t.ink, fillOpacity: 0.23 });
    },
  ),
  component(
    "ipad-agenda-widget",
    "日程小组件 Agenda Widget",
    category,
    "带月视图的中号主屏组件，含当天日程和空闲状态",
    430,
    210,
    { State: ["Scheduled", "Empty"] },
    (b, p, t) => {
      b.glass();
      Object.assign(b.root.style, {
        fill: t.paper,
        radius: 32,
        fillOpacity: 0.95,
        strokeWidth: 0,
        backdropBlur: 32,
        liquidGlass: {
          visible: true,
          transmission: 57,
          refraction: 67,
          highlight: 71,
        },
      });
      b.label("month", "一月", 21, 26, 115, 15, 700, "badge");
      Array.from("日一二三四五六").forEach((title, col) =>
        b.label(
          "week-" + col,
          title,
          16 + col * 25,
          51,
          25,
          11,
          600,
          "secondaryLabel",
          "center",
        ),
      );
      for (let day = 1; day <= 31; day++) {
        const i = day + 4,
          col = i % 7,
          x = 16 + col * 25,
          y = 73 + Math.floor(i / 7) * 22;
        const active = day === 8;
        if (active) b.disc("today", x + 2, y - 10.5, 21, "badge");
        b.label(
          "day-" + day,
          String(day),
          x,
          y,
          25,
          12,
          600,
          active ? "whiteInk" : !col || col === 6 ? "secondaryLabel" : "ink",
          "center",
        );
      }
      b.box("rule", 206, 22, 1, 166, { fill: t.ink, fillOpacity: 0.15 });
      b.label("day", "1 月 8 日  周五", 226, 26, 186, 15, 650, "ink");
      if (p.State === "Empty") {
        b.label("empty", "今天没有日程", 226, 104, 185, 17, 600, "ink");
        b.label(
          "hint",
          "享受你的空闲时间",
          226,
          130,
          185,
          14,
          450,
          "secondaryLabel",
        );
        return;
      }
      ["设计分享", "新年读书会", "夜间慢跑"].forEach((title, i) => {
        const y = 51 + i * 49;
        b.box("color-" + i, 226, y, 4, 34, {
          radius: 2,
          fill: [t.accent, t.badge, t.teal][i],
        });
        b.label("title-" + i, title, 239, y + 6, 170, 15, 600, "ink");
        b.label(
          "time-" + i,
          ["11:30 – 12:00", "15:00 – 16:00", "19:30 – 20:00"][i],
          239,
          y + 26,
          170,
          13,
          500,
          "secondaryLabel",
        );
      });
    },
  ),
];

export const tabletHomeLayout: MobileLayout = {
  id: "ipad-home",
  device: "iPadOS",
  name: "平板 · 主屏与日程小组件",
  description: "Home Screen · 横屏桌面、月历日程、应用文件夹与液态玻璃宽程序坞",
  width: 1194,
  height: 834,
  draw(b) {
    b.root.style.radius = 0;
    skyWallpaper(b);
    const style = {
      color: b.theme.whiteInk,
      fontFamily: systemFont,
      fontWeight: 600,
      height: 22,
      lineHeight: 22,
    };
    b.text("status", "11:09    1 月 8 日  周五", 23, 6, 280, 14, {
      ...style,
      color: b.appearance === "Light" ? b.theme.ink : b.theme.whiteInk,
    });
    b.icon("wifi", "wifi", 1082, 7, 19, b.theme.whiteInk);
    b.text("power", "86%", 1105, 6, 37, 13, style);
    b.box("charge", 1142, 10, 26, 13, {
      fill: b.theme.whiteInk,
      radius: 4,
      fillOpacity: 0.45,
    });
    b.box("level", 1142, 10, 22, 13, { fill: b.theme.whiteInk, radius: 4 });
    b.box("cap", 1169, 14, 1.5, 5, { fill: b.theme.whiteInk, radius: 0.75 });
    b.place("ipad-agenda-widget", 107, 73);
    placeApps(b, true);
    b.place("ios-home-search", 562, 669, { Mode: "Page" });
    b.place("ipad-home-dock", 179, 716);
  },
};

import { appIcon, applications, miniApps } from "./mobile-apps";
import { component } from "./mobile-detail";
import type { MobileLayout, MobileDrawing } from "./mobile-layout";
import { screenGlass, systemFont } from "./mobile-screen";
import { skyWallpaper } from "./mobile-sky";

const home = "iOS · 主屏幕";
const sets = [
  "Reading",
  "Games",
  "Planning",
  "Travel",
  "Camera",
  "Work",
  "Shopping",
  "Music",
  "Social",
  "Family",
  "Drawing",
  "Tools",
];
const counts = [5, 9, 9, 8, 6, 9, 7, 4, 7, 5, 8, 6];
const labelShadow = {
  x: 0,
  y: 1.6,
  blur: 4.7,
  spread: 0,
  color: "#101424",
  opacity: 0.68,
  inset: false,
};
const badges = [23, 31, 38, 48];

export const homeDefinitions = [
  component(
    "ios-home-folder",
    "应用文件夹 App Folder",
    home,
    "九宫格小图标，透明玻璃底与可编辑内容",
    61,
    61,
    { Kind: sets },
    (b, p, t) => {
      Object.assign(b.root.style, screenGlass(t, 15, "folder"));
      const seed = sets.indexOf(p.Kind);
      miniApps(b, seed, counts[seed]);
    },
  ),
  component(
    "ios-app-icon",
    "应用图标 App Icon",
    home,
    "主屏与程序坞通用的独立图标",
    61,
    61,
    { App: applications },
    (b, p) => appIcon(b, "root", 0, 0, p.App),
  ),
  component(
    "ios-app-badge",
    "通知角标 App Badge",
    home,
    "一到四位未读数，含千位分隔符",
    23,
    23,
    { Digits: ["1", "2", "3", "4"] },
    (b, p, t) => {
      const index = Number(p.Digits) - 1;
      const width = badges[index];
      Object.assign(b.root.style, { width, radius: 11.5, fill: t.badge });
      b.text("count", ["3", "12", "108", "1,024"][index], 0, 1, width, 14.5, {
        color: t.whiteInk,
        fontFamily: systemFont,
        lineHeight: 21,
        height: 21,
        textAlign: "center",
        letterSpacing: -0.18,
        fontWeight: 450,
      });
    },
  ),
  component(
    "ios-home-search",
    "主屏搜索 Home Search",
    home,
    "壁纸上的玻璃胶囊，可切换搜索提示和分页指示",
    70,
    27,
    { Mode: ["Search", "Page"] },
    (b, p, t) => {
      Object.assign(b.root.style, screenGlass(t, 13.5, "search"));
      if (p.Mode === "Page") {
        for (let i = 0; i < 4; i++)
          b.disc("page-" + i, 17 + i * 10, 10.5, 6, "whiteInk").style.opacity =
            i ? 0.49 : 1;
      } else {
        const mark = b.icon("magnifier", "search", 10, 9, 10, t.whiteInk);
        mark.vector!.paths[0].strokeWidth = 2.8;
        mark.style.opacity = 0.82;
        b.text("hint", "Search", 22, 6, 43, 11.3, {
          height: 15,
          lineHeight: 15,
          fontWeight: 550,
          fontFamily: systemFont,
          color: t.whiteInk,
          colorOpacity: 0.85,
          letterSpacing: -0.2,
          textEffectClip: "glyphs",
          shadows: [{ ...labelShadow, opacity: 0.3 }],
        });
      }
    },
  ),
  component(
    "ios-home-dock",
    "手机程序坞 Home Dock",
    home,
    "四个常用应用，也可选择空白底板放置自己的图标",
    362,
    104,
    { Kind: ["Personal", "Work", "Empty"] },
    (b, p, t) => {
      Object.assign(b.root.style, screenGlass(t, 35, "dock"));
      if (p.Kind === "Empty") return;
      const apps =
        p.Kind === "Work"
          ? ["Calendar", "Notes", "Video", "Send"]
          : ["Phone", "Compass", "Message", "Music"];
      apps.forEach((app, i) =>
        appIcon(b, "shortcut-" + i, 22 + 86 * i, 21.5, app),
      );
    },
  ),
];

const tiles: [string, string, string?][] = [
  ["Study", "Reading", "6"],
  ["Arcade", "Games"],
  ["Planner", "Planning", "128"],
  ["Wallet", "Work", "1,024"],
  ["Books", "Tools", "4"],
  ["Travel", "Travel", "37"],
  ["Daily", "Drawing", "96"],
  ["Social", "Social", "203"],
  ["Studio", "Work", "8"],
  ["Creative", "Planning"],
  ["Store", "Shopping", "2"],
  ["Music", "Music"],
  ["生活", "Family", "38"],
  ["Photo & Video", "Camera", "1"],
  ["Play", "Tools", "15"],
  ["Cinema", "Reading"],
  ["Sound Lab", "Mixer"],
  ["Calendar", "Calendar"],
  ["Clips", "Video", "126"],
  ["Photos", "Photo"],
  ["Courier", "Send", "37"],
  ["Weather", "Weather"],
  ["文稿", "Notes", "108"],
  ["Routes", "Routes"],
];

export function placeApps(b: MobileDrawing, tablet = false) {
  tiles.forEach(([name, kind, badge], i) => {
    const row = i < 6 ? Math.floor(i / 3) : Math.floor(i / 6) + 1;
    const col = i < 6 ? (i % 3) + 3 : i % 6;
    const x = tablet ? 94 + col * 183 : 16 + (i % 4) * 90;
    const y = tablet ? 70 + row * 124 : 74 + Math.floor(i / 4) * 97;
    const folder = i < 16;
    const key = "tile-" + i;
    b.add(
      "frame",
      key,
      "root",
      { x, y, width: 104, height: 92, fillOpacity: 0 },
      (folder ? "文件夹" : "应用") + " · " + name,
    );
    b.place(
      folder ? "ios-home-folder" : "ios-app-icon",
      15,
      10,
      folder ? { Kind: kind } : { App: kind },
      undefined,
      key,
    );
    b.text(
      key + "-title",
      name,
      0,
      74,
      91,
      tablet ? 12.5 : 11.4,
      {
        fontFamily: systemFont,
        color: b.theme.whiteInk,
        lineHeight: 16,
        height: 16,
        textAlign: "center",
        fontWeight: 500,
        textEffectClip: "glyphs",
        shadows: [labelShadow],
      },
      key,
    );
    if (badge) {
      const digits = badge.replace(",", "").length;
      b.place(
        "ios-app-badge",
        74 - badges[digits - 1] / 2,
        0,
        { Digits: String(digits) },
        { count: badge },
        key,
      );
    }
  });
}

export const homeLayout: MobileLayout = {
  id: "ios-home",
  name: "手机 · 主屏幕与程序坞",
  device: "iOS",
  width: 393,
  height: 852,
  description:
    "Home Screen · 分层壁纸、应用文件夹、通知角标、搜索与液态玻璃 Dock",
  draw(b) {
    b.root.style.radius = 0;
    skyWallpaper(b);
    b.place(
      "ios-screen-status",
      0,
      0,
      { Style: "Wallpaper" },
      { time: "11:09" },
    );
    placeApps(b);
    b.place("ios-home-search", 161, 680);
    b.place("ios-home-dock", 15.5, 732);
  },
};

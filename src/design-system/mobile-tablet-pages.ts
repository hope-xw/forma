import { glassPresets } from "../domain/liquid-glass";
import { tabletHomeLayout } from "./mobile-tablet-home";
import { tidalWallpaper } from "./mobile-wallpaper";
import { landscape } from "./mobile-detail";
import type { MobileLayout, MobileDrawing } from "./mobile-layout";

function tablet(
  id: string,
  title: string,
  description: string,
  draw: MobileLayout["draw"],
  portrait = false,
): MobileLayout {
  return {
    id: "ipad-" + id,
    name: "平板 · " + title,
    description,
    width: portrait ? 834 : 1194,
    height: portrait ? 1194 : 834,
    device: "iPadOS",
    draw(b) {
      b.root.style.fill = b.theme.canvas;
      b.place("ipad-status", 0, 0, {
        Orientation: portrait ? "Portrait" : "Landscape",
      });
      draw(b);
      b.box(
        "indicator",
        b.root.style.width / 2 - 110,
        b.root.style.height - 12,
        220,
        5,
        { fill: b.theme.text, radius: 3 },
      );
    },
  };
}

function split(b: MobileDrawing, mail: boolean) {
  b.place("ipad-sidebar", 14, 46, { App: mail ? "Mail" : "Notes" });
  b.panel("list", 254, 40, 382, 764, 22);
  b.panel("reader", 644, 40, 538, 764, 22);
  b.label("title", mail ? "收件箱" : "旅行手记", 270, 77, 262, 26, 700);
  b.tools("list-action", ["more"], 600, 77);
  b.place("ios-search-bar", 270, 110);
  b.place("ipad-reader-bar", 658, 48, { App: mail ? "Mail" : "Notes" });
  b.box("reader-line", 660, 106, 506, 1, { fill: b.theme.border });
}
export const tabletPages = [
  tablet(
    "mail",
    "三栏邮件",
    "Mail · 邮箱侧栏、收件箱、正文、附件与回复",
    (b) => {
      split(b, true);
      b.inbox(270, 172, true);
      b.place("ipad-sender", 658, 122);
      b.label("subject", "周末的湖畔拍摄计划", 670, 229, 478, 26, 700);
      [
        "知远，你好！",
        "第一站在北岸集合，路线图在附件里。",
        "晨雾散去前光线最好，记得带上三脚架。",
      ].forEach((text, i) =>
        b.label("body-" + i, text, 670, 284 + i * 32, 478, 17),
      );
      landscape(b, "photo", 670, 384, 486, 180);
      b.place("ipad-attachment", 670, 590);
      b.label(
        "sign",
        "周末见！  林小满",
        670,
        708,
        468,
        16,
        500,
        "secondaryLabel",
      );
      b.tools("reply", ["reply"], 682, 762);
      b.label("reply-label", "回复", 704, 762, 116, 16, 500, "accent");
    },
  ),
  tablet(
    "files",
    "文件浏览",
    "Files · 文件网格、面包屑、选中项与右侧检查器",
    (b) => {
      b.place("ipad-sidebar", 14, 46, { App: "Files" });
      b.panel("browser", 254, 40, 928, 764, 22);
      b.place("ipad-toolbar", 268, 49);
      b.place("ipad-path", 278, 126);
      b.place("ipad-inspector", 884, 126);
      const files = [
        ["Photo", "北岸晨光.jpg", "2.4 MB"],
        ["Folder", "路线图", "8 项"],
        ["Document", "拍摄手册.pdf", "318 KB"],
        ["Folder", "湖边营地", "24 项"],
        ["Document", "装备清单.pdf", "640 KB"],
        ["Folder", "工作坊", "12 项"],
        ["Document", "交通时刻表.pdf", "108 KB"],
        ["Folder", "原片备份", "132 项"],
        ["Folder", "精选", "18 项"],
      ];
      files.forEach(([Kind, title, caption], i) =>
        b.place(
          "ipad-file",
          280 + (i % 3) * 196,
          192 + Math.floor(i / 3) * 188,
          { Kind, State: i ? "Default" : "Selected" },
          { title, caption },
        ),
      );
      b.label(
        "summary",
        "9 项  ·  已选择 1 项",
        280,
        773,
        576,
        14,
        400,
        "secondaryLabel",
        "center",
      );
    },
  ),
  tablet(
    "notes",
    "分栏笔记",
    "Notes · 笔记列表、图文正文、可勾选清单与标注工具",
    (b) => {
      split(b, false);
      [
        ["湖畔两日行", "09:24", "第一天从北岸码头出发…"],
        ["冬季观鸟点", "昨天", "河口的芦苇荡和湿地步道"],
        ["夜景拍摄技巧", "周一", "蓝调时刻，慢门，低感光度"],
        ["秋日徒步", "周六", "从山脚到灯塔的路线"],
        ["车站附近的咖啡店", "12/08", "白色老房子，靠窗的位置"],
        ["下一站", "12/02", "沿着海岸线一路向北"],
      ].forEach(([title, time, excerpt], i) =>
        b.place(
          "ipad-note",
          270,
          176 + i * 99,
          { State: i === 0 ? "Selected" : i === 1 ? "Pinned" : "Default" },
          { title, time, excerpt },
        ),
      );
      b.label(
        "date",
        "2026 年 12 月 16 日  09:24",
        660,
        136,
        506,
        13,
        400,
        "secondaryLabel",
        "center",
      );
      b.label("heading", "湖畔两日行", 672, 192, 480, 30, 700);
      b.label(
        "intro",
        "第一天从北岸码头出发，沿湖徒步到观景台。",
        672,
        244,
        480,
        17,
      );
      landscape(b, "cover", 672, 278, 482, 188, true);
      b.label("checklist", "出发前", 672, 506, 480, 20, 600);
      ["充好相机电池", "下载离线地图", "检查天气和渡船班次"].forEach(
        (text, i) => {
          b.place("checkbox", 672, 540 + i * 48, { Value: i ? "Off" : "On" });
          b.label(
            "item-" + i,
            text,
            714,
            554 + i * 48,
            430,
            17,
            400,
            i ? "text" : "secondaryLabel",
          );
        },
      );
      b.place("ipad-markup", 683, 706);
    },
  ),
  tablet(
    "calendar",
    "周日历",
    "Calendar · 迷你月历、分类色、七日时间网格与当前时刻",
    (b) => {
      const t = b.theme;
      b.label("title", "日历", 24, 78, 160, 28, 700);
      b.icon("sidebar", "sidebar", 202, 66, 24, t.danger);
      b.place("ipad-month", 14, 124);
      b.label("section", "我的日历", 22, 430, 192, 16, 600, "secondaryLabel");
      (["indigo", "teal", "orange"] as const).forEach((role, i) => {
        b.disc("badge-" + i, 22, 466 + i * 46, 22, role);
        b.icon("check-" + i, "check", 25, 469 + i * 46, 16, t.onAccent);
        b.label(
          "category-" + i,
          ["工作", "个人", "家庭"][i],
          58,
          477 + i * 46,
          176,
          16,
        );
      });
      b.label("add", "添加日历", 22, 766, 200, 16, 500, "danger");
      b.panel("week", 254, 40, 928, 764, 22);
      b.place("ipad-toolbar", 268, 48, { App: "Calendar" });
      b.place("ipad-calendar-view", 286, 120);
      b.label("today", "今天", 920, 138, 132, 16, 600, "danger", "right");
      b.tools("navigate", ["back", "forward"], 1090, 138, 48, "danger");
      Array.from("一二三四五六日").forEach((d, i) => {
        const x = 326 + i * 120;
        b.label(
          "day-" + i,
          "周" + d,
          x,
          188,
          120,
          13,
          500,
          "secondaryLabel",
          "center",
        );
        if (i === 2) b.disc("today-dot", x + 42, 204, 36, "danger");
        b.label(
          "date-" + i,
          String(14 + i),
          x,
          222,
          120,
          19,
          600,
          i === 2 ? "onAccent" : "text",
          "center",
        );
        b.box("column-" + i, x, 252, 1, 525, { fill: t.border });
      });
      for (let i = 0; i < 9; i++) {
        const y = 254 + i * 65;
        b.label(
          "time-" + i,
          String(8 + i).padStart(2, "0") + ":00",
          260,
          y,
          58,
          12,
          400,
          "secondaryLabel",
          "right",
        );
        b.box("hour-" + i, 326, y, 840, 1, { fill: t.border });
      }
      const events = [
        [0, 1, "Work", "项目启动", "会议室 B"],
        [0, 5, "Personal", "取相机"],
        [1, 3, "Work", "文案讨论"],
        [2, 1, "Work", "设计例会", "会议室 A"],
        [2, 4, "Personal", "午间慢跑"],
        [2, 6, "Work", "样稿评审"],
        [3, 2, "Family", "家庭采购"],
        [3, 5, "Work", "远程会议", "线上"],
        [4, 0, "Personal", "游泳"],
        [4, 4, "Work", "周会"],
        [5, 0, "Personal", "湖畔拍摄", "北岸码头"],
        [6, 5, "Family", "家庭聚会", "南山路"],
      ] as const;
      events.forEach(([day, hour, Calendar, title, place]) => {
        const start = 8 + hour;
        const time =
          String(start).padStart(2, "0") +
          ":00 – " +
          String(start + (place ? 2 : 1)).padStart(2, "0") +
          (place ? ":00" : ":15");
        b.place(
          "ipad-event",
          330 + day * 120,
          255 + hour * 65,
          { Calendar, Duration: place ? "Long" : "Standard" },
          { title, time, ...(place ? { place } : {}) },
        );
      });
      b.disc("now", 561, 361, 10, "danger");
      b.box("current-time", 566, 365, 120, 2, { fill: t.danger });
    },
  ),
  tablet(
    "journal",
    "竖屏手记",
    "Journal · 竖屏 iPad 图文编辑、标注、清单与液态玻璃程序坞",
    (b) => {
      tidalWallpaper(b);
      b.panel("sheet", 18, 46, 798, 1014, 28);
      b.tools("back", ["sidebar", "back"], 56, 86, 50);
      b.label("title", "旅行手记", 230, 86, 374, 18, 600, "text", "center");
      b.tools("actions", ["share", "more", "compose"], 676, 86, 50);
      b.separator(124, 42, 750);
      b.label(
        "kicker",
        "野外记录   /   12 月 16 日",
        76,
        174,
        680,
        16,
        600,
        "teal",
      );
      b.label("headline", "冬天的第一片湖", 76, 242, 680, 42, 700);
      landscape(b, "cover", 76, 302, 682, 342);
      b.label(
        "caption",
        "北岸码头  ·  上午 8:00",
        76,
        670,
        680,
        14,
        500,
        "secondaryLabel",
        "center",
      );
      b.label(
        "body",
        "晨雾刚刚散去，山的倒影铺满湖面。沿着木栈道向西，找到了观景台。",
        76,
        733,
        682,
        18,
      );
      b.label("checklist", "下一次出发", 76, 800, 680, 24, 600);
      ["带上长焦镜头和偏振镜", "在日落之前到达西岸"].forEach((text, i) => {
        b.place("checkbox", 76, 840 + i * 48, { Value: i ? "Off" : "On" });
        b.label("task-" + i, text, 120, 854 + i * 48, 610, 18);
      });
      b.place("ipad-markup", 187, 966, { Tool: "Marker" });
      b.place("ipad-dock", 140, 1082, { Active: "Notes" });
    },
    true,
  ),

  tablet(
    "settings",
    "显示与亮度",
    "Settings · 双栏设置、明暗外观、自动切换、亮度和文字大小",
    (b) => {
      b.label("heading", "设置", 26, 83, 270, 30, 700);
      b.avatar("avatar", "周", 26, 134, 54, "teal");
      b.label("account", "周知远", 94, 148, 219, 19, 600);
      b.label(
        "profile",
        "账户与云端同步",
        94,
        176,
        219,
        14,
        400,
        "secondaryLabel",
      );
      [
        "Network",
        "Notifications",
        "Focus",
        "General",
        "Display",
        "Privacy",
      ].forEach((Item, i) =>
        b.place("ipad-setting", 16, 226 + i * 54, {
          Item,
          State: Item === "Display" ? "Selected" : "Default",
        }),
      );
      b.panel("details", 332, 40, 848, 764, 24, "secondary");
      b.label("title", "显示与亮度", 356, 79, 800, 20, 600, "text", "center");
      b.label("appearance", "外观", 444, 135, 610, 15, 500, "secondaryLabel");
      b.panel("options", 428, 162, 656, 219, 18);
      ["Light", "Dark"].forEach((Scheme, i) =>
        b.place("ipad-appearance", 490 + 290 * i, 172, {
          Scheme,
          State: Scheme === b.appearance ? "Selected" : "Default",
        }),
      );
      b.separator(324, 448, 636);
      b.label("automatic", "自动", 448, 353, 248, 17);
      b.place("toggle", 1010, 337);
      b.label("brightness", "亮度", 444, 422, 610, 15, 500, "secondaryLabel");
      b.panel("sliders", 428, 450, 656, 132, 18);
      b.icon("dim", "sun", 451, 475, 18, b.theme.secondaryLabel);
      b.place("ipad-brightness", 495, 466);
      b.icon("bright", "sun", 1030, 470, 28, b.theme.secondaryLabel);
      b.separator(517, 448, 636);
      b.label("tone", "自动调节色温", 448, 550, 296, 17);
      b.place("toggle", 1010, 534, { Value: "Off" });
      b.panel("type", 428, 620, 656, 118, 18);
      b.label("size", "文字大小", 448, 650, 248, 17);
      b.label(
        "current",
        "标准",
        916,
        650,
        114,
        16,
        400,
        "secondaryLabel",
        "right",
      );
      b.icon("chevron", "forward", 1042, 641, 18, b.theme.muted);
      b.separator(678, 448, 636);
      b.label("bold", "粗体文本", 448, 708, 248, 17);
      b.place("toggle", 1010, 692, { Value: "Off" });
    },
  ),
  tabletHomeLayout,
];

/** A free-layout window with its own editable artwork and floating controls. */
export function drawWorkspace(b: MobileDrawing) {
  const dark = b.appearance === "Dark",
    t = b.theme;
  tidalWallpaper(b);
  b.place("ipad-status", 0, 0, { Orientation: "Landscape" });
  b.place("sidebar", 58, 131, { Material: "Glass" });
  const win = b.panel("window", 362, 80, 774, 602, 32);
  win.name = "工作窗口 · 北岸日记";
  Object.assign(win.style, {
    fillOpacity: 0.86,
    backdropBlur: 26,
    clipContent: true,
    liquidGlass: { ...glassPresets.regular, transmission: 53 },
    shadows: [
      {
        x: 0,
        y: 18,
        blur: 52,
        spread: -8,
        color: "#101833",
        opacity: dark ? 0.46 : 0.22,
        inset: false,
      },
    ],
  });
  ["#ff625c", "#fcb945", "#25c65a"].forEach((fill, i) =>
    b.box(
      "window-action-" + i,
      26 + i * 24,
      31,
      15,
      15,
      { fill, radius: 8 },
      win.id,
    ),
  );
  b.text(
    "file",
    "北岸日记",
    126,
    24,
    522,
    19,
    { fontWeight: 650, textAlign: "center" },
    win.id,
  );
  b.icon("share", "share", 674, 26, 24, t.text, win.id);
  b.icon("more", "more", 720, 26, 24, t.text, win.id);
  landscape(b, "drawing", 14, 76, 746, 512, dark, win.id).style.radius = 21;
  b.box(
    "zoom-plate",
    34,
    96,
    102,
    42,
    {
      fill: t.surface,
      radius: 21,
      backdropBlur: 16,
      fillOpacity: 0.9,
      liquidGlass: { ...glassPresets.clear },
    },
    win.id,
  ).name = "液态玻璃 · 缩放";
  b.text(
    "zoom",
    "100%",
    46,
    105,
    53,
    15,
    { fontWeight: 550, textAlign: "center" },
    win.id,
  );
  b.icon("fit", "down", 104, 108, 18, t.text, win.id);
  b.place("ipad-markup", 157, 488, { Tool: "Marker" }, undefined, win.id);
  b.place("ipad-dock", 320, 721, { Active: "Notes" });
  b.box("indicator", 487, 822, 220, 5, { fill: t.text, radius: 3 });
}

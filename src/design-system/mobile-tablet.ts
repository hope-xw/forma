import {
  component,
  landscape,
  type SymbolName,
  type Tint,
} from "./mobile-detail";

const navigation = "iPadOS · 导航";
const content = "iPadOS · 内容";
const tools = "iPadOS · 工具";
const menus = {
  Mail: {
    title: "邮箱",
    labels: ["收件箱", "已加旗标", "草稿箱", "已发送", "归档", "废纸篓"],
    icons: ["mail", "flag", "document", "up", "archive", "trash"],
    counts: ["6", "2", "3", "", "", ""],
    section: "文件夹",
    folders: ["拍摄计划", "团队协作", "个人订阅"],
  },
  Files: {
    title: "浏览",
    labels: ["最近项目", "共享", "云端空间", "我的平板", "下载项", "最近删除"],
    icons: ["clock", "person", "cloud", "monitor", "download", "trash"],
    counts: [],
    section: "标签",
    folders: ["重要", "工作", "生活"],
  },
  Notes: {
    title: "文件夹",
    labels: [
      "所有笔记",
      "快速备忘",
      "与我共享",
      "旅行手记",
      "工作",
      "最近删除",
    ],
    icons: ["document", "compose", "person", "folder", "folder", "trash"],
    counts: ["48", "3", "5", "12", "7", ""],
    section: "标签",
    folders: ["灵感", "计划", "日记"],
  },
} satisfies Record<
  string,
  {
    title: string;
    labels: string[];
    icons: SymbolName[];
    counts: string[];
    section: string;
    folders: string[];
  }
>;

export const tabletDefinitions = [
  component(
    "ipad-status",
    "平板状态栏 Status Bar",
    navigation,
    "iPad 横屏与竖屏，时间、日期、多任务入口、无线网络与电量",
    1194,
    30,
    { Orientation: ["Landscape", "Portrait"] },
    (b, p, t) => {
      const w = p.Orientation === "Portrait" ? 834 : 1194;
      b.root.style.width = w;
      b.root.style.fillOpacity = 0;
      b.label("time", "9:41    12 月 16 日 周三", 22, 15, 226, 13, 600);
      [0, 1, 2].forEach((i) =>
        b.disc("multitask-" + i, w / 2 - 12 + i * 10, 12, 5, "muted"),
      );
      b.icon("wifi", "wifi", w - 113, 6, 18, t.text);
      b.label("charge", "86%", w - 89, 15, 32, 12, 600);
      b.box("battery", w - 52, 9, 26, 12, {
        fillOpacity: 0,
        stroke: t.muted,
        strokeWidth: 1,
        radius: 4,
      });
      b.box("fill", w - 50, 11, 19, 8, { radius: 2, fill: t.text });
      b.box("cap", w - 24, 13, 2, 4, { fill: t.muted, radius: 1 });
    },
  ),
  component(
    "ipad-sidebar",
    "分栏侧边栏 Split Sidebar",
    navigation,
    "iPad 邮箱、文件与笔记，分组、计数、选中和底部账户",
    226,
    752,
    { App: ["Mail", "Files", "Notes"] },
    (b, p, t) => {
      const menu = menus[p.App as keyof typeof menus],
        selected = p.App === "Mail" ? 0 : p.App === "Files" ? 2 : 3;
      b.root.style.fillOpacity = 0;
      b.icon("toggle", "sidebar", 8, 9, 24, t.accent);
      b.label("edit", "编辑", 144, 21, 74, 15, 500, "accent", "right");
      b.label("title", menu.title, 10, 80, 206, 28, 700);
      b.box("search", 2, 112, 222, 36, { radius: 12, fill: t.secondary });
      b.icon("magnifier", "search", 12, 121, 18, t.secondaryLabel);
      b.label("placeholder", "搜索", 37, 130, 175, 15, 400, "secondaryLabel");
      menu.labels.forEach((text, i) => {
        const y = 174 + i * 46,
          active = i === selected;
        if (active)
          b.box("selection", 0, y, 226, 42, { fill: t.tint, radius: 12 });
        b.icon("icon-" + i, menu.icons[i], 12, y + 10, 22, t.accent);
        b.label(
          "item-" + i,
          text,
          46,
          y + 21,
          132,
          16,
          active ? 600 : 400,
          active ? "accent" : "text",
        );
        if (menu.counts[i])
          b.label(
            "count-" + i,
            menu.counts[i],
            178,
            y + 21,
            34,
            14,
            500,
            "secondaryLabel",
            "right",
          );
      });
      b.label("section", menu.section, 12, 493, 184, 14, 600, "secondaryLabel");
      b.icon("expand", "down", 194, 484, 18, t.muted);
      menu.folders.forEach((label, i) => {
        const y = 536 + i * 44;
        if (p.App === "Files")
          b.disc(
            "tag-" + i,
            16,
            y - 7,
            14,
            (["danger", "orange", "teal"] as const)[i],
          );
        else
          b.icon(
            "folder-" + i,
            p.App === "Mail" ? "folder" : "tag",
            12,
            y - 10,
            20,
            t.accent,
          );
        b.label("folder-name-" + i, label, 46, y, 174, 16);
      });
      b.separator(686, 6, 214);
      b.avatar("avatar", "周", 8, 700, 40, "teal");
      b.label("account", "周知远", 60, 710, 142, 15, 600);
      b.label(
        "account-detail",
        "个人空间",
        60,
        731,
        142,
        13,
        400,
        "secondaryLabel",
      );
      b.icon("account-menu", "more", 194, 709, 22, t.secondaryLabel);
    },
  ),
  component(
    "ipad-toolbar",
    "平板工具栏 Toolbar",
    navigation,
    "iPad 文件浏览与日历，前进后退、共享、视图和搜索",
    900,
    56,
    { App: ["Files", "Calendar"], Material: ["Solid", "Glass"] },
    (b, p, t) => {
      const files = p.App === "Files";
      b.root.style.radius = 20;
      if (p.Material === "Glass") b.glass();
      b.tools("history", ["back", "forward"], 28, 28, 42);
      b.label(
        "title",
        files ? "旅行档案" : "2026 年 12 月",
        110,
        28,
        292,
        21,
        700,
      );
      b.tools(
        "action",
        files
          ? ["folder", "share", "grid", "more"]
          : ["calendar", "plus", "settings", "more"],
        478,
        28,
        46,
      );
      b.box("search", 666, 10, 222, 36, { fill: t.secondary, radius: 18 });
      b.icon("search-icon", "search", 679, 19, 18, t.secondaryLabel);
      b.label("search-text", "搜索", 705, 28, 164, 15, 400, "secondaryLabel");
    },
  ),
  component(
    "ipad-path",
    "路径栏 Breadcrumb",
    navigation,
    "iPad 文件层级与列表、网格切换",
    580,
    44,
    { Layout: ["Grid", "List"] },
    (b, p, t) => {
      b.icon("cloud", "cloud", 4, 11, 22, t.accent);
      b.label("parent", "云端空间", 36, 22, 80, 15, 500, "accent");
      b.icon("next", "forward", 115, 14, 16, t.muted);
      b.label("folder", "旅行档案", 143, 22, 208, 15, 600);
      b.icon(
        "list",
        "list",
        500,
        11,
        22,
        p.Layout === "List" ? t.accent : t.muted,
      );
      b.icon(
        "grid",
        "grid",
        546,
        11,
        22,
        p.Layout === "Grid" ? t.accent : t.muted,
      );
    },
  ),
  component(
    "ipad-file",
    "文件缩略图 File Tile",
    content,
    "iPad 文件夹、图像、文稿与选中状态",
    184,
    180,
    { Kind: ["Photo", "Folder", "Document"], State: ["Default", "Selected"] },
    (b, p, t) => {
      const chosen = p.State === "Selected";
      b.root.style.radius = 14;
      if (chosen) b.root.style.fill = t.tint;
      const photo = p.Kind === "Photo",
        folder = p.Kind === "Folder";
      if (photo) landscape(b, "picture", 20, 12, 144, 104);
      else if (folder) {
        b.box("tab", 32, 23, 55, 24, { fill: t.accent, radius: 8 });
        b.box("back", 32, 32, 120, 74, { fill: t.accent, radius: 10 });
        b.box("paper", 38, 40, 108, 52, { fill: "#fdfefe", radius: 6 });
        b.box("front", 32, 46, 120, 63, { fill: "#6ebafa", radius: 10 });
      } else {
        b.box("page", 53, 10, 78, 106, {
          radius: 6,
          fill: t.canvas,
          stroke: t.border,
          strokeWidth: 1,
        });
        b.box("heading", 63, 24, 37, 6, { fill: t.indigo, radius: 2 });
        [58, 52, 41, 55, 45, 58, 34].forEach((width, i) =>
          b.box("line-" + i, 63, 42 + i * 9, width, 3, {
            fill: t.muted,
            radius: 1,
            opacity: 0.62,
          }),
        );
      }
      b.label(
        "title",
        photo ? "北岸晨光.jpg" : folder ? "路线图" : "拍摄手册.pdf",
        4,
        137,
        176,
        15,
        500,
        chosen ? "accent" : "text",
        "center",
      );
      b.label(
        "caption",
        photo ? "2.4 MB" : folder ? "8 项" : "318 KB",
        4,
        161,
        176,
        12,
        400,
        "secondaryLabel",
        "center",
      );
    },
  ),
  component(
    "ipad-inspector",
    "文件检查器 Inspector",
    tools,
    "iPad 右侧信息面板，预览、属性、标签与共享",
    280,
    614,
    { Kind: ["Photo", "Document"] },
    (b, p, t) => {
      const photo = p.Kind === "Photo";
      Object.assign(b.root.style, { fill: t.canvas, radius: 18 });
      b.label("title", "信息", 18, 29, 206, 18, 600);
      b.icon("close", "close", 242, 19, 20, t.secondaryLabel);
      if (photo) landscape(b, "preview", 18, 60, 244, 148);
      else b.icon("document", "document", 90, 84, 100, t.indigo);
      b.label(
        "filename",
        photo ? "北岸晨光.jpg" : "拍摄手册.pdf",
        18,
        240,
        244,
        18,
        600,
      );
      b.label(
        "summary",
        photo ? "JPEG 图像 · 2.4 MB" : "PDF 文稿 · 318 KB",
        18,
        269,
        244,
        14,
        400,
        "secondaryLabel",
      );
      b.separator(298, 18);
      ["创建时间", "修改时间", photo ? "尺寸" : "页数", "位置"].forEach(
        (label, i) => {
          b.label(
            "key-" + i,
            label,
            18,
            328 + 40 * i,
            78,
            14,
            400,
            "secondaryLabel",
          );
          b.label(
            "value-" + i,
            [
              "12 月 12 日 08:32",
              "今天 09:21",
              photo ? "4032 × 3024" : "12 页",
              "旅行档案",
            ][i],
            96,
            328 + 40 * i,
            166,
            14,
            500,
            "text",
            "right",
          );
        },
      );
      b.separator(476, 18);
      b.disc("tag", 18, 500, 12, "orange");
      b.label("tag-text", "工作", 40, 506, 176, 14, 500);
      b.icon("add-tag", "plus", 242, 496, 20, t.accent);
      b.box("share", 18, 550, 244, 44, { fill: t.tint, radius: 22 });
      b.label(
        "share-label",
        "共享文件",
        18,
        572,
        244,
        16,
        600,
        "accent",
        "center",
      );
    },
  ),
  component(
    "ipad-reader-bar",
    "阅读工具栏 Reader Toolbar",
    tools,
    "iPad 邮件操作、笔记排版与协作入口",
    510,
    52,
    { App: ["Mail", "Notes"] },
    (b, p) => {
      const mail = p.App === "Mail";
      b.tools(
        "primary",
        mail ? ["archive", "folder", "trash"] : ["sidebar", "list", "compose"],
        18,
        26,
        52,
      );
      b.tools(
        "secondary",
        mail
          ? ["reply", "flag", "more", "compose"]
          : ["attachment", "person", "share", "more"],
        336,
        26,
        52,
      );
    },
  ),
  component(
    "ipad-sender",
    "发件人 Sender",
    content,
    "iPad 阅读栏，收件人和抄送信息",
    510,
    84,
    { Details: ["Compact", "Expanded"] },
    (b, p) => {
      b.avatar("avatar", "林", 0, 12, 50);
      b.label("sender", "林小满", 64, 24, 260, 17, 600);
      b.label(
        "recipient",
        "收件人：周知远",
        64,
        51,
        400,
        14,
        400,
        "secondaryLabel",
      );
      b.label(
        "date",
        "今天 09:38",
        342,
        24,
        168,
        14,
        400,
        "secondaryLabel",
        "right",
      );
      if (p.Details === "Expanded") {
        b.root.style.height = 110;
        b.label(
          "cc",
          "抄送：山野摄影组",
          64,
          78,
          400,
          14,
          400,
          "secondaryLabel",
        );
      }
    },
  ),
  component(
    "ipad-attachment",
    "文档附件 Attachment",
    content,
    "iPad 可下载文档与已存储状态",
    318,
    76,
    { State: ["Cloud", "Saved"] },
    (b, p, t) => {
      Object.assign(b.root.style, { radius: 14, fill: t.canvas });
      b.icon("file", "document", 14, 17, 42, t.indigo);
      b.label("title", "湖畔路线图.pdf", 68, 25, 196, 16, 600);
      b.label("size", "1.8 MB · 4 页", 68, 51, 196, 13, 400, "secondaryLabel");
      b.icon(
        "state",
        p.State === "Cloud" ? "download" : "check",
        276,
        26,
        24,
        t.accent,
      );
    },
  ),
  component(
    "ipad-note",
    "笔记摘要 Note Row",
    content,
    "iPad 笔记列表，已选、置顶、普通状态",
    350,
    94,
    { State: ["Selected", "Pinned", "Default"] },
    (b, p, t) => {
      const selected = p.State === "Selected";
      if (selected) Object.assign(b.root.style, { fill: t.tint, radius: 14 });
      b.label("title", "湖畔两日行", 16, 24, 275, 17, 600);
      if (p.State === "Pinned") b.icon("flag", "flag", 307, 14, 20, t.orange);
      b.label("time", "09:24", 16, 49, 64, 14, 500);
      b.label(
        "excerpt",
        "第一天从北岸码头出发…",
        82,
        49,
        250,
        14,
        400,
        "secondaryLabel",
      );
      b.icon("folder", "folder", 16, 66, 16, t.secondaryLabel);
      b.label("location", "旅行手记", 39, 74, 288, 13, 400, "secondaryLabel");
      if (!selected) b.separator(93, 16, 318);
    },
  ),
  component(
    "ipad-markup",
    "标注工具盘 Markup Palette",
    tools,
    "iPad 手写与绘图，画笔、荧光笔、橡皮和颜色",
    460,
    68,
    { Tool: ["Pen", "Marker", "Eraser"] },
    (b, p, t) => {
      b.glass();
      b.root.style.radius = 32;
      const index = ["Pen", "Marker", "Eraser"].indexOf(p.Tool);
      b.disc("selected", 14 + index * 52, 11, 46, "tint");
      (["text", "orange", "secondaryLabel"] as const).forEach((role, i) => {
        const x = 30 + i * 52;
        b.box("barrel-" + i, x, 24, 14, 28, { radius: 3, fill: t[role] });
        b.box("nib-" + i, x + (i === 0 ? 5 : 1), 16, i === 0 ? 4 : 12, 10, {
          radius: 2,
          fill: t[role],
        });
        b.box("mark-" + i, x, 30, 14, 3, { fill: t.surface });
      });
      b.box("divider", 174, 14, 1, 40, { fill: t.border });
      (["text", "accent", "teal", "orange", "danger"] as const).forEach(
        (role, i) => b.disc("swatch-" + i, 195 + i * 41, 21, 26, role),
      );
      b.icon("more", "more", 415, 23, 22, t.secondaryLabel);
    },
  ),
  component(
    "ipad-dock",
    "平板程序坞 Dock",
    navigation,
    "iPad 悬浮程序坞、最近应用与运行指示点",
    554,
    78,
    { Active: ["Mail", "Notes", "Files"] },
    (b, p, t) => {
      b.glass();
      b.root.style.radius = 26;
      b.box("divider", 339, 14, 1, 50, { fill: t.border });
      const colors: Tint[] = [
        "accent",
        "orange",
        "teal",
        "indigo",
        "danger",
        "teal",
        "indigo",
        "orange",
      ];
      (
        [
          "mail",
          "document",
          "folder",
          "calendar",
          "heart",
          "photo",
          "clock",
          "settings",
        ] as const
      ).forEach((icon, i) => {
        const x = 14 + 65 * i + (i > 4 ? 20 : 0);
        b.box("app-" + i, x, 10, 52, 52, { fill: t[colors[i]], radius: 14 });
        b.icon("glyph-" + i, icon, x + 12, 22, 28, t.onAccent);
        if (i === ["Mail", "Notes", "Files"].indexOf(p.Active))
          b.disc("active", x + 24, 67, 5, "text");
      });
    },
  ),
  component(
    "ipad-shortcuts",
    "键盘快捷键 Keyboard Shortcuts",
    tools,
    "iPad 外接键盘命令面板，文件与编辑菜单",
    338,
    258,
    { Menu: ["File", "Edit"] },
    (b, p, t) => {
      b.glass();
      b.root.style.radius = 22;
      const file = p.Menu === "File";
      b.label("title", file ? "文件" : "编辑", 20, 29, 298, 18, 600);
      (file
        ? ["新建文件夹", "打开", "复制副本", "查找", "关闭窗口"]
        : ["撤销", "重做", "剪切", "复制", "粘贴"]
      ).forEach((label, i) => {
        if (!i)
          b.box("selection", 10, 54, 318, 36, { fill: t.tint, radius: 10 });
        b.label(
          "action-" + i,
          label,
          20,
          72 + i * 39,
          196,
          15,
          500,
          i ? "text" : "accent",
        );
        b.label(
          "command-" + i,
          (file
            ? ["⇧⌘N", "⌘O", "⌘D", "⌘F", "⌘W"]
            : ["⌘Z", "⇧⌘Z", "⌘X", "⌘C", "⌘V"])[i],
          222,
          72 + i * 39,
          96,
          14,
          500,
          "secondaryLabel",
          "right",
        );
      });
    },
  ),
];

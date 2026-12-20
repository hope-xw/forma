import { component, landscape } from "./mobile-detail";

const category = "iOS · 通信";
export const communicationDefinitions = [
  component(
    "ios-large-title",
    "大标题栏 Large Title",
    "iOS · 导航",
    "iPhone 收件箱、日历与提醒事项的大标题和快捷操作",
    390,
    72,
    { Actions: ["Mail", "Calendar", "Tasks"] },
    (b, p) => {
      b.root.style.fillOpacity = 0;
      b.label(
        "title",
        p.Actions === "Mail"
          ? "收件箱"
          : p.Actions === "Tasks"
            ? "今天"
            : "12 月",
        20,
        38,
        238,
        34,
        700,
      );
      b.panel("actions", 274, 16, 96, 42, 21, "secondary").style.fillOpacity =
        0.75;
      b.tools(
        "action",
        p.Actions === "Mail"
          ? ["list", "more"]
          : p.Actions === "Tasks"
            ? ["calendar", "more"]
            : ["search", "plus"],
        301,
        37,
        42,
      );
    },
  ),
  component(
    "ios-search-bar",
    "搜索栏 Search Bar",
    "iOS · 导航",
    "iPhone 与 iPad 搜索、语音输入与清除状态",
    350,
    40,
    { State: ["Idle", "Focused", "Filled"] },
    (b, p, t) => {
      const filled = p.State === "Filled";
      Object.assign(b.root.style, { radius: 20, fill: t.secondary });
      b.icon("search", "search", 12, 10, 20, t.secondaryLabel);
      b.label(
        "value",
        filled ? "拍摄计划" : "搜索",
        40,
        20,
        266,
        16,
        400,
        filled ? "text" : "secondaryLabel",
      );
      if (p.State === "Focused")
        b.box("cursor", 37, 9, 2, 22, { fill: t.accent });
      b.icon("action", filled ? "close" : "mic", 316, 10, 20, t.secondaryLabel);
      b.control("textfield", filled ? "拍摄计划" : "");
    },
  ),
  component(
    "ios-mail-row",
    "邮件摘要 Mail Row",
    category,
    "iPhone 与 iPad 收件箱，未读、已读、旗标与当前邮件",
    350,
    100,
    { State: ["Unread", "Read", "Flagged", "Selected"] },
    (b, p, t) => {
      const selected = p.State === "Selected";
      if (selected) Object.assign(b.root.style, { fill: t.tint, radius: 14 });
      if (p.State === "Unread") b.disc("unread", 5, 19, 10, "accent");
      if (p.State === "Flagged") b.icon("flag", "flag", 1, 16, 16, t.orange);
      b.label("sender", "林小满", 24, 23, 214, 17, 600);
      b.label("time", "09:38", 244, 23, 77, 14, 400, "secondaryLabel", "right");
      b.icon("disclosure", "forward", 327, 15, 16, t.muted);
      b.label("subject", "周末的湖畔拍摄计划", 24, 47, 314, 15, 500);
      b.label(
        "preview",
        "第一站在北岸集合，路线图在附件里。",
        24,
        72,
        318,
        14,
        400,
        "secondaryLabel",
      );
      if (!selected) b.separator(99, 24, 326);
    },
  ),
  component(
    "ios-mail-tools",
    "邮件工具栏 Mail Toolbar",
    category,
    "底部玻璃工具栏，收件箱同步、批量整理和阅读操作",
    350,
    56,
    { Mode: ["Inbox", "Reading", "Editing"] },
    (b, p) => {
      b.glass();
      b.root.style.radius = 28;
      if (p.Mode === "Inbox") {
        b.tools("tools", ["settings", "compose"], 30, 28, 290);
        b.label(
          "sync",
          "刚刚更新",
          64,
          28,
          222,
          13,
          500,
          "secondaryLabel",
          "center",
        );
      } else
        b.tools(
          "tools",
          p.Mode === "Reading"
            ? ["archive", "folder", "reply", "compose"]
            : ["flag", "mail", "folder", "trash"],
          37,
          28,
          92,
        );
    },
  ),
  component(
    "ios-contact-header",
    "会话联系人 Contact Header",
    category,
    "头像、未读计数、视频通话和群聊状态",
    390,
    84,
    { Kind: ["Person", "Group"] },
    (b, p, t) => {
      b.tools("back", ["back"], 26, 37);
      b.disc("badge", 40, 26, 22, "accent");
      b.label("count", "3", 40, 37, 22, 13, 600, "onAccent", "center");
      b.avatar("avatar", p.Kind === "Group" ? "山" : "林", 172, 2, 46);
      b.label(
        "name",
        p.Kind === "Group" ? "山野小组" : "林小满",
        125,
        64,
        140,
        14,
        600,
        "text",
        "center",
      );
      b.icon(
        "detail",
        "forward",
        p.Kind === "Group" ? 227 : 221,
        57,
        14,
        t.muted,
      );
      b.tools("call", ["video"], 354, 37);
      b.separator(83, 0, 390);
    },
  ),
  component(
    "ios-message",
    "消息气泡 Message Bubble",
    category,
    "收发消息与发送状态，提供单行和双行",
    248,
    48,
    { Direction: ["Incoming", "Outgoing"], Size: ["Single", "Double"] },
    (b, p, t) => {
      const outgoing = p.Direction === "Outgoing",
        double = p.Size === "Double";
      Object.assign(b.root.style, {
        fill: outgoing ? t.accent : t.secondary,
        radius: 22,
        height: double ? 70 : 48,
      });
      const role = outgoing ? "onAccent" : "text";
      b.label(
        "body",
        outgoing ? "没问题，明早八点见！" : "明天一起去湖边拍照吗？",
        16,
        double ? 23 : 24,
        216,
        16,
        400,
        role,
      );
      if (double)
        b.label(
          "line",
          outgoing ? "我带上相机和三脚架。" : "我找到了一条新的路线。",
          16,
          47,
          216,
          16,
          400,
          role,
        );
    },
  ),
  component(
    "ios-attachment",
    "图片附件 Photo Attachment",
    category,
    "可编辑的分层山湖矢量插画，适合会话、游记和邮件",
    248,
    156,
    { Scene: ["Lake", "Dusk"] },
    (b, p) => {
      b.root.style.fillOpacity = 0;
      landscape(b, "photo", 0, 0, 248, 156, p.Scene === "Dusk");
    },
  ),
  component(
    "ios-composer",
    "消息输入栏 Composer",
    category,
    "添加附件、语音、草稿与发送图标，预览可输入",
    358,
    48,
    { State: ["Empty", "Draft"] },
    (b, p, t) => {
      const draft = p.State === "Draft";
      b.root.style.fillOpacity = 0;
      b.disc("add", 0, 3, 42, "secondary");
      b.icon("plus", "plus", 9, 12, 24, t.text);
      b.box("field", 52, 2, 306, 44, {
        fillOpacity: 0,
        stroke: t.border,
        strokeWidth: 1,
        radius: 22,
      });
      b.label(
        "value",
        draft ? "收到，明天见" : "信息",
        68,
        24,
        240,
        16,
        400,
        draft ? "text" : "secondaryLabel",
      );
      if (draft) b.disc("send", 320, 8, 32, "accent");
      b.icon(
        "action",
        draft ? "up" : "mic",
        325,
        13,
        22,
        draft ? t.onAccent : t.secondaryLabel,
      );
      b.control("textfield", draft ? "收到，明天见" : "");
    },
  ),
  component(
    "ios-swipe-actions",
    "滑动操作 Swipe Actions",
    category,
    "消息列表左滑删除与旗标，右滑标记已读",
    350,
    72,
    { Edge: ["Trailing", "Leading"] },
    (b, p, t) => {
      const trailing = p.Edge === "Trailing";
      const x = trailing ? 0 : 78;
      b.label("title", "林小满", x + 12, 23, 188, 16, 600);
      b.label(
        "detail",
        "明天一起去湖边拍照吗？",
        x + 12,
        49,
        188,
        14,
        400,
        "secondaryLabel",
      );
      const actions = trailing
        ? (["flag", "trash"] as const)
        : (["mail"] as const);
      actions.forEach((icon, i) => {
        const left = trailing ? 206 + i * 72 : 0;
        b.box("action-" + i, left, 0, 72, 72, {
          fill: trailing ? (i ? t.danger : t.orange) : t.accent,
          radius: 10,
        });
        b.icon("icon-" + i, icon, left + 25, 13, 22, t.onAccent);
        b.label(
          "label-" + i,
          trailing ? (i ? "删除" : "旗标") : "已读",
          left,
          51,
          72,
          13,
          500,
          "onAccent",
          "center",
        );
      });
    },
  ),
];

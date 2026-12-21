import { glassPresets } from "../domain/liquid-glass";
import { mediaGradient } from "./mobile-media";
import { homeLayout } from "./mobile-home";
import { monthLayout } from "./mobile-month";
import { tidalWallpaper } from "./mobile-wallpaper";
import { landscape } from "./mobile-detail";
import type { MobileLayout } from "./mobile-layout";

function phone(
  id: string,
  title: string,
  description: string,
  draw: MobileLayout["draw"],
  grouped = false,
): MobileLayout {
  return {
    id: "ios-" + id,
    name: "手机 · " + title,
    description,
    width: 390,
    height: 844,
    device: "iOS",
    draw(b) {
      b.root.style.fill = grouped ? b.theme.canvas : b.theme.surface;
      b.place("status-bar", 0, 0);
      draw(b);
      b.place("home-indicator", 0, 810);
    },
  };
}

export const phonePages = [
  phone(
    "inbox",
    "邮件收件箱",
    "Mail · 搜索、未读、旗标、消息预览与液态玻璃工具栏",
    (b) => {
      b.tools("back", ["back"], 24, 68);
      b.label("mailboxes", "邮箱", 40, 68, 120, 16, 500, "accent");
      b.label("edit", "编辑", 286, 68, 84, 16, 500, "accent", "right");
      b.place("ios-large-title", 0, 84);
      b.place("ios-search-bar", 20, 162);
      b.inbox(20, 218);
      b.place("ios-mail-tools", 20, 747);
    },
  ),
  phone(
    "messages",
    "信息会话",
    "Messages · 联系人、收发气泡、可编辑图片与消息输入",
    (b) => {
      b.place("ios-contact-header", 0, 52);
      b.label(
        "timestamp",
        "今天 08:52",
        20,
        170,
        350,
        13,
        500,
        "secondaryLabel",
        "center",
      );
      b.place("ios-message", 16, 202, { Size: "Double" });
      b.place("ios-attachment", 16, 278);
      b.place(
        "ios-message",
        126,
        462,
        { Direction: "Outgoing" },
        { body: "太美了！这是哪里？" },
      );
      b.place("ios-message", 16, 530, {}, { body: "北岸码头，八点集合吧。" });
      b.place("ios-message", 126, 598, {
        Direction: "Outgoing",
        Size: "Double",
      });
      b.label(
        "receipt",
        "已读 09:38",
        204,
        688,
        166,
        12,
        500,
        "secondaryLabel",
        "right",
      );
      b.place("ios-composer", 16, 754);
    },
  ),
  phone(
    "calendar",
    "日历日程",
    "Calendar · 周历、全天事件、时间与位置",
    (b) => {
      b.label("year", "2026 年", 20, 71, 150, 16, 600, "danger");
      b.place("ios-large-title", 0, 86, { Actions: "Calendar" });
      b.place("ios-week", 20, 170);
      b.label("today", "今天，12 月 16 日", 20, 288, 310, 21, 700);
      b.place("ios-agenda", 20, 322, { Calendar: "AllDay" });
      b.place("ios-agenda", 20, 414);
      b.place(
        "ios-agenda",
        20,
        506,
        { Calendar: "Personal" },
        { title: "午间慢跑", place: "滨江公园", start: "12:00", end: "12:30" },
      );
      b.place(
        "ios-agenda",
        20,
        598,
        { Calendar: "Work" },
        { title: "远程评审", place: "视频会议", start: "15:00", end: "16:00" },
      );
      b.place("ios-calendar-bar", 20, 748);
    },
    true,
  ),
  phone(
    "event",
    "新建日程",
    "Event · 分组表单、全天开关、起止时间与邀请人",
    (b) => {
      b.place("ios-sheet-title", 0, 52);
      b.panel("subject", 20, 140, 350, 105);
      b.place("ios-form-field", 20, 140, { State: "Filled" });
      b.separator(192, 67, 303);
      b.place("ios-form-field", 20, 193, { Field: "Location" });
      b.panel("duration", 20, 271, 350, 168);
      b.label("all-day", "全天", 36, 298, 120, 16);
      b.place("toggle", 302, 282, { Value: "Off" });
      b.separator(325, 36, 334);
      b.place("ios-date-row", 20, 326);
      b.separator(382, 36, 334);
      b.place("ios-date-row", 20, 383, {}, { label: "结束", time: "10:15" });
      b.panel("options", 20, 465, 350, 211);
      ["Calendar", "Guests", "Alert", "Repeat"].forEach((Type, i) => {
        if (i) b.separator(464 + 53 * i, 36, 334);
        b.place("ios-option-row", 20, 465 + i * 53, { Type });
      });
      b.panel("notes", 20, 702, 350, 52);
      b.place("ios-form-field", 20, 702, { Field: "Note" });
      b.label(
        "footer",
        "日程会同步到你的工作日历。",
        36,
        778,
        318,
        13,
        400,
        "secondaryLabel",
      );
    },
    true,
  ),
  phone(
    "reminders",
    "提醒事项",
    "Reminders · 智能列表、逾期、标记和已完成事项",
    (b) => {
      b.place(
        "ios-large-title",
        0,
        54,
        { Actions: "Tasks" },
        { title: "提醒事项" },
      );
      b.place("ios-search-bar", 20, 136);
      ["Today", "Scheduled", "Flagged", "Completed"].forEach((Type, i) =>
        b.place(
          "ios-smart-list",
          20 + (i % 2) * 181,
          196 + Math.floor(i / 2) * 100,
          { Type },
        ),
      );
      b.label("today", "今天", 20, 426, 228, 24, 700, "accent");
      b.label(
        "count",
        "4 项",
        254,
        426,
        116,
        15,
        500,
        "secondaryLabel",
        "right",
      );
      b.panel("tasks", 10, 450, 370, 292, 18);
      ["Overdue", "Pending", "Flagged", "Done"].forEach((State, i) =>
        b.place(
          "ios-reminder",
          20,
          452 + i * 72,
          { State },
          {
            title: [
              "确认民宿预订",
              "整理拍摄清单",
              "归还租赁镜头",
              "备份原始照片",
            ][i],
            detail: [
              "昨天 18:00  ·  个人",
              "10:30  ·  工作",
              "16:00  ·  工作",
              "08:30  ·  个人",
            ][i],
          },
        ),
      );
      b.place("ios-new-item", 20, 760);
    },
    true,
  ),
  phone(
    "health",
    "健康摘要",
    "Health · 步数、睡眠、心率、每周趋势与底部导航",
    (b) => {
      b.label("heading", "摘要", 20, 88, 250, 34, 700);
      b.avatar("account", "周", 326, 66, 44, "teal");
      b.label(
        "date",
        "12 月 16 日 星期三",
        20,
        128,
        260,
        15,
        500,
        "secondaryLabel",
      );
      b.label("edit", "编辑", 286, 128, 84, 15, 500, "accent", "right");
      ["Steps", "Sleep", "Heart"].forEach((Metric, i) =>
        b.place("ios-metric", 20, 143 + i * 129, { Metric }),
      );
      b.place("ios-trend", 20, 530);
      b.place("ios-health-tabs", 20, 748);
    },
    true,
  ),

  phone(
    "welcome",
    "首次引导",
    "Onboarding · 欢迎页、分层插画、功能介绍与开始按钮",
    (b) => {
      b.label("skip", "跳过", 290, 73, 80, 16, 500, "accent", "right");
      landscape(b, "cover", 20, 112, 350, 196);
      b.label(
        "heading",
        "欢迎使用山野",
        20,
        366,
        350,
        32,
        700,
        "text",
        "center",
      );
      ["Library", "Sync", "Privacy"].forEach((Feature, i) =>
        b.place("ios-feature", 28, 420 + i * 80, { Feature }),
      );
      b.place("page-control", 155, 685);
      b.place("ios-primary-action", 20, 738, {}, { root: "开始记录" });
    },
  ),
  phone(
    "login",
    "手机号登录",
    "Sign in · 账号输入、服务条款、短信验证与数字键盘",
    (b) => {
      b.tools("back", ["back"], 28, 76);
      b.label("help", "帮助", 270, 76, 100, 16, 500, "accent", "right");
      b.label("heading", "登录山野", 24, 161, 342, 32, 700);
      b.label(
        "hint",
        "输入手机号码，接收短信验证码。",
        24,
        213,
        342,
        16,
        400,
        "secondaryLabel",
      );
      b.place("ios-account", 20, 266);
      b.place("checkbox", 24, 348, { Value: "On" });
      b.label("agree", "已阅读并同意", 62, 362, 100, 14, 400, "secondaryLabel");
      b.label("terms", "用户协议与隐私政策", 160, 362, 206, 14, 500, "accent");
      b.place("ios-primary-action", 20, 406, {}, { root: "获取验证码" });
      b.label(
        "alternative",
        "使用邮箱登录",
        20,
        500,
        350,
        16,
        500,
        "accent",
        "center",
      );
      b.panel("keyboard-backdrop", 0, 552, 390, 292, 0, "secondary");
      b.place("ios-number-pad", 0, 552);
    },
  ),
  phone(
    "subscription",
    "会员订阅",
    "Subscription · 权益说明、年付月付套餐、试用与恢复购买",
    (b) => {
      b.tools("close", ["close"], 32, 76, 44, "secondaryLabel");
      b.label("restore", "恢复购买", 230, 76, 140, 15, 500, "accent", "right");
      b.disc("symbol", 157, 108, 76, "tint");
      b.icon("sparkles", "sparkles", 174, 125, 42, b.theme.accent);
      b.label("heading", "山野会员", 20, 224, 350, 32, 700, "text", "center");
      b.place(
        "ios-feature",
        28,
        268,
        { Feature: "Sync" },
        { title: "原画质云端备份", detail: "享受 100 GB 私人存储空间。" },
      );
      b.place("ios-feature", 28, 344, { Feature: "Share" });
      b.place("ios-plan", 20, 450);
      b.place("ios-plan", 20, 540, { Period: "Monthly", State: "Default" });
      b.label(
        "notice",
        "试用结束后按年续订，可随时取消。",
        20,
        658,
        350,
        14,
        400,
        "secondaryLabel",
        "center",
      );
      b.place("ios-primary-action", 20, 696, {}, { root: "免费试用 7 天" });
      b.label(
        "legal",
        "订阅条款     ·     隐私政策",
        20,
        782,
        350,
        13,
        500,
        "secondaryLabel",
        "center",
      );
    },
  ),
  phone(
    "lock",
    "锁屏与实时活动",
    "Lock Screen · 液态玻璃、天气、实时行程、通知和快捷操作",
    (b) => {
      tidalWallpaper(b);
      b.place("ios-island", 132, 10, { Activity: "Idle" });
      b.label(
        "date",
        "12 月 16 日  星期三",
        20,
        100,
        350,
        19,
        600,
        "text",
        "center",
      );
      const clock = b.label(
        "time",
        "9:41",
        0,
        180,
        390,
        146,
        720,
        "text",
        "center",
      );
      Object.assign(clock.style, {
        height: 196,
        letterSpacing: -5,
        fontFamily: "ui-rounded, system-ui, sans-serif",
        color: "#f9fdff",
        colorOpacity: 0.77,
        fill: "#ffffff",
        fillOpacity: 0.5,
        paints: [
          {
            id: "clock-light",
            visible: true,
            color: "#ffffff",
            opacity: 0.38,
            gradient: mediaGradient(["#fbffff", "#c8f0ff", "#ffffff"], 52),
          },
        ],
        gradient: mediaGradient(
          ["#ffffff", "#e8ffff", "#bbd1ff", "#ffffff"],
          132,
        ),
        fillBlendMode: "pass-through",
        textEffectClip: "glyphs",
        shadows: [
          {
            x: 0,
            y: 4,
            blur: 18,
            spread: 0,
            color: "#102746",
            opacity: 0.22,
            inset: false,
          },
          {
            x: 1,
            y: 1,
            blur: 1.5,
            spread: 0,
            color: "#ffffff",
            opacity: 1,
            inset: true,
          },
          {
            x: -1,
            y: -1,
            blur: 1,
            spread: 0,
            color: "#ffffff",
            opacity: 0.79,
            inset: true,
          },
          {
            x: -2,
            y: -4,
            blur: 6,
            spread: 0,
            color: "#0a1c65",
            opacity: 0.18,
            inset: true,
          },
        ],
      });
      b.place("ios-lock-widget", 20, 278);
      b.place("ios-lock-widget", 201, 278, { Kind: "Calendar" });
      b.place("ios-live", 20, 430);
      b.place("ios-lock-notice", 20, 578);
      b.place("ios-lock-controls", 32, 734);
    },
  ),
  monthLayout,
  homeLayout,
];

/** Large, editable artwork continues underneath the floating tab bar. */
export function drawExplore(b: Parameters<MobileLayout["draw"]>[0]) {
  const t = b.theme;
  b.place("status-bar", 0, 0);
  b.place("ios-island", 132, 10, { Activity: "Idle" });
  b.label("title", "发现", 20, 91, 260, 34, 700);
  b.avatar("profile", "满", 330, 71, 40, "teal");
  b.place("ios-search-bar", 20, 136);
  landscape(b, "sunrise", 20, 202, 350, 232);
  b.box("save", 310, 218, 44, 44, {
    radius: 22,
    fill: t.surface,
    fillOpacity: 0.84,
    backdropBlur: 16,
    liquidGlass: { ...glassPresets.clear },
  }).name = "液态玻璃 · 收藏";
  b.icon("heart", "heart", 321, 229, 22);
  b.label(
    "caption",
    "本周精选     /     户外摄影",
    20,
    462,
    306,
    13,
    600,
    "teal",
  );
  b.label("headline", "清晨六点，北岸见", 20, 496, 350, 24, 700);
  b.label(
    "subheading",
    "林小满   ·   12 张照片   ·   5 分钟阅读",
    20,
    530,
    350,
    14,
    400,
    "secondaryLabel",
  );
  landscape(b, "dusk", 20, 569, 350, 244, true);
  b.place("tab-bar", 16, 727, { Selected: "Explore", Material: "Glass" });
  b.place("home-indicator", 0, 810);
}

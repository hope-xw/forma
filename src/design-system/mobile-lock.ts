import { component } from "./mobile-detail";

const system = "iOS · 系统";
export const lockDefinitions = [
  component(
    "ios-island",
    "实时状态 Dynamic Island",
    system,
    "灵动岛风格状态胶囊，待机、播放与计时",
    126,
    36,
    { Activity: ["Timer", "Music", "Idle"] },
    (b, p) => {
      const idle = p.Activity === "Idle",
        timer = p.Activity === "Timer";
      Object.assign(b.root.style, {
        fill: b.theme.island,
        radius: 18,
        width: idle ? 126 : 186,
      });
      if (idle) return;
      const color = timer ? "#ffb963" : "#78e7ca";
      b.icon("status", timer ? "clock" : "headphones", 12, 8, 20, color);
      if (timer)
        b.label(
          "time",
          "08:24",
          104,
          18,
          68,
          15,
          600,
          "text",
          "right",
        ).style.color = color;
      else
        [8, 16, 10, 20, 14, 6].forEach((h, i) =>
          b.box("beat-" + i, 145 + i * 5, 18 - h / 2, 3, h, {
            fill: color,
            radius: 1.5,
          }),
        );
    },
  ),
  component(
    "ios-live",
    "实时活动 Live Activity",
    system,
    "锁屏出行进度与到达状态",
    350,
    136,
    { State: ["EnRoute", "Arrived"] },
    (b, p, t) => {
      const arrived = p.State === "Arrived";
      b.glass();
      b.root.style.radius = 26;
      b.icon("location", "pin", 18, 16, 20, t.teal);
      b.label("title", "山野出行", 46, 26, 178, 15, 600, "teal");
      b.label(
        "status",
        arrived ? "已到达" : "还有 8 分钟",
        196,
        26,
        134,
        15,
        600,
        "teal",
        "right",
      );
      b.label("destination", "北岸码头", 18, 63, 176, 22, 700);
      b.label("eta", "09:49", 208, 63, 124, 22, 600, "text", "right");
      b.box("track", 24, 102, 302, 5, { fill: t.border, radius: 2 });
      b.box("progress", 24, 102, arrived ? 302 : 212, 5, {
        fill: t.teal,
        radius: 2,
      });
      b.disc("start", 18, 98, 13, "teal");
      b.disc("end", 319, 98, 13, arrived ? "teal" : "muted");
      b.disc("position", arrived ? 310 : 221, 89, 30, "teal");
      b.icon("arrow", "forward", arrived ? 316 : 227, 95, 18, t.onAccent);
    },
  ),
  component(
    "ios-lock-widget",
    "锁屏小组件 Lock Widget",
    system,
    "紧凑日程、天气与电量卡片",
    169,
    70,
    { Kind: ["Weather", "Calendar", "Battery"] },
    (b, p, t) => {
      b.glass();
      b.root.style.radius = 20;
      const i = ["Weather", "Calendar", "Battery"].indexOf(p.Kind);
      b.icon(
        "icon",
        (["sun", "calendar", "activity"] as const)[i],
        12,
        21,
        28,
        [t.orange, t.danger, t.teal][i],
      );
      b.label("title", ["12° 晴", "10:30", "86%"][i], 50, 23, 111, 18, 600);
      b.label(
        "detail",
        ["最高 16°  最低 8°", "码头集合", "手机电量"][i],
        50,
        49,
        114,
        12,
        400,
        "secondaryLabel",
      );
    },
  ),
  component(
    "ios-lock-notice",
    "锁屏通知 Notification",
    system,
    "信息、日历与隐私隐藏状态",
    350,
    88,
    { Kind: ["Message", "Calendar", "Private"] },
    (b, p, t) => {
      b.glass();
      b.root.style.radius = 24;
      const i = ["Message", "Calendar", "Private"].indexOf(p.Kind);
      b.box("badge", 14, 23, 42, 42, {
        radius: 13,
        fill: [t.teal, t.danger, t.indigo][i],
      });
      b.icon(
        "icon",
        (["mail", "calendar", "lock"] as const)[i],
        23,
        32,
        24,
        t.onAccent,
      );
      b.label("title", ["林小满", "日历", "信息"][i], 70, 28, 180, 16, 600);
      b.label("time", "刚刚", 252, 28, 80, 13, 400, "secondaryLabel", "right");
      b.label(
        "message",
        ["别忘了带上三脚架。", "30 分钟后 · 码头集合", "收到 1 条新通知"][i],
        70,
        58,
        268,
        15,
      );
    },
  ),
  component(
    "ios-lock-controls",
    "锁屏快捷操作 Lock Controls",
    system,
    "锁屏左右快捷图标，摄影、专注与录音",
    326,
    52,
    { Pair: ["Photo", "Focus"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      const photo = p.Pair === "Photo";
      ([photo ? "sun" : "moon", photo ? "photo" : "mic"] as const).forEach(
        (icon, i) => {
          const n = b.disc("background-" + i, i * 274, 0, 52, "text");
          Object.assign(n.style, {
            fillOpacity: 0.15,
            backdropBlur: 18,
            stroke: t.border,
            strokeWidth: 1,
          });
          b.icon("icon-" + i, icon, i * 274 + 13, 13, 26, t.text);
        },
      );
    },
  ),
];

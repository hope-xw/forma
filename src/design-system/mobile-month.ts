import type { MobileLayout, MobileDrawing } from "./mobile-layout";
import { systemFont } from "./mobile-screen";

const week = 107;
const column = 393 / 7;
const start = 149;
const lunar =
  "廿四 廿五 廿六 廿七 廿八 廿九 三十 腊月 初二 初三 初四 初五 初六 初七 初八 初九 初十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 廿一 廿二 廿三 廿四 廿五 廿六 廿七 廿八 廿九 正月".split(
    " ",
  );
const tones = {
  task: ["#f1f1f2", "#696971", "#29292d", "#bcbcc4", "#50b8f3"],
  holiday: ["#ffe4ca", "#855522", "#58361b", "#ffe0ba", "#fe912c"],
  work: ["#dfedff", "#095383", "#113c62", "#bee3ff", "#1a9cf8"],
  show: ["#f7e6ff", "#88198a", "#57255f", "#ffcdff", "#d83dda"],
  birthday: ["#ffd1d5", "#901321", "#621e2c", "#ffdee0", "#ff333c"],
  travel: ["#f2e6df", "#664835", "#503326", "#f3d6c3", "#b77f5c"],
} as const;

type Event = [keyof typeof tones, string, number?];
const occasions: Partial<Record<number, Event>> = {
  1: ["holiday", "元旦（休）", 2],
  3: ["holiday", "元旦（休）"],
  5: ["holiday", "小寒"],
  8: ["birthday", "小北生日"],
  10: ["work", "设计分享"],
  15: ["travel", "海边骑行"],
  20: ["holiday", "大寒"],
  22: ["birthday", "小满生日"],
  24: ["travel", "预订民宿"],
  25: ["travel", "出发"],
  31: ["holiday", "市集"],
};
const extra: Partial<Record<number, Event>> = {
  1: ["travel", "冬日旅行"],
  8: ["work", "读书会"],
  15: ["show", "新展开幕"],
  19: ["task", "借画册"],
};
const reminders = [
  "晨间慢跑",
  "读书笔记",
  "速写练习",
  "整理素材",
  "练习口语",
  "每日打卡",
  "晚间阅读",
];

// A separate frame for each event makes colour, icon and title movable
// together, including the multi-day strip crossing the first weekend.
function chip(
  b: MobileDrawing,
  parent: string,
  day: number,
  row: number,
  event: Event,
) {
  const [type, title, span = 1] = event;
  const dark = b.appearance === "Dark";
  const task = type === "task";
  const [lightFill, lightInk, darkFill, darkInk, dot] = tones[type];
  const x = ((day + 4) % 7) * column + 1.6,
    w = column * span - 3;
  const key = "event-" + day + "-" + row;
  b.add(
    "frame",
    key,
    parent,
    {
      x,
      y: 50 + row * 16.7,
      width: w,
      height: 14,
      fill: dark ? darkFill : lightFill,
      radius: task ? 3 : 7,
    },
    title,
  );
  const icon = type !== "work" && day !== 3;
  if (icon) {
    b.box(
      key + "-dot",
      2.5,
      2.6,
      8.8,
      8.8,
      task
        ? {
            radius: 4.4,
            fillOpacity: 0,
            strokeWidth: 1,
            stroke: dot,
            opacity: 0.7,
          }
        : { radius: 4.4, fill: dot },
      key,
    );
    if (!task) {
      const symbol =
        type === "holiday"
          ? "star"
          : type === "birthday"
            ? "heart"
            : type === "show"
              ? "photo"
              : "calendar";
      const glyph = b.icon(
        key + "-symbol",
        symbol,
        3.9,
        4,
        6,
        b.theme.whiteInk,
        key,
      );
      glyph.vector!.paths[0].fill = symbol === "star" || symbol === "heart";
    }
  }
  const inset = icon ? 13 : 3;
  b.text(
    key + "-title",
    title,
    inset,
    0,
    w - inset - 1,
    9.2,
    {
      color: dark ? darkInk : lightInk,
      fontFamily: systemFont,
      fontWeight: task ? 450 : 600,
      lineHeight: 14,
      height: 14,
      letterSpacing: -0.15,
      colorOpacity: task ? 0.73 : 1,
    },
    key,
  );
}

function drawMonth(b: MobileDrawing) {
  const dark = b.appearance === "Dark";
  const { paper, ink } = b.theme;
  const muted = dark ? "#a1a1aa" : "#8b8b90";
  b.root.style.fill = paper;
  b.root.style.radius = 0;
  const number = (
    key: string,
    label: string,
    cx: number,
    cy: number,
    w: number,
    size: number,
    weight: number,
    color: string,
    parent = "root",
    h = Math.ceil(size * 1.18),
  ) =>
    b.text(
      key,
      label,
      cx - w / 2,
      cy - h / 2,
      w,
      size,
      {
        height: h,
        lineHeight: h,
        color,
        fontFamily: systemFont,
        fontWeight: weight,
        textAlign: "center",
        letterSpacing: -size * 0.018,
      },
      parent,
    );
  const rule = (
    key: string,
    x: number,
    y: number,
    w: number,
    parent = "root",
  ) =>
    b.box(
      key,
      x,
      y,
      w,
      1,
      { fill: ink, fillOpacity: dark ? 0.22 : 0.115 },
      parent,
    );
  [..."SMTWTFS"].forEach((label, i) =>
    number(
      "week-" + i,
      label,
      (i + 0.5) * column,
      110.5,
      40,
      9,
      600,
      i > 0 && i < 6 ? ink : muted,
    ),
  );
  rule("weekday-rule", 0, 118, 393);
  for (let i = 0; i < 7; i++) {
    const id = "row-" + i;
    const y = start + week * i + (i === 6 ? 22 : 0);
    b.add(
      "frame",
      id,
      "root",
      { y, width: 393, height: i === 6 ? 852 - y : week, fillOpacity: 0 },
      i === 6 ? "二月" : "一月 · 第 " + (i + 1) + " 行",
    );
    const first = i === 0 ? 5 : i === 6 ? 1 : 0;
    const left = first * column;
    rule(
      id + "-rule",
      i === 0 || i === 6 ? left : 18,
      0,
      i === 0 ? 393 - left : i === 6 ? 393 - left : 375,
      id,
    );
    if (i !== 6)
      number(
        id + "-count",
        i ? String(i) : "52",
        i ? 12 : left - 8,
        y + 0.5,
        16,
        9.5,
        500,
        muted,
      );
    if (!i || i === 6)
      number(
        id + "-month",
        i ? "Feb" : "Jan",
        left + column / 2,
        y - 12,
        54,
        18,
        600,
        ink,
      );
    for (let col = first; col < (i === 5 ? 1 : 7); col++) {
      const day = i === 6 ? 31 + col : 7 * i + col - 4;
      const cx = (col + 0.5) * column;
      const dayColor = col === 0 || col === 6 ? muted : ink;
      number(
        "day-" + day,
        day > 31 ? String(day - 31) : String(day),
        cx,
        20,
        32,
        16.3,
        600,
        dayColor,
        id,
      );
      number(
        "lunar-" + day,
        lunar[day - 1],
        cx,
        33,
        40,
        9.2,
        450,
        dayColor,
        id,
        10,
      );
      if (day === 8)
        b.box("festival", cx - 10, 40, 20, 1, { fill: "#fa3946" }, id);
      if (day < 4 || day === 31 || day >= 36)
        number(
          "rest-" + day,
          day === 31 ? "班" : "休",
          cx + 17,
          12,
          15,
          9.2,
          500,
          dark ? "#ffbd72" : "#93551e",
          id,
        );
      if (day > 31 || day === 2) continue;
      const primary = occasions[day],
        more = extra[day];
      const events: Event[] = [
        primary ?? ["task", reminders[(day + 2) % 7]],
        more ?? ["task", reminders[(day + 5) % 7]],
      ];
      const overflow =
        day === 31
          ? 0
          : day === 1
            ? 4
            : day % 7 === 1
              ? 3
              : [0, 4, 5].includes(day % 7) || day === 3
                ? 2
                : 0;
      if (!overflow && day !== 31) events.push(["task", reminders[day % 7]]);
      events.forEach((event, row) => chip(b, id, day, row, event));
      if (overflow)
        number("more-" + day, "+" + overflow, cx, 91, 35, 9.2, 400, muted, id);
    }
  }
  chip(b, "row-0", 2, 1, ["task", "晨间慢跑"]);
  b.place("ios-screen-status", 0, 0);
  b.place("ios-month-header", 0, 53);
  b.place("ios-date-button", 25, 784);
  b.place("ios-month-tools", 122, 784);
  b.place("ios-round-action", 324, 784);
}

export const monthLayout: MobileLayout = {
  id: "ios-month",
  name: "手机 · 月历与浮动工具栏",
  device: "iOS",
  width: 393,
  height: 852,
  description: "Calendar · 月视图、周数、农历、跨日事件与三组液态玻璃工具",
  draw: drawMonth,
};

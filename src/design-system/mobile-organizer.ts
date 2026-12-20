import { component, type DetailBuilder, type Tint } from "./mobile-detail";

const planner = "iOS · 效率";
const health = "iOS · 健康";

export function week(
  b: DetailBuilder,
  x: number,
  y: number,
  step: number,
  selected: number,
  role: Tint,
) {
  Array.from("一二三四五六日").forEach((day, i) => {
    const left = x + step * i;
    b.label(
      "weekday-" + i,
      day,
      left,
      y + 12,
      step,
      12,
      500,
      "secondaryLabel",
      "center",
    );
    if (i === selected)
      b.disc("selected", left + step / 2 - 17, y + 27, 34, role);
    b.label(
      "date-" + i,
      String(14 + i),
      left,
      y + 44,
      step,
      17,
      i === selected ? 600 : 400,
      i === selected ? "onAccent" : "text",
      "center",
    );
    if ([0, 2, 4, 5].includes(i))
      b.disc(
        "dot-" + i,
        left + step / 2 - 2,
        y + 66,
        4,
        i === selected ? role : "muted",
      );
  });
}

export const organizerDefinitions = [
  component(
    "ios-week",
    "周历 Week Calendar",
    planner,
    "按周选择日期，包含今天、周末和日程圆点",
    350,
    78,
    { Selection: ["Today", "Weekend"] },
    (b, p) => {
      b.root.style.fillOpacity = 0;
      week(b, 0, 0, 50, p.Selection === "Today" ? 2 : 5, "danger");
    },
  ),
  component(
    "ios-agenda",
    "日程行 Agenda Event",
    planner,
    "工作、个人、全天日程与地点",
    350,
    80,
    { Calendar: ["Work", "Personal", "AllDay"] },
    (b, p, t) => {
      const all = p.Calendar === "AllDay",
        work = p.Calendar === "Work";
      b.root.style.radius = 16;
      b.label(
        "start",
        all ? "全天" : "09:30",
        10,
        all ? 40 : 27,
        64,
        15,
        600,
        "text",
        "center",
      );
      if (!all)
        b.label(
          "end",
          "10:15",
          10,
          53,
          64,
          13,
          400,
          "secondaryLabel",
          "center",
        );
      b.box("stripe", 84, 16, 4, 48, {
        radius: 2,
        fill: all ? t.orange : work ? t.indigo : t.teal,
      });
      b.label(
        "title",
        work ? "设计例会" : all ? "小满的生日" : "湖边散步",
        104,
        27,
        222,
        16,
        600,
      );
      b.icon(
        "location",
        all ? "calendar" : "pin",
        104,
        46,
        15,
        t.secondaryLabel,
      );
      b.label(
        "place",
        work ? "三楼 · 会议室 A" : all ? "生日历" : "北岸公园",
        125,
        54,
        200,
        13,
        400,
        "secondaryLabel",
      );
    },
  ),
  component(
    "ios-calendar-bar",
    "日历底栏 Calendar Bar",
    planner,
    "玻璃悬浮工具栏，今天、日历、收件箱和未读徽标",
    350,
    54,
    { Inbox: ["Unread", "Empty"] },
    (b, p) => {
      b.glass();
      b.root.style.radius = 27;
      ["今天", "日历", "收件箱"].forEach((name, i) =>
        b.label(
          "action-" + i,
          name,
          8 + i * 111,
          27,
          110,
          16,
          500,
          "accent",
          "center",
        ),
      );
      if (p.Inbox === "Unread") b.disc("badge", 311, 14, 7, "danger");
    },
  ),
  component(
    "ios-sheet-title",
    "表单标题 Sheet Header",
    planner,
    "模态编辑、取消、添加与保存禁用态",
    390,
    76,
    { Mode: ["Create", "Edit", "Disabled"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      b.box("handle", 174, 6, 42, 5, { fill: t.muted, radius: 3 });
      b.label("cancel", "取消", 20, 45, 70, 17, 400, "accent");
      b.label(
        "title",
        p.Mode === "Edit" ? "编辑日程" : "新建日程",
        100,
        45,
        190,
        17,
        600,
        "text",
        "center",
      );
      b.label(
        "save",
        p.Mode === "Edit" ? "完成" : "添加",
        300,
        45,
        70,
        17,
        600,
        p.Mode === "Disabled" ? "muted" : "accent",
        "right",
      );
    },
  ),
  component(
    "ios-form-field",
    "分组输入 Form Field",
    planner,
    "iPhone 表单，标题、位置、备注和已填状态",
    350,
    52,
    { Field: ["Title", "Location", "Note"], State: ["Empty", "Filled"] },
    (b, p, t) => {
      const loc = p.Field === "Location",
        note = p.Field === "Note",
        filled = p.State === "Filled";
      b.root.style.radius = 14;
      const value = loc
        ? "三楼 · 会议室 A"
        : note
          ? "带上第二版样稿"
          : "设计例会";
      b.icon(
        "icon",
        loc ? "pin" : note ? "document" : "compose",
        15,
        16,
        20,
        t.secondaryLabel,
      );
      b.label(
        "value",
        filled ? value : loc ? "位置或视频通话" : note ? "备注" : "标题",
        47,
        26,
        285,
        16,
        400,
        filled ? "text" : "secondaryLabel",
      );
      b.control("textfield", filled ? value : "");
      b.root.control!.label = loc ? "位置" : note ? "备注" : "日程标题";
    },
  ),
  component(
    "ios-date-row",
    "日期时间 Date Row",
    planner,
    "内联日期、时间与展开选中态",
    350,
    56,
    { Focus: ["None", "Date", "Time"] },
    (b, p, t) => {
      b.root.style.radius = 14;
      b.label("label", "开始", 16, 28, 80, 16);
      b.box("date-bg", 113, 11, 136, 34, {
        radius: 8,
        fill: p.Focus === "Date" ? t.tint : t.secondary,
      });
      b.box("time-bg", 258, 11, 76, 34, {
        radius: 8,
        fill: p.Focus === "Time" ? t.tint : t.secondary,
      });
      b.label(
        "date",
        "12 月 16 日 周三",
        113,
        28,
        136,
        15,
        400,
        p.Focus === "Date" ? "accent" : "text",
        "center",
      );
      b.label(
        "time",
        "09:30",
        258,
        28,
        76,
        16,
        500,
        p.Focus === "Time" ? "accent" : "text",
        "center",
      );
    },
  ),
  component(
    "ios-option-row",
    "选项行 Option Row",
    planner,
    "日历、提醒时间、重复与邀请人",
    350,
    52,
    { Type: ["Calendar", "Alert", "Repeat", "Guests"] },
    (b, p, t) => {
      const i = ["Calendar", "Alert", "Repeat", "Guests"].indexOf(p.Type);
      b.root.style.radius = 14;
      b.label("title", ["日历", "提醒", "重复", "受邀人"][i], 16, 26, 106, 16);
      if (!i) b.disc("calendar", 244, 20, 12, "indigo");
      b.label(
        "value",
        ["工作", "提前 15 分钟", "每周", "无"][i],
        132,
        26,
        176,
        16,
        400,
        "secondaryLabel",
        "right",
      );
      b.icon("chevron", "forward", 318, 17, 18, t.muted);
    },
  ),
  component(
    "ios-reminder",
    "提醒事项 Reminder",
    planner,
    "圆形勾选、逾期时间、优先级与完成状态",
    350,
    72,
    { State: ["Pending", "Overdue", "Flagged", "Done"] },
    (b, p, t) => {
      const done = p.State === "Done",
        late = p.State === "Overdue";
      b.root.style.fillOpacity = 0;
      b.disc("circle", 2, 23, 25, done ? "accent" : late ? "danger" : "muted");
      b.disc("inside", 4, 25, 21, "surface");
      if (done) b.disc("completed", 7, 28, 15, "accent");
      b.label(
        "title",
        "整理拍摄清单",
        40,
        23,
        275,
        17,
        500,
        done ? "secondaryLabel" : "text",
      );
      b.label(
        "detail",
        late ? "昨天 18:00  ·  个人" : "10:30  ·  工作",
        40,
        49,
        270,
        14,
        400,
        late ? "danger" : "secondaryLabel",
      );
      if (p.State === "Flagged") b.icon("flag", "flag", 326, 24, 22, t.orange);
      b.separator(71, 40, 310);
    },
  ),
  component(
    "ios-smart-list",
    "智能列表 Smart List",
    planner,
    "日期、计划、旗标和完成数量摘要",
    169,
    88,
    { Type: ["Today", "Scheduled", "Flagged", "Completed"] },
    (b, p, t) => {
      const i = ["Today", "Scheduled", "Flagged", "Completed"].indexOf(p.Type);
      const role = (["accent", "danger", "orange", "teal"] as const)[i];
      b.root.style.radius = 16;
      b.disc("badge", 14, 12, 32, role);
      b.icon(
        "icon",
        (["calendar", "clock", "flag", "check"] as const)[i],
        21,
        19,
        18,
        t.onAccent,
      );
      b.label(
        "count",
        ["4", "12", "2", "18"][i],
        72,
        29,
        81,
        27,
        700,
        "text",
        "right",
      );
      b.label(
        "title",
        ["今天", "计划", "旗标", "已完成"][i],
        14,
        65,
        143,
        15,
        600,
        "secondaryLabel",
      );
    },
  ),
  component(
    "ios-new-item",
    "新建操作 Add Item",
    planner,
    "新提醒与添加列表、快捷编辑工具",
    350,
    48,
    { Action: ["New", "Editing"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      if (p.Action === "Editing")
        b.tools(
          "edit",
          ["calendar", "pin", "flag", "photo", "tag"],
          24,
          24,
          75,
        );
      else {
        b.disc("add", 0, 10, 28, "accent");
        b.icon("plus", "plus", 3, 13, 22, t.onAccent);
        b.label("new", "新提醒事项", 36, 24, 176, 16, 600, "accent");
        b.label("list", "添加列表", 222, 24, 128, 16, 400, "accent", "right");
      }
    },
  ),
  component(
    "ios-metric",
    "健康指标 Vital Metric",
    health,
    "步数、睡眠时长与静息心率，含可编辑迷你趋势图",
    350,
    122,
    { Metric: ["Steps", "Sleep", "Heart"] },
    (b, p, t) => {
      const i = ["Steps", "Sleep", "Heart"].indexOf(p.Metric);
      const role = (["orange", "indigo", "danger"] as const)[i];
      b.root.style.radius = 18;
      b.icon(
        "icon",
        (["activity", "moon", "heart"] as const)[i],
        16,
        15,
        19,
        t[role],
      );
      b.label(
        "title",
        ["步数", "睡眠", "静息心率"][i],
        42,
        25,
        145,
        15,
        600,
        role,
      );
      b.label(
        "time",
        ["09:38", "07:20", "08:55"][i],
        232,
        25,
        80,
        13,
        400,
        "secondaryLabel",
        "right",
      );
      b.icon("disclosure", "forward", 318, 17, 16, t.muted);
      b.label(
        "number",
        ["6,248", "7 小时 42", "62"][i],
        16,
        80,
        165,
        i === 1 ? 26 : 32,
        700,
      );
      b.label(
        "unit",
        ["步", "分钟", "次/分"][i],
        [120, 142, 65][i],
        86,
        50,
        14,
        500,
        "secondaryLabel",
      );
      const series = [
        [16, 27, 22, 39, 33, 42, 28, 47, 51, 42, 34, 54],
        [36, 46, 39, 28, 43, 35, 46, 33, 40, 48, 41, 44],
        [32, 38, 25, 32, 44, 36, 40, 31, 28, 35, 30, 24],
      ][i];
      series.forEach((h, j) =>
        b.box("bar-" + j, 205 + j * 11, 102 - h, 7, h, {
          radius: 3,
          fill: t[role],
          opacity: j === 11 ? 1 : 0.48,
        }),
      );
    },
  ),
  component(
    "ios-trend",
    "每周趋势 Weekly Chart",
    health,
    "周柱状图，步数与锻炼时间，带平均线和今日标记",
    350,
    215,
    { Metric: ["Steps", "Exercise"] },
    (b, p, t) => {
      const steps = p.Metric === "Steps",
        role = steps ? "orange" : "teal";
      b.root.style.radius = 18;
      b.label("title", steps ? "每日步数" : "锻炼时间", 18, 26, 142, 17, 600);
      b.label(
        "average",
        steps ? "平均 6,840 步" : "平均 36 分钟",
        172,
        26,
        160,
        14,
        500,
        role,
        "right",
      );
      [62, 117, 172].forEach((y) => b.separator(y, 18, 314));
      (steps
        ? [64, 104, 71, 93, 48, 76, 68]
        : [79, 53, 86, 70, 96, 53, 67]
      ).forEach((h, i) => {
        b.box("day-" + i, 29 + 45 * i, 172 - h, 22, h, {
          radius: 6,
          fill: t[role],
          opacity: i === 6 ? 1 : 0.46,
        });
        b.label(
          "weekday-" + i,
          "四五六日一二三"[i],
          18 + 45 * i,
          191,
          44,
          12,
          500,
          i === 6 ? role : "secondaryLabel",
          "center",
        );
      });
      b.box("mean", 18, 97, 314, 1, { fill: t[role] });
    },
  ),
];

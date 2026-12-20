import { component } from "./mobile-detail";

const category = "iPadOS · 日历";
export const calendarDefinitions = [
  component(
    "ipad-month",
    "迷你月历 Month Calendar",
    category,
    "iPad 日历侧栏与弹出选择，选中日期和日程标记",
    224,
    254,
    { Selection: ["Today", "Weekend"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      b.label("month", "12 月", 6, 20, 108, 18, 700);
      b.tools("page", ["back", "forward"], 170, 20, 36, "danger");
      Array.from("一二三四五六日").forEach((day, i) =>
        b.label(
          "week-" + i,
          day,
          i * 32,
          58,
          32,
          12,
          500,
          "secondaryLabel",
          "center",
        ),
      );
      const selected = p.Selection === "Today" ? 16 : 19;
      for (let day = 1; day <= 31; day++) {
        const x = (day % 7) * 32,
          y = 88 + Math.floor(day / 7) * 36;
        if (day === selected) b.disc("selected", x + 2, y - 14, 28, "danger");
        b.label(
          "date-" + day,
          String(day),
          x,
          y,
          32,
          14,
          day === selected ? 600 : 400,
          day === selected
            ? "onAccent"
            : day % 7 >= 5
              ? "secondaryLabel"
              : "text",
          "center",
        );
        if ([7, 14, 16, 18, 19, 24].includes(day))
          b.box("marker-" + day, x + 14, y + 14, 4, 4, {
            radius: 2,
            fill: t.danger,
          });
      }
    },
  ),
  component(
    "ipad-calendar-view",
    "日历视图 Calendar View",
    category,
    "日、周、月、年分段选择，预览可切换",
    264,
    36,
    { View: ["Week", "Day", "Month", "Year"] },
    (b, p, t) => {
      const labels = ["日", "周", "月", "年"];
      const selected = ["Day", "Week", "Month", "Year"].indexOf(p.View);
      Object.assign(b.root.style, { fill: t.secondary, radius: 18 });
      b.panel("active", 4 + selected * 64, 4, 64, 28, 14);
      labels.forEach((label, i) =>
        b.label(
          "label-" + i,
          label,
          4 + i * 64,
          18,
          64,
          14,
          i === selected ? 600 : 400,
          "text",
          "center",
        ),
      );
      b.control("segmented", selected, false, labels);
    },
  ),
  component(
    "ipad-event",
    "时间块 Calendar Event",
    category,
    "周视图短会与长日程，工作、个人与家庭分类",
    112,
    78,
    {
      Calendar: ["Work", "Personal", "Family"],
      Duration: ["Standard", "Long"],
    },
    (b, p, t) => {
      const long = p.Duration === "Long",
        i = ["Work", "Personal", "Family"].indexOf(p.Calendar);
      const role = (["indigo", "teal", "orange"] as const)[i];
      Object.assign(b.root.style, {
        height: long ? 128 : 78,
        fill: t[role],
        fillOpacity: 0.13,
        radius: 8,
      });
      b.box("line", 0, 0, 3, b.root.style.height, { fill: t[role], radius: 1 });
      b.label(
        "title",
        ["设计例会", "慢跑", "家庭聚会"][i],
        9,
        18,
        99,
        14,
        600,
        role,
      );
      b.label(
        "time",
        long ? "09:00 – 11:00" : "09:00 – 10:15",
        9,
        41,
        100,
        12,
        500,
        role,
      );
      if (long)
        b.label("place", "会议室 A", 9, 66, 100, 12, 400, "secondaryLabel");
    },
  ),
  component(
    "ios-health-tabs",
    "健康标签栏 Health Tabs",
    "iOS · 健康",
    "摘要、共享与浏览悬浮标签栏",
    350,
    64,
    { Selected: ["Summary", "Sharing", "Browse"] },
    (b, p, t) => {
      const selected = ["Summary", "Sharing", "Browse"].indexOf(p.Selected);
      b.glass();
      b.root.style.radius = 32;
      b.box("highlight", 7 + selected * 112, 6, 112, 52, {
        radius: 26,
        fill: t.tint,
      });
      (["heart", "person", "grid"] as const).forEach((icon, i) => {
        const role = selected === i ? "accent" : "secondaryLabel";
        b.icon("icon-" + i, icon, 52 + i * 112, 11, 22, t[role]);
        b.label(
          "label-" + i,
          ["摘要", "共享", "浏览"][i],
          7 + i * 112,
          45,
          112,
          11,
          600,
          role,
          "center",
        );
      });
    },
  ),
];

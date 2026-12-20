import { component } from "./mobile-detail";

const account = "iOS · 账户与订阅";
export const accountDefinitions = [
  component(
    "ios-primary-action",
    "通栏按钮 Primary Action",
    "iOS · 导航",
    "引导、登录、购买与危险操作，含按下与禁用态",
    350,
    54,
    {
      Style: ["Filled", "Tinted", "Destructive"],
      State: ["Default", "Pressed", "Disabled"],
    },
    (b, p, t) => {
      b.root.type = "button";
      b.root.text = p.Style === "Destructive" ? "移除账户" : "继续";
      Object.assign(b.root.style, {
        radius: 27,
        fill:
          p.Style === "Tinted"
            ? t.tint
            : p.Style === "Destructive"
              ? t.danger
              : t.accent,
        color: p.Style === "Tinted" ? t.accent : t.onAccent,
        fontSize: 17,
        fontWeight: 600,
        opacity:
          p.State === "Disabled" ? 0.4 : p.State === "Pressed" ? 0.72 : 1,
      });
      b.control("button", "", p.State === "Disabled");
    },
  ),
  component(
    "ios-feature",
    "功能介绍 Feature Row",
    account,
    "欢迎页、权限说明和会员权益中的图标、标题与说明",
    334,
    74,
    { Feature: ["Library", "Sync", "Privacy", "Share"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      const i = ["Library", "Sync", "Privacy", "Share"].indexOf(p.Feature);
      const role = (["orange", "accent", "teal", "indigo"] as const)[i];
      b.box("badge", 0, 15, 44, 44, {
        fill: t[role],
        fillOpacity: 0.12,
        radius: 14,
      });
      b.icon(
        "glyph",
        (["photo", "cloud", "shield", "person"] as const)[i],
        9,
        24,
        26,
        t[role],
      );
      b.label(
        "title",
        ["收藏沿途的风景", "随处打开你的手记", "隐私由你掌控", "共同记录旅程"][
          i
        ],
        60,
        23,
        274,
        17,
        600,
      );
      b.label(
        "detail",
        [
          "把照片、文字和地点放在一起。",
          "在手机和平板之间同步内容。",
          "仅在你选择共享时对他人可见。",
          "与亲友一起编辑旅行相册。",
        ][i],
        60,
        50,
        274,
        14,
        400,
        "secondaryLabel",
      );
    },
  ),
  component(
    "ios-permission",
    "权限请求 Permission Alert",
    "iOS · 系统",
    "通知、相机与位置访问许可，双操作按钮",
    290,
    182,
    { Resource: ["Notifications", "Camera", "Location"] },
    (b, p, t) => {
      b.glass();
      b.root.style.radius = 24;
      const i = ["Notifications", "Camera", "Location"].indexOf(p.Resource);
      b.icon(
        "symbol",
        (["bell", "photo", "pin"] as const)[i],
        130,
        14,
        30,
        t.accent,
      );
      b.label(
        "title",
        [
          "允许「山野」发送通知？",
          "允许「山野」使用相机？",
          "允许「山野」使用你的位置？",
        ][i],
        10,
        65,
        270,
        17,
        600,
        "text",
        "center",
      );
      b.label(
        "description",
        [
          "以便及时接收出行提醒。",
          "以便为手记添加照片。",
          "以便为照片标记拍摄地点。",
        ][i],
        12,
        97,
        266,
        14,
        400,
        "secondaryLabel",
        "center",
      );
      b.separator(129, 0, 290);
      b.box("divider", 144, 130, 1, 52, { fill: t.border });
      b.label("deny", "不允许", 0, 155, 144, 17, 400, "accent", "center");
      b.label("allow", "允许", 145, 155, 145, 17, 600, "accent", "center");
    },
  ),
  component(
    "ios-plan",
    "订阅方案 Subscription Plan",
    account,
    "年付、月付与当前选中方案",
    350,
    78,
    { Period: ["Annual", "Monthly"], State: ["Selected", "Default"] },
    (b, p, t) => {
      const chosen = p.State === "Selected",
        annual = p.Period === "Annual";
      Object.assign(b.root.style, {
        radius: 18,
        fill: chosen ? t.tint : t.surface,
        stroke: chosen ? t.accent : t.border,
        strokeWidth: chosen ? 2 : 1,
      });
      b.disc("radio", 16, 27, 24, chosen ? "accent" : "muted");
      if (chosen) b.icon("tick", "check", 19, 30, 18, t.onAccent);
      else b.disc("empty", 18, 29, 20, "surface");
      b.label("period", annual ? "年度会员" : "月度会员", 54, 26, 128, 17, 600);
      b.label(
        "description",
        annual ? "每月约 ¥8.25" : "按月续订",
        54,
        52,
        168,
        14,
        400,
        "secondaryLabel",
      );
      b.label(
        "price",
        annual ? "¥99 / 年" : "¥12 / 月",
        218,
        39,
        114,
        18,
        600,
        chosen ? "accent" : "text",
        "right",
      );
    },
  ),
  component(
    "ios-account",
    "账号输入 Account Field",
    account,
    "手机号码与邮箱，空白、已填和错误提示，支持运行时输入",
    350,
    56,
    { Type: ["Phone", "Email"], State: ["Empty", "Filled", "Error"] },
    (b, p, t) => {
      const phone = p.Type === "Phone",
        error = p.State === "Error",
        empty = p.State === "Empty";
      const value = empty
        ? ""
        : error
          ? phone
            ? "12345"
            : "jun@"
          : phone
            ? "138 0000 0000"
            : "jun@example.com";
      Object.assign(b.root.style, {
        radius: 16,
        fill: t.secondary,
        stroke: error ? t.danger : t.border,
        strokeWidth: error ? 2 : 0,
      });
      if (phone) {
        b.label("region", "+86", 12, 28, 44, 16, 500, "text", "center");
        b.icon("select", "down", 56, 19, 18, t.secondaryLabel);
        b.box("divider", 86, 14, 1, 28, { fill: t.muted, opacity: 0.45 });
      } else b.icon("mail", "mail", 18, 17, 22, t.secondaryLabel);
      const start = phone ? 102 : 54;
      b.label(
        "value",
        value || (phone ? "手机号码" : "电子邮箱"),
        start,
        28,
        302 - start,
        17,
        400,
        empty ? "secondaryLabel" : "text",
      );
      if (!empty) b.icon("clear", "close", 316, 19, 18, t.secondaryLabel);
      b.control("textfield", value);
      b.root.control!.label = phone ? "手机号码" : "电子邮箱";
    },
  ),
  component(
    "ios-code",
    "验证码 Verification Code",
    account,
    "六位数字校验的输入中、已完成、错误状态示意",
    350,
    60,
    { State: ["Typing", "Complete", "Error"] },
    (b, p, t) => {
      b.root.style.fillOpacity = 0;
      const partial = p.State === "Typing";
      Array.from("805314").forEach((digit, i) => {
        b.box("cell-" + i, i * 60, 0, 50, 60, {
          fill: t.secondary,
          radius: 13,
          stroke: p.State === "Error" ? t.danger : t.accent,
          strokeWidth: p.State === "Error" || (partial && i === 3) ? 2 : 0,
        });
        if (!partial || i < 3)
          b.label(
            "digit-" + i,
            digit,
            i * 60,
            30,
            50,
            25,
            600,
            "text",
            "center",
          );
      });
      if (partial) b.box("cursor", 204, 16, 2, 28, { fill: t.accent });
    },
  ),
  component(
    "ios-number-pad",
    "数字键盘 Number Pad",
    "iOS · 系统",
    "手机号与小数输入的数字键盘布局示意",
    390,
    258,
    { Type: ["Phone", "Decimal"] },
    (b, p, t) => {
      b.root.style.fill = t.secondary;
      const captions = [
        "",
        "ABC",
        "DEF",
        "GHI",
        "JKL",
        "MNO",
        "PQRS",
        "TUV",
        "WXYZ",
      ];
      [..."123456789", p.Type === "Phone" ? "+" : "·", "0", "⌫"].forEach(
        (key, i) => {
          const x = 6 + (i % 3) * 128,
            y = 8 + Math.floor(i / 3) * 62;
          if (i !== 9 && i !== 11) b.panel("key-" + i, x, y, 122, 54, 9);
          b.label(
            "digit-" + i,
            key,
            x,
            y + (i < 9 ? 19 : 27),
            122,
            24,
            400,
            "text",
            "center",
          );
          if (i < 9 && captions[i])
            b.label(
              "caption-" + i,
              captions[i],
              x,
              y + 41,
              122,
              10,
              600,
              "secondaryLabel",
              "center",
            );
        },
      );
    },
  ),
  component(
    "ios-banner",
    "操作反馈 Toast",
    "iOS · 系统",
    "保存成功、网络错误与撤销动作",
    350,
    54,
    { Result: ["Saved", "Error", "Removed"] },
    (b, p, t) => {
      b.glass();
      b.root.style.radius = 20;
      const i = ["Saved", "Error", "Removed"].indexOf(p.Result);
      b.icon(
        "status",
        (["check", "cloud", "trash"] as const)[i],
        16,
        16,
        22,
        i === 1 ? t.danger : t.teal,
      );
      b.label(
        "title",
        ["已保存到相册", "暂时无法同步", "已移到废纸篓"][i],
        50,
        27,
        200,
        15,
        500,
      );
      b.label(
        "action",
        ["查看", "重试", "撤销"][i],
        250,
        27,
        82,
        15,
        600,
        "accent",
        "right",
      );
    },
  ),
];

// Shared, editable specimen for canvas, browser preview and export checks.
export function cornerStudy() {
  const nodes = [];
  function add(id, name, type, parentId, x, y, width, height, style = {}) {
    const node = {
      id,
      name,
      type,
      parentId,
      hidden: false,
      locked: false,
      text: "",
      style: {
        x,
        y,
        width,
        height,
        padding: 0,
        gap: 0,
        layout: "free",
        radius: 0,
        fill: "#ffffff",
        color: "#121625",
        fontSize: 16,
        ...style,
      },
    };
    nodes.push(node);
    return node;
  }
  const gradient = (angle, ...colors) => ({
    type: "linear",
    angle,
    stops: colors.map((color, i) => ({
      color,
      offset: i / (colors.length - 1),
      opacity: 1,
    })),
  });
  function text(
    id,
    parent,
    copy,
    x,
    y,
    width,
    size,
    weight = 500,
    color = "#121625",
    align = "left",
  ) {
    const h = Math.ceil(size * 1.4);
    const n = add(id, copy, "text", parent, x, y, width, h, {
      color,
      fontWeight: weight,
      fontSize: size,
      lineHeight: h,
      textAlign: align,
      fontFamily:
        '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, "PingFang SC", sans-serif',
    });
    n.text = copy;
  }
  function symbol(
    id,
    parent,
    name,
    x,
    y,
    width,
    height,
    paths,
    color = "#ffffff",
  ) {
    const n = add(id, name, "vector", parent, x, y, width, height, { color });
    n.vector = {
      width,
      height,
      paths: paths.map(([d, strokeWidth = 0, fillColor]) => ({
        d,
        strokeWidth,
        fill: !strokeWidth,
        ...(fillColor && { fillColor }),
        lineCap: "round",
        lineJoin: "round",
      })),
    };
  }
  const board = "corners";
  add(board, "圆角对照", "frame", null, 0, 0, 920, 624, {
    fill: "#f7f8fa",
    clipContent: true,
  });
  text("title", board, "圆角类型", 44, 32, 435, 31, 680);
  text(
    "metrics",
    board,
    "168 × 168 pt     /     R 52 pt",
    470,
    46,
    406,
    16,
    500,
    "#656c7e",
    "right",
  );
  const examples = [
    ["circular", "常规", "Circular"],
    ["continuous", "iOS 连续", "Continuous"],
    ["squircle", "超椭圆", "Squircle"],
    ["custom", "自定义", "Custom  ·  85%"],
  ];
  examples.forEach(([id, name, english], index) => {
    const x = 52 + 216 * index;
    add(id, name, "frame", board, x, 105, 168, 168, {
      cornerCurve: id,
      radius: 52,
      clipContent: true,
      fill: "#2454e7",
      gradient: gradient(150, "#61afff", "#2867f8", "#3033ca"),
      ...(id === "custom" && {
        cornerSmoothing: 0.85,
        cornerSmoothingModel: "figma",
      }),
    });
    // Identical symbols make the different outer silhouettes comparable.
    symbol(id + "-glyph", id, "圆角图形", 49, 49, 70, 70, [
      ["M8 60V39C8 19 19 8 39 8H60", 7],
      ["M28 60V44C28 32 32 28 44 28H60", 7],
      ["M48 54A6 6 0 1 1 60 54A6 6 0 1 1 48 54Z", 0, "#ffffff"],
    ]);
    text(
      id + "-label",
      board,
      name,
      x - 14,
      291,
      196,
      18,
      610,
      "#141923",
      "center",
    );
    text(
      id + "-en",
      board,
      english,
      x - 14,
      319,
      196,
      14,
      450,
      "#727889",
      "center",
    );
  });
  const wall = "wall";
  add(wall, "桌面壁纸", "frame", board, 44, 373, 832, 207, {
    radius: 40,
    cornerCurve: "continuous",
    clipContent: true,
    gradient: gradient(107, "#192469", "#3646b5", "#107578"),
  });
  add("aqua", "青色弧面", "ellipse", wall, -60, 56, 560, 410, {
    gradient: gradient(156, "#6ed4cf", "#2463ad", "#193ed2"),
  });
  add("violet", "蓝紫弧面", "ellipse", wall, 358, -400, 580, 604, {
    gradient: gradient(143, "#3767eb", "#84a8ff", "#4732ac"),
  });
  add("navy", "深色弧面", "ellipse", wall, 497, -152, 488, 356, {
    gradient: gradient(154, "#3c2689", "#183198", "#2160b5"),
  });
  const glass = {
    fill: "#ffffff",
    fillOpacity: 0.46,
    radius: 38,
    cornerCurve: "continuous",
    backdropBlur: 24,
    liquidGlass: {
      visible: true,
      transmission: 85,
      refraction: 86,
      highlight: 91,
    },
    stroke: "#e2eaff",
    strokeWidth: 1,
    strokeOpacity: 0.64,
    shadows: [
      {
        x: 0,
        y: 7,
        blur: 18,
        spread: -5,
        color: "#132143",
        opacity: 0.21,
        inset: false,
      },
    ],
  };
  add("weather", "玻璃天气", "frame", wall, 46, 36, 292, 135, glass);
  text("city", "weather", "杭州", 24, 18, 120, 17, 600, "#ffffff");
  text("temp", "weather", "18°", 21, 39, 150, 47, 500, "#ffffff");
  text(
    "range",
    "weather",
    "多云   22° / 15°",
    25,
    101,
    180,
    14,
    550,
    "#ffffff",
  );
  add("sun", "太阳", "ellipse", "weather", 215, 31, 37, 37, {
    fill: "#ffdb6a",
  });
  symbol("cloud", "weather", "云", 186, 45, 70, 45, [
    [
      "M16 40A13 13 0 1 1 19 14A18 18 0 0 1 54 19A10.5 10.5 0 1 1 55 40Z",
      0,
      "#ffffff",
    ],
  ]);
  add("badge", "通知角标", "frame", "weather", 264, -6, 34, 34, {
    fill: "#ff3957",
    radius: 17,
  });
  text("unread", "badge", "2", 0, 5, 34, 17, 620, "#ffffff", "center");
  add("music", "独立四角", "frame", wall, 376, 36, 410, 135, {
    ...glass,
    corners: { tl: 44, tr: 14, br: 44, bl: 14 },
    clipContent: true,
  });
  add("cover", "专辑封面", "frame", "music", 18, 18, 99, 99, {
    radius: 23,
    cornerCurve: "continuous",
    clipContent: true,
    gradient: gradient(142, "#ffc3a0", "#ff765e", "#c03d64"),
  });
  add("disk", "唱片", "ellipse", "cover", 46, 24, 127, 127, {
    gradient: gradient(172, "#783f77", "#271847"),
  });
  add("label", "唱片标签", "ellipse", "cover", 83, 61, 54, 54, {
    fill: "#efaf92",
  });
  text("song", "music", "晴朗海岸", 140, 22, 230, 21, 650, "#ffffff");
  text("playlist", "music", "周末歌单", 141, 53, 220, 14, 500, "#e1eaff");
  symbol("controls", "music", "播放控制", 141, 87, 134, 24, [
    [
      "M14 3L1 12L14 21Z M27 3L14 12L27 21Z M60 2L79 12L60 22Z M107 3L120 12L107 21Z M120 3L133 12L120 21Z",
      0,
      "#ffffff",
    ],
  ]);
  const collection = {
    id: "radii",
    name: "圆角",
    defaultModeId: "normal",
    modes: [{ id: "normal", name: "常规" }],
  };
  const metric = (id, name, value, scope) => ({
    id,
    collectionId: "radii",
    name,
    type: "number",
    description: name,
    codeSyntax: "--" + id,
    scopes: [scope],
    values: { normal: value },
  });
  const designSystem = {
    collections: { radii: collection },
    activeModes: { radii: "normal" },
    styles: {},
    variables: {
      "icon-radius": metric("icon-radius", "图标半径", 52, "radius"),
      "music-radius": metric("music-radius", "播放器左上角", 44, "corners.tl"),
    },
  };
  nodes.find((n) => n.id === "custom").variableBindings = {
    radius: "icon-radius",
  };
  nodes.find((n) => n.id === "music").variableBindings = {
    "corners.tl": "music-radius",
  };
  return {
    schemaVersion: 1,
    id: "forma-corner-study",
    name: "Forma · 圆角对照",
    revision: 0,
    tokens: {},
    designSystem,
    nodes,
  };
}

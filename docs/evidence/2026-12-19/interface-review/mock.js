// 独立评审样稿。每个场景只保存在内存里。
const mock = $("#mock");
const scenes = {
  frame: [
    "frame",
    "iPhone 16",
    80,
    80,
    393,
    852,
    0,
    "FFFFFF",
    "试试旋转角度、切换布局、展开四角，或点击色块选择变量。",
  ],
  proto: [
    "frame",
    "iPhone 16",
    80,
    80,
    393,
    852,
    0,
    "FFFFFF",
    "点击「＋」选择动作和目标。按 Esc 取消，确认前不会生成跳转。",
  ],
  slider: [
    "control-slider",
    "control-slider",
    12,
    1485,
    160,
    80,
    8,
    "E5E7EB",
    "试着把当前值改为 120，检查输入反馈。范围和步长为提案示例。",
  ],
  instance: [
    "instance-normal",
    "instance-normal",
    2200,
    400,
    300,
    100,
    8,
    "FFFFFF",
    "切换变体、编辑文案，再单独还原一项。覆盖示例只存在于样稿里。",
  ],
};
const states = {};
function initial(key) {
  let [id, name, x, y, w, h, r, hex] = scenes[key];
  return {
    id,
    name,
    x,
    y,
    w,
    h,
    r,
    hex,
    op: 100,
    alpha: 100,
    angle: 0,
    layout: "free",
    clip: true,
    space: 12,
    pad: 16,
    cols: 2,
    trigger: "点击时",
    online: true,
    flow: "",
    breakAt: 768,
    over: "无",
    condition: "无",
    blend: "穿透",
    variable: "",
    actions: {},
    lower: 0,
    upper: 100,
    current: 5,
    step: 1,
    controlName: "检查 slider",
    variant: "默认",
    copy: "输入你的文字",
    show: true,
    r1: r,
    r2: r,
    r3: r,
    r4: r,
    minW: 0,
    maxW: 9999,
    delay: 300,
  };
}
let st;
const tip = (s) => ($("#clue").textContent = s);
function icon(id, label, op, active = null) {
  return (
    '<button class="ib" data-op="' +
    op +
    '" title="' +
    esc(label) +
    '" aria-label="' +
    esc(label) +
    '" ' +
    (active === null ? "" : 'aria-pressed="' + !!active + '"') +
    ">" +
    glyph(id) +
    "</button>"
  );
}
function field(key, label, prefix = "", suffix = "", str = false) {
  const limit =
    key === "w" && (st.w > st.maxW || st.w < st.minW)
      ? '<span class="limit">→ ' +
        (st.w > st.maxW ? st.maxW : st.minW) +
        "</span>"
      : "";
  return (
    '<label class="input" title="' +
    esc(label) +
    '">' +
    prefix +
    '<input data-field="' +
    key +
    '" aria-label="' +
    esc(label) +
    '" ' +
    (str ? "" : 'inputmode="decimal"') +
    ' value="' +
    esc(st[key]) +
    '">' +
    (suffix ? "<em>" + esc(suffix) + "</em>" : "") +
    limit +
    "</label>"
  );
}
function choose(key, n, items) {
  return (
    '<select data-field="' +
    key +
    '" aria-label="' +
    esc(n) +
    '">' +
    items
      .map(
        (s) =>
          "<option " +
          (st[key] === s ? "selected" : "") +
          ">" +
          esc(s) +
          "</option>",
      )
      .join("") +
    "</select>"
  );
}
const check = (k, n) =>
  '<label class="check"><input type="checkbox" data-field="' +
  k +
  '" ' +
  (st[k] ? "checked" : "") +
  ">" +
  n +
  "</label>";
const group = (n, right, body = "") =>
  '<div class="piece"><div class="caption"><b>' +
  n +
  "</b>" +
  right +
  "</div>" +
  body +
  "</div>";
const duo = (a, b) => '<div class="duo">' + a + b + "</div>";
const row = (n, t) => '<div class="mrow"><span>' + n + "</span>" + t + "</div>";
const details = (key, n, children) =>
  '<details data-section="' +
  key +
  '" ' +
  (st[key] ? "open" : "") +
  "><summary>" +
  glyph("ChevronRight") +
  n +
  "</summary>" +
  children +
  "</details>";
function layout() {
  const choices = [
    ["free", "自由定位"],
    ["row", "水平排列"],
    ["column", "垂直排列"],
    ["grid", "网格布局"],
  ];
  let content =
    scene === "frame"
      ? '<div class="layouts">' +
        choices
          .map(([id, title]) =>
            icon(id, title, "layout-" + id, st.layout === id),
          )
          .join("") +
        "</div>"
      : "";
  content += duo(field("w", "宽度", "W"), field("h", "高度", "H"));
  if (st.layout !== "free")
    content += duo(
      field("space", "间距", glyph("gap")),
      st.layout === "grid"
        ? field("cols", "列数", "列数")
        : field("pad", "内边距", glyph("padding")),
    );
  if (scene === "frame")
    content +=
      '<div class="checks">' +
      check("clip", "裁剪内容") +
      check("follow", "跟随视口宽度") +
      "</div>" +
      '<div class="disclosures">' +
      details(
        "range",
        "尺寸范围",
        duo(
          field("minW", "最小宽度", "最小 W"),
          field("maxW", "最大宽度", "最大 W"),
        ),
      ) +
      details(
        "breakpoints",
        "容器断点",
        row("起始宽度", field("breakAt", "起始宽度", "", "px")),
      ) +
      "</div>";
  return group(
    "布局",
    icon(
      st.ratio ? "Link2" : "Unlink2",
      st.ratio ? "解锁宽高比" : "锁定宽高比",
      "ratio",
      st.ratio,
    ),
    content,
  );
}
function position() {
  return group(
    "位置",
    "",
    duo(field("x", "横坐标", "X"), field("y", "纵坐标", "Y")) +
      duo(
        field("angle", "旋转角度", glyph("angle"), "°"),
        '<div class="turn">' +
          icon("turn", "顺时针转 90°", "rotate") +
          icon("flipx", "水平翻转", "mirrorX", st.mirrorX) +
          icon("flipy", "垂直翻转", "mirrorY", st.mirrorY) +
          "</div>",
      ),
  );
}
function appearanceFields() {
  const basic = group(
    "外观",
    choose("blend", "混合模式", ["穿透", "正常", "正片叠底", "滤色"]) +
      icon("corners", "独立圆角", "corners", st.corners),
    duo(
      field("op", "不透明度", glyph("opacity"), "%"),
      st.corners
        ? '<span class="hint">独立圆角</span>'
        : field("r", "圆角半径", glyph("radius")),
    ) +
      (st.corners
        ? duo(
            field("r1", "左上圆角", "左上"),
            field("r2", "右上圆角", "右上"),
          ) +
          duo(field("r4", "左下圆角", "左下"), field("r3", "右下圆角", "右下"))
        : ""),
  );
  const paint =
    '<div class="paint"><button data-op="swatch" class="swatch" title="选择填充颜色" aria-label="选择填充颜色" style="background:#' +
    st.hex +
    '"></button>' +
    (st.variable
      ? '<button class="bound" data-op="swatch">' +
        esc(st.variable) +
        "</button>"
      : field("hex", "填充 HEX", "", "", true)) +
    field("alpha", "填充不透明度", "", "%") +
    icon("variable", "选择变量", "swatch", !!st.variable) +
    "</div>";
  return (
    basic +
    group(
      "填充",
      icon("style", "应用颜色样式", "swatch") +
        icon("Plus", "添加填充层", "layer"),
      paint +
        (st.layer
          ? '<div class="mrow"><span>第 2 层</span>白色 · 100%' +
            icon("Minus", "移除第 2 层", "layer") +
            "</div>"
          : ""),
    ) +
    group(
      "描边",
      icon(
        st.stroke ? "Minus" : "Plus",
        st.stroke ? "移除描边" : "添加描边",
        "stroke",
      ),
      st.stroke
        ? duo(
            field("strokeW", "线宽", glyph("width")),
            choose("inset", "位置", ["内部", "居中", "外部"]),
          )
        : "",
    )
  );
}
function slider() {
  return group(
    "滑块",
    "<small>初始状态</small>",
    row("名称", field("controlName", "可访问名称", "", "", true)) +
      '<div class="range"><input type="range" aria-label="调整当前值" min="' +
      st.lower +
      '" max="' +
      st.upper +
      '" step="' +
      st.step +
      '" value="' +
      st.current +
      '" data-range><output>' +
      st.current +
      "</output></div>" +
      duo(field("lower", "最小值", "最小"), field("upper", "最大值", "最大")) +
      duo(field("current", "当前值", "当前"), field("step", "步长", "步长")) +
      '<div class="checks">' +
      check("disabled", "禁用控件") +
      "</div>",
  );
}
function instance() {
  return group(
    "组件实例",
    "<small>结构受保护</small>",
    '<div class="instance-name" tabindex="0" title="PrimaryButtonWithVeryLongUnbrokenName">PrimaryButtonWithVeryLongUnbrokenName</div>' +
      row(
        "状态",
        choose("variant", "状态", ["默认", "悬停"]) +
          icon("RotateCcw", "重置变体", "resetVariant"),
      ) +
      row(
        "文案",
        field("copy", "文案", "", "", true) +
          icon("RotateCcw", "重置文案", "resetText"),
      ) +
      '<div class="checks">' +
      check("show", "显示标题") +
      '</div><div class="instance-preview"><span class="' +
      (st.variant === "悬停" ? "hot" : "") +
      '">' +
      (st.show ? esc(st.copy) : "") +
      "</span></div>" +
      details(
        "overrides",
        "查看覆盖 · " +
          ((st.variant !== "默认") + (st.copy !== "输入你的文字") + !st.show),
        "<p>" +
          (st.variant !== "默认" ? "状态　" : "") +
          (st.copy !== "输入你的文字" ? "文案" : "") +
          (!st.show ? "显示标题　" : "") +
          (st.show && st.variant === "默认" && st.copy === "输入你的文字"
            ? "正在使用主组件默认值"
            : "") +
          "</p>",
      ),
  );
}
function proto() {
  let names =
    st.condition === "无"
      ? st.online
        ? ["联网时", "离线时"]
        : ["动作"]
      : [st.online ? "联网且条件成立" : "条件成立时", "否则"];
  const branches = names
    .map((n, i) => {
      let a = st.actions[i];
      return group(
        n,
        icon("Plus", "添加" + n + "动作", "action-" + i),
        (a || [])
          .map(
            (s, j) =>
              '<div class="mrow"><span>' +
              glyph("path") +
              "</span>" +
              esc(s) +
              icon("Minus", "移除动作", "remove-" + i + "-" + j) +
              "</div>",
          )
          .join(""),
      );
    })
    .join("");
  return (
    group(
      "流程",
      "",
      row("起点名称", field("flow", "流程起点名称", "", "", true)) +
        row(
          "溢出滚动",
          choose("over", "溢出滚动", ["无", "水平", "垂直", "双向"]),
        ),
    ) +
    '<div class="piece">' +
    details(
      "rule",
      "<b>" +
        esc(st.trigger) +
        "</b><small>" +
        names.reduce((n, k, i) => n + (st.actions[i]?.length || 0), 0) +
        " 个动作</small>",
      row(
        "触发方式",
        choose("trigger", "触发方式", ["点击时", "悬停时", "延迟后"]),
      ) +
        (st.trigger === "延迟后"
          ? row("延迟", field("delay", "延迟时间", "", "ms"))
          : "") +
        row(
          "变量条件",
          choose("condition", "变量条件", ["无", "已登录为真", "已登录为假"]),
        ) +
        '<div class="mrow"><span></span>' +
        check("online", "需要联网") +
        "</div>",
    ) +
    "</div>" +
    (st.rule ? branches : "")
  );
}
function draw(resetScroll = false) {
  st = states[scene] ??= { ...initial(scene), rule: true, strokeW: 1 };
  let protoView = scene === "proto",
    l = mock.scrollTop;
  $("#source").src = pic(st.id, protoView);
  $("#px").textContent = (dark ? 256 : 292) + " px  ·  可操作";
  let header =
    '<div class="tabs"><button data-op="design" aria-pressed="' +
    !protoView +
    '">设计</button><button data-op="proto" ' +
    (["slider", "instance"].includes(scene)
      ? 'disabled title="原型样稿仅展示画板"'
      : "") +
    ' aria-pressed="' +
    protoView +
    '">原型</button></div><div class="object">' +
    (scene === "instance"
      ? '<span class="violet">' + glyph("Diamond") + "</span>"
      : glyph(scene === "slider" ? "SlidersHorizontal" : "Frame")) +
    "<strong>" +
    esc(st.name) +
    "</strong>" +
    icon(st.off ? "EyeOff" : "Eye", "切换可见性", "off", st.off) +
    icon(st.locked ? "locked" : "open", "锁定或解锁", "locked", st.locked) +
    icon("Ellipsis", "更多操作", "more") +
    "</div>";
  mock.innerHTML =
    header +
    "<fieldset " +
    (st.locked ? "disabled inert" : "") +
    ">" +
    (protoView
      ? proto()
      : (scene === "slider"
          ? slider()
          : scene === "instance"
            ? instance()
            : "") +
        position() +
        layout() +
        appearanceFields()) +
    "</fieldset>";
  mock.scrollTop = resetScroll ? 0 : l;
  if (resetScroll) $("#source").parentElement.scrollTop = 0;
  for (let d of mock.querySelectorAll("details"))
    d.ontoggle = () => {
      if (d.isConnected) st[d.dataset.section] = d.open;
    };
  let range = mock.querySelector("[data-range]");
  if (range) {
    range.disabled = !!st.disabled || !!st.locked;
    range.oninput = () => {
      st.current = +range.value;
      mock.querySelector("output").textContent = range.value;
      mock.querySelector("[data-field=current]").value = range.value;
    };
  }
  tip(scenes[scene][8]);
}
function pop(op, btn) {
  let action = op.startsWith("action");
  let body =
    op === "swatch"
      ? '<h3>文件颜色</h3><div class="palette">' +
        ["FFFFFF", "204081", "B5D5FF", "FFC67A", "C7DFC8", "222329"]
          .map(
            (h) =>
              '<button data-hex="' +
              h +
              '" style="background:#' +
              h +
              '" aria-label="' +
              h +
              '"></button>',
          )
          .join("") +
        "</div><h3>颜色变量</h3>" +
        ["品牌 / 蓝", "文字 / 主色", "取消绑定"]
          .map(
            (n, i) =>
              '<button data-var="' +
              i +
              '">' +
              glyph(i === 2 ? "Unlink" : "variable") +
              n +
              "</button>",
          )
          .join("")
      : action
        ? '<h3>添加动作</h3><select aria-label="动作类型" id="actionType"><option>跳转至画板</option><option>打开浮层</option><option>返回</option></select><select id="actionTarget" aria-label="目标"><option value="">选择目标</option><option>商品详情</option><option>购物车</option></select><button id="confirm" disabled>添加</button>'
        : '<h3>更多操作</h3><button data-demo="dev">' +
          glyph("Code2") +
          (st.ready ? "取消待开发" : "标记为待开发") +
          '</button><button data-demo="ai">' +
          glyph("assist") +
          "智能辅助</button>";
  let panel = document.createElement("div");
  panel.className = "mockpop";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", btn.title);
  panel.innerHTML = body + '<button class="cancel">取消</button>';
  mock.append(panel);
  panel.style.top =
    mock.scrollTop +
    Math.max(
      4,
      Math.min(
        mock.clientHeight - panel.offsetHeight - 8,
        btn.getBoundingClientRect().bottom -
          mock.getBoundingClientRect().top +
          4,
      ),
    ) +
    "px";
  panel.querySelector("button,select").focus();
  const cancel = () => {
    panel.remove();
    btn.focus({ preventScroll: true });
  };
  panel.querySelector(".cancel").onclick = cancel;
  panel.onkeydown = (e) => {
    if (e.key === "Escape") cancel();
    if (e.key === "Tab") {
      const all = [
        ...panel.querySelectorAll("button:not(:disabled),select:not([hidden])"),
      ];
      if (e.shiftKey && e.target === all[0]) {
        e.preventDefault();
        all.at(-1).focus();
      } else if (!e.shiftKey && e.target === all.at(-1)) {
        e.preventDefault();
        all[0].focus();
      }
    }
  };
  if (action) {
    let a = $("#actionType"),
      b = $("#actionTarget"),
      c = $("#confirm");
    a.onchange = b.onchange = () => {
      b.hidden = a.value === "返回";
      c.disabled = !b.hidden && !b.value;
    };
    c.onclick = () => {
      if (!b.hidden && !b.value) return;
      (st.actions[op.split("-")[1]] ??= []).push(
        a.value + (b.hidden ? "" : " · " + b.value),
      );
      draw();
    };
  }
  for (let t of panel.querySelectorAll("[data-hex],[data-var],[data-demo]"))
    t.onclick = () => {
      let { hex, var: v, demo } = t.dataset;
      if (demo === "ai") {
        cancel();
        tip("样稿仅展示入口，未接入模型。");
        return;
      }
      if (demo) {
        st.ready = !st.ready;
        cancel();
        tip(st.ready ? "样稿已标记为待开发。" : "已取消待开发。");
        return;
      }
      st.variable = ["品牌 / 蓝", "文字 / 主色"][v] || "";
      st.hex = hex || ["2A3FFA", "222329"][v] || st.hex;
      draw();
    };
}
document.addEventListener("pointerdown", (e) => {
  let p = mock.querySelector(".mockpop");
  if (p && !p.contains(e.target)) p.remove();
});
mock.addEventListener("click", (e) => {
  let b = e.target.closest("[data-op]");
  if (!b) return;
  let op = b.dataset.op;
  if (op === "design" || op === "proto") {
    if (scene === "slider" || scene === "instance") {
      tip("当前样稿只展示画板原型，请切至画板后查看。");
      return;
    }
    let target =
      op === "design" ? (scene === "proto" ? "frame" : scene) : "proto";
    $('#scenes [data-key="' + target + '"]').click();
    return;
  }
  if (op === "more" || op === "swatch" || op.startsWith("action-")) {
    pop(op, b);
    return;
  }
  if (op.startsWith("layout-")) st.layout = op.slice(7);
  else if (op === "rotate") st.angle = (st.angle + 90) % 360;
  else if (op === "resetText") st.copy = "输入你的文字";
  else if (op === "resetVariant") st.variant = "默认";
  else if (op.startsWith("remove-")) {
    let [, a, i] = op.split("-");
    st.actions[a].splice(+i, 1);
  } else {
    st[op] = !st[op];
  }
  draw();
  mock.querySelector('[data-op="' + op + '"]')?.focus({ preventScroll: true });
  if (op === "locked" && st.locked) tip("已锁定。解锁后可以继续编辑。");
});
function commit(el) {
  if (!el.isConnected) return;
  const key = el.dataset.field;
  let v = el.value.trim(),
    bad = "";
  if (el.type === "checkbox") v = el.checked;
  else if (key === "r" || typeof st[key] === "number") {
    let missing = !v || !Number.isFinite(+v);
    v = +v;
    if (missing) bad = "请输入数字";
    else if (["w", "h", "step"].includes(key) && v <= 0)
      bad = "请输入大于 0 的值";
    else if (["op", "alpha"].includes(key) && (v < 0 || v > 100))
      bad = "请输入 0 至 100";
    else if (
      [
        "r",
        "r1",
        "r2",
        "r3",
        "r4",
        "pad",
        "delay",
        "minW",
        "strokeW",
        "breakAt",
      ].includes(key) &&
      v < 0
    )
      bad = "最小值为 0";
    else if (key === "current" && (v < st.lower || v > st.upper))
      bad = "请输入 " + st.lower + " 至 " + st.upper;
    else if (["current", "step", "lower"].includes(key)) {
      let units =
        ((key === "current" ? v : st.current) -
          (key === "lower" ? v : st.lower)) /
        (key === "step" ? v : st.step);
      if (!Number.isFinite(units) || Math.abs(units - Math.round(units)) > 1e-6)
        bad = "当前值必须符合步长";
    }
    if (key === "upper" && (v <= st.lower || v < st.current))
      bad = "上限须覆盖当前值并大于下限";
    else if (key === "lower" && (v >= st.upper || v > st.current))
      bad = "下限须覆盖当前值并小于上限";
    else if ((key === "minW" && v > st.maxW) || (key === "maxW" && v < st.minW))
      bad = "最大宽度不能小于最小宽度";
    else if (key === "cols" && (!Number.isInteger(v) || v < 1))
      bad = "请输入正整数";
  } else if (key === "hex") {
    v = v.replace(/^#/, "").toUpperCase();
    if (!/^[0-9a-fA-F]{6}$/.test(v)) bad = "请输入六位色值，例如 204081";
  }
  mock.querySelector(".mistake")?.remove();
  if (bad) {
    el.setAttribute("aria-invalid", "true");
    el.closest("label").insertAdjacentHTML(
      "afterend",
      '<small class="mistake" role="alert">' + esc(bad) + "</small>",
    );
    tip("按 Esc 恢复上次的有效值。");
    return;
  }
  el.removeAttribute("aria-invalid");
  if (st.ratio && key === "w") st.h = +((st.h * v) / st.w).toFixed(2);
  if (st.ratio && key === "h") st.w = +((st.w * v) / st.h).toFixed(2);
  if (key === "r") {
    st.r1 = st.r2 = st.r3 = st.r4 = v;
  }
  if (/^r[1-4]$/.test(key)) {
    st[key] = v;
    st.r = new Set([st.r1, st.r2, st.r3, st.r4]).size === 1 ? v : "多值";
  }
  if (
    ((key === "online" && !v && st.condition === "无") ||
      (key === "condition" && v === "无" && !st.online)) &&
    st.actions[1]?.length
  ) {
    const count = st.actions[1].length;
    draw();
    modal(
      "保留已有动作？",
      "<p>去掉条件后，原来的 " +
        count +
        ' 个备用动作不会执行。可以保留条件，或把这些动作移到主分支末尾。</p><div class="line"><button class="flat" id="keepBranch">保留条件</button><button class="flat" id="moveBranch">移至主分支</button></div>',
    );
    $("#keepBranch").onclick = () => $("#zoom").close();
    $("#moveBranch").onclick = () => {
      st[key] = v;
      (st.actions[0] ??= []).push(...st.actions[1]);
      st.actions[1] = [];
      $("#zoom").close();
      draw();
    };
    return;
  }
  st[key] = v;
  if (
    key === "w" ||
    key === "minW" ||
    key === "maxW" ||
    (key === "h" && st.ratio)
  ) {
    const w = mock.querySelector("[data-field=w]"),
      tooWide = st.w > st.maxW,
      tooSmall = st.w < st.minW;
    if (w) {
      w.parentElement.querySelector(".limit")?.remove();
      if (tooSmall || tooWide) {
        w.insertAdjacentHTML(
          "afterend",
          '<span class="limit">→ ' + (tooWide ? st.maxW : st.minW) + "</span>",
        );
        tip(
          "设定宽度 " +
            st.w +
            "，受尺寸范围限制，实际宽度为 " +
            (tooWide ? st.maxW : st.minW) +
            "。",
        );
      }
    }
  }
  if (["current", "upper", "lower", "step"].includes(key)) {
    const range = mock.querySelector("[data-range]");
    range.min = st.lower;
    range.max = st.upper;
    range.step = st.step;
    range.value = st.current;
    mock.querySelector("output").textContent = st.current;
  } else if (key === "hex") {
    mock.querySelector(".swatch").style.background = "#" + v;
    el.value = v;
  } else if (key === "copy") {
    mock.querySelector(".instance-preview span").textContent = st.show ? v : "";
    mock.querySelector(
      "[data-section=overrides] summary",
    ).lastChild.textContent =
      "查看覆盖 · " +
      ((st.variant !== "默认") + (st.copy !== "输入你的文字") + !st.show);
  } else if (el.tagName === "SELECT" || el.type === "checkbox") {
    draw();
    mock
      .querySelector('[data-field="' + key + '"]')
      ?.focus({ preventScroll: true });
  } else {
    el.value = v;
    if (st.ratio)
      for (let f of ["h", "w"])
        mock.querySelector('[data-field="' + f + '"]').value = st[f];
  }
}
mock.addEventListener("change", (e) => {
  if (e.target.dataset.field) commit(e.target);
});
mock.addEventListener("keydown", (e) => {
  let k = e.target.dataset.field;
  if (!k || e.target.type !== "text") return;
  if (e.key === "Escape") {
    e.target.value = st[k];
    e.target.removeAttribute("aria-invalid");
    mock.querySelector(".mistake")?.remove();
    tip(scenes[scene][8]);
  }
  if (e.key === "Enter") {
    e.preventDefault();
    commit(e.target);
  }
});
$("#reset").onclick = () => {
  delete states[scene];
  draw(true);
};

const { catalog, studies, groups, cases, actions, panels } = window.review;
const $ = (selector) => document.querySelector(selector);
const list = (selector) => [...document.querySelectorAll(selector)];
const keys = (items) => [...new Set(items)];
const escapeHTML = (str) =>
  String(str ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const esc = escapeHTML;
const original = Object.fromEntries(catalog.map((i) => [i.name, i]));
const designs = Object.fromEntries(studies.map((i) => [i.id, i]));
let contextMode = "proposal",
  dark = false,
  mode = "mix",
  scene = "frame",
  selected = 1,
  table = "cases",
  sampleSize = 16;
function glyph(id, m = mode) {
  let x = designs[id];
  return (
    '<span class="glyph" aria-hidden="true" ' +
    (m === "color" && x ? 'style="color:var(--accent)"' : "") +
    ">" +
    (x ? (m === "line" ? x.outline : x.svg) : original[id].svg) +
    "</span>"
  );
}
const seg = (id, items, chosen, fn) => {
  let wrap = $(id);
  wrap.innerHTML = Object.entries(items)
    .map(
      ([key, name]) =>
        '<button data-key="' +
        key +
        '" aria-pressed="' +
        (chosen === key) +
        '">' +
        esc(name) +
        "</button>",
    )
    .join("");
  for (let b of wrap.children)
    b.onclick = () => {
      for (let btn of wrap.children)
        btn.setAttribute("aria-pressed", btn === b);
      fn(b.dataset.key);
    };
};
function options(id, label, names) {
  $(id).innerHTML =
    '<option value="">' +
    label +
    "</option>" +
    names.map((n) => "<option>" + esc(n) + "</option>").join("");
}
function nav() {
  let route = location.hash.slice(1);
  if (!["panels", "actions", "icons", "proposal", "studies"].includes(route))
    route = "proposal";
  let tab = route === "studies" ? "proposal" : route;
  for (let s of list("main>section")) s.hidden = s.id !== tab;
  for (let a of list("nav a"))
    a.toggleAttribute("aria-current", a.hash === "#" + tab);
  if (route === "studies") $("#studies").scrollIntoView();
  else window.scrollTo(0, 0);
}
function appearance() {
  document.documentElement.classList.toggle("dark", dark);
  $("#theme").innerHTML =
    glyph(dark ? "Sun" : "Moon") + (dark ? "浅色" : "深色");
  $("#logo").innerHTML =
    original["Brand/" + (dark ? "dark" : "light") + "-20"].svg;
  showPanel();
  draw();
  showContext();
}
$("#theme").onclick = () => {
  dark = !dark;
  appearance();
};
function modal(title, body, photo = false) {
  let d = $("#zoom");
  $("#caption").textContent = title;
  $("#inside").innerHTML = body;
  d.classList.toggle("photo", photo);
  d.showModal();
  d.scrollTop = 0;
}
$("#close").onclick = () => $("#zoom").close();
$("#zoom").onclick = (e) => {
  if (
    e.target === $("#zoom") &&
    (e.clientX < e.target.getBoundingClientRect().left ||
      e.clientX > e.target.getBoundingClientRect().right ||
      e.clientY < e.target.getBoundingClientRect().top ||
      e.clientY > e.target.getBoundingClientRect().bottom)
  )
    e.target.close();
};
function photo(src, title) {
  modal(title, '<img src="' + esc(src) + '" alt="' + esc(title) + '">', true);
}
function showIcon(x, s) {
  const note = s ? "左侧为现用图形，右侧为「" + s.label + "」的推荐方案。" : "";
  const previews = s
    ? '<span style="--sz:32px">' +
      x.svg +
      '</span> → <span style="--sz:32px">' +
      s.svg +
      "</span>"
    : [16, 20, 24, 36]
        .map(
          (n) =>
            '<span class="' +
            background(x) +
            '" style="--sz:' +
            n +
            "px;font-size:" +
            n +
            'px">' +
            x.svg +
            "</span>",
        )
        .join("");
  const more = studies.filter((a) => a.from === x.name);
  modal(
    (s ? s.label : x.zh) + " · " + x.name,
    '<div class="ill">' +
      previews +
      "</div><p>" +
      note +
      esc(x.note) +
      "</p>" +
      (more.length
        ? "<h3>建议用法</h3>" +
          more
            .map(
              (a) =>
                '<div class="miniline" style="gap:12px;padding:6px 0">' +
                a.svg +
                " " +
                a.label +
                '<a style="margin-left:auto" href="data:image/svg+xml;charset=utf-8,' +
                encodeURIComponent(a.svg) +
                '" download="forma-' +
                a.id +
                '.svg">下载 SVG ↓</a></div>',
            )
            .join("")
        : "") +
      "<h3>" +
      esc(x.source) +
      "　·　" +
      esc(x.policy) +
      "　·　" +
      x.refs.length +
      " 处源码索引</h3>" +
      x.refs
        .map(
          (r) =>
            '<div class="ref">' +
            esc(r.file) +
            "　L" +
            r.line +
            (r.size ? "　" + esc(r.size) + " px" : "") +
            (r.kind ? "　" + esc(r.kind) : "") +
            "<small>" +
            esc(r.text) +
            "</small></div>",
        )
        .join(""),
  );
}
function background(x) {
  return x.name.endsWith("dark") || x.name.endsWith("dark-20")
    ? "negative"
    : /light|favicon/.test(x.name)
      ? "positive"
      : "";
}
function compare() {
  $("#comps").style.setProperty("--size", sampleSize + "px");
  $("#comps").innerHTML = studies
    .map(
      (s) =>
        '<button class="comp" data-id="' +
        s.id +
        '"><span class="sample">' +
        glyph(s.from, "mix") +
        "<i>→</i>" +
        glyph(s.id, "mix") +
        "</span>" +
        s.label +
        "</button>",
    )
    .join("");
  for (let el of list(".comp"))
    el.onclick = () => {
      let s = designs[el.dataset.id];
      showIcon(original[s.from], s);
    };
}
function showContext() {
  let path =
    "context-" + (dark ? "dark" : "light") + "-" + contextMode + ".png";
  $("#contextShot").src = path;
  $("#sceneShot").onclick = () =>
    photo(
      path,
      "Aura Studio · " +
        (contextMode === "proposal" ? "图标替换预览" : "0.31.1 原版"),
    );
}
function initModes() {
  const options = {
    line: [
      "纯线型",
      "所有形状都用轮廓。普通动作识别很快，但布尔运算中很难一眼判断哪一块会留下。",
    ],
    mix: [
      "线面结合",
      "推荐这一组。角尺表示当前角度，弧箭头才执行旋转。用半实心圆表示透明度，蒙版保留被裁切的形状。",
    ],
    color: [
      "点缀色",
      "蓝色能迅速吸引视线，但同时用在静态图标上，会让它们看起来都处于选中状态。",
    ],
  };
  $("#modes").innerHTML = Object.entries(options)
    .map(
      ([key, [name]]) =>
        '<button class="option" data-mode="' +
        key +
        '" aria-pressed="' +
        (key === mode) +
        '">' +
        name +
        '<span class="strip">' +
        ["radius", "opacity", "mask", "subtract", "variable"]
          .map((id) => glyph(id, key))
          .join("") +
        "</span><i></i></button>",
    )
    .join("");
  $("#opinion").textContent = options[mode][1];
  for (let b of list(".option"))
    b.onclick = () => {
      mode = b.dataset.mode;
      for (let c of list(".option")) c.setAttribute("aria-pressed", c === b);
      $("#opinion").textContent = options[mode][1];
      draw();
    };
}
function grid() {
  const q = $("#find").value.toLowerCase().trim(),
    p = $("#policy").value,
    k = $("#kind").value;
  const xs = catalog.filter(
    (x) =>
      (!k || x.source === k) &&
      (!p || x.policy === p) &&
      (!q ||
        [
          x.zh,
          x.name,
          x.note,
          ...x.refs.map((r) => r.file + " " + (r.text || "")),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)),
  );
  $("#num").textContent = xs.length + " / " + catalog.length + " 条";
  $("#grid").innerHTML =
    xs
      .map(
        (x, i) =>
          '<button class="item" data-i="' +
          i +
          '" ' +
          (x.policy === "区分语义" ? "data-revise" : "") +
          ' title="' +
          esc(x.name + " · " + x.policy) +
          '"><span aria-hidden="true" class="' +
          background(x) +
          '">' +
          x.svg +
          "</span>" +
          esc(x.zh) +
          "<small>" +
          esc(x.name) +
          "</small></button>",
      )
      .join("") || "<p>没有匹配项</p>";
  for (let el of list(".item")) el.onclick = () => showIcon(xs[el.dataset.i]);
}
$("#icon-note").textContent =
  "按来源、名称或状态共 " +
  catalog.length +
  " 条，含同形别名、字符及交互示意。蓝色下划线标出需要区分语义的图标。点开可看用途、源码行号和处理建议。";
options("#kind", "全部来源", keys(catalog.map((x) => x.source)));
options("#policy", "全部建议", keys(catalog.map((x) => x.policy)));
for (let el of list("#icons input,#icons select")) el.oninput = grid;
const pic = (id, proto = false) =>
  (proto ? "../inspector/after/" : "../inspector/full/") +
  (dark ? "dark-" : "light-") +
  id +
  (proto ? "-prototype" : "-design") +
  ".png";
function showPanel() {
  const x = panels[selected];
  let unique = keys(x.entries.filter(Number.isInteger)),
    disabled = keys(x.entries.filter(Array.isArray).map((e) => e[1]));
  const linked =
    '<details class="auditList"><summary>查看可用入口 ' +
    unique.length +
    " 项和禁用名称 " +
    disabled.length +
    " 项</summary><p>同名控件取一个实际操作样本，括号里标注当时选区。点击名称可查看操作记录。</p>" +
    unique
      .map((i) => {
        const a = actions[i];
        return (
          '<button data-step="' +
          i +
          '">' +
          (a.tab === "design" ? "设计" : "原型") +
          " · " +
          esc(a.n) +
          " <small>（" +
          panels.find((r) => r.id === a.id).label +
          "）</small></button>"
        );
      })
      .join("") +
    "<p>禁用　" +
    esc(disabled.join("、") || "无") +
    "</p></details>";
  $("#pair").innerHTML =
    "<h3>" +
    String(selected + 1).padStart(2, "0") +
    "　" +
    esc(x.label) +
    "</h3><p>" +
    esc(x.note) +
    '</p><div class="foot">实际操作　' +
    esc(x.action.replace(" true", "")) +
    "　·　" +
    (x.expanded.length
      ? "展开 " + esc(x.expanded.join("、"))
      : "无额外折叠项") +
    "</div>" +
    linked +
    '<div class="boards">' +
    ["设计 · 长图", "原型 · 视口"]
      .map(
        (v, i) =>
          "<figure><figcaption>" +
          v +
          '</figcaption><img src="' +
          pic(x.id, i) +
          '" alt="' +
          esc(x.label) +
          v +
          '"></figure>',
      )
      .join("") +
    "</div>";
}
$("#pair").onclick = (e) => {
  const button = e.target.closest("[data-step]");
  if (!button) return;
  const a = actions[button.dataset.step];
  modal(
    a.n,
    "<h3>" +
      esc(
        (a.tab === "design" ? "设计" : "原型") +
          " · " +
          panels.find((r) => r.id === a.id).label,
      ) +
      "</h3><p>" +
      esc(a.action) +
      '</p><div class="ref">' +
      esc(a.before || "空") +
      " → " +
      esc(a.after || "空") +
      "</div><p>" +
      esc([...a.dialogs, ...a.events].join("、")) +
      "</p><p>左、右依次为操作前后控件读数。重复行取一个样本。</p>",
  );
};
function choices() {
  const q = $("#which").value.trim().toLowerCase();
  $("#choices").innerHTML =
    panels
      .map((x, i) =>
        (x.label + x.id).toLowerCase().includes(q)
          ? '<button data-i="' +
            i +
            '" aria-pressed="' +
            (i === selected) +
            '"><span>' +
            String(i + 1).padStart(2, "0") +
            "</span>" +
            esc(x.label) +
            "</button>"
          : "",
      )
      .join("") || "没有匹配项";
  for (let b of list("#choices button"))
    b.onclick = () => {
      selected = +b.dataset.i;
      showPanel();
      for (let el of list("#choices button"))
        el.setAttribute("aria-pressed", el === b);
      if ($("#pair").getBoundingClientRect().top < 0)
        $("#pair").scrollIntoView({ block: "start" });
    };
}
$("#which").oninput = choices;
const risks = [
  [
    "拖动后切换字段，位置回跳",
    "矩形 X 从 20 拖至 35，松手后输入框与画布出现不同的值。",
    "geometry/scrub-release.png",
  ],
  [
    "删除变量，原型条件断链",
    "规则仍依赖被删除的登录变量，界面显示内部编号。",
    "prototype/65-dangling-id.png",
  ],
  [
    "切换图层后，仍可改动旧路径",
    "两侧面板选中矩形，拖动锚点实际改到之前的矢量。",
    "gestures/vector-other-drag.png",
  ],
];
$("#risks").innerHTML = risks
  .map(
    ([title, hint], i) =>
      '<button data-i="' + i + '"><b>' + title + " ↗</b>" + hint + "</button>",
  )
  .join("");
for (let b of list("#risks button"))
  b.onclick = () => {
    let r = risks[b.dataset.i];
    photo(r[2], r[0]);
  };
function fillTable() {
  let source = table === "cases",
    a = $("#area").value,
    f = $("#result").value,
    q = $("#query").value.toLowerCase().trim();
  let rows = (source ? cases : actions).filter(
    (r) =>
      (!q || JSON.stringify(r).toLowerCase().includes(q)) &&
      (!a ||
        (source ? groups[r.area] : r.tab === "design" ? "设计" : "原型") ===
          a) &&
      (!source || !f || r.status === f),
  );
  $("#qty").textContent = rows.length + " 条";
  $("thead").innerHTML =
    "<tr>" +
    (source
      ? ["分组", "入口", "操作", "观察结果", "状态"]
      : ["选区", "控件", "动作", "字段或控件读数", "其他反馈"]
    )
      .map((n) => "<th>" + n + "</th>")
      .join("") +
    "</tr>";
  $("tbody").innerHTML = rows
    .map((x, i) =>
      source
        ? "<tr><td>" +
          esc(x.group) +
          "<small>" +
          groups[x.area] +
          "</small></td><td>" +
          esc(x.control) +
          "</td><td>" +
          esc(x.action) +
          "</td><td>" +
          esc(x.observed) +
          '</td><td class="' +
          (x.status === "问题" ? "warn" : "") +
          '">' +
          esc(x.status) +
          (x.shot ? '<br><button data-i="' + i + '">实拍 ↗</button>' : "") +
          "</td></tr>"
        : "<tr><td>" +
          panels.find((p) => p.id === x.id).label +
          "<small>" +
          (x.tab === "design" ? "设计" : "原型") +
          "</small></td><td>" +
          esc(x.n) +
          "<small>" +
          esc(x.type) +
          "</small></td><td>" +
          esc(x.action) +
          "</td><td>" +
          esc(x.before || "空") +
          " → " +
          esc(x.after || "空") +
          "</td><td>" +
          esc([...x.dialogs, ...x.events].join("、") || "—") +
          "</td></tr>",
    )
    .join("");
  for (let b of list("tbody button"))
    b.onclick = () => {
      let r = rows[b.dataset.i];
      photo(r.area + "/" + r.shot, r.control + " · " + r.action);
    };
}
function setTable(t) {
  table = t;
  let source = t === "cases";
  $("#result").hidden = !source;
  $("#query").value = "";
  options(
    "#area",
    "全部分组",
    source ? keys(cases.map((r) => groups[r.area])) : ["设计", "原型"],
  );
  options("#result", "全部状态", ["问题", "部分", "未测", "禁用", "通过"]);
  $("#counts").textContent = source
    ? Object.entries(Object.groupBy(cases, (r) => r.status))
        .map(([k, v]) => k + " " + v.length)
        .join("　") + "。每行是一条观察，同一缺陷可能出现多次。"
    : "按页签、元素类型和名称去重，使用新测试稿触发可用入口。同名重复行取一个样本。读数可能是按钮标题或弹层名称，未逐条判定结果。";
  fillTable();
}
for (let el of list("#actions input,#actions select")) el.oninput = fillTable;
window.addEventListener("hashchange", nav);
window.addEventListener("DOMContentLoaded", () => {
  seg(
    "#contextSwitch",
    { before: "0.31.1 原版", proposal: "图标替换预览" },
    contextMode,
    (id) => {
      contextMode = id;
      showContext();
    },
  );
  seg(
    "#scenes",
    { frame: "画板", proto: "原型", slider: "滑块", instance: "实例" },
    scene,
    (id) => {
      scene = id;
      draw(true);
    },
  );
  seg(
    "#sizes",
    { 12: "12 px", 16: "16 px", 20: "20 px", 24: "24 px" },
    "16",
    (n) => {
      sampleSize = n;
      compare();
    },
  );
  seg(
    "#tables",
    {
      cases: "深入操作 " + cases.length,
      actions: "入口触发 " + actions.length,
    },
    "cases",
    setTable,
  );
  initModes();
  compare();
  grid();
  choices();
  setTable("cases");
  appearance();
  nav();
});

const $ = (s) => document.querySelector(s),
  all = (s) => [...document.querySelectorAll(s)];
const { walk, icons, items, mapping } = window.audit;
const escapeHtml = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const matches = (str, query) =>
  String(str).toLowerCase().includes(query.trim().toLowerCase());
const labels = new Map(walk.map((x) => [x.id, x.label]));
let current = walk[1],
  skin = "light";
function switchPage() {
  const key = location.hash.slice(1);
  const active = all("section").some((x) => x.id === key) ? key : "panels";
  for (const page of all("section")) page.hidden = page.id !== active;
  for (const link of all("nav a")) {
    if (link.hash === "#" + active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", switchPage);
function display() {
  for (const button of all("#list button"))
    button.setAttribute("aria-pressed", button.dataset.id === current.id);
  $("#caption").innerHTML =
    "<div><h2>" +
    escapeHtml(current.label) +
    "</h2><p><span>" +
    escapeHtml(current.action) +
    '</span></p></div><a id="jump" href="#actions">查看该选区的操作 ↗</a>';
  $("#jump").onclick = () => {
    $("#actions input").value = "";
    all("#actions select").forEach((x) => (x.value = ""));
    $("#filter").value = current.id;
    renderActions();
  };
  if (current.disabled.length) {
    const box = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = current.disabled.length + " 处禁用";
    box.append(summary);
    for (const [tab, n] of current.disabled) {
      const p = document.createElement("p");
      p.textContent = (tab === "design" ? "设计" : "原型") + " · " + n;
      box.append(p);
    }
    $("#caption").append(box);
  }
  if (current.expanded.length) {
    const p = document.createElement("p");
    p.textContent = "已展开　" + current.expanded.join("、");
    $("#caption div").append(p);
  }
  $(".compare").classList.toggle("dark", skin === "dark");
  for (const tab of ["design", "prototype"]) {
    const img = $("#" + tab);
    img.src =
      tab === "design" && $("#expand").getAttribute("aria-pressed") === "true"
        ? "expanded/" + skin + "-" + current.id + ".png"
        : "matrix/" + skin + "-" + current.id + "-" + tab + ".png";
    img.parentElement.href = img.src;
    img.alt = current.label + " · " + (tab === "design" ? "设计" : "原型");
  }
}
$("#expand").onclick = () => {
  const next = $("#expand").getAttribute("aria-pressed") !== "true";
  $("#expand").setAttribute("aria-pressed", next);
  $("#expand").textContent = next ? "展开长图" : "原始视口";
  display();
};
function list() {
  $("#list").innerHTML =
    walk
      .map(({ id, label }, i) =>
        matches(id + label, $("#search").value)
          ? '<button data-id="' +
            id +
            '" aria-pressed="' +
            (id === current.id) +
            '"><small>' +
            String(i + 1).padStart(2, "0") +
            "</small>" +
            escapeHtml(label) +
            "</button>"
          : "",
      )
      .join("") || "<p>没有匹配的选区</p>";
  for (const button of all("#list button"))
    button.onclick = () => {
      current = walk.find((x) => x.id === button.dataset.id);
      display();
      if (window.scrollY > 170) window.scrollTo(0, 0);
    };
}
$("#search").oninput = list;
for (const btn of all("[data-skin]"))
  btn.onclick = () => {
    for (const b of all("[data-skin]"))
      b.setAttribute("aria-pressed", b === btn);
    skin = btn.dataset.skin;
    display();
  };
for (const btn of all("[data-bg]"))
  btn.onclick = () => {
    for (const b of all("[data-bg]")) b.setAttribute("aria-pressed", b === btn);
    $("#tiles").classList.toggle("dark", btn.dataset.bg === "dark");
  };
function renderIcons() {
  const q = $("#icons input").value,
    [style, mode] = all("#icons select").map((x) => x.value);
  const filtered = icons.filter(
    (x) =>
      (!style || style === x.source) &&
      (!mode || mode === x.mode) &&
      matches([x.name, x.zh, ...x.refs.flatMap((y) => [y.tip, y.file])], q),
  );
  $("#icons output").textContent = filtered.length + " / " + icons.length;
  $("#tiles").innerHTML = filtered
    .map(
      (x) =>
        '<button data-key="' +
        x.name +
        '" title="' +
        x.name +
        '">' +
        x.svg +
        "<span>" +
        escapeHtml(x.zh || x.name) +
        "</span></button>",
    )
    .join("");
  for (const b of all("#tiles button"))
    b.onclick = () => detail(icons.find((x) => x.name === b.dataset.key));
}
function detail(x) {
  const refs = x.refs
    .map(
      (r) =>
        '<p><a href="../../../../' +
        r.file +
        "#L" +
        r.line +
        '" target="_blank">' +
        escapeHtml(r.file) +
        " · " +
        r.line +
        "</a><br>" +
        escapeHtml(r.tip || r.fn || r.kind) +
        "</p>",
    )
    .join("");
  const drag = x.scrub;
  const status = drag
    ? escapeHtml(
        labels.get(drag.id) +
          " · " +
          drag.label +
          "　" +
          drag.before +
          " → " +
          drag.after +
          " → 撤销 " +
          drag.undo,
      )
    : x.mode === "点击"
      ? "记录到含此图形的控件被点击。"
      : "用于状态或说明，记录到实际显示。";
  const events = (label, a) =>
    a.length
      ? "<details><summary>" +
        label +
        " · " +
        a.length +
        "</summary>" +
        a.map((s) => "<p>" + escapeHtml(s) + "</p>").join("") +
        "</details>"
      : "";
  $("#details").innerHTML =
    '<h2 id="glyph">' +
    escapeHtml(x.zh || x.name) +
    "</h2><p>" +
    escapeHtml(x.name) +
    "　·　" +
    x.source +
    "</p>" +
    '<div class="sample ' +
    ($("#tiles").classList.contains("dark") ? "dark" : "") +
    '">' +
    (x.small || "") +
    x.svg +
    x.svg +
    "</div><p>" +
    (x.small ? "12 px　·　" : "") +
    "16 px　·　放大查看</p><p>" +
    status +
    "</p>" +
    "<details open><summary>源码位置 · " +
    x.refs.length +
    "</summary>" +
    refs +
    "</details>" +
    events("点击记录", x.event.click) +
    events("显示记录", x.event.visible);
  $("dialog").showModal();
  $("dialog").scrollTop = 0;
}
function table(id, rows, total) {
  $(id + " output").textContent = rows.length + " / " + total;
  $(id + " tbody").innerHTML =
    rows
      .map(
        (cols) =>
          "<tr>" +
          cols.map((cell) => "<td>" + cell + "</td>").join("") +
          "</tr>",
      )
      .join("") || '<tr><td colspan="5">没有匹配的记录</td></tr>';
}
const val = (x) => (x == null || x === "" ? "—" : escapeHtml(x));
for (const row of walk) $("#filter").add(new Option(row.label, row.id));
function renderActions() {
  const q = $("#actions input").value,
    [selected, tab, feedback] = all("#actions select").map((x) => x.value);
  const scope = walk.find((x) => x.id === selected);
  const filtered = items.filter(
    (x, i) =>
      (!tab || x.tab === tab) &&
      (!feedback || x[feedback].length) &&
      (!scope || scope.available.includes(i)) &&
      matches(
        [x.n, x.action, x.dialogs, x.events, labels.get(x.id), x.id, x.type],
        q,
      ),
  );
  table(
    "#actions",
    filtered.map((x) => [
      escapeHtml(labels.get(x.id)) +
        "<small>" +
        (x.tab === "design" ? "设计" : "原型") +
        "</small>",
      val(x.n) + "<small>" + escapeHtml(x.type) + "</small>",
      val(x.action),
      x.before === x.after
        ? val(x.before) + "<small>读数未变</small>"
        : val(x.before) + " → " + val(x.after),
      val([...x.dialogs, ...x.events].join("、")),
    ]),
    items.length,
  );
}
function renderMap() {
  const filtered = mapping.filter((x) =>
    matches(Object.values(x), $("#migration input").value),
  );
  table(
    "#migration",
    filtered.map((x) => [x.name, x.zh, x.source, x.to].map(val)),
    mapping.length,
  );
}
for (const [id, render] of Object.entries({
  icons: renderIcons,
  actions: renderActions,
  migration: renderMap,
})) {
  for (const input of all("#" + id + " .bar input, #" + id + " select"))
    input.oninput = () => render();
  render();
}
list();
display();
switchPage();

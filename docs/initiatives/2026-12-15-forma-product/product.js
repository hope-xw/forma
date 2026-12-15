const { actions, captured } = window.formaProduct;
const $ = (id) => document.getElementById(id);
const evidence = "../../evidence/2026-12-15/product-review/";
let fixed = false,
  step = 2;
function showScreen(prefix, screen) {
  $(prefix + "Title").textContent = screen.name;
  const image = $(prefix + "Image");
  image.src = evidence + "replay/" + screen.png;
  image.alt = screen.name + "，" + screen.label;
  const btn = $(prefix + "Button");
  btn.setAttribute(
    "aria-label",
    (prefix === "current" ? "改版" : "原版") + " · " + screen.label,
  );
  const { x, y, width, height } = screen.rect;
  Object.assign(btn.style, {
    left: (x / 393) * 100 + "%",
    top: (y / 852) * 100 + "%",
    width: (width / 393) * 100 + "%",
    height: (height / 852) * 100 + "%",
  });
}
function draw() {
  const version = fixed ? "fixed" : "broken";
  const variant = captured[version],
    actualStep = Math.min(step, variant.length - 1),
    last = actualStep === variant.length - 1;
  showScreen("original", captured.original[step]);
  showScreen("current", variant[actualStep]);
  $("version").textContent = fixed ? "已恢复" : "改版";
  $("currentLabel").classList.toggle("flag", !fixed && step >= 2);
  $("finding").textContent = fixed
    ? step === 3
      ? "完成下单，路径一致"
      : "已保留文案，恢复确认页"
    : [
        "先从同一杯茶开始",
        "点一下「去结算」",
        "少了一步确认",
        "原版多一次确认",
      ][step];
  $("why").textContent = fixed
    ? "只把目标改回确认订单。按钮仍叫「去结算」，修复样本的四次点击均符合原稿。"
    : [
        "两版从同一张茶单进入详情。点画面里的主按钮可同步查看下一步。",
        "文案已改，按钮位置相同。光看改版画面，无法判断它会带你去哪里。",
        "顾客点「去结算」就会拿到取茶号，没机会核对订单和取茶时间。",
        "原版点「确认下单」后才拿到取茶号。现在两边都到了成功页，改版跳过了确认。",
      ][step];
  $("target").textContent = fixed ? "确认订单 ✓" : "确认订单 → 下单成功";
  $("target").className = fixed ? "good" : "changed";
  $("targetId").textContent = fixed ? "36ce093f…" : "f1e0813f…";
  $("actionHint").textContent = fixed
    ? "可从头逐步回放已复验的版本，或撤销本次选择。"
    : "保留「去结算」和其他改动，只改一个跳转目标。";
  $("repair").textContent = fixed ? "从头复验" : "只恢复跳转";
  $("undo").hidden = !fixed;
  $("next").textContent = last ? "回首页 ↺" : "下一步 →";
  ["start", "detail", "result"].forEach((key, i) =>
    $(key).setAttribute("aria-pressed", String(step === i)),
  );
  document.querySelectorAll(".steps li").forEach((item, i) => {
    item.classList.toggle("skip", !fixed && i === 2);
    item.classList.toggle("active", (!fixed && step === 2 ? 3 : step) === i);
  });
}
function go(n) {
  step = n;
  draw();
}
$("start").onclick = () => go(0);
$("detail").onclick = () => go(1);
$("result").onclick = () => go(2);
$("currentButton").onclick = $("next").onclick = () =>
  go(step >= (fixed ? 3 : 2) ? 0 : step + 1);
$("originalButton").onclick = () => go((step + 1) % 4);
$("repair").onclick = () => {
  if (fixed) go(0);
  else {
    fixed = true;
    go(2);
  }
};
$("undo").onclick = () => {
  fixed = false;
  go(2);
  $("repair").focus();
};
function showActions(key = "") {
  const q = $("query").value.trim().toLowerCase();
  const rows = actions.filter(
    (a) =>
      (!$("stage").value || a.stage === $("stage").value) &&
      (!$("rank").value || a.rank === $("rank").value) &&
      [a.key, a.rank, a.owner, a.task, a.test, ...a.ids]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  $("count").textContent = rows.length + " / " + actions.length + " 项";
  $("tasks").replaceChildren();
  for (const a of rows) {
    const row = document.createElement("div");
    row.className = "row" + (a.key === key ? " highlight" : "");
    row.id = a.key;
    row.tabIndex = -1;
    const first = document.createElement("b"),
      title = document.createElement("a"),
      sub = document.createElement("small");
    title.href = "#" + a.key;
    title.textContent = a.key;
    sub.textContent = a.stage + " · " + a.rank + " · " + a.owner;
    first.append(title, sub);
    row.append(first);
    for (const value of [a.task, a.test]) {
      const span = document.createElement("span");
      span.textContent = value;
      row.append(span);
    }
    const links = document.createElement("span");
    const add = (label, url) => {
      const a = document.createElement("a");
      a.href = url;
      a.textContent = label;
      links.append(a);
    };
    if (a.rank === "P0") add("复验通过 ↗", evidence + "../p0/README.md");
    for (const id of a.ids) add(id, evidence + "ledger/index.html#" + id);
    if (a.key === "RV-06") add("覆盖前后 ↗", evidence + "manual/ui/README.md");
    else if (a.key.startsWith("UI-"))
      add("原记录 ↗", "../../evidence/2026-12-14/ui-audit/index.html#" + a.key);
    add("执行分册 ↗", a.source);
    row.append(links);
    $("tasks").append(row);
  }
  if (!rows.length)
    $("tasks").innerHTML =
      "<p>未找到对应的优化项，请清除筛选或换一个编号。</p>";
}
function clear() {
  $("stage").value = $("rank").value = $("query").value = "";
  showActions();
}
for (const control of ["query", "rank", "stage"])
  $(control).oninput = () => showActions();
$("reset").onclick = () => {
  if (location.hash !== "#plan") location.hash = "plan";
  clear();
};
function route() {
  const key = location.hash.slice(1),
    task = actions.some((a) => a.key === key);
  const section = task
    ? "plan"
    : ["review", "plan", "direction"].includes(key)
      ? key
      : "demo";
  for (const el of document.querySelectorAll("main>section"))
    el.hidden = el.id !== section;
  for (const link of document.querySelectorAll(".top nav a")) {
    if (link.hash === "#" + section) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (section === "plan") {
    clear();
    showActions(key);
  }
  if (task) {
    $(key).focus({ preventScroll: true });
    $(key).scrollIntoView({ block: "center" });
  } else window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
draw();
route();

// 评审用的固定样本。没有用户文件、插件加载器或编辑器连接。
const $ = (id) => document.getElementById(id);
const make = (tag, text, cls) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (cls) el.className = cls;
  return el;
};
function button(name, run, cls) {
  const b = make("button", name, cls);
  b.onclick = run;
  return b;
}
const rows = [
  ["地形底图", 334, 0, 846, 820],
  ["路线侧栏", 0, 0, 334, 820],
  ["地图搜索", 358, 35, 238, 42],
  ["地图范围", 1114, 37, 38, 38],
  ["分享路线", 1114, 86, 38, 38],
  ["图例", 942, 725, 208, 57],
];
const entries = new Map();
for (const [top, items] of Object.entries(menus)) {
  for (const item of items.filter(Boolean)) {
    for (const c of (item.children || [item]).filter(Boolean)) {
      const path = item.children ? top + " › " + item.name : top;
      const prior = entries.get(c.id);
      entries.set(c.id, {
        ...c,
        path,
        aliases: [...(prior?.aliases || []), path + " " + c.name],
      });
    }
  }
}
const panel = $("panel"),
  bar = $("bar"),
  palette = $("palette");
const original = rows.map((r) => r[0]);
const reasons = {
  group: "需要选中普通编组",
  scene: "请选择画布顶层或分区中的画板",
  sectionParent: "请选择同在顶层或同一分区下的图层",
  instance: "请选择一个组件实例",
  component: "请选择主组件或组件集",
  text: "请选择单个文字层",
  path: "请选择可处理的矢量或描边",
  shape: "请选择可组合的形状",
  boolean: "请选择布尔图形",
  mask: "请选择使用了蒙版的图层",
  image: "请选择有图片的图层",
  grid: "需要可整理的网格选区",
  origin: "当前没有连线来源",
  style: "示例剪贴板里没有样式",
  import: "示例没有外部导入报告",
};
let names,
  selected,
  enabled,
  last,
  past,
  future,
  epoch = 0,
  pending = false,
  openTop = "",
  clickedTop = "",
  parentButton = null;
const note = (s) => ($("status").textContent = s);
const mode = () => $("mode").value;
const chosen = () => rows.map((_, i) => i).filter((i) => selected.has(i));
function reason(when) {
  if (!when) return "";
  if (when === "last") return last ? reason(last) : "本次还没有运行过插件";
  if (when === "undo" || when === "redo") {
    if (mode() !== "design") return "回到正常编辑后再操作历史记录";
    return (when === "undo" ? past : future).length
      ? ""
      : "没有可" + (when === "undo" ? "撤销" : "重做") + "的操作";
  }
  if (reasons[when]) return reasons[when];
  if (["prefix", "size"].includes(when) && !enabled[when]) return "插件已停用";
  if (when !== "write" && !selected.size) return "请先选择图层";
  if (when === "sel") return "";
  if (mode() === "busy") return "请等待 AI 完成改稿";
  if (when === "size") return "";
  if (mode() === "dev") return "开发检查下不可修改设计稿";
  if (
    selected.has(4) &&
    mode() === "locked" &&
    when !== "write" &&
    when !== "lock"
  )
    return "选区包含锁定层，请取消选择后重试";
  if (when === "three" && selected.size < 3) return "至少需要 3 个图层";
  if (when === "multi" && selected.size < 2) return "至少需要 2 个图层";
  if (when === "single" && selected.size !== 1) return "请只选择 1 个图层";
  return "";
}
function fillLayers() {
  $("layers").replaceChildren();
  $("boxes").replaceChildren();
  rows.forEach(([_, x, y, w, h], i) => {
    const label = make("label", undefined, "layer"),
      box = make("input");
    box.type = "checkbox";
    box.checked = selected.has(i);
    box.onchange = () => {
      if (box.checked) selected.add(i);
      else selected.delete(i);
      changed();
    };
    label.append(box, document.createTextNode(names[i]));
    if (i === 4 && mode() === "locked") label.append(make("span", "锁定"));
    $("layers").append(label);
    if (selected.has(i)) {
      const outline = button("", () => {
        selected.delete(i);
        changed();
      });
      outline.setAttribute("aria-label", "取消选择 " + names[i]);
      outline.style.cssText =
        "left:" +
        x / 11.8 +
        "%;top:" +
        y / 8.2 +
        "%;width:" +
        w / 11.8 +
        "%;height:" +
        h / 8.2 +
        "%";
      $("boxes").append(outline);
    }
  });
  $("count").textContent = "已选 " + selected.size + " / " + rows.length;
  $("undo").disabled = !!reason("undo");
  $("context").textContent = {
    design: "勾选图层可改变范围。选中容器不会自动选中它的子层。",
    locked: "受保护的图层能参与尺寸检查，不能参与改名。",
    dev: "保留尺寸检查。批量改名与其他设计修改停用。",
    busy: "存在未提交的预览，暂停两项插件。",
  }[mode()];
}
function view(kicker, title, desc) {
  pending = false;
  panel.replaceChildren(
    make("small", kicker),
    make("h2", title),
    make("p", desc),
  );
  panel.parentElement.scrollTop = 0;
}
function pair(a, b, host = panel) {
  const line = make("div", undefined, "pair");
  line.append(make("span", a), make("b", b));
  host.append(line);
}
function actions(...buttons) {
  const row = make("div", undefined, "row");
  row.append(...buttons);
  panel.append(row);
}
function tip(s) {
  panel.append(make("div", s, "notice"));
}
const back = () => button("返回", intro);
function intro() {
  view(
    "方案预览",
    "菜单与插件",
    "打开顶部菜单查看功能归属。普通命令展示拟定入口，插件可在左侧样例上试用。",
  );
  panel.append(make("hr"), make("h3", "试用本地插件"));
  for (const id of ["size", "prefix"]) {
    const cmd = entries.get(id),
      b = button("", () => run(cmd), "option");
    const blocked = reason(id);
    b.disabled = !!blocked;
    b.append(
      make("b", cmd.name),
      make(
        "small",
        blocked ||
          (id === "size"
            ? "只读宽高，按 44 × 44 的团队规则检查。"
            : "查看改名前后，确认后可一次撤销。"),
      ),
    );
    panel.append(b);
  }
  actions(button("管理插件", manage));
  panel.append(
    make("hr"),
    make("h3", "权限边界"),
    make(
      "p",
      "只处理勾选的图层。不能联网、调用 AI、读取本机文件，或把插件带进导出的工程。",
    ),
  );
}
function changed(message) {
  const invalid = pending;
  epoch++;
  closeMenus();
  fillLayers();
  intro();
  if (invalid) tip("运行条件已变化，之前的预览作废。请重新运行。");
  note(
    message ||
      (invalid
        ? "旧预览已取消，未写入任何改动。"
        : "已选择 " + selected.size + " 个图层。"),
  );
}
function reset() {
  names = [...original];
  selected = new Set([2, 3, 4]);
  enabled = { size: true, prefix: true };
  last = "";
  past = [];
  future = [];
  $("mode").value = "design";
  pending = false;
  changed("选择顶部菜单查看入口，或试用两个本地插件。");
}
function manage() {
  closeMenus();
  view(
    "插件 › 管理插件",
    "本地插件",
    "演示两份声明式规则。开关仅本次有效，停用后不能从菜单或搜索运行。",
  );
  for (const id of ["size", "prefix"]) {
    const label = make("label", undefined, "layer"),
      box = make("input");
    box.type = "checkbox";
    box.checked = enabled[id];
    box.onchange = () => {
      enabled[id] = box.checked;
      if (!box.checked && last === id) last = "";
      epoch++;
      note(entries.get(id).name + (box.checked ? " 已启用" : " 已停用"));
      manage();
    };
    label.append(box, document.createTextNode(entries.get(id).name));
    panel.append(
      make("hr"),
      label,
      make(
        "p",
        id === "size"
          ? "权限 · 读选中层的宽高。名称由 Forma 标注。"
          : "权限 · 读选中层名称，提议改名。每一次写入都由你确认。",
      ),
    );
  }
  tip("禁止后台运行、读取整稿、网络访问和自定义脚本。该演示页不安装任何软件。");
  actions(back());
}
function plugin(id) {
  const blocked = reason(id);
  if (blocked) {
    note(blocked);
    return;
  }
  const scope = chosen(),
    token = ++epoch;
  if (id === "size") {
    last = id;
    view(
      "本地规则　/　只读",
      "检查控件尺寸",
      "团队规则要求宽、高均至少为 44 px。只检查图层尺寸，不判断实际点击区域。",
    );
    const findings = scope.map((i) => ({ i, w: rows[i][3], h: rows[i][4] }));
    for (const { i, w, h } of findings)
      pair(
        names[i],
        w + " × " + h + (Math.min(w, h) < 44 ? "　偏小" : "　通过"),
      );
    tip(
      findings.filter((r) => Math.min(r.w, r.h) < 44).length +
        " / " +
        scope.length +
        " 个图层偏小。插件只读取宽高，结果中的名称由 Forma 补充。",
    );
    actions(button("完成", intro, "primary"));
    note("检查完成，未修改画布。");
    return;
  }
  view(
    "本地规则　/　等待确认",
    "批量添加名称前缀",
    "仅改所选图层的名称，保留图层上的文字和交互。已有相同前缀的名称会跳过。",
  );
  pending = true;
  const input = make("input"),
    label = make("label", "名称前缀"),
    list = make("div");
  input.type = "text";
  input.maxLength = 16;
  input.value = "控件 · ";
  label.append(input);
  panel.append(label, list);
  const apply = button("应用", commit, "primary");
  actions(
    button("取消", () => {
      intro();
      note("已取消，没有改名。");
    }),
    apply,
  );
  panel.append(make("p", "切换情境或改变选区，会立即取消这次预览。"));
  function preview() {
    list.replaceChildren();
    const pre = input.value;
    if (
      !pre.trim() ||
      /[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(pre)
    ) {
      list.append(make("p", "前缀不能为空，也不能含路径分隔符或控制符。"));
      apply.disabled = true;
      return [];
    }
    const diffs = scope
      .filter((i) => !names[i].startsWith(pre))
      .map((i) => [i, pre + names[i]]);
    for (const [i, value] of diffs) pair(names[i], value, list);
    if (!diffs.length) list.append(make("p", "名称已经包含此前缀。"));
    apply.disabled = !diffs.length;
    apply.textContent = "应用 " + diffs.length + " 处";
    return diffs;
  }
  function commit() {
    if (token !== epoch || !pending || reason(id)) {
      changed("本次预览已过期，请重新运行。");
      return;
    }
    const diffs = preview();
    if (!diffs.length) return;
    past.push([...names]);
    future = [];
    for (const [i, value] of diffs) names[i] = value;
    pending = false;
    last = id;
    changed("已修改 " + diffs.length + " 个图层名称。可按 ⌘Z 一次撤销。");
  }
  input.oninput = preview;
  preview();
  note("请核对改名范围，确认前不会写入。");
}
function run(c) {
  if (palette.open) palette.close();
  closeMenus();
  const blocked = reason(c.when);
  if (blocked) {
    note(blocked);
    return;
  }
  const id = c.id;
  if (id === "search") {
    search();
    return;
  }
  if (id === "manage") {
    manage();
    return;
  }
  if (id === "size" || id === "prefix" || id === "last") {
    plugin(id === "last" ? last : id);
    return;
  }
  if (id === "undo" || id === "redo") {
    const undo = id === "undo";
    (undo ? future : past).push([...names]);
    names = (undo ? past : future).pop();
    changed(undo ? "已撤销整批改名。" : "已重做整批改名。");
    return;
  }
  if (id === "selectAll") {
    $("all").click();
    return;
  }
  if (id === "inspect") {
    $("mode").value = mode() === "dev" ? "design" : "dev";
    changed();
    return;
  }
  view(
    "拟定入口　/　" + c.path,
    c.name,
    c.info || "此项展示命令位置，正式接入时由 Forma 的对应工具或面板处理。",
  );
  if (c.key) pair("快捷键", c.key);
  tip("评审稿没有执行此命令，也不会打开、修改或发送你的文件。");
  actions(back(), button("搜索其他命令", search));
  note(c.path + " › " + c.name);
}
function closeSub() {
  $("sub").hidden = true;
  parentButton?.classList.remove("active");
  parentButton = null;
}
function closeMenus() {
  closeSub();
  $("popup").hidden = true;
  openTop = "";
  clickedTop = "";
  for (const b of bar.children) b.setAttribute("aria-expanded", "false");
}
function makeEntry(c, path, searchResult = false) {
  const b = button(
    "",
    () => (c.children ? submenu(b, c, path) : run({ ...c, path })),
    "entry",
  );
  const label = make("span", c.name),
    blocked = reason(c.when);
  if (searchResult)
    label.append(make("small", path + (blocked ? "　·　" + blocked : "")));
  b.append(label);
  if (c.key) b.append(make("kbd", c.key));
  if (c.children) {
    b.append(make("span", "›", "arrow"));
    b.setAttribute("aria-haspopup", "true");
  }
  if (blocked) {
    b.setAttribute("aria-disabled", "true");
    b.title = blocked;
  }
  if (!searchResult)
    b.onmouseenter = () => {
      if (b.parentElement !== $("popup")) return;
      if (c.children) submenu(b, c, path);
      else closeSub();
    };
  return b;
}
function showList(box, items, path, rect, sub = false) {
  box.replaceChildren(
    ...items.map((c) => (c ? makeEntry(c, path) : make("hr"))),
  );
  box.hidden = false;
  box.scrollTop = 0;
  const x = sub
    ? rect.right + box.offsetWidth + 8 > innerWidth
      ? rect.left - box.offsetWidth + 1
      : rect.right - 1
    : rect.left;
  box.style.left =
    Math.max(4, Math.min(x, innerWidth - box.offsetWidth - 5)) + "px";
  box.style.top =
    Math.max(
      34,
      Math.min(sub ? rect.top - 5 : 34, innerHeight - box.offsetHeight - 5),
    ) + "px";
}
function submenu(b, c, path) {
  closeSub();
  parentButton = b;
  b.classList.add("active");
  showList(
    $("sub"),
    c.children,
    path + " › " + c.name,
    b.getBoundingClientRect(),
    true,
  );
}
function openMenu(name, b) {
  closeMenus();
  openTop = name;
  b.setAttribute("aria-expanded", "true");
  const items = menus[name].map((c) => {
    if (!c) return c;
    if (c.id === "last" && last)
      return {
        ...c,
        name: "再次运行「" + entries.get(last).name.replace("…", "") + "」",
      };
    if (c.id === "inspect" && mode() === "dev")
      return { ...c, name: "退出开发检查" };
    return c;
  });
  showList($("popup"), items, name, b.getBoundingClientRect());
}
for (const name of Object.keys(menus)) {
  const b = button(name, () => {
    if (clickedTop === name) closeMenus();
    else {
      openMenu(name, b);
      clickedTop = name;
    }
  });
  b.onmouseenter = () => {
    if (openTop && name !== openTop) openMenu(name, b);
  };
  b.setAttribute("aria-expanded", "false");
  bar.append(b);
}
function results() {
  const word = $("query").value.trim().toLowerCase();
  const hits = [...entries.values()].filter((c) =>
    [...c.aliases, c.key, c.id].join(" ").toLowerCase().includes(word),
  );
  $("results").replaceChildren(...hits.map((c) => makeEntry(c, c.path, true)));
  if (!hits.length) $("results").append(make("p", "没有匹配的命令"));
  $("results").scrollTop = 0;
}
function search() {
  closeMenus();
  $("query").value = "";
  results();
  palette.showModal();
  $("query").focus();
}
$("query").oninput = results;
palette.onclick = (e) => {
  if (e.target === palette) palette.close();
};
$("find").onclick = search;
$("all").onclick = () => {
  selected = new Set(rows.keys());
  changed();
};
$("none").onclick = () => {
  selected.clear();
  changed();
};
$("mode").onchange = () => changed();
$("reset").onclick = reset;
$("undo").onclick = () => run(entries.get("undo"));
$("popup").onscroll = closeSub;
bar.onscroll = closeMenus;
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#bar,#popup,#sub")) closeMenus();
});
window.addEventListener("resize", closeMenus);
document.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  const k = e.key.toLowerCase(),
    mod = e.metaKey || e.ctrlKey;
  if (mod && k === "k") {
    e.preventDefault();
    if (palette.open) palette.close();
    else search();
    return;
  }
  if (k === "escape" && palette.open) {
    e.preventDefault();
    palette.close();
    return;
  }
  if (k === "escape" && !palette.open) {
    if (!$("sub").hidden) {
      parentButton?.focus();
      closeSub();
    } else if (openTop) closeMenus();
    else if (pending) {
      intro();
      note("已取消，没有改名。");
    }
    return;
  }
  if (palette.open && k === "enter" && e.target === $("query")) {
    e.preventDefault();
    $("results").querySelector("button:not([aria-disabled=true])")?.click();
    return;
  }
  if (openTop && !palette.open && ["arrowleft", "arrowright"].includes(k)) {
    e.preventDefault();
    if (k === "arrowleft" && !$("sub").hidden) {
      parentButton?.focus();
      closeSub();
      return;
    }
    if (
      k === "arrowright" &&
      document.activeElement.getAttribute("aria-haspopup") === "true"
    ) {
      document.activeElement.click();
      $("sub").querySelector("button")?.focus();
      return;
    }
    const tops = [...bar.children],
      i = tops.findIndex((b) => b.textContent === openTop);
    const b =
      tops[(i + (k === "arrowright" ? 1 : -1) + tops.length) % tops.length];
    b.focus();
    openMenu(b.textContent, b);
    return;
  }
  if ((openTop || palette.open) && ["arrowdown", "arrowup"].includes(k)) {
    e.preventDefault();
    const root = palette.open
      ? $("results")
      : $("sub").hidden
        ? $("popup")
        : $("sub");
    const buttons = [...root.querySelectorAll("button")];
    const i = buttons.indexOf(document.activeElement);
    buttons[
      (i + (k === "arrowdown" ? 1 : i < 0 ? 0 : -1) + buttons.length) %
        buttons.length
    ]?.focus();
    return;
  }
  if (palette.open || e.target.matches("input,select")) return;
  if (mod && k === "z") {
    e.preventDefault();
    run(entries.get(e.shiftKey ? "redo" : "undo"));
  }
});
reset();
if (innerWidth >= 800) {
  openMenu(
    "插件",
    [...bar.children].find((b) => b.textContent === "插件"),
  );
  clickedTop = "插件";
}

(() => {
  "use strict";
  const { archive, historical, reviewed, changes, scope, tasks, supplement } =
    window.formaReview;
  const byId = (id) => document.getElementById(id);
  const current = new URLSearchParams(location.search).has("baseline")
    ? null
    : window.formaCurrent;
  if (!current) {
    byId("mode").href = "index.html";
    byId("mode").textContent = "当前状态";
    byId("json").href = "index.json";
  }
  const updates = current?.updates ?? {};
  const query = byId("query"),
    group = byId("group"),
    module = byId("module");
  const states = byId("states"),
    list = byId("list"),
    expand = byId("expand");
  const element = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  const link = (name, href) => {
    const a = element("a", name);
    a.href = href;
    return a;
  };
  if (current)
    window.catalog
      .find((g) => g.id === "06")
      .modules.push({
        id: "06.07",
        title: "改版对照",
        path: "../../../specs/FLOW-COMPARISON.md",
        req: Object.entries(current.additions).map(([id, r]) => [
          id,
          r.requirement,
          r.status,
          "新增",
          r.evidence,
        ]),
      });
  const modules = window.catalog.flatMap((g) => {
    group.add(new Option(g.id + " " + g.title, g.id));
    return g.modules.map((m) => ({
      ...m,
      group: g,
      rows: m.req.map(([id, text, before, label, url, extra]) => {
        const change = changes[id],
          status = updates[id]?.status || change?.status || before;
        const search = [
          g.title,
          m.title,
          id,
          tasks[id]?.id,
          updates[id]?.task,
          current?.additions[id]?.task,
          updates[id]?.title,
          text,
          label,
          extra?.observation,
          change?.title,
          change?.reason,
          change?.regression,
        ]
          .join(" ")
          .toLowerCase();
        return { id, text, before, label, url, extra, change, status, search };
      }),
    }));
  });
  const total = modules.reduce((sum, m) => sum + m.rows.length, 0);
  const addFilter = (value, label, count, prior) => {
    const button = element("button");
    button.type = "button";
    button.dataset.status = value;
    button.append(element("strong", String(count)));
    if (prior !== undefined && count !== prior)
      button.append(element("small", "原 " + prior));
    button.append(element("span", label));
    button.addEventListener("click", () => {
      active = value;
      render();
    });
    states.append(button);
  };
  byId("scope").textContent = current
    ? "五项 P0 已复验，涉及 7 条需求，6 条转为通过、1 条调整入口后仍通过。含新增 08.06-R04，06.07 新增 4 条。其余 598 条沿用复审判断。"
    : scope;
  addFilter("", "所有需求", total + (current ? supplement.length : 0));
  addFilter(
    "delta",
    current ? "P0 复验" : "本次调整",
    Object.keys(current ? updates : changes).length,
  );
  for (const [key, count] of Object.entries(current?.counts ?? reviewed))
    addFilter(key, key, count, current ? undefined : historical[key]);

  function populate() {
    module.length = 1;
    for (const m of modules) {
      if (!group.value || m.group.id === group.value)
        module.add(new Option(m.id + " " + m.title, m.id));
    }
  }

  function row(item, open) {
    const { id, text, before, url, label, extra, status, change } = item;
    const details = element("details");
    details.id = id;
    details.open = open;
    details.classList.toggle("changed", !!change);
    details.classList.toggle("failed", status === "未满足");
    const summary = element("summary");
    const badge = element("span", status, "state");
    if (updates[id] && id !== "01.10-R08")
      badge.prepend(element("span", "未满足 →", "previous"));
    else if (change) badge.prepend(element("span", before + " →", "previous"));
    summary.append(
      element("span", id, "id"),
      element("span", updates[id]?.title || change?.title || text, "subject"),
      badge,
    );
    const body = element("div", "", "body");
    function field(name, content) {
      const p = element("p");
      p.append(element("b", name), element("span", content));
      body.append(p);
    }
    if (updates[id]) field("复验通过", updates[id].title);
    if (change) {
      field("原需求", text);
      field("复审依据", change.reason);
      field("回归要求", change.regression);
    } else if (extra?.observation) field("原观察", extra.observation);
    const links = element("div", "", "links");
    if (updates[id]) links.append(link("修复后证据", updates[id].evidence));
    const task = tasks[id];
    if (task)
      links.append(
        link(task.id + " · " + task.priority + " 方案", task.detail),
      );
    if (change)
      links.append(
        link(
          change.evidence.endsWith(".json") ? "复审请求记录" : "原测试脚本",
          change.evidence,
        ),
      );
    if (current?.additions[id])
      links.append(link(current.additions[id].task + " · 验收证据", url));
    else
      links.append(
        link("原验收详情", archive + "index.html#" + id),
        link(change ? "12.14 观察记录" : label, archive + url),
      );
    if (extra?.image) links.append(link("原实拍", archive + extra.image));
    links.append(link("定位此条", "#" + id));
    body.append(links);
    details.append(summary, body);
    return details;
  }

  const aside = byId("supplement");
  function additions(words) {
    aside.replaceChildren();
    for (const original of supplement) {
      const item = { ...original, ...updates[original.id] };
      if (active && active !== "delta" && active !== item.status) continue;
      if (group.value && !item.module.startsWith(group.value + ".")) continue;
      if (module.value && module.value !== item.module) continue;
      const search = [
        item.id,
        item.title,
        item.task,
        item.reason,
        item.requirement,
        item.regression,
      ]
        .join(" ")
        .toLowerCase();
      if (!words.every((word) => search.includes(word))) continue;
      const article = element("article");
      article.id = item.id;
      const title = element("h2");
      title.append(
        element("span", (current ? "新增 · " : "另列 · ") + item.id, "id"),
        element("span", item.title),
        element(
          "span",
          item.status +
            " · " +
            item.priority +
            (current ? "" : " · 不计入 604 条"),
          "meta",
        ),
      );
      const links = element("div", "", "links");
      if (current) links.append(link("修复后证据", item.evidence));
      links.append(
        link(item.task + " 方案", item.detail),
        link("受控实测记录", item.source),
        link("覆盖前 .forma", item.files.before),
        link("覆盖后 .forma", item.files.after),
      );
      article.append(
        title,
        element("p", (current ? "修复前　" : "") + item.reason),
      );
      if (words.length || module.value)
        article.append(element("p", "回归要求　" + item.regression));
      article.append(links);
      aside.append(article);
    }
    aside.hidden = !aside.childElementCount;
  }

  let active = "delta";
  function render() {
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    additions(words);
    for (const button of states.children) {
      button.setAttribute(
        "aria-pressed",
        String(active === button.dataset.status),
      );
    }
    const sections = [];
    let hits = 0;
    for (const m of modules) {
      if (
        (group.value && group.value !== m.group.id) ||
        (module.value && module.value !== m.id)
      )
        continue;
      const matched = m.rows.filter(
        (r) =>
          (!active ||
            (active === "delta"
              ? current
                ? !!updates[r.id]
                : !!r.change
              : r.status === active)) &&
          words.every((w) => r.search.includes(w)),
      );
      if (!matched.length) continue;
      sections.push({ m, matched });
      hits += matched.length;
    }
    if (active === "delta") {
      const priority = Object.keys(current ? updates : changes);
      sections.sort(
        (a, b) =>
          priority.indexOf(a.matched[0].id) - priority.indexOf(b.matched[0].id),
      );
    }
    const open = hits <= 5;
    const fragment = document.createDocumentFragment();
    for (const { m, matched } of sections) {
      const section = element("section", "", "block");
      const title = element("h2");
      title.append(
        link(
          m.id + "  " + m.title,
          m.id === "06.07"
            ? "../../../../specs/FLOW-COMPARISON.md"
            : archive + m.path,
        ),
        element(
          "span",
          m.group.title +
            " · " +
            matched.length +
            " / " +
            m.rows.length +
            " 条",
          "meta",
        ),
      );
      section.append(title, ...matched.map((r) => row(r, open)));
      fragment.append(section);
    }
    if (!hits && aside.hidden)
      fragment.append(element("p", "没有匹配的需求，请检查筛选条件或重置。"));
    list.replaceChildren(fragment);
    byId("count").textContent = current
      ? "当前清单 · " + (hits + aside.childElementCount) + " 条需求"
      : !hits && !aside.hidden
        ? "匹配 1 条补充需求，历史清单没有同号记录。"
        : "历史清单 · " + sections.length + " 个模块 · " + hits + " 条需求";
    expand.hidden = !hits;
    expansion();
  }

  function expansion() {
    expand.textContent = list.querySelector("details:not([open])")
      ? "全部展开"
      : "全部收起";
  }
  list.addEventListener("toggle", expansion, true);
  expand.addEventListener("click", () => {
    const open = !!list.querySelector("details:not([open])");
    for (const item of list.querySelectorAll("details")) item.open = open;
  });
  function filter() {
    if (active === "delta") active = "";
    render();
  }
  query.addEventListener("input", filter);
  group.addEventListener("change", () => {
    populate();
    filter();
  });
  module.addEventListener("change", filter);
  function reset(id = "") {
    query.value = id;
    group.value = "";
    populate();
    active = id ? "" : "delta";
    render();
  }
  byId("reset").addEventListener("click", () => {
    history.replaceState(null, "", location.pathname + location.search);
    reset();
    query.focus();
  });
  function route() {
    const id = location.hash.slice(1);
    if (/^0[1-8]$/.test(id)) {
      reset();
      group.value = id;
      group.dispatchEvent(new Event("change"));
      return;
    }
    reset(
      /^(?:\d{2}\.\d{2}(?:-R\d{2})?|(?:UI|RV|MOB|FD)-\d{2})$/.test(id)
        ? id
        : "",
    );
  }
  window.addEventListener("hashchange", route);
  route();
})();

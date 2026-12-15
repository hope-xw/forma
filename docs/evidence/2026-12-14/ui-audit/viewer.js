(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const groups = Array.isArray(window.catalog) ? window.catalog : [];
  const { issues = [], walk = [] } = window.review || {};
  const modules = groups.flatMap((group) => group.modules);
  const requests = modules.flatMap((module) => module.req);
  const states = ["通过", "历史", "待验", "未满足"];
  const tones = {
    通过: "passed",
    历史: "history",
    待验: "todo",
    未满足: "failed",
    P0: "P0",
    P1: "P1",
    P2: "P2",
  };
  const view = { group: "", state: "", priority: "", screen: "catalog" };
  const query = byId("query");
  const root = byId("modules");
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const link = (url, text, cls) => {
    const a = el("a", cls, text);
    if (url && !/^(?:javascript|data|vbscript):/i.test(url.trim()))
      a.href = url;
    return a;
  };
  const press = (name, label, action) => {
    const b = el("button", tones[name]);
    b.type = "button";
    b.dataset.choice = name;
    b.setAttribute("aria-pressed", String(!name));
    b.setAttribute("aria-label", label);
    b.addEventListener("click", action);
    return b;
  };
  const selectButton = (parent, value) => {
    for (const b of parent.querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.dataset.choice === value));
  };
  const badge = (text) =>
    el("span", "badge " + (tones[text] || "history"), text);
  const picture = (src, alt) => {
    const image = el("img");
    image.alt = alt;
    image.loading = "lazy";
    image.decoding = "async";
    image.src = src;
    return image;
  };
  const matchesID = (text, id) =>
    String(text)
      .match(/UI-\d+|\d{2}\.\d{2}-R\d+/g)
      ?.includes(id);
  const related = (id) => issues.filter((issue) => matchesID(issue[2], id));
  const toneCount = (name, label, count, action) => {
    const b = press(name, label + " " + count, action);
    if (name) b.append(el("i", "dot"));
    b.append(label, el("strong", null, count));
    return b;
  };
  byId("n-mod").textContent = modules.length;
  byId("n-issue").textContent = issues.length;
  byId("n-walk").textContent = walk.length;
  const legacy = modules.filter((m) => m.legacy).length;
  byId("overview").textContent =
    groups.length +
    " 类功能，" +
    modules.length +
    " 个模块，" +
    requests.length +
    " 条需求。保留原有 " +
    legacy +
    " 个编号，补录 " +
    (modules.length - legacy) +
    " 个模块。";
  if (groups.length !== 8 || !window.review) {
    const warning = el(
      "p",
      "warning",
      "清单数据未完整加载。请保留 catalog 目录，或通过总索引查看分册。",
    );
    warning.setAttribute("role", "alert");
    document.querySelector(".bar").after(warning);
  }
  const scope = byId("scope");
  const matchesScope = (row) =>
    !scope.value ||
    (scope.value === "all-rechecks"
      ? !!row[5]
      : row[5]?.previous === scope.value);
  function scopeCounts() {
    const included = requests.filter(matchesScope);
    byId("states").replaceChildren();
    byId("meter").replaceChildren();
    for (const state of ["", ...states]) {
      const n = state
        ? included.filter((row) => row[2] === state).length
        : included.length;
      if (state && n) {
        const segment = el("i", tones[state]);
        segment.style.flex = String(n);
        byId("meter").append(segment);
      }
      byId("states").append(
        toneCount(state, state || "全部需求", n, () => {
          view.state = state;
          renderCatalog();
        }),
      );
    }
  }
  scopeCounts();
  scope.addEventListener("change", () => {
    view.state = "";
    scopeCounts();
    renderCatalog();
  });
  const chooseGroup = (id) => {
    view.group = id;
    renderCatalog();
  };
  for (const { id, title, modules: rows } of [
    { id: "", title: "全部分类", modules },
    ...groups,
  ]) {
    const label = (id ? id + " " : "") + title;
    const button = press(id, label + "，" + rows.length + " 个模块", () =>
      chooseGroup(id),
    );
    if (id) button.append(el("span", "id", id));
    button.append(el("span", null, title), el("span", "num", rows.length));
    byId("groups").append(button);
    byId("group-select").add(new Option(label + " · " + rows.length, id));
  }
  byId("group-select").addEventListener("change", (e) =>
    chooseGroup(e.target.value),
  );
  const opened = new Set();
  const updateExpansion = () => {
    const details = [...root.querySelectorAll("details")];
    byId("expand").disabled = !details.length;
    byId("expand").textContent =
      details.every((d) => d.open) && details.length ? "收起全部" : "展开全部";
  };
  byId("expand").addEventListener("click", () => {
    const next = !!root.querySelector("details:not([open])");
    for (const d of root.querySelectorAll("details")) d.open = next;
    updateExpansion();
  });
  function clear() {
    query.value = "";
    if (scope.value) {
      scope.value = "";
      scopeCounts();
    }
    view.state = "";
    view.group = "";
    opened.clear();
  }
  byId("reset").addEventListener("click", () => {
    clear();
    renderCatalog();
    query.focus();
  });
  query.addEventListener("input", () => renderCatalog());
  document.addEventListener("keydown", (e) => {
    if (
      view.screen !== "catalog" ||
      e.defaultPrevented ||
      e.isComposing ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey
    )
      return;
    if (
      e.key === "/" &&
      !e.target.closest("input,textarea,select,[contenteditable]")
    ) {
      e.preventDefault();
      query.focus();
      query.select();
    }
  });
  function requirement(row) {
    const [id, description, state, evidence, url, recheck] = row;
    const box = el("div", "requirement");
    box.id = "req-" + id;
    const content = el("div", "copy");
    content.append(el("p", null, description));
    if (recheck) content.append(el("p", "observation", recheck.observation));
    const refs = el(
      "p",
      "evidence",
      recheck ? recheck.previous + " → " + state : evidence,
    );
    if (recheck?.image) refs.append(link(recheck.image, "查看现场 ↗"));
    if (url) refs.append(link(url, "查看依据 ↗"));
    for (const issue of related(id))
      refs.append(link("#" + issue[0], issue[0] + " · " + issue[1] + " 方案"));
    content.append(refs);
    box.append(link("#" + id, id, "id"), content, badge(state));
    return box;
  }
  function card(m, rows, autoOpen) {
    const item = el("details");
    item.id = "mod-" + m.id;
    item.open = opened.has(m.id) || autoOpen;
    const head = el("summary");
    const count =
      rows.length === m.req.length
        ? "通过 " +
          rows.filter((row) => row[2] === "通过").length +
          " / " +
          m.req.length
        : "匹配 " + rows.length + " / " + m.req.length;
    const status = badge(m.state);
    status.title = "模块状态";
    status.setAttribute("aria-label", "模块状态 " + m.state);
    head.append(
      el("span", "id", m.id),
      el("strong", null, m.title),
      el("span", "num", count),
      status,
    );
    const entry = el("p", "entry", m.entry);
    entry.append(
      link(m.path, m.legacy ? "原编号 · 查看分册 ↗" : "补录 · 查看分册 ↗"),
    );
    item.append(head, entry);
    for (const row of rows) item.append(requirement(row));
    item.addEventListener("toggle", () => {
      if (!item.isConnected) return;
      if (!autoOpen && item.open) opened.add(m.id);
      else opened.delete(m.id);
      updateExpansion();
    });
    return item;
  }
  function renderCatalog(target = "") {
    selectButton(byId("states"), view.state);
    selectButton(byId("groups"), view.group);
    byId("group-select").value = view.group;
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const result = [];
    let total = 0;
    for (const group of groups) {
      if (view.group && group.id !== view.group) continue;
      for (const m of group.modules) {
        const fields = [group.title, m.id, m.title, m.entry]
          .join(" ")
          .toLowerCase();
        const rows = m.req.filter((row) => {
          if (!matchesScope(row)) return false;
          if (view.state && row[2] !== view.state) return false;
          if (!words.length) return true;
          const data = (
            fields +
            " " +
            row.slice(0, 4).join(" ") +
            " " +
            (row[5]?.observation ?? "") +
            " " +
            related(row[0])
              .map((i) => i[0])
              .join(" ")
          ).toLowerCase();
          return words.every((term) => data.includes(term));
        });
        if (!rows.length) continue;
        total += rows.length;
        result.push({ m, rows });
      }
    }
    const focusResults =
      (scope.value || words.length > 0 || view.state !== "") && total <= 60;
    const fragment = document.createDocumentFragment();
    for (const { m, rows } of result)
      fragment.append(card(m, rows, focusResults || target.startsWith(m.id)));
    if (!result.length)
      fragment.append(
        el("p", "empty", "没有匹配的需求。试试缩短关键词或清除筛选。"),
      );
    root.replaceChildren(fragment);
    byId("matches").textContent =
      result.length + " 个模块 · " + total + " 条需求";
    byId("reset").disabled = !(
      scope.value ||
      words.length ||
      view.state ||
      view.group
    );
    updateExpansion();
  }
  const priorities = [...new Set(issues.map((issue) => issue[1]))].sort();
  const priorityNames = {
    P0: "文件风险",
    P1: "操作受阻或误判",
    P2: "查找与反馈",
  };
  for (const p of ["", ...priorities]) {
    const label = p
      ? [p, priorityNames[p]].filter(Boolean).join(" · ")
      : "全部问题";
    const count = issues.filter((i) => !p || i[1] === p).length;
    byId("priority").append(
      toneCount(p, label, count, () => {
        view.priority = p;
        renderIssues();
      }),
    );
  }
  function renderIssues() {
    selectButton(byId("priority"), view.priority);
    const list = byId("issue-list");
    list.replaceChildren();
    for (const [id, level, ref, title, proposal, path] of [...issues].sort(
      (a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]),
    )) {
      if (view.priority && view.priority !== level) continue;
      const article = el("article", "issue");
      article.id = "issue-" + id;
      const copy = el("div");
      const head = el("div", "issue-head");
      head.append(badge(level), link("#" + id, id, "id"));
      for (const code of String(ref).match(/\d{2}\.\d{2}-R\d+/g) || [])
        head.append(link("#" + code, code));
      copy.append(
        head,
        el("h2", null, title),
        el("p", null, proposal),
        link(path, "方案与验收条件 ↗", "more"),
      );
      const shots = el("div", "issue-pictures");
      for (const [step, image, caption, status] of walk) {
        if (!matchesID(status, id)) continue;
        const a = link("#walk-" + step);
        a.append(picture(image, caption), "实拍 " + step + " →");
        shots.append(a);
      }
      article.append(copy);
      if (id === "UI-16")
        copy.append(
          link("recheck/files/capacity.json", "查看标签状态前后对照 ↗", "more"),
        );
      if (shots.childElementCount) article.append(shots);
      else article.classList.add("no-shot");
      list.append(article);
    }
  }
  function renderWalk() {
    if (byId("walk-list").childElementCount) return;
    for (const [step, image, caption, status, observation] of walk) {
      const article = el("article", "shot");
      article.id = "shot-" + step;
      const stepLink = link("#walk-" + step, step);
      stepLink.title = caption;
      stepLink.setAttribute("aria-label", "步骤 " + step + " " + caption);
      byId("steps").append(stepLink);
      const media = link(image);
      media.target = "_blank";
      media.rel = "noopener";
      media.append(picture(image, "打开原图 · " + caption));
      const copy = el("div", "shot-copy");
      const head = el("div", "shot-top");
      head.append(el("span", "id", "步骤 " + step));
      const refs = issues.filter((i) => matchesID(status, i[0]));
      if (!refs.length) head.append(badge(status));
      for (const issue of refs)
        head.append(
          link("#" + issue[0], issue[0] + " · " + issue[1] + " 方案 →"),
        );
      const open = link(image, "查看原图 ↗", "more");
      open.target = "_blank";
      open.rel = "noopener";
      copy.append(
        head,
        el("h2", null, caption),
        el("p", null, observation),
        open,
      );
      article.append(media, copy);
      byId("walk-list").append(article);
    }
  }
  function route() {
    const hash = location.hash.slice(1);
    if (hash === "main" && byId("modules").childElementCount) {
      byId("main").focus();
      window.scrollTo(0, 0);
      return;
    }
    const requirementId = /^\d{2}\.\d{2}(?:-R\d+)?$/.test(hash);
    const section =
      hash === "issues" || hash.startsWith("UI-")
        ? "issues"
        : hash === "walk" || hash.startsWith("walk-")
          ? "walk"
          : "catalog";
    view.screen = section;
    for (const a of document.querySelectorAll("nav a")) {
      const active = a.hash === "#" + section;
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
      byId("pane-" + a.hash.slice(1)).hidden = !active;
    }
    document
      .querySelectorAll(".highlight")
      .forEach((node) => node.classList.remove("highlight"));
    let target;
    if (section === "catalog") {
      if (requirementId) clear();
      renderCatalog(hash);
      if (requirementId)
        target = byId((hash.includes("-R") ? "req-" : "mod-") + hash);
    } else if (section === "issues") {
      if (hash !== "issues") view.priority = "";
      renderIssues();
      target = byId("issue-" + hash);
    } else {
      renderWalk();
      target = byId("shot-" + hash.slice(5));
    }
    if (target) {
      target.classList.add("highlight");
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "center" });
    } else {
      window.scrollTo(0, 0);
    }
  }
  window.addEventListener("hashchange", route);
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (
      a &&
      a.hash === location.hash &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey
    ) {
      e.preventDefault();
      route();
    }
  });
  route();
})();

import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import original from "../../interface-review/prototype/fixture.mjs";
const doc = structuredClone(original),
  dir = fileURLToPath(new URL(".", import.meta.url));
doc.nodes = doc.nodes.filter((n) => !["Limit", "Dangling"].includes(n.id));
const source = doc.nodes.find((n) => n.id === "Actions"),
  other = doc.nodes.find((n) => n.id === "Next");
const nav = {
  kind: "navigate",
  target: "Detail",
  transition: {
    type: "push",
    duration: 300,
    direction: "right",
    easing: "ease-out",
  },
};
const variable = { kind: "set", variable: "red", value: "#c24f49" };
source.name = other.name = "折叠列表与长条件验收 · 同名图层";
source.interaction = {
  trigger: "delay",
  delayMs: 15400,
  requiresOnline: true,
  condition: { variable: "blue", value: "#0066dd", operator: "different" },
  actions: [nav, { kind: "set", variable: "tag", value: "收货地址" }, variable],
  otherwise: [
    { kind: "control", target: "Switch", value: false },
    { ...nav, kind: "overlay", position: "bottom" },
  ],
};
source.interactions = [
  {
    trigger: "hover",
    condition: { variable: "price", operator: "greater", value: 29.5 },
    actions: [{ kind: "set", variable: "count", value: 14 }, { kind: "back" }],
    otherwise: [{ kind: "toggle", variable: "ready" }],
  },
];
other.interaction = {
  trigger: "delay",
  delayMs: 15400,
  condition: { variable: "blue", value: "#ff6600", operator: "equals" },
  actions: [nav],
};
const origin = process.env.FORMA_URL || "http://127.0.0.1:5360/";
assert.equal(new URL(origin).hostname, "127.0.0.1");
const browser = await launchQaBrowser("chromium");
const p = await browser.newPage({
  viewport: { width: 1200, height: 530 },
  colorScheme: "dark",
  deviceScaleFactor: 1,
  serviceWorkers: "block",
});
await p.route("**/*", (r) => {
  const u = new URL(r.request().url());
  return u.origin === new URL(origin).origin &&
    !u.pathname.startsWith("/api/agent/")
    ? r.continue()
    : r.abort();
});
await p.routeWebSocket("**/*", () => {});
await p.addInitScript(() => {
  localStorage.setItem("forma.ui-theme", "dark");
  localStorage.setItem("forma.editor.panel.right", "320");
});
const out = { engine: browser.version(), observations: [], errors: [] };
const tableMetrics = async (table) =>
  table.evaluate((row) => {
    const colors = (styles) => styles.match(/[\d.]+/g).map(Number);
    const mix = ([r, g, b, a = 1], back) =>
      [r, g, b].map((v, i) => v * a + back[i] * (1 - a));
    const lum = (arr) =>
      arr
        .map((v) => v / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (el) => {
      const chain = [];
      let current = el;
      while (current) {
        chain.unshift(colors(getComputedStyle(current).backgroundColor));
        current = current.parentElement;
      }
      const bg = chain.reduce((bg, fg) => mix(fg, bg), [255, 255, 255]);
      const fg = mix(colors(getComputedStyle(el).color), bg);
      const a = lum(bg),
        b = lum(fg);
      return {
        fg: fg.map(Math.round),
        bg: bg.map(Math.round),
        ratio:
          Math.round(
            ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100,
          ) / 100,
      };
    };
    return {
      row: getComputedStyle(row).backgroundColor,
      cell: getComputedStyle(row.querySelector("td")).backgroundColor,
      variable: contrast(row.querySelector("td input")),
      deletion: contrast(row.querySelector("td:last-child button svg")),
    };
  });
p.on("pageerror", (e) => out.errors.push(e.message));
const record = (name, detail, shot) => {
  const rec = { name, detail, ...(shot && { shot }) };
  out.observations.push(rec);
  console.log(name, JSON.stringify(detail).slice(0, 180));
  writeFileSync(dir + "short.json", JSON.stringify(out, null, 2) + "\n");
};
const panel = p.locator(".app:visible .right-panel"),
  b = (name, scope = p) => scope.getByRole("button", { name, exact: true }),
  f = (name, scope = panel) => scope.getByLabel(name, { exact: true }),
  rule = panel.locator(".prototype-rule").first();
p.setDefaultTimeout(3400);
const tick = () =>
  p.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
const shot = async (id, scope = panel) => {
  await p.mouse.move(430, 70);
  await tick();
  const name = "short-" + id + ".png";
  await scope.screenshot({ path: dir + name });
  return name;
};
const pick = async (id) => {
  await p
    .locator('[data-layer-id="' + id + '"] .layer-main')
    .first()
    .click();
  await tick();
};
const dims = () =>
  panel.evaluate((panel) => {
    const bounds = panel.getBoundingClientRect(),
      first = panel.querySelector(".inspector-tabs").getBoundingClientRect();
    const boxes = [...panel.querySelectorAll("button,input,select")].filter(
      (el) => el.offsetWidth > 0,
    );
    const outside = boxes.filter((el) => {
      const r = el.getBoundingClientRect();
      return r.left < bounds.left - 1 || r.right > bounds.right + 1;
    });
    return {
      background: getComputedStyle(panel).backgroundColor,
      width: panel.offsetWidth,
      height: panel.offsetHeight,
      contentHeight: panel.scrollHeight,
      top: panel.scrollTop,
      header: first.bottom,
      overflow: panel.scrollWidth - panel.clientWidth,
      outside: outside.map((e) => e.ariaLabel || e.innerText),
      n: boxes.length,
      minNumber: Math.min(
        ...boxes.filter((e) => e.type === "number").map((e) => e.offsetWidth),
      ),
    };
  });
const active = () =>
  p.evaluate(() => {
    const a = document.activeElement,
      r = a.getBoundingClientRect(),
      x = r.left + r.width / 2,
      y = r.top + r.height / 2,
      hit = document.elementFromPoint(x, y);
    const old = a.closest(".right-panel");
    const sticky =
      old?.querySelector(".inspector-tabs")?.getBoundingClientRect().bottom ??
      0;
    return {
      tag: a.tagName,
      name:
        a.tagName === "BODY"
          ? "body"
          : a.getAttribute("aria-label") ||
            a.textContent?.trim().slice(0, 22) ||
            a.tagName,
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      branch: a.closest("[data-branch]")?.dataset.branch,
      row: a.closest("[data-action-index]")?.dataset.actionIndex,
      inside: !!old,
      visible: !!hit && a.contains(hit),
      ...(old &&
        !a.closest(".inspector-tabs") &&
        r.top < sticky - 1 && { behind: Math.round(sticky - r.top) }),
      ...(r.bottom > innerHeight + 1 && {
        below: Math.round(r.bottom - innerHeight),
      }),
    };
  });
try {
  await p.goto(new URL("?editor=1", origin).href);
  await p.locator('[data-testid="design-file-input"]').setInputFiles({
    name: "短窗键盘.forma.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await pick("Actions");
  await b("原型").click();
  await tick();
  const divider = p.getByRole("separator", { name: "属性栏宽度" });
  record("初始深色", await dims());
  for (const key of ["Shift+ArrowRight", "Home"]) {
    await divider.press(key);
    await tick();
    record("分隔条 " + key, await dims());
  }
  await p.setViewportSize({ width: 1024, height: 470 });
  await tick();
  record("缩至 1024 × 470", await dims(), await shot("compact"));
  out.build = await p
    .locator("script[type=module][src]")
    .first()
    .getAttribute("src");
  const count = await panel
    .locator(
      ".prototype-panel button:enabled,.prototype-panel input:enabled,.prototype-panel select:enabled,.prototype-panel summary",
    )
    .count();
  await panel.locator(".prototype-flows summary").focus();
  for (const reverse of [false, true]) {
    const focus = [];
    const steps = count - 1;
    for (let n = 0; n < steps; n++) {
      await p.keyboard.press(reverse ? "Shift+Tab" : "Tab");
      await tick();
      const point = await active();
      focus.push(point);
      if (
        !point.inside ||
        (!reverse && point.name === "添加交互") ||
        (reverse && point.name.startsWith("全部流程起点"))
      )
        break;
    }
    const hidden = focus.filter((e) => !e.visible || e.behind || e.below);
    record(reverse ? "反向制表导航" : "正向制表导航", {
      count: focus.length,
      hidden,
      focus,
    });
  }
  const add = b("添加交互");
  await add.press("Enter");
  await tick();
  record("回车新建交互", await active());
  await f("新交互触发方式").selectOption("delay");
  await f("新动作类型").selectOption("set");
  await f("新动作目标").selectOption("red");
  const sw = b("编辑新动作赋值颜色");
  await sw.press("Space");
  const pop = p.locator(".color-popover");
  await pop.waitFor();
  await tick();
  record("草稿色板", await pop.boundingBox(), await shot("popover", p));
  await p.keyboard.press("Escape");
  await tick();
  record("Esc 退出色板", {
    focus: await active(),
    draft: await f("新动作目标").count(),
  });
  await f("新动作目标").press("Escape");
  await tick();
  record("Esc 退出草稿", {
    focus: await active(),
    draft: await f("新动作目标").count(),
  });
  await b("删除交互 2").press("Enter");
  await tick();
  record("长列表删除确认", await active(), await shot("confirm"));
  await p.keyboard.press("Escape");
  await tick();
  record("确认中 Esc", await active());
  await f("延迟毫秒").fill("70000");
  await f("延迟毫秒").press("Enter");
  await tick();
  await pick("Next");
  record(
    "切同名、同延迟图层",
    {
      value: await f("延迟毫秒").inputValue(),
      invalid: await f("延迟毫秒").getAttribute("aria-invalid"),
      target: await f("条件 HEX").inputValue(),
      geo: await dims(),
    },
    await shot("switch"),
  );
  await pick("Actions");
  record("再切回", {
    value: await f("延迟毫秒").inputValue(),
    invalid: await f("延迟毫秒").getAttribute("aria-invalid"),
    target: await f("条件 HEX").inputValue(),
  });
  const branch = rule.locator('[data-branch="actions"]');
  await branch.locator(".prototype-disclosure").press("Space");
  await tick();
  record("空格收起主动作", {
    actions: await branch.locator(".prototype-action").count(),
    other: await rule
      .locator('[data-branch="otherwise"] .prototype-action')
      .count(),
  });
  await b("交互 1").press("Enter");
  await tick();
  record(
    "回车收起交互 1",
    {
      summary: await panel.locator(".prototype-summary").innerText(),
      other: await f("交互 2 条件变量").count(),
    },
    await shot("folded"),
  );
  await panel.locator(".prototype-summary").press("Enter");
  await tick();
  record("从摘要回车展开", {
    focus: await active(),
    folded: await branch
      .locator(".prototype-disclosure")
      .getAttribute("aria-expanded"),
  });
  await p.keyboard.press("Tab");
  await tick();
  record("摘要展开后继续 Tab", await active(), await shot("after-tab"));
  await b("管理原型变量").press("Enter");
  const dialog = p.getByRole("dialog", { name: "变量与样式" });
  await dialog.waitFor();
  const nameField = f("变量名称 颜色/品牌色", dialog);
  await nameField.click();
  await p.mouse.move(510, 4);
  await tick();
  const selected = dialog.locator(".variable-table tbody tr.selected");
  record(
    "变量表选中行对比度",
    await tableMetrics(selected),
    await shot("selected", p),
  );
  const otherRow = dialog.locator(".variable-table tbody tr").last();
  await otherRow.hover();
  await tick();
  record("变量表悬停行对比度", await tableMetrics(otherRow));
  const colors = dialog.locator(".paint-swatch");
  if (await colors.count()) await colors.first().click();
  await pop.waitFor();
  await tick();
  record(
    "变量窗口内再开色板",
    { dialog: await dialog.boundingBox(), popup: await pop.boundingBox() },
    await shot("nested", p),
  );
  await p.keyboard.press("Escape");
  await tick();
  record("嵌套 Esc 1", {
    dialog: await dialog.count(),
    popover: await pop.count(),
    focus: await active(),
  });
  await p.keyboard.press("Escape");
  await tick();
  record("嵌套 Esc 2", { dialog: await dialog.count(), focus: await active() });
  await p.setViewportSize({ width: 964, height: 368 });
  await tick();
  const condition = b("编辑条件颜色");
  await condition.click();
  await pop.waitFor();
  await tick();
  const bounds = await pop.boundingBox();
  record(
    "极短窗条件色板",
    {
      viewport: p.viewportSize(),
      bounds,
      scroll: await pop.evaluate((el) => [
        el.scrollHeight,
        el.clientHeight,
        el.querySelector(".color-popover-body")?.scrollHeight,
      ]),
    },
    await shot("tiny", p),
  );
  const body = pop.locator(".color-popover-body");
  const steps = [];
  for (let i = 0; i < 15; i++) {
    await p.keyboard.press("Tab");
    await tick();
    const control = await active();
    const top = await body.evaluate((el) => el.scrollTop);
    steps.push({ ...control, scrollTop: top });
    if (top > 0 && control.name.startsWith("使用颜色")) break;
  }
  record("极短窗色板内 Tab 触底", steps, await shot("tiny-bottom", p));
  await p.keyboard.press("Escape");
  await tick();
  record("小窗色板退出", await active());
  await b("交互 1").press("Enter");
  await panel.locator(".prototype-summary").press("Enter");
  await tick();
  const afterExpand = await active();
  await p.keyboard.press("Backspace");
  await tick();
  const still = await p
    .locator('[data-layer-id="Actions"] .layer-main')
    .count();
  record("在隔离样本复核摘要展开后的退格键", {
    afterExpand,
    layerRemains: !!still,
    selected: await p
      .locator(".layer-row.active")
      .evaluateAll((els) => els.map((e) => e.dataset.layerId)),
  });
  if (still) {
    for (const k of ["ArrowRight", "Shift+ArrowDown", "]", "[", "Delete"]) {
      await p.keyboard.press(k);
      await tick();
      record("原型折叠按钮聚焦时 " + k, {
        focus: await active(),
        layerRemains: !!(await p
          .locator('[data-layer-id="Actions"] .layer-main')
          .count()),
      });
    }
    await f("文件菜单", p).last().click();
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      b("保存本地副本 (.forma)").click(),
    ]);
    const saved = JSON.parse(
      strFromU8(unzipSync(readFileSync(await d.path()))["document.json"]),
    );
    const describe = (doc) => {
      const node = doc.nodes.find((n) => n.id === "Actions");
      return node
        ? {
            x: node.style.x,
            y: node.style.y,
            order: doc.nodes
              .filter((n) => n.parentId === node.parentId)
              .map((n) => n.id),
          }
        : null;
    };
    record("下载本地副本复核坐标和层序", {
      expected: describe(doc),
      actual: describe(saved),
    });
    await pick("Actions");
    await p.keyboard.press("Delete");
    await tick();
    const rows = p.locator('[data-layer-id="Actions"] .layer-main');
    record("图层树按 Delete", { layerRemains: !!(await rows.count()) });
    await p.keyboard.press("ControlOrMeta+z");
    await tick();
    record("撤销图层树删除", { layerRemains: !!(await rows.count()) });
  }
  assert.deepEqual(out.errors, []);
  if (process.env.FORMA_VERIFY !== "0") {
    const metrics = Object.fromEntries(
      out.observations.map((e) => [e.name, e.detail]),
    );
    assert.equal(metrics["从摘要回车展开"].focus.name, "交互 1");
    assert.equal(metrics["摘要展开后继续 Tab"].name, "管理原型变量");
    for (const k of ["变量表选中行对比度", "变量表悬停行对比度"])
      assert.ok(metrics[k].deletion.ratio >= 3);
    assert.equal(still, 1);
    const downloaded = metrics["下载本地副本复核坐标和层序"];
    assert.deepEqual(downloaded.actual, downloaded.expected);
    assert.equal(metrics["图层树按 Delete"].layerRemains, false);
    assert.equal(metrics["撤销图层树删除"].layerRemains, true);
    for (const k of ["正向制表导航", "反向制表导航"])
      assert.deepEqual(metrics[k].hidden, []);
    assert.deepEqual(metrics["缩至 1024 × 470"].outside, []);
  }
} catch (e) {
  console.error(e);
  console.error((await panel.innerText()).slice(-220));
  await p.screenshot({ path: dir + "short-debug.png" });
  process.exitCode = 1;
} finally {
  await browser.close();
}

// Run against a dev or preview server. This imports a temporary file into a fresh
// browser context and verifies selection through the layer tree before each tab.
// FORMA_URL=http://127.0.0.1:5173 node scripts/check-inspector-matrix.mjs --screenshots
// MATRIX_SHOTS='^(frame|button)$' narrows screenshots only, never the assertions.
import { strict as assert } from "node:assert";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { tsImport } from "tsx/esm/api";
import { launchQaBrowser } from "./qa-browser.mjs";
const { createNode, nodeSchema, parseDocument } = await tsImport(
  "../src/domain/document.ts",
  import.meta.url,
);
const { drawnLine, defaultRadial, radialVector } = await tsImport(
  "../src/domain/shape-tools.ts",
  import.meta.url,
);
const { assetHash } = await tsImport(
  "../src/domain/asset-bytes.ts",
  import.meta.url,
);
async function fixture() {
  const nodes = [];
  function add(type, id, parentId = "frame", style = {}, extra = {}) {
    const node = createNode(type, parentId);
    Object.assign(node, { id, name: id }, extra);
    Object.assign(node.style, { x: 12, y: nodes.length * 45 }, style);
    nodes.push(node);
    return node;
  }
  add(
    "frame",
    "frame",
    null,
    { x: 80, y: 80, width: 393, height: 852, radius: 0, clipContent: true },
    { name: "iPhone 16", interaction: { requiresOnline: true } },
  );
  add("rectangle", "rectangle");
  add(
    "button",
    "button",
    "frame",
    {},
    {
      interaction: {
        requiresOnline: true,
        actions: [
          {
            kind: "navigate",
            target: "row",
            resetScroll: true,
            transition: { type: "move-in", duration: 300, direction: "right" },
          },
        ],
      },
    },
  );
  add("text", "text");
  add("ellipse", "ellipse");
  add(
    "vector",
    "vector",
    "frame",
    {},
    {
      vector: {
        width: 80,
        height: 64,
        paths: [{ d: "M0 0 L40 10 L80 50 Z", fill: true, strokeWidth: 2 }],
      },
    },
  );
  add(
    "vector",
    "line",
    "frame",
    {},
    { vector: drawnLine({ x: 0, y: 0 }, { x: 120, y: 35 }).vector },
  );
  for (const kind of ["star", "polygon"])
    add(
      "vector",
      kind,
      "frame",
      {},
      { vector: radialVector(defaultRadial(kind), 120, 95) },
    );
  add("group", "group");
  add("rectangle", "child", "group", { x: 0, y: 0 });
  add("section", "section", null, { x: 540, y: 80 });
  add("slice", "slice", null, { x: 570, y: 100 });
  for (const layout of ["row", "column", "grid"])
    add("frame", layout, null, {
      layout,
      x: 1200,
      y: nodes.length * 120,
      height: 100,
    });
  add("rectangle", "grid-cell", "grid", {
    gridCell: { row: 1, column: 1 },
    widthMode: "fill",
  });
  add(
    "text",
    "rich-text",
    "row",
    { widthMode: "hug", heightMode: "hug" },
    {
      text: "套餐 ¥99",
      textRuns: [
        { start: 3, end: 6, style: { fontWeight: 700, color: "#6677aa" } },
      ],
    },
  );
  add("group", "mask", "frame", {}, { maskSourceId: "mask-source" });
  add("ellipse", "mask-source", "mask", { y: 0 });
  add("rectangle", "masked", "mask", { y: 0 });
  add("group", "boolean", "frame", {}, { booleanOperation: "subtract" });
  add("rectangle", "operand", "boolean", { y: 0 });
  add("ellipse", "cut", "boolean", { y: 0, x: 80 });
  add("rectangle", "locked", "frame", {}, { locked: true });
  add("rectangle", "hidden", "frame", {}, { hidden: true });
  const png = await readFile(new URL("./fixtures/p3-red.png", import.meta.url));
  const assetId = "img-" + (await assetHash(png));
  const images = {
    [assetId]: {
      name: "P3 red",
      data: "data:image/png;base64," + png.toString("base64"),
      width: 8,
      height: 8,
    },
  };
  add(
    "rectangle",
    "image",
    "frame",
    {},
    { image: { assetId, fit: "cover", x: 50, y: 50, zoom: 1 } },
  );
  add("rectangle", "effects", "frame", {
    gradient: {
      type: "linear",
      angle: 25,
      stops: [
        { offset: 0, color: "#204081", opacity: 1 },
        { offset: 1, color: "#223355", opacity: 0.6 },
      ],
    },
    corners: { tl: 8, tr: 8, br: 5, bl: 5 },
    stroke: "#80aad0",
    strokeWidth: 2,
    strokeStyle: "dashed",
    strokeDash: "4 2",
    strokeSides: { top: 2, bottom: 2, left: 1, right: 1 },
    shadows: [
      {
        x: 0,
        y: 4,
        blur: 12,
        spread: 0,
        color: "#223355",
        opacity: 0.2,
        inset: true,
      },
    ],
    blur: 2,
  });
  add(
    "frame",
    "guides",
    null,
    {
      x: 1750,
      y: 100,
      layoutGuides: ["columns", "grid", "rows"].map((kind) => ({
        kind,
        id: kind,
      })),
    },
    {
      exportSettings: [{ id: "web", format: "webp", scale: 2, suffix: "@2x" }],
    },
  );
  for (const kind of nodeSchema.shape.control.unwrap().shape.kind.options) {
    const value =
      kind === "switch" || kind === "checkbox"
        ? true
        : kind === "textfield"
          ? "输入"
          : kind === "segmented"
            ? "上午"
            : 5;
    add(
      "rectangle",
      "control-" + kind,
      "column",
      {},
      {
        control: {
          kind,
          label: "检查 " + kind,
          value,
          options: kind === "segmented" ? ["上午", "下午"] : undefined,
        },
      },
    );
  }
  const designSystem = {
    collections: {
      app: {
        id: "app",
        name: "应用",
        defaultModeId: "default",
        modes: [{ id: "default", name: "默认" }],
      },
    },
    variables: {
      ready: {
        id: "ready",
        collectionId: "app",
        name: "已登录",
        type: "boolean",
        values: { default: true },
      },
      accent: {
        id: "accent",
        collectionId: "app",
        name: "品牌主色",
        type: "color",
        values: { default: "#4455cc" },
      },
    },
    styles: {},
    activeModes: {},
  };
  add(
    "rectangle",
    "bound",
    "frame",
    {},
    {
      variableBindings: { fill: "accent" },
      interaction: {
        condition: { variable: "ready", operator: "equals", value: true },
        actions: [{ kind: "overlay", position: "center", target: "row" }],
        otherwise: [{ kind: "set", variable: "ready", value: true }],
      },
      interactions: [
        { trigger: "delay", delayMs: 650, actions: [{ kind: "back" }] },
      ],
    },
  );
  const id = "inspector-matrix";
  const ref = { libraryId: "ui", componentId: "action" };
  add(
    "group",
    "component-set",
    null,
    { x: 2200, y: 80, width: 680, height: 200 },
    { componentSet: ref },
  );
  const variants = ["normal", "hover"].map((state, i) => {
    const master = add(
      "frame",
      "master-" + state,
      "component-set",
      { x: i * 320, y: 0, width: 300, height: 100 },
      { templateKey: "root" },
    );
    const label = add(
      "text",
      "title-" + state,
      master.id,
      { x: 8, y: 8 },
      { templateKey: "label" },
    );
    const instance = add(
      "frame",
      "instance-" + state,
      null,
      { ...master.style, x: 2200 + i * 320, y: 400 },
      { templateKey: "root", instance: { ...ref, variantId: state } },
    );
    add("text", "nested-" + state, instance.id, label.style, {
      templateKey: "label",
    });
    return {
      id: state,
      name: state,
      masterNodeId: i ? master.id : undefined,
      properties: { 状态: state },
      nodes: [{ ...master, parentId: null }, label],
    };
  });
  const libraries = {
    ui: {
      format: "forma/library",
      version: 1,
      id: "ui",
      name: "移动端基础组件库",
      description: "",
      revision: 1,
      source: { name: "Forma", license: "MIT" },
      components: [
        {
          id: "action",
          name: "PrimaryButtonWithVeryLongUnbrokenName",
          category: "Buttons",
          description: "",
          master: { documentId: id, nodeId: "master-normal" },
          variants,
          exposed: [
            { id: "text", name: "文案", kind: "text", target: "label" },
            { id: "show", name: "显示标题", kind: "visible", target: "label" },
          ],
        },
      ],
    },
  };
  assert.deepEqual(
    new Set(nodes.map((n) => n.type)),
    new Set(nodeSchema.shape.type.options),
  );
  return parseDocument({
    schemaVersion: 1,
    id,
    name: "属性检查",
    revision: 0,
    tokens: {},
    nodes,
    images,
    libraries,
    designSystem,
  });
}
function measure(panel) {
  const rect = panel.getBoundingClientRect();
  const issues = [],
    checks = [];
  // A control can fit while its second line crosses the divider. Compare
  // actual text fragments with their boxes and with adjacent controls.
  // Ignore closed details (some engines still return ranges inside them)
  // and the sticky tab strip, which deliberately covers scrolled content.
  function rendered(el) {
    if (
      el.closest(
        "details:not([open]) > :not(summary), .inspector-tabs, [hidden], .sr-only, svg, style",
      )
    )
      return false;
    return el.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
    });
  }
  function intersects(a, b) {
    return (
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
    );
  }
  const text = [],
    truncated = [];
  const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const label = node.textContent.trim();
    const el = node.parentElement;
    if (!label || el.closest("select,option,textarea") || !rendered(el))
      continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const line of range.getClientRects()) {
      if (!line.width || !line.height) continue;
      let shortened = false;
      for (let owner = el; owner !== panel; owner = owner.parentElement) {
        const s = getComputedStyle(owner);
        if (s.display === "contents" || s.display === "inline") continue;
        const box = owner.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        const x = Math.max(box.left - line.left, line.right - box.right);
        const y = Math.max(box.top - line.top, line.bottom - box.bottom);
        if (y > 2) issues.push(["vertical-text", label, owner.tagName, y]);
        if (x <= 1) continue;
        if (s.textOverflow === "ellipsis" && el.closest("[title],[data-tip]")) {
          truncated.push(label);
          shortened = true;
          break;
        }
        if (x > 2 || ["hidden", "clip"].includes(s.overflowX))
          issues.push(["horizontal-text", label, owner.tagName, x]);
      }
      if (shortened) continue;
      for (const entry of text)
        if (el !== entry.el && intersects(line, entry.line))
          issues.push(["overlap-text", label, entry.label]);
      text.push({ el, line, label });
    }
  }
  let controls = 0;
  for (const el of panel.querySelectorAll(
    "input, select, textarea, button, summary",
  )) {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (!r.width || !r.height || style.visibility === "hidden") continue;
    controls++;
    const label =
      el.getAttribute("aria-label") ||
      el.getAttribute("title") ||
      el.innerText?.slice(0, 25) ||
      el.labels?.[0]?.innerText ||
      el.className;
    if (rendered(el))
      for (const entry of text)
        if (!el.contains(entry.el) && intersects(r, entry.line))
          issues.push(["covered-text", entry.label, label]);
    if (r.x < rect.x - 1 || r.right > rect.right + 1)
      issues.push([
        "outside",
        label,
        Math.round(r.x - rect.x),
        Math.round(r.right - rect.x),
      ]);
    if (el.matches(".layout-advanced-pair summary") && r.height > 27)
      issues.push(["wrapped-summary", label, r.height]);
    if (el.type === "checkbox") {
      const dims = [label, r.width, r.height];
      checks.push(dims);
      if (
        r.width !== 14 ||
        r.height !== 14 ||
        parseFloat(style.paddingLeft) ||
        parseFloat(style.paddingTop)
      )
        issues.push(["checkbox", ...dims]);
    }
    if (
      el.matches(
        "input:not([type='checkbox'],[type='range'],[type='file'],[type='color']),select",
      )
    ) {
      // Chromium reports content width for some native inputs' clientWidth.
      // Start at the rendered border box to avoid deducting the padding twice.
      const usable =
        r.width -
        parseFloat(style.borderLeftWidth) -
        parseFloat(style.borderRightWidth) -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      if (usable < 16) issues.push(["input", label, usable]);
    }
    if (
      el.tagName === "SELECT" &&
      style.backgroundImage === "none" &&
      style.appearance === "none"
    )
      issues.push(["arrow", label]);
  }
  if (panel.scrollWidth > panel.clientWidth + 1)
    issues.push(["overflow", panel.scrollWidth - panel.clientWidth]);
  return {
    width: rect.width,
    height: rect.height,
    scroll: panel.scrollHeight,
    controls,
    textFragments: text.length,
    truncated,
    checks,
    issues,
  };
}
const shots =
  process.argv.includes("--screenshots") &&
  new RegExp(process.env.MATRIX_SHOTS || ".");
const dir = process.env.OUTPUT_DIR || "output/inspector-matrix";
await mkdir(dir, { recursive: true });
const doc = await fixture();
const engine = process.env.BROWSER_ENGINE || "chromium";
const browser = await launchQaBrowser(engine);
const results = [],
  errors = [];
try {
  for (const theme of ["light", "dark"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: theme === "light" ? 912 : 620 },
      colorScheme: theme,
    });
    page.on("pageerror", (err) => errors.push(err.message));
    page.setDefaultTimeout(15000);
    const app = page.locator(".app:visible");
    const panel = app.locator(".right-panel");
    const button = (name) => app.getByRole("button", { name, exact: true });
    await page.goto(
      new URL("?editor=1", process.env.FORMA_URL || "http://127.0.0.1:5173")
        .href,
    );
    await app.locator('[data-testid="design-file-input"]').setInputFiles({
      name: "inspector-matrix.forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    const row = (id) => app.locator('[data-layer-id="' + id + '"] .layer-main');
    await row("frame").waitFor();
    if ((await app.getAttribute("data-theme")) !== theme)
      await button(theme === "dark" ? "切换深色主题" : "切换浅色主题").click();
    assert.equal(await app.getAttribute("data-theme"), theme);
    if (theme === "dark")
      await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    const selections = {
      empty: [],
      ...Object.fromEntries(doc.nodes.map((n) => [n.id, [n.id]])),
      mixed: ["rectangle", "text"],
      "multi-instance": ["instance-normal", "instance-hover"],
      "multi-master": ["master-normal", "master-hover"],
      "multi-shape": ["rectangle", "ellipse", "polygon"],
    };
    async function reveal(id) {
      if (await row(id).count()) return;
      const parent = doc.nodes.find((n) => n.id === id).parentId;
      assert.ok(parent, "Missing root " + id);
      await reveal(parent);
      await app
        .locator('[data-layer-id="' + parent + '"] .tree-toggle')
        .click();
    }
    for (const [id, ids] of Object.entries(selections)) {
      for (const [index, target] of ids.entries()) {
        await reveal(target);
        await row(target).click({ modifiers: index ? ["ControlOrMeta"] : [] });
      }
      assert.deepEqual(
        (
          await app
            .locator(".layer-row.active")
            .evaluateAll((items) => items.map((item) => item.dataset.layerId))
        ).sort(),
        [...ids].sort(),
        id,
      );
      for (const tab of ["design", "prototype"]) {
        const b = button(tab === "design" ? "设计" : "原型");
        if ((await b.getAttribute("aria-pressed")) !== "true") await b.click();
        await page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(() => r())),
            ),
        );
        if (
          tab === "design" &&
          [
            "text",
            "grid",
            "effects",
            "image",
            "master-normal",
            "control-switch",
            "guides",
          ].includes(id)
        ) {
          for (const summary of await panel
            .locator("details > summary")
            .all()) {
            if (
              (await summary.isVisible()) &&
              !(await summary.evaluate((el) => el.parentElement.open))
            )
              await summary.click();
          }
          if (id === "guides") await button("展开网格参数").first().click();
          // The native details element opens before React mounts the fields
          // from its toggle event. Wait for the contents before counting them.
          await panel.getByLabel("父容器", { exact: true }).waitFor();
        }
        const observation = await panel.evaluate(measure);
        if (id === "bound" && tab === "design" && theme === "light") {
          assert.equal(observation.truncated.includes("品牌主色"), false);
          await panel
            .locator(".base-paint-row .binding-trigger > span")
            .filter({ hasText: "品牌主色" })
            .waitFor();
        }
        assert.equal(
          await b.getAttribute("aria-pressed"),
          "true",
          id + " " + tab,
        );
        assert.equal(observation.width, theme === "light" ? 292 : 256);
        if (tab === "design" && ids.length === 1)
          assert.equal(
            await panel.locator(".object-heading input").inputValue(),
            doc.nodes.find((node) => node.id === id).name,
          );
        if (tab === "prototype" && id === "frame")
          assert.equal(
            await panel.getByLabel("需要联网", { exact: true }).isChecked(),
            true,
          );
        results.push({ theme, id, tab, ...observation });

        if (shots && shots.test(id))
          await panel.screenshot({
            path: dir + "/" + theme + "-" + id + "-" + tab + ".png",
            animations: "disabled",
          });
      }
    }
    await page.close();
  }
} finally {
  await writeFile(
    dir + "/report.json",
    JSON.stringify(
      { engine, version: browser.version(), errors, results },
      null,
      2,
    ),
  );
  await browser.close();
}
console.log(
  results.length + " checks",
  Array.from(
    new Set(
      results.flatMap((r) => r.issues.map((issue) => JSON.stringify(issue))),
    ),
  ),
);
assert.deepEqual(errors, []);
assert.equal(results.filter((r) => r.issues.length).length, 0);

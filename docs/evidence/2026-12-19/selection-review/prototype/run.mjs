import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { fileURLToPath } from "node:url";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import assert from "node:assert/strict";
import sample from "../../interface-review/prototype/fixture.mjs";
const root = fileURLToPath(new URL(".", import.meta.url)),
  tmp = "output/selection-review/prototype/";
mkdirSync(tmp, { recursive: true });
const orig = JSON.parse(
    readFileSync(root + "../../inspector/inspector.forma.json"),
  ),
  rows = JSON.parse(readFileSync(root + "../../interface-delivery/rows.json"));
const rich = structuredClone(orig);
for (const [id, type, name, v] of [
  ["qty", "number", "件数", 7],
  ["note", "string", "文字", "文案"],
  ["stock", "boolean", "有货", false],
])
  rich.designSystem.variables[id] = {
    id,
    type,
    name,
    collectionId: "app",
    values: { default: v },
  };
const twin = structuredClone(sample);
twin.nodes = twin.nodes.filter((n) => !["Limit", "Dangling"].includes(n.id));
const rule = (trigger, delayMs, actions) => ({ trigger, delayMs, actions });
const h = twin.nodes.find((n) => n.id === "Home");
h.interaction = { flow: "首页" };
const input = twin.nodes.find((n) => n.id === "Input");
input.control.value = "访客";
input.interactions = [
  rule("delay", 150, [{ kind: "input", variable: "tag" }]),
  rule("hover", undefined, [{ kind: "input", variable: "tag" }]),
];
twin.nodes.push({
  ...input,
  id: "Echo",
  name: "同步输入",
  style: { ...input.style, x: 175 },
  control: { ...input.control, label: "同步显示" },
  interactions: undefined,
  interaction: { actions: [{ kind: "input", variable: "tag" }] },
});
const action = twin.nodes.find((n) => n.id === "Actions");
const nav = () => ({
  kind: "navigate",
  target: "Detail",
  transition: { type: "move-in", duration: 300 },
});
action.interaction = { actions: [nav(), nav()] };
const button = twin.nodes.find((n) => n.id === "Next");
button.name = action.name = "同名图层";
const origin = process.env.FORMA_URL || "http://127.0.0.1:5350/";
assert.equal(new URL(origin).hostname, "127.0.0.1");
const browser = await launchQaBrowser("chromium");
const mode = process.argv[2] || "probe",
  before = process.env.BEFORE === "yes",
  errors = [],
  records = [];
const report = (id, action, observed, shot) => {
  const r = { id, action, observed, ...(shot && { shot }) };
  records.push(r);
  console.log(id, action, JSON.stringify(observed));
  writeFileSync(tmp + mode + ".json", JSON.stringify(records, null, 2));
};
async function open(doc, work, short = false) {
  const p = await browser.newPage({
    viewport: { width: 1440, height: short ? 650 : 860 },
    colorScheme: short ? "dark" : "light",
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(4500);
  await p.addInitScript((short) => {
    localStorage.setItem("forma.ui-theme", short ? "dark" : "light");
    localStorage.setItem("forma.editor.panel.right", short ? "256" : "292");
  }, short);
  await p.routeWebSocket("**/*", () => {});
  await p.route("**/*", (r) => {
    const u = new URL(r.request().url());
    return u.origin === new URL(origin).origin &&
      !u.pathname.startsWith("/api/agent/")
      ? r.continue()
      : r.abort();
  });
  p.on("pageerror", (e) => errors.push(e.message));
  const panel = p.locator(".app:visible .right-panel");
  const b = (name, scope = p) =>
    scope.getByRole("button", { name, exact: true });
  const f = (name, scope = panel) => scope.getByLabel(name, { exact: true });
  const sel = async (n, v, s = panel) => {
    const el = typeof n === "string" ? f(n, s) : n;
    await el.selectOption(v);
    assert.equal(await el.inputValue(), v);
  };
  const edit = async (n, v, k = "Enter") => {
    const t = typeof n === "string" ? f(n) : n;
    await t.fill(String(v));
    if (k) await t.press(k);
  };
  const row = (id) =>
    p.locator('[data-layer-id="' + id + '"] .layer-main').first();
  async function reveal(id) {
    if (await row(id).count()) return;
    const par = doc.nodes.find((n) => n.id === id)?.parentId;
    if (!par) throw Error(id);
    await reveal(par);
    await p
      .locator('[data-layer-id="' + par + '"] .tree-toggle')
      .first()
      .click();
  }
  const pick = async (id, add = false) => {
    await reveal(id);
    await row(id).click({ modifiers: add ? ["ControlOrMeta"] : [] });
    assert.ok(
      await p.locator('[data-layer-id="' + id + '"].active').count(),
      id,
    );
  };
  const snap = async (id, scope = panel) => {
    await p.mouse.move(600, 60);
    const shot = (before ? "before-" : "") + id + ".png";
    await scope.screenshot({ path: root + shot });
    return shot;
  };
  const save = async () => {
    await f("文件菜单", p).last().click();
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      b("保存本地副本 (.forma)").click(),
    ]);
    return JSON.parse(
      strFromU8(unzipSync(readFileSync(await d.path()))["document.json"]),
    );
  };
  try {
    await p.goto(new URL("?editor=1", origin).href);
    await p.locator('[data-testid="design-file-input"]').setInputFiles({
      name: doc.name + ".forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    await row(doc.nodes[0].id).waitFor();
    await b("原型").click();
    await work({ p, panel, b, f, sel, edit, row, pick, snap, save, doc });
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error((await panel.innerText().catch(() => "")).slice(-530));
    await p.screenshot({ path: tmp + mode + "-error.png" });
    throw e;
  } finally {
    await p.close();
  }
}
const kind = async (s) =>
  s.locator("option:not(:disabled)").evaluateAll((a) => a.map((e) => e.value));
try {
  if (["details", "more", "preview", "inheritance", "online"].includes(mode)) {
    const deep = await import("./deep.mjs");
    await open(
      mode === "details" || mode === "inheritance"
        ? rich
        : mode === "preview"
          ? deep.typed(twin)
          : twin,
      (ctx) => deep[mode](ctx, report, tmp),
      mode !== "preview",
    );
  }
  if (mode === "matrix" || mode === "variants") {
    const instances = [
      "instance-normal",
      "nested-normal",
      "instance-hover",
      "nested-hover",
    ];
    // Changes on a source component affect its live instances. Exercise those
    // rows on a fresh import so the initial action order is the same as in the fixture.
    const pending = mode === "variants" ? rows.slice(39) : rows.slice(0, 39);
    for (const group of [
      pending.filter(([id]) => !instances.includes(id)),
      pending.filter(([id]) => instances.includes(id)),
    ]) {
      if (!group.length) continue;
      await open(rich, async (ctx) =>
        (await import("./matrix.mjs")).default(ctx, group, report),
      );
    }
  }
  if (mode === "probe")
    await open(
      twin,
      async ({ p, b, f, pick, panel, sel, edit, snap, save }) => {
        await pick("Actions");
        await b("添加动作").click();
        await sel("新动作类型", "navigate");
        await sel("新动作目标", "Detail");
        await pick("Next");
        await pick("Actions");
        const reopened = await f("新动作类型").count();
        report(
          "Actions",
          "同名图层 A 新动作选择 Detail，改选 B 后返回 A",
          { reopened },
          await snap("draft"),
        );
        if (reopened) await b("取消").click();
        await edit(f("转场时长毫秒").first(), 5555);
        await b("下移动作").first().click();
        const durations = await f("转场时长毫秒").evaluateAll((a) =>
          a.map((e) => e.value),
        );
        report(
          "Actions",
          "相同转场时间，首行输入无效值后下移",
          { durations },
          await snap("reorder"),
        );
        await pick("Input");
        await b("预览").click();
        const i = p.locator('[data-design-id="Input"] input').first(),
          echo = p.locator('[data-design-id="Echo"] input').first();
        await i.waitFor();
        await p.waitForTimeout(420);
        const delay = await echo.inputValue();
        await i.fill("本地改写");
        await p.mouse.move(20, 50);
        await i.hover();
        await p.waitForTimeout(230);
        const hover = await echo.inputValue();
        report(
          "Input",
          "初始访客延迟写变量，再输入本地改写并悬停",
          { delay, hover },
          await snap("typed", p),
        );
        await b("关闭预览").click();
        if (!before) {
          assert.equal(reopened, 0);
          assert.deepEqual(durations, ["300", "300"]);
          assert.equal(delay, "访客");
          assert.equal(hover, "本地改写");
        }
      },
      true,
    );
  if (mode === "probe")
    await open(rich, async ({ b, f, pick, sel, panel, snap }) => {
      for (const id of [
        "nested-normal",
        "slice",
        "section",
        "control-button",
        "control-slider",
        "control-switch",
        "control-progress",
        "mask-source",
        "cut",
      ]) {
        await pick(id);
        const can = await b("添加动作").isEnabled();
        if (can) {
          await b("添加动作").click();
          await sel("新动作类型", "input");
          const vars = await kind(f("新动作目标"));
          await b("取消").click();
          await f("需要联网").click();
          report(id, "写入触发值选项、勾选联网", {
            vars,
            checked: await f("需要联网").isChecked(),
            trigger: await f("触发方式").count(),
          });
        } else report(id, "添加动作", "禁用");
      }
    });
} finally {
  await browser.close();
}
writeFileSync(
  root + (before ? "before-" : "") + mode + ".json",
  JSON.stringify({ engine: browser.version(), records, errors }, null, 2) +
    "\n",
);

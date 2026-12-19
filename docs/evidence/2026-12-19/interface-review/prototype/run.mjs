// 在项目根目录执行。仅用回环预览，拒绝外部请求，无需真实设计稿或模型。
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { strict as assert } from "node:assert";
import doc from "./fixture.mjs";
const root = fileURLToPath(new URL(".", import.meta.url)),
  tmp = resolve("output/interface-review/prototype");
mkdirSync(tmp, { recursive: true });
const url = new URL(process.env.FORMA_URL || "http://127.0.0.1:5327/");
assert.equal(url.hostname, "127.0.0.1");
const browser = await launchQaBrowser("chromium");
const groups = [
  "scene",
  "actions",
  "rules",
  "colors",
  "variables",
  "edge",
  "empty",
];
for (const group of groups) {
  if (process.argv.length > 2 && !process.argv.includes(group)) continue;
  const rows = [];
  const narrow = ["rules", "colors", "edge", "empty"].includes(group);
  const p = await browser.newPage({
    viewport: { width: 1440, height: narrow ? 620 : 912 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", (route) =>
    new URL(route.request().url()).origin === url.origin
      ? route.continue()
      : route.abort(),
  );
  await p.addInitScript((n) => {
    localStorage.setItem("forma.ui-theme", n ? "dark" : "light");
    localStorage.setItem("forma.editor.panel.right", n ? "256" : "292");
  }, narrow);
  p.setDefaultTimeout(3200);
  const panel = p.locator(".app:visible .right-panel");
  const b = (name, scope = p) =>
    scope.getByRole("button", { name, exact: true });
  const f = (name, scope = p) => scope.getByLabel(name, { exact: true });
  const pick = async (name) => {
    await b("选择图层 " + name).click();
    await tick();
  };
  const tick = () =>
    p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const snap = async (id, scope = panel) => {
    await p.mouse.move(105, 30);
    await tick();
    const file = id + ".png";
    await scope.screenshot({ path: root + file });
    return file;
  };
  const record = (control, action, observed, status = "通过", shot) => {
    const row = {
      group: {
        scene: "原型与流程",
        rules: "触发和分支",
        actions: "动作与转场",
        colors: "原型色值",
        variables: "变量与样式",
        edge: "边界与预览",
        empty: "空文件与新增",
      }[group],
      control,
      action,
      observed: String(observed),
      status,
      ...(shot && { shot }),
    };
    rows.push(row);
    console.log(control, status, observed);
  };
  const select = async (name, value, scope = panel) => {
    const t = f(name, scope);
    await t.selectOption(value);
    await tick();
    return t.evaluate((e) => e.selectedOptions[0]?.textContent ?? "未选中");
  };
  const edit = async (name, value, key = "Enter", scope = panel) => {
    const t = f(name, scope);
    await t.fill(String(value));
    await t.press(key);
    await tick();
    return t.inputValue();
  };
  const focus = () =>
    p.evaluate(
      () =>
        document.activeElement.getAttribute("aria-label") ||
        document.activeElement.tagName,
    );
  const state = async (scope = panel) =>
    scope.evaluate((el) =>
      Array.from(
        el.querySelectorAll('input,button,summary,select,[role="slider"]'),
      )
        .filter((n) => n.offsetWidth && n.offsetHeight)
        .map((n) => [
          n.getAttribute("aria-label") ||
            n.textContent.trim().slice(0, 50) ||
            n.title,
          n.type,
          n.value,
          n.disabled ? "disabled" : "",
          n.offsetWidth,
          n.offsetHeight,
        ]),
    );
  const options = async (name, scope = panel) =>
    f(name, scope)
      .locator("option")
      .evaluateAll((items) =>
        items.map((n) => [n.value, n.textContent, n.disabled]),
      );
  const controls = {
    panel,
    b,
    f,
    pick,
    tick,
    snap,
    record,
    select,
    edit,
    focus,
    state,
    options,
    p,
    tmp,
    doc,
    assert,
  };
  try {
    await p.goto(new URL("?editor=1", url).href);
    await p.locator('[data-testid="design-file-input"]').setInputFiles({
      name: "购物流程练习.forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify(
          group === "empty"
            ? {
                ...doc,
                designSystem: undefined,
                pages: [doc.pages[0]],
                nodes: doc.nodes
                  .filter((n) => ["Home", "Next"].includes(n.id))
                  .map((n) => ({ ...n, interaction: {} })),
              }
            : {
                ...doc,
                nodes: doc.nodes.filter(
                  (n) =>
                    group === "edge" || !["Limit", "Dangling"].includes(n.id),
                ),
              },
        ),
      ),
    });
    await pick("iPhone 16");
    await b("原型").click();
    await f("流程名称").waitFor();
    await (await import("./" + group + ".mjs")).default(controls);
    assert.deepEqual(errors, []);
    writeFileSync(tmp + "/" + group + ".json", JSON.stringify(rows, null, 2));
  } catch (e) {
    console.error("FAIL", group, e, errors);
    process.exitCode = 1;
    await p.screenshot({ path: tmp + "/" + group + "-error.png" });
    writeFileSync(
      tmp + "/" + group + "-error.txt",
      JSON.stringify(await state(p.locator("body")), null, 2),
    );
  } finally {
    await p.close();
  }
}
await browser.close();
if (!process.exitCode && process.argv.length === 2) {
  const all = groups.flatMap((g) =>
    JSON.parse(readFileSync(tmp + "/" + g + ".json")),
  );
  writeFileSync(root + "cases.json", JSON.stringify(all, null, 2) + "\n");
  console.log(browser.version(), all.length);
}

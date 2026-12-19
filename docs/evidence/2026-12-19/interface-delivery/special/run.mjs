import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
// From the repository root, run against the locally built production preview.
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url)),
  tmp = "output/interface-delivery/special";
await mkdir(tmp, { recursive: true });
const host = new URL(process.env.FORMA_URL ?? "http://127.0.0.1:5341");
if (host.hostname !== "127.0.0.1") throw Error("仅连接本机预览");
const groups = [
  "controls",
  "typography",
  "typeDialog",
  "styles",
  "font",
  "guide",
  "vector",
  "geometry",
  "image",
  "studio",
  "instance",
  "master",
  "slot",
  "combine",
  "nested",
  "boolean",
  "mask",
  "input",
];
const todo = process.argv.length > 2 ? process.argv.slice(2) : groups;
if (
  todo.some((id) => !groups.includes(id)) ||
  new Set(todo).size !== todo.length
)
  throw Error("请使用不重复的组名，可选组为 " + groups.join("、"));
const browser = await launchQaBrowser("chromium");
const data = {},
  errors = [];
async function run(id) {
  const rows = (data[id] = []);
  const page = await browser.newPage({
    viewport: { width: 1280, height: 670 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  const save = await observeUiIcons(page.context(), "special-special-" + id);
  page.setDefaultTimeout(6500);
  page.on("pageerror", (err) => errors.push(id + " " + err.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (
      url.protocol === "http:" &&
      url.origin === host.origin &&
      !url.pathname.startsWith("/api/agent/")
    )
      return route.continue();
    return route.abort();
  });
  const app = page.locator(".app:visible"),
    panel = app.locator(".right-panel");
  const by = (scope, name) => scope.getByRole("button", { name, exact: true });
  const b = (name) => by(app, name),
    click = (name) => b(name).click(),
    f = (name) => page.getByLabel(name, { exact: true }),
    dlg = (name) => page.getByRole("dialog", { name, exact: true }),
    row = (name) => app.locator('[data-layer-id="' + name + '"] .layer-main');
  const edit = async (name, value, key = "Enter") => {
    await f(name).fill(String(value));
    await f(name).press(key);
    return await f(name).inputValue();
  };
  const open = async (name) => {
    const s = panel.locator("summary").filter({ hasText: name });
    if (!(await s.evaluate((el) => el.parentElement.open))) await s.click();
    return s.locator("..");
  };
  const shot = async (name, el = panel) => {
    await page.mouse.move(480, 90);
    await el.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(120);
    await el.screenshot({
      path: path.join(dir, name + ".png"),
      animations: "disabled",
    });
    return name + ".png";
  };
  const note = (group, control, action, observed, status = "通过", shot) =>
    rows.push({
      group,
      control,
      action,
      observed,
      status,
      ...(shot ? { shot } : {}),
    });
  const value = async (group, name, v, expected = v, key = "Enter") => {
    const orig = await f(name).inputValue(),
      actual = await edit(name, v, key);
    note(
      group,
      name,
      "输入 " + v + "，按 " + key,
      orig +
        " → " +
        actual +
        (actual === String(expected) ? "" : "，预期 " + expected),
      actual === String(expected) ? "通过" : "问题",
    );
  };
  const select = async (group, name, v) => {
    const r = f(name);
    await r.selectOption(v);
    const now = await r.inputValue();
    note(
      group,
      name,
      "选择 " + v,
      (await r.locator("option:checked").innerText()) + "（" + now + "）",
      now === v ? "通过" : "问题",
    );
  };
  const pressed = async (group, name, scope = app) => {
    const r = by(scope, name);
    const old = await r.getAttribute("aria-pressed");
    await r.click();
    const now = await r.getAttribute("aria-pressed");
    note(
      group,
      name,
      "点击按钮",
      "按下状态 " + old + " → " + now,
      now !== old ? "通过" : "部分",
    );
  };
  const doc = JSON.parse(
    await readFile(
      path.join(dir, "../../interface-review/special/special.forma.json"),
    ),
  );
  if (id === "boolean") {
    const find = (id) => doc.nodes.find((n) => n.id === id);
    find("boolean").booleanOperation = "compound";
    Object.assign(find("ellipse").style, { x: 48, y: 60 });
  }
  if (id === "controls")
    for (const n of doc.nodes.filter((n) => n.control)) {
      n.control.disabled = false;
      if (["slider", "stepper", "progress"].includes(n.control.kind))
        Object.assign(n.control, { min: 0, max: 10, step: 1 });
    }
  if (id === "slot" || id === "nested") {
    const src = doc.libraries.ui.components[0];
    for (let i = 1; i <= 45; i++)
      doc.libraries.ui.components.push({
        id: "Icon-" + i,
        name: "Icon-" + i,
        category: "Icons",
        description: "",
        variants: [
          {
            id: "glyph" + i,
            name: "普通",
            properties: {},
            nodes:
              i === 45
                ? structuredClone(src.variants[0].nodes)
                : [{ ...src.variants[0].nodes[0], id: "root-" + i }],
          },
        ],
      });
  }
  if (id === "nested") {
    const src = doc.libraries.ui.components[0];
    src.exposed.push({
      id: "icon",
      name: "图标",
      kind: "swap",
      target: "icon",
    });
    for (const [i, variant] of src.variants.entries()) {
      const slot = {
        ...variant.nodes[0],
        parentId: variant.nodes[0].id,
        id: "slot" + i,
        name: "图标",
        templateKey: "icon",
        nestedSlot: true,
        style: {
          ...variant.nodes[0].style,
          x: 100,
          y: 8,
          width: 40,
          height: 40,
        },
      };
      variant.nodes.push(slot);
      doc.nodes.push(slot, {
        ...slot,
        id: "slot-instance" + i,
        parentId: "instance-" + variant.id,
      });
    }
  }
  const reveal = async (name) => {
    if (await row(name).count()) return;
    const parent = doc.nodes.find((n) => n.id === name)?.parentId;
    if (!parent) throw Error("图层不存在 " + name);
    await reveal(parent);
    await app.locator('[data-layer-id="' + parent + '"] .tree-toggle').click();
  };
  const pick = async (...ids) => {
    for (const [i, name] of ids.entries()) {
      await reveal(name);
      await row(name).click({ modifiers: i ? ["ControlOrMeta"] : [] });
    }
    const active = await app
      .locator(".layer-row.active")
      .evaluateAll((els) => els.map((e) => e.dataset.layerId));
    if (ids.some((n) => !active.includes(n)) || active.length !== ids.length)
      throw Error("选区不符 " + active);
  };
  try {
    await page.goto(new URL("?editor=1", host).href);
    await app.locator('[data-testid="design-file-input"]').setInputFiles(
      {
        name: "special.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      },
      { timeout: 12000 },
    );
    await row("frame").waitFor({ timeout: 10000 });
    await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    const task = await import("./" + id + ".mjs");
    await task.default({
      app,
      page,
      panel,
      b,
      by,
      click,
      f,
      dlg,
      row,
      pick,
      edit,
      open,
      shot,
      note,
      value,
      select,
      pressed,
      doc,
    });
    console.log(id, rows.length);
  } catch (e) {
    errors.push([id, String(e), e.stack]);
    console.error(id, e.stack);
    await page.screenshot({ path: tmp + "/" + id + ".png" });
  } finally {
    await writeFile(tmp + "/" + id + ".json", JSON.stringify(rows, null, 2));
    save();
    await page.close();
  }
}
try {
  for (let i = 0; i < todo.length; i += 3)
    await Promise.all(todo.slice(i, i + 3).map(run));
  if (errors.length) {
    process.exitCode = 1;
    console.error("未完成", errors.length);
  } else if (!process.argv[2]) {
    await writeFile(
      path.join(dir, "cases.json"),
      JSON.stringify(
        groups.flatMap((g) => data[g]),
        null,
        2,
      ) + "\n",
    );
    console.log("浏览器", browser.version());
  }
} finally {
  await browser.close();
}

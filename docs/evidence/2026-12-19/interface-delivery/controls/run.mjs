import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
import assert from "node:assert/strict";
import { mkdir, writeFile, readFile, mkdtemp } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { preview } from "vite";
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import fixture from "./fixture.mjs";
const dir = path.dirname(fileURLToPath(import.meta.url)),
  tmp = "output/interface-delivery/controls",
  origin = "http://127.0.0.1:5341";
await mkdir(tmp, { recursive: true });
const { doc, ids } = fixture(),
  browser = await launchQaBrowser("chromium");
const page = await browser.newPage({
  viewport: { width: 1440, height: 870 },
  deviceScaleFactor: 1,
  colorScheme: "dark",
  acceptDownloads: true,
});
const save = await observeUiIcons(page.context(), "special-controls-edit");
page.setDefaultTimeout(20000);
let exported;
const checks = [];
const note = (name, observed, expected) => {
  console.log(name, observed);
  assert.deepEqual(observed, expected, name);
  checks.push({ name, observed });
};
const wait = (ms) => page.waitForTimeout(ms),
  app = page.locator(".app:visible"),
  panel = app.locator(".control-inspector"),
  b = (n) => app.getByRole("button", { name: n, exact: true }),
  f = (n) => panel.getByLabel(n, { exact: true }),
  click = async (name) => {
    await b(name).click();
    await wait(100);
  };
const pick = async (...names) => {
  for (const [i, n] of names.entries()) {
    const row = app.locator(
      '[data-layer-id="' + (ids[n] ?? n) + '"] .layer-main',
    );
    await row.click({ modifiers: i ? ["ControlOrMeta"] : [] });
  }
  await wait(80);
};
const entry = async (name, value, key = "Enter") => {
  await f(name).fill(String(value));
  await f(name).press(key);
  await wait(70);
};
const val = (name) => f(name).inputValue();
const field = async (name, value) => {
  await entry(name, value);
  note(name, await val(name), String(value));
};
const shot = async (name, el = panel) => {
  await page.mouse.move(500, 95);
  await wait(100);
  await el.screenshot({
    path: path.join(dir, name + ".png"),
    animations: "disabled",
  });
};
const change = async (n) => {
  const old = await f(n).isChecked();
  await f(n).click();
  note(n, await f(n).isChecked(), !old);
};
const invalid = async (name, value) => {
  await entry(name, value);
  note(
    name + " 拒绝 " + String(value).slice(0, 8),
    await f(name).getAttribute("aria-invalid"),
    "true",
  );
  note("保留草稿", await val(name), String(value));
  await shot(
    "invalid-" +
      (name === "可访问名称" ? "label" : name === "步长" ? "step" : "option"),
  );
  await f(name).press("Escape");
};
async function interactions() {
  await page.goto(origin + "/?editor=1");
  await app.locator('[data-testid="design-file-input"]').setInputFiles({
    name: "controls.forma.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
  await pick("button");
  await invalid("可访问名称", "a".repeat(201));
  await field("可访问名称", "提交变更");
  await change("禁用控件");
  await click("撤销");
  note("撤销禁用", await f("禁用控件").isChecked(), false);
  await click("重做");
  note("重做禁用", await f("禁用控件").isChecked(), true);
  await shot("button");
  await pick("toggle");
  await change("初始开启");
  await shot("toggle");
  await pick("toggle", "checkbox");
  note(
    "多选混合状态",
    await f("初始选中").evaluate((el) => el.indeterminate),
    true,
  );
  await shot("mixed");
  await f("初始选中").check();
  await click("撤销");
  note(
    "多选撤销",
    await f("初始选中").evaluate((el) => el.indeterminate),
    true,
  );
  await pick("checkbox");
  await change("初始选中");
  await shot("checkbox");
  await pick("text-field");
  await field("初始文本", "城市漫步");
  await entry("初始文本", "临时", "Escape");
  note("Esc 放弃", await val("初始文本"), "城市漫步");
  await shot("textfield");
  await pick("slider");
  await invalid("步长", 0);
  await field("初始值", 40);
  await field("步长", 5);
  await field("最大值", 80);
  await shot("slider");
  await pick("stepper");
  await field("初始值", 3);
  await field("最小值", 1);
  await field("最大值", 9);
  await field("步长", 2);
  await shot("stepper");
  await pick("segmented");
  await f("默认选项").selectOption("1");
  await panel.locator("summary").click();
  await invalid("选项 2", "概览");
  await field("选项 2", "统计");
  await click("上移选项 2");
  note("选项上移跟随默认", await val("默认选项"), "0");
  await click("下移选项 1");
  await click("添加选项");
  await field("选项 4", "收藏");
  await click("移除选项 3");
  note("移除保留默认", await val("默认选项"), "1");
  await click("撤销");
  note("撤销移除", await val("选项 4"), "收藏");
  await shot("segmented");
  await pick("progress");
  await field("当前值", 45);
  await field("最大值", 60);
  await shot("progress");
  await click("切换图层锁定");
  note(
    "锁定不可改",
    [await f("当前值").isDisabled(), await f("可访问名称").isDisabled()],
    [true, true],
  );
  await click("切换图层锁定");
  await pick("controls");
  await click("预览");
  await player("preview");
  await click("关闭预览");
  const native = page.waitForEvent("download");
  await click("设计文件");
  const file = path.resolve(tmp, "controls.forma");
  await (await native).saveAs(file);
  const fresh = await browser.newPage({
    viewport: { width: 1440, height: 870 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
    acceptDownloads: true,
  });
  const saveReopened = await observeUiIcons(
    fresh.context(),
    "special-controls-reopen",
  );
  await fresh.route("**/*", localOnly);
  const zip = path.resolve(tmp + "/controls.zip");
  try {
    await fresh.goto(origin + "/?editor=1");
    const workspace = fresh.locator(".app:visible");
    await workspace
      .locator('[data-testid="design-file-input"]')
      .setInputFiles(file);
    await workspace
      .getByRole("separator", { name: "属性栏宽度" })
      .press("Home");
    const layer = (id) =>
      workspace.locator(
        '[data-layer-id="' + (ids[id] ?? id) + '"] .layer-main',
      );
    const controls = workspace.locator(".control-inspector");
    for (const [id, name, expected] of [
      ["button", "可访问名称", "提交变更"],
      ["toggle", "初始开启", false],
      ["checkbox", "初始选中", false],
      ["text-field", "初始文本", "城市漫步"],
      ["slider", "最大值", "80"],
      ["stepper", "步长", "2"],
      ["progress", "当前值", "45"],
      ["segmented", "默认选项", "1"],
    ]) {
      await layer(id).click();
      const input = controls.getByLabel(name, { exact: true });
      note(
        "重开 " + name,
        typeof expected === "boolean"
          ? await input.isChecked()
          : await input.inputValue(),
        expected,
      );
    }
    await controls.locator("summary").click();
    note(
      "重开 选项 4",
      await controls.getByLabel("选项 4", { exact: true }).inputValue(),
      "收藏",
    );
    await shot("reopened", controls);
    await layer("controls").click();
    const pending = fresh.waitForEvent("download");
    await workspace
      .getByRole("button", { name: "导出 React 项目", exact: true })
      .click();
    await (await pending).saveAs(zip);
  } finally {
    saveReopened();
    await fresh.close();
  }
  const work = await mkdtemp(path.resolve(tmp, "project-"));
  execFileSync("unzip", ["-q", zip, "-d", work]);
  console.log("unzip", work);
  const design = JSON.parse(
    await readFile(work + "/design.forma.json", "utf8"),
  );
  for (const node of doc.nodes) {
    const after = design.nodes.find((n) => n.id === node.id);
    assert(after);
    assert.deepEqual(after.style, node.style);
    assert.equal(after.text, node.text);
  }
  note("导出未改写图层样式及文本", design.nodes.length, doc.nodes.length);
  const output = execFileSync("npm", ["run", "build"], {
    cwd: work,
    encoding: "utf8",
    maxBuffer: 2e6,
  });
  await writeFile(tmp + "/export-build.log", output);
  exported = await preview({
    root: work,
    configFile: false,
    preview: { host: "127.0.0.1", port: 5348, strictPort: true },
  });
  const buildPage = await browser.newPage({
    viewport: { width: 1440, height: 870 },
  });
  await buildPage.route("**/*", (r) =>
    new URL(r.request().url()).origin === "http://127.0.0.1:5348"
      ? r.continue()
      : r.abort(),
  );
  await buildPage.goto("http://127.0.0.1:5348/");
  await player("export", buildPage);
}
async function player(mode, target = page) {
  const layer = (id) =>
    target.locator('[data-design-id="' + (ids[id] ?? id) + '"]');
  await layer("controls").waitFor();
  await wait(400);
  await shot(mode, layer("controls"));
  const check = (...args) => note(mode + " " + args[0], args[1], args[2]);
  check(
    "禁用按钮",
    await layer("button")
      .getByRole("button", { name: "提交变更" })
      .isDisabled(),
    true,
  );
  for (const [id, role] of [
    ["toggle", "switch"],
    ["checkbox", "checkbox"],
  ])
    check(
      role,
      await layer(id).getByRole(role).getAttribute("aria-checked"),
      "false",
    );
  check(
    "初始文本",
    await layer("text-field").getByRole("textbox").inputValue(),
    "城市漫步",
  );
  const range = layer("slider").getByRole("slider");
  check(
    "滑块",
    [
      await range.inputValue(),
      await range.getAttribute("max"),
      await range.getAttribute("step"),
    ],
    ["40", "80", "5"],
  );
  const stepper = layer("stepper");
  check("步进初始值", await stepper.locator("output").innerText(), "3");
  const seg = layer("segmented");
  check(
    "选项",
    await seg
      .getByRole("button")
      .evaluateAll((els) =>
        els.map((e) => [
          e.getAttribute("aria-label"),
          e.getAttribute("aria-pressed"),
        ]),
      ),
    [
      ["概览", "false"],
      ["统计", "true"],
      ["文件", "false"],
      ["收藏", "false"],
    ],
  );
  const progress = layer("progress").getByRole("progressbar");
  check(
    "进度",
    [
      await progress.getAttribute("aria-valuenow"),
      await progress.getAttribute("aria-valuemax"),
    ],
    ["45", "60"],
  );
  await stepper.getByRole("button", { name: "数量 增加" }).click();
  check("单击步进", await stepper.locator("output").innerText(), "5");
  await range.press("ArrowRight");
  check("滑块键盘步进", await range.inputValue(), "45");
  await seg.getByRole("button", { name: "收藏" }).click();
  check(
    "新增分段可点击",
    await seg
      .getByRole("button", { name: "收藏" })
      .getAttribute("aria-pressed"),
    "true",
  );
}
function localOnly(r) {
  const u = new URL(r.request().url());
  return [origin, "http://127.0.0.1:5348"].includes(u.origin) &&
    !u.pathname.startsWith("/api/")
    ? r.continue()
    : r.abort();
}
try {
  await page.route("**/*", localOnly);
  await interactions();
  console.log("通过", checks.length, browser.version());
  await writeFile(dir + "/checks.json", JSON.stringify(checks, null, 2) + "\n");
} catch (e) {
  await page.screenshot({ path: tmp + "/failed.png" });
  throw e;
} finally {
  save();
  await exported?.close();
  await browser.close();
}

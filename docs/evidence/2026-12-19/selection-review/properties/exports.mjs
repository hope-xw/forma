import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
const dir = path.dirname(fileURLToPath(import.meta.url));
const read = async (name) =>
  JSON.parse(await readFile(path.join(dir, name), "utf8"));
const doc = await read("../../inspector/inspector.forma.json");
const lookup = new Map();
for (const name of [
  "geometry",
  "layout",
  "typography",
  "controls",
  "components",
])
  for (const r of await read(name + ".json"))
    lookup.set(r.selection, r.targets);
const origin = new URL(process.env.FORMA_URL ?? "http://127.0.0.1:5355/")
  .origin;
assert.equal(new URL(origin).hostname, "127.0.0.1");
const requested = process.argv.slice(2);
const ids = requested.length
  ? requested
  : [
      ...new Set([
        "effects",
        "slice",
        "nested-normal",
        "locked",
        "hidden",
        "guides",
        "boolean",
        "frame",
        ...lookup.keys(),
      ]),
    ];
const browser = await launchQaBrowser("chromium");
const context = await browser.newContext({
  viewport: { width: 1280, height: 670 },
  deviceScaleFactor: 1,
  colorScheme: "dark",
  acceptDownloads: true,
  serviceWorkers: "block",
});
await context.route("**/*", (r) => {
  const u = new URL(r.request().url());
  return u.origin === origin &&
    !u.pathname.startsWith("/api/") &&
    r.request().method() === "GET"
    ? r.continue()
    : r.abort();
});
const page = await context.newPage();
page.setDefaultTimeout(3500);
const app = page.locator(".app:visible"),
  panel = app.locator(".right-panel"),
  box = panel.locator(".fp-export-section");
const b = (name, scope = app) =>
  scope.getByRole("button", { name, exact: true });
const f = (name) => box.getByLabel(name, { exact: true });
const row = (s) => app.locator('[data-layer-id="' + s + '"] .layer-main');
const selected = () =>
  app
    .locator(".layer-row.active")
    .evaluateAll((nodes) => nodes.map((n) => n.dataset.layerId).sort());
const modal = page.getByRole("dialog", { name: "批量导出素材" });
const batch = "批量导出切图与切片",
  preview = "切换导出预览",
  primary = "导出所选图层",
  add = "添加导出配置";
const current = async () =>
  box.locator(".fp-export-preview-meta span").allTextContents();
const paths = () => modal.locator(".fp-batch-filename").allTextContents();
const inputs = modal.locator(".fp-batch-item input"),
  all = modal.locator(".fp-modal-toolbar input"),
  download = modal.locator(".fp-scale-apply");
const config = (doc) =>
  doc.nodes
    .filter((n) => n.exportSettings?.length)
    .map((n) => [n.id, n.exportSettings]);
const reference = config(doc);
const logs = [];
let id;
const note = (control, action, observed, ok = true, shot) => {
  const item = {
    selection: id,
    targets: lookup.get(id),
    group: "exports",
    control,
    action,
    observed: JSON.stringify(observed),
    status: typeof ok === "string" ? ok : ok ? "通过" : "问题",
    ...(shot ? { shot } : {}),
  };
  logs.push(item);
  if (item.status === "问题")
    console.error("FAIL", id, control, item.observed.slice(0, 380));
};
page.on("pageerror", (e) => note("浏览器错误", "执行时异常", e.message, false));
const shot = async (name, target = box) => {
  await page.mouse.move(500, 50);
  const filename = "export-" + id + "-" + name + ".png";
  await target.screenshot({
    path: path.join(dir, filename),
    animations: "disabled",
  });
  return filename;
};
const reveal = async (name) => {
  if (await row(name).count()) return;
  const parent = doc.nodes.find((n) => n.id === name)?.parentId;
  if (!parent) return;
  await reveal(parent);
  await app.locator('[data-layer-id="' + parent + '"] .tree-toggle').click();
};
const pick = async () => {
  const names = lookup.get(id);
  if (!names.length) {
    await page
      .locator(".canvas-stage,.canvas")
      .first()
      .evaluate((el) => el.focus());
    await page.keyboard.press("Escape");
  }
  for (const [i, name] of names.entries()) {
    await reveal(name);
    await row(name).click({ modifiers: i ? ["ControlOrMeta"] : [] });
  }
  assert.deepEqual(await selected(), names.slice().sort());
};
const openFile = async () => {
  await page.goto(origin + "/?editor=1");
  await app.locator('[data-testid="design-file-input"]').setInputFiles(
    {
      name: "属性遍历.forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    },
    { timeout: 12000 },
  );
  await row("frame").waitFor({ timeout: 10000 });
  await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
};
const pull = async (target) => {
  const event = page.waitForEvent("download", { timeout: 9000 });
  await target.click();
  const data = await event;
  const content = await readFile(await data.path());
  await data.delete();
  return { name: data.suggestedFilename(), content };
};
const files = async (target) => {
  const { name, content } = await pull(target);
  const entries = name.endsWith(".zip")
    ? unzipSync(content)
    : { [name]: content };
  const assets = [];
  for (const [filename, raw] of Object.entries(entries)) {
    const bytes = Buffer.from(raw),
      head = bytes.subarray(0, 145).toString("utf8");
    let type, width, height;
    if (head.startsWith("<svg")) {
      type = "svg";
      width = Number(/width="([^"]+)"/.exec(head)[1]);
      height = Number(/height="([^"]+)"/.exec(head)[1]);
    } else if (bytes[0] === 137 && head.slice(1, 4) === "PNG") {
      type = "png";
      width = bytes.readUInt32BE(16);
      height = bytes.readUInt32BE(20);
    } else {
      type =
        head.slice(8, 12) === "WEBP"
          ? "webp"
          : bytes[0] === 255 && bytes[1] === 216
            ? "jpeg"
            : "unknown";
      const data = await page.evaluate(async (content) => {
        const img = await createImageBitmap(
          new Blob([Uint8Array.from(atob(content), (ch) => ch.charCodeAt(0))]),
        );
        const dims = [img.width, img.height];
        img.close();
        return dims;
      }, bytes.toString("base64"));
      [width, height] = data;
    }
    assets.push({ filename, type, width, height, bytes: raw.length });
  }
  return { name, assets };
};
const checkFiles = ({ assets }, paths) =>
  JSON.stringify(assets.map((a) => a.filename).sort()) ===
    JSON.stringify(paths.slice().sort()) &&
  assets.every(
    (a) =>
      a.filename.endsWith("." + a.type) &&
      a.bytes > 0 &&
      a.width > 0 &&
      a.height > 0,
  );
const fmt = (p, scale) =>
  p.split(".").at(-1).toUpperCase() + " @" + scale + "x";
const checkPreview = (meta, path, scale) =>
  meta[0] === path && meta[1].startsWith(fmt(path, scale) + " · ");
const correctSize = (meta, asset) =>
  meta[1].endsWith(
    "· " +
      Number(asset.width.toFixed(4)) +
      "×" +
      Number(asset.height.toFixed(4)),
  );
async function inspect() {
  await pick();
  if (lookup.get(id).length !== 1) {
    note(
      "导出行",
      "检查空选或多选不显示单层导出行",
      { rows: await box.count() },
      !(await box.count()),
    );
    return;
  }
  const node = doc.nodes.find((n) => n.id === id),
    locked = !!node.locked;
  const first = node.exportSettings?.[0],
    name = node.name;
  const path1 = name + (first?.suffix ?? "") + "." + (first?.format ?? "png");
  const scale = String(first?.scale ?? 1);
  const initialRows = await box.locator(".fp-export-row").count();
  const controls = await Promise.all(
    ["导出倍率", "导出格式", "导出后缀"].map((n) => f(n).isDisabled()),
  );
  const enabled = await b(add, box).isEnabled();
  note(
    "首行",
    "检查首行数量、倍率格式后缀、添加权限",
    { initialRows, enabled, controls },
    initialRows === 1 &&
      enabled !== locked &&
      controls.every((x) => x === locked)
      ? locked
        ? "禁用"
        : true
      : false,
  );
  if ((await b(preview, box).getAttribute("aria-expanded")) === "true")
    await b(preview, box).click();
  await b(preview, box).click();
  const pic = await box
    .locator(".fp-export-preview-stage img")
    .evaluate(async (el) => {
      await el.decode();
      return [el.naturalWidth, el.naturalHeight];
    });
  const firstMeta = await current();
  note(
    "导出预览",
    "展开首行，解码预览并核对默认文件名和倍率",
    { pic, firstMeta },
    pic.every((n) => n > 0) && checkPreview(firstMeta, path1, scale),
  );
  let secondMeta,
    currentFirst = firstMeta,
    path2,
    edits = 0;
  if (!locked) {
    await b(add, box).click();
    if ((await box.locator(".fp-export-row").count()) !== 2)
      throw Error(
        "无法添加第二行 " +
          (await page.locator(".forma-toast-host").allInnerTexts()),
      );
    edits++;
    const format = ["svg", "jpeg", "webp"][doc.nodes.indexOf(node) % 3],
      stem = "-移动端";
    const field = f("导出后缀 2");
    await f("导出格式 2").selectOption(format);
    edits++;
    await f("导出倍率 2").selectOption("1.5");
    edits++;
    const automatic = await current(),
      autoPath = name + "@1.5x." + format;
    note(
      "第二行",
      "添加第二行，改格式及倍率 1.5，核对自动后缀",
      {
        format,
        automatic,
        placeholder: await field.getAttribute("placeholder"),
      },
      checkPreview(automatic, autoPath, "1.5") &&
        (await field.getAttribute("placeholder")) === "@1.5x",
    );
    await field.fill("取消");
    await field.press("Escape");
    const cancelled = await current();
    note(
      "后缀取消",
      "按 Esc，检查后缀和预览",
      { cancelled, suffix: await field.inputValue() },
      !(await field.inputValue()) &&
        JSON.stringify(cancelled) === JSON.stringify(automatic),
    );
    await field.fill(stem);
    await field.press("Enter");
    edits++;
    path2 = name + stem + "." + format;
    const after = await current();
    note(
      "手写后缀",
      "输入中文后缀，Enter 提交",
      { after, stem },
      (await field.inputValue()) === stem && checkPreview(after, path2, "1.5"),
    );
    await f("导出后缀").click();
    currentFirst = await current();
    await field.click();
    secondMeta = await current();
    note(
      "预览切行",
      "依次聚焦首行和第二行，核对文件名、格式、倍率",
      { currentFirst, secondMeta },
      checkPreview(currentFirst, path1, scale) &&
        checkPreview(secondMeta, path2, "1.5"),
      ["effects", "slice", "nested-normal"].includes(id)
        ? await shot("preview")
        : undefined,
    );
  }
  const direct = await files(b(primary, box));
  const names = locked ? [path1] : [path1, path2];
  note(
    "单层下载",
    "点击导出所选图层，检验实际 ZIP 路径、类型和非空尺寸",
    direct,
    direct.name === (locked ? path1 : name + "-exports.zip") &&
      checkFiles(direct, names),
  );
  const sizes = [currentFirst, secondMeta]
    .slice(0, names.length)
    .map((meta, i) => ({
      meta,
      asset: direct.assets.find((a) => a.filename === names[i]),
    }));
  note(
    "导出尺寸",
    "实际文件像素与预览尺寸逐行比较",
    sizes,
    sizes.every((r) => r.asset && correctSize(r.meta, r.asset)),
  );
  await b(batch, box).click();
  await modal.waitFor();
  const listed = await paths();
  const defaults = await all.isChecked();
  const expected =
    locked || node.hidden
      ? names.every((n) => !listed.includes(n))
      : names.every((n) => listed.includes(n));
  note(
    "批量清单",
    "展开并核对全选，隐藏层和未配置的锁定层不进清单",
    { listed, defaults, expected },
    defaults && expected && listed.length >= 2,
  );
  await all.click();
  const none =
    (await download.isDisabled()) &&
    !(await modal.locator(".fp-batch-item input:checked").count());
  const target = listed.includes(path2) ? path2 : listed[0];
  await inputs.nth(listed.indexOf(target)).click();
  const mixed = await all.evaluate((el) => el.indeterminate);
  const count = await modal.locator(".fp-batch-item input:checked").count();
  note(
    "批量勾选",
    "取消全选，确认下载禁用，勾一项检查半选",
    { none, mixed, count, target },
    none && mixed && count === 1 && (await download.isEnabled()),
    id === "slice" ? await shot("partial", modal) : undefined,
  );
  await b("取消", modal).click();
  await modal.waitFor({ state: "hidden" });
  await b(batch, box).click();
  await modal.waitFor();
  const reset =
    (await all.isChecked()) &&
    (await modal.locator(".fp-batch-item input:checked").count()) ===
      listed.length;
  await all.click();
  await inputs.nth(listed.indexOf(target)).click();
  await all.click();
  const restored =
    (await all.isChecked()) &&
    (await modal.locator(".fp-batch-item input:checked").count()) ===
      listed.length;
  note(
    "批量取消",
    "取消关闭，重开检查全选，再从半选切回全选",
    { reset, restored },
    reset && restored,
  );
  const full = [
    "slice",
    "guides",
    "frame",
    "instance-normal",
    "control-button",
    "component-set",
  ].includes(id);
  if (!full) {
    await all.click();
    await inputs.nth(listed.indexOf(target)).click();
  }
  const zipped = await files(download);
  await modal.waitFor({ state: "hidden" });
  note(
    "批量下载",
    "实际导出" + (full ? "全部" : "选中一项") + "，核对 ZIP 内容",
    zipped,
    zipped.name === doc.name + "-assets.zip" &&
      checkFiles(zipped, full ? listed : [target]),
  );
  await b(preview, box).click();
  for (let i = 0; i < edits; i++) await b("撤销").click();
  const { content } = await pull(b("设计文件"));
  const state = JSON.parse(
    content[0] === 80
      ? Buffer.from(unzipSync(content)["document.json"])
      : content,
  );
  const exported = config(state),
    ok = JSON.stringify(exported) === JSON.stringify(reference);
  note(
    "隔离还原",
    "逐步撤销并保存回读全页导出配置，确认下个选区从原始配置开始",
    { edits, exported },
    ok,
  );
  if (!ok) await openFile();
}
try {
  await openFile();
  for (id of ids) {
    const start = logs.length;
    try {
      await inspect();
    } catch (e) {
      note(
        "用例执行",
        "重载同一临时文档以隔离异常",
        String(e.stack ?? e).slice(0, 350),
        false,
      );
      await openFile();
    }
    console.log(id, logs.length - start, logs.length);
    await writeFile(
      path.join(dir, "exports.json"),
      JSON.stringify(logs, null, 2) + "\n",
    );
  }
  console.log(
    browser.version(),
    logs.length,
    logs.filter((x) => x.status === "问题").length,
  );
} finally {
  await browser.close();
}
if (logs.some((x) => x.status === "问题")) process.exitCode = 1;

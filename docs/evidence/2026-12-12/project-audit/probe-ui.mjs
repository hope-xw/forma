// Run from the repository root with FORMA_URL pointing at an isolated local preview.
// Uses Aura, the shared-paint.fig fixture, and optionally the assets-libraries QA zip.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { preview } from "vite";
const { launchQaBrowser } = await import(
  pathToFileURL(path.resolve("scripts/qa-browser.mjs"))
);
const base = new URL(process.env.FORMA_URL);
assert.equal(base.hostname, "127.0.0.1");
const work = await mkdtemp(path.join(tmpdir(), "forma-ui-audit-"));
const browser = await launchQaBrowser("chromium");
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).filter({ visible: true }).last();
async function open(sample = false) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.setDefaultTimeout(12000);
  await p.goto(
    new URL(sample ? "?example=aura-showcase" : "?editor=1", base).href,
  );
  await p.locator(".editor-canvas:visible").waitFor();
  return p;
}
async function pick(p, action, file) {
  await p.getByLabel("文件菜单", { exact: true }).last().click();
  const [chooser] = await Promise.all([
    p.waitForEvent("filechooser"),
    button(p, action).click(),
  ]);
  await chooser.setFiles(file);
}
async function download(p, action) {
  await p.getByLabel("文件菜单", { exact: true }).last().click();
  const [d] = await Promise.all([
    p.waitForEvent("download"),
    button(p, action).click(),
  ]);
  return await readFile(await d.path());
}
const project = (p) => download(p, "导出整个文件为 React 项目…");
const native = (p) => download(p, "保存本地副本 (.forma)");
const decode = (bytes) =>
  JSON.parse(strFromU8(unzipSync(bytes)["document.json"]));
async function reopen(bytes, name, layer) {
  const file = path.join(work, name + ".forma");
  await writeFile(file, bytes);
  const p = await open();
  await pick(p, "打开设计文件…", file);
  await p
    .locator('[data-layer-id="' + layer + '"]')
    .last()
    .waitFor({ state: "attached" });
  const next = decode(await native(p));
  assert.deepEqual(next.nodes, decode(bytes).nodes);
  return p;
}
async function render(bytes, name, board, ids, switchBoard = false) {
  const root = path.join(work, name);
  const files = unzipSync(bytes);
  for (const [f, b] of Object.entries(files)) {
    if (f.endsWith("/")) continue;
    const to = path.resolve(root, f);
    assert.ok(to.startsWith(root + path.sep));
    await mkdir(path.dirname(to), { recursive: true });
    await writeFile(to, b);
  }
  for (const args of [
    [
      "install",
      "--offline",
      "--include=dev",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
    ],
    ["run", "build"],
  ])
    execFileSync("npm", args, { cwd: root, stdio: "pipe" });
  const server = await preview({
    root,
    configFile: false,
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 0 },
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    await p.goto(
      "http://127.0.0.1:" +
        server.httpServer.address().port +
        "/#screen=" +
        encodeURIComponent(board),
    );
    const rows = {};
    for (const id of ids) {
      if (switchBoard)
        await p.goto(
          "http://127.0.0.1:" +
            server.httpServer.address().port +
            "/#screen=" +
            encodeURIComponent(id),
        );
      const el = p.locator('[data-design-id="' + id + '"]').first();
      await el.waitFor({ state: "attached", timeout: 9000 });
      rows[id] = await el.evaluate((el) => {
        const {
          backgroundImage,
          backgroundColor,
          fontSize,
          lineHeight,
          boxShadow,
        } = getComputedStyle(el);
        return {
          backgroundImage,
          backgroundColor,
          fontSize,
          lineHeight,
          boxShadow,
        };
      });
    }
    return rows;
  } finally {
    await p.close();
    await server.close();
  }
}
async function auditWriteback() {
  const p = await open(true);
  const files = unzipSync(await project(p));
  const key = "src/Page1.nodes.json";
  const records = JSON.parse(strFromU8(files[key]));
  const ids = [
    "mkt-logo-badge",
    "mkt-nav-cta",
    "mkt-brand-name",
    "mkt-nav-link-0",
  ];
  const flat = (items) => items.flatMap((n) => [n, ...flat(n.children)]);
  const rows = flat(records);
  const fields = ["background", "background", "lineHeight", "lineHeight"];
  ids.forEach(
    (id, i) =>
      (rows.find((n) => n.id === id).style[fields[i]] = [
        "#ff0000",
        "#ff0000",
        1.5,
        "22px",
      ][i]),
  );
  files[key] = strToU8(JSON.stringify(records));
  const bytes = zipSync(files);
  const file = path.join(work, "changed.zip");
  await writeFile(file, bytes);
  await pick(p, "从 React 工程回写设计稿…", file);
  const dialog = p.getByRole("dialog", { name: "React 工程回写" });
  const review = await dialog.innerText();
  await button(dialog, "应用到原设计稿").click();
  const saved = await native(p);
  await p.close();
  const next = await reopen(saved, "roundtrip", "mkt-desktop");
  const out = await project(next);
  await next.close();
  const edited = await render(bytes, "edited", "mkt-desktop", ids);
  const returned = await render(out, "returned", "mkt-desktop", ids);
  return { review, reopened: true, edited, returned };
}
async function auditImport() {
  const p = await open();
  await pick(
    p,
    "打开设计文件…",
    path.resolve("docs/evidence/2026-11-22/design-import/shared-paint.fig"),
  );
  const dialog = p.getByRole("dialog", { name: "设计文件导入报告" });
  await button(dialog, "导入为新文件").click();
  await button(p, "选择图层 蓝底白卡").waitFor();
  const before = decode(await native(p));
  const root = before.nodes.find((n) => n.name === "蓝底白卡"),
    child = before.nodes.find((n) => n.name === "边线");
  assert.ok(root.styleBindings.paint);
  assert.equal(root.styleBindings.paint, child.styleBindings.stroke);
  await button(p, "变量与样式").click();
  const panel = p.getByRole("dialog", { name: "变量与样式", exact: true });
  await button(panel, "样式").click();
  await button(panel, "品牌蓝").click();
  const hex = panel.getByLabel("样式填充 HEX", { exact: true });
  await hex.fill("00CC44");
  await hex.press("Enter");
  await button(panel, "关闭变量与样式").click();
  const copy = await native(p);
  await p.close();
  const next = await reopen(copy, "paint", root.id);
  await button(next, "选择图层 蓝底白卡").click();
  await button(next, "预览").click();
  const fill = await next
    .locator('[data-design-id="' + root.id + '"]')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  await button(next, "关闭预览").click();
  const bytes = await project(next);
  await next.close();
  const rows = await render(bytes, "fig", root.id, [root.id, child.id]);
  assert.equal(fill, "rgb(0, 204, 68)");
  assert.equal(rows[root.id].backgroundColor, fill);
  assert.ok(rows[child.id].boxShadow.includes(fill));
  return {
    format: before.importReport.format,
    sha256: before.importReport.sha256,
    nodes: before.nodes.length,
    sharedPaint: root.styleBindings.paint,
    reopened: true,
    previewFill: fill,
    rows,
  };
}
async function auditAssets() {
  const zip = await readFile("output/playwright/assets-libraries-check.zip");
  const doc = JSON.parse(strFromU8(unzipSync(zip)["design.forma.json"]));
  const instances = doc.nodes.filter((n) => n.instance);
  assert.deepEqual(instances.map((n) => n.instance.componentId).sort(), [
    "antd-table",
    "m3-fab",
    "shadcn-command",
  ]);
  return await render(
    zip,
    "libraries",
    instances[0].id,
    instances.map((n) => n.id),
    true,
  );
}
try {
  for (const [check, fn] of Object.entries({
    writeback: auditWriteback,
    fig: auditImport,
    ...(process.argv[2] === "libraries" ? { libraries: auditAssets } : {}),
  })) {
    if (process.argv[2] && process.argv[2] !== check) continue;
    try {
      console.log(
        JSON.stringify({
          check,
          browser: browser.version(),
          result: await fn(),
        }),
      );
    } catch (err) {
      console.error(check, err);
      process.exitCode = 1;
    }
  }
} finally {
  await browser.close();
  await rm(work, { recursive: true, force: true });
}

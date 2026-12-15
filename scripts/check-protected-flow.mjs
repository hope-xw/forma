// Walk an isolated, known Forma sample in the editor, then build only its fresh, local export.
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { readFile, writeFile, mkdtemp, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { strToU8, strFromU8, unzipSync, zipSync } from "fflate";
import { launchQaBrowser } from "./qa-browser.mjs";

const base = new URL(process.env.FORMA_URL || "http://127.0.0.1:5260/");
assert.equal(base.hostname, "127.0.0.1");
const tmp = await mkdtemp(path.join(tmpdir(), "forma-flow-"));
const out = process.env.QA_OUT || tmp;
await mkdir(out, { recursive: true });
const tea = "docs/evidence/2026-12-14/ui-audit/recheck/agent/teahouse.forma";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const ref = JSON.parse(
  await readFile(
    "docs/evidence/2026-12-15/product-review/replay/replay.json",
    "utf8",
  ),
);
assert.equal(hash(await readFile(tea)), ref.inputs[1].sha256);
const { screens } = ref;
const detail = screens[1],
  wrong = screens[3].rootId;
const browser = await launchQaBrowser(process.env.BROWSER_ENGINE || "chromium");
const page = await browser.newPage({
  viewport: { width: 1420, height: 874 },
  acceptDownloads: true,
});
const report = {
  browser: browser.version(),
  source: ref.inputs[1],
  errors: [],
  checks: [],
};
page.setDefaultTimeout(6500);
page.on("pageerror", (e) => report.errors.push(e.message));
const note = (name, data = {}) => {
  console.log(name, JSON.stringify(data).slice(0, 180));
  report.checks.push({ name, ...data });
};
const button = (name) =>
  page
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .last();
const click = (name) => button(name).click();
const modal = (name) =>
  page.getByRole("dialog", { name, exact: true }).filter({ visible: true });
const menu = () => page.getByLabel("文件菜单", { exact: true }).last().click();
const choose = async (name, file) => {
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    click(name),
  ]);
  await picker.setFiles(file);
};
async function save(name, file, viaMenu = true) {
  if (viaMenu) await menu();
  const [dl] = await Promise.all([page.waitForEvent("download"), click(name)]);
  const dest = path.join(tmp, file);
  await dl.saveAs(dest);
  return unzipSync(await readFile(dest));
}
const view = modal("改版对照");
const shown = (name) =>
  page
    .getByText(name, { exact: false })
    .filter({ visible: true })
    .first()
    .waitFor();
const snap = async (name) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: path.join(out, name + ".png"),
    animations: "disabled",
  });
};
const esc = () => page.keyboard.press("Escape");
const hit = (i) =>
  page
    .locator(
      '[data-design-id="' +
        screens[i].buttonId +
        '"][data-forma-hotspot]:visible',
    )
    .last()
    .click();
const compare = async () => {
  await click("改版对照");
  await view.waitFor();
};
const checkPoint = async (name, target) => {
  const d = JSON.parse(
    strFromU8(
      (await save("保存本地副本 (.forma)", name + ".forma"))["document.json"],
    ),
  );
  const btn = d.nodes.find((n) => n.id === detail.buttonId),
    label = d.nodes.find((n) => n.id === detail.textId).text;
  assert.equal(label, "去结算");
  const dest = (btn.interaction ?? btn.interactions[0]).actions[0].target;
  assert.equal(dest, target);
  note(name, {
    label,
    dest,
    revision: d.revision,
    hash: hash(JSON.stringify(d.nodes)),
  });
  return d;
};
async function walk() {
  await page.goto(base.href);
  await choose("导入设计文件", tea);
  await page.locator(".editor-canvas:visible").first().waitFor();
  await click("预览");
  await click("记录步骤");
  await hit(0);
  await hit(1);
  await hit(2);
  await hit(3);
  await click("保护这条流程");
  await page.getByLabel("流程名称", { exact: true }).fill("下单");
  assert.equal(await modal("确认保护流程").locator("li").count(), 4);
  await snap("01-protect");
  await click("确认保护");
  await modal("确认保护流程").waitFor({ state: "hidden" });
  await esc();
  await button("改版对照").waitFor();
  await page.reload();
  await compare();
  assert.match(await view.innerText(), /工程未运行/);
  note("protected", { steps: 4, reloaded: true });
  await esc();
  const files = await save("导出整个文件为 React 项目…", "base.zip");
  const key = "src/Page1.nodes.json",
    entry = "src/Page1.tsx";
  const nodes = JSON.parse(strFromU8(files[key]));
  const visit = (rows) => {
    for (const n of rows) {
      if (n.id === detail.textId) n.text = "去结算";
      visit(n.children || []);
    }
  };
  visit(nodes);
  files[key] = strToU8(JSON.stringify(nodes));
  async function review(miswire) {
    const variant = { ...files };
    if (miswire) {
      const source = strFromU8(files[entry]);
      const block = source.match(/const program: Program = (\{[\s\S]+?\});/)[1];
      const program = JSON.parse(block);
      const action = program.rules[detail.buttonId].actions[0];
      assert.equal(action.target, detail.target);
      action.target = wrong;
      variant[entry] = strToU8(
        source.replace(block, JSON.stringify(program, null, 2)),
      );
    }
    await menu();
    await choose("从 React 工程回写设计稿…", {
      name: "review.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(zipSync(variant)),
    });
    const dlg = modal("React 工程回写");
    await dlg.waitFor();
    const text = await dlg.innerText();
    console.log(text.slice(0, 450));
    assert.match(text, miswire ? /确认订单 → 下单成功/ : /文案变化，去向一致/);
    if (!miswire) {
      await snap("02-copy-only");
      await click("关闭");
      return;
    }
    await snap("03-writeback");
    await dlg
      .getByRole("button", { name: /应用到原设计稿|仅应用已识别改动/ })
      .click();
    await dlg.waitFor({ state: "hidden" });
  }
  await review(false);
  await review(true);
  const before = await checkPoint("changed", wrong);
  await compare();
  await shown("跳过了「确认订单」");
  await shown("去结算");
  await snap("04-difference");
  await click("查看点击前");
  await snap("05-trigger");
  await click("定位图层");
  await view.waitFor({ state: "hidden" });
  await snap("06-locate");
  await compare();
  await click("复跑稿件预览");
  await hit(0);
  await hit(1);
  await shown("复跑失败 · 第 2 步");
  await snap("07-failed");
  await esc();
  await compare();
  await shown("失败 · 1/4");
  await page.setViewportSize({ width: 1080, height: 540 });
  await snap("08-short");
  await page.setViewportSize({ width: 760, height: 650 });
  await click("预期");
  await snap("09-narrow");
  await click("当前");
  await page.setViewportSize({ width: 1420, height: 874 });
  await click("只恢复跳转");
  await shown("已恢复第 2 步的跳转");
  await snap("10-restored");
  await esc();
  const after = await checkPoint("restored", detail.target);
  const node = before.nodes.find((n) => n.id === detail.buttonId);
  (node.interaction ?? node.interactions[0]).actions[0].target = detail.target;
  assert.deepEqual(after.nodes, before.nodes);
  await click("撤销");
  await checkPoint("undo", wrong);
  await click("重做");
  await checkPoint("redo", detail.target);
  await page.reload();
  await compare();
  await shown("文案有变，去向一致");
  await click("复跑稿件预览");
  for (let i = 0; i < 4; i++) await hit(i);
  await shown("复跑通过");
  await snap("11-preview-pass");
  await esc();
  await compare();
  await shown("通过 · 4/4");
  await shown("工程未运行");
  note("preview", { passed: true, completed: 4, failedAtBeforeRecovery: 2 });
  await deliver();
}
async function deliver() {
  const files = await save("导出工程与检查文件", "checked.zip", false);
  assert(files["forma.flow.json"] && files["forma.check.mjs"]);
  const root = path.join(tmp, "checked");
  for (const [file, bytes] of Object.entries(files)) {
    const dest = path.resolve(root, file);
    assert(dest.startsWith(root + path.sep));
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, bytes);
  }
  const run = (cmd, args) =>
    execFileSync(cmd, args, {
      cwd: root,
      env: {
        ...process.env,
        FORMA_PLAYWRIGHT_ROOT: process.cwd(),
        BROWSER_CHANNEL: "chrome",
      },
      timeout: 120000,
      encoding: "utf8",
    });
  console.log("Building", root);
  run("npm", [
    "install",
    "--offline",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
  ]);
  run("npm", ["run", "build"]);
  run(process.execPath, ["forma.check.mjs"]);
  const receipt = path.join(root, "forma.receipt.json");
  const raw = await readFile(receipt, "utf8");
  const data = JSON.parse(raw);
  await writeFile(path.join(out, "receipt.json"), raw);
  await choose("导入工程回执", receipt);
  await view.getByText("通过 · 4/4", { exact: true }).nth(1).waitFor();
  await snap("12-verified");
  note("export", {
    hash: hash(await readFile(path.join(tmp, "checked.zip"))),
    receipt: data,
  });
  await save("导出工程与检查文件", "reissued.zip", false);
  await choose("导入工程回执", receipt);
  await shown("失败 ·");
  await snap("13-stale");
  note("oldReceiptRejected");
}
try {
  console.log(out);
  await walk();
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (e) {
  await snap("error");
  console.error(
    (await page.locator("body").innerText()).slice(-820),
    report.errors,
  );
  throw e;
} finally {
  await writeFile(
    path.join(out, "report.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  await browser.close();
}

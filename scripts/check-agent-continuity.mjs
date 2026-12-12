// node --import tsx scripts/check-agent-continuity.mjs
// Replay the retained worker draft, including its original four planned actions.
// Leave the original untouched. Restore the links on a copy before previewing it.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import path from "node:path";
import {
  decodeFormaPackage,
  encodeFormaPackage,
} from "../src/infrastructure/forma-package.ts";
import { parseDocument } from "../src/domain/document.ts";
import { subtreeIds } from "../src/domain/tree.ts";
import { HarnessCanvasToolExecutor } from "../src/agent/harness/canvas-tools.ts";
import { inferModelCapabilities } from "../src/agent/capabilities.ts";
import { runDeterministicArtboardQa } from "../src/agent/qa/deterministic-qa.ts";

const folder = path.resolve("output/playwright/agent-continuity");
await mkdir(folder, { recursive: true });
const sample =
  "docs/evidence/2026-12-12/streaming-and-parallel/trial/samples/d90d9fdd.forma";
const original = await readFile(sample);
const doc = parseDocument(await decodeFormaPackage(original));
const baseline = process.argv.includes("--baseline");
const frames = doc.nodes.filter((n) => !n.parentId);
const buttons = ["下一步", "预览", "提交", "返回资料"];
const links = frames.map((frame, i) => {
  const ids = subtreeIds(doc, [frame.id]);
  const source = doc.nodes.find(
    (n) => ids.has(n.id) && n.type === "button" && n.text === buttons[i],
  );
  assert.ok(source);
  return { sourceNodeId: source.id, targetArtboardId: frames[(i + 1) % 4].id };
});
const executor = new HarnessCanvasToolExecutor(
  { document: doc, prompt: "春日读书会报名 · 林乔", selection: null },
  {
    allowNetworkMedia: false,
    criticModelConfig: null,
    capabilities: inferModelCapabilities("openai", "openai-chat", "gpt-4.1"),
    deterministicQa: runDeterministicArtboardQa,
  },
);
const screens = frames.map((f, i) => ({
  key: "s" + i,
  title: f.name,
  role: i ? "detail" : "primary",
  width: 390,
  height: 844,
}));
const flows = frames.map((_, i) => ({
  from: "s" + i,
  to: "s" + ((i + 1) % 4),
  trigger: "click",
  sourceLabel: buttons[i],
}));
const plan = executor.planManager;
plan.setPlan({ summary: "表单", screens, flows });
let step = 0;
const call = async (name, args) => {
  const response = await executor.executeTool(
    { name, id: crypto.randomUUID(), arguments: JSON.stringify(args) },
    step++,
    new AbortController().signal,
  );
  assert.ok(response.ok, response.error || response.summary);
};
for (const [i, f] of frames.entries()) {
  plan.bindArtboard("s" + i, f.id);
  executor.createdRootIds.push(f.id);
  await call("finish_artboard", { artboardId: f.id });
}
await call("wire_prototype", { links });
const initial = executor.evaluateCompletionGate();
const source = doc.nodes.find((n) => n.text === "138 **** 2046");
const target = doc.nodes.find((n) => n.text === "未提供");
const report = { sample, initial, originalEdited: false };
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
});
async function verify(name, expected) {
  const input = path.join(folder, name + ".forma");
  await writeFile(input, encodeFormaPackage(executor.workingDocument));
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1140 },
  });
  page.setDefaultTimeout(12000);
  const button = (label) =>
    page
      .getByRole("button", { name: label, exact: true })
      .filter({ visible: true })
      .last();
  await page.goto(
    new URL("/?editor=1", process.env.FORMA_URL || "http://127.0.0.1:5173")
      .href,
  );
  await page.locator(".editor-canvas:visible").waitFor();
  await page.getByLabel("文件菜单", { exact: true }).last().click();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    button("打开设计文件…").click(),
  ]);
  await chooser.setFiles(input);
  await page.waitForURL((u) => u.searchParams.has("file"));
  await page
    .locator('[data-layer-id="' + frames[0].id + '"]')
    .first()
    .waitFor({ state: "attached" });
  await button("预览").click();
  await page.getByRole("dialog", { name: "交互预览" }).waitFor();
  await page.getByLabel("缩放模式", { exact: true }).selectOption("100");
  const active = (id) =>
    page
      .locator(
        '[data-active-screen][data-screen="' +
          id +
          '"] [data-design-id="' +
          id +
          '"]',
      )
      .first();
  const text = [];
  for (const [i, f] of frames.entries()) {
    const screen = active(f.id);
    await screen.waitFor();
    if (i === 1 || i === 2) {
      const field = screen.locator(
        '[data-design-id="' + (i === 1 ? source : target).id + '"]',
      );
      text.push(await field.innerText());
      const overflow = await field.evaluate(
        (el) => el.scrollWidth - el.clientWidth,
      );
      assert.ok(overflow <= 1, "clipped field");
      await screen.screenshot({
        path: path.join(folder, name + "-" + i + ".png"),
      });
    }
    await screen
      .locator('[data-design-id="' + links[i].sourceNodeId + '"]')
      .click();
  }
  await active(frames[0].id).waitFor();
  await page.close();
  assert.deepEqual(text, [source.text, expected]);
  report[name] = { text, clicks: 4 };
}
try {
  await verify("original", target.text);
  assert.equal(initial.allowStop, baseline, JSON.stringify(initial));
  if (!baseline) {
    assert.ok(initial.reminderMessage.includes(target.id));
    assert.ok(!initial.reminderMessage.includes(source.text));
    await call("mutate_nodes", {
      edits: [
        {
          op: "update",
          id: target.id,
          patch: { text: source.text },
          style: { width: 152, x: 142 },
        },
      ],
    });
    assert.equal(executor.evaluateCompletionGate().allowStop, false);
    await call("finish_artboard", { artboardId: frames[2].id });
    report.final = executor.evaluateCompletionGate();
    assert.equal(report.final.allowStop, true);
    await verify("repaired", source.text);
  }
  assert.deepEqual(original, await readFile(sample));
  console.log(JSON.stringify(report));
} finally {
  await writeFile(
    path.join(folder, "result.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  await browser.close();
}

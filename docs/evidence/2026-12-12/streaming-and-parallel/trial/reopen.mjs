// From repository root: node --import tsx --input-type=module < docs/evidence/2026-12-12/streaming-and-parallel/trial/reopen.mjs
import {
  decodeFormaPackage,
  encodeFormaPackage,
} from "./src/infrastructure/forma-package.ts";
import { parseDocument } from "./src/domain/document.ts";
import { layoutBounds } from "./src/domain/geometry.ts";
import {
  subtreeIds,
  ancestors,
  isVisible,
  isLocked,
} from "./src/domain/tree.ts";
import { commitEditorOperations } from "./src/application/geometry-preview.ts";
import { prototypeProgram } from "./src/compiler/runtime.ts";
import { startFlow, trigger } from "./src/runtime/prototype-machine.ts";
import { HarnessCanvasToolExecutor } from "./src/agent/harness/canvas-tools.ts";
import { inferModelCapabilities } from "./src/agent/capabilities.ts";
import { readFile } from "node:fs/promises";
import { strict as assert } from "node:assert";
const folder =
  process.env.FORMA_TRIAL ||
  "docs/evidence/2026-12-12/streaming-and-parallel/trial";
const { results } = JSON.parse(
  await readFile(folder + "/results.json", "utf8"),
);
const checks = {
  scope:
    "Post-run only. Reopened native samples, edited generated text, on copies connected visible named buttons with wire_prototype and traversed four steps via compiled prototype runtime. No model requests, no changes to saved samples.",
  results: [],
};
const pin = {
  电商: "查看茶品 加入购物袋 确认下单 返回茶单",
  后台: "查看 编辑权限 保存 返回列表",
  表单: "下一步 预览 提交 返回资料",
  内容: "阅读 查看收藏夹 收藏设置 返回列表",
  异常: "上传文件 开始上传 重新上传 查看文件",
};
const open = async (bytes) => parseDocument(await decodeFormaPackage(bytes));
for (const sample of results) {
  const { topic, code, pages } = sample;
  const doc = await open(
    await readFile(folder + "/samples/" + code + ".forma"),
  );
  const root = pages.map((p) =>
    doc.nodes.find(
      (n) => n.parentId === null && n.type === "frame" && n.name === p.title,
    ),
  );
  assert.ok(root.every(Boolean));
  const textEdits = [],
    links = [],
    buttonBoxes = [];
  const bounds = layoutBounds(doc);
  const usable = (n) =>
    isVisible(doc, n.id) &&
    !isLocked(doc, n.id) &&
    [n, ...ancestors(doc, n.id)].every((a) => a.style.opacity !== 0);
  for (const [i, scene] of root.entries()) {
    const ids = subtreeIds(doc, [scene.id]);
    const nodes = doc.nodes.filter((n) => ids.has(n.id) && n.id !== scene.id);
    assert.equal(nodes.length, pages[i].layerCount);
    const label = pin[topic].split(" ")[i];
    const button = nodes.find(
      (n) => n.type === "button" && usable(n) && n.text.trim() === label,
    );
    if (button) {
      const a = bounds.get(scene.id),
        b = bounds.get(button.id);
      const within =
        b.x >= a.x - 1 &&
        b.y >= a.y - 1 &&
        b.x + b.width <= a.x + a.width + 1 &&
        b.y + b.height <= a.y + a.height + 1 &&
        b.width > 1 &&
        b.height > 1;
      buttonBoxes.push({
        label,
        x: Math.round(b.x - a.x),
        y: Math.round(b.y - a.y),
        width: b.width,
        height: b.height,
        within,
      });
      if (!within) continue;
    }
    if (button)
      links.push({
        sourceNodeId: button.id,
        targetArtboardId: root[(i + 1) % 4].id,
      });
    const text = nodes.find(
      (n) =>
        n.type === "text" && usable(n) && n.text.trim() === n.text && n.text,
    );
    if (i && text)
      textEdits.push({
        type: "update",
        id: text.id,
        patch: { text: text.text + "✓" },
      });
  }
  const modified = commitEditorOperations(doc, textEdits, doc.revision);
  const reopened = await open(encodeFormaPackage(modified));
  assert.ok(
    textEdits.every(
      ({ id, patch }) =>
        reopened.nodes.find((n) => n.id === id)?.text === patch.text,
    ),
  );
  let traversed = 0;
  if (links.length === 4) {
    const ex = new HarnessCanvasToolExecutor(
      { document: doc, prompt: "恢复四屏原型", selection: null },
      {
        capabilities: inferModelCapabilities(
          "openai",
          "openai-chat",
          "gpt-4.1",
        ),
        allowNetworkMedia: false,
        criticModelConfig: null,
      },
    );
    const res = await ex.executeTool(
      {
        id: crypto.randomUUID(),
        name: "wire_prototype",
        arguments: JSON.stringify({ links }),
      },
      0,
      new AbortController().signal,
    );
    assert.ok(res.ok, res.summary);
    const wired = await open(encodeFormaPackage(ex.workingDocument));
    const program = prototypeProgram(wired);
    let session = startFlow(program, root[0].id);
    for (const link of links) {
      session = trigger(program, session, link.sourceNodeId, true);
      assert.equal(session.screen, link.targetArtboardId);
      traversed++;
    }
    assert.equal(session.screen, root[0].id);
  }
  const result = {
    topic,
    code,
    buttonBoxes,
    editablePages: textEdits.length,
    actionControls: links.length,
    offlineTransitions: traversed,
  };
  checks.results.push(result);
  console.log(
    result.code,
    result.editablePages,
    result.actionControls,
    result.offlineTransitions,
    result.buttonBoxes.filter((b) => !b.within),
  );
}
console.log(JSON.stringify(checks, null, 2));

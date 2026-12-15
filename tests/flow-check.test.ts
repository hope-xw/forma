import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { spawnSync } from "node:child_process";
import { strToU8, strFromU8, zipSync } from "fflate";
import { parseDocument } from "../src/domain/document";
import type { ProtectedFlow } from "../src/domain/protected-flow";
import {
  attachFlowCheck,
  parseFlowReceipt,
} from "../src/infrastructure/flow-check";
import {
  readSourceProject,
  withProjectManifest,
} from "../src/infrastructure/project-revision";

const sha = (data: string | Uint8Array) =>
  createHash("sha256").update(data).digest("hex");
const fixture = parseDocument({
  schemaVersion: 1,
  id: "稿件一",
  name: "结算",
  revision: 4,
  nodes: [],
  tokens: {},
});
const flow: ProtectedFlow = {
  version: 1,
  id: "order",
  documentId: fixture.id,
  pageId: "first",
  name: "提交订单",
  revision: 2,
  steps: [
    {
      sourceId: "home",
      nodeId: "order",
      targetId: "receipt",
      sourceName: "首页",
      targetName: "完成",
      label: "支付",
    },
    {
      sourceId: "receipt",
      nodeId: "return",
      targetId: "home",
      sourceName: "完成",
      targetName: "首页",
      label: "首页",
    },
  ],
};
const checker = readFileSync(
  new URL("../src/infrastructure/flow-check.mjs.txt", import.meta.url),
  "utf8",
);
async function sample() {
  const files = await withProjectManifest(
    {
      "src/main.tsx": strToU8("demo"),
      "design.forma.json": strToU8(JSON.stringify(fixture)),
    },
    { documentId: fixture.id, pageId: "first", scope: "file", selection: [] },
  );
  const manifest = files["forma-project.json"].slice();
  const identity = await attachFlowCheck(files, fixture, flow, checker);
  const { steps, ...id } = identity;
  const raw = {
    version: 1,
    ...id,
    passed: true,
    completed: 2,
    trace: steps,
    engine: "Chromium",
    stage: "complete",
    runAt: new Date().toISOString(),
    artifactHash: sha("dist"),
  };
  return { files, manifest, identity, raw };
}

test("独立检查保留原工程清单，步骤与文件清单可独立复算，重复导出隔离回执", async () => {
  const { files, manifest, identity, raw } = await sample();
  assert.deepEqual(files["forma-project.json"], manifest);
  const imported = readSourceProject(zipSync(files));
  assert.equal(imported.manifest.documentId, fixture.id);
  assert.equal(imported.manifest.scope, "file");
  assert.equal(strFromU8(imported.files["forma.check.mjs"]), checker);
  const { flowHash, ...contents } = JSON.parse(
    strFromU8(imported.files["forma.flow.json"]),
  );
  assert.equal(flowHash, sha(JSON.stringify(contents)));
  const pairs = Object.keys(files)
    .sort()
    .filter((key) => key !== "forma.flow.json")
    .map((key) => [key, sha(files[key])]);
  assert.equal(identity.projectHash, sha(JSON.stringify(pairs)));
  assert.equal(identity.revision, 4);
  assert.equal(contents.recordedRevision, 2);
  const next = await sample();
  assert.equal(next.identity.projectHash, identity.projectHash);
  assert.notEqual(next.identity.exportId, identity.exportId);
  assert.equal(
    parseFlowReceipt(JSON.stringify(raw), next.identity).passed,
    false,
  );
  await assert.rejects(
    attachFlowCheck({}, fixture, { ...flow, pageId: "other" }, checker),
    /不属于/,
  );
  await assert.rejects(
    attachFlowCheck({}, fixture, { ...flow, steps: [] }, checker),
  );
});
test("回执逐项校验身份、阶段、实际点击与完成步数，拒绝伪造成功字段和损坏输入", async () => {
  const { identity, raw } = await sample();
  const read = (fields: Record<string, unknown>) =>
    parseFlowReceipt(JSON.stringify({ ...raw, ...fields }), identity);
  assert.deepEqual(read({}), { passed: true, completed: 2 });
  for (const changed of [
    { flowHash: sha("changed") },
    { projectHash: sha("changed") },
    { documentId: "other" },
    { pageId: "other" },
    { flowId: "other" },
    { revision: 3 },
    { exportId: crypto.randomUUID() },
    { completed: 1 },
    { trace: [raw.trace[1], raw.trace[0]] },
    { trace: [{ ...raw.trace[0], nodeId: "wrong" }, raw.trace[1]] },
    { trace: [{ ...raw.trace[0], targetId: "wrong" }, raw.trace[1]] },
    { stage: "build" },
    { engine: "" },
    { artifactHash: null },
    { passed: "true" },
    { error: "未构建" },
    { arbitrary: true },
    { trace: [] },
  ])
    assert.equal(read(changed).passed, false, JSON.stringify(changed));
  for (const text of ["", "[]", "{}", "null", "x".repeat(1024 * 1024 + 1)])
    assert.equal(parseFlowReceipt(text, identity).passed, false);
  assert.deepEqual(
    read({
      passed: false,
      stage: "click",
      completed: 1,
      trace: [raw.trace[0]],
      error: "第 2 步无法点按",
    }),
    { passed: false, completed: 1, error: "第 2 步无法点按" },
  );
});

test("直接运行导出的脚本，未构建、改源码或改步骤都要用失败记录替换旧回执", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "forma-check-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { files, identity, raw } = await sample();
  for (const [name, bytes] of Object.entries(files)) {
    const target = join(root, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, bytes);
  }
  const receipt = join(root, "forma.receipt.json");
  async function blocked(reason: RegExp) {
    await writeFile(receipt, JSON.stringify(raw));
    const run = spawnSync(process.execPath, ["forma.check.mjs"], {
      cwd: root,
      timeout: 10000,
    });
    assert.equal(run.status, 1, run.stderr.toString());
    const result = parseFlowReceipt(await readFile(receipt, "utf8"), identity);
    assert.equal(result.passed, false);
    assert.equal(result.completed, 0);
    assert.match(result.error ?? "", reason);
  }
  await blocked(/尚未构建/);
  await writeFile(join(root, "src/main.tsx"), "changed");
  await blocked(/工程内容已变化/);
  await writeFile(join(root, "src/main.tsx"), files["src/main.tsx"]);
  const changed = JSON.parse(strFromU8(files["forma.flow.json"]));
  changed.steps[0].targetId = "other";
  await writeFile(join(root, "forma.flow.json"), JSON.stringify(changed));
  await blocked(/流程或步骤校验失败/);
});

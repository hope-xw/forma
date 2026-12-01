import assert from "node:assert/strict";
import test from "node:test";
import { compileCodexFlow } from "../src/agent/codex-flow";
import { parseDocument, createNode } from "../src/domain/document";
import { transact } from "../src/domain/commands";
import { prototypeProgram } from "../src/compiler/runtime";
import { act, startFlow, trigger } from "../src/runtime/prototype-machine";
import { codexEdits } from "../server/local-codex";

const createDoc = () =>
  parseDocument({
    schemaVersion: 1,
    id: "flow-test",
    name: "现有文件",
    revision: 7,
    nodes: [createNode("frame")],
    tokens: { existing: { name: "已有 Token", value: "#a34b11" } },
  });
const action = (label: string, kind: string, target = "", failure = "") => ({
  label,
  kind,
  target,
  failure,
  style: "primary",
});
const screen = (
  key: string,
  role: string,
  actions: ReturnType<typeof action>[] = [],
) => ({
  key,
  role,
  title: key,
  description: "",
  status: "",
  rows: [],
  actions,
});
const graph = () => ({
  message: "订单",
  screens: [
    screen("orders", "list", [action("详情", "navigate", "detail")]),
    screen("detail", "detail", [action("取消", "overlay", "confirm")]),
    screen("confirm", "dialog", [
      action("保留", "close"),
      action("提交", "submit", "empty", "error"),
    ]),
    screen("empty", "empty"),
    screen("error", "failure", [action("重试", "submit", "empty", "error")]),
  ],
});
test("Codex 生成的原生交互图保留原稿，在成功、断网、复网与返回列表时共享正确状态", () => {
  const doc = createDoc(),
    result = compileCodexFlow(doc, graph());
  assert.ok("transaction" in result);
  const after = transact(doc, result.transaction);
  assert.deepEqual(after.nodes[0], doc.nodes[0]);
  assert.deepEqual(after.tokens, doc.tokens);
  const [list, detail, dialog, empty, error] = result.createdRootIds;
  assert.equal(new Set(result.createdRootIds).size, 5);
  assert.ok(result.stats.componentsInserted >= 5);
  assert.ok(result.stats.tokensBound > 0);
  const layer = (label: string) =>
    after.nodes.find((n) => n.type === "button" && n.text === label)!;
  const program = prototypeProgram(after)!;
  const start = startFlow(program, list);
  let s = trigger(program, start, layer("详情").id, true);
  assert.equal(s.screen, detail);
  s = trigger(program, s, layer("取消").id, true);
  assert.equal(s.overlays.at(-1)?.target, dialog);
  assert.deepEqual(trigger(program, s, layer("保留").id, true).overlays, []);
  const online = trigger(program, s, layer("提交").id, true, "click", true);
  assert.equal(online.screen, empty);
  assert.equal(online.overlays.length, 0);
  const failed = trigger(program, s, layer("提交").id, true, "click", false);
  assert.equal(failed.screen, error);
  const retry = trigger(
    program,
    failed,
    layer("重试").id,
    true,
    "click",
    false,
  );
  assert.equal(retry.screen, error);
  const done = trigger(program, retry, layer("重试").id, true, "click", true);
  assert.equal(done.screen, empty);
  const revisit = act(program, done, [{ kind: "navigate", target: list }]);
  assert.equal(trigger(program, revisit, list, true, "delay").screen, empty);
  assert.throws(
    () =>
      codexEdits(after, dialog, {
        message: "",
        edits: [{ id: layer("提交").id, field: "navigateTo", value: detail }],
      }),
    /复合/,
  );
});
test("拒绝重复、悬空及不可达画板，保留无提案答复", () => {
  const doc = createDoc();
  for (const invalid of [
    [screen("list", "page", [action("打开", "overlay", "missing")])],
    [screen("list", "page"), screen("hidden", "empty")],
    [screen("list", "page"), screen("list", "detail")],
    [screen("list", "page", [action("提交", "submit", "list", "list")])],
  ])
    assert.throws(() =>
      compileCodexFlow(doc, { message: "", screens: invalid }),
    );
  assert.equal(
    compileCodexFlow(doc, { message: "请描述所需流程", screens: [] }).mode,
    "answer",
  );
});

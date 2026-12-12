import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseDocument } from "../src/domain/document";
import { transact } from "../src/domain/commands";
import { codexEdits, codexMessageProgress } from "../server/local-codex";

const source = readFileSync(
  new URL("../public/examples/aura-showcase.forma.json", import.meta.url),
  "utf8",
);
const target = "mkt-tier-btn-starter",
  label = "mkt-tier-btn-t-starter";
const baseline = () => parseDocument(JSON.parse(source));
const edit = (id: string, field: string, value: string) => ({
  id,
  field,
  value,
});
const answer = (...edits: ReturnType<typeof edit>[]) => ({
  message: "完成",
  edits,
});

test("本机 Codex 将六类字段转换为一次可验证的事务，并保留其他触发规则", () => {
  const doc = baseline();
  const node = doc.nodes.find((n) => n.id === target)!;
  node.style.layout = "row";
  node.interaction = { trigger: "hover", actions: [{ kind: "back" }] };
  const { transaction, changes } = codexEdits(
    doc,
    target,
    answer(
      edit(label, "text", "移动体验"),
      edit(target, "navigateTo", "ws-desktop"),
      edit(target, "name", "定价按钮"),
      edit(label, "fontSize", "18"),
      edit(target, "radius", "13"),
      edit(target, "gap", "-3"),
    ),
  );
  assert.equal(changes.length, 6);
  assert.ok(transaction);
  const next = transact(doc, transaction);
  const button = next.nodes.find((n) => n.id === target)!;
  const caption = next.nodes.find((n) => n.id === label)!;
  assert.equal(caption.text, "移动体验");
  assert.equal(caption.style.fontSize, 18);
  assert.equal(button.name, "定价按钮");
  assert.equal(button.style.radius, 13);
  assert.equal(button.style.gap, -3);
  assert.deepEqual(button.interaction, node.interaction);
  assert.deepEqual(button.interactions, [
    { actions: [{ kind: "navigate", target: "ws-desktop" }] },
  ]);
  assert.equal(next.revision, doc.revision + 1);
  assert.equal(
    codexEdits(
      next,
      target,
      answer(
        edit(label, "text", "移动体验"),
        edit(target, "navigateTo", "ws-desktop"),
      ),
    ).transaction,
    undefined,
  );
});

test("选区越界、重复、未知或无效字段会拒绝整份 Codex 提案", () => {
  const doc = baseline();
  for (const response of [
    answer(edit(label, "text", "新文案"), edit("mkt-desktop", "name", "越界")),
    answer(edit(label, "text", "甲"), edit(label, "text", "乙")),
    answer(edit(target, "navigateTo", "missing")),
    answer(edit(label, "fontSize", "501")),
    answer(edit(target, "radius", "-1")),
    answer(edit(label, "opacity", "0")),
  ])
    assert.throws(() => codexEdits(doc, target, response));
  assert.equal(doc.nodes.find((n) => n.id === label)!.text, "立即免费使用");
});
test("保护已锁图层和绑定字段，以及原有多步点击行为", () => {
  const doc = baseline();
  const button = doc.nodes.find((n) => n.id === target)!,
    caption = doc.nodes.find((n) => n.id === label)!;
  button.locked = true;
  assert.throws(
    () => codexEdits(doc, target, answer(edit(label, "text", "新文案"))),
    /锁定/,
  );
  button.locked = false;
  caption.variableBindings = { text: "title-var", fontSize: "size-var" };
  for (const [field, value] of [
    ["text", "新文案"],
    ["fontSize", "24"],
  ])
    assert.throws(
      () => codexEdits(doc, target, answer(edit(label, field, value))),
      /绑定/,
    );
  button.interaction = {
    actions: [{ kind: "back" }, { kind: "navigate", target: "ws-desktop" }],
  };
  assert.throws(
    () =>
      codexEdits(doc, target, answer(edit(target, "navigateTo", "mkt-mobile"))),
    /复合/,
  );
});

test("本机结构化回复只公开首个 message 的新增可见正文", () => {
  const text: string[] = [];
  const receive = codexMessageProgress((s) => text.push(s));
  receive('{"edits":[{"message":"private"}]}');
  receive('{"message":"开始\\u');
  receive('{"message":"开始\\ud83c');
  receive('{"message":"开始\\ud83c\\udf31');
  receive('{"message":"开始🌱\\n完成","edits":[{"id":"private"}]}');
  receive('{"message":"替换","edits":[]}');
  assert.deepEqual(text, ["开始", "🌱", "\n完成"]);
});

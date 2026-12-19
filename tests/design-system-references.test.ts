import test from "node:test";
import assert from "node:assert/strict";
import {
  createNode,
  parseDocument,
  type DesignDocument,
} from "../src/domain/document";
import { transact, type Operation } from "../src/domain/commands";
import { emptyDesignSystem } from "../src/domain/design-system-schema";
import { commit, travel } from "../src/application/history";
import type { Interaction } from "../src/domain/prototype";
import { openPage } from "../src/domain/pages";

function fixture(rule: Interaction = {}, foreign = false) {
  const system = emptyDesignSystem();
  system.collections.local = {
    id: "local",
    name: "运营",
    defaultModeId: "day",
    modes: [
      { id: "day", name: "浅色" },
      { id: "night", name: "深色" },
    ],
  };
  system.variables.enabled = {
    id: "enabled",
    name: "已登录",
    collectionId: "local",
    type: "boolean",
    description: "",
    codeSyntax: "",
    scopes: [],
    values: { day: true, night: false },
  };
  const start = createNode("frame"),
    end = createNode("frame");
  start.name = "首页";
  end.name = "订单";
  if (foreign) end.interactions = [rule];
  else start.interaction = rule;
  return parseDocument({
    schemaVersion: 1,
    name: "测试",
    id: "doc",
    revision: 0,
    tokens: {},
    designSystem: system,
    activePage: "a",
    nodes: [start],
    pages: [
      { id: "a", name: "第一页" },
      { id: "b", name: "第二页", nodes: [end] },
    ],
  });
}
const apply = (doc: DesignDocument, ...operations: Operation[]) =>
  transact(doc, { baseRevision: doc.revision, operations });
function remove(doc: DesignDocument, whole = false): Operation {
  const system = structuredClone(doc.designSystem!);
  if (whole) delete system.collections.local;
  delete system.variables.enabled;
  return { type: "setDesignSystem", system };
}
const condition = {
  variable: "enabled",
  operator: "equals" as const,
  value: true,
};
test("reject deletion and type changes referenced by a live prototype condition without mutating the original", () => {
  const doc = fixture({ condition });
  const original = structuredClone(doc);
  assert.throws(
    () => apply(doc, remove(doc)),
    /已登录.*第一页 \/ 首页 \/ 交互 1 的条件/,
  );
  const system = structuredClone(doc.designSystem!);
  Object.assign(system.variables.enabled, {
    type: "number",
    values: { day: 3, night: 2 },
  });
  assert.throws(
    () => apply(doc, { type: "setDesignSystem", system }),
    /交互 1 的条件/,
  );
  assert.deepEqual(doc, original);
});
test("all action types and both branches of extra interactions protect variables across pages and collections", () => {
  for (const key of ["actions", "otherwise"] as const)
    for (const kind of ["toggle", "set", "input"] as const) {
      const doc = fixture(
        { [key]: [{ kind, variable: "enabled", value: true }] },
        true,
      );
      const expected =
        key === "otherwise"
          ? /第二页 \/ 订单 \/ 交互 2 \/ 备用动作 1/
          : /第二页 \/ 订单 \/ 交互 2 \/ 动作 1/;
      assert.throws(() => apply(doc, remove(doc, true)), expected);
      assert.throws(() => apply(openPage(doc, "b"), remove(doc)), expected);
    }
});
test("deletion with unlink in one transaction is atomic, reversible and leaves legacy dangling links repairable", () => {
  const doc = fixture({ condition });
  const after = apply(doc, remove(doc), {
    type: "update",
    id: doc.nodes[0].id,
    patch: { interaction: {} },
  });
  const undo = travel(
    commit({ past: [], present: doc, future: [] }, after),
    "undo",
  );
  assert.deepEqual(undo.present.nodes[0].interaction, { condition });
  assert.ok(undo.present.designSystem?.variables.enabled);
  assert.equal(
    travel(undo, "redo").present.designSystem?.variables.enabled,
    undefined,
  );
  const legacy = fixture({
    condition: { ...condition, variable: "old-missing" },
  });
  assert.doesNotThrow(() => apply(legacy, remove(legacy)));
});
test("style and mode references, inactive aliases and direct bindings explain where to unlink", () => {
  const doc = fixture(),
    s = doc.designSystem!;
  s.variables.alias = {
    ...s.variables.enabled,
    id: "alias",
    name: "旧用户",
    values: { day: true, night: { alias: "enabled" } },
  };
  assert.throws(() => apply(doc, remove(doc)), /旧用户/);
  delete s.variables.alias;
  doc.nodes[0].variableBindings = { visible: "enabled" };
  assert.throws(() => apply(doc, remove(doc)), /首页 的属性/);
  delete doc.nodes[0].variableBindings;
  doc.nodes[0].variableModes = { local: "night" };
  assert.throws(() => apply(doc, remove(doc, true)), /深色.*首页 的模式/);
  delete doc.nodes[0].variableModes;
  s.styles.a = {
    id: "a",
    kind: "paint",
    name: "按钮色",
    properties: { fill: "#abcdef" },
    description: "",
    bindings: {},
  };
  doc.nodes[0].styleBindings = { paint: "a" };
  assert.throws(
    () => apply(doc, { type: "setDesignSystem", system: { ...s, styles: {} } }),
    /按钮色.*首页 的样式/,
  );
});

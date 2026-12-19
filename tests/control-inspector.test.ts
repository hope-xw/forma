import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { runtimeNodes } from "../src/compiler/runtime";
import { DesignNodeView } from "../src/runtime/FormaRuntime";
import { mobileLibrary } from "../src/design-system/mobile";
import { instantiateComponent } from "../src/domain/library";
import {
  createNode,
  parseDocument,
  type DesignNode,
} from "../src/domain/document";
import { transact } from "../src/domain/commands";

const css = registerHooks({
  load(url, context, next) {
    return url.endsWith(".css")
      ? { format: "module", source: "", shortCircuit: true }
      : next(url, context);
  },
});
const { rangeError, withSegments, segmentIndex } =
  await import("../src/editor/ControlInspector");
css.deregister();
type Control = NonNullable<DesignNode["control"]>;

test("every selected slider must accept the edit, including decimal steps", () => {
  const slider: Control = {
    kind: "slider",
    label: "亮度",
    min: 0,
    max: 1,
    value: 0.3,
    step: 0.1,
  };
  const second = { ...slider, min: 0.2, max: 0.8 };
  assert.equal(rangeError([slider, second], "value", "0.3"), undefined);
  for (const v of [
    "",
    " ",
    "1/0",
    "NaN",
    "0x1",
    "1e999",
    "0.19",
    "0.25",
    "0.9",
  ]) {
    assert.ok(rangeError([slider, second], "value", v), v);
  }
  assert.ok(rangeError([slider], "step", "0"));
  assert.ok(rangeError([slider], "min", "0.4"));
  assert.ok(rangeError([slider], "max", "0.2"));
  assert.equal(
    rangeError([{ ...slider, kind: "progress" }], "value", "0.24"),
    undefined,
  );
});

test("segment defaults keep numeric indices and string labels distinct", () => {
  const item: Control = {
    kind: "segmented",
    label: "频道",
    options: ["1", "2"],
    value: 1,
  };
  assert.equal(segmentIndex(item), 1);
  assert.equal(segmentIndex({ ...item, value: "1" }), 0);
  assert.equal(segmentIndex({ ...item, value: "不存在" }), -1);
  assert.equal(withSegments(item, ["标题", "更多"], 1).value, 1);
  assert.equal(
    withSegments({ ...item, value: "1" }, ["标题", "更多"], 1).value,
    "更多",
  );
});

function instance(id: string, state?: string) {
  const frame = createNode("frame");
  const empty = parseDocument({
    schemaVersion: 1,
    id: "fixture",
    name: "控件",
    revision: 0,
    nodes: [frame],
    tokens: {},
  });
  const component = mobileLibrary.components.find((c) => c.id === id)!;
  const v = state
    ? component.variants.find((v) => v.properties.State === state)!
    : component.variants[0];
  const inserted = instantiateComponent(
    empty,
    { ...mobileLibrary, components: [{ ...component, variants: [v] }] },
    component.id,
    v.id,
    frame.id,
    { x: 0, y: 0 },
  );
  const doc = transact(empty, {
    baseRevision: empty.revision,
    operations: inserted.operations,
  });
  const node = doc.nodes.find((n) => n.id === inserted.id)!;
  const read = (change?: Partial<Control>) => {
    const after = change
      ? transact(doc, {
          baseRevision: doc.revision,
          operations: [
            {
              type: "update",
              id: node.id,
              patch: { control: { ...node.control!, ...change } },
            },
          ],
        })
      : doc;
    const runtime = runtimeNodes(after, [node.id])[0];
    return {
      runtime,
      html: renderToStaticMarkup(
        createElement(DesignNodeView, { node: runtime }),
      ),
    };
  };
  return { node, read };
}

test("only an override changes initial artwork and runtime flags stay out of the document", () => {
  const { node, read } = instance("segmented");
  assert.equal(read().runtime.control?.initialOverride, undefined);
  assert.equal(
    read({ label: "改名", disabled: true }).runtime.control?.initialOverride,
    undefined,
  );
  const changed = read({
    options: ["先前", "现在", "下次", "以后"],
    value: "现在",
  });
  assert.equal(changed.runtime.control?.optionsOverride, true);
  assert.match(changed.html, /aria-pressed="true" aria-label="现在"/);
  assert.match(changed.html, />以后</);
  assert.ok(!JSON.stringify(node.control).includes("Override"));
});

test("clearing a filled field never turns the old value into placeholder text", () => {
  const { node, read } = instance("text-field", "Filled");
  assert.ok(node.control?.value);
  const empty = read({ value: "" }).html;
  assert.ok(!empty.includes(String(node.control.value)));
  assert.ok(!empty.includes("aria-placeholder"));
  assert.match(
    instance("text-field").read().html,
    /aria-placeholder="请输入姓名"/,
  );
});

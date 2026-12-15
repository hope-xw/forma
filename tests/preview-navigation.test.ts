import { strict as assert } from "node:assert";
import test from "node:test";
import { observedNavigation } from "../src/runtime/PrototypePlayer";
import {
  startFlow,
  trigger,
  type Program,
  type Rule,
  type Trigger,
} from "../src/runtime/prototype-machine";

const click: Rule = { actions: [{ kind: "navigate", target: "detail" }] };
function observe(rule: Rule, event: Trigger = "click", more?: Rule[]) {
  const program: Program = {
    flows: [{ id: "home", name: "首页" }],
    rules: { open: rule },
    ...(more ? { multiRules: { open: [rule, ...more] } } : {}),
    variables: { checked: true },
    cssNames: {},
  };
  const before = startFlow(program, "home");
  const next = trigger(program, before, "open", true, event);
  return observedNavigation(program, before, next, "open", event);
}

test("the preview observes source, trigger and actual destination regardless of label or transition", () => {
  const hop = { sourceId: "home", nodeId: "open", targetId: "detail" };
  assert.deepEqual(observe(click), hop);
  assert.deepEqual(
    observe({
      trigger: "click",
      actions: [
        {
          kind: "navigate",
          target: "detail",
          transition: { type: "dissolve" },
          resetScroll: true,
        },
      ],
    }),
    hop,
  );
});
test("an unsupported action cannot masquerade as a plain click even if it landed on the expected board", () => {
  for (const rule of [
    { ...click, requiresOnline: true },
    {
      ...click,
      condition: { variable: "checked", operator: "equals", value: true },
    },
    { ...click, otherwise: [{ kind: "back" }] },
    {
      actions: [
        { kind: "set", variable: "checked", value: false },
        { kind: "navigate", target: "detail" },
      ],
    },
    { actions: [{ kind: "overlay", position: "center", target: "detail" }] },
    { actions: [{ kind: "navigate", target: "home" }] },
    { actions: [{ kind: "back" }] },
  ] satisfies Rule[])
    assert.equal(observe(rule), null);
  for (const kind of ["hover", "delay"] as const)
    assert.equal(observe({ ...click, trigger: kind }, kind), null);
  assert.equal(observe(click, "click", [click]), null);
});
test("ignore neither a jump from an overlay nor inconsistent targets or missing controls", () => {
  const program: Program = {
    flows: [],
    rules: { open: click },
    variables: {},
    cssNames: {},
  };
  const session = startFlow(program, "home");
  const arrived = { ...session, screen: "detail" };
  const withOverlay = {
    ...session,
    overlays: [{ target: "banner", position: "bottom" as const }],
  };
  assert.equal(
    observedNavigation(program, withOverlay, arrived, "open", "click"),
    null,
  );
  assert.equal(
    observedNavigation(
      program,
      session,
      { ...arrived, screen: "wrong" },
      "open",
      "click",
    ),
    null,
  );
  assert.equal(
    observedNavigation(program, session, arrived, "gone", "click"),
    null,
  );
});

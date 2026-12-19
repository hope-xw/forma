import test from "node:test";
import assert from "node:assert/strict";
import {
  delayDeadlines,
  runTrigger,
  startFlow,
  trigger,
  type Program,
} from "../src/runtime/prototype-machine";
const program: Program = {
  flows: [],
  rules: {},
  cssNames: {},
  variables: { ready: false },
  multiRules: {
    layer: [
      {
        trigger: "delay",
        delayMs: 250,
        actions: [{ kind: "toggle", variable: "ready" }],
      },
      {
        trigger: "delay",
        delayMs: 250,
        condition: { variable: "ready", operator: "equals", value: true },
        actions: [{ kind: "control", target: "label", value: "第一步" }],
      },
      {
        trigger: "delay",
        delayMs: 1600,
        actions: [{ kind: "control", target: "label", value: "第二步" }],
      },
      {
        trigger: "click",
        delayMs: 250,
        actions: [{ kind: "navigate", target: "other" }],
      },
    ],
    extra: [
      { trigger: "delay", actions: [{ kind: "reset" }] },
      { trigger: "delay", delayMs: 1000, actions: [{ kind: "back" }] },
      {
        trigger: "delay",
        delayMs: 0,
        requiresOnline: true,
        otherwise: [{ kind: "overlay", target: "offline", position: "center" }],
      },
    ],
  },
};
test("a layer has a single timer for each deadline; due rules run once in order", () => {
  const start = startFlow(program, "home");
  assert.deepEqual([...delayDeadlines(program, "layer")], [250, 1600]);
  const first = runTrigger(program, start, "layer", true, "delay", true, 250)!;
  assert.equal(first.session.variables.ready, true);
  assert.equal(first.session.controls.label, "第一步");
  assert.equal(first.session.screen, "home");
  assert.deepEqual(
    first.actions.map((a) => a.kind),
    ["toggle", "control"],
  );
  const second = trigger(
    program,
    first.session,
    "layer",
    true,
    "delay",
    true,
    1600,
  );
  assert.equal(second.controls.label, "第二步");
  assert.equal(second.variables.ready, true);
  assert.equal(
    trigger(program, second, "layer", true, "delay", true, 800),
    second,
  );
  assert.equal(trigger(program, second, "layer", true).screen, "other");
});
test("implicit one-second delays share a timer with explicit ones; zero and offline branches stay independent", () => {
  assert.deepEqual([...delayDeadlines(program, "extra")], [1000, 0]);
  const fired = runTrigger(
    program,
    startFlow(program, "home"),
    "extra",
    true,
    "delay",
    false,
    0,
  )!;
  assert.deepEqual(
    fired.actions.map((a) => a.kind),
    ["overlay"],
  );
  assert.equal(fired.session.overlays[0].target, "offline");
  assert.equal(fired.session.resetCount, 0);
});

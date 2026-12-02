import test from "node:test";
import assert from "node:assert/strict";
import { DOMParser } from "@xmldom/xmldom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  act,
  startFlow,
  trigger,
  type Program,
} from "../src/runtime/prototype-machine";
import { createStarter } from "../src/domain/seed";
import { createNode } from "../src/domain/node";
import { duplicatePage } from "../src/domain/pages";
import { prototypeIssues } from "../src/domain/prototype";
import {
  pageForExport,
  prototypeProgram,
  runtimeNodes,
} from "../src/compiler/runtime";
import {
  DesignNodeView,
  InteractionContext,
} from "../src/runtime/FormaRuntime";
import {
  PrototypePlayer,
  resolvePlayerControls,
} from "../src/runtime/PrototypePlayer";

test("one guard chooses one ordered branch; input, component state and history survive navigation until reset", () => {
  const program: Program = {
    flows: [{ id: "a", name: "Browse" }],
    rules: {
      go: {
        condition: { variable: "count", operator: "greater", value: 1 },
        actions: [
          { kind: "control", target: "tab", value: 2 },
          { kind: "set", variable: "count", value: 0 },
          { kind: "navigate", target: "b" },
        ],
        otherwise: [
          { kind: "input", variable: "count" },
          { kind: "overlay", target: "sheet", position: "bottom" },
        ],
      },
    },
    variables: { count: 0 },
    cssNames: {},
  };
  let s = startFlow(program, "a");
  s = trigger(program, s, "go", 2);
  assert.equal(s.variables.count, 2);
  assert.equal(s.overlays[0].target, "sheet");
  s = act(program, s, [{ kind: "back" }]);
  assert.equal(s.overlays.length, 0);
  assert.equal(s.screen, "a");
  s = trigger(program, s, "go", 1);
  assert.equal(s.screen, "b");
  assert.equal(s.controls.tab, 2);
  assert.equal(s.variables.count, 0);
  s = act(program, s, [{ kind: "back" }]);
  assert.equal(s.screen, "a");
  assert.equal(s.controls.tab, 2);
  s = act(program, s, [{ kind: "reset" }]);
  assert.deepEqual(s.controls, {});
  assert.deepEqual(s.history, []);
  assert.equal(s.start, "a");
});
test("duplicating a page remaps prototype links; dangling targets block export with layer name", () => {
  const d = createStarter(),
    a = createNode("frame"),
    b = createNode("frame"),
    source = createNode("button", a.id);
  source.interaction = { actions: [{ kind: "navigate", target: b.id }] };
  a.interaction = { flow: "Start" };
  source.name = "Next";
  d.nodes = [a, b, source];
  const copy = duplicatePage(d);
  assert.deepEqual(prototypeIssues(copy), []);
  assert.equal(pageForExport(d, [a.id]).nodes.length, 3);
  d.nodes = d.nodes.filter((n) => n.id !== b.id);
  assert.throws(() => pageForExport(d, [a.id]), /Next/);
});

function nodeStyleInMarkup(markup: string, nodeId: string): string {
  const dom = new DOMParser().parseFromString(markup, "text/html");
  const el = Array.from(dom.getElementsByTagName("*")).find(
    (entry) => entry.getAttribute("data-design-id") === nodeId,
  );
  assert.ok(el, `Expected rendered element for ${nodeId}`);
  const style = el.getAttribute("style");
  assert.ok(style, `Expected style attribute for ${nodeId}`);
  return style;
}

test("node-local mode preserved on frame 0 until toggled", () => {
  const doc = createStarter();
  doc.designSystem = {
    collections: {
      theme: {
        id: "theme",
        name: "Theme",
        defaultModeId: "light",
        modes: [
          { id: "light", name: "Light" },
          { id: "dark", name: "Dark" },
        ],
      },
    },
    variables: {
      label: {
        id: "label",
        collectionId: "theme",
        name: "label",
        type: "string",
        description: "",
        codeSyntax: "",
        scopes: ["text"],
        values: { light: "Light Label", dark: "Dark Label" },
      },
      shown: {
        id: "shown",
        collectionId: "theme",
        name: "shown",
        type: "boolean",
        description: "",
        codeSyntax: "",
        scopes: ["visible"],
        values: { light: true, dark: false },
      },
    },
    styles: {},
    activeModes: { theme: "light" },
  };

  const screen = createNode("frame");
  screen.interaction = { flow: "Main" };
  const localFrame = createNode("frame", screen.id);
  localFrame.variableModes = { theme: "dark" };
  const localText = createNode("text", localFrame.id);
  localText.variableBindings = { text: "label" };
  localText.text = "Placeholder";
  const localBox = createNode("rectangle", localFrame.id);
  localBox.variableBindings = { visible: "shown" };
  const docText = createNode("text", screen.id);
  docText.variableBindings = { text: "label" };
  docText.text = "Placeholder";
  const toggleBtn = createNode("button", screen.id);
  toggleBtn.interaction = {
    actions: [
      { kind: "set", variable: "label", value: "Updated Label" },
      { kind: "toggle", variable: "shown" },
    ],
  };

  doc.nodes = [screen, localFrame, localText, localBox, docText, toggleBtn];

  const nodes = runtimeNodes(doc);
  const program = prototypeProgram(doc)!;
  const compiledLocalFrame = nodes[0].children.find(
    (n) => n.id === localFrame.id,
  )!;
  const compiledLocalText = compiledLocalFrame.children.find(
    (n) => n.id === localText.id,
  )!;
  const compiledLocalBox = compiledLocalFrame.children.find(
    (n) => n.id === localBox.id,
  )!;
  const compiledDocText = nodes[0].children.find((n) => n.id === docText.id)!;

  assert.equal(compiledLocalText.bindings?.localTextMode, true);
  assert.equal(compiledLocalBox.bindings?.localVisibleMode, true);
  assert.equal(compiledDocText.bindings?.localTextMode, undefined);

  // Frame 0 preserves node-local mode values instead of overwriting with doc active mode.
  const frame0 = renderToStaticMarkup(
    createElement(PrototypePlayer, {
      nodes,
      program,
      start: screen.id,
    }),
  );
  assert.match(frame0, />Dark Label</);
  assert.match(frame0, />Light Label</);
  assert.match(nodeStyleInMarkup(frame0, localBox.id), /display:none/);

  // Once an interaction modifies the variable, session.changes overrides both local and doc nodes.
  let session = startFlow(program, screen.id);
  session = trigger(program, session, toggleBtn.id, true);
  assert.equal(session.changes.label, "Updated Label");
  assert.equal(session.changes.shown, false);
  // Toggle again so shown flips false -> true and reveals localBox.
  session = trigger(program, session, toggleBtn.id, true);
  assert.equal(session.changes.shown, true);

  const afterToggle = renderToStaticMarkup(
    createElement(
      InteractionContext.Provider,
      {
        value: {
          wired: new Set([toggleBtn.id]),
          rules: program.rules,
          controls: session.controls,
          changes: session.changes,
          variables: session.variables,
        },
      },
      createElement(DesignNodeView, { node: nodes[0] }),
    ),
  );
  assert.match(afterToggle, />Updated Label</);
  assert.doesNotMatch(afterToggle, />Dark Label</);
  assert.doesNotMatch(
    nodeStyleInMarkup(afterToggle, localBox.id),
    /display:none/,
  );
});

test("explicit control action updates input-bound control", () => {
  const program: Program = {
    flows: [{ id: "screen", name: "Main" }],
    rules: {
      field: {
        actions: [{ kind: "input", variable: "query" }],
      },
      setBtn: {
        actions: [{ kind: "set", variable: "query", value: "from-set" }],
      },
      overrideBtn: {
        actions: [
          { kind: "control", target: "field", value: "explicit-override" },
        ],
      },
    },
    variables: { query: "initial-query" },
    cssNames: {},
  };
  const inputBindings = new Map<string, string>([["field", "query"]]);

  // Frame 0 falls back to session.variables when session.controls lacks an entry.
  let session = startFlow(program, "screen");
  assert.equal(
    resolvePlayerControls(inputBindings, session).field,
    "initial-query",
  );

  // Variable set action updates both session.variables and the input-bound control.
  session = trigger(program, session, "setBtn", true);
  assert.equal(session.variables.query, "from-set");
  assert.equal(session.controls.field, "from-set");
  assert.equal(resolvePlayerControls(inputBindings, session).field, "from-set");

  // Explicit control action sets session.controls[target] and is not overwritten by session.variables.
  session = trigger(program, session, "overrideBtn", true);
  assert.equal(session.variables.query, "from-set");
  assert.equal(session.controls.field, "explicit-override");
  assert.equal(
    resolvePlayerControls(inputBindings, session).field,
    "explicit-override",
  );
});

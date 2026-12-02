import { createRequire } from "node:module";
import { compileFunction } from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { transformSync } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  compileRenderedDomToForma,
  computeMatrixArtboardPlacements,
  mergeHtmlArtboardResults,
} from "../src/agent/html-to-forma";
import {
  parseFormaVarSpecs,
  synthesizePrototypeVariables,
  verifyInteractiveFlowTransaction,
} from "../src/agent/interactive-wiring";
import { compileBlueprintToTransaction } from "../src/agent/blueprint-compiler";
import { transact } from "../src/domain/commands";
import { createNode, type DesignDocument } from "../src/domain/document";
import { prototypeIssues } from "../src/domain/prototype";
import {
  exportInteractiveReact,
  prototypeProgram,
  runtimeNodes,
} from "../src/compiler/runtime";
import { startFlow, trigger } from "../src/runtime/prototype-machine";
import { PrototypePlayer } from "../src/runtime/PrototypePlayer";

const base: DesignDocument = {
  id: "app",
  schemaVersion: 1,
  name: "App",
  revision: 0,
  nodes: [],
  tokens: {},
};

// As in the HTML compiler harness, layout is deterministic. The DOM parser
// supplies the authored tree and attributes, including the sandbox wrapper.
function measuredRoot(html: string) {
  const doc = new DOMParser().parseFromString(
    '<div id="forma-html-root">' + html + "</div>",
    "text/xml",
  );
  const style = new Proxy(
    { getPropertyValue: () => "" },
    {
      get(target, key) {
        return key === "getPropertyValue" ? target.getPropertyValue : "";
      },
    },
  );
  Object.assign(doc, {
    defaultView: { getComputedStyle: () => style },
    createRange: () => ({ selectNodeContents: () => {} }),
  });
  const all = Array.from(doc.getElementsByTagName("*"));
  for (const el of all) {
    const children = Array.from(el.childNodes).filter((n) => n.nodeType === 1);
    Object.assign(el, {
      style,
      id: el.getAttribute("id"),
      childElementCount: children.length,
      firstElementChild: children[0],
      matches: (sel: string) =>
        sel.split(",").some((s) => el.hasAttribute(s.slice(1, -1))),
      querySelectorAll: (s: string) =>
        Array.from(el.getElementsByTagName("*")).filter((child) =>
          child.matches(s),
        ),
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 100,
        height: 28,
      }),
      childNodes: Array.from(el.childNodes),
    });
  }
  return doc.documentElement as HTMLElement;
}

test("standalone board ref resolves its text binding and navigation before applying", () => {
  const root = measuredRoot(
    '<main data-forma-ref="home" data-forma-var="x:string:hello"><span data-forma-name="label" data-forma-bind-text="x">fallback</span><button data-forma-name="home-button" data-forma-nav="home">Home</button></main>',
  );
  const result = compileRenderedDomToForma(root, { baseDocument: base });
  assert.deepEqual(result.warnings, []);
  const doc = transact(base, result.transaction);
  const variable = Object.values(doc.designSystem!.variables).find(
    (v) => v.name === "x",
  )!;
  assert.equal(variable.values.default, "hello");
  assert.equal(
    doc.nodes.find((n) => n.name === "label")!.variableBindings?.text,
    variable.id,
  );
  assert.equal(
    prototypeProgram(doc)!.rules[
      doc.nodes.find((n) => n.name === "home-button")!.id
    ].actions?.[0]?.kind,
    "navigate",
  );
  assert.deepEqual(prototypeIssues(doc), []);
});

test("HTML matrix resolves forward board refs and shared state through preview and React export", () => {
  const boards = [
    {
      refId: "list-screen",
      name: "List",
      html: `<main data-forma-flow="Orders" data-forma-var="tab:string:initial tab"><button data-forma-name="details" data-forma-nav="detail-screen" data-forma-transition="slide-in:left:260:ease-out">Open</button><span data-forma-bind-text="tab">fallback</span><input data-forma-name="entry" data-forma-bind="tab"/><span data-forma-bind-visible="enabled">Enabled</span></main>`,
    },
    {
      refId: "detail-screen",
      name: "Detail",
      html: `<section data-forma-scroll="vertical"><button data-forma-name="confirm" data-forma-overlay="confirm-screen" data-forma-overlay-pos="bottom">Confirm</button><button data-forma-name="switch" data-forma-action="toggle:enabled">Toggle</button><button data-forma-name="guard" data-forma-condition="enabled==true" data-forma-action="set:tab=orders;navigate:empty-screen" data-forma-else="back">Switch</button></section>`,
    },
    {
      refId: "confirm-screen",
      name: "Confirm",
      html: `<aside><button data-forma-name="dismiss" data-forma-action="close">Close</button><button data-forma-name="send" data-forma-action="submit:empty-screen:list-screen">Send</button></aside>`,
    },
    {
      refId: "empty-screen",
      name: "Empty",
      html: `<article data-forma-vars='[{"name":"enabled","type":"boolean","defaultValue":false}]'><span data-forma-bind-text="tab">Empty</span></article>`,
    },
  ].map((b) => ({ ...b, width: 320, height: 600 }));
  const placements = computeMatrixArtboardPlacements(base, boards);
  const compiled = mergeHtmlArtboardResults(
    base,
    boards.map((b, i) =>
      compileRenderedDomToForma(measuredRoot(b.html), {
        baseDocument: base,
        name: b.name,
        placement: placements[i],
        deferInteractiveVerification: true,
      }),
    ),
  );
  assert.deepEqual(compiled.warnings, []);
  const doc = transact(base, compiled.transaction);
  assert.deepEqual(prototypeIssues(doc), []);
  const id = (name: string) => doc.nodes.find((n) => n.name === name)!.id;
  const program = prototypeProgram(doc)!;
  const tab = Object.values(doc.designSystem!.variables).find(
    (v) => v.name === "tab",
  )!.id;
  const enabled = Object.values(doc.designSystem!.variables).find(
    (v) => v.name === "enabled",
  )!.id;
  assert.deepEqual(program.flows, [{ id: id("List"), name: "Orders" }]);
  assert.deepEqual(program.variables, {
    [tab]: "initial tab",
    [enabled]: false,
  });
  assert.deepEqual(program.rules[id("details")].actions, [
    {
      kind: "navigate",
      target: id("Detail"),
      transition: {
        type: "slide-in",
        direction: "left",
        duration: 260,
        easing: "ease-out",
      },
    },
  ]);
  let session = startFlow(program, id("List"));
  const click = (name: string, value: string | boolean = true, online = true) =>
    (session = trigger(program, session, id(name), value, "click", online));
  click("entry", "typed");
  assert.equal(session.variables[tab], "typed");
  click("details");
  assert.equal(session.screen, id("Detail"));
  click("guard");
  assert.equal(session.screen, id("List"));
  click("details");
  click("confirm");
  assert.deepEqual(session.overlays, [
    { target: id("Confirm"), position: "bottom" },
  ]);
  click("dismiss");
  assert.deepEqual(session.overlays, []);
  click("confirm");
  click("send", true, false);
  assert.equal(session.screen, id("List"));
  click("details");
  click("switch");
  assert.equal(session.variables[enabled], true);
  click("guard");
  assert.equal(session.screen, id("Empty"));
  assert.equal(session.variables[tab], "orders");

  const exported = exportInteractiveReact(doc);
  assert.deepEqual(
    JSON.parse(/const program: Program = ([\s\S]*?);\n/.exec(exported)![1]),
    program,
  );
  assert.match(
    exported,
    /<PrototypePlayer key=\{flow\} nodes=\{nodes\} program=\{program\}/,
  );
  const js = transformSync(exported, {
    loader: "tsx",
    jsx: "automatic",
    format: "cjs",
  }).code;
  const generated = {
    exports: {} as { default: React.ComponentType<{ flow?: string }> },
  };
  const runtimeRequire = createRequire(
    new URL("../src/runtime/PrototypePlayer.tsx", import.meta.url),
  );
  compileFunction(js, ["require", "module"])(runtimeRequire, generated);
  const nodes = runtimeNodes(doc);
  const page = renderToStaticMarkup(createElement(generated.exports.default));
  assert.match(page, />initial tab</);
  assert.match(page, /value="initial tab"/);
  // Simulate supplied initial program values that differ from compiled node defaults.
  const rendered = renderToStaticMarkup(
    createElement(PrototypePlayer, {
      nodes,
      program: {
        ...program,
        variables: {
          ...program.variables,
          [tab]: "frame zero",
          [enabled]: true,
        },
      },
      start: id("List"),
    }),
  );
  assert.match(rendered, />frame zero</);
  assert.match(rendered, /value="frame zero"/);
  const visible = doc.nodes.find(
    (n) => n.variableBindings?.visible === enabled,
  )!;
  const layerStyle = (markup: string) => {
    const dom = new DOMParser().parseFromString(markup, "text/html");
    const el = Array.from(dom.getElementsByTagName("*")).find(
      (e) => e.getAttribute("data-design-id") === visible.id,
    );
    assert.ok(el);
    const style = el.getAttribute("style");
    assert.ok(style);
    return style;
  };
  assert.match(layerStyle(page), /display:none/);
  assert.doesNotMatch(layerStyle(rendered), /display:none/);
});

test("Blueprint state synthesis, ordered actions, condition and offline submit share the domain protocol", () => {
  const result = compileBlueprintToTransaction(
    {
      mode: "generate",
      reply: "ok",
      artboards: [
        {
          refId: "home",
          type: "frame",
          name: "Home",
          children: [
            {
              name: "assign",
              type: "button",
              interaction: {
                actions: [
                  { kind: "set", variable: "count", value: 3 },
                  { kind: "toggle", variable: "ready" },
                ],
              },
            },
            {
              name: "open",
              type: "button",
              interaction: {
                submit: { successRef: "done", failureRef: "fail" },
                condition: { variable: "count", operator: "greater", value: 1 },
              },
            },
            {
              name: "notes",
              type: "frame",
              control: { kind: "textfield", value: "" },
              interaction: { input: "notes" },
            },
          ],
        },
        { refId: "done", type: "frame", name: "Done" },
        { refId: "fail", type: "frame", name: "Fail" },
      ],
    },
    { document: base, selection: null },
  );
  const doc = transact(base, result.transaction!);
  const program = prototypeProgram(doc)!;
  assert.deepEqual(prototypeIssues(doc), []);
  assert.equal(Object.keys(program.variables).length, 3);
  const id = (name: string) => doc.nodes.find((n) => n.name === name)!.id;
  assert.equal(
    doc.nodes.find((n) => n.id === id("Home"))!.interaction?.flow,
    "Home",
  );
  const session = trigger(
    program,
    startFlow(program, id("Home")),
    id("assign"),
    true,
  );
  assert.equal(
    trigger(program, session, id("open"), true, "click", false).screen,
    id("Fail"),
  );
  assert.equal(trigger(program, session, id("open"), true).screen, id("Done"));
});

test("state collection is reusable and invalid actions and guards produce warnings", () => {
  const specs = parseFormaVarSpecs(
    '["flag:boolean:false","label:string:a:b","n:number:2"]',
  );
  const state = synthesizePrototypeVariables(base, specs);
  assert.equal(
    synthesizePrototypeVariables(
      { ...base, designSystem: state.designSystem },
      specs,
    ).designSystem,
    state.designSystem,
  );
  const node = createNode("frame");
  node.interaction = {
    actions: [
      { kind: "navigate", target: "ref:missing" },
      { kind: "openLink", url: "javascript:void(0)" },
      { kind: "toggle", variable: "var:unknown" },
      { kind: "back" },
    ],
  };
  node.interactions = [
    {
      condition: { variable: "var:missing", operator: "equals", value: true },
      actions: [{ kind: "reset" }],
    },
  ];
  const result = verifyInteractiveFlowTransaction(base, {
    baseRevision: 0,
    operations: [{ type: "create", node }],
  });
  const doc = transact(base, result.transaction);
  assert.equal(result.warnings.length, 4);
  assert.deepEqual(doc.nodes[0].interaction?.actions, [{ kind: "back" }]);
  assert.deepEqual(doc.nodes[0].interactions, [{}]);
  assert.deepEqual(prototypeIssues(doc), []);
});

test("single-board hover and delay rules use typed comparisons, ordered branches and reset", () => {
  const root =
    measuredRoot(`<main data-forma-flow="Counter" data-forma-vars='["count:number:2","label:string:01"]'>
    <span data-forma-name="tick" data-forma-trigger="delay" data-forma-delay="300" data-forma-condition="count&gt;1" data-forma-action="set:count=0;set:label=02" data-forma-else="reset">Tick</span>
    <span data-forma-name="hover" data-forma-trigger="hover" data-forma-condition="count&lt;1" data-forma-action="set:count=5">Hover</span>
  </main>`);
  const result = compileRenderedDomToForma(root, { baseDocument: base });
  const doc = transact(base, result.transaction);
  assert.deepEqual(result.warnings, []);
  const program = prototypeProgram(doc)!;
  const tick = doc.nodes.find((n) => n.name === "tick")!.id;
  const hover = doc.nodes.find((n) => n.name === "hover")!.id;
  assert.equal(program.rules[tick].delayMs, 300);
  const { varIdByName } = synthesizePrototypeVariables(doc, []);
  const count = varIdByName.get("count")!,
    label = varIdByName.get("label")!;
  const initial = startFlow(program, program.flows[0].id);
  assert.equal(trigger(program, initial, tick, true), initial);
  const delayed = trigger(program, initial, tick, true, "delay");
  assert.equal(delayed.variables[label], "02");
  assert.equal(delayed.variables[count], 0);
  assert.equal(
    trigger(program, delayed, hover, true, "hover").variables[count],
    5,
  );
  assert.deepEqual(
    trigger(program, delayed, tick, true, "delay").variables,
    initial.variables,
  );
});

test("verification checks the final target structure in a mixed transaction", () => {
  const start = createNode("frame"),
    end = createNode("frame");
  start.interaction = { actions: [{ kind: "navigate", target: end.id }] };
  const result = verifyInteractiveFlowTransaction(base, {
    baseRevision: 0,
    operations: [
      { type: "create", node: start },
      { type: "create", node: end },
      { type: "update", id: end.id, patch: { hidden: true } },
    ],
  });
  assert.equal(result.warnings.length, 1);
  assert.deepEqual(prototypeIssues(transact(base, result.transaction)), []);
});

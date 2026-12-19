import test from "node:test";
import assert from "node:assert/strict";
import { transact, type Operation } from "../src/domain/commands";
import {
  createLibraryFromSelection,
  instantiateComponent,
} from "../src/domain/library";
import { openPage } from "../src/domain/pages";
import { type DesignDocument } from "../src/domain/document";
import { prototypeProgram } from "../src/compiler/runtime";
import { createNode } from "../src/domain/node";
import { createStarter } from "../src/domain/seed";
import {
  hiddenSceneFrame,
  isSceneFrame,
  prototypeInputType,
  prototypeIssues,
} from "../src/domain/prototype";
import { runTrigger, startFlow } from "../src/runtime/prototype-machine";

test("button activation uses a boolean, while existing text and number bindings retain their original type", () => {
  for (const value of [5, "legacy"]) {
    const doc = createStarter();
    const screen = createNode("frame");
    const button = createNode("rectangle", screen.id);
    button.control = { kind: "button", label: "Continue", value };
    button.interaction = {
      actions: [
        { kind: "input", variable: "payload" },
        { kind: "input", variable: "clicked" },
      ],
    };
    doc.nodes = [screen, button];
    const props = {
      collectionId: "data",
      description: "",
      codeSyntax: "",
      scopes: [],
    };
    doc.designSystem = {
      collections: {
        data: {
          id: "data",
          name: "Data",
          defaultModeId: "default",
          modes: [{ id: "default", name: "Default" }],
        },
      },
      styles: {},
      activeModes: {},
      variables: {
        clicked: {
          id: "clicked",
          name: "Clicked",
          type: "boolean",
          values: { default: false },
          ...props,
        },
        payload: {
          id: "payload",
          name: "Payload",
          type: typeof value === "string" ? "string" : "number",
          values: { default: typeof value === "string" ? "" : 0 },
          ...props,
        },
      },
    };
    const original = structuredClone(button.interaction);
    assert.equal(prototypeInputType(button), "boolean");
    assert.deepEqual(prototypeIssues(doc), []);
    const program = prototypeProgram(doc)!;
    for (const trigger of ["click", "delay", "hover"] as const) {
      program.rules[button.id].trigger = trigger;
      const result = runTrigger(
        program,
        startFlow(program, screen.id),
        button.id,
        true,
        trigger,
        true,
        undefined,
        value,
      )!;
      assert.deepEqual(result.session.variables, {
        payload: value,
        clicked: true,
      });
      assert.deepEqual(result.actions, original.actions);
    }
    assert.deepEqual(button.interaction, original);
    button.control.kind = "textfield";
    assert.notEqual(prototypeInputType(button), "boolean");
    assert.match(prototypeIssues(doc).join(), /控件与变量类型不匹配/);
  }
});
test("hidden sections exclude nested screens as destinations without deleting the stored link", () => {
  const doc = createStarter();
  const a = createNode("frame"),
    s = createNode("section"),
    child = createNode("frame", s.id);
  a.interaction = { actions: [{ kind: "navigate", target: child.id }] };
  doc.nodes = [a, s, child];
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  assert.equal(isSceneFrame(child, nodes), true);
  assert.equal(hiddenSceneFrame(child, nodes), false);
  s.hidden = true;
  assert.equal(hiddenSceneFrame(child, nodes), true);
  assert.match(prototypeIssues(doc).join(), /可见的顶层画板/);
  s.hidden = false;
  assert.deepEqual(prototypeIssues(doc), []);
});

test("extra-only rules follow a master across pages, remap internal targets, and keep independent instance overrides", () => {
  const apply = (doc: DesignDocument, ...operations: Operation[]) =>
    transact(doc, { baseRevision: doc.revision, operations });
  let doc = createStarter();
  const main = createNode("frame"),
    first = createNode("text", main.id),
    second = createNode("text", main.id);
  first.name = "One";
  second.name = "Two";
  const extra = (target: string) => [
    {
      trigger: "delay" as const,
      delayMs: 50,
      actions: [{ kind: "scrollTo" as const, target }],
    },
  ];
  main.interactions = extra(first.id);
  doc.nodes = [main, first, second];
  const library = createLibraryFromSelection(doc, main.id, "Tab");
  doc = apply(doc, { type: "putLibrary", library });
  doc.pages = [
    { id: "page1", name: "Master" },
    { id: "page2", name: "Usage", nodes: [] },
  ];
  doc.activePage = "page1";
  doc = openPage(doc, "page2");
  const create = (x: number) =>
    instantiateComponent(doc, library, "component", "default", null, {
      x,
      y: 0,
    });
  const plain = create(0);
  doc = apply(doc, ...plain.operations);
  const own = create(200);
  doc = apply(doc, ...own.operations);
  const custom = [
    { trigger: "hover" as const, actions: [{ kind: "back" as const }] },
  ];
  doc = apply(doc, {
    type: "update",
    id: own.id,
    patch: { interactions: custom },
  });
  const secondTarget = doc.nodes.find(
    (n) => n.parentId === plain.id && n.name === "Two",
  )!;
  doc = openPage(doc, "page1");
  const before = structuredClone(doc);
  const after = apply(doc, {
    type: "update",
    id: main.id,
    patch: { interactions: extra(second.id) },
  });
  assert.deepEqual(doc, before);
  const usage = openPage(after, "page2");
  assert.deepEqual(
    usage.nodes.find((n) => n.id === plain.id)!.interactions,
    extra(secondTarget.id),
  );
  assert.deepEqual(
    usage.nodes.find((n) => n.id === own.id)!.interactions,
    custom,
  );
  assert.deepEqual(prototypeIssues(usage), []);
  const cleared = openPage(
    apply(after, {
      type: "update",
      id: main.id,
      patch: { interactions: undefined },
    }),
    "page2",
  );
  assert.equal(
    cleared.nodes.find((n) => n.id === plain.id)!.interactions,
    undefined,
  );
  assert.deepEqual(
    cleared.nodes.find((n) => n.id === own.id)!.interactions,
    custom,
  );
});

test("a component library includes variables used only by extra triggers, even in alternate branches", () => {
  const d = createStarter(),
    main = createNode("frame");
  const flag = (id: string) => ({
    id,
    name: id,
    collectionId: "state",
    type: "boolean" as const,
    values: { m: false },
    description: "",
    codeSyntax: "",
    scopes: [],
  });
  d.designSystem = {
    collections: {
      state: {
        id: "state",
        name: "State",
        defaultModeId: "m",
        modes: [{ id: "m", name: "Main" }],
      },
    },
    variables: {
      a: flag("a"),
      b: flag("b"),
      c: flag("c"),
      unused: flag("unused"),
    },
    styles: {},
    activeModes: {},
  };
  main.interactions = [
    {
      trigger: "hover",
      condition: { variable: "a", operator: "equals", value: true },
      actions: [{ kind: "toggle", variable: "b" }],
      otherwise: [{ kind: "set", variable: "c", value: false }],
    },
  ];
  d.nodes = [main];
  const lib = createLibraryFromSelection(d, main.id, "Extras");
  assert.deepEqual(Object.keys(lib.designSystem!.variables).sort(), [
    "a",
    "b",
    "c",
  ]);
});

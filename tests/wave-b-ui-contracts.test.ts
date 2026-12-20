import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test, { type TestContext } from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { act, createElement, type ReactElement } from "react";
import { commitEditorOperations } from "../src/application/geometry-preview";
import {
  createNode,
  type DesignDocument,
  type DesignNode,
} from "../src/domain/document";
import type { ComponentLibrary } from "../src/domain/library-schema";
import { createStarter } from "../src/domain/seed";
import type { EditorController } from "../src/editor/useEditor";

const cssHook = registerHooks({
  load(url, context, next) {
    return url.endsWith(".css")
      ? { format: "module", source: "", shortCircuit: true }
      : next(url, context);
  },
});

const { LibraryManagerModal } =
  await import("../src/editor/LibraryManagerModal");
const { DevModePanel } = await import("../src/editor/DevModePanel");
const { ContextMenu } = await import("../src/editor/ContextMenu");
cssHook.deregister();

const noop = () => {};

function installGlobals(t: TestContext, values: Record<string, unknown>) {
  for (const [key, value] of Object.entries(values)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
}

async function mountDom(
  t: TestContext,
  extraGlobals: Record<string, unknown> = {},
) {
  const doc = new DOMParser().parseFromString(
    "<html><body/></html>",
    "text/html",
  );
  const body = doc.getElementsByTagName("body")[0];
  const pendingTimers = new Set<ReturnType<typeof setTimeout>>();
  t.after(() => {
    for (const id of pendingTimers) clearTimeout(id);
    pendingTimers.clear();
  });
  const win = Object.assign(new EventTarget(), {
    document: doc,
    HTMLIFrameElement: class {},
    innerWidth: 1024,
    innerHeight: 700,
    setTimeout: (
      cb: (...args: unknown[]) => void,
      ms?: number,
      ...args: unknown[]
    ) => {
      const id = setTimeout(() => {
        pendingTimers.delete(id);
        cb(...args);
      }, ms);
      pendingTimers.add(id);
      return id;
    },
  });
  const delegated = new EventTarget();
  let active: Element | null = null;
  const create = doc.createElement.bind(doc);

  function emit(
    type: string,
    target: Element,
    more: Record<string, unknown> = {},
  ) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "target", { value: target });
    Object.assign(event, more);
    delegated.dispatchEvent(event);
  }

  function enhance(el: Element) {
    const nativeEvents = new EventTarget();
    const props = new Map<string, string>();
    Object.assign(el, {
      style: {
        setProperty: (k: string, v: string) => props.set(k, v),
        getPropertyValue: (k: string) => props.get(k) ?? "",
        removeProperty: (k: string) => props.delete(k),
      },
      dataset: {},
      options: [],
      value: "",
      isConnected: true,
      focus() {
        active = el;
      },
      blur() {
        active = null;
        emit("focusout", el);
      },
      click() {
        emit("click", el);
      },
      querySelectorAll: (selector: string) => {
        if (selector === '[aria-modal="true"]') {
          return Array.from(el.getElementsByTagName("*")).filter(
            (n) => n.getAttribute("aria-modal") === "true",
          );
        }
        return [];
      },
      querySelector: () => null,
      closest: () => null,
      contains: (node: Element | null) =>
        node === el ||
        Array.from(el.getElementsByTagName("*")).some((c) => c === node),
      getClientRects: () => [],
      getBoundingClientRect: () => ({
        top: 10,
        left: 10,
        bottom: 30,
        right: 200,
        width: 190,
        height: 20,
      }),
      scrollIntoView() {},
      dispatchEvent: nativeEvents.dispatchEvent.bind(nativeEvents),
      addEventListener: nativeEvents.addEventListener.bind(nativeEvents),
      removeEventListener: nativeEvents.removeEventListener.bind(nativeEvents),
    });
    Object.defineProperties(el, {
      valueAsNumber: {
        get: () => {
          const value = (el as HTMLInputElement).value;
          return value.trim() ? Number(value) : NaN;
        },
      },
      validity: { get: () => ({ valid: true, badInput: false }) },
      parentElement: { get: () => el.parentNode },
      children: {
        get: () =>
          Array.from(el.childNodes).filter(
            (n): n is Element => n.nodeType === 1,
          ),
      },
    });
    return el;
  }

  t.mock.method(doc, "createElement", (tag: string) => enhance(create(tag)));
  const createNS = doc.createElementNS.bind(doc);
  t.mock.method(doc, "createElementNS", (ns: string, tag: string) =>
    enhance(createNS(ns, tag)),
  );
  enhance(body);
  Object.assign(body, {
    addEventListener: delegated.addEventListener.bind(delegated),
    removeEventListener: delegated.removeEventListener.bind(delegated),
  });
  Object.assign(doc, {
    body,
    oninput: null,
    querySelectorAll: (selector: string) =>
      selector === '[aria-modal="true"]'
        ? Array.from(body.getElementsByTagName("*")).filter(
            (n) => n.getAttribute("aria-modal") === "true",
          )
        : [],
    addEventListener() {},
    removeEventListener() {},
  });
  Object.defineProperty(doc, "activeElement", { get: () => active });
  Object.assign(doc.documentElement, { dataset: {} });

  const storage = new Map<string, string>();
  installGlobals(t, {
    document: doc,
    window: win,
    HTMLElement: class {},
    Element: class {},
    Node: class {},
    CSS: { escape: (s: string) => s },
    innerWidth: 1024,
    innerHeight: 700,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
    IS_REACT_ACT_ENVIRONMENT: true,
    ...extraGlobals,
  });

  const { createRoot } = await import("./support/editor-client");
  const root = createRoot(body);
  const all = (tag: string) =>
    Array.from(body.getElementsByTagName(tag)) as HTMLElement[];
  return {
    doc,
    body,
    win,
    all,
    show: (view: ReactElement) => act(() => root.render(view)),
    click: (el: Element) => act(() => emit("click", el)),
    close: () => act(() => root.unmount()),
  };
}

function makeCodeConnectLibrary(): ComponentLibrary {
  const rootNode = createNode("button");
  rootNode.id = "tpl-btn-root";
  rootNode.templateKey = "btn-root";
  rootNode.name = "PrimaryButton";
  rootNode.text = "提交";

  return {
    format: "forma/library",
    version: 1,
    id: "acme-code-connect-ui",
    name: "Acme UI",
    description: "Synced from React codebase",
    revision: 1,
    source: {
      name: "Code Connect",
      license: "MIT",
    },
    components: [
      {
        id: "primary-button",
        name: "PrimaryButton",
        category: "Actions",
        description: "Primary CTA button",
        codeConnect: {
          framework: "react",
          sourcePath: "src/components/Button.tsx",
          importPath: "@acme/ui/button",
          exportName: "PrimaryButton",
          storyTitle: "Components/Button",
          propsMap: {
            variant: {
              propName: "variant",
              kind: "variant",
              values: ["primary", "secondary"],
              defaultValue: "primary",
            },
            disabled: {
              propName: "disabled",
              kind: "boolean",
              defaultValue: false,
            },
          },
          snippetTemplate:
            '<PrimaryButton variant="primary">\n  提交\n</PrimaryButton>',
        },
        variants: [
          {
            id: "default",
            name: "Default",
            properties: { variant: "primary" },
            nodes: [rootNode],
          },
        ],
      },
    ],
  };
}

function makeEditorFixture(
  nodes: DesignNode[],
  selectionIds: string[],
  libraries?: DesignDocument["libraries"],
) {
  const starter = createStarter();
  const doc: DesignDocument = {
    ...starter,
    nodes,
    ...(libraries ? { libraries } : {}),
  };
  const historyRef = { current: { present: doc } };
  const previewRef = { current: null as DesignDocument | null };

  function apply(ops: Parameters<EditorController["apply"]>[0]) {
    historyRef.current.present = commitEditorOperations(
      historyRef.current.present,
      ops,
      historyRef.current.present.revision,
    );
    previewRef.current = null;
  }

  const selected = selectionIds.flatMap((id) => {
    const found = doc.nodes.find((n) => n.id === id);
    return found ? [found] : [];
  });

  const editor = {
    doc,
    committed: doc,
    historyRef,
    previewRef,
    selection: selectionIds,
    selected,
    hasPreview: false,
    error: "",
    api: { current: null },
    actionEligibility: {
      doc,
      selection: selectionIds,
      canUndo: false,
      canRedo: false,
      canPasteStyle: false,
      hasSmartGrid: false,
      componentUnavailable: false,
      hasPreview: false,
    },
    setError: noop,
    setSelection: noop,
    perform: noop,
    attempt: (work: () => void) => work(),
    setPreview: (next: DesignDocument | null) => {
      previewRef.current = next;
    },
    apply,
  } as unknown as EditorController;

  return { editor, historyRef };
}

test("LibraryManagerModal renders Code Connect sync card, opens CodeConnectModal with 0 network calls, and shows Code Connect badge", async (t) => {
  let fetchCount = 0;
  const ui = await mountDom(t, {
    fetch: async () => {
      fetchCount++;
      return new Response("{}", { status: 200 });
    },
  });

  const ccLib = makeCodeConnectLibrary();
  const starterNode = createNode("frame");
  const { editor } = makeEditorFixture([starterNode], [starterNode.id], {
    [ccLib.id]: ccLib,
  });

  await ui.show(
    createElement(LibraryManagerModal, {
      editor,
      enabledIds: [],
      onEnabledChange: noop,
      close: noop,
      onFoundations: noop,
      onImportLibrary: noop,
      onReviewLibrary: noop,
      onSubscriptionsChange: noop,
    }),
  );

  assert.equal(
    fetchCount,
    0,
    "LibraryManagerModal must make 0 network calls on mount",
  );

  const customTab = ui
    .all("button")
    .find((b) => b.getAttribute("id") === "library-tab-custom");
  assert.ok(customTab, "Expected custom libraries tab");
  await ui.click(customTab);
  await act(async () => {
    await Promise.resolve();
  });

  assert.equal(
    fetchCount,
    0,
    "Switching to custom libraries tab must make 0 network calls",
  );

  const ccCardHeading = ui
    .all("h3")
    .find((h) => h.textContent?.includes("从前端代码同步 (Code Connect)"));
  assert.ok(ccCardHeading, "Expected Code Connect quick-grid card heading");

  const ccTriggerBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "打开 Code Connect 代码同步");
  assert.ok(ccTriggerBtn, "Expected Code Connect trigger button");
  assert.equal(ccTriggerBtn.getAttribute("data-tip"), "Code Connect 代码同步");
  assert.ok(ccTriggerBtn.getAttribute("data-tip-desc"));
  assert.ok(ccTriggerBtn.getAttribute("data-tip-side"));

  const ccBadge = ui
    .all("span")
    .find((s) => s.textContent?.trim() === "Code Connect · 1");
  assert.ok(ccBadge, "Expected Code Connect · 1 badge on installed library");

  await ui.click(ccTriggerBtn);
  assert.equal(
    fetchCount,
    0,
    "Opening CodeConnectModal must make 0 network calls",
  );

  const ccDialog = ui
    .all("div")
    .find(
      (d) =>
        d.getAttribute("role") === "dialog" &&
        d.getAttribute("aria-labelledby") === "code-connect-modal-title",
    );
  assert.ok(ccDialog, "Expected CodeConnectModal dialog to open on click");

  await ui.close();
});

test("DevModePanel renders Code Connect 源码映射 section with import, sourcePath, props, and snippet copy", async (t) => {
  const copiedTexts: string[] = [];
  const ui = await mountDom(t, {
    navigator: {
      clipboard: {
        writeText: async (text: string) => {
          copiedTexts.push(text);
        },
      },
    },
  });

  const ccLib = makeCodeConnectLibrary();
  const instanceNode: DesignNode = {
    ...createNode("button"),
    name: "PrimaryButton",
    text: "提交",
    instance: {
      libraryId: ccLib.id,
      componentId: "primary-button",
      variantId: "default",
    },
  };
  const doc: DesignDocument = {
    ...createStarter(),
    nodes: [instanceNode],
    libraries: {
      [ccLib.id]: ccLib,
    },
  };

  await ui.show(
    createElement(DevModePanel, {
      document: doc,
      selectedIds: [instanceNode.id],
      onSelectNode: noop,
      onUpdateNode: noop,
      onOpenFullCode: noop,
      onExportReact: noop,
    }),
  );

  const sections = ui.all("section");
  const ccIdx = sections.findIndex(
    (s) => s.getAttribute("aria-label") === "Code Connect 源码映射",
  );
  const snippetsIdx = sections.findIndex(
    (s) => s.getAttribute("aria-label") === "代码片段",
  );
  assert.ok(ccIdx >= 0, "Expected Code Connect 源码映射 section");
  assert.ok(
    snippetsIdx > ccIdx,
    "Code Connect section must appear above 代码片段",
  );

  const ccSectionText = sections[ccIdx].textContent ?? "";
  assert.ok(ccSectionText.includes("React"), "Expected React framework badge");
  assert.ok(
    ccSectionText.includes('import { PrimaryButton } from "@acme/ui/button";'),
    "Expected formatted import statement",
  );
  assert.ok(
    ccSectionText.includes("src/components/Button.tsx"),
    "Expected sourcePath",
  );
  assert.ok(ccSectionText.includes("Components/Button"), "Expected storyTitle");
  assert.ok(
    ccSectionText.includes("variant · variant"),
    "Expected variant prop pill",
  );
  assert.ok(
    ccSectionText.includes("disabled · boolean"),
    "Expected boolean prop pill",
  );
  assert.ok(
    ccSectionText.includes('<PrimaryButton variant="primary">'),
    "Expected snippetTemplate block",
  );

  const copyImportBtn = ui
    .all("button")
    .find(
      (b) => b.getAttribute("aria-label") === "复制 Code Connect Import 语句",
    );
  assert.ok(copyImportBtn, "Expected copy import button");
  await ui.click(copyImportBtn);

  const copySnippetBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "复制 Code Connect 调用示例");
  assert.ok(copySnippetBtn, "Expected copy snippet button");
  await ui.click(copySnippetBtn);

  await act(async () => {
    await Promise.resolve();
  });

  assert.deepEqual(copiedTexts, [
    'import { PrimaryButton } from "@acme/ui/button";',
    '<PrimaryButton variant="primary">\n  提交\n</PrimaryButton>',
  ]);

  // Plain node without instance/codeConnect must not render the section
  const plainNode = createNode("rectangle");
  await ui.show(
    createElement(DevModePanel, {
      document: { ...doc, nodes: [plainNode] },
      selectedIds: [plainNode.id],
      onSelectNode: noop,
      onUpdateNode: noop,
      onOpenFullCode: noop,
      onExportReact: noop,
    }),
  );
  assert.equal(
    ui
      .all("section")
      .some((s) => s.getAttribute("aria-label") === "Code Connect 源码映射"),
    false,
    "Non-instance node must not render Code Connect 源码映射",
  );

  await ui.close();
});

test("ContextMenu exposes Touch Edit and Sketch Reconstruct on single selection and fires callbacks", async (t) => {
  const ui = await mountDom(t);
  const targetNode = createNode("frame");
  targetNode.name = "Hero Card";
  const secondNode = createNode("rectangle");

  let closeCount = 0;
  let sketchOpenCount = 0;
  const pinnedNodes: DesignNode[] = [];

  const { editor } = makeEditorFixture(
    [targetNode, secondNode],
    [targetNode.id],
  );

  await ui.show(
    createElement(ContextMenu, {
      editor,
      position: { x: 120, y: 140 },
      close: () => {
        closeCount++;
      },
      onDropPinAtNode: (node) => {
        pinnedNodes.push(node);
      },
      onOpenSketchReconstruct: () => {
        sketchOpenCount++;
      },
    }),
  );

  const menuSurface = ui
    .all("div")
    .find((d) => d.getAttribute("role") === "menu");
  assert.ok(menuSurface, "Expected ContextMenu role='menu' surface");

  const directMenuButtons = Array.from(menuSurface.children).filter(
    (el) => el.tagName.toLowerCase() === "button",
  );

  const pinBtn = directMenuButtons.find((b) =>
    b.textContent?.includes("钉图钉局部批改 (Touch Edit)"),
  );
  assert.ok(
    pinBtn,
    "Expected Touch Edit button as direct child of .action-menu for arrow-key navigation",
  );
  assert.equal(pinBtn.getAttribute("role"), "menuitem");

  const sketchBtn = directMenuButtons.find((b) =>
    b.textContent?.includes("截图 / 草图逆向重构…"),
  );
  assert.ok(
    sketchBtn,
    "Expected Sketch Reconstruct button as direct child of .action-menu for arrow-key navigation",
  );
  assert.equal(sketchBtn.getAttribute("role"), "menuitem");

  await ui.click(pinBtn);
  assert.equal(closeCount, 1);
  assert.equal(pinnedNodes.length, 1);
  assert.equal(pinnedNodes[0].id, targetNode.id);

  await ui.click(sketchBtn);
  assert.equal(closeCount, 2);
  assert.equal(sketchOpenCount, 1);

  // Multi-selection must hide single-node Wave B items
  const { editor: multiEditor } = makeEditorFixture(
    [targetNode, secondNode],
    [targetNode.id, secondNode.id],
  );
  await ui.show(
    createElement(ContextMenu, {
      editor: multiEditor,
      position: { x: 120, y: 140 },
      close: noop,
      onDropPinAtNode: noop,
      onOpenSketchReconstruct: noop,
    }),
  );

  assert.equal(
    ui
      .all("button")
      .some((b) => b.textContent?.includes("钉图钉局部批改 (Touch Edit)")),
    false,
    "Multi-selection must not show Touch Edit menu item",
  );
  assert.equal(
    ui
      .all("button")
      .some((b) => b.textContent?.includes("截图 / 草图逆向重构…")),
    false,
    "Multi-selection must not show Sketch Reconstruct menu item",
  );

  await ui.close();
});

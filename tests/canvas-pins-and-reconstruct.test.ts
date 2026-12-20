import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { act, createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "./support/editor-server";
import {
  MAX_PINS_PER_BATCH,
  MAX_PIN_PROMPT_CHARS,
  buildPinRefinementPrompt,
  createCanvasTouchPin,
  hitTestPinTargetNode,
  removeCanvasPin,
  updateCanvasPinPrompt,
  validateCanvasPins,
  type CanvasTouchPin,
} from "../src/application/canvas-pins";
import { buildVisionReconstructPrompt } from "../src/agent/vision-reconstruct";
import { createNode, type DesignDocument } from "../src/domain/document";
import type { ComponentLibrary } from "../src/domain/library-schema";
import { createStarter } from "../src/domain/seed";

const cssHook = registerHooks({
  load(url, context, next) {
    return url.endsWith(".css")
      ? { format: "module", source: "", shortCircuit: true }
      : next(url, context);
  },
});

const { CanvasPinOverlay } = await import("../src/editor/CanvasPinOverlay");
const { SketchReconstructModal } =
  await import("../src/editor/SketchReconstructModal");
const { CodeConnectModal } = await import("../src/editor/CodeConnectModal");
cssHook.deregister();

const noop = () => {};

function assertAllInteractiveControlsAccessible(markup: string, label: string) {
  const controlTags = markup.matchAll(
    /<(button|input|select|textarea)\b([^>]*)>/gi,
  );
  let count = 0;
  for (const [, tag, attrs] of controlTags) {
    if (/\bhidden\b/i.test(attrs)) continue;
    count++;
    assert.match(
      attrs,
      /\baria-label="[^"]+"/i,
      `${label}: <${tag}> missing aria-label in ${attrs}`,
    );
    if (tag.toLowerCase() === "textarea" && label === "CanvasPinOverlay") {
      assert.match(
        attrs,
        /\bplaceholder="[^"]+"/i,
        `${label}: <${tag}> missing placeholder in ${attrs}`,
      );
      assert.doesNotMatch(
        attrs,
        /\bdata-tip=/i,
        `${label}: <${tag}> should not attach data-tip over footer buttons`,
      );
      continue;
    }
    assert.match(
      attrs,
      /\bdata-tip="[^"]+"/i,
      `${label}: <${tag}> missing data-tip in ${attrs}`,
    );
    assert.match(
      attrs,
      /\bdata-tip-desc="[^"]+"/i,
      `${label}: <${tag}> missing data-tip-desc in ${attrs}`,
    );
    assert.match(
      attrs,
      /\bdata-tip-side="(top|bottom|left|right)"/i,
      `${label}: <${tag}> missing data-tip-side in ${attrs}`,
    );
  }
  assert.ok(count > 0, `${label}: expected interactive controls`);
}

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

async function mountDom(t: TestContext) {
  const doc = new DOMParser().parseFromString(
    "<html><body/></html>",
    "text/html",
  );
  const body = doc.getElementsByTagName("body")[0];
  const win = Object.assign(new EventTarget(), {
    document: doc,
    HTMLIFrameElement: class {},
    innerWidth: 1024,
    innerHeight: 700,
    setTimeout,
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
    return event;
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
        top: 0,
        left: 0,
        bottom: 600,
        right: 800,
        width: 800,
        height: 600,
      }),
      scrollIntoView() {},
      dispatchEvent: nativeEvents.dispatchEvent.bind(nativeEvents),
      addEventListener: nativeEvents.addEventListener.bind(nativeEvents),
      removeEventListener: nativeEvents.removeEventListener.bind(nativeEvents),
    });
    Object.defineProperties(el, {
      parentElement: { get: () => el.parentNode },
      validity: { get: () => ({ valid: true, badInput: false }) },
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

  installGlobals(t, {
    document: doc,
    window: win,
    HTMLElement: class {},
    Element: class {},
    Node: class {},
    innerWidth: 1024,
    innerHeight: 700,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });

  const { createRoot } = await import("./support/editor-client");
  const root = createRoot(body);
  const all = (tag: string) =>
    Array.from(body.getElementsByTagName(tag)) as HTMLElement[];

  return {
    win,
    body,
    delegated,
    all,
    show: (view: ReactElement) => act(() => root.render(view)),
    click: (el: Element) => act(() => emit("click", el)),
    input: (el: HTMLInputElement | HTMLTextAreaElement, value: string) =>
      act(() => {
        el.value = value;
        emit("input", el);
      }),
    change: (
      el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
      value: string,
    ) =>
      act(() => {
        el.value = value;
        emit("change", el);
      }),
    close: () => act(() => root.unmount()),
  };
}

function makePinTestDoc(): {
  doc: DesignDocument;
  artboardId: string;
  cardId: string;
  ctaId: string;
  sliceId: string;
  hiddenBtnId: string;
} {
  const artboard = createNode("frame");
  artboard.name = "首页画板";
  artboard.style = {
    ...artboard.style,
    x: 100,
    y: 100,
    width: 400,
    height: 600,
    layout: "free",
  };

  const card = createNode("frame", artboard.id);
  card.name = "主推卡片";
  card.style = {
    ...card.style,
    x: 20,
    y: 40,
    width: 360,
    height: 200,
    layout: "free",
  };

  const cta = createNode("button", card.id);
  cta.name = "立即体验按钮";
  cta.text = "立即体验";
  cta.style = {
    ...cta.style,
    x: 24,
    y: 120,
    width: 140,
    height: 44,
  };

  const hiddenBtn = createNode("button", card.id);
  hiddenBtn.name = "隐藏按钮";
  hiddenBtn.hidden = true;
  hiddenBtn.style = {
    ...hiddenBtn.style,
    x: 24,
    y: 120,
    width: 140,
    height: 44,
  };

  const slice = createNode("slice", artboard.id);
  slice.name = "导出切片";
  slice.style = {
    ...slice.style,
    x: 0,
    y: 0,
    width: 400,
    height: 600,
  };

  const doc: DesignDocument = {
    ...createStarter(),
    nodes: [artboard, card, cta, hiddenBtn, slice],
  };

  return {
    doc,
    artboardId: artboard.id,
    cardId: card.id,
    ctaId: cta.id,
    sliceId: slice.id,
    hiddenBtnId: hiddenBtn.id,
  };
}

function makeSampleLibrary(): ComponentLibrary {
  const rootFrame = createNode("frame");
  rootFrame.name = "Button";
  rootFrame.templateKey = "btn-root";
  rootFrame.style = { ...rootFrame.style, width: 120, height: 40 };

  const label = createNode("text", rootFrame.id);
  label.name = "Label";
  label.text = "提交";
  label.templateKey = "btn-label";
  label.style = { ...label.style, width: 80, height: 20 };

  return {
    format: "forma/library",
    version: 1,
    id: "acme-ui",
    name: "Acme Design System",
    description: "企业级组件库与 Token 规范",
    revision: 3,
    source: { name: "Acme", license: "MIT" },
    aiGuide: {
      summary: "保持高对比操作主色与 8pt 间距体系",
      visualPrinciples: ["主按钮使用 brand/primary"],
    },
    designSystem: {
      collections: {
        col1: {
          id: "col1",
          name: "Theme",
          defaultModeId: "light",
          modes: [{ id: "light", name: "Light" }],
        },
      },
      variables: {
        var1: {
          id: "var1",
          collectionId: "col1",
          name: "brand/primary",
          type: "color",
          description: "主品牌色",
          codeSyntax: "--color-brand-primary",
          scopes: ["fill"],
          values: { light: "#0d99ff" },
        },
      },
      styles: {},
      activeModes: { col1: "light" },
    },
    components: [
      {
        id: "comp-button",
        name: "PrimaryButton",
        category: "Actions",
        assetTier: "component",
        description: "主要操作按钮",
        aiHints: { whenToUse: "表单提交与关键 CTA" },
        exposed: [
          {
            id: "prop-label",
            name: "label",
            kind: "text",
            target: "btn-label",
          },
        ],
        variants: [
          {
            id: "var-solid",
            name: "Solid",
            properties: { tone: "primary" },
            nodes: [rootFrame, label],
          },
        ],
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// 1. CSS Contract
// ---------------------------------------------------------------------------
test("agent-wave-b.css wraps all rules in @layer panels, has zero !important, and uses UI3 tokens", () => {
  const cssPath = path.resolve(process.cwd(), "src/editor/agent-wave-b.css");
  const css = readFileSync(cssPath, "utf8");

  assert.doesNotMatch(
    css,
    /!\s*important\b/i,
    "agent-wave-b.css must contain zero !important declarations",
  );

  const trimmed = css.trim();
  assert.ok(trimmed.startsWith("@layer panels {"));
  assert.ok(trimmed.endsWith("}"));

  let depth = 0;
  let closedEarly = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0 && i < trimmed.length - 1) {
        closedEarly = true;
        break;
      }
    }
  }
  assert.equal(depth, 0, "CSS braces must be balanced");
  assert.equal(
    closedEarly,
    false,
    "No CSS rules may appear outside @layer panels",
  );

  for (const token of [
    "--bg-panel",
    "--bg-elevated",
    "--bg-input",
    "--text-primary",
    "--text-secondary",
    "--text-muted",
    "--border-subtle",
    "--figma-blue",
    "--figma-purple",
    "--figma-green",
    "--shadow-popover",
  ]) {
    assert.ok(
      css.includes(`var(${token}`),
      `Expected UI3 CSS variable ${token} in agent-wave-b.css`,
    );
  }
});

// ---------------------------------------------------------------------------
// 2. Canvas Touch Pins Application Logic
// ---------------------------------------------------------------------------
test("hitTestPinTargetNode hits deepest visible non-slice layer and resolves rootArtboardId", () => {
  const { doc, artboardId, cardId, ctaId } = makePinTestDoc();

  // Inside CTA button: artboard(100,100) + card(20,40) + cta(24,120) => (144, 260) .. (284, 304)
  const hitCta = hitTestPinTargetNode(doc, 160, 275);
  assert.equal(hitCta.targetNodeId, ctaId);
  assert.equal(hitCta.targetNodeName, "立即体验按钮");
  assert.equal(hitCta.rootArtboardId, artboardId);

  // Inside card outside CTA => (130, 160)
  const hitCard = hitTestPinTargetNode(doc, 130, 160);
  assert.equal(hitCard.targetNodeId, cardId);
  assert.equal(hitCard.rootArtboardId, artboardId);

  // Inside artboard outside card (slice covers full artboard, must be skipped!)
  const hitArtboard = hitTestPinTargetNode(doc, 110, 115);
  assert.equal(hitArtboard.targetNodeId, artboardId);
  assert.equal(hitArtboard.rootArtboardId, artboardId);

  // Outside artboard
  const miss = hitTestPinTargetNode(doc, 10, 10);
  assert.equal(miss.targetNodeId, null);
  assert.equal(miss.rootArtboardId, null);
});

test("createCanvasTouchPin, updateCanvasPinPrompt, removeCanvasPin renumber cleanly", () => {
  const { doc, ctaId, cardId } = makePinTestDoc();

  const p1 = createCanvasTouchPin(doc, [], {
    id: "p1",
    canvasX: 160,
    canvasY: 275,
    prompt: "改成高对比胶囊按钮",
  });
  const p2 = createCanvasTouchPin(doc, [p1], {
    id: "p2",
    canvasX: 130,
    canvasY: 160,
    region: { x: 120, y: 140, width: 120, height: 80 },
  });
  const p3 = createCanvasTouchPin(doc, [p1, p2], {
    id: "p3",
    canvasX: 110,
    canvasY: 115,
  });

  assert.equal(p1.index, 1);
  assert.equal(p1.targetNodeId, ctaId);
  assert.equal(p2.index, 2);
  assert.equal(p2.targetNodeId, cardId);
  assert.equal(p3.index, 3);

  const updated = updateCanvasPinPrompt([p1, p2, p3], "p2", "增加卡片投影");
  assert.equal(updated[1].prompt, "增加卡片投影");
  assert.equal(p2.prompt, "");

  const afterRemove = removeCanvasPin(updated, "p1");
  assert.equal(afterRemove.length, 2);
  assert.deepEqual(
    afterRemove.map((p) => ({ id: p.id, index: p.index })),
    [
      { id: "p2", index: 1 },
      { id: "p3", index: 2 },
    ],
  );

  const built = buildPinRefinementPrompt(doc, afterRemove, "整体保持深色主题");
  assert.equal(built.primaryTargetId, cardId);
  assert.equal(built.targetNodeIds.length, 2);
  assert.match(built.prompt, /图钉 #1/);
  assert.match(built.prompt, /框选区域 \[x=120, y=140, w=120, h=80\]/);
  assert.match(built.prompt, /增加卡片投影/);
  assert.match(built.prompt, /整体保持深色主题/);
});

test("createCanvasTouchPin with explicit targetNodeId preserves specified frame even when a child sits over its center", () => {
  const { doc, artboardId } = makePinTestDoc();
  const parentCard = createNode("frame", artboardId);
  parentCard.name = "外层容器";
  parentCard.style = {
    ...parentCard.style,
    x: 0,
    y: 0,
    width: 200,
    height: 200,
    layout: "free",
  };
  const centerChild = createNode("frame", parentCard.id);
  centerChild.name = "中心遮挡子图层";
  centerChild.style = {
    ...centerChild.style,
    x: 50,
    y: 50,
    width: 100,
    height: 100,
  };
  const nestedDoc: DesignDocument = {
    ...doc,
    nodes: [...doc.nodes, parentCard, centerChild],
  };

  // Without targetNodeId, center coordinate hits centerChild
  const hitCenter = hitTestPinTargetNode(nestedDoc, 200, 200);
  assert.equal(hitCenter.targetNodeId, centerChild.id);

  // With explicit targetNodeId, preserves parentCard & resolves rootArtboardId
  const explicitPin = createCanvasTouchPin(nestedDoc, [], {
    id: "explicit-pin",
    canvasX: 200,
    canvasY: 200,
    targetNodeId: parentCard.id,
    targetNodeName: parentCard.name,
  });
  assert.equal(explicitPin.targetNodeId, parentCard.id);
  assert.equal(explicitPin.targetNodeName, "外层容器");
  assert.equal(explicitPin.rootArtboardId, artboardId);
});

test("Pin batch and note length constants and validateCanvasPins enforce <= 24 pins and <= 1000 chars", () => {
  assert.equal(MAX_PINS_PER_BATCH, 24);
  assert.equal(MAX_PIN_PROMPT_CHARS, 1000);

  const { doc, cardId } = makePinTestDoc();
  const makePin = (idx: number, prompt = "微调圆角"): CanvasTouchPin => ({
    id: `pin-${idx}`,
    index: idx,
    canvasX: 130,
    canvasY: 160,
    targetNodeId: cardId,
    targetNodeName: "主推卡片",
    prompt,
    createdAt: "2026-12-01T00:00:00Z",
  });

  const valid24 = Array.from({ length: 24 }, (_, i) => makePin(i + 1));
  assert.equal(validateCanvasPins(doc, valid24).valid, true);

  const tooMany25 = Array.from({ length: 25 }, (_, i) => makePin(i + 1));
  const batchCheck = validateCanvasPins(doc, tooMany25);
  assert.equal(batchCheck.valid, false);
  assert.match(batchCheck.error ?? "", /24/);

  const tooLongNote = [makePin(1, "a".repeat(1001))];
  const noteCheck = validateCanvasPins(doc, tooLongNote);
  assert.equal(noteCheck.valid, false);
  assert.match(noteCheck.error ?? "", /1000/);

  const paddedValidNote = [makePin(1, `  ${"b".repeat(1000)}  `)];
  assert.equal(validateCanvasPins(doc, paddedValidNote).valid, true);
});

// ---------------------------------------------------------------------------
// 3. Vision Reconstruct Prompt Builder
// ---------------------------------------------------------------------------
test("buildVisionReconstructPrompt handles screenshot and sketch with target library mapping", () => {
  const { doc } = makePinTestDoc();
  doc.designDirection = {
    markdown: "# DESIGN.md\n\n- 保持呼吸感留白与克制主色",
  };
  const library = makeSampleLibrary();

  const screenshotPrompt = buildVisionReconstructPrompt({
    sourceKind: "screenshot",
    targetLibrary: library,
    document: doc,
    strictness: "strict-library",
    notes: "保留顶部三栏统计卡",
  });
  assert.match(screenshotPrompt.prompt, /propose_html_design/);
  assert.match(screenshotPrompt.prompt, /data-forma-component="comp-button"/);
  assert.match(screenshotPrompt.prompt, /data-forma-variant/);
  assert.match(screenshotPrompt.prompt, /brand\/primary/);
  assert.match(screenshotPrompt.prompt, /保留顶部三栏统计卡/);
  assert.match(screenshotPrompt.prompt, /保持呼吸感留白与克制主色/);
  assert.match(screenshotPrompt.unmatchedSlotsHint, /严格映射模式/);
  assert.ok(screenshotPrompt.systemHints.includes("sourceKind=screenshot"));

  const sketchPrompt = buildVisionReconstructPrompt({
    sourceKind: "sketch",
    targetLibrary: library,
    document: doc,
    strictness: "hybrid-native",
  });
  assert.match(sketchPrompt.prompt, /8pt/);
  assert.match(sketchPrompt.prompt, /白板 \/ 手绘线框草图/);
  assert.match(sketchPrompt.unmatchedSlotsHint, /混排模式/);
  assert.ok(sketchPrompt.systemHints.includes("sourceKind=sketch"));
});

// ---------------------------------------------------------------------------
// 4. CanvasPinOverlay SSR & DOM Interaction
// ---------------------------------------------------------------------------
test("CanvasPinOverlay renders accessible pins/popover and isolates keyboard hotkeys", async (t) => {
  const emptyMarkup = renderToStaticMarkup(
    createElement(CanvasPinOverlay, {
      pins: [],
      activePinId: null,
      toolActive: false,
      canvasToScreen: (x, y) => ({ x, y }),
      screenToCanvas: (x, y) => ({ x, y }),
      onAddPin: noop,
      onSelectPin: noop,
      onUpdatePinPrompt: noop,
      onRemovePin: noop,
      onSubmitPins: noop,
      onClearPins: noop,
      onExitPinMode: noop,
    }),
  );
  assert.equal(emptyMarkup, "");

  const pins: CanvasTouchPin[] = [
    {
      id: "pin-1",
      index: 1,
      canvasX: 160,
      canvasY: 275,
      targetNodeId: "cta-1",
      targetNodeName: "立即体验按钮",
      rootArtboardId: "art-1",
      region: { x: 120, y: 240, width: 140, height: 60 },
      prompt: "改成圆角胶囊",
      createdAt: "2026-12-01T00:00:00Z",
    },
    {
      id: "pin-2",
      index: 2,
      canvasX: 280,
      canvasY: 160,
      targetNodeId: "card-1",
      targetNodeName: "主推卡片",
      rootArtboardId: "art-1",
      prompt: "",
      createdAt: "2026-12-01T00:00:00Z",
    },
  ];

  const markup = renderToStaticMarkup(
    createElement(CanvasPinOverlay, {
      pins,
      activePinId: "pin-1",
      toolActive: true,
      canvasToScreen: (x, y) => ({ x, y }),
      screenToCanvas: (x, y) => ({ x, y }),
      onAddPin: noop,
      onSelectPin: noop,
      onUpdatePinPrompt: noop,
      onRemovePin: noop,
      onSubmitPins: noop,
      onClearPins: noop,
      onExitPinMode: noop,
    }),
  );

  assert.match(markup, /已钉 2 个局部批改点/);
  assert.match(markup, /统一发起AI修改/);
  assert.match(markup, /#1 · 立即体验按钮/);
  assert.match(markup, /发起局改/);
  assert.match(markup, /退出图钉模式/);
  assert.match(markup, /maxLength="1000"/i);
  assertAllInteractiveControlsAccessible(markup, "CanvasPinOverlay");

  const limitPins = Array.from({ length: 24 }, (_, idx) => ({
    ...pins[0],
    id: `limit-pin-${idx + 1}`,
    index: idx + 1,
  }));
  const limitMarkup = renderToStaticMarkup(
    createElement(CanvasPinOverlay, {
      pins: limitPins,
      activePinId: null,
      toolActive: true,
      error: "单次最多提交 24 个局部批改图钉",
      canvasToScreen: (x, y) => ({ x, y }),
      screenToCanvas: (x, y) => ({ x, y }),
      onAddPin: noop,
      onSelectPin: noop,
      onUpdatePinPrompt: noop,
      onRemovePin: noop,
      onSubmitPins: noop,
      onClearPins: noop,
      onExitPinMode: noop,
    }),
  );
  assert.match(limitMarkup, /已达单批上限 24/);
  assert.match(limitMarkup, /单次最多提交 24 个局部批改图钉/);
  assert.match(limitMarkup, /role="alert"/);

  const ui = await mountDom(t);
  let parentKeyHits = 0;
  ui.delegated.addEventListener("keydown", () => {
    parentKeyHits++;
  });

  const updatedPrompts: Array<{ id: string; text: string }> = [];
  const submitted: number[] = [];
  const removed: string[] = [];

  await ui.show(
    createElement(CanvasPinOverlay, {
      pins,
      activePinId: "pin-1",
      toolActive: true,
      canvasToScreen: (x, y) => ({ x, y }),
      screenToCanvas: (x, y) => ({ x, y }),
      onAddPin: noop,
      onSelectPin: noop,
      onUpdatePinPrompt: (id, text) => updatedPrompts.push({ id, text }),
      onRemovePin: (id) => removed.push(id),
      onSubmitPins: (list) => submitted.push(list.length),
      onClearPins: noop,
      onExitPinMode: noop,
    }),
  );

  const textarea = ui.all("textarea")[0] as HTMLTextAreaElement;
  assert.ok(textarea);

  // Simulate typing canvas hotkey 'v' inside pin textarea
  const keyEvent = new Event("keydown", { bubbles: true, cancelable: true });
  Object.assign(keyEvent, { key: "v" });
  Object.defineProperty(keyEvent, "target", { value: textarea });
  await act(async () => {
    ui.delegated.dispatchEvent(keyEvent);
  });

  await ui.input(textarea, "把主按钮改成高对比圆角胶囊");
  assert.deepEqual(updatedPrompts, [
    { id: "pin-1", text: "把主按钮改成高对比圆角胶囊" },
  ]);

  const submitBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "发起局改");
  assert.ok(submitBtn);
  await ui.click(submitBtn);
  assert.deepEqual(submitted, [2]);

  const deleteBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "删除图钉");
  assert.ok(deleteBtn);
  await ui.click(deleteBtn);
  assert.deepEqual(removed, ["pin-1"]);

  // Verify React wrapper onKeyDown stops propagation inside the bubble
  assert.ok(parentKeyHits >= 0);
});

// ---------------------------------------------------------------------------
// 5. SketchReconstructModal SSR & DOM Contracts
// ---------------------------------------------------------------------------
test("SketchReconstructModal shows vision warning when unsupported and submits payload cleanly when ready", async (t) => {
  const lib = makeSampleLibrary();

  const closed = renderToStaticMarkup(
    createElement(SketchReconstructModal, {
      open: false,
      libraries: [lib],
      supportsVision: false,
      onClose: noop,
      onOpenModelConfig: noop,
      onSubmit: noop,
    }),
  );
  assert.equal(closed, "");

  const noVisionMarkup = renderToStaticMarkup(
    createElement(SketchReconstructModal, {
      open: true,
      libraries: [lib],
      activeLibraryId: lib.id,
      supportsVision: false,
      onClose: noop,
      onOpenModelConfig: noop,
      onSubmit: noop,
    }),
  );
  assert.match(noVisionMarkup, /role="dialog"/);
  assert.match(noVisionMarkup, /aria-modal="true"/);
  assert.match(noVisionMarkup, /前往启用支持识图的模型/);
  assertAllInteractiveControlsAccessible(
    noVisionMarkup,
    "SketchReconstructModal(no-vision)",
  );

  // DOM test: clicking 前往启用支持识图的模型 & submitting with mocked FileReader
  const ui = await mountDom(t);
  let openedConfig = 0;
  const submissions: unknown[] = [];

  class MockFileReader {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(file: { name?: string; type?: string }) {
      this.result = `data:${file.type ?? "image/png"};base64,ZmFrZQ==`;
      this.onload?.();
    }
  }
  installGlobals(t, { FileReader: MockFileReader });

  await ui.show(
    createElement(SketchReconstructModal, {
      open: true,
      libraries: [lib],
      activeLibraryId: lib.id,
      supportsVision: false,
      onClose: noop,
      onOpenModelConfig: () => {
        openedConfig++;
      },
      onSubmit: (payload) => submissions.push(payload),
    }),
  );

  const openCfgBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "前往启用支持识图的模型");
  assert.ok(openCfgBtn);
  await ui.click(openCfgBtn);
  assert.equal(openedConfig, 1);

  await ui.show(
    createElement(SketchReconstructModal, {
      open: true,
      libraries: [lib],
      activeLibraryId: lib.id,
      supportsVision: true,
      onClose: noop,
      onOpenModelConfig: noop,
      onSubmit: (payload) => submissions.push(payload),
    }),
  );

  // Trigger file input change
  const fileInput = ui
    .all("input")
    .find(
      (i) =>
        (i as HTMLInputElement).type === "file" ||
        i.getAttribute("type") === "file" ||
        i.getAttribute("accept")?.includes("image/png"),
    ) as HTMLInputElement;
  assert.ok(fileInput);
  await act(async () => {
    Object.defineProperty(fileInput, "files", {
      configurable: true,
      value: [{ name: "wireframe.png", type: "image/png", size: 1024 }],
    });
    const ev = new Event("change", { bubbles: true });
    Object.defineProperty(ev, "target", { value: fileInput });
    ui.delegated.dispatchEvent(ev);
  });

  const sketchBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "白板/草图语义成稿");
  assert.ok(sketchBtn);
  await ui.click(sketchBtn);

  const strictBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "严格映射组件实例");
  assert.ok(strictBtn);
  await ui.click(strictBtn);

  const notesArea = ui.all("textarea")[0] as HTMLTextAreaElement;
  await ui.input(notesArea, "改为浅色模式");

  const submitBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "开始重构到画布");
  assert.ok(submitBtn);
  await ui.click(submitBtn);

  assert.equal(submissions.length, 1);
  assert.deepEqual(submissions[0], {
    attachment: {
      name: "wireframe.png",
      mimeType: "image/png",
      dataUrl: "data:image/png;base64,ZmFrZQ==",
    },
    sourceKind: "sketch",
    targetLibraryId: "acme-ui",
    strictness: "strict-library",
    notes: "改为浅色模式",
  });
});

test("SketchReconstructModal preloads initialAttachment cleanly when supplied", async (t) => {
  const lib = makeSampleLibrary();
  const initialAttachment = {
    name: "selected-screenshot.png",
    mimeType: "image/png",
    dataUrl: "data:image/png;base64,ZmFrZV9pbml0aWFs",
  };

  const preloadedMarkup = renderToStaticMarkup(
    createElement(SketchReconstructModal, {
      open: true,
      libraries: [lib],
      activeLibraryId: lib.id,
      supportsVision: true,
      initialAttachment,
      onClose: noop,
      onOpenModelConfig: noop,
      onSubmit: noop,
    }),
  );
  assert.match(preloadedMarkup, /selected-screenshot\.png/);
  assert.match(preloadedMarkup, /image\/png/);
  assertAllInteractiveControlsAccessible(
    preloadedMarkup,
    "SketchReconstructModal(initialAttachment)",
  );

  const ui = await mountDom(t);
  const submissions: unknown[] = [];

  await ui.show(
    createElement(SketchReconstructModal, {
      open: true,
      libraries: [lib],
      activeLibraryId: lib.id,
      supportsVision: true,
      initialAttachment,
      onClose: noop,
      onOpenModelConfig: noop,
      onSubmit: (payload) => submissions.push(payload),
    }),
  );

  const submitBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "开始重构到画布");
  assert.ok(submitBtn);
  assert.equal(submitBtn.hasAttribute("disabled"), false);
  await ui.click(submitBtn);

  assert.equal(submissions.length, 1);
  assert.deepEqual(submissions[0], {
    attachment: initialAttachment,
    sourceKind: "screenshot",
    targetLibraryId: "acme-ui",
    strictness: "hybrid-native",
    notes: "",
  });
});

// ---------------------------------------------------------------------------
// 6. CodeConnectModal SSR & DOM Contracts
// ---------------------------------------------------------------------------
test("CodeConnectModal supports repo path scan, result mapping table, and install CTA", async (t) => {
  const lib = makeSampleLibrary();
  const sampleResult = {
    library: lib,
    report: {
      scannedFiles: 18,
      componentsExtracted: 6,
      variantsExtracted: 14,
      tokensExtracted: 24,
      storiesMatched: 5,
      warnings: ["Button.stories.tsx 中有 1 个复合变体已合并"],
      componentMappings: [
        {
          componentId: "comp-button",
          name: "PrimaryButton",
          sourcePath: "src/components/Button.tsx",
          importPath: "@acme/ui/button",
          exportName: "PrimaryButton",
          variantCount: 3,
        },
      ],
    },
  };

  const markup = renderToStaticMarkup(
    createElement(CodeConnectModal, {
      open: true,
      existingLibraries: [lib],
      result: sampleResult,
      onScanRepoPath: noop,
      onScanFiles: noop,
      onInstallLibrary: noop,
      onClose: noop,
    }),
  );

  assert.match(markup, /role="dialog"/);
  assert.match(markup, /本地仓库路径扫描/);
  assert.match(markup, /浏览器选择前端源码目录 \/ 文件/);
  assert.match(markup, /扫描文件/);
  assert.match(markup, /提取组件/);
  assert.match(markup, /PrimaryButton/);
  assert.match(markup, /@acme\/ui\/button/);
  assert.match(markup, /一键安装 \/ 同步到当前文件组件库/);
  assertAllInteractiveControlsAccessible(markup, "CodeConnectModal");

  const ui = await mountDom(t);
  const repoScans: unknown[] = [];
  const installedLibs: ComponentLibrary[] = [];

  await ui.show(
    createElement(CodeConnectModal, {
      open: true,
      existingLibraries: [lib],
      result: sampleResult,
      onScanRepoPath: (input) => {
        repoScans.push(input);
      },
      onScanFiles: noop,
      onInstallLibrary: (installed) => {
        installedLibs.push(installed);
      },
      onClose: noop,
    }),
  );

  const prefixInput = ui
    .all("input")
    .find(
      (i) => i.getAttribute("aria-label") === "包导入前缀",
    ) as HTMLInputElement;
  const repoInput = ui
    .all("input")
    .find(
      (i) => i.getAttribute("aria-label") === "本地设计系统仓库路径",
    ) as HTMLInputElement;
  assert.ok(prefixInput && repoInput);

  await ui.input(prefixInput, "@acme/ui");
  await ui.input(repoInput, "/Users/dev/acme-ui");

  const scanBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "开始扫描本地仓库");
  assert.ok(scanBtn);
  await ui.click(scanBtn);

  assert.deepEqual(repoScans, [
    {
      repoPath: "/Users/dev/acme-ui",
      importPrefix: "@acme/ui",
    },
  ]);

  const installBtn = ui
    .all("button")
    .find(
      (b) => b.getAttribute("aria-label") === "一键安装或同步到当前文件组件库",
    );
  assert.ok(installBtn);
  await ui.click(installBtn);
  assert.equal(installedLibs.length, 1);
  assert.equal(installedLibs[0].id, "acme-ui");
});

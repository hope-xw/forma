import test from "node:test";
import assert from "node:assert/strict";
import {
  createNode,
  parseDocument,
  type DesignDocument,
} from "../src/domain/document";
import { transact } from "../src/domain/commands";
import { createStarter } from "../src/domain/seed";
import {
  DESIGN_DIRECTION_PRESETS,
  FONT_MOOD_FAMILIES,
  extractDesignDirectionFromDocument,
  summarizeDesignDirectionForPrompt,
  type DesignDirectionSpec,
} from "../src/domain/design-direction";
import { resolveNode } from "../src/domain/design-system";
import { validateInstanceStructure } from "../src/domain/library";
import type { ComponentLibrary } from "../src/domain/library-schema";
import { commit, travel } from "../src/application/history";
import {
  DEFAULT_STYLE_SLIDER_VALUES,
  captureStyleBaseline,
  computeStyleSliderOperations,
} from "../src/application/style-sliders";
import {
  EXPLORATION_DIRECTIONS,
  buildExplorationAdoptionOperations,
  buildExplorationSystemDirective,
  layoutExplorationArtboards,
} from "../src/agent/exploration";
import {
  buildDesignContextPayload,
  buildDesignSystemPrompt,
  buildToolModeSystemPrompt,
  type DesignChatContext,
} from "../src/agent/context-builder";
import type { ModelCapabilities } from "../src/agent/capabilities";

const DEFAULT_CAPABILITIES: ModelCapabilities = {
  protocol: "openai-chat",
  structuredOutput: "json_schema",
  supportsVision: false,
  supportsStreaming: true,
  supportsTools: true,
  isReasoning: false,
  maxContextTokens: 128_000,
  maxOutputTokens: 16_384,
  temperatureMode: "normal",
  tokenLimitParam: "max_tokens",
};

function makeDocumentWithSystemAndInstance(): {
  doc: DesignDocument;
  instanceRootId: string;
  internalTextId: string;
  internalBoxId: string;
  standaloneCardId: string;
  headingId: string;
  bodyId: string;
  pillId: string;
  transparentId: string;
} {
  const base = createStarter();
  const rootFrame = base.nodes[0];
  const heading = base.nodes[1]; // fontSize 36
  const body = base.nodes[2]; // fontSize 16

  const pill = createNode("button", rootFrame.id);
  pill.name = "胶囊标签";
  pill.text = "Beta";
  pill.style = {
    ...pill.style,
    radius: 999,
    fontSize: 12,
    fill: "#0d99ff",
    color: "#ffffff",
  };

  const transparent = createNode("frame", rootFrame.id);
  transparent.name = "透明包裹容器";
  transparent.style = {
    ...transparent.style,
    layout: "row",
    fill: "#ff0000",
    fillOpacity: 0,
    padding: 12,
    gap: 8,
  };

  const cardRootTemplate = createNode("frame");
  cardRootTemplate.id = "tpl-card-root";
  cardRootTemplate.templateKey = "card-root";
  cardRootTemplate.name = "组件卡片";
  cardRootTemplate.style = {
    ...cardRootTemplate.style,
    width: 280,
    height: 120,
    layout: "column",
    padding: 16,
    gap: 8,
    radius: 12,
    fill: "#ffffff",
  };

  const cardTitleTemplate = createNode("text", cardRootTemplate.id);
  cardTitleTemplate.id = "tpl-card-title";
  cardTitleTemplate.templateKey = "card-title";
  cardTitleTemplate.name = "卡片标题";
  cardTitleTemplate.text = "默认标题";
  cardTitleTemplate.style = {
    ...cardTitleTemplate.style,
    width: 248,
    height: 28,
    fontSize: 18,
    color: "#1e293b",
  };
  cardTitleTemplate.variableBindings = { color: "var-ink" };

  const cardBadgeTemplate = createNode("rectangle", cardRootTemplate.id);
  cardBadgeTemplate.id = "tpl-card-badge";
  cardBadgeTemplate.templateKey = "card-badge";
  cardBadgeTemplate.name = "状态块";
  cardBadgeTemplate.style = {
    ...cardBadgeTemplate.style,
    width: 80,
    height: 24,
    radius: 6,
    fill: "#635bff",
  };
  cardBadgeTemplate.variableBindings = {
    fill: "var-primary",
    radius: "var-radius",
  };

  const library: ComponentLibrary = {
    format: "forma/library",
    version: 1,
    id: "lib-test",
    name: "Test UI Kit",
    description: "Test library",
    revision: 1,
    source: { name: "Test", license: "MIT" },
    designSystem: {
      collections: {
        "col-theme": {
          id: "col-theme",
          name: "Theme",
          defaultModeId: "mode-light",
          modes: [{ id: "mode-light", name: "Light" }],
        },
      },
      activeModes: { "col-theme": "mode-light" },
      variables: {
        "var-primary": {
          id: "var-primary",
          collectionId: "col-theme",
          name: "color/primary",
          type: "color",
          description: "",
          codeSyntax: "",
          scopes: ["fill"],
          values: { "mode-light": "#635bff" },
        },
        "var-ink": {
          id: "var-ink",
          collectionId: "col-theme",
          name: "color/ink",
          type: "color",
          description: "",
          codeSyntax: "",
          scopes: ["color"],
          values: { "mode-light": "#1e293b" },
        },
        "var-radius": {
          id: "var-radius",
          collectionId: "col-theme",
          name: "radius/sm",
          type: "number",
          description: "",
          codeSyntax: "",
          scopes: ["radius"],
          values: { "mode-light": 6 },
        },
        "var-space": {
          id: "var-space",
          collectionId: "col-theme",
          name: "spacing/md",
          type: "number",
          description: "",
          codeSyntax: "",
          scopes: ["padding", "gap"],
          values: { "mode-light": 16 },
        },
      },
      styles: {},
    },
    components: [
      {
        id: "comp-card",
        name: "InfoCard",
        category: "Data",
        description: "Card component",
        variants: [
          {
            id: "var-default",
            name: "Default",
            properties: { tone: "default" },
            nodes: [cardRootTemplate, cardTitleTemplate, cardBadgeTemplate],
          },
        ],
      },
    ],
  };

  let doc = parseDocument({
    ...base,
    nodes: [...base.nodes, pill, transparent],
  });
  doc = transact(doc, {
    baseRevision: doc.revision,
    operations: [
      { type: "putLibrary", library },
      {
        type: "insertComponent",
        libraryId: "lib-test",
        componentId: "comp-card",
        variantId: "var-default",
        parentId: rootFrame.id,
        position: { x: 40, y: 320 },
      },
    ],
  });

  const instanceRoot = doc.nodes.find(
    (n) => n.instance?.componentId === "comp-card",
  )!;
  const internalText = doc.nodes.find(
    (n) => n.parentId === instanceRoot.id && n.templateKey === "card-title",
  )!;
  const internalBox = doc.nodes.find(
    (n) => n.parentId === instanceRoot.id && n.templateKey === "card-badge",
  )!;
  const standaloneCard = base.nodes.find((n) => n.name === "内容卡片")!;

  return {
    doc,
    instanceRootId: instanceRoot.id,
    internalTextId: internalText.id,
    internalBoxId: internalBox.id,
    standaloneCardId: standaloneCard.id,
    headingId: heading.id,
    bodyId: body.id,
    pillId: pill.id,
    transparentId: transparent.id,
  };
}

test("designDirection round-trips through parseDocument and setDesignDirection is undoable", () => {
  const starter = createStarter();
  assert.equal(starter.designDirection, undefined);
  assert.deepEqual(parseDocument(JSON.parse(JSON.stringify(starter))), starter);

  const preset = DESIGN_DIRECTION_PRESETS[0];
  const direction: DesignDirectionSpec = {
    markdown: preset.markdown,
    presetId: preset.id,
    styleTokens: { ...preset.styleTokens },
    updatedAt: "2026-12-01T00:00:00.000Z",
  };

  const withDir = transact(starter, {
    baseRevision: starter.revision,
    operations: [{ type: "setDesignDirection", direction }],
  });
  assert.equal(withDir.revision, 1);
  assert.deepEqual(withDir.designDirection, direction);
  assert.deepEqual(parseDocument(JSON.parse(JSON.stringify(withDir))), withDir);

  const cleared = transact(withDir, {
    baseRevision: withDir.revision,
    operations: [{ type: "setDesignDirection", direction: null }],
  });
  assert.equal(cleared.revision, 2);
  assert.equal(cleared.designDirection, undefined);

  const hist1 = commit({ present: starter, past: [], future: [] }, withDir);
  const hist2 = commit(hist1, cleared);
  const undone = travel(hist2, "undo");
  assert.deepEqual(undone.present.designDirection, direction);
  const undoneToStart = travel(undone, "undo");
  assert.equal(undoneToStart.present.designDirection, undefined);
  const redone = travel(undoneToStart, "redo");
  assert.deepEqual(redone.present.designDirection, direction);
});

test("extractDesignDirectionFromDocument synthesizes DESIGN.md from tokens, designSystem, and nodes", () => {
  const { doc } = makeDocumentWithSystemAndInstance();
  const extracted = extractDesignDirectionFromDocument(doc);
  assert.ok(extracted.markdown.includes(doc.name));
  assert.ok(extracted.markdown.includes("#635BFF"));
  assert.ok(extracted.markdown.includes("color/primary"));
  assert.ok(extracted.markdown.includes("spacing/md"));
  assert.equal(extracted.styleTokens?.density, 1);
  assert.equal(extracted.styleTokens?.fontMood, "modern");
  const promptText = summarizeDesignDirectionForPrompt(extracted);
  assert.ok(promptText.includes("DESIGN.md Art Direction"));
  assert.ok(promptText.includes("Active Style Tokens"));
});

test("style sliders are idempotent (1.0 -> 1.4 -> 1.0) and protect component instance structure", () => {
  const {
    doc,
    instanceRootId,
    internalTextId,
    internalBoxId,
    standaloneCardId,
    headingId,
    bodyId,
    pillId,
    transparentId,
  } = makeDocumentWithSystemAndInstance();

  const baseline = captureStyleBaseline(doc);
  const baseCard = doc.nodes.find((n) => n.id === standaloneCardId)!;
  const baseRootFrame = doc.nodes[0];
  const baseInstanceRoot = doc.nodes.find((n) => n.id === instanceRootId)!;
  const baseInternalBox = doc.nodes.find((n) => n.id === internalBoxId)!;
  const baseTransparent = doc.nodes.find((n) => n.id === transparentId)!;

  // Step 1: Move sliders to 1.4x density, 1.5x radius, 1.3x saturation, +60deg hue, editorial mood
  const pushedValues = {
    density: 1.4,
    radiusScale: 1.5,
    saturation: 1.3,
    primaryHueShift: 60,
    fontMood: "editorial" as const,
  };
  const opsPushed = computeStyleSliderOperations(baseline, pushedValues);
  const docPushed = transact(doc, {
    baseRevision: doc.revision,
    operations: opsPushed,
  });

  // Verify non-instance frame spacing & radius scaled
  const pushedRootFrame = docPushed.nodes[0];
  const pushedCard = docPushed.nodes.find((n) => n.id === standaloneCardId)!;
  assert.equal(
    pushedRootFrame.style.padding,
    Math.round(baseRootFrame.style.padding * 1.4),
  );
  assert.equal(
    pushedRootFrame.style.gap,
    Math.round(baseRootFrame.style.gap * 1.4),
  );
  assert.equal(
    pushedCard.style.radius,
    Math.round(baseCard.style.radius * 1.5),
  );
  assert.notEqual(docPushed.tokens.brand.value, doc.tokens.brand.value);

  // Verify pill corner (>= 999) preserved
  const pushedPill = docPushed.nodes.find((n) => n.id === pillId)!;
  assert.equal(pushedPill.style.radius, 999);

  // Verify transparent fill was NOT altered
  const pushedTransparent = docPushed.nodes.find(
    (n) => n.id === transparentId,
  )!;
  assert.equal(pushedTransparent.style.fill, baseTransparent.style.fill);

  // Verify fontMood heading (>= 20px) vs body (< 20px) heuristic
  const pushedHeading = docPushed.nodes.find((n) => n.id === headingId)!;
  const pushedBody = docPushed.nodes.find((n) => n.id === bodyId)!;
  assert.equal(
    pushedHeading.style.fontFamily,
    FONT_MOOD_FAMILIES.editorial.heading,
  );
  assert.equal(pushedBody.style.fontFamily, FONT_MOOD_FAMILIES.editorial.body);

  // Verify component instance structure protection + variable propagation
  const pushedInstanceRoot = docPushed.nodes.find(
    (n) => n.id === instanceRootId,
  )!;
  const pushedInternalBox = docPushed.nodes.find(
    (n) => n.id === internalBoxId,
  )!;
  const pushedInternalText = docPushed.nodes.find(
    (n) => n.id === internalTextId,
  )!;
  assert.equal(
    pushedInstanceRoot.style.padding,
    baseInstanceRoot.style.padding,
  );
  assert.equal(pushedInstanceRoot.style.gap, baseInstanceRoot.style.gap);
  assert.equal(pushedInternalBox.style.width, baseInternalBox.style.width);
  assert.equal(pushedInternalBox.style.radius, baseInternalBox.style.radius);
  assert.deepEqual(
    pushedInternalBox.variableBindings,
    baseInternalBox.variableBindings,
  );
  validateInstanceStructure(docPushed, pushedInstanceRoot);

  // Bound designSystem variables updated and propagated cleanly into instance!
  const resolvedBox = resolveNode(docPushed, pushedInternalBox);
  const resolvedText = resolveNode(docPushed, pushedInternalText);
  assert.equal(resolvedBox.style.radius, 9);
  assert.notEqual(resolvedBox.style.fill, "#635bff");
  assert.ok(resolvedText.style.color.startsWith("#"));

  // Idempotency check 1: applying same pushed values repeatedly never drifts
  const opsPushedAgain = computeStyleSliderOperations(baseline, pushedValues);
  const docPushedAgain = transact(docPushed, {
    baseRevision: docPushed.revision,
    operations: opsPushedAgain,
  });
  assert.equal(docPushedAgain.tokens.brand.value, docPushed.tokens.brand.value);
  assert.equal(
    docPushedAgain.nodes.find((n) => n.id === standaloneCardId)!.style.padding,
    pushedCard.style.padding,
  );

  // Idempotency check 2: returning slider 1.4 -> 1.0 emits no redundant ops from baseline and restores exact baseline values
  const opsRestored = computeStyleSliderOperations(
    baseline,
    DEFAULT_STYLE_SLIDER_VALUES,
  );
  assert.equal(opsRestored.length, 0);
  const docRestored =
    opsRestored.length > 0
      ? transact(doc, {
          baseRevision: doc.revision,
          operations: opsRestored,
        })
      : doc;
  assert.equal(docRestored.tokens.brand.value, doc.tokens.brand.value);
  assert.deepEqual(
    docRestored.designSystem?.variables,
    doc.designSystem?.variables,
  );
  assert.equal(
    docRestored.nodes.find((n) => n.id === standaloneCardId)!.style.padding,
    baseCard.style.padding,
  );
  assert.equal(
    docRestored.nodes.find((n) => n.id === standaloneCardId)!.style.radius,
    baseCard.style.radius,
  );
  assert.equal(
    docRestored.nodes.find((n) => n.id === standaloneCardId)!.style.fill,
    baseCard.style.fill,
  );
});

test("style sliders clamp extreme out-of-range inputs cleanly and pass transact", () => {
  const { doc } = makeDocumentWithSystemAndInstance();
  const baseline = captureStyleBaseline(doc);
  const extremeOps = computeStyleSliderOperations(baseline, {
    density: 99,
    radiusScale: 500,
    saturation: 20,
    primaryHueShift: 720,
    fontMood: "mono",
  });
  const next = transact(doc, {
    baseRevision: doc.revision,
    operations: extremeOps,
  });
  assert.ok(next.nodes[0].style.padding <= 1000);
  assert.ok(next.nodes[0].style.radius <= 10000);
  assert.equal(next.nodes[1].style.fontFamily, FONT_MOOD_FAMILIES.mono.heading);
});

test("sequential slider commits do not compound and reset restores baseline values (20 -> 30 -> 30 -> 20)", () => {
  const base = createStarter();
  const frame = createNode("frame", base.nodes[0].id);
  frame.id = "seq-frame";
  frame.style = {
    ...frame.style,
    layout: "column",
    padding: 20,
    radius: 10,
    gap: 10,
  };
  let doc = parseDocument({ ...base, nodes: [...base.nodes, frame] });

  // Commit 1: density = 1.5
  const values1 = { ...DEFAULT_STYLE_SLIDER_VALUES, density: 1.5 };
  const baseline1 = captureStyleBaseline(doc);
  const ops1 = computeStyleSliderOperations(baseline1, values1);
  doc = transact(doc, {
    baseRevision: doc.revision,
    operations: [
      ...ops1,
      {
        type: "setDesignDirection",
        direction: { markdown: "", styleTokens: values1 },
      },
    ],
  });
  assert.equal(doc.nodes.find((n) => n.id === "seq-frame")!.style.padding, 30);

  // Commit 2: keep density = 1.5 and adjust radiusScale = 1.2 (must NOT compound padding to 45!)
  const values2 = { ...values1, radiusScale: 1.2 };
  const baseline2 = captureStyleBaseline(doc);
  assert.equal(baseline2.initialValues.density, 1.5);
  const ops2 = computeStyleSliderOperations(baseline2, values2);
  doc = transact(doc, {
    baseRevision: doc.revision,
    operations: [
      ...ops2,
      {
        type: "setDesignDirection",
        direction: { markdown: "", styleTokens: values2 },
      },
    ],
  });
  const afterCommit2 = doc.nodes.find((n) => n.id === "seq-frame")!;
  assert.equal(afterCommit2.style.padding, 30);
  assert.equal(afterCommit2.style.radius, 12);

  // Reset to defaults -> restores padding 30 -> 20 and radius 12 -> 10
  const baseline3 = captureStyleBaseline(doc);
  const opsReset = computeStyleSliderOperations(
    baseline3,
    DEFAULT_STYLE_SLIDER_VALUES,
  );
  doc = transact(doc, {
    baseRevision: doc.revision,
    operations: [
      ...opsReset,
      {
        type: "setDesignDirection",
        direction: { markdown: "", styleTokens: DEFAULT_STYLE_SLIDER_VALUES },
      },
    ],
  });
  const afterReset = doc.nodes.find((n) => n.id === "seq-frame")!;
  assert.equal(afterReset.style.padding, 20);
  assert.equal(afterReset.style.radius, 10);
});

test("changing only primaryHueShift on a grid-style-bound frame emits no rowGap patch and creates zero styleOverrides", () => {
  const base = createStarter();
  const gridFrame = createNode("frame", base.nodes[0].id);
  gridFrame.id = "grid-bound-frame";
  gridFrame.style = {
    ...gridFrame.style,
    layout: "grid",
    columns: 2,
    gap: 12,
    rowGap: 16,
    padding: 16,
    fill: "#3b82f6",
  };
  gridFrame.styleBindings = { grid: "style-grid" };

  const doc = parseDocument({
    ...base,
    designSystem: {
      collections: {},
      activeModes: {},
      variables: {},
      styles: {
        "style-grid": {
          id: "style-grid",
          kind: "grid",
          name: "Grid / 2-Col",
          description: "",
          properties: {
            columns: 2,
            gap: 12,
            rowGap: 16,
          },
          bindings: {},
        },
      },
    },
    nodes: [...base.nodes, gridFrame],
  });

  const baseline = captureStyleBaseline(doc);
  const ops = computeStyleSliderOperations(baseline, {
    ...DEFAULT_STYLE_SLIDER_VALUES,
    primaryHueShift: 45,
  });

  for (const op of ops) {
    if (op.type === "update" && op.id === "grid-bound-frame") {
      assert.equal(op.style?.rowGap, undefined);
      assert.equal(op.style?.padding, undefined);
      assert.equal(op.style?.gap, undefined);
      assert.equal(op.style?.radius, undefined);
      assert.equal(op.style?.fontFamily, undefined);
    }
  }

  const next = transact(doc, {
    baseRevision: doc.revision,
    operations: ops,
  });
  const updatedFrame = next.nodes.find((n) => n.id === "grid-bound-frame")!;
  assert.equal(updatedFrame.styleOverrides?.length ?? 0, 0);
  assert.notEqual(updatedFrame.style.fill, "#3b82f6");
});

test("exploration layout and atomic adoption operations keep chosen or all directions cleanly", () => {
  assert.equal(EXPLORATION_DIRECTIONS.length, 3);
  const directive = buildExplorationSystemDirective(
    "设计一个咖啡点单页",
    "Forma Mobile",
  );
  assert.ok(directive.includes("explore-a"));
  assert.ok(directive.includes("explore-b"));
  assert.ok(directive.includes("explore-c"));
  assert.ok(directive.includes("Forma Mobile"));

  const base = createStarter();
  const existingMaxRight = Math.max(
    ...base.nodes
      .filter((n) => n.parentId === null)
      .map((n) => n.style.x + n.style.width),
  );

  const candA = createNode("frame");
  candA.id = "cand-a";
  candA.name = "方案 A · 极简留白";
  candA.style = { ...candA.style, width: 390, height: 844 };

  const candB = createNode("frame");
  candB.id = "cand-b";
  candB.name = "方案 B · 高密专业";
  candB.style = { ...candB.style, width: 390, height: 844 };
  const candBChild = createNode("text", candB.id);
  candBChild.id = "cand-b-child";

  const candC = createNode("frame");
  candC.id = "cand-c";
  candC.name = "方案 C · 品牌张力";
  candC.style = { ...candC.style, width: 390, height: 844 };

  const laidOut = layoutExplorationArtboards(base, [candA, candB, candC], 96);
  assert.equal(laidOut[0].style.x, existingMaxRight + 96);
  assert.equal(laidOut[1].style.x, laidOut[0].style.x + 390 + 96);
  assert.equal(laidOut[2].style.x, laidOut[1].style.x + 390 + 96);

  const withCandidates = parseDocument({
    ...base,
    nodes: [...base.nodes, ...laidOut, candBChild],
  });

  // Keep all
  const keepAllOps = buildExplorationAdoptionOperations(
    withCandidates,
    ["cand-a", "cand-b", "cand-c"],
    "all",
  );
  const keptAll = transact(withCandidates, {
    baseRevision: withCandidates.revision,
    operations: keepAllOps,
  });
  assert.ok(keptAll.nodes.some((n) => n.id === "cand-a"));
  assert.ok(keptAll.nodes.some((n) => n.id === "cand-b"));
  assert.ok(keptAll.nodes.some((n) => n.id === "cand-c"));

  // Adopt B only -> removes A and C, moves B to A's anchor x
  const adoptBOps = buildExplorationAdoptionOperations(
    withCandidates,
    ["cand-a", "cand-b", "cand-c"],
    "cand-b",
  );
  const adoptedB = transact(withCandidates, {
    baseRevision: withCandidates.revision,
    operations: adoptBOps,
  });
  assert.ok(!adoptedB.nodes.some((n) => n.id === "cand-a"));
  assert.ok(!adoptedB.nodes.some((n) => n.id === "cand-c"));
  const keptB = adoptedB.nodes.find((n) => n.id === "cand-b")!;
  assert.equal(keptB.style.x, laidOut[0].style.x);
  assert.ok(adoptedB.nodes.some((n) => n.id === "cand-b-child"));
});

test("context-builder injects DESIGN.md, explorationCount=3, and pinContext cleanly", () => {
  const doc = createStarter();
  const preset = DESIGN_DIRECTION_PRESETS[2];
  doc.designDirection = {
    markdown: preset.markdown,
    presetId: preset.id,
    styleTokens: { ...preset.styleTokens },
  };

  const ctxExplore: DesignChatContext = {
    prompt: "生成 SaaS 数据总览页",
    document: doc,
    selection: null,
    explorationCount: 3,
  };

  const htmlPrompt = buildToolModeSystemPrompt(
    ctxExplore,
    DEFAULT_CAPABILITIES,
  );
  assert.ok(htmlPrompt.includes("Editorial Warm"));
  assert.ok(htmlPrompt.includes("explore-a"));
  assert.ok(htmlPrompt.includes("explore-c"));

  const blueprintPrompt = buildDesignSystemPrompt(
    ctxExplore,
    DEFAULT_CAPABILITIES,
  );
  assert.ok(blueprintPrompt.includes("Editorial Warm"));
  assert.ok(blueprintPrompt.includes("explore-b"));

  const payload = buildDesignContextPayload(ctxExplore, DEFAULT_CAPABILITIES);
  assert.equal(payload.explorationCount, 3);
  assert.equal(payload.designDirection?.presetId, "editorial-warm");

  // Selection disables exploration directive, pinContext injects touch-edit scope
  const targetId = doc.nodes[1].id;
  const ctxPin: DesignChatContext = {
    prompt: "把标题改紧凑一点",
    document: doc,
    selection: targetId,
    explorationCount: 3,
    pinContext: {
      pins: [
        {
          id: "pin-1",
          x: 120,
          y: 96,
          targetNodeId: targetId,
          targetName: "标题",
          note: "缩短文案",
        },
      ],
      targetNodeIds: [targetId],
    },
  };
  const pinPrompt = buildToolModeSystemPrompt(ctxPin, DEFAULT_CAPABILITIES);
  assert.ok(!pinPrompt.includes("explore-a"));
  assert.ok(pinPrompt.includes("Canvas Pin / Region Touch Edit Scope"));
  assert.ok(pinPrompt.includes("缩短文案"));
  assert.ok(pinPrompt.includes(targetId));
});

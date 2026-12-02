import type { DesignDocument, DesignNode } from "../domain/document";
import { contains, layoutBounds } from "../domain/geometry";
import { childrenOf, findLayer } from "../domain/scene-index";
import { ancestors, isVisible } from "../domain/tree";

export const MAX_PINS_PER_BATCH = 24;
export const MAX_PIN_PROMPT_CHARS = 1000;
export const MAX_PIN_BUILT_PROMPT_CHARS = 16000;

export interface PinRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasTouchPin {
  id: string;
  index: number;
  canvasX: number;
  canvasY: number;
  screenX?: number;
  screenY?: number;
  targetNodeId: string | null;
  targetNodeName?: string;
  rootArtboardId?: string | null;
  region?: PinRegion;
  prompt: string;
  createdAt: string;
}

export interface PinHitTestResult {
  targetNodeId: string | null;
  targetNodeName?: string;
  rootArtboardId: string | null;
}

export interface CreateCanvasTouchPinInput {
  canvasX: number;
  canvasY: number;
  prompt?: string;
  region?: PinRegion;
  id?: string;
  screenX?: number;
  screenY?: number;
  targetNodeId?: string | null;
  targetNodeName?: string;
  rootArtboardId?: string | null;
}

/** Collect scene nodes in DFS painter order so reverse iteration visits deepest & topmost layers first. */
function painterOrderedNodes(doc: DesignDocument): DesignNode[] {
  const ordered: DesignNode[] = [];
  const seen = new Set<string>();
  const visit = (node: DesignNode) => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    ordered.push(node);
    for (const child of childrenOf(doc, node.id)) {
      visit(child);
    }
  };
  for (const root of childrenOf(doc, null)) {
    visit(root);
  }
  for (const fallback of doc.nodes) {
    if (!seen.has(fallback.id)) visit(fallback);
  }
  return ordered;
}

function resolveRootArtboardId(
  doc: DesignDocument,
  node: DesignNode,
): string | null {
  const chain = ancestors(doc, node.id);
  if (chain.length === 0) return node.id;
  const top = chain[chain.length - 1];
  if (top.type === "section") {
    const lineage = [node, ...chain];
    for (let i = lineage.length - 1; i >= 0; i--) {
      if (lineage[i].type === "frame") return lineage[i].id;
    }
  }
  return top.id;
}

/**
 * Hit-test canvas coordinates against visible, non-slice layers in reverse painter order,
 * returning the deepest hit layer and its top-level root artboard ID.
 */
export function hitTestPinTargetNode(
  doc: DesignDocument,
  canvasX: number,
  canvasY: number,
): PinHitTestResult {
  if (!Number.isFinite(canvasX) || !Number.isFinite(canvasY)) {
    return { targetNodeId: null, rootArtboardId: null };
  }
  const bounds = layoutBounds(doc);
  const point = { x: canvasX, y: canvasY };
  const ordered = painterOrderedNodes(doc);

  for (let i = ordered.length - 1; i >= 0; i--) {
    const node = ordered[i];
    if (node.type === "slice") continue;
    if (!isVisible(doc, node.id)) continue;
    const rect = bounds.get(node.id);
    if (!rect || !contains(rect, point)) continue;
    return {
      targetNodeId: node.id,
      targetNodeName: node.name.trim() || node.type,
      rootArtboardId: resolveRootArtboardId(doc, node),
    };
  }

  return { targetNodeId: null, rootArtboardId: null };
}

function generatePinId(): string {
  return `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Create a numbered touch-edit pin anchored to canvas coordinates (and optional explicit target/region). */
export function createCanvasTouchPin(
  doc: DesignDocument,
  existingPins: readonly CanvasTouchPin[],
  input: CreateCanvasTouchPinInput,
): CanvasTouchPin {
  let hit: PinHitTestResult;
  if (input.targetNodeId !== undefined) {
    const explicitNode = input.targetNodeId
      ? findLayer(doc, input.targetNodeId)
      : undefined;
    const explicitLabel = explicitNode
      ? explicitNode.name.trim() || explicitNode.type
      : undefined;
    const resolvedName =
      input.targetNodeName !== undefined
        ? input.targetNodeName.trim() || explicitLabel
        : explicitLabel;
    const resolvedRoot =
      input.rootArtboardId !== undefined
        ? input.rootArtboardId
        : explicitNode
          ? resolveRootArtboardId(doc, explicitNode)
          : null;
    hit = {
      targetNodeId: input.targetNodeId,
      ...(resolvedName !== undefined ? { targetNodeName: resolvedName } : {}),
      rootArtboardId: resolvedRoot,
    };
  } else {
    hit = hitTestPinTargetNode(doc, input.canvasX, input.canvasY);
    if (!hit.targetNodeId && input.region) {
      hit = hitTestPinTargetNode(
        doc,
        input.region.x + input.region.width / 2,
        input.region.y + input.region.height / 2,
      );
    }
    if (input.targetNodeName !== undefined) {
      hit = { ...hit, targetNodeName: input.targetNodeName };
    }
    if (input.rootArtboardId !== undefined) {
      hit = { ...hit, rootArtboardId: input.rootArtboardId };
    }
  }
  return {
    id: input.id ?? generatePinId(),
    index: existingPins.length + 1,
    canvasX: input.canvasX,
    canvasY: input.canvasY,
    ...(input.screenX !== undefined ? { screenX: input.screenX } : {}),
    ...(input.screenY !== undefined ? { screenY: input.screenY } : {}),
    targetNodeId: hit.targetNodeId,
    ...(hit.targetNodeName !== undefined
      ? { targetNodeName: hit.targetNodeName }
      : {}),
    rootArtboardId: hit.rootArtboardId,
    ...(input.region ? { region: { ...input.region } } : {}),
    prompt: (input.prompt ?? "").trim(),
    createdAt: new Date().toISOString(),
  };
}

/** Update the refinement instruction text for a specific pin without mutating input array. */
export function updateCanvasPinPrompt(
  pins: readonly CanvasTouchPin[],
  pinId: string,
  prompt: string,
): CanvasTouchPin[] {
  return pins.map((pin) => (pin.id === pinId ? { ...pin, prompt } : pin));
}

/** Remove a pin by ID and renumber remaining pins sequentially (1..N). */
export function removeCanvasPin(
  pins: readonly CanvasTouchPin[],
  pinId: string,
): CanvasTouchPin[] {
  return pins
    .filter((pin) => pin.id !== pinId)
    .map((pin, idx) => ({ ...pin, index: idx + 1 }));
}

/**
 * Format canvas pins, hit target metadata, region bounds, and optional global instruction
 * into a structured prompt for scoped Agent refinement.
 */
export function buildPinRefinementPrompt(
  doc: DesignDocument,
  pins: readonly CanvasTouchPin[],
  userInstruction?: string,
): {
  prompt: string;
  targetNodeIds: string[];
  primaryTargetId: string | null;
} {
  const targetNodeIds: string[] = [];
  const seenTargets = new Set<string>();

  for (const pin of pins) {
    if (pin.targetNodeId && !seenTargets.has(pin.targetNodeId)) {
      seenTargets.add(pin.targetNodeId);
      targetNodeIds.push(pin.targetNodeId);
    }
  }

  const primaryTargetId = targetNodeIds[0] ?? null;
  const lines: string[] = [
    "请严格按画布上的局部批改图钉（Touch Edit Pins）执行定点局部修改，不要改动未涉及的兄弟图层、全局布局结构或无关画板：",
    "",
  ];

  pins.forEach((pin, idx) => {
    const labelIndex = pin.index || idx + 1;
    const node = pin.targetNodeId
      ? findLayer(doc, pin.targetNodeId)
      : undefined;
    const root = pin.rootArtboardId
      ? findLayer(doc, pin.rootArtboardId)
      : undefined;
    const coords = `(${Math.round(pin.canvasX)}, ${Math.round(pin.canvasY)})`;
    const regionText = pin.region
      ? `，框选区域 [x=${Math.round(pin.region.x)}, y=${Math.round(pin.region.y)}, w=${Math.round(pin.region.width)}, h=${Math.round(pin.region.height)}]`
      : "";
    const targetText = node
      ? `命中图层 "${node.name || node.type}" (id: ${node.id}, type: ${node.type})`
      : pin.targetNodeId
        ? `命中图层 "${pin.targetNodeName ?? pin.targetNodeId}" (id: ${pin.targetNodeId})`
        : "未命中具体子图层（请依据坐标定位最近容器）";
    const artboardText = root
      ? `，所属画板 "${root.name || root.id}" (id: ${root.id})`
      : pin.rootArtboardId
        ? `，所属画板 id: ${pin.rootArtboardId}`
        : "";
    const instruction =
      pin.prompt.trim() ||
      "（未填写文字说明，请结合邻近上下文优化该局部视觉与层级）";

    lines.push(
      `### 图钉 #${labelIndex}`,
      `- 坐标：${coords}${regionText}`,
      `- 目标：${targetText}${artboardText}`,
      `- 修改要求：${instruction}`,
      "",
    );
  });

  const extra = userInstruction?.trim();
  if (extra) {
    lines.push("### 补充整体要求", extra, "");
  }

  lines.push(
    "执行规范：优先沿用文档现有组件实例、设计 Token 与自动布局约束；仅针对以上图钉命中节点及必要局部上下文生成变更提案。",
  );

  return {
    prompt: lines.join("\n").trim(),
    targetNodeIds,
    primaryTargetId,
  };
}

export interface ValidateCanvasPinsResult {
  valid: boolean;
  error?: string;
  built?: ReturnType<typeof buildPinRefinementPrompt>;
}

/** Validate pin batch size, per-pin prompt length, and compiled prompt bounds before dispatch. */
export function validateCanvasPins(
  doc: DesignDocument,
  pins: readonly CanvasTouchPin[],
): ValidateCanvasPinsResult {
  if (pins.length === 0) {
    return { valid: false, error: "请先在画布上添加至少 1 个批改图钉" };
  }
  if (pins.length > MAX_PINS_PER_BATCH) {
    return {
      valid: false,
      error: `单次最多提交 ${MAX_PINS_PER_BATCH} 个局部批改图钉（当前 ${pins.length} 个），请删减后重试`,
    };
  }
  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i];
    const trimmedLen = pin.prompt.trim().length;
    if (trimmedLen > MAX_PIN_PROMPT_CHARS) {
      const label = pin.index || i + 1;
      return {
        valid: false,
        error: `图钉 #${label} 修改说明超过 ${MAX_PIN_PROMPT_CHARS} 字上限（当前 ${trimmedLen} 字），请精简后重试`,
      };
    }
  }
  const built = buildPinRefinementPrompt(doc, pins);
  if (built.prompt.length > MAX_PIN_BUILT_PROMPT_CHARS) {
    return {
      valid: false,
      error: `图钉批改合并指令超过 ${MAX_PIN_BUILT_PROMPT_CHARS} 字上限（当前 ${built.prompt.length} 字），请精简或分批提交`,
    };
  }
  return { valid: true, built };
}

import type { DesignDocument, DesignNode, NodeStyle } from "./document";
import {
  glassPresets,
  hasLegacyGlassSource,
  liquidGlassFor,
  supportsLiquidGlass,
} from "./liquid-glass";
import { maxShadows } from "./node";

export type Shadow = NonNullable<NodeStyle["shadows"]>[number];
export const effectKinds = [
  "innerShadow",
  "dropShadow",
  "blur",
  "backdropBlur",
  "liquidGlass",
] as const;
export type EffectKind = (typeof effectKinds)[number];
type SingleEffect = Exclude<EffectKind, "innerShadow" | "dropShadow">;
// Shadow indices stay aligned with the native array. The three singletons have
// fixed render stages. Neither the menu nor reordering needs a second stored list.
export type EffectSlot = number | SingleEffect;
export type Effect = { slot: EffectSlot; kind: EffectKind; visible: boolean };
export type EffectRow = {
  slot: EffectSlot;
  kind: EffectKind | "mixed";
  visible: boolean | "mixed";
  members: DesignNode[];
};

export function effectAt(
  n: DesignNode,
  doc: DesignDocument,
  slot: EffectSlot,
): Effect | undefined {
  if (typeof slot === "number") {
    const shadow = n.style.shadows?.[slot];
    if (shadow)
      return {
        slot,
        kind: shadow.inset ? "innerShadow" : "dropShadow",
        visible: shadow.visible !== false,
      };
    return;
  }
  if (slot === "liquidGlass") {
    const material = liquidGlassFor(n, doc);
    if (material) return { slot, kind: slot, visible: material.visible };
    return;
  }
  // Some legacy templates use an unqualified zero to mean no blur. An
  // explicitly edited zero keeps its visibility flag and remains editable.
  const visible = n.style[`${slot}Visible`];
  if (
    n.style[slot] !== undefined &&
    (n.style[slot] ||
      visible !== undefined ||
      n.variableBindings?.[slot] ||
      n.styleBindings?.effect)
  )
    return { slot, kind: slot, visible: visible !== false };
}

export function effectRows(nodes: DesignNode[], doc: DesignDocument) {
  const count = nodes.reduce(
    (max, n) => Math.max(max, n.style.shadows?.length ?? 0),
    0,
  );
  const slots: EffectSlot[] = [
    ...Array.from({ length: count }, (_, i) => i),
    "blur",
    "backdropBlur",
    "liquidGlass",
  ];
  const rows: EffectRow[] = [];
  for (const slot of slots) {
    let row: EffectRow | undefined;
    for (const node of nodes) {
      const effect = effectAt(node, doc, slot);
      if (!effect) continue;
      row ??= { ...effect, members: [] };
      if (row.kind !== effect.kind) row.kind = "mixed";
      if (row.visible !== effect.visible) row.visible = "mixed";
      row.members.push(node);
    }
    if (row) rows.push(row);
  }
  return rows;
}

export function shadowSlot(kind: EffectKind) {
  return kind === "dropShadow" || kind === "innerShadow";
}

export function effectDisabledReason(
  nodes: DesignNode[],
  doc: DesignDocument,
  kind: EffectKind,
  replacing?: EffectSlot,
) {
  if (shadowSlot(kind)) {
    if (
      typeof replacing !== "number" &&
      nodes.some((n) => (n.style.shadows?.length ?? 0) >= maxShadows)
    )
      return `投影和内阴影合计最多 ${maxShadows} 层`;
    return;
  }
  if (kind === "liquidGlass" && !nodes.every(supportsLiquidGlass))
    return "请选择使用纯色填充的画板、矩形或椭圆";
  if (kind !== replacing && nodes.some((n) => effectAt(n, doc, kind)))
    return "所选图层已使用此效果，每个图层限一层";
}

export function effectDestination(
  nodes: DesignNode[],
  kind: EffectKind,
  source?: EffectSlot,
): EffectSlot {
  if (!shadowSlot(kind)) return kind;
  // In a mixed selection insert immediately after the last common shadow.
  // Otherwise the newly added shadow would edit unrelated indices.
  return typeof source === "number" ? source : commonShadowCount(nodes);
}

export function commonShadowCount(nodes: DesignNode[]) {
  return nodes.reduce(
    (min, n) => Math.min(min, n.style.shadows?.length ?? 0),
    nodes.length ? maxShadows : 0,
  );
}
export function changeShadow(
  n: DesignNode,
  index: number,
  patch: Partial<Shadow>,
) {
  const shadows = n.style.shadows;
  if (!shadows?.[index]) return;
  return {
    shadows: shadows.map((s, i) => (i === index ? { ...s, ...patch } : s)),
  };
}

export function moveShadow(n: DesignNode, index: number, target: number) {
  const shadows = [...(n.style.shadows ?? [])];
  if (!shadows[index] || !shadows[target] || index === target) return;
  shadows.splice(target, 0, ...shadows.splice(index, 1));
  return { shadows };
}

// The old mobile library encoded the glass implicitly in its background blur.
// Materialize that glass before changing its blur, and remember an explicit
// removal only on layers where a fresh read would otherwise infer it again.
function keepGlass(n: DesignNode, doc: DesignDocument): Partial<NodeStyle> {
  if (
    n.style.liquidGlass ||
    n.style.suppressLegacyGlass ||
    !hasLegacyGlassSource(n, doc)
  )
    return {};
  const material = liquidGlassFor(n, doc);
  return material ? { liquidGlass: material } : { suppressLegacyGlass: true };
}

export function setBlur(
  n: DesignNode,
  doc: DesignDocument,
  slot: "blur" | "backdropBlur",
  radius: number,
): Partial<NodeStyle> {
  return {
    ...(slot === "backdropBlur" && keepGlass(n, doc)),
    [slot]: Math.max(0, Math.min(slot === "blur" ? 100 : 512, radius)),
    [`${slot}Visible`]: n.style[`${slot}Visible`] !== false,
  };
}

export function showEffect(
  n: DesignNode,
  doc: DesignDocument,
  slot: EffectSlot,
  visible: boolean,
): Partial<NodeStyle> | undefined {
  const current = effectAt(n, doc, slot);
  if (!current || current.visible === visible) return;
  if (typeof slot === "number") return changeShadow(n, slot, { visible });
  if (slot === "liquidGlass")
    return { liquidGlass: { ...liquidGlassFor(n, doc)!, visible } };
  return {
    ...(slot === "backdropBlur" && keepGlass(n, doc)),
    [`${slot}Visible`]: visible,
  };
}

export function removeEffect(
  n: DesignNode,
  doc: DesignDocument,
  slot: EffectSlot,
): Partial<NodeStyle> | undefined {
  if (!effectAt(n, doc, slot)) return;
  if (typeof slot === "number")
    return { shadows: n.style.shadows!.filter((_, i) => i !== slot) };
  if (slot === "liquidGlass")
    return {
      liquidGlass: undefined,
      ...(hasLegacyGlassSource(n, doc) && {
        suppressLegacyGlass: true as const,
      }),
    };
  if (slot === "blur") return { blur: undefined, blurVisible: undefined };
  return {
    ...keepGlass(n, doc),
    backdropBlur: undefined,
    backdropBlurVisible: undefined,
  };
}

export function putEffect(
  n: DesignNode,
  doc: DesignDocument,
  kind: EffectKind,
  dest: EffectSlot,
  source?: EffectSlot,
): Partial<NodeStyle> | undefined {
  const previous = source === undefined ? undefined : effectAt(n, doc, source);
  if (
    (source !== undefined && !previous) ||
    previous?.kind === kind ||
    effectDisabledReason([n], doc, kind, source)
  )
    return;
  if (typeof source === "number" && shadowSlot(kind))
    return changeShadow(n, source, { inset: kind === "innerShadow" });
  const patch = source === undefined ? {} : removeEffect(n, doc, source);
  const visible = previous?.visible ?? true;
  if (shadowSlot(kind)) {
    const shadows = [...(n.style.shadows ?? [])];
    if (typeof dest !== "number" || dest < 0 || dest > shadows.length) return;
    shadows.splice(dest, 0, {
      x: 0,
      y: 4,
      blur: 12,
      spread: 0,
      color: "#000000",
      opacity: 0.16,
      visible,
      inset: kind === "innerShadow",
    });
    return { ...patch, shadows };
  }
  if (kind === "liquidGlass")
    return {
      ...patch,
      ...(n.style.suppressLegacyGlass && { suppressLegacyGlass: undefined }),
      liquidGlass: { ...glassPresets.regular, visible },
    };
  const radius =
    source === "blur" || source === "backdropBlur" ? n.style[source]! : 4;
  return {
    ...setBlur(n, doc, kind, radius),
    ...patch,
    [`${kind}Visible`]: visible,
  };
}

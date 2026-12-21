import type { DesignDocument, DesignNode, NodeStyle } from "./document";
import { findLayer } from "./scene-index";

export type LiquidGlass = NonNullable<NodeStyle["liquidGlass"]>;

export const glassPresets = {
  regular: { visible: true, transmission: 62, refraction: 68, highlight: 70 },
  clear: { visible: true, transmission: 83, refraction: 80, highlight: 84 },
} as const satisfies Record<string, LiquidGlass>;

// Mobile r2 keeps its original literal ink colors as the unbound fallback.
// Dedicated foreground tokens allow stronger contrast on a translucent plate
// without changing the same brand colors on solid variants or filled icons.
export const mobileGlassInk: ReadonlyMap<string, string> = new Map([
  ["mobile-color-accent", "mobile-color-glassAccent"],
  ["mobile-color-teal", "mobile-color-glassTeal"],
  ["mobile-color-muted", "mobile-color-glassMuted"],
  ["mobile-color-secondaryLabel", "mobile-color-glassSecondaryLabel"],
]);

// Mobile r2 authored its glass as a translucent base plus a backdrop blur.
// Keep that base in the file for older readers and when the effect is hidden.
export function mobileGlassPreset(s: NodeStyle): LiquidGlass | undefined {
  if (!s.backdropBlur || s.suppressLegacyGlass) return;
  if (Math.min(s.width, s.height) <= 54 || (s.fillOpacity ?? 1) < 0.4)
    return {
      ...glassPresets.clear,
      transmission: (s.fillOpacity ?? 1) < 0.4 ? 69 : 80,
    };
  if (s.height >= 180 || !s.radius)
    return {
      ...glassPresets.regular,
      transmission: 46,
      refraction: 50,
      highlight: 54,
    };
  return { ...glassPresets.regular };
}

export function supportsLiquidGlass(n: DesignNode) {
  const s = n.style;
  return (
    (n.type === "frame" || n.type === "rectangle" || n.type === "ellipse") &&
    !n.image &&
    !s.gradient &&
    !s.paints?.some((p) => p.visible) &&
    !s.figmaGlass &&
    !s.sketchGlass &&
    (!s.fillBlendMode ||
      s.fillBlendMode === "normal" ||
      s.fillBlendMode === "pass-through") &&
    !n.booleanOperation &&
    !n.maskSourceId
  );
}

// Resolve the appearance of old snapshots without writing to a user's file.
// A regular background blur outside a Forma Mobile instance stays a blur.
export function liquidGlassFor(
  n: DesignNode,
  doc: DesignDocument,
): LiquidGlass | undefined {
  if (n.style.liquidGlass) return n.style.liquidGlass;
  if (
    n.style.suppressLegacyGlass ||
    !n.style.backdropBlur ||
    n.style.backdropBlurVisible === false ||
    n.styleBindings?.effect ||
    !hasLegacyGlassSource(n, doc, true)
  )
    return;
  return mobileGlassPreset(n.style);
}

// Only old Forma Mobile components can infer a glass from the background.
// An explicit edit may change the radius before the document is read again.
export function hasLegacyGlassSource(
  n: DesignNode,
  doc: DesignDocument,
  requireOriginalRadius = false,
) {
  if (!n.templateKey) return false;
  let owner: DesignNode | undefined = n;
  while (owner && !owner.instance && owner.templateKey !== "root")
    owner = findLayer(doc, owner.parentId);
  if (!owner?.instance) {
    return Boolean(
      owner?.id === "root" && owner.variableModes?.["mobile-appearance"],
    );
  }
  // A designer can add ordinary backdrop blur to the Solid variant. Only
  // infer a missing material for the original glass layer in the saved r2
  // definition, never for a new or hidden blur in an instance.
  const ref = owner.instance;
  if (ref.libraryId !== "forma-mobile-v1") return false;
  const library = doc.libraries?.[ref.libraryId];
  if (library?.revision !== 2) return false;
  const original = library.components
    .find((c) => c.id === ref.componentId)
    ?.variants.find((v) => v.id === ref.variantId)
    ?.nodes.find((t) => t.templateKey === n.templateKey);
  return Boolean(
    original?.style.backdropBlur &&
    (!requireOriginalRadius ||
      original.style.backdropBlur === n.style.backdropBlur) &&
    original.style.liquidGlass?.visible !== false &&
    original.style.backdropBlurVisible !== false,
  );
}

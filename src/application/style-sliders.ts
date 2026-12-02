import { hexToHsv, hexToRgb, rgbToHex } from "../domain/color";
import type { Operation } from "../domain/commands";
import { FONT_MOOD_FAMILIES, type FontMood } from "../domain/design-direction";
import { styleGroups } from "../domain/design-properties";
import type {
  DesignSystem,
  DesignVariable,
} from "../domain/design-system-schema";
import {
  cloneDocument,
  type DesignDocument,
  type DesignNode,
  type NodeStyle,
} from "../domain/document";
import { fillUsesTextColor } from "../domain/node";
import {
  instanceAncestor,
  instanceOwner,
  isLocked,
  subtreeIds,
} from "../domain/tree";

export interface StyleSliderValues {
  density: number;
  radiusScale: number;
  saturation: number;
  primaryHueShift: number;
  fontMood: FontMood;
}

export const DEFAULT_STYLE_SLIDER_VALUES: StyleSliderValues = {
  density: 1,
  radiusScale: 1,
  saturation: 1,
  primaryHueShift: 0,
  fontMood: "modern",
};

interface BaselineNodeEntry {
  node: DesignNode;
  isInstanceRoot: boolean;
}

export interface StyleSliderBaseline {
  doc: DesignDocument;
  targetRootIds?: string[];
  targetNodeIds: Set<string>;
  initialValues: StyleSliderValues;
  designSystem?: DesignSystem;
  tokens: DesignDocument["tokens"];
  editableNodes: BaselineNodeEntry[];
  boundPropertiesByVar: Map<string, Set<string>>;
}

export interface StyleSliderComputeOptions {
  forceFontMood?: boolean;
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

function clampSliderValues(values: StyleSliderValues): StyleSliderValues {
  return {
    density: clamp(
      Number.isFinite(values.density) ? values.density : 1,
      0.5,
      2,
    ),
    radiusScale: clamp(
      Number.isFinite(values.radiusScale) ? values.radiusScale : 1,
      0,
      2.5,
    ),
    saturation: clamp(
      Number.isFinite(values.saturation) ? values.saturation : 1,
      0.2,
      1.8,
    ),
    primaryHueShift: clamp(
      Number.isFinite(values.primaryHueShift) ? values.primaryHueShift : 0,
      -180,
      180,
    ),
    fontMood: values.fontMood,
  };
}

function normalizeHueDelta(delta: number): number {
  if (!Number.isFinite(delta) || delta === 0) return 0;
  let wrapped = ((((delta + 180) % 360) + 360) % 360) - 180;
  if (wrapped === -180 && delta > 0) wrapped = 180;
  return wrapped === 0 ? 0 : wrapped;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== "object") return false;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, idx) => valuesEqual(item, b[idx]));
  }
  if (Array.isArray(b)) return false;
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  return keysA.every(
    (k) =>
      Object.prototype.hasOwnProperty.call(objB, k) &&
      valuesEqual(objA[k], objB[k]),
  );
}

function detectDocumentFontMood(doc: DesignDocument): FontMood {
  const fromDirection = doc.designDirection?.styleTokens?.fontMood;
  if (fromDirection) return fromDirection;
  const families = doc.nodes
    .map((n) => n.style.fontFamily)
    .filter((f): f is string => Boolean(f))
    .join(" ")
    .toLowerCase();
  if (/mono|courier|consolas|menlo|jetbrains|fira code/.test(families))
    return "mono";
  if (/serif|songti|georgia|playfair|times|garamond|mincho/.test(families))
    return "editorial";
  if (/nunito|fredoka|quicksand|rounded|maru|comic/.test(families))
    return "playful";
  return "modern";
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hue = (((h % 360) + 360) % 360) / 360;
  if (s === 0) {
    const v = Math.round(clamp(l, 0, 1) * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(hue + 1 / 3) * 255),
    Math.round(hue2rgb(hue) * 255),
    Math.round(hue2rgb(hue - 1 / 3) * 255),
  ];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/**
 * Shift hue and saturation while preserving neutral grays/whites/blacks and
 * keeping WCAG relative luminance close to the baseline color so text/surface
 * contrast remains readable.
 */
export function adjustHexColor(
  hex: string,
  saturation: number,
  hueShift: number,
): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  if (saturation === 1 && hueShift === 0) return hex;

  const hsv = hexToHsv(hex);
  if (hsv.s < 0.025) return hex;

  const [r0, g0, b0] = hexToRgb(hex);
  const targetY = relativeLuminance(r0, g0, b0);
  const [h0, s0, l0] = rgbToHsl(r0, g0, b0);

  const nextH = (((h0 + hueShift) % 360) + 360) % 360;
  const nextS = clamp(s0 * saturation, 0, 1);

  const [candR, candG, candB] = hslToRgb(nextH, nextS, l0);
  const candY = relativeLuminance(candR, candG, candB);
  if (Math.abs(candY - targetY) <= 0.025) {
    return rgbToHex(candR, candG, candB);
  }

  // Binary search lightness in HSL (monotonically increasing luminance)
  let lo = 0.01;
  let hi = 0.99;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    const [mr, mg, mb] = hslToRgb(nextH, nextS, mid);
    if (relativeLuminance(mr, mg, mb) < targetY) lo = mid;
    else hi = mid;
  }
  const solvedL = (lo + hi) / 2;
  const [r, g, b] = hslToRgb(nextH, nextS, solvedL);
  return rgbToHex(r, g, b);
}

function scaleSpacing(
  value: number,
  density: number,
  min = 0,
  max = 1000,
): number {
  if (density === 1) return value;
  return clamp(Math.round(value * density), min, max);
}

function scaleRadius(value: number, radiusScale: number): number {
  if (radiusScale === 1) return value;
  if (value >= 999) return value;
  return clamp(Math.round(value * radiusScale), 0, 10000);
}

function variableBounds(
  variable: DesignVariable,
  boundProps: ReadonlySet<string> | undefined,
): [number, number] {
  let min = 0;
  let max = 10000;
  const keys = new Set<string>([...variable.scopes, ...(boundProps ?? [])]);
  for (const key of keys) {
    if (key === "padding" || key === "rowGap" || key.startsWith("insets.")) {
      min = Math.max(min, 0);
      max = Math.min(max, 1000);
    } else if (key === "gap") {
      min = Math.max(min, -1000);
      max = Math.min(max, 1000);
    } else if (key === "radius" || key.startsWith("corners.")) {
      min = Math.max(min, 0);
      max = Math.min(max, 10000);
    } else if (
      key === "minWidth" ||
      key === "maxWidth" ||
      key === "minHeight" ||
      key === "maxHeight"
    ) {
      min = Math.max(min, 1);
      max = Math.min(max, 10000);
    } else if (key === "strokeWidth" || key.startsWith("strokeSides.")) {
      min = Math.max(min, 0);
      max = Math.min(max, 100);
    } else if (key === "fontSize") {
      min = Math.max(min, 1);
      max = Math.min(max, 500);
    } else if (key === "lineHeight") {
      min = Math.max(min, 1);
      max = Math.min(max, 1000);
    } else if (key === "letterSpacing") {
      min = Math.max(min, -50);
      max = Math.min(max, 200);
    } else if (key.endsWith("Opacity") || key === "opacity") {
      min = Math.max(min, 0);
      max = Math.min(max, 1);
    }
  }
  return [min, Math.max(min, max)];
}

function classifyNumericVariable(
  variable: DesignVariable,
  boundProps: ReadonlySet<string> | undefined,
): "radius" | "spacing" | null {
  const keys = [...variable.scopes, ...(boundProps ?? [])];
  if (keys.some((k) => k === "radius" || k.startsWith("corners.")))
    return "radius";
  if (
    keys.some(
      (k) =>
        k === "padding" ||
        k === "gap" ||
        k === "rowGap" ||
        k.startsWith("insets."),
    )
  )
    return "spacing";
  if (keys.length === 0) {
    if (/radius|corner|round/i.test(variable.name)) return "radius";
    if (/space|spacing|gap|padding|inset|margin/i.test(variable.name))
      return "spacing";
  }
  return null;
}

/**
 * Capture an immutable baseline snapshot of tokens, designSystem, and target nodes
 * so style slider drags always compute idempotently without rounding drift.
 */
export function captureStyleBaseline(
  doc: DesignDocument,
  targetRootIds?: string[],
): StyleSliderBaseline {
  const snapshot = cloneDocument(doc);
  const scopedRoots = targetRootIds?.filter((id) =>
    snapshot.nodes.some((n) => n.id === id),
  );
  const targetNodeIds =
    scopedRoots && scopedRoots.length > 0
      ? subtreeIds(snapshot, scopedRoots)
      : new Set(snapshot.nodes.map((n) => n.id));

  const boundPropertiesByVar = new Map<string, Set<string>>();
  for (const n of snapshot.nodes) {
    for (const [prop, varId] of Object.entries(n.variableBindings ?? {})) {
      if (!varId) continue;
      let set = boundPropertiesByVar.get(varId);
      if (!set) {
        set = new Set<string>();
        boundPropertiesByVar.set(varId, set);
      }
      set.add(prop);
    }
  }

  const editableNodes: BaselineNodeEntry[] = [];
  for (const node of snapshot.nodes) {
    if (!targetNodeIds.has(node.id)) continue;
    if (isLocked(snapshot, node.id)) continue;
    // CRITICAL PROTECTION: never mutate internal descendants of component instances.
    if (instanceAncestor(snapshot, node.id)) continue;
    editableNodes.push({
      node,
      isInstanceRoot: Boolean(instanceOwner(snapshot, node.id)),
    });
  }

  const committedTokens = snapshot.designDirection?.styleTokens;
  const initialValues = clampSliderValues({
    ...DEFAULT_STYLE_SLIDER_VALUES,
    ...(committedTokens ?? {}),
    fontMood: committedTokens?.fontMood ?? detectDocumentFontMood(snapshot),
  });

  return {
    doc: snapshot,
    targetRootIds: scopedRoots?.length ? scopedRoots : undefined,
    targetNodeIds,
    initialValues,
    designSystem: snapshot.designSystem
      ? structuredClone(snapshot.designSystem)
      : undefined,
    tokens: structuredClone(snapshot.tokens),
    editableNodes,
    boundPropertiesByVar,
  };
}

function isPropertyDrivenByBinding(node: DesignNode, prop: string): boolean {
  if (node.variableBindings?.[prop as keyof typeof node.variableBindings])
    return true;
  if (prop === "corners" || prop === "insets") {
    const prefix = `${prop}.`;
    if (
      Object.keys(node.variableBindings ?? {}).some((k) => k.startsWith(prefix))
    )
      return true;
  }
  for (const [kind, styleId] of Object.entries(node.styleBindings ?? {})) {
    if (!styleId) continue;
    const group = styleGroups[kind as keyof typeof styleGroups] as
      readonly string[] | undefined;
    if (group?.includes(prop) && !node.styleOverrides?.includes(prop))
      return true;
  }
  return false;
}

/**
 * Compute atomic, schema-valid Operations from a captured baseline and target
 * slider values. Preserves component instance structure and avoids variable/token
 * unbinding.
 */
export function computeStyleSliderOperations(
  baseline: StyleSliderBaseline,
  rawValues: StyleSliderValues,
  options?: StyleSliderComputeOptions,
): Operation[] {
  const values = clampSliderValues(rawValues);
  const base = baseline.initialValues;
  const relDensity =
    values.density === base.density
      ? 1
      : base.density > 0.01
        ? values.density / base.density
        : 1;
  const relRadius =
    values.radiusScale === base.radiusScale
      ? 1
      : base.radiusScale > 0.01
        ? values.radiusScale / base.radiusScale
        : 1;
  const relSaturation =
    values.saturation === base.saturation
      ? 1
      : base.saturation > 0.01
        ? values.saturation / base.saturation
        : 1;
  const relHueShift = normalizeHueDelta(
    values.primaryHueShift - base.primaryHueShift,
  );
  const ops: Operation[] = [];
  const scoped = Boolean(baseline.targetRootIds?.length);
  const fontMoodChanged =
    options?.forceFontMood === true || values.fontMood !== base.fontMood;

  // Determine which tokens / variables are referenced when scoped to specific roots.
  const usedTokenIds = new Set<string>();
  const usedVariableIds = new Set<string>();
  const usedStyleIds = new Set<string>();
  if (scoped) {
    for (const node of baseline.doc.nodes) {
      if (!baseline.targetNodeIds.has(node.id)) continue;
      if (node.fillToken) usedTokenIds.add(node.fillToken);
      for (const varId of Object.values(node.variableBindings ?? {})) {
        if (varId) usedVariableIds.add(varId);
      }
      for (const styleId of Object.values(node.styleBindings ?? {})) {
        if (styleId) usedStyleIds.add(styleId);
      }
    }
    if (baseline.designSystem) {
      for (const styleId of usedStyleIds) {
        const s = baseline.designSystem.styles[styleId];
        if (!s) continue;
        for (const varId of Object.values(s.bindings)) {
          if (varId) usedVariableIds.add(varId);
        }
      }
      // Follow aliases so aliased target variables also update cleanly.
      const queue = [...usedVariableIds];
      for (let i = 0; i < queue.length; i++) {
        const v = baseline.designSystem.variables[queue[i]];
        if (!v) continue;
        for (const val of Object.values(v.values)) {
          if (typeof val === "object" && !usedVariableIds.has(val.alias)) {
            usedVariableIds.add(val.alias);
            queue.push(val.alias);
          }
        }
      }
    }
  }

  // 1. Legacy color tokens
  for (const [id, token] of Object.entries(baseline.tokens)) {
    if (scoped && !usedTokenIds.has(id)) continue;
    const nextValue = adjustHexColor(token.value, relSaturation, relHueShift);
    if (nextValue === token.value) continue;
    ops.push({
      type: "putToken",
      id,
      token: {
        name: token.name,
        value: nextValue,
      },
    });
  }

  // 2. DesignSystem variables & reusable styles (propagates into bound instances!)
  if (baseline.designSystem) {
    const nextSystem: DesignSystem = structuredClone(baseline.designSystem);
    for (const [id, variable] of Object.entries(nextSystem.variables)) {
      if (scoped && !usedVariableIds.has(id)) continue;
      if (variable.type === "color") {
        for (const [modeId, val] of Object.entries(variable.values)) {
          if (typeof val === "string") {
            variable.values[modeId] = adjustHexColor(
              val,
              relSaturation,
              relHueShift,
            );
          }
        }
      } else if (variable.type === "number") {
        const boundProps = baseline.boundPropertiesByVar.get(id);
        const kind = classifyNumericVariable(variable, boundProps);
        if (!kind) continue;
        const [min, max] = variableBounds(variable, boundProps);
        for (const [modeId, val] of Object.entries(variable.values)) {
          if (typeof val !== "number") continue;
          if (kind === "radius") {
            variable.values[modeId] =
              relRadius === 1
                ? val
                : val >= 999
                  ? val
                  : clamp(Math.round(val * relRadius), min, max);
          } else {
            variable.values[modeId] =
              relDensity === 1
                ? val
                : clamp(Math.round(val * relDensity), min, max);
          }
        }
      }
    }

    for (const [id, style] of Object.entries(nextSystem.styles)) {
      if (scoped && !usedStyleIds.has(id)) continue;
      const props = style.properties;
      if (props.fill && !style.bindings.fill) {
        props.fill = adjustHexColor(props.fill, relSaturation, relHueShift);
      }
      if (props.color && !style.bindings.color) {
        props.color = adjustHexColor(props.color, relSaturation, relHueShift);
      }
      if (props.stroke && !style.bindings.stroke) {
        props.stroke = adjustHexColor(props.stroke, relSaturation, relHueShift);
      }
      if (props.gap !== undefined && !style.bindings.gap) {
        props.gap = scaleSpacing(props.gap, relDensity, -1000, 1000);
      }
      if (props.rowGap !== undefined) {
        props.rowGap = scaleSpacing(props.rowGap, relDensity, 0, 1000);
      }
      if (style.kind === "text" && !style.bindings.fontFamily) {
        if (fontMoodChanged) {
          const size = props.fontSize ?? 16;
          props.fontFamily =
            size >= 20
              ? FONT_MOOD_FAMILIES[values.fontMood].heading
              : FONT_MOOD_FAMILIES[values.fontMood].body;
        }
      }
    }

    if (!valuesEqual(nextSystem, baseline.designSystem)) {
      ops.push({ type: "setDesignSystem", system: nextSystem });
    }
  }

  // 3. Editable non-instance-descendant nodes
  for (const { node, isInstanceRoot } of baseline.editableNodes) {
    if (node.type === "slice" || node.type === "section") continue;
    const baseStyle = node.style;
    const stylePatch: Partial<NodeStyle> = {};

    // Density: spacing adjustments (NEVER on instance roots or descendants)
    if (!isInstanceRoot && node.type === "frame") {
      if (!isPropertyDrivenByBinding(node, "padding")) {
        const nextPadding = scaleSpacing(
          baseStyle.padding,
          relDensity,
          0,
          1000,
        );
        if (nextPadding !== baseStyle.padding) {
          stylePatch.padding = nextPadding;
        }
      }
      if (baseStyle.insets && !isPropertyDrivenByBinding(node, "insets")) {
        const nextInsets = {
          top: scaleSpacing(baseStyle.insets.top, relDensity, 0, 1000),
          right: scaleSpacing(baseStyle.insets.right, relDensity, 0, 1000),
          bottom: scaleSpacing(baseStyle.insets.bottom, relDensity, 0, 1000),
          left: scaleSpacing(baseStyle.insets.left, relDensity, 0, 1000),
        };
        if (!valuesEqual(nextInsets, baseStyle.insets)) {
          stylePatch.insets = nextInsets;
        }
      }
      if (!isPropertyDrivenByBinding(node, "gap")) {
        const nextGap = scaleSpacing(baseStyle.gap, relDensity, -1000, 1000);
        if (nextGap !== baseStyle.gap) {
          stylePatch.gap = nextGap;
        }
      }
      if (
        baseStyle.rowGap !== undefined &&
        !isPropertyDrivenByBinding(node, "rowGap")
      ) {
        const nextRowGap = scaleSpacing(baseStyle.rowGap, relDensity, 0, 1000);
        if (nextRowGap !== baseStyle.rowGap) {
          stylePatch.rowGap = nextRowGap;
        }
      }
    }

    // Radius scale
    if (
      node.type === "frame" ||
      node.type === "rectangle" ||
      node.type === "button"
    ) {
      if (!isPropertyDrivenByBinding(node, "radius")) {
        const nextRadius = scaleRadius(baseStyle.radius, relRadius);
        if (nextRadius !== baseStyle.radius) {
          stylePatch.radius = nextRadius;
        }
      }
      if (baseStyle.corners && !isPropertyDrivenByBinding(node, "corners")) {
        const nextCorners = {
          tl: scaleRadius(baseStyle.corners.tl, relRadius),
          tr: scaleRadius(baseStyle.corners.tr, relRadius),
          br: scaleRadius(baseStyle.corners.br, relRadius),
          bl: scaleRadius(baseStyle.corners.bl, relRadius),
        };
        if (!valuesEqual(nextCorners, baseStyle.corners)) {
          stylePatch.corners = nextCorners;
        }
      }
    }

    // Color saturation & hue shift (skip transparent fills and token/variable-bound colors)
    const opaqueLayer = baseStyle.opacity !== 0;
    if (opaqueLayer) {
      const usesTextColor = fillUsesTextColor(node);
      if (
        !usesTextColor &&
        baseStyle.fillOpacity !== 0 &&
        !node.fillToken &&
        !isPropertyDrivenByBinding(node, "fill")
      ) {
        const nextFill = adjustHexColor(
          baseStyle.fill,
          relSaturation,
          relHueShift,
        );
        if (nextFill !== baseStyle.fill) {
          stylePatch.fill = nextFill;
        }
      }
      if (
        (usesTextColor || node.type === "button") &&
        baseStyle.colorOpacity !== 0 &&
        !isPropertyDrivenByBinding(node, "color")
      ) {
        const nextColor = adjustHexColor(
          baseStyle.color,
          relSaturation,
          relHueShift,
        );
        if (nextColor !== baseStyle.color) {
          stylePatch.color = nextColor;
        }
      }
      if (
        baseStyle.stroke !== undefined &&
        baseStyle.strokeVisible !== false &&
        baseStyle.strokeOpacity !== 0 &&
        !isPropertyDrivenByBinding(node, "stroke")
      ) {
        const nextStroke = adjustHexColor(
          baseStyle.stroke,
          relSaturation,
          relHueShift,
        );
        if (nextStroke !== baseStyle.stroke) {
          stylePatch.stroke = nextStroke;
        }
      }
      if (baseStyle.gradient && !isPropertyDrivenByBinding(node, "gradient")) {
        const nextGradient = {
          ...baseStyle.gradient,
          stops: baseStyle.gradient.stops.map((stop) =>
            stop.variableId || stop.opacity === 0
              ? stop
              : {
                  ...stop,
                  color: adjustHexColor(stop.color, relSaturation, relHueShift),
                },
          ),
        };
        if (!valuesEqual(nextGradient, baseStyle.gradient)) {
          stylePatch.gradient = nextGradient;
        }
      }
      if (baseStyle.paints && !isPropertyDrivenByBinding(node, "paints")) {
        const nextPaints = baseStyle.paints.map((paint) =>
          !paint.visible || paint.opacity === 0
            ? paint
            : {
                ...paint,
                ...(paint.colorVariableId
                  ? {}
                  : {
                      color: adjustHexColor(
                        paint.color,
                        relSaturation,
                        relHueShift,
                      ),
                    }),
                ...(paint.gradient
                  ? {
                      gradient: {
                        ...paint.gradient,
                        stops: paint.gradient.stops.map((stop) =>
                          stop.variableId || stop.opacity === 0
                            ? stop
                            : {
                                ...stop,
                                color: adjustHexColor(
                                  stop.color,
                                  relSaturation,
                                  relHueShift,
                                ),
                              },
                        ),
                      },
                    }
                  : {}),
              },
        );
        if (!valuesEqual(nextPaints, baseStyle.paints)) {
          stylePatch.paints = nextPaints;
        }
      }
    }

    // Font mood on text and button nodes
    if (
      fontMoodChanged &&
      (node.type === "text" || node.type === "button") &&
      !isPropertyDrivenByBinding(node, "fontFamily")
    ) {
      const nextFontFamily =
        baseStyle.fontSize >= 20
          ? FONT_MOOD_FAMILIES[values.fontMood].heading
          : FONT_MOOD_FAMILIES[values.fontMood].body;
      if (nextFontFamily !== baseStyle.fontFamily) {
        stylePatch.fontFamily = nextFontFamily;
      }
    }

    if (Object.keys(stylePatch).length > 0) {
      ops.push({
        type: "update",
        id: node.id,
        patch: {},
        style: stylePatch,
      });
    }
  }

  return ops;
}

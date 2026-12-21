import { visibleBaseFill } from "../domain/symbol-background";
import type { Operation } from "../domain/commands";
import type { DesignDocument, DesignNode, NodeStyle } from "../domain/document";
import { maxLayerDimension } from "../domain/document-limits";
import { resolveNode } from "../domain/design-system";
import { layoutBounds, type Rect } from "../domain/geometry";
import {
  expandGroupDimensions,
  type selectedGroups,
} from "../domain/group-resize";
import { defaultStyle, fillUsesTextColor } from "../domain/node";
import { findLayer } from "../domain/scene-index";
import { modeKey, sizingMode, supportsOverlap } from "../domain/sizing";
import { compositeSurface } from "../domain/surface-color";
import { ancestors } from "../domain/tree";

const numericRanges: Partial<
  Record<keyof NodeStyle, [min: number, max: number, integer?: boolean]>
> = {
  width: [0, maxLayerDimension],
  height: [0, maxLayerDimension],
  radius: [0, 10000],
  gap: [0, 1000],
  rowGap: [0, 1000],
  padding: [0, 1000],
  strokeWidth: [0, 100],
  opacity: [0, 1],
  blur: [0, 100],
  backdropBlur: [0, 512],
  rotation: [-360, 360],
  fontWeight: [100, 900, true],
  fontSize: [1, 500],
  lineHeight: [1, 1000],
  letterSpacing: [-50, 200],
  columns: [1, 64, true],
  columnSpan: [1, 64, true],
  rowSpan: [1, 64, true],
  gridRowHeight: [1, 10000],
  minColumnWidth: [0, 10000],
};

interface NumberEditContext {
  doc: DesignDocument;
  committed: DesignDocument;
  nodes: readonly DesignNode[];
  ratio: boolean;
  bounds: ReadonlyMap<string, Rect>;
  groupTargets: ReturnType<typeof selectedGroups>;
}

// Preview and commit use the same operation plan. Never compound a preview on itself.
export function numberEdit(
  { doc, committed, nodes, ratio, bounds, groupTargets }: NumberEditContext,
  key: keyof NodeStyle,
) {
  function parentOf(node: DesignNode) {
    const parent = findLayer(doc, node.parentId);
    return parent && resolveNode(doc, parent);
  }
  const group =
    key === "padding"
      ? "insets"
      : key === "radius"
        ? "corners"
        : key === "strokeWidth"
          ? "strokeSides"
          : undefined;
  const overrides =
    group && nodes.some((n) => n.style[group]) ? group : undefined;
  const dimension = key === "width" || key === "height";
  const buildBaseOps = (value: number): Operation[] => {
    const allowNegativeGap =
      key === "gap" && nodes.every((n) => supportsOverlap(n.style));
    const range = numericRanges[key];
    const min = allowNegativeGap ? -1000 : (range?.[0] ?? -Infinity);
    const max = range?.[1] ?? Infinity;
    const clamped = Math.max(
      min,
      Math.min(max, range?.[2] ? Math.round(value) : value),
    );
    const fixedModePatch =
      key === "width" || key === "height"
        ? { [modeKey(key)]: "fixed" as const }
        : {};
    if (ratio && (key === "width" || key === "height") && clamped > 0) {
      const other = key === "width" ? "height" : "width";
      return nodes.map((n) => {
        const b = bounds.get(n.id);
        const curW = (b?.[key] ?? n.style[key]) || 1;
        const curO = b?.[other] ?? n.style[other];
        return {
          type: "update" as const,
          id: n.id,
          patch: {},
          style: {
            [key]: clamped,
            [other]: Math.min(
              maxLayerDimension,
              Math.max(0, Math.round((100 * curO * clamped) / curW) / 100),
            ),
            [modeKey(key)]: "fixed" as const,
            [modeKey(other)]: "fixed" as const,
          },
        };
      });
    }
    return nodes.map((n) => ({
      type: "update" as const,
      id: n.id,
      patch: {},
      style: {
        [key]: clamped,
        ...(overrides && n.style[overrides] ? { [overrides]: undefined } : {}),
        ...(key === "width" || key === "height"
          ? sizingMode(n, parentOf(n), key) !== "fixed"
            ? fixedModePatch
            : {}
          : {}),
      },
    }));
  };
  const buildOps = (value: number) => {
    const ops = buildBaseOps(value);
    return dimension && groupTargets.groups.length
      ? expandGroupDimensions(
          committed,
          groupTargets,
          ops,
          doc === committed ? bounds : layoutBounds(committed),
        )
      : ops;
  };

  return { dimension, overrides, operations: buildOps } as const;
}
export type PaintChannel = "color" | "alpha" | "both";
export type PaintProperty = "base" | "color" | "stroke";
export const fillProperty = (n: DesignNode) =>
  fillUsesTextColor(n) ? "color" : "fill";
export function basePaintActions(nodes: DesignNode[]) {
  const supported =
    nodes.length > 0 &&
    nodes.every(
      (n) =>
        !fillUsesTextColor(n) && !["group", "slice", "vector"].includes(n.type),
    );
  const present = nodes.filter((n) => n.style.fillState !== "none");
  const empty = supported && !present.length;
  const hidden = present.every((n) => n.style.fillState === "hidden");
  const visible = hidden
    ? false
    : present.some((n) => n.style.fillState === "hidden")
      ? ("mixed" as const)
      : true;
  function operations(action: "show" | "hide" | "remove" | "add"): Operation[] {
    if (!supported) return [];
    const targets =
      action === "add"
        ? nodes.filter((n) => n.style.fillState === "none")
        : present;
    return targets.map((n) => {
      const change = action === "add" || action === "remove";
      const style: Partial<NodeStyle> = change
        ? {
            fill: defaultStyle.fill,
            fillOpacity: action === "add" ? 1 : 0,
            fillBlendMode: undefined,
            gradient: undefined,
            fillState: action === "remove" ? "none" : undefined,
          }
        : { fillState: action === "hide" ? "hidden" : undefined };
      return {
        type: "update",
        id: n.id,
        patch: change ? { fillToken: undefined } : {},
        style,
      };
    });
  }
  return { supported, empty, visible, operations };
}

// A single-channel change must preserve mixed values and bindings on the other channel.
export function paintEdit(
  doc: DesignDocument,
  committed: DesignDocument,
  selection: readonly string[],
  property: PaintProperty,
) {
  const keyFor = (n: DesignNode): "color" | "fill" | "stroke" =>
    property === "base" ? fillProperty(n) : property;
  const alphaFor = (n: DesignNode) => `${keyFor(n)}Opacity` as const;
  const currentColor = (n: DesignNode) =>
    (keyFor(n) === "fill" && n.fillToken
      ? (doc.tokens[n.fillToken]?.value ?? n.style.fill ?? "#000000")
      : (n.style[keyFor(n)] ?? "#000000")
    ).toLowerCase();
  const currentAlpha = (n: DesignNode) => n.style[alphaFor(n)] ?? 1;

  const buildColorOps = (color: string, alpha: number, channel: PaintChannel) =>
    committed.nodes
      .filter((layer) => selection.includes(layer.id))
      .flatMap((raw) => {
        const layer = resolveNode(committed, raw);
        const key = keyFor(layer),
          alphaKey = alphaFor(layer);
        const recolor =
          channel !== "alpha" && currentColor(layer) !== color.toLowerCase();
        const fade = channel !== "color" && currentAlpha(layer) !== alpha;
        return recolor || fade
          ? [
              {
                type: "update" as const,
                id: layer.id,
                patch:
                  recolor && key === "fill" ? { fillToken: undefined } : {},
                style: {
                  ...(recolor ? { [key]: color } : {}),
                  ...(fade ? { [alphaKey]: alpha } : {}),
                },
              },
            ]
          : [];
      });

  return { keyFor, currentColor, currentAlpha, operations: buildColorOps };
}
export function contrastBackground(
  doc: DesignDocument,
  node: DesignNode,
  canvasBackground: string,
) {
  const layers = ancestors(doc, node.id).reverse();
  if (node.type === "button") layers.push(node);
  const page = compositeSurface(
    doc.pageBackground ?? canvasBackground,
    doc.pageBackgroundVisible === false ? 0 : (doc.pageBackgroundOpacity ?? 1),
    canvasBackground,
  );
  function paint(index: number, backdrop: string): string {
    if (index === layers.length) return backdrop;
    const layer = visibleBaseFill(resolveNode(doc, layers[index]));
    const style = layer.style;
    let surface = backdrop;
    if (!["text", "group", "slice", "vector"].includes(layer.type)) {
      surface = compositeSurface(
        layer.fillToken
          ? (doc.tokens[layer.fillToken]?.value ?? style.fill)
          : style.fill,
        style.fillOpacity ?? 1,
        backdrop,
      );
      surface = (style.paints ?? []).reduceRight(
        (below, p) =>
          p.visible ? compositeSurface(p.color, p.opacity, below) : below,
        surface,
      );
    }
    // Parent opacity applies after its children have been painted as a group.
    return compositeSurface(
      paint(index + 1, surface),
      style.opacity ?? 1,
      backdrop,
    );
  }
  return paint(0, page);
}

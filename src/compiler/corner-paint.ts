import type { CSSProperties } from "react";
import type { DesignNode } from "../domain/document";
import { cornerProfile, cornerRadii } from "../domain/smooth-corners";
import { strokeEdges, strokeInset } from "../domain/stroke";
import type { CornerPaint } from "../runtime/corner-surface";
import { strokeMask } from "./stroke-paints";
import { rgba } from "./paints";
import type { ContourShadow } from "../domain/stroke-geometry";

export function shadowCss(shadow: ContourShadow) {
  return `${shadow.inset ? "inset " : ""}${shadow.x}px ${shadow.y}px ${shadow.blur}px ${shadow.spread}px ${rgba(shadow.color, shadow.opacity)}`;
}

export function cornerPaint(
  node: DesignNode,
  css: CSSProperties,
): CornerPaint | undefined {
  const s = node.style;
  const separate = "borderShape" in css && typeof css.borderShape === "string";
  if (!separate && !css.clipPath) return;
  const profile = cornerProfile(s);
  if (!profile || s.clipPolygon || node.booleanOperation) return;
  const values = css as Record<string, string | number>;
  const binding = (id: string) =>
    values["--forma-curve-" + id] ?? values["--forma-curve-radius"];
  const radii = cornerRadii(s);
  const bound = ["tl", "tr", "br", "bl"].some((k) => binding(k));
  const dynamic =
    bound ||
    String(values.borderShape ?? values.clipPath).startsWith("shape(") ||
    s.layoutBreakpoints?.some((rule) => rule.radius !== undefined) ||
    typeof css.width === "string" ||
    typeof css.height === "string";
  if (!separate && !dynamic) return;
  const wrap = !!s.clipContent && node.type === "frame";
  const ink = "--forma-curve-stroke" in css && css["--forma-curve-stroke"];
  const mask =
    typeof ink === "string" && ink !== "transparent"
      ? strokeMask(node, !wrap)
      : undefined;
  const shadows = s.shadows?.filter((layer) => layer.visible !== false);
  const native = shadows?.map(shadowCss).join(", ");
  return {
    ...(shadows &&
      native &&
      String(css.boxShadow).endsWith(native) && {
        shadows: {
          native,
          layers: shadows,
          profile,
          radii,
          width: s.width,
          height: s.height,
        },
      }),
    ...(dynamic && {
      dynamic: {
        profile,
        radii,
        ...((mask || s.strokePaints?.length) && {
          outline: {
            strokeAlign: s.strokeAlign,
            strokeSides: s.strokeSides,
            strokeStyle: s.strokeStyle,
            strokeDash: s.strokeDash,
            strokeWidth: s.strokeWidth,
          },
        }),
        ...(bound && {
          sizes: ["tl", "tr", "br", "bl"].map((k, i) => binding(k) ?? radii[i]),
        }),
      },
    }),
    inset: strokeEdges.map((edge) => -strokeInset(s, edge) + "px").join(" "),
    wrap,
    ...(mask && {
      stroke: { ...mask, background: "var(--forma-curve-stroke)" },
    }),
  };
}

import type { CSSProperties } from "react";
import type { DesignNode } from "../domain/document";
import { strokeMaskImage } from "../domain/stroke-geometry";
import { strokeEdges, strokeInset } from "../domain/stroke";
import { gradientCss } from "./paints";
import { subtractBlend } from "./subtract-blend";

export function strokeMask(
  node: DesignNode,
  insideLayout = true,
): CSSProperties | undefined {
  const s = node.style;
  const mask = strokeMaskImage(s, node.type === "ellipse");
  if (!mask) return;
  const { maskImage, outset } = mask;
  return {
    position: "absolute",
    pointerEvents: "none",
    inset: outset
      .map(
        (v, i) =>
          -(v + (insideLayout ? strokeInset(s, strokeEdges[i]) : 0)) + "px",
      )
      .join(" "),
    maskImage,
    maskSize: "100% 100%",
    maskRepeat: "no-repeat",
  };
}

// Stroke width, alignment, individual sides and dashes belong to the outline.
// Every paint on the outline uses the same mask without adding layout borders.
export function strokePaintLayers(
  node: DesignNode,
  variable?: (id: string) => string,
): CSSProperties[] | undefined {
  const s = node.style;
  if (!s.strokePaints?.length || s.strokeVisible === false) return;
  const mask = strokeMask(node);
  if (!mask) return;
  return s.strokePaints
    .filter((p) => p.visible)
    .slice()
    .reverse()
    .map((p) => {
      const blend = p.blendMode === "pass-through" ? undefined : p.blendMode;
      const solid =
        variable && p.colorVariableId
          ? "var(" + variable(p.colorVariableId) + ")"
          : p.color;
      const opacity =
        variable && p.opacityVariableId
          ? "var(" + variable(p.opacityVariableId) + ")"
          : p.opacity;
      const filter =
        blend === "plus-darker" && !p.gradient
          ? subtractBlend(p.color)
          : undefined;
      return {
        ...mask,
        opacity,
        ...(filter
          ? { backdropFilter: filter.css, WebkitBackdropFilter: filter.css }
          : {
              background: p.gradient
                ? gradientCss(p.gradient, 1, variable)
                : solid,
              mixBlendMode: blend as CSSProperties["mixBlendMode"],
            }),
      };
    });
}

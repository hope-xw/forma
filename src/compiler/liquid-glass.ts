import {
  circularFallback,
  cornerLenses,
  cornerProfile,
  cornerRadii,
  smoothCorners,
} from "../domain/smooth-corners";
import type { CSSProperties } from "react";
import type { DesignDocument, DesignNode } from "../domain/document";
import { liquidGlassFor, supportsLiquidGlass } from "../domain/liquid-glass";
import type { LiquidPaint } from "../runtime/FormaRuntime";

// Reuse the same cubic segments as the CSS clip and the SVG silhouette.
export function glassCorner(node: DesignNode, width: number, height: number) {
  const s = node.style;
  const profile = cornerProfile(s);
  if (!profile || node.type === "ellipse") return;
  const radii = cornerRadii(s);
  if (circularFallback(width, height, radii, profile)) return;
  return cornerLenses(
    smoothCorners(width, height, radii, profile),
    width,
    height,
    radii.every((r) => r === radii[0]),
  );
}

/** Shared by the live preview, exported project and static artwork. */
export function liquidGlassSettings(node: DesignNode, doc: DesignDocument) {
  const material = liquidGlassFor(node, doc);
  if (!material?.visible || !supportsLiquidGlass(node)) return;
  const s = node.style,
    t = material.transmission / 100;
  const canSample = s.backdropBlurVisible !== false;
  return {
    ...material,
    canSample,
    refraction: canSample ? material.refraction : 0,
    blur: Number(((s.backdropBlur ?? 14) * Math.pow(1 - t, 1.35)).toFixed(2)),
    // Keep one optical density all the way to the bevel. The curve preserves
    // the legibility of Regular and opens progressively towards Clear.
    density: Number((1 - t * t).toFixed(4)),
    saturation: Number(
      ((s.backdropSaturation ?? 1) * (1 + t * 0.38)).toFixed(2),
    ),
  };
}

/** Derive the live material from the resolved base paint. No foreground layer,
 * hit target, variable binding, or source style is changed by this pass. */
export function liquidGlassPaint(
  node: DesignNode,
  doc: DesignDocument,
  css: CSSProperties,
): LiquidPaint | undefined {
  const s = node.style;
  const material = liquidGlassSettings(node, doc);
  if (
    !material ||
    typeof css.background !== "string" ||
    css.background === "transparent" ||
    css.background.includes("gradient(")
  )
    return;
  const {
    transmission,
    refraction,
    highlight,
    blur,
    density,
    canSample,
    saturation,
  } = material;
  const light = highlight / 100;
  const fill = css.background;
  const colors = [
    saturation !== 1 && "saturate(" + saturation + ")",
    s.backdropBrightness !== undefined &&
      "brightness(" + s.backdropBrightness + ")",
  ]
    .filter(Boolean)
    .join(" ");
  const filter =
    [blur > 0 && "blur(" + blur + "px)", colors].filter(Boolean).join(" ") ||
    "none";
  // The fill may be a scoped CSS variable, including a color-mix with its own
  // alpha. Preserve that expression rather than baking a screenshot of it.
  const tint =
    "color-mix(in srgb, " +
    fill +
    " " +
    Number((density * 100).toFixed(2)) +
    "%, transparent)";
  css.background = "var(--forma-lens-tint, " + tint + ")";
  if (canSample) {
    css.WebkitBackdropFilter = "var(--forma-lens-filter, " + filter + ")";
    css.backdropFilter = "var(--forma-lens-filter, " + filter + ")";
  }
  // Fade the authored stroke towards the clear rim, retaining its geometry.
  if ("--forma-curve-stroke" in css && !s.strokeSides) {
    css["--forma-curve-stroke"] =
      "color-mix(in srgb, " +
      css["--forma-curve-stroke"] +
      " " +
      (100 - transmission) +
      "%, transparent)";
  }
  if (typeof css.border === "string" && !s.strokeSides) {
    css.border = css.border.replace(
      /^(\S+ (?:solid|dashed|dotted) )(.+)$/,
      (_, prefix, color) =>
        prefix +
        "color-mix(in srgb, " +
        color +
        " " +
        (100 - transmission) +
        "%, transparent)",
    );
  }
  // A uniform pair of white inset shadows makes a luminous frame on dark
  // wallpaper. The measured normals supply the only specular highlights.
  if (light > 0)
    css.boxShadow = [
      "0 0.5px 2px rgb(15 18 25 / " + 0.042 * light + ")",
      css.boxShadow,
    ]
      .filter(Boolean)
      .join(", ");
  return {
    base: tint,
    solid: s.fill,
    sample: canSample,
    blur,
    colors,
    shape: String(css.borderRadius),
    ...(((css.clipPath && css.clipPath !== "none") || "borderShape" in css) && {
      clipped: true,
      ...glassCorner(node, s.width, s.height),
    }),
    refraction,
    highlight,
  };
}

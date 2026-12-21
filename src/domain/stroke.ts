import type { NodeStyle } from "./document-schema";
import {
  circularFallback,
  cornerBackdropMask,
  cornerProfile,
  cornerRadii,
  cssCornerShape,
  smoothCorners,
  svgCornerPath,
} from "./smooth-corners";
import { strokeEdges, strokeArtwork } from "./stroke-geometry";
export { strokeEdges, strokeArtwork, roundedContour } from "./stroke-geometry";
type Edge = (typeof strokeEdges)[number];
export function strokeInset(style?: NodeStyle, edge?: Edge) {
  if (
    !style ||
    style.strokeInLayout === false ||
    style.strokeVisible === false ||
    style.strokeAlign === "outside"
  )
    return 0;
  const width = (edge && style.strokeSides?.[edge]) ?? style.strokeWidth ?? 0;
  return style.strokeAlign === "center" ? width / 2 : width;
}
export function smoothCornerCss(
  style: NodeStyle,
  fluid: boolean,
  canClip: boolean,
  dynamicRadius = false,
): Record<string, string> {
  const profile = cornerProfile(style);
  if (!profile) return {};
  const radii = cornerRadii(style);
  const { width, height } = style;
  if (
    !dynamicRadius &&
    (!fluid || !radii.some(Boolean)) &&
    circularFallback(width, height, radii, profile)
  )
    return {};
  const contour = smoothCorners(width, height, radii, profile);
  const shape = cssCornerShape(contour, width, height, fluid);
  const backdrop =
    style.backdropBlurVisible !== false &&
    (style.liquidGlass?.visible ||
      style.backdropBlur ||
      style.backdropSaturation !== undefined ||
      style.backdropBrightness !== undefined);
  const mask =
    backdrop && cornerBackdropMask(width, height, svgCornerPath(contour));
  return canClip
    ? { clipPath: shape, borderRadius: "0px", ...(mask && { maskImage: mask }) }
    : { borderShape: shape, ...(mask && { "--forma-curve-mask": mask }) };
}
// Scaled backing plates in the editor use the same boundary as the content.
export function cornerBacking(
  style: NodeStyle,
  w: number,
  h: number,
  scale = 1,
  clip = true,
) {
  if (!style.corners && !style.cornerSmoothing && !style.cornerCurve)
    return { borderRadius: style.radius * scale };
  const radii = cornerRadii(style).map((r) => r * scale);
  const profile = cornerProfile(style);
  const width = w * scale,
    height = h * scale;
  if (clip && profile && !circularFallback(width, height, radii, profile))
    return {
      clipPath: cssCornerShape(
        smoothCorners(width, height, radii, profile),
        width,
        height,
        false,
      ),
    };
  return {
    borderRadius: style.corners
      ? radii.map((r) => r + "px").join(" ")
      : radii[0],
  };
}
export function strokeCss(
  style: NodeStyle,
  color: string,
  width = String(style.strokeWidth ?? 0) + "px",
  ellipse = false,
  curved = false,
): Record<string, string | number> {
  if (style.strokeVisible === false) return { border: 0 };
  const dash = style.strokeDash?.trim();
  const line = dash ? "dashed" : (style.strokeStyle ?? "solid");
  const decorative = style.strokeInLayout === false;
  const center = style.strokeAlign === "center";
  const inside = !style.strokeAlign || style.strokeAlign === "inside";
  if (style.strokeSides || dash || curved) {
    const css: Record<string, string | number> = {
      borderStyle: line,
      borderColor: color,
    };
    for (const edge of strokeEdges) {
      const value = style.strokeSides?.[edge];
      const edgeWidth = value === undefined ? width : value + "px";
      css["border" + edge[0].toUpperCase() + edge.slice(1) + "Width"] =
        decorative
          ? 0
          : inside
            ? edgeWidth
            : center
              ? "calc(" + edgeWidth + " / 2)"
              : 0;
    }
    if (curved) {
      // Reserve layout space, but paint the stroke along the shared SVG
      // contour. A CSS border would still round the corners with circles.
      css.borderStyle = "solid";
      css.borderColor = "transparent";
      css["--forma-curve-stroke"] = color;
      return css;
    }
    if (decorative || dash || !inside) {
      const { width: w, height: h } = style;
      const variableColor = color.includes("var(");
      const ink = variableColor ? (style.stroke ?? style.color) : color;
      const { body, outset } = strokeArtwork(style, w, h, ink, ellipse);
      const [top, right, bottom, left] = outset;
      const image = `<svg xmlns="http://www.w3.org/2000/svg" width="${w + left + right}" height="${h + top + bottom}" viewBox="${-left} ${-top} ${w + left + right} ${h + top + bottom}" preserveAspectRatio="none"><g opacity="${variableColor ? (style.strokeOpacity ?? 1) : 1}">${body}</g></svg>`;
      css.borderColor = "transparent";
      css.borderImageSource =
        'url("data:image/svg+xml,' + encodeURIComponent(image) + '")';
      css.borderImageSlice = "0 fill";
      css.borderImageWidth = 0;
      css.borderImageOutset = outset.map((n) => n + "px").join(" ");
    }
    return css;
  }
  if (decorative && center && line === "solid") {
    // Chromium rounds CSS outlines to device pixels. Two zero-blur shadows
    // paint an odd-width stroke evenly across the edge without changing layout.
    const half = "calc(" + width + " / 2)";
    return {
      border: 0,
      "--forma-center-stroke":
        "inset 0 0 0 " + half + " " + color + ", 0 0 0 " + half + " " + color,
    };
  }
  if (decorative)
    return {
      border: 0,
      outline: width + " " + line + " " + color,
      outlineOffset: inside
        ? "calc(" + width + " * -1)"
        : center
          ? "calc(" + width + " / -2)"
          : 0,
    };
  if (inside) return { border: width + " " + line + " " + color };
  return {
    border: center ? "calc(" + width + " / 2) solid transparent" : 0,
    outline: width + " " + line + " " + color,
    outlineOffset: center ? "calc(" + width + " / -2)" : 0,
  };
}

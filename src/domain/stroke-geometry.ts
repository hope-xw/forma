import {
  cornerProfile,
  cornerRadii,
  smoothCorners,
  svgCornerPath,
  type CurveOptions,
  type RadiusStyle,
} from "./smooth-corners";
export const strokeEdges = ["top", "right", "bottom", "left"] as const;
type Edge = (typeof strokeEdges)[number];

// A standalone React export needs the stroke metrics, never the document schema.
export type StrokeMetrics = {
  strokeWidth?: number;
  strokeSides?: Partial<Record<Edge, number>>;
  strokeStyle?: "solid" | "dashed" | "dotted" | "double";
  strokeAlign?: "inside" | "center" | "outside";
  strokeVisible?: boolean;
  strokeDash?: string;
};
type StrokeShape = CurveOptions & RadiusStyle & StrokeMetrics;

export type ContourShadow = {
  x: number;
  y: number;
  blur: number;
  spread: number;
  inset: boolean;
  color: string;
  opacity: number;
};

// The SVG export and browser border image both subtract the original
// silhouette. Transparent glass must not show its own shadow through it.
export function shadowPrimitives({ spread, blur, x, y, inset }: ContourShadow) {
  const morphology = spread
    ? `<feMorphology operator="${spread > 0 !== inset ? "dilate" : "erode"}" radius="${Math.abs(spread)}"/>`
    : "";
  return (
    morphology +
    `<feGaussianBlur stdDeviation="${blur / 2}"/><feOffset dx="${x}" dy="${y}" result="offset"/>` +
    `<feComposite in="${inset ? "SourceAlpha" : "offset"}" in2="${inset ? "offset" : "SourceAlpha"}" operator="out" result="shadow"/>`
  );
}

// A border-image outset does not change layout, scroll extents or hit
// testing. Use one image for a stack of shadows in each paint phase.
export function contourShadowImage(
  layers: ContourShadow[],
  width: number,
  height: number,
  d: string,
) {
  if (!layers.length || !width || !height) return;
  const expand = (axis: "x" | "y") =>
    Math.ceil(
      Math.max(
        ...layers.map(
          (s) => Math.abs(s[axis]) + s.blur * 2 + Math.abs(s.spread) + 1,
        ),
      ),
    );
  const x = expand("x"),
    y = expand("y");
  const w = width + x * 2,
    h = height + y * 2;
  const body = layers
    .slice()
    .reverse()
    .map((s, i) => {
      const ink = /^(?:#[\da-f]{6}|color\(display-p3 [\d.e+\- ]+\))$/i.test(
        s.color,
      )
        ? s.color
        : "#000000";
      return `<filter id="f${i}" filterUnits="userSpaceOnUse" x="${-x}" y="${-y}" width="${w}" height="${h}">${shadowPrimitives(s)}<feFlood flood-color="${ink}" flood-opacity="${s.opacity}"/><feComposite in2="shadow" operator="in"/></filter><path filter="url(#f${i})" d="${d}"/>`;
    })
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${-x} ${-y} ${w} ${h}" preserveAspectRatio="none">${body}</svg>`;
  return {
    borderImageSource:
      'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")',
    borderImageSlice: "0 fill",
    borderImageWidth: 0,
    borderImageOutset: y + "px " + x + "px",
  };
}

export function roundedContour(
  w: number,
  h: number,
  style: StrokeShape,
  ellipse = false,
  offset = 0,
) {
  const x = offset,
    y = offset,
    right = w - offset,
    bottom = h - offset;
  if (ellipse) {
    const rx = Math.max(0, w / 2 - offset),
      ry = Math.max(0, h / 2 - offset);
    return `M${x} ${h / 2}a${rx} ${ry} 0 1 1 ${2 * rx} 0a${rx} ${ry} 0 1 1 ${-2 * rx} 0Z`;
  }
  const radii = cornerRadii(style, offset);
  const profile = cornerProfile(style);
  if (profile && radii.some(Boolean))
    return svgCornerPath(smoothCorners(w, h, radii, profile, offset));
  const [a, b, c1, d] = radii;
  const factor = Math.max(
    0,
    Math.min(
      1,
      (right - x) / (a + b || 1),
      (right - x) / (c1 + d || 1),
      (bottom - y) / (a + d || 1),
      (bottom - y) / (b + c1 || 1),
    ),
  );
  const [tl, tr, br, bl] = radii.map((r) => r * factor);
  const arc = (r: number, x: number, y: number) =>
    r ? `A${r} ${r} 0 0 1 ${x} ${y}` : `L${x} ${y}`;
  return `M${x + tl} ${y}H${right - tr}${arc(tr, right, y + tr)}V${bottom - br}${arc(br, right - br, bottom)}H${x + bl}${arc(bl, x, bottom - bl)}V${y + tl}${arc(tl, x + tl, y)}Z`;
}

// SVG contour shared by static exports and CSS border images. Each edge owns
// its corner up to the diagonal, so unequal widths meet without overlapping.
export function strokeArtwork(
  style: StrokeShape,
  w: number,
  h: number,
  color: string,
  ellipse = false,
  id = "stroke",
) {
  const widths = strokeEdges.map(
    (edge) => style.strokeSides?.[edge] ?? style.strokeWidth ?? 0,
  );
  const factor =
    style.strokeAlign === "outside"
      ? 1
      : style.strokeAlign === "center"
        ? 0.5
        : 0;
  const outset = widths.map((n) => n * factor);
  if (style.strokeVisible === false || !widths.some(Boolean))
    return { body: "", outset: [0, 0, 0, 0] };
  const uniform = widths.every((n) => n === widths[0]);
  if (
    !uniform &&
    !ellipse &&
    !cornerRadii(style).some(Boolean) &&
    !style.strokeDash?.trim() &&
    (!style.strokeStyle || style.strokeStyle === "solid")
  ) {
    // The inner corners follow the actual adjacent widths. A lone horizontal
    // side reaches both ends, including where its neighbours are zero-width.
    const [t, r, b, l] = outset;
    const [it, ir, ib, il] = widths.map((v, i) => v - outset[i]);
    const outer = `M${-l} ${-t}H${w + r}V${h + b}H${-l}Z`;
    const inner =
      il + ir < w && it + ib < h
        ? `M${il} ${it}H${w - ir}V${h - ib}H${il}Z`
        : "";
    return {
      body: `<path d="${outer}${inner}" fill-rule="evenodd" fill="${color}"/>`,
      outset,
    };
  }
  const extent = Math.max(...widths);
  const corners = [
    [-extent, -extent],
    [w + extent, -extent],
    [w + extent, h + extent],
    [-extent, h + extent],
  ];
  // Straight sides meet at 45-degree bisectors. A wide, very shallow line
  // has a horizontal medial segment, rather than four wedges at its centre.
  const depth = Math.min(w, h) / 2;
  const joins = [
    [depth, depth],
    [w - depth, depth],
    [w - depth, h - depth],
    [depth, h - depth],
  ];
  const body = widths
    .map((width, i) => {
      if (!width || (uniform && i)) return "";
      const clip = id + i;
      const dash = style.strokeDash?.trim();
      const pattern =
        dash &&
        dash
          .split(/[ ,]+/)
          .every((n) => /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(n))
          ? dash
          : style.strokeStyle === "dashed"
            ? `${3 * width} ${2 * width}`
            : style.strokeStyle === "dotted"
              ? `0 ${2 * width}`
              : undefined;
      const path = (offset: number, thickness: number) =>
        `<path d="${roundedContour(w, h, style, ellipse, offset)}" fill="none" stroke="${color}" stroke-width="${thickness}"${pattern ? ` stroke-dasharray="${pattern}"` : ""}${style.strokeStyle === "dotted" ? ' stroke-linecap="round"' : ""}/>`;
      const center = width * (0.5 - factor);
      if (
        uniform &&
        !pattern &&
        style.strokeStyle !== "double" &&
        (style.cornerCurve === "continuous" ||
          (style.cornerSmoothingModel === "figma" &&
            style.cornerCurve !== "squircle")) &&
        !style.corners &&
        style.radius >= Math.min(w, h) / 2 &&
        !ellipse
      ) {
        const widthInside = Math.max(0, w - 2 * center),
          heightInside = Math.max(0, h - 2 * center);
        return `<rect x="${center}" y="${center}" width="${widthInside}" height="${heightInside}" rx="${Math.min(widthInside, heightInside) / 2}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
      }
      const contour =
        style.strokeStyle === "double" && !pattern
          ? path(center - width / 3, width / 3) +
            path(center + width / 3, width / 3)
          : path(center, width);
      return uniform
        ? contour
        : `<defs><clipPath id="${clip}"><polygon points="${corners[i]} ${corners[(i + 1) % 4]} ${joins[(i + 1) % 4]} ${joins[i]}"/></clipPath></defs><g clip-path="url(#${clip})">${contour}</g>`;
    })
    .join("");
  return { body, outset };
}

export function strokeMaskImage(
  s: StrokeShape & { width: number; height: number },
  ellipse = false,
) {
  const { body, outset } = strokeArtwork(
    s,
    s.width,
    s.height,
    "white",
    ellipse,
  );
  if (!body) return;
  const [t, r, b, l] = outset,
    w = s.width + l + r,
    h = s.height + t + b;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    w +
    '" height="' +
    h +
    '" viewBox="' +
    [-l, -t, w, h].join(" ") +
    '" preserveAspectRatio="none">' +
    body +
    "</svg>";
  const maskImage = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';

  return { maskImage, outset };
}

import type { CSSProperties, ReactNode } from "react";
import {
  cornerLenses,
  cornerBackdropMask,
  smoothCorners,
  svgCornerPath,
  type CornerProfile,
} from "../domain/smooth-corners";
import type { LiquidPaint } from "./LiquidGlass";
import {
  strokeMaskImage,
  contourShadowImage,
  type ContourShadow,
  type StrokeMetrics,
} from "../domain/stroke-geometry";

export interface CornerPaint {
  dynamic?: {
    profile: CornerProfile;
    radii: number[];
    sizes?: (number | string)[];
    outline?: StrokeMetrics;
  };
  inset: string;
  wrap: boolean;
  stroke?: CSSProperties;
  shadows?: {
    width: number;
    height: number;
    profile: CornerProfile;
    radii: number[];
    native: string;
    layers: ContourShadow[];
  };
}

export interface CornerSize {
  width: number;
  height: number;
  radii?: number[];
}

// CSS variables can be calc() expressions. Let the layout engine resolve
// them in the layer's own scope. The zero-sized wrapper cannot affect flow
// or scrolling. ResizeObserver subscribes only to responsive surfaces.
export function cornerProbes(sizes?: (number | string)[]) {
  if (!sizes) return null;
  return (
    <span
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        width: 0,
        height: 0,
        overflow: "hidden",
        visibility: "hidden",
        pointerEvents: "none",
      }}
    >
      {sizes.map((width, i) => (
        <span
          data-corner-measure=""
          key={i}
          style={{ position: "absolute", width, height: 1 }}
        />
      ))}
    </span>
  );
}

export function fitCorners(
  style: CSSProperties,
  paint: CornerPaint | undefined,
  size: CornerSize | undefined,
  radius: number | undefined,
  liquid?: LiquidPaint,
) {
  const dynamic = paint?.dynamic;
  if (!dynamic || !size?.width || !size.height) return { liquid };
  const { width, height } = size;
  const radii =
    radius !== undefined
      ? [radius, radius, radius, radius]
      : (size.radii ?? dynamic.radii);
  const commands = smoothCorners(width, height, radii, dynamic.profile);
  const contour = svgCornerPath(commands);
  const path = "path('" + contour + "') border-box";
  if ("borderShape" in style) {
    style.borderShape = path;
    if ("--forma-curve-mask" in style)
      style["--forma-curve-mask"] = cornerBackdropMask(width, height, contour);
    style.borderRadius = radii.map((r) => r + "px").join(" ");
  } else {
    style.clipPath = path;
    if (style.maskImage && style.backdropFilter)
      style.maskImage = cornerBackdropMask(width, height, contour);
    style.borderRadius = "0px";
  }
  const { profile, outline } = dynamic;
  const [tl, tr, br, bl] = radii;
  // Rebuild masks in local pixels. Stretching the original SVG with the
  // box would distort both the corner radius and the stroke thickness.
  const mask =
    outline &&
    strokeMaskImage({
      ...outline,
      width,
      height,
      radius: tl,
      corners: radii.every((r) => r === tl) ? undefined : { tl, tr, br, bl },
      ...(typeof profile === "string"
        ? { cornerCurve: profile }
        : {
            cornerCurve: "custom",
            cornerSmoothing: profile.smoothing,
            cornerSmoothingModel: profile.symmetric ? "figma" : undefined,
          }),
    })?.maskImage;
  return {
    mask,
    geometry: { width, height, contour },
    liquid: liquid && {
      ...liquid,
      corner: undefined,
      corners: undefined,
      ...cornerLenses(
        commands,
        width,
        height,
        radii.every((r) => r === radii[0]),
      ),
    },
  };
}

function separateShadows(
  style: CSSProperties,
  paint: CornerPaint,
  fit?: ReturnType<typeof fitCorners>,
) {
  const sh = paint.shadows;
  if (
    !sh ||
    typeof style.boxShadow !== "string" ||
    !style.boxShadow.endsWith(sh.native)
  )
    return;
  const { width, height, contour } = fit?.geometry ?? {
    width: sh.width,
    height: sh.height,
    contour: svgCornerPath(
      smoothCorners(sh.width, sh.height, sh.radii, sh.profile),
    ),
  };
  if (!width || !height) return;
  // Keep any additional elevation contributed by the glass material.
  const remaining = style.boxShadow
    .slice(0, -sh.native.length)
    .replace(/, $/, "");
  if (remaining) style.boxShadow = remaining;
  else delete style.boxShadow;
  const layers = sh.layers;
  function layer(inset: boolean): CSSProperties | undefined {
    const image = contourShadowImage(
      layers.filter((s) => s.inset === inset),
      width,
      height,
      contour,
    );
    if (!image) return;
    return {
      position: "absolute",
      pointerEvents: "none",
      inset: inset === paint.wrap ? paint.inset : 0,
      ...image,
    };
  }
  return { outside: layer(false), inside: layer(true) };
}

export function fitStrokePaints(layers?: CSSProperties[], mask?: string) {
  return mask
    ? layers?.map((layer) => ({ ...layer, maskImage: mask }))
    : layers;
}

// Safari cannot rely on border-shape. Clip just the face when children
// are allowed to overflow. For a clipping frame the inner box also owns
// layout, leaving shadow and outside stroke on the uncut parent.
export function splitCornerSurface(
  style: CSSProperties,
  paint?: CornerPaint,
  fit?: ReturnType<typeof fitCorners>,
) {
  if (
    !paint ||
    !("borderShape" in style) ||
    typeof style.borderShape !== "string"
  )
    return;
  // WebKit can composite later siblings into a nested backdrop filter.
  // Keep the native blur on their common parent so foreground text and
  // badges stay sharp. The tint and projected lens retain the exact clip.
  const parentBlur =
    !paint.wrap &&
    typeof CSS !== "undefined" &&
    CSS.supports?.("-webkit-backdrop-filter", "blur(1px)");
  const face: CSSProperties = {
    clipPath: style.borderShape,
    background: style.background,
  };
  // The host must never mask overflowing children, badges or outer shadows.
  if (
    "--forma-curve-mask" in style &&
    typeof style["--forma-curve-mask"] === "string"
  ) {
    face.maskImage = style["--forma-curve-mask"];
    delete style["--forma-curve-mask"];
  }
  delete style.borderShape;
  style.background = "transparent";
  if (!parentBlur) {
    face.backdropFilter = style.backdropFilter;
    face.WebkitBackdropFilter = style.WebkitBackdropFilter;
    delete style.backdropFilter;
    delete style.WebkitBackdropFilter;
  }
  if (!paint.wrap) {
    // A button can contain a bare text run. Place the positioned face
    // behind in-flow content without sending it behind sibling layers.
    style.isolation = "isolate";
    Object.assign(face, {
      position: "absolute",
      zIndex: -1,
      pointerEvents: "none",
      inset: paint.inset,
    });
  } else {
    Object.assign(face, {
      position: "relative",
      width: "100%",
      height: "100%",
      flexShrink: 0,
      boxSizing: "border-box",
      display: style.display,
    });
    for (const key of Object.keys(style)) {
      if (
        !/^(?:padding|overflow|border(?!Radius)|flexDirection|flexWrap|alignItems|alignContent|justifyContent|justifyItems|gap|columnGap|rowGap|gridTemplate|gridAuto)/.test(
          key,
        )
      )
        continue;
      Object.assign(face, { [key]: style[key as keyof CSSProperties] });
      delete style[key as keyof CSSProperties];
    }
    if (style.display !== "none") style.display = "block";
  }
  const mask = fit?.mask;
  return {
    face,
    ...paint,
    ...separateShadows(style, paint, fit),
    stroke:
      mask && paint.stroke
        ? { ...paint.stroke, maskImage: mask }
        : paint.stroke,
  };
}

export function paintCorners(
  surface: ReturnType<typeof splitCornerSurface>,
  backdrop: ReactNode,
  content: ReactNode,
) {
  if (!surface)
    return (
      <>
        {backdrop}
        {content}
      </>
    );
  const { face, stroke, wrap, outside, inside } = surface;
  const inner = inside && (
    <span data-corner-shadow="inset" aria-hidden="true" style={inside} />
  );
  return (
    <>
      {outside && (
        <span data-corner-shadow="outer" aria-hidden="true" style={outside} />
      )}
      {wrap ? (
        <div data-corner-face="" style={face}>
          {backdrop}
          {inner}
          {content}
        </div>
      ) : (
        <span data-corner-face="" aria-hidden="true" style={face}>
          {backdrop}
          {inner}
        </span>
      )}
      {stroke && (
        <span data-corner-stroke="" aria-hidden="true" style={stroke} />
      )}
      {!wrap && content}
    </>
  );
}

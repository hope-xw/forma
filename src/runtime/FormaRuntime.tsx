import { LiquidGlass } from "./LiquidGlass";
import { cornerProbes, paintCorners } from "./CornerSurface";
import {
  fitCorners,
  fitStrokePaints,
  splitCornerSurface,
} from "./corner-surface";
import { useContainerLayout as useMeasuredContainer } from "./runtime-layout";
export { LiquidGlass, lensFor, type LiquidPaint } from "./LiquidGlass";
import {
  vectorFillMask,
  vectorPathProps,
  vectorSurfaceStyle,
  type DesignNodeProps,
  type GlassSample,
  type RuntimeNode,
} from "./runtime-model";

import {
  useSourceGlyphs,
  usePaintedTextLayout,
  useGlassLayer,
  useVectorCoverage,
} from "./runtime-layout";
import { useDesignControls } from "./runtime-controls";
import {
  createContext,
  Fragment,
  useId,
  useContext,
  type CSSProperties,
  type ComponentType,
  type ReactNode,
} from "react";
export {
  vectorFillMask,
  vectorPathProps,
  vectorSurfaceStyle,
} from "./runtime-model";
export type {
  DesignNodeProps,
  RuntimeControl,
  RuntimeNode,
  GlassSample,
  VariantAppearance,
  VariantState,
  DesignAction,
} from "./runtime-model";
export { InteractionContext } from "./runtime-controls";
export { RuntimeHostContext, type RuntimeHost } from "./runtime-host";
export function useContainerLayout(
  ...args: Parameters<typeof useMeasuredContainer>
) {
  const layout = useMeasuredContainer(...args);
  return { ...layout, probes: cornerProbes(layout.probeSizes) };
}
export {
  instanceTemplate,
  applyVariantAppearance,
  variantSpringEasing,
} from "./runtime-controls";
const hitArea: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  padding: 0,
  margin: 0,
  border: 0,
  borderRadius: "inherit",
  background: "transparent",
  color: "transparent",
  cursor: "pointer",
  font: "inherit",
};
export const ImageResources = createContext<Record<string, { data: string }>>(
  {},
);
// stackPaints emits the visible overlays first and the base fill last. Split
// only between layers, since gradients and token expressions also use commas.
export function separateImageOverlay(style: CSSProperties) {
  const background = style.background;
  if (typeof background !== "string") return;
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < background.length; i++) {
    if (background[i] === "(") depth++;
    else if (background[i] === ")") depth--;
    else if (background[i] === "," && depth === 0) {
      parts.push(background.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(background.slice(start).trim());
  if (parts.length < 2) return;
  // A 4-quadrant diamond gradient occupies 4 contiguous layers at the tail.
  const isDiamondQuad = (chunk: string) =>
    chunk.endsWith("/ 50% 50% no-repeat");
  const baseCount =
    parts.length >= 4 && parts.slice(-4).every(isDiamondQuad) ? 4 : 1;
  if (parts.length <= baseCount) return;
  style.background = parts.slice(-baseCount).join(", ");
  style.isolation = "isolate";
  return parts.slice(0, -baseCount).join(", ");
}
function NativeTextLines({
  layout,
  phase,
}: {
  layout: NonNullable<RuntimeNode["sourceTextLayout"]>;
  phase: { x: number; y: number };
}) {
  return (
    <>
      {layout.lines.map((line, i) => (
        <text
          key={i}
          fill="currentColor"
          style={{ whiteSpace: "pre", letterSpacing: 0 }}
        >
          {[...line.text].map((c, j) => (
            <tspan key={j} x={line.x[j] + phase.x} y={line.y + phase.y}>
              {c}
            </tspan>
          ))}
        </text>
      ))}
    </>
  );
}
function TextWithSourceGlyphs({
  text,
  shape,
  style,
}: {
  text: string;
  shape: NonNullable<
    RuntimeNode["sourceTextShape"] | RuntimeNode["sourceTextLayout"]
  >;
  style?: CSSProperties;
}) {
  const { ref, matches, coverage, maskId, vectorRef, phase } =
    useSourceGlyphs(shape);
  return (
    <>
      <span ref={ref} style={{ ...style, opacity: matches ? 0 : undefined }}>
        {text}
      </span>
      {matches && (
        <svg
          data-source-glyphs=""
          aria-hidden="true"
          width={shape.width}
          height={shape.height}
          viewBox={`0 0 ${shape.width} ${shape.height}`}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            overflow: "visible",
            pointerEvents: "none",
          }}
        >
          {"lines" in shape ? (
            <NativeTextLines layout={shape} phase={phase} />
          ) : (
            <>
              <path
                ref={vectorRef}
                d={shape.d}
                fill="currentColor"
                opacity={coverage ? 0 : 1}
              />
              {coverage && (
                <>
                  <mask
                    id={maskId}
                    maskUnits="userSpaceOnUse"
                    x={0}
                    y={0}
                    width={Math.ceil(shape.width)}
                    height={Math.ceil(shape.height)}
                  >
                    <image
                      href={coverage}
                      width={Math.ceil(shape.width)}
                      height={Math.ceil(shape.height)}
                    />
                  </mask>
                  <rect
                    width={Math.ceil(shape.width)}
                    height={Math.ceil(shape.height)}
                    fill="currentColor"
                    mask={`url(#${maskId})`}
                  />
                </>
              )}
            </>
          )}
        </svg>
      )}
    </>
  );
}

// Keep the selectable DOM text responsible for wrapping. Clip backdrop effects and
// multiple fill passes to the same shaped lines, including their selected font.
function PaintedText({
  text,
  parts,
  style,
  inkPaints,
  inkShadows,
  sourceTextLayout,
  sourceTextShape,
  backdrop,
}: Pick<
  RuntimeNode,
  | "text"
  | "parts"
  | "inkPaints"
  | "inkShadows"
  | "sourceTextLayout"
  | "sourceTextShape"
> & {
  style?: CSSProperties;
  backdrop?: string;
}) {
  const { ref, clip, usesLayout, phase, lines } = usePaintedTextLayout(
    text,
    parts,
    sourceTextLayout,
    sourceTextShape,
    style,
  );
  const clipped: CSSProperties = {
    position: "absolute",
    inset: 0,
    clipPath: `url(#${clip})`,
    pointerEvents: "none",
  };
  const glyphs =
    usesLayout && sourceTextLayout ? (
      <NativeTextLines layout={sourceTextLayout} phase={phase} />
    ) : usesLayout && sourceTextShape ? (
      <path d={sourceTextShape.d} fill="currentColor" />
    ) : (
      lines.map((line, i) => (
        <text
          key={i}
          x={line.x}
          y={line.y}
          textLength={line.width}
          lengthAdjust="spacingAndGlyphs"
          style={line.style}
        >
          {line.text}
        </text>
      ))
    );
  const shadows = (inset: boolean) =>
    inkShadows
      ?.map((shadow, i) => {
        if (shadow.inset !== inset || !lines.length) return null;
        const filter = clip + "-shadow-" + i;
        const blend =
          shadow.blendMode === "pass-through"
            ? undefined
            : (shadow.blendMode as CSSProperties["mixBlendMode"]);
        const subtract =
          blend === "plus-darker" && /^#([a-f\d]{2})\1\1$/i.test(shadow.color)
            ? 1 - parseInt(shadow.color.slice(1, 3), 16) / 255
            : undefined;
        const shadowFilter = (
          <filter
            id={filter}
            x="-150%"
            y="-150%"
            width="400%"
            height="400%"
            colorInterpolationFilters="sRGB"
          >
            {shadow.spread !== 0 && (
              <feMorphology
                in="SourceAlpha"
                operator={shadow.spread > 0 !== inset ? "dilate" : "erode"}
                radius={Math.abs(shadow.spread)}
                result="spread"
              />
            )}
            <feGaussianBlur
              in={shadow.spread ? "spread" : "SourceAlpha"}
              stdDeviation={shadow.blur / 2}
            />
            <feOffset dx={shadow.x} dy={shadow.y} result="offset" />
            {subtract !== undefined && !inset && (
              <feComposite
                in="offset"
                in2="SourceAlpha"
                operator="out"
                result="exterior"
              />
            )}
            {inset && (
              <feComposite
                in="SourceAlpha"
                in2="offset"
                operator="out"
                result="inner"
              />
            )}
            <feFlood
              floodColor={subtract !== undefined ? "white" : shadow.color}
              floodOpacity={shadow.opacity}
            />
            <feComposite
              in2={
                inset ? "inner" : subtract !== undefined ? "exterior" : "offset"
              }
              operator="in"
            />
          </filter>
        );
        if (subtract !== undefined) {
          const mask = filter + "-mask";
          const extent = Math.ceil(
            Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) +
              shadow.blur * 2 +
              Math.abs(shadow.spread),
          );
          const adjust = 1 + 2 * subtract,
            backdropFilter = `brightness(${1 / adjust}) contrast(${adjust})`;
          return (
            <span
              aria-hidden="true"
              key={filter}
              style={{
                position: "absolute",
                inset: -extent,
                pointerEvents: "none",
              }}
            >
              <svg
                aria-hidden="true"
                width="100%"
                height="100%"
                style={{ position: "absolute", inset: 0, color: "black" }}
              >
                <defs>
                  {shadowFilter}
                  <mask
                    id={mask}
                    maskUnits="userSpaceOnUse"
                    x="0"
                    y="0"
                    width="100%"
                    height="100%"
                    style={{ maskType: "alpha" }}
                  >
                    <g transform={`translate(${extent},${extent})`}>
                      <g filter={`url(#${filter})`}>{glyphs}</g>
                    </g>
                  </mask>
                </defs>
              </svg>
              <span
                style={{
                  position: "absolute",
                  inset: 0,
                  maskImage: `url(#${mask})`,
                  WebkitMaskImage: `url(#${mask})`,
                  backdropFilter,
                  WebkitBackdropFilter: backdropFilter,
                }}
              />
            </span>
          );
        }
        return (
          <svg
            key={filter}
            aria-hidden="true"
            width="100%"
            height="100%"
            style={{
              position: "absolute",
              inset: 0,
              overflow: "visible",
              pointerEvents: "none",
              mixBlendMode: blend,
              color: "black",
            }}
          >
            <defs>{shadowFilter}</defs>
            <g filter={`url(#${filter})`}>{glyphs}</g>
          </svg>
        );
      })
      .reverse();
  return (
    <>
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        style={{ position: "absolute", pointerEvents: "none" }}
      >
        <defs>
          <clipPath id={clip} clipPathUnits="userSpaceOnUse">
            {glyphs}
          </clipPath>
        </defs>
      </svg>
      {shadows(false)}
      {backdrop && (
        <span
          aria-hidden="true"
          style={{
            ...clipped,
            backdropFilter: backdrop,
            WebkitBackdropFilter: backdrop,
          }}
        />
      )}
      <span
        ref={ref}
        style={{
          ...style,
          ...((inkPaints?.length && lines.length) || usesLayout
            ? { opacity: 0 }
            : {}),
        }}
      >
        {parts
          ? parts.map((p, i) => (
              <span key={i} style={p.style}>
                {p.text}
              </span>
            ))
          : text}
        {(!text || text.endsWith("\n")) && <br />}
      </span>
      {usesLayout && !inkPaints?.length && (
        <svg
          aria-hidden="true"
          width="100%"
          height="100%"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            overflow: "visible",
          }}
        >
          {glyphs}
        </svg>
      )}
      {lines.length > 0 &&
        inkPaints?.map((p, i) => (
          <span
            key={i}
            aria-hidden="true"
            style={{
              ...clipped,
              background: p.background,
              mixBlendMode: p.blend,
              backdropFilter: p.backdropFilter,
              WebkitBackdropFilter: p.backdropFilter,
              opacity: p.opacity,
            }}
          />
        ))}
      {shadows(true)}
    </>
  );
}

export function LayerText({
  text,
  parts,
  sourceTextShape,
  sourceTextLayout,
  inkPaints,
  inkShadows,
  backdrop,
  style,
}: Pick<
  RuntimeNode,
  | "text"
  | "parts"
  | "sourceTextShape"
  | "sourceTextLayout"
  | "inkPaints"
  | "inkShadows"
> & {
  backdrop?: string;
  style?: CSSProperties;
}) {
  // Native shadows follow shaped glyphs and stay behind the text. An
  // absolutely positioned SVG paints over the ink of an unpositioned span.
  // Reserve it for spread, inset, blend modes and custom glyph geometry.
  if (
    !backdrop &&
    !inkPaints?.length &&
    !sourceTextLayout &&
    !sourceTextShape &&
    !parts?.length &&
    inkShadows?.length &&
    inkShadows.every(
      (s) =>
        /^#[0-9a-f]{6}$/i.test(s.color) &&
        !s.inset &&
        !s.spread &&
        (!s.blendMode ||
          s.blendMode === "normal" ||
          s.blendMode === "pass-through"),
    )
  ) {
    const textShadow = inkShadows
      .map((s) => {
        const alpha = Math.round(s.opacity * 255)
          .toString(16)
          .padStart(2, "0");
        return s.x + "px " + s.y + "px " + s.blur + "px " + s.color + alpha;
      })
      .join(", ");
    return (
      <span style={{ ...style, textShadow }}>
        {text}
        {(!text || text.endsWith("\n")) && <br />}
      </span>
    );
  }
  if (backdrop || inkPaints?.length || inkShadows?.length) {
    return (
      <PaintedText
        text={text}
        parts={parts}
        style={style}
        backdrop={backdrop}
        sourceTextLayout={
          sourceTextLayout?.text === text && !parts?.length
            ? sourceTextLayout
            : undefined
        }
        sourceTextShape={
          sourceTextShape?.text === text && !parts?.length
            ? sourceTextShape
            : undefined
        }
        inkPaints={inkPaints}
        inkShadows={inkShadows}
      />
    );
  }
  const sourceGlyphs = sourceTextLayout ?? sourceTextShape;
  if (sourceGlyphs && text === sourceGlyphs.text && !parts?.length) {
    return (
      <TextWithSourceGlyphs text={text} shape={sourceGlyphs} style={style} />
    );
  }
  return (
    <span style={style}>
      {parts
        ? parts.map((part, i) => (
            <span key={i} style={part.style}>
              {part.text}
            </span>
          ))
        : text}
      {(!text || text.endsWith("\n")) && <br />}
    </span>
  );
}
function MaskScope({
  mask,
  children,
}: {
  mask: NonNullable<RuntimeNode["siblingMask"]>;
  children: ReactNode;
}) {
  const images = useContext(ImageResources),
    src =
      mask.source ?? (mask.assetId ? images[mask.assetId]?.data : undefined);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        ...mask.style,
        ...(src ? { maskImage: `url(${JSON.stringify(src)})` } : {}),
      }}
    >
      {children}
    </div>
  );
}
export function maskSiblings(
  items: {
    id: string;
    mask?: RuntimeNode["siblingMask"];
    content: ReactNode;
  }[],
) {
  if (!items.some((i) => i.mask)) return items.map((i) => i.content);
  const results: ReactNode[] = [];
  let range: ReactNode[] = [];
  let source: (typeof items)[number] | undefined;
  const finish = () => {
    if (source?.mask)
      results.push(
        <MaskScope key={source.id} mask={source.mask}>
          {range}
        </MaskScope>,
      );
    else results.push(...range);
    range = [];
  };
  for (const item of items) {
    if (item.mask) {
      finish();
      source = item;
    } else range.push(item.content);
  }
  finish();
  return results;
}
// SVG filter inputs inherit CSS variables from the owning node. Arithmetic
// blends use opaque RGB, then apply the two source alphas as in source-over.
function BlendedPaints({
  paints,
}: {
  paints: NonNullable<RuntimeNode["blendedPaints"]>;
}) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        borderRadius: "inherit",
      }}
    >
      <defs>
        <filter
          id={id}
          x="0"
          y="0"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feFlood floodColor={paints[0].color} result="layer0" />
          {paints.slice(1).map(({ color, mode }, index) => {
            const previous = "layer" + index,
              result = "layer" + (index + 1);
            const additive = mode === "plus-darker" || mode === "plus-lighter";
            return (
              <Fragment key={result}>
                <feFlood floodColor={color} result="ink" />
                {additive ? (
                  <>
                    <feComponentTransfer in="ink" result="ink-rgb">
                      <feFuncA type="linear" slope={0} intercept={1} />
                    </feComponentTransfer>
                    <feComponentTransfer in={previous} result="back-rgb">
                      <feFuncA type="linear" slope={0} intercept={1} />
                    </feComponentTransfer>
                    <feComposite
                      in="ink-rgb"
                      in2="back-rgb"
                      operator="arithmetic"
                      k2={1}
                      k3={1}
                      k4={mode === "plus-darker" ? -1 : 0}
                      result="rgb"
                    />
                    <feComposite
                      in="rgb"
                      in2={previous}
                      operator="in"
                      result="overlap"
                    />
                    <feComposite
                      in="overlap"
                      in2="ink-rgb"
                      operator="over"
                      result="source-rgb"
                    />
                    <feComposite
                      in="source-rgb"
                      in2="ink"
                      operator="in"
                      result="source"
                    />
                    <feComposite
                      in="source"
                      in2={previous}
                      operator="over"
                      result={result}
                    />
                  </>
                ) : (
                  <feBlend
                    in="ink"
                    in2={previous}
                    mode={
                      (mode ||
                        "normal") as React.SVGProps<SVGFEBlendElement>["mode"]
                    }
                    result={result}
                  />
                )}
              </Fragment>
            );
          })}
        </filter>
      </defs>
      <rect width="1" height="1" filter={`url(#${id})`} />
    </svg>
  );
}
export function GlassFace({ sample }: { sample: GlassSample }) {
  const layer = useGlassLayer(sample);
  return (
    <>
      <span
        aria-hidden="true"
        data-figma-glass="sample"
        style={sample.layer}
        ref={layer}
      >
        <span style={sample.source} />
      </span>
      <span aria-hidden="true" style={sample.face} />
    </>
  );
}
export function LinearBurn({
  paint,
}: {
  paint: NonNullable<RuntimeNode["boxBurn"]>;
}) {
  const layers =
    typeof CSS !== "undefined" && CSS.supports("mix-blend-mode", "plus-darker")
      ? [paint.native]
      : paint.layers;
  return layers.map((ink, i) => (
    <span key={i} aria-hidden="true" style={{ ...paint.shape, ...ink }} />
  ));
}
export function BoxShadows({ layers }: { layers?: CSSProperties[] }) {
  return layers?.map((style, i) => (
    <span key={i} aria-hidden="true" style={style} />
  ));
}
export function ImagePaint({
  paint,
  source,
  overlay,
}: {
  paint: NonNullable<RuntimeNode["image"]>;
  source?: string;
  overlay?: string;
}) {
  const resources = useContext(ImageResources);
  const src = source ?? paint.source ?? resources[paint.assetId]?.data;
  if (!src && !overlay) return null;
  const position = paint.x + "% " + paint.y + "%";
  const rotate =
    paint.transform ?? (paint.rotation ? `rotate(${paint.rotation}deg)` : "");
  const imgTransform = [rotate, "scale(" + paint.zoom + ")"]
    .filter(Boolean)
    .join(" ");
  return (
    <span
      aria-hidden="true"
      style={{
        display: "block",
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        borderRadius: "inherit",
        pointerEvents: "none",
        zIndex: overlay ? -1 : undefined,
      }}
    >
      {src &&
        (paint.fit === "tile" ? (
          <span
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage: `url(${JSON.stringify(src)})`,
              backgroundRepeat: "repeat",
              backgroundSize: paint.tileSize?.map((n) => n + "px").join(" "),
              backgroundPosition: position,
              filter: paint.filter,
              opacity: paint.opacity,
              ...(rotate
                ? { transform: rotate, transformOrigin: "center" }
                : {}),
            }}
          />
        ) : (
          <img
            src={src}
            alt=""
            draggable={false}
            style={{
              display: "block",
              width: "100%",
              height: "100%",
              filter: paint.filter,
              opacity: paint.opacity,
              objectFit: paint.fit,
              objectPosition: position,
              transform: imgTransform,
              transformOrigin: rotate ? "center" : position,
            }}
          />
        ))}
      {overlay && (
        <span style={{ position: "absolute", inset: 0, background: overlay }} />
      )}
    </span>
  );
}
export function VectorPaint({
  vector,
  children,
  fallback,
}: {
  fallback?: CSSProperties;
  vector: NonNullable<RuntimeNode["vector"]>;
  children?: ReactNode;
}) {
  const { ref, axes, coverage } = useVectorCoverage(vector);
  const style = fallback || vectorFillMask(vector);
  if (!style) return null;
  return (
    <span
      ref={ref}
      aria-hidden="true"
      style={
        coverage
          ? {
              ...style,
              borderRadius: 0,
              maskImage: 'url("' + coverage + '")',
              maskSize: "100% 100%",
              maskRepeat: "no-repeat",
            }
          : style
      }
    >
      {fallback && (
        <svg
          ref={axes}
          width={1}
          height={1}
          aria-hidden="true"
          style={{ position: "absolute", pointerEvents: "none" }}
        />
      )}
      {children}
    </span>
  );
}
export function CapsulePaint({
  capsule,
}: {
  capsule: NonNullable<RuntimeNode["capsule"]>;
}) {
  const { d, width, height, background } = capsule;
  return (
    <VectorPaint
      vector={{
        width,
        height,
        fillFromStyle: true,
        paths: [{ d, fill: true, strokeWidth: 0 }],
      }}
      fallback={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        background,
        borderRadius: "99999px",
      }}
    />
  );
}
function Vector({ node }: { node: RuntimeNode }) {
  return node.vector ? (
    <>
      {node.vector.fillFromStyle && (
        <VectorPaint vector={node.vector}>
          {node.blendedPaints && <BlendedPaints paints={node.blendedPaints} />}
        </VectorPaint>
      )}
      <svg
        width={node.style.width === 0 ? node.vector.width : "100%"}
        height={node.style.height === 0 ? node.vector.height : "100%"}
        preserveAspectRatio={node.vector.stretch ? "none" : undefined}
        viewBox={`0 0 ${node.vector.width} ${node.vector.height}`}
        overflow={node.vector.overflowVisible ? "visible" : undefined}
        aria-hidden="true"
        style={vectorSurfaceStyle(node.vector)}
      >
        {node.vector.paths.map((p, i) => (
          <path key={i} {...vectorPathProps(p, node.vector!.fillFromStyle)} />
        ))}
      </svg>
    </>
  ) : null;
}
/** The design width is the layout border box, independent of canvas zoom. */
export function ViewportVisibility({
  id,
  ranges,
}: {
  id: string;
  ranges: RuntimeNode["viewportRanges"];
}) {
  if (!ranges?.length) return null;
  const selector = ["data-node-id", "data-design-id"]
    .map((attr) => "[" + attr + '="' + CSS.escape(id) + '"]')
    .join(",");
  const conditions = ranges.map(
    (r) =>
      "((width >= " +
      r.min +
      "px)" +
      (r.max === undefined ? "" : " and (width <= " + r.max + "px)") +
      ")",
  );
  return (
    <style>
      {"@container forma-screen not (" +
        conditions.join(" or ") +
        "){" +
        selector +
        "{display:none!important}}"}
    </style>
  );
}
export function NativeCheckbox({
  value,
  accent,
  disabled,
  label,
  onChange,
}: {
  value: boolean;
  accent?: string;
  disabled?: boolean;
  label?: string;
  onChange?: (v: boolean) => void;
}) {
  return (
    <input
      aria-label={label}
      type="checkbox"
      checked={value}
      disabled={disabled}
      onChange={(e) => onChange?.(e.currentTarget.checked)}
      tabIndex={onChange ? 0 : -1}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        margin: 0,
        accentColor: accent,
        pointerEvents: onChange ? "auto" : "none",
      }}
    />
  );
}
// A separate transparent paint layer keeps the edge coverage of circular solid
// fills independent of neighboring paint batches. The color remains a live CSS
// background color, including when it comes from a design variable.
export function stabilizeRoundFill(style: CSSProperties) {
  const { borderRadius, background } = style;
  const diameter = Math.min(Number(style.width), Number(style.height));
  if (
    (borderRadius === "50%" ||
      (typeof borderRadius === "number" &&
        diameter > 0 &&
        borderRadius * 2 >= diameter)) &&
    typeof background === "string" &&
    !style.backgroundImage &&
    /^(?:#[\da-f]{3,8}$|(?:rgba?|hsla?|color(?:-mix)?|var)\()/i.test(background)
  )
    style.background = `linear-gradient(transparent, transparent), ${background}`;
}
export const DesignComponents = createContext<
  Record<string, ComponentType<DesignNodeProps>>
>({});
export function DesignNodeView(props: DesignNodeProps) {
  const components = useContext(DesignComponents);
  const Component = props.node.component && components[props.node.component];
  return Component ? (
    <Component {...props} />
  ) : (
    <DesignNodeContent {...props} />
  );
}
export function DesignNodeContent(props: DesignNodeProps) {
  const { onAction } = props;
  const {
    node,
    current,
    layout,
    c,
    session,
    value,
    activated,
    selectedOption,
    wired,
    hasHover,
    hotspot,
    change,
    events,
  } = useDesignControls(props);
  if (node.type === "slice") return null;
  if (node.type === "section")
    return (
      <>
        {node.children.map((child) => (
          <DesignNodeView node={child} key={child.id} onAction={onAction} />
        ))}
      </>
    );
  const width = node.geometry?.width ?? (Number(node.style.width) || 1),
    height = node.geometry?.height ?? (Number(node.style.height) || 1);
  const min = c?.min ?? 0,
    max = c?.max ?? 100,
    step = c?.step ?? 1;
  const fraction = Math.min(
    1,
    Math.max(0, (Number(value) - min) / (max - min || 1)),
  );
  const base = { ...node.style, margin: 0 };
  const overlay =
    node.image && node.slotContent === undefined
      ? separateImageOverlay(base)
      : undefined;
  const style = layout.apply(base);
  if (node.style["--forma-hide-blur"]) delete style.filter;
  if (node.style["--forma-hide-backdrop"]) {
    delete style.backdropFilter;
    delete style.WebkitBackdropFilter;
  }
  const visibleId = node.bindings?.visible;
  const visible = visibleId
    ? session?.changes && Object.hasOwn(session.changes, visibleId)
      ? session.changes[visibleId]
      : node.bindings?.localVisibleMode
        ? undefined
        : session?.variables?.[visibleId]
    : undefined;
  if (typeof visible === "boolean")
    style.display = visible
      ? style.WebkitLineClamp
        ? "-webkit-box"
        : node.type === "text" && style.flexDirection === "column"
          ? "flex"
          : (node.bindings?.display ?? "block")
      : "none";
  const textId = node.bindings?.text;
  const boundText = textId
    ? session?.changes && Object.hasOwn(session.changes, textId)
      ? session.changes[textId]
      : node.bindings?.localTextMode
        ? undefined
        : session?.variables?.[textId]
    : undefined;
  const text = typeof boundText === "string" ? boundText : node.text;
  if (
    activated &&
    (c?.kind === "switch" || (c?.kind === "checkbox" && !c.nativeCheckbox))
  )
    style.background = value ? c.palette?.accent : c.palette?.track;
  if (activated && c?.kind === "checkbox" && !c.nativeCheckbox)
    style.border = value ? 0 : `2px solid ${c.palette?.border ?? "#a0acc0"}`;
  stabilizeRoundFill(style);
  const fitted = fitCorners(
    style,
    node.corners,
    layout.size,
    layout.radius,
    node.liquid,
  );
  const { liquid, mask: cornerMask } = fitted;
  const surface = splitCornerSurface(style, node.corners, fitted);
  // Clearing a filled instance must not expose its old text as a placeholder.
  const placeholder =
    c?.kind === "textfield" && c.value === "" && !c.initialOverride;
  const showPlaceholder = placeholder && value === "";
  let artwork = node.children;
  if (c?.kind === "segmented" && c.optionsOverride && c.options?.length) {
    // Resize the component's own label slots only. Detached/custom artwork
    // without template slots keeps its original shapes and typography.
    const labels = artwork.filter((child) =>
      /^label-\d+$/.test(child.key ?? ""),
    );
    const options = c.options;
    if (labels.length) {
      const segment = (width - 8) / options.length;
      const previous = (width - 8) / labels.length;
      artwork = artwork.filter(
        (child) =>
          !/^label-\d+$/.test(child.key ?? "") &&
          !(
            (child.key?.startsWith("divider-") ||
              child.key?.startsWith("separator-")) &&
            labels.length !== options.length
          ),
      );
      artwork = [
        ...artwork,
        ...options.map((text, i) => {
          const source = labels[i] ?? labels[0];
          const oldIndex = Number(source.key?.slice(6));
          const inset = (Number(source.style.left) || 0) - oldIndex * previous;
          const gap = previous - (Number(source.style.width) || previous);
          return {
            ...source,
            text,
            parts: undefined,
            sourceTextLayout: undefined,
            sourceTextShape: undefined,
            id: labels[i]?.id ?? node.id + "-option-" + i,
            key: "label-" + i,
            style: {
              ...source.style,
              left: i * segment + inset,
              width: Math.max(0, segment - gap),
            },
          };
        }),
      ];
    }
  }
  const children = artwork
    .map((child) => {
      const next = { ...child, style: { ...child.style } };
      if (c?.kind === "switch" && child.key === "thumb" && activated)
        next.style.left = value ? width - Number(child.style.width) - 3 : 3;
      if ((c?.kind === "slider" || c?.kind === "progress") && activated) {
        if (child.key === "fill")
          next.style.width = Math.max(0, width * fraction);
        if (child.key === "thumb")
          next.style.left = Math.min(
            width - 28,
            Math.max(0, width * fraction - 14),
          );
        if (child.key === "value")
          next.text = `${Number((fraction * 100).toFixed(2))}%`;
      }
      if (c?.kind === "stepper" && child.key === "value")
        next.text = String(value);
      if (c?.kind === "segmented" && activated) {
        const count = c.options?.length ?? 1,
          segment = (width - 8) / count;
        if (child.key === "active") {
          next.style.left = 4 + selectedOption * segment;
          if (c.optionsOverride) next.style.width = segment;
        }
        if (child.key?.startsWith("label-")) {
          const selected = Number(child.key.slice(6)) === selectedOption;
          next.style.fontWeight = selected ? 600 : 400;
          next.style.color = selected ? node.style.color : undefined;
        }
      }
      return next;
    })
    .filter(
      (child) =>
        !(
          c?.kind === "textfield" &&
          child.key === "value" &&
          !showPlaceholder
        ) && !(c?.kind === "checkbox" && child.key === "check"),
    );
  const visual =
    node.slotContent !== undefined ? (
      node.slotContent
    ) : (
      <>
        {node.blendedPaints &&
          !node.vector?.fillFromStyle &&
          !(activated && (c?.kind === "switch" || c?.kind === "checkbox")) && (
            <BlendedPaints paints={node.blendedPaints} />
          )}
        {node.image && !surface && (
          <ImagePaint paint={node.image} overlay={overlay} />
        )}
        {node.glass && <GlassFace sample={node.glass} />}
        {node.boxBurn && <LinearBurn paint={node.boxBurn} />}
        <BoxShadows layers={node.boxPaint} />
        {node.capsule && <CapsulePaint capsule={node.capsule} />}
        <BoxShadows layers={fitStrokePaints(node.strokePaints, cornerMask)} />
        <BoxShadows layers={node.boxShadows} />
        <Vector node={node} />
        {(node.type === "text" || text) && (
          <LayerText
            style={
              style.textBoxTrim === "trim-both"
                ? {
                    display: "block",
                    textBoxTrim: "trim-both",
                    textBoxEdge: "cap alphabetic",
                  }
                : undefined
            }
            text={text}
            inkPaints={node.inkPaints}
            inkShadows={node.inkShadows}
            backdrop={
              node.style["--forma-hide-backdrop"]
                ? undefined
                : (node.style["--forma-text-backdrop"] as string | undefined)
            }
            sourceTextLayout={node.sourceTextLayout}
            sourceTextShape={node.sourceTextShape}
            parts={text === node.text ? node.parts : undefined}
          />
        )}
        {maskSiblings(
          children.map((child) => ({
            id: child.id,
            mask: child.siblingMask,
            content: (
              <DesignNodeView node={child} key={child.id} onAction={onAction} />
            ),
          })),
        )}
        {c?.kind === "checkbox" && !c.nativeCheckbox && Boolean(value) && (
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            style={{ position: "absolute", left: 4, top: 4, color: "#ffffff" }}
          >
            <path
              d="M5 12 L10 17 L20 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </>
    );
  const common = { disabled: c?.disabled, "aria-label": c?.label };
  const field = node.children.find((n) => n.key === "value");
  return (
    <div
      ref={layout.ref}
      data-design-id={node.id}
      data-forma-variant={current?.id}
      data-forma-hotspot={
        wired || current?.trigger || (c && !c.disabled && c.kind !== "progress")
          ? ""
          : undefined
      }
      data-forma-hover={wired && hasHover ? "" : undefined}
      data-component={node.name}
      style={hotspot ? { ...style, cursor: "pointer" } : style}
      {...events}
    >
      <ViewportVisibility id={node.id} ranges={node.viewportRanges} />
      {cornerProbes(layout.probeSizes)}
      {paintCorners(
        surface,
        <>
          {surface && node.image && node.slotContent === undefined && (
            <ImagePaint paint={node.image} overlay={overlay} />
          )}
          {liquid && <LiquidGlass paint={liquid} />}
        </>,
        c ? (
          <div aria-hidden="true" style={{ display: "contents" }}>
            {visual}
          </div>
        ) : (
          visual
        ),
      )}
      {c?.kind === "button" && (
        <button
          {...common}
          type="button"
          style={hitArea}
          onClick={() => change(true)}
        />
      )}
      {c?.kind === "checkbox" && c.nativeCheckbox && (
        <NativeCheckbox
          label={c.label}
          value={Boolean(value)}
          accent={c.palette?.accent}
          disabled={c.disabled}
          onChange={change}
        />
      )}
      {(c?.kind === "switch" ||
        (c?.kind === "checkbox" && !c.nativeCheckbox)) && (
        <button
          {...common}
          type="button"
          role={c.kind}
          aria-checked={Boolean(value)}
          style={hitArea}
          onClick={() => change(!value)}
        />
      )}
      {c?.kind === "textfield" && (
        <input
          {...common}
          value={String(value)}
          data-design-id={showPlaceholder ? undefined : field?.id}
          aria-placeholder={placeholder ? field?.text : undefined}
          onChange={(e) => change(e.target.value)}
          style={{
            ...field?.style,
            boxSizing: "border-box",
            position: "absolute",
            left: field?.style.left ?? 12,
            top: field?.style.top ?? 0,
            width: field?.style.width ?? "calc(100% - 24px)",
            height: field?.style.height ?? height,
            padding: 0,
            border: 0,
            background: "transparent",
            color: node.style.color,
            fontFamily:
              field?.style.fontFamily ?? node.style.fontFamily ?? "inherit",
            fontSize: field?.style.fontSize ?? "inherit",
            outlineOffset: 3,
          }}
        />
      )}
      {c?.kind === "slider" && (
        <input
          {...common}
          type="range"
          min={min}
          max={max}
          step={step}
          value={Number(value)}
          onChange={(e) => change(Number(e.target.value))}
          style={{ ...hitArea, opacity: 0.01 }}
        />
      )}
      {c?.kind === "stepper" && (
        <>
          <button
            type="button"
            aria-label={`${c.label} 减少`}
            disabled={c.disabled || Number(value) <= min}
            style={{ ...hitArea, right: undefined, width: 48 }}
            onClick={() => change(Math.max(min, Number(value) - step))}
          />
          <output
            aria-live="polite"
            aria-label={`${c.label} 当前值`}
            style={{
              position: "absolute",
              width: 1,
              height: 1,
              overflow: "hidden",
              clipPath: "inset(50%)",
            }}
          >
            {String(value)}
          </output>
          <button
            type="button"
            aria-label={`${c.label} 增加`}
            disabled={c.disabled || Number(value) >= max}
            style={{ ...hitArea, left: undefined, width: 48 }}
            onClick={() => change(Math.min(max, Number(value) + step))}
          />
        </>
      )}
      {c?.kind === "segmented" && (
        <div
          role="group"
          aria-label={c.label}
          style={{ ...hitArea, display: "flex", padding: 4 }}
        >
          {c.options?.map((label, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={selectedOption === i}
              aria-label={label}
              disabled={c.disabled}
              style={{
                flex: 1,
                border: 0,
                background: "transparent",
                color: "transparent",
                borderRadius: 10,
                cursor: "pointer",
              }}
              onClick={() => change(typeof c.value === "string" ? label : i)}
            />
          ))}
        </div>
      )}
      {c?.kind === "progress" && (
        <div
          role="progressbar"
          aria-label={c.label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={Number(value)}
          style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
        />
      )}
    </div>
  );
}

import type { CSSProperties } from "react";
import type { LiquidPaint } from "./glass-lens";
import { useLiquidGlass } from "./useLiquidGlass";
export { lensFor, type LiquidPaint } from "./glass-lens";

export function LiquidGlass({ paint }: { paint: LiquidPaint }) {
  const { base, solid, colors, refraction, blur, highlight } = paint;
  const {
    id,
    surface,
    artwork,
    maps,
    sampler,
    opaque,
    layered,
    project,
    projected,
    direct,
    onOwner,
    width,
    height,
    pixel,
    unit,
    sx,
    sy,
    edge,
  } = useLiquidGlass(paint);
  const plate: CSSProperties = {
    position: "absolute",
    inset: 0,
    borderRadius: "inherit",
  };
  return (
    <span
      aria-hidden="true"
      data-liquid-glass=""
      data-refraction={
        opaque
          ? "opaque"
          : sampler === "none"
            ? "fallback"
            : refraction
              ? "live"
              : "flat"
      }
      data-sampler={sampler}
      ref={surface}
      style={{
        position: "absolute",
        background: opaque ? solid : undefined,
        inset: "var(--lens-inset, 0)",
        overflow: "hidden",
        borderRadius: "inherit",
        pointerEvents: "none",
      }}
    >
      {maps && layered && (refraction > 0 || project) && (
        <svg
          width={0}
          height={0}
          focusable="false"
          style={{ position: "absolute" }}
        >
          <defs>
            <filter
              id={id}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              {/* Percentage primitive sizes can resolve against the outer viewport
                  in CSS backdrop filters. Use the measured local CSS pixels. */}
              <feImage
                href={maps.field}
                x={0}
                y={0}
                width={width}
                height={height}
                preserveAspectRatio="none"
                result="lens"
              />
              {project && blur > 0 && (
                <feGaussianBlur
                  in="SourceGraphic"
                  stdDeviation={Math.min(blur, 1.05)}
                  edgeMode="duplicate"
                  result="soft"
                />
              )}
              <feDisplacementMap
                in={project && blur > 0 ? "soft" : "SourceGraphic"}
                in2="lens"
                xChannelSelector="R"
                yChannelSelector="G"
                scale={(maps.depth * refraction * 0.049) / pixel}
                result="bent"
              />
              {(project || (onOwner && blur > 0)) && (
                <>
                  <feImage
                    href={maps.body}
                    x={0}
                    y={0}
                    width={width}
                    height={height}
                    preserveAspectRatio="none"
                    result="diffusion"
                  />
                  {project ? (
                    <feComposite in="bent" in2="diffusion" operator="out" />
                  ) : (
                    <>
                      <feGaussianBlur
                        in="bent"
                        stdDeviation={blur}
                        edgeMode="duplicate"
                        result="frosted"
                      />
                      <feComposite
                        in="frosted"
                        in2="diffusion"
                        operator="in"
                        result="diffused"
                      />
                      <feComposite in="diffused" in2="bent" operator="over" />
                    </>
                  )}
                </>
              )}
            </filter>
          </defs>
        </svg>
      )}
      {projected && (
        <span style={{ ...plate, filter: colors || undefined }}>
          <span
            data-refracted=""
            ref={artwork}
            style={{
              ...plate,
              borderRadius: 0,
              overflow: "hidden",
              // Keep the SVG filter in this local box. WebKit otherwise resolves
              // feImage against the translated scene and shifts the entire plate.
              transform: "translate(0)",
              filter: "url(#" + id + ")",
            }}
          />
        </span>
      )}
      {maps && direct && !onOwner && (
        <span
          style={{
            ...plate,
            ...(unit > 1 && {
              right: "auto",
              bottom: "auto",
              width,
              height,
              // The filter itself must be rounded. Clipping its parent
              // alone can still composite square corners in Chromium.
              borderRadius: maps.rounded,
              transformOrigin: "0 0",
              transform: "scale(" + sx + "," + sy + ")",
            }),
            backdropFilter: edge,
            WebkitBackdropFilter: edge,
          }}
        />
      )}
      {maps && direct && !onOwner && blur > 0 && (
        <span
          style={{
            ...plate,
            backdropFilter: "blur(" + blur + "px)",
            WebkitBackdropFilter: "blur(" + blur + "px)",
            maskImage: "url(" + maps.body + ")",
            maskSize: "100% 100%",
            WebkitMaskImage: "url(" + maps.body + ")",
            WebkitMaskSize: "100% 100%",
          }}
        />
      )}
      {layered && <span style={{ ...plate, background: base }} />}
      {!opaque && highlight > 0 && maps && (
        <span
          style={{
            ...plate,
            opacity: highlight / 100,
            backgroundImage: "url(" + maps.sheen + ")",
            backgroundSize: "100% 100%",
          }}
        >
          {/* A moving reflection stays on the lip, including during a touch
              gesture over a label. The centre never gets a white spotlight. */}
          <span
            style={{
              ...plate,
              backgroundImage:
                "radial-gradient(160px 115px at var(--glint-position,-300px -300px),rgba(255,255,255,.65),transparent)",
              maskImage: "url(" + maps.sheen + ")",
              maskSize: "100% 100%",
              WebkitMaskImage: "url(" + maps.sheen + ")",
              WebkitMaskSize: "100% 100%",
            }}
          />
        </span>
      )}
    </span>
  );
}

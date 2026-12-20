import type { CSSProperties, ReactNode } from "react";
import type { CornerPaint } from "./corner-surface";
import type { LiquidPaint } from "./glass-lens";
export interface RuntimeControl {
  nativeCheckbox?: boolean;
  initialOverride?: boolean;
  optionsOverride?: boolean;
  kind:
    | "button"
    | "switch"
    | "checkbox"
    | "textfield"
    | "slider"
    | "stepper"
    | "segmented"
    | "progress";
  label: string;
  value: string | number | boolean;
  disabled?: boolean;
  min?: number;
  max?: number;
  step?: number;
  options?: string[];
  palette?: { accent: string; track: string; surface: string; border?: string };
}
export interface GlassSample {
  blurSigma?: number;
  floorOnly?: boolean;
  capturedEnvironment?: boolean;
  paintedAncestor?: string;
  environment: string;
  ancestor: string;
  layer: CSSProperties;
  source: CSSProperties;
  face: CSSProperties;
}
export interface VariantAppearance {
  style?: RuntimeNode["style"];
  unset?: string[];
  visual?: Partial<RuntimeNode>;
  clear?: string[];
  children?: (
    { index: number; patch: VariantAppearance } | { artwork: RuntimeNode }
  )[];
}
export interface VariantState {
  id: string;
  trigger?: "hover" | "click";
  next?: number;
  motion?: { easing: "spring-preset-one"; durationMs: number };
  patch?: VariantAppearance;
}
export interface RuntimeNode {
  variantStates?: VariantState[];
  liquid?: LiquidPaint;
  corners?: CornerPaint;
  glass?: GlassSample;
  slotContent?: ReactNode;
  siblingMask?: { style: CSSProperties; assetId?: string; source?: string };
  id: string;
  name: string;
  key?: string;
  component?: string;
  visibleDisplay?: CSSProperties["display"];
  text: string;
  parts?: { text: string; style: CSSProperties }[];
  blendedPaints?: {
    color: string;
    mode?: CSSProperties["mixBlendMode"] | "plus-darker";
  }[];
  boxPaint?: CSSProperties[];
  capsule?: {
    width: number;
    height: number;
    d: string;
    background: CSSProperties["background"];
  };
  boxBurn?: {
    shape: CSSProperties;
    layers: CSSProperties[];
    native: CSSProperties;
  };
  strokePaints?: CSSProperties[];
  boxShadows?: CSSProperties[];
  inkShadows?: {
    x: number;
    y: number;
    blur: number;
    spread: number;
    color: string;
    opacity: number;
    inset: boolean;
    blendMode?: string;
  }[];
  inkPaints?: {
    background: string;
    blend?: CSSProperties["mixBlendMode"];
    backdropFilter?: string;
    opacity?: number;
  }[];
  sourceTextLayout?: {
    text: string;
    width: number;
    height: number;
    lines: { text: string; x: number[]; y: number }[];
  };
  sourceTextShape?: {
    text: string;
    d: string;
    width: number;
    height: number;
    coverageOffsets?: { start: number; shiftY: number }[];
  };
  type: string;
  style: CSSProperties & { [property: `--${string}`]: string | number };
  control?: RuntimeControl;
  viewportRanges?: { min: number; max?: number }[];
  gridBreakpoint?: {
    rules: {
      maxWidth: number;
      columns?: number;
      gap?: number;
      rowGap?: number;
      padding?: number;
      radius?: number;
      opacity?: number;
      fill?: string;
    }[];
    hasExplicitRowGap: boolean;
    variable: string;
  };
  geometry?: { width: number; height: number };
  bindings?: {
    text?: string;
    visible?: string;
    localTextMode?: boolean;
    localVisibleMode?: boolean;
    display?: CSSProperties["display"];
  };
  image?: {
    assetId: string;
    fit: "cover" | "contain" | "fill" | "tile";
    tileSize?: readonly [number, number];
    opacity?: number;
    filter?: string;
    rotation?: number;
    transform?: string;
    zoom: number;
    x: number;
    y: number;
    source?: string;
  };
  vector?: {
    fillFromStyle?: true;
    stretch?: true;
    overflowVisible?: true;
    radial?:
      | { kind: "star"; points: number; innerRatio: number }
      | { kind: "polygon"; points: number };
    width: number;
    height: number;
    paths: {
      junctions?: { contour: number; anchor: number; id: string }[];
      d: string;
      fill: boolean;
      strokeWidth: number;
      fillColor?: string;
      strokeColor?: string;
      fillRule?: "nonzero" | "evenodd";
      lineCap?: "butt" | "round" | "square";
      lineJoin?: "miter" | "bevel" | "round";
      opacity?: number;
      fillOpacity?: number;
      strokeOpacity?: number;
    }[];
  };
  children: RuntimeNode[];
}
export type DesignAction = (
  id: string,
  value: string | number | boolean,
) => void;
export type ControlValue = string | number | boolean;
export type DesignNodeProps = { node: RuntimeNode; onAction?: DesignAction };

export function vectorFillMask(
  vector: NonNullable<RuntimeNode["vector"]>,
): CSSProperties | undefined {
  if (!vector.fillFromStyle) return;
  const outlines = vector.paths
    .filter((p) => p.fill && !p.fillColor)
    .map(
      (p) =>
        `<path d="${p.d}" fill-rule="${p.fillRule ?? "nonzero"}" opacity="${(p.fillOpacity ?? 1) * (p.opacity ?? 1)}"/>`,
    )
    .join("");
  if (!outlines) return;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vector.width} ${vector.height}" preserveAspectRatio="${vector.stretch ? "none" : "xMidYMid meet"}">${outlines}</svg>`;
  return {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    background: "var(--forma-vector-fill,transparent)",
    maskImage: 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")',
    maskSize: "100% 100%",
    maskRepeat: "no-repeat",
  };
}
export function vectorPathProps(
  path: NonNullable<RuntimeNode["vector"]>["paths"][number],
  fillFromStyle = false,
) {
  return {
    d: path.d,
    fill: path.fill
      ? (path.fillColor ?? (fillFromStyle ? "none" : "currentColor"))
      : "none",
    stroke: path.strokeWidth ? (path.strokeColor ?? "currentColor") : "none",
    strokeWidth: path.strokeWidth,
    style: {
      strokeWidth: `var(--forma-vector-stroke-width, ${path.strokeWidth}px)`,
    },
    fillRule: path.fillRule,
    opacity: path.opacity,
    fillOpacity: path.fillOpacity,
    strokeOpacity: path.strokeOpacity,
    strokeLinecap: path.lineCap ?? "round",
    strokeLinejoin: path.lineJoin ?? "round",
  };
}
// Fractional view boxes with overlapping fill/stroke passes need a common
// local raster origin across the canvas and the exported player.
export function vectorSurfaceStyle(
  vector: NonNullable<RuntimeNode["vector"]>,
): CSSProperties {
  const fractional =
    !Number.isInteger(vector.width) || !Number.isInteger(vector.height);
  const overlapping = vector.paths.some(
    (path) => path.strokeWidth > 0 && (path.fill || vector.paths.length > 1),
  );
  return {
    display: "block",
    willChange: fractional && overlapping ? "transform" : undefined,
  };
}

import {
  Opacity,
  Union,
  Subtract,
  Intersect,
  Exclude,
  Radius,
  Space,
  Bold,
  CaseSensitive,
  TextSpacing,
  TextLeading as Leading,
  StrokeWidth,
  LayerBlur,
  BackdropBlur,
  Angle,
  Columns3,
  Rows3,
  Ruler,
} from "./icons";
import type { NodeStyle } from "../domain/document";
import type { BooleanOperation } from "../domain/boolean-shapes";
export function BooleanIcon({ mode }: { mode: BooleanOperation }) {
  const Result = {
    union: Union,
    subtract: Subtract,
    intersect: Intersect,
    exclude: Exclude,
  }[mode];
  return <Result size={16} />;
}
const monograms: Partial<Record<keyof NodeStyle, string>> = {
  x: "X",
  y: "Y",
  width: "W",
  height: "H",
};
const glyphs = {
  rotation: Angle,
  columns: Columns3,
  rowGap: Rows3,
  minColumnWidth: Ruler,
  opacity: Opacity,
  radius: Radius,
  gap: Space,
  fontSize: CaseSensitive,
  fontWeight: Bold,
  letterSpacing: TextSpacing,
  lineHeight: Leading,
  strokeWidth: StrokeWidth,
  blur: LayerBlur,
  backdropBlur: BackdropBlur,
};
export function PropertyGlyph({
  property,
  label,
}: {
  property?: keyof NodeStyle;
  label: string;
}) {
  if (property && monograms[property]) {
    return <span aria-hidden>{monograms[property]}</span>;
  }
  const Icon = property && glyphs[property as keyof typeof glyphs];
  return Icon ? <Icon size={14} aria-hidden /> : <span>{label}</span>;
}

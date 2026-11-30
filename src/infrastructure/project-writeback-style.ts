import {
  parseCssColor,
  parseCssGradient,
  parseCssBoxShadows,
} from "../agent/html-to-forma";
import { cssVariableName } from "../compiler/design-tokens";
import type { DesignDocument, DesignNode, NodeStyle } from "../domain/document";
import { variableProperties } from "../domain/design-properties";

export type Change = {
  id: string;
  group: "style" | "node" | "binding" | "order" | "variable";
  key: string;
  value: unknown;
  source: string;
};
type StyleChangeContext = {
  doc: DesignDocument;
  node: DesignNode;
  source: string;
  edits: Change[];
  warnings: Set<string>;
};
const numbers: Record<string, keyof NodeStyle> = {
  width: "width",
  height: "height",
  fontSize: "fontSize",
  fontWeight: "fontWeight",
  lineHeight: "lineHeight",
  letterSpacing: "letterSpacing",
  borderRadius: "radius",
  gap: "gap",
  rowGap: "rowGap",
  opacity: "opacity",
  zIndex: "stackIndex",
  minWidth: "minWidth",
  minHeight: "minHeight",
  maxWidth: "maxWidth",
  maxHeight: "maxHeight",
  borderWidth: "strokeWidth",
  columnGap: "gap",
};
const names: Record<string, keyof NodeStyle> = {
  fontFamily: "fontFamily",
  fontStyle: "fontStyle",
  textAlign: "textAlign",
  textTransform: "textTransform",
  textDecoration: "textDecoration",
};
const colorNames: Record<string, "fill" | "color" | "stroke"> = {
  backgroundColor: "fill",
  background: "fill",
  color: "color",
  borderColor: "stroke",
};
function length(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return typeof value === "string" &&
    /^[-+]?(?:\d+\.?\d*|\.\d+)(?:px)?$/.test(value.trim())
    ? parseFloat(value)
    : undefined;
}
export function mapStyle(
  ctx: StyleChangeContext,
  property: string,
  value: unknown,
  previous?: unknown,
) {
  const { doc, node, source, edits, warnings } = ctx;
  const key = property.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  const add = (group: Change["group"], key: string, value: unknown) =>
    edits.push({ id: node.id, group, key, value, source });
  const style = (key: keyof NodeStyle, value: unknown) =>
    add("style", key, value);
  const warn = () =>
    warnings.add(
      source + " · " + node.name + " · " + property + " = " + String(value),
    );
  const prop = colorNames[key] ?? numbers[key];
  if (
    typeof value === "string" &&
    prop &&
    doc.designSystem &&
    variableProperties.some((p) => p === prop)
  ) {
    const match =
      /^var\((--[\w-]+)\)$/.exec(value) ||
      /^color-mix\(in srgb,\s*var\((--[\w-]+)\)\s+100%,\s*transparent\)$/.exec(
        value,
      );
    if (match) {
      const system = doc.designSystem,
        variable = Object.keys(system.variables).find(
          (id) => cssVariableName(system, id) === match[1],
        );
      if (variable) {
        add("binding", prop, variable);
        return;
      }
    }
  }
  if (Object.hasOwn(colorNames, key) && typeof value === "string") {
    const color = parseCssColor(value);
    if (color) {
      style(colorNames[key], color.hex);
      style(
        colorNames[key] === "fill"
          ? "fillOpacity"
          : colorNames[key] === "stroke"
            ? "strokeOpacity"
            : "colorOpacity",
        color.opacity,
      );
      return;
    }
    const grad = parseCssGradient(value);
    if (key === "background" && grad) {
      style("gradient", grad);
      style("fillOpacity", 1);
      return;
    }
  }
  if (key === "boxShadow" && typeof value === "string") {
    const shadows = parseCssBoxShadows(value);
    if (value === "none" || shadows) {
      style("shadows", shadows);
      return;
    }
  }
  if (
    key === "clipPath" &&
    typeof value === "string" &&
    (/^polygon\([\d\s.%+,\-px]+\)$/i.test(value) || value === "none")
  ) {
    style("clipPolygon", value === "none" ? undefined : value);
    return;
  }
  if (
    key === "borderStyle" &&
    ["solid", "double", "dashed", "dotted"].includes(String(value))
  ) {
    style("strokeStyle", value);
    return;
  }
  if (key === "backgroundImage" && typeof value === "string") {
    const grad = parseCssGradient(value);
    if (grad || value === "none") {
      style("gradient", grad);
      return;
    }
  }
  const n = length(value);
  if (Object.hasOwn(numbers, key) && n !== undefined) {
    style(numbers[key], n);
    if (key === "width" || key === "height") {
      style(key === "width" ? "widthMode" : "heightMode", "fixed");
      if (key === "width" && node.style.viewportWidth)
        style("viewportWidth", false);
    }
    return;
  }
  if ((key === "left" || key === "top") && n !== undefined) {
    const axis = key === "left" ? "x" : "y";
    style(axis, node.style[axis] + n - (length(previous) ?? 0));
    return;
  }
  if (key === "translate" && typeof value === "string") {
    const parts = value.trim().split(/\s+/),
      x = length(parts[0]),
      y = length(parts[1] ?? 0);
    if (parts.length <= 2 && x !== undefined && y !== undefined) {
      style("offsetX", x);
      style("offsetY", y);
      return;
    }
  }
  if (key === "transform" && typeof value === "string") {
    const m =
      /^rotate\(([-.\d]+)deg\)(?:\s+scale\(([-.\d]+),\s*([-.\d]+)\))?$/.exec(
        value,
      );
    if (m && (!m[2] || [m[2], m[3]].every((v) => v === "1" || v === "-1"))) {
      style("rotation", Number(m[1]));
      style("flipX", m[2] === "-1");
      style("flipY", m[3] === "-1");
      return;
    }
  }
  if (Object.hasOwn(names, key) && typeof value === "string") {
    style(names[key], value);
    return;
  }
  if (key === "width" && value === "100%" && !node.parentId) {
    style("viewportWidth", true);
    return;
  }
  if (
    key === "padding" &&
    (typeof value === "string" || typeof value === "number")
  ) {
    const ns = String(value).trim().split(/\s+/).map(length);
    if (ns.length <= 4 && ns.every((n) => n !== undefined)) {
      const [top, right = top, bottom = top, left = right] = ns as number[];
      style("padding", top);
      style("insets", { top, right, bottom, left });
      return;
    }
  }
  if (
    key === "overflow" &&
    (value === "hidden" || value === "clip" || value === "visible")
  ) {
    style("clipContent", value !== "visible");
    return;
  }
  if (key === "display" && (value === "none" || previous === "none")) {
    add("node", "hidden", value === "none");
    return;
  }
  if (
    key === "flexDirection" &&
    ["row", "row-reverse", "column", "column-reverse"].includes(String(value))
  ) {
    style("layout", String(value).startsWith("row") ? "row" : "column");
    style("layoutReverse", String(value).endsWith("reverse"));
    return;
  }
  if (key === "gridTemplateColumns" && typeof value === "string") {
    const m = /^repeat\((\d+),\s*minmax\(0,\s*1fr\)\)$/.exec(value);
    if (m) {
      style("columns", Number(m[1]));
      return;
    }
  }
  warn();
}

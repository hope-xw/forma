export const nestedCssProperties = {
  "insets.top": "paddingTop",
  "insets.right": "paddingRight",
  "insets.bottom": "paddingBottom",
  "insets.left": "paddingLeft",
  "corners.tl": "borderTopLeftRadius",
  "corners.tr": "borderTopRightRadius",
  "corners.br": "borderBottomRightRadius",
  "corners.bl": "borderBottomLeftRadius",
  "strokeSides.top": "borderTopWidth",
  "strokeSides.right": "borderRightWidth",
  "strokeSides.bottom": "borderBottomWidth",
  "strokeSides.left": "borderLeftWidth",
} as const;
export type NestedProperty = keyof typeof nestedCssProperties;
export function isNestedProperty(key: string): key is NestedProperty {
  return Object.hasOwn(nestedCssProperties, key);
}
export const variableProperties = [
  ...(Object.keys(nestedCssProperties) as NestedProperty[]),
  "fill",
  "color",
  "stroke",
  "width",
  "height",
  "minWidth",
  "maxWidth",
  "minHeight",
  "maxHeight",
  "radius",
  "padding",
  "gap",
  "rowGap",
  "opacity",
  "fillOpacity",
  "colorOpacity",
  "strokeOpacity",
  "strokeWidth",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
  "blur",
  "backdropBlur",
  "fontFamily",
  "text",
  "visible",
] as const;
export type VariableProperty = (typeof variableProperties)[number];
export type VariableType = "color" | "number" | "string" | "boolean";
export function propertyType(key: string): VariableType {
  if (["fill", "color", "stroke"].includes(key)) return "color";
  if (["fontFamily", "text"].includes(key)) return "string";
  if (key === "visible") return "boolean";
  return "number";
}

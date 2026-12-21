import type { DesignNode } from "./node";

// Resolve variables first. Hide only the base on a projected copy so that
// subsequent symbolic CSS generation cannot reinstate a bound fill or alpha.
function withoutBaseFill(node: DesignNode): DesignNode {
  const style = { ...node.style, fillOpacity: 0 };
  delete style.gradient;
  delete style.fillBlendMode;
  const result = { ...node, style };
  delete result.fillToken;
  if (node.variableBindings?.fill || node.variableBindings?.fillOpacity) {
    result.variableBindings = { ...node.variableBindings };
    delete result.variableBindings.fill;
    delete result.variableBindings.fillOpacity;
  }
  if (node.styleBindings?.paint) {
    result.styleBindings = { ...node.styleBindings };
    delete result.styleBindings.paint;
  }
  return result;
}

export function visibleBaseFill(node: DesignNode): DesignNode {
  return node.style.fillState ? withoutBaseFill(node) : node;
}

/** Apply source-view paint visibility after styles and variables resolve. Keep all paints editable in the master. */
export function symbolPaintForView(
  node: DesignNode,
  view: "canvas" | "export",
): DesignNode {
  const flags = node.style.sketchSymbolBackground,
    editPaints = node.style.sketchCanvasPaints;
  if (!flags && !editPaints?.length) return visibleBaseFill(node);
  const instance = Boolean(node.instance || node.nestedSlot);
  if (view === "canvas" && !instance) return visibleBaseFill(node);
  // Sketch exports a master as a Symbol occurrence: both switches gate its background.
  const hideBackground =
    flags && (!flags.inInstance || (view === "export" && !flags.inExport));
  const hideBase = hideBackground || editPaints?.includes("base");
  const style = { ...node.style };
  const result = { ...node, style };
  if (hideBackground || editPaints?.includes("image")) delete result.image;
  if (hideBackground) delete style.paints;
  else if (editPaints?.length && style.paints)
    style.paints = style.paints.filter((p) => !editPaints.includes(p.id));
  return hideBase ? withoutBaseFill(result) : visibleBaseFill(result);
}

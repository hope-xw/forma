import { propertyLabels } from "../domain/design-properties";
import type { DesignNode } from "../domain/document";
import type { EditorController } from "./useEditor";
import { isLocked } from "../domain/tree";

export type SizeLimitsProps = {
  editor: EditorController;
  nodes: DesignNode[];
  disabled: boolean;
};
export function useSizeLimits({
  editor,
  nodes,
  disabled: locked,
}: SizeLimitsProps) {
  const disabled =
    locked ||
    nodes.some((n) => isLocked(editor.doc, n.id)) ||
    Boolean(editor.previewRef?.current && editor.doc !== editor.committed);
  const summary =
    nodes.length === 1
      ? (["宽", "高"] as const).flatMap((axis) => {
          const s = nodes[0].style;
          const [min, max] =
            axis === "宽"
              ? [s.minWidth, s.maxWidth]
              : [s.minHeight, s.maxHeight];
          if (min === undefined && max === undefined) return [];
          return [
            axis +
              (min === undefined
                ? " ≤ " + max
                : max === undefined
                  ? " ≥ " + min
                  : ` ${min}–${max}`),
          ];
        })
      : [];
  const clearLimit = (
    mixed: boolean,
    value: number | undefined,
    key: "minWidth" | "maxWidth" | "minHeight" | "maxHeight",
  ) => {
    if ((mixed || value !== undefined) && !editor.previewRef?.current)
      editor.update({}, { [key]: undefined });
  };
  const setLimit = (
    key: "minWidth" | "maxWidth" | "minHeight" | "maxHeight",
    next: number,
  ) => {
    if (!editor.previewRef?.current) editor.update({}, { [key]: next });
  };
  return {
    validateLimit(key: Parameters<typeof setLimit>[0], next: number) {
      const isMin = key.startsWith("min");
      const opposite = key.endsWith("Width")
        ? isMin
          ? "maxWidth"
          : "minWidth"
        : isMin
          ? "maxHeight"
          : "minHeight";
      const conflict = nodes.find((n) => {
        const limit = n.style[opposite];
        return limit !== undefined && (isMin ? next > limit : next < limit);
      });
      if (conflict)
        return `${propertyLabels[key]}${isMin ? "不能大于" : "不能小于"}${propertyLabels[opposite]} ${conflict.style[opposite]} px`;
    },
    editor,
    nodes,
    disabled,
    summary,
    clearLimit,
    setLimit,
  };
}

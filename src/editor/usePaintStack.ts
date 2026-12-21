import { useRef, type ReactNode } from "react";
import { useStackDrag } from "./useStackDrag";
import type { DesignSystem } from "../domain/design-system-schema";
import type { NodeStyle } from "../domain/document";
import type { PaintChannel } from "./color-context";
type Paint = NonNullable<NodeStyle["paints"]>[number];
export type PaintStackProps = {
  layers?: Paint[];
  kind?: "fill" | "stroke";
  hideHeader?: boolean;
  addBase?(): void;
  system?: DesignSystem;
  disabled?: boolean;
  previewBlocked?: boolean;
  palette?: string[] | (() => string[]);
  update(paints: Paint[], preview?: boolean): void;
  cancelPreview?(): void;
  headerActions?: ReactNode;
};
export function usePaintStack({
  layers = [],
  kind = "fill",
  hideHeader = false,
  system,
  disabled: locked = false,
  previewBlocked = false,
  palette,
  update: write,
  cancelPreview,
  headerActions,
}: PaintStackProps) {
  const disabled = locked || previewBlocked;
  const update = (paints: Paint[], preview = false) => {
    if (!disabled) write(paints, preview);
  };
  const label = kind === "stroke" ? "描边" : "填充";
  const change = (index: number, patch: Partial<Paint>, preview = false) =>
    update(
      layers.map((p, i) =>
        i === index
          ? {
              ...p,
              ...(patch.color !== undefined && { colorVariableId: undefined }),
              ...(patch.opacity !== undefined && {
                opacityVariableId: undefined,
              }),
              ...patch,
            }
          : p,
      ),
      preview,
    );
  const root = useRef<HTMLDivElement>(null);
  const reorder = (index: number, target: number) => {
    if (target < 0 || target >= layers.length || index === target) return;
    const reordered = layers.slice();
    reordered.splice(target, 0, ...reordered.splice(index, 1));
    update(reordered);
  };

  const drag = useStackDrag(layers.length, disabled, reorder, root);
  const move = (index: number, direction: number) =>
    reorder(index, index + direction);
  function rowKey(ev: React.KeyboardEvent, index: number) {
    if (disabled || !ev.altKey || !["ArrowUp", "ArrowDown"].includes(ev.key))
      return;
    ev.preventDefault();
    ev.stopPropagation();
    move(index, ev.key === "ArrowUp" ? -1 : 1);
  }
  function addLayer() {
    update([
      {
        id: crypto.randomUUID(),
        color: "#000000",
        opacity: 0.16,
        visible: true,
      },
      ...layers,
    ]);
  }
  function removeLayer(index: number) {
    update(layers.filter((_, i) => index !== i));
  }
  function toggleLayer(index: number) {
    change(index, { visible: !layers[index].visible });
  }
  function chooseBlend(index: number, value: string) {
    change(index, {
      blendMode: value === "normal" ? undefined : (value as Paint["blendMode"]),
    });
  }
  function bindLayer(
    index: number,
    prop: "colorVariableId" | "opacityVariableId",
    value: string,
  ) {
    change(index, { [prop]: value || undefined });
  }
  function setLayerColor(
    index: number,
    color: string,
    opacity: number,
    channel: PaintChannel,
  ) {
    change(index, {
      ...(channel !== "alpha" && { color }),
      ...(channel !== "color" && { opacity }),
    });
  }
  function previewLayer(
    index: number,
    color: string,
    opacity: number,
    channel: PaintChannel,
  ) {
    change(index, channel === "alpha" ? { opacity } : { color }, true);
  }

  return {
    root,
    drag,
    rowKey,
    layers,
    kind,
    hideHeader,
    system,
    disabled,
    palette,
    cancelPreview,
    headerActions,
    label,
    change,
    move,
    addLayer,
    removeLayer,
    toggleLayer,
    chooseBlend,
    bindLayer,
    setLayerColor,
    previewLayer,
  };
}

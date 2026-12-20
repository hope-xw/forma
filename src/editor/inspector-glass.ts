import { useRef } from "react";
import type { DesignDocument, DesignNode, NodeStyle } from "../domain/document";
import {
  glassPresets,
  liquidGlassFor,
  supportsLiquidGlass,
} from "../domain/liquid-glass";
import type { usePropertyGesture } from "./useInspector";
import { useRangeGesture } from "./useRangeGesture";

type GlassGesture = Pick<
  ReturnType<typeof usePropertyGesture>,
  "cancel" | "owns"
>;
type StyleChange = (
  get: (node: DesignNode) => Partial<NodeStyle>,
  preview?: boolean,
  key?: string,
) => void;

function preset(material: ReturnType<typeof liquidGlassFor>) {
  if (!material?.visible) return "off";
  for (const id of ["regular", "clear"] as const) {
    const p = glassPresets[id];
    if (
      p.highlight === material.highlight &&
      p.transmission === material.transmission &&
      p.refraction === material.refraction
    )
      return id;
  }
  return "custom";
}

const adjustments = [
  ["transmission", "透光", "保留底色，同时让更多背景色穿过表面"],
  ["refraction", "折射", "调整圆角与边缘的背景弯折，前景文字保持清晰"],
  ["highlight", "高光", "调整边缘反光和指针附近的光泽"],
] as const;

export function glassControls(
  nodes: DesignNode[],
  doc: DesignDocument,
  disabled: boolean,
  gesture: GlassGesture,
  change: StyleChange,
) {
  if (!nodes.length || !nodes.every(supportsLiquidGlass)) return null;
  const get = (node: DesignNode) => liquidGlassFor(node, doc);
  const values = nodes.map(get);
  const enabled = values.every((m) => m?.visible);
  const mode = preset(values[0]);
  const sameMode = values.every((m) => preset(m) === mode);
  function selectMode(id: string) {
    change((n) => ({
      liquidGlass:
        id === "off" || id === "restore"
          ? { ...(get(n) ?? glassPresets.regular), visible: id === "restore" }
          : { ...glassPresets[id === "clear" ? "clear" : "regular"] },
    }));
  }
  const controls = !enabled
    ? []
    : adjustments.map(([key, label, hint]) => {
        const name = "液态玻璃" + label;
        const first = values[0]![key];
        const value = values.every((m) => m![key] === first)
          ? first
          : undefined;
        const blocked =
          disabled ||
          (key === "refraction" &&
            nodes.every((n) => n.style.backdropBlurVisible === false));
        const adjust = (amount: number, preview = false) =>
          change(
            (n) => ({
              liquidGlass: {
                ...get(n)!,
                [key]: Math.min(100, Math.max(0, amount)),
              },
            }),
            preview,
            name,
          );
        const cancel = () => gesture.cancel(name);
        return {
          key,
          label,
          name,
          value,
          blocked,
          tip: blocked && !disabled ? "启用背景模糊后可调整折射" : hint,
          cancel,
          preview: (v: string) =>
            v === "" ? cancel() : adjust(Number(v), true),
          commit: (v: string) => adjust(Number(v)),
          previewRange: (amount: number) => adjust(amount, true),
          finishRange: (amount: number) => {
            if (gesture.owns(name)) adjust(amount);
          },
        };
      });
  return {
    disabled,
    mode,
    sameMode,
    selectMode,
    controls,
    canRestore: !enabled && values.some((m) => m && !m.visible),
  };
}

export type GlassControls = NonNullable<ReturnType<typeof glassControls>>;
export type GlassAdjustment = GlassControls["controls"][number];

export function useGlassRange({
  cancel,
  previewRange,
  finishRange,
}: GlassAdjustment) {
  const control = useRef<HTMLInputElement>(null);
  const range = useRangeGesture(() => {
    if (control.current) finishRange(control.current.valueAsNumber);
  }, cancel);
  function onChange(ev: React.ChangeEvent<HTMLInputElement>) {
    if (!range.cancelled()) previewRange(ev.target.valueAsNumber);
  }
  return { ref: control, ...range.events, onChange };
}

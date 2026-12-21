import { useRef } from "react";
import type { DesignDocument, DesignNode, NodeStyle } from "../domain/document";
import {
  glassPresets,
  liquidGlassFor,
  supportsLiquidGlass,
} from "../domain/liquid-glass";
import { useRangeGesture } from "./useRangeGesture";

export interface EffectGesture {
  cancel(key: string): void;
  owns(key: string): boolean;
}
export type EffectChange = (
  get: (node: DesignNode) => Partial<NodeStyle> | undefined,
  preview?: boolean,
  key?: string,
) => void;

function preset(material: ReturnType<typeof liquidGlassFor>) {
  if (!material) return "custom";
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
  gesture: EffectGesture,
  change: EffectChange,
) {
  if (!nodes.length || !nodes.every(supportsLiquidGlass)) return null;
  const get = (node: DesignNode) => liquidGlassFor(node, doc);
  const values = nodes.map(get);
  if (values.some((m) => !m)) return null;
  const mode = preset(values[0]);
  const sameMode = values.every((m) => preset(m) === mode);
  function selectMode(id: "regular" | "clear") {
    change((n) => ({
      liquidGlass: { ...glassPresets[id], visible: get(n)!.visible },
    }));
  }
  const controls = adjustments.map(([key, label, hint]) => {
    const name = "液态玻璃" + label;
    const first = values[0]![key];
    const value = values.every((m) => m![key] === first) ? first : undefined;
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
      adjusting: gesture.owns(name),
      tip: blocked && !disabled ? "启用背景模糊后可调整折射" : hint,
      cancel,
      preview: (v: string) => (v === "" ? cancel() : adjust(Number(v), true)),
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

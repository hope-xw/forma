import { parseTracks } from "../domain/grid-tracks";
import type { NodeStyle } from "../domain/node";
import { type CSSProperties, useEffect, useRef, useState } from "react";

export type DraftNumberInputProps = {
  value?: number;
  min: number;
  max: number;
  step?: number | "any";
  onCommit(value: number): void;
  onClear?(): void;
  feedback?: "inline" | "tooltip";
  validate?(value: number): string | undefined;
  disabled?: boolean;
  "aria-label": string;
  placeholder?: string;
  title?: string;
  style?: CSSProperties;
};
export function useDraftNumberInput({
  value,
  min,
  max,
  step = "any",
  onCommit,
  onClear,
  feedback,
  validate,
  disabled,
  ...props
}: DraftNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const cancelledRef = useRef(false);
  useEffect(() => {
    setDraft(null);
    setError(undefined);
  }, [value, disabled]);
  function validation(input: HTMLInputElement) {
    if (!feedback || draft === null || disabled) return;
    const next = input.valueAsNumber;
    if (input.validity.badInput) return "请输入数字，按 Esc 恢复";
    if (!input.value.trim())
      return onClear ? undefined : "不能为空，按 Esc 恢复";
    if (
      !Number.isFinite(next) ||
      next < min ||
      next > max ||
      !input.validity.valid
    )
      return `请输入 ${min}–${max} 的${step === 1 ? "整数" : "数字"}`;
    return validate?.(next);
  }
  function changeNumber(ev: React.ChangeEvent<HTMLInputElement>) {
    setDraft(ev.currentTarget.value);
    setError(undefined);
  }
  function handleNumberKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Escape" || ev.key === "Enter") {
      ev.preventDefault();
      ev.stopPropagation();
      cancelledRef.current = ev.key === "Escape";
      const reason = !cancelledRef.current && validation(ev.currentTarget);
      if (reason) {
        setError(reason);
        return;
      }
      ev.currentTarget.blur();
    }
  }
  function finishNumber(ev: React.FocusEvent<HTMLInputElement>) {
    const input = ev.currentTarget;
    const cancelled = cancelledRef.current;
    cancelledRef.current = false;
    const reason = !cancelled && validation(input);
    if (reason) {
      setError(reason);
      return;
    }
    setError(undefined);
    setDraft(null);
    if (cancelled || disabled || draft === null || input.validity.badInput)
      return;
    if (!input.value.trim()) {
      onClear?.();
      return;
    }
    const next = input.valueAsNumber;
    if (
      Number.isFinite(next) &&
      next >= min &&
      next <= max &&
      input.validity.valid &&
      next !== value
    )
      onCommit(next);
  }
  return {
    changeNumber,
    handleNumberKey,
    finishNumber,
    value,
    min,
    max,
    step,
    feedback,
    disabled,
    props,
    draft,
    error,
  };
}

export type GridTracksProps = {
  style: NodeStyle;
  disabled: boolean;
  previewBlocked?: boolean;
  commit: (value: Partial<NodeStyle>) => void;
};
export function useGridTracks({
  style,
  disabled: locked,
  previewBlocked = false,
  commit: write,
}: GridTracksProps) {
  const disabled = locked || previewBlocked;
  const commit = (value: Partial<NodeStyle>) => {
    if (!disabled) write(value);
  };
  const [axis, setAxis] = useState<"column" | "row">("column");
  const columns = axis === "column";
  const key = columns ? "gridTracks" : "gridRowTracks";
  const tracks = style[key]
    ? parseTracks(style[key]!)
    : Array.from({ length: columns ? (style.columns ?? 2) : 1 }, () =>
        columns
          ? { value: 1, unit: "fr" }
          : style.gridRowHeight
            ? { value: style.gridRowHeight, unit: "px" }
            : { value: 1, unit: "auto" },
      );
  const store = (next: typeof tracks) =>
    commit({
      [key]: next
        .map((t) => (t.unit === "auto" ? "auto" : t.value + t.unit))
        .join(" "),
      ...(columns ? { columns: next.length } : {}),
    });
  const name = columns ? "列" : "行";
  return {
    addTrack() {
      store([...tracks, { value: 1, unit: columns ? "fr" : "auto" }]);
    },
    setTrackExtent(i: number, value: number) {
      store(tracks.map((a, j) => (i === j ? { ...a, value } : a)));
    },
    removeTrack(i: number) {
      store(tracks.filter((_, j) => j !== i));
    },
    resetTracks() {
      commit({ [key]: undefined });
    },
    changeUnit(index: number, unit: string) {
      const dimension = columns ? style.width : style.height;
      const value =
        unit === "px" ? Math.max(1, Math.round(dimension / tracks.length)) : 1;
      store(tracks.map((track, j) => (j === index ? { unit, value } : track)));
    },
    style,
    disabled,
    commit,
    axis,
    setAxis,
    columns,
    key,
    tracks,
    store,
    name,
  } as const;
}

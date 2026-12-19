import { Plus, Minus, Columns3 } from "./icons";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { parseTracks } from "../domain/grid-tracks";
import type { NodeStyle } from "../domain/node";

/** Numeric inspector fields keep the user's text until the blur that ends the edit. */
export function DraftNumberInput({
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
}: {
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
}) {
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
  return (
    <>
      <input
        {...props}
        aria-invalid={error ? true : undefined}
        aria-description={error}
        data-tip={error ? props["aria-label"] : undefined}
        data-tip-desc={error}
        style={
          error
            ? {
                ...props.style,
                outline:
                  "var(--draft-error-outline, 1px solid var(--figma-danger))",
                outlineOffset: -1,
              }
            : props.style
        }
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={draft ?? value ?? ""}
        onChange={(ev) => {
          setDraft(ev.currentTarget.value);
          setError(undefined);
        }}
        onKeyDown={(ev) => {
          if (ev.nativeEvent.isComposing) return;
          if (ev.key === "Escape" || ev.key === "Enter") {
            ev.preventDefault();
            ev.stopPropagation();
            cancelledRef.current = ev.key === "Escape";
            const reason =
              !cancelledRef.current && validation(ev.currentTarget);
            if (reason) {
              setError(reason);
              return;
            }
            ev.currentTarget.blur();
          }
        }}
        onBlur={(ev) => {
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
          if (
            cancelled ||
            disabled ||
            draft === null ||
            input.validity.badInput
          )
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
        }}
      />
      {error && feedback === "inline" && (
        <small role="alert" style={{ color: "var(--figma-danger)" }}>
          {error}
        </small>
      )}
    </>
  );
}

export function GridTracks({
  style,
  disabled: locked,
  previewBlocked = false,
  commit: write,
}: {
  style: NodeStyle;
  disabled: boolean;
  previewBlocked?: boolean;
  commit: (value: Partial<NodeStyle>) => void;
}) {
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
  return (
    <details className="advanced-properties track-editor">
      <summary>
        <Columns3 size={14} />
        网格轨道
      </summary>
      <div className="track-toolbar">
        <select
          aria-label="轨道方向"
          value={axis}
          onChange={(ev) => setAxis(ev.target.value as typeof axis)}
        >
          <option value="column">列轨道</option>
          <option value="row">行轨道</option>
        </select>
        <button
          className="icon-btn icon-btn-sm"
          aria-label={"添加" + name + "轨道"}
          data-tip={"添加" + name + "轨道"}
          disabled={disabled || tracks.length >= 64}
          onClick={() =>
            store([...tracks, { value: 1, unit: columns ? "fr" : "auto" }])
          }
        >
          <Plus size={14} />
        </button>
      </div>
      {tracks.map((t, i) => {
        const label = "第 " + (i + 1) + " " + name;
        return (
          <div className="track-row" key={axis + i}>
            <span>
              {name} {i + 1}
            </span>
            {t.unit !== "auto" && (
              <DraftNumberInput
                key={t.unit + ":" + t.value}
                feedback="tooltip"
                aria-label={label + "尺寸"}
                min={0.01}
                max={10000}
                value={t.value}
                disabled={disabled}
                onCommit={(value) =>
                  store(tracks.map((a, j) => (i === j ? { ...a, value } : a)))
                }
              />
            )}
            <select
              style={
                t.unit === "auto" ? { gridColumn: "2 / span 2" } : undefined
              }
              aria-label={label + "模式"}
              disabled={disabled}
              value={t.unit}
              onChange={(ev) => {
                const unit = ev.target.value;
                store(
                  tracks.map((a, j) =>
                    i === j
                      ? {
                          unit,
                          value:
                            unit === "px"
                              ? Math.max(
                                  1,
                                  Math.round(
                                    (columns ? style.width : style.height) /
                                      tracks.length,
                                  ),
                                )
                              : 1,
                        }
                      : a,
                  ),
                );
              }}
            >
              <option value="px">固定 px</option>
              <option value="fr">比例 fr</option>
              <option value="auto">适应内容</option>
            </select>
            <button
              className="icon-btn icon-btn-sm"
              data-tip={"删除" + label}
              aria-label={"删除" + label}
              disabled={disabled || tracks.length === 1}
              onClick={() => store(tracks.filter((_, j) => j !== i))}
            >
              <Minus size={13} />
            </button>
          </div>
        );
      })}
      {style[key] && (
        <button
          disabled={disabled}
          onClick={() => commit({ [key]: undefined })}
        >
          {columns ? "恢复等宽列" : "恢复默认行高"}
        </button>
      )}
    </details>
  );
}

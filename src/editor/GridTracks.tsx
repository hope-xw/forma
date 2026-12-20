import {
  useDraftNumberInput,
  useGridTracks,
  type DraftNumberInputProps,
  type GridTracksProps,
} from "./useGridTracks";

import { Plus, Minus, Columns3 } from "./icons";

/** Numeric inspector fields keep the user's text until the blur that ends the edit. */
export function DraftNumberInput(inputProps: DraftNumberInputProps) {
  const {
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
  } = useDraftNumberInput(inputProps);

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
        onChange={changeNumber}
        onKeyDown={handleNumberKey}
        onBlur={finishNumber}
      />
      {error && feedback === "inline" && (
        <small role="alert" style={{ color: "var(--figma-danger)" }}>
          {error}
        </small>
      )}
    </>
  );
}

export function GridTracks(props: GridTracksProps) {
  const {
    addTrack,
    setTrackExtent,
    removeTrack,
    resetTracks,
    changeUnit,
    style,
    disabled,
    axis,
    setAxis,
    columns,
    key,
    tracks,
    name,
  } = useGridTracks(props);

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
          onClick={addTrack}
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
                onCommit={(value) => setTrackExtent(i, value)}
              />
            )}
            <select
              style={
                t.unit === "auto" ? { gridColumn: "2 / span 2" } : undefined
              }
              aria-label={label + "模式"}
              disabled={disabled}
              value={t.unit}
              onChange={(event) => changeUnit(i, event.target.value)}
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
              onClick={() => removeTrack(i)}
            >
              <Minus size={13} />
            </button>
          </div>
        );
      })}
      {style[key] && (
        <button disabled={disabled} onClick={resetTracks}>
          {columns ? "恢复等宽列" : "恢复默认行高"}
        </button>
      )}
    </details>
  );
}

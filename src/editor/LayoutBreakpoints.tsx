import {
  useLayoutBreakpoints,
  type LayoutBreakpointsProps,
} from "./useLayoutBreakpoints";
import { onDetailsToggle } from "./react-events";
import { DraftNumberInput } from "./GridTracks";
import { ColorField } from "./ColorField";
import { Plus, Minus, RotateCcw } from "./icons";

const fields = [
  ["maxWidth", "最大宽度", 1, 10000],
  ["columns", "列数", 1, 64],
  ["gap", "间距", 0, 1000],
  ["rowGap", "行间距", 0, 1000],
  ["padding", "内边距", 0, 1000],
  ["radius", "圆角", 0, 1000],
  ["opacity", "不透明度", 0, 100],
] as const;

export function LayoutBreakpoints(props: LayoutBreakpointsProps) {
  const {
    rules,
    activeMaxWidth,
    grid,
    appearanceOnly,
    baseFill,
    disabled,
    open,
    setOpen,
    add,
    remove,
    validate,
    setField,
    setFill,
  } = useLayoutBreakpoints(props);
  return (
    <details
      className="advanced-properties breakpoint-editor"
      open={open}
      onToggle={onDetailsToggle(setOpen)}
    >
      <summary>
        容器断点{rules.length ? " · " + rules.length : ""}
        {activeMaxWidth !== undefined && ` · 当前 ≤ ${activeMaxWidth}`}
      </summary>
      {rules.map((r, i) => (
        <fieldset key={r.maxWidth} disabled={disabled}>
          <legend>
            <span>
              {activeMaxWidth === r.maxWidth && "当前 "}≤ {r.maxWidth} px
            </span>{" "}
            <button
              className="icon-btn icon-btn-sm"
              disabled={disabled}
              aria-label={"移除断点 " + (i + 1)}
              data-tip={"移除断点 " + (i + 1)}
              onClick={() => remove(i)}
            >
              <Minus size={14} />
            </button>
          </legend>
          {fields
            .filter(([key]) =>
              appearanceOnly
                ? ["maxWidth", "radius", "opacity"].includes(key)
                : key !== "columns" || grid,
            )
            .map(([key, name, min, max]) => (
              <label key={key}>
                {key === "opacity" ? name + " (%)" : name}
                <DraftNumberInput
                  key={String(r[key])}
                  feedback="inline"
                  validate={(n) => validate(i, key, n)}
                  aria-label={"断点 " + (i + 1) + " " + name}
                  min={min}
                  max={max}
                  disabled={disabled}
                  step={key === "maxWidth" || key === "columns" ? 1 : "any"}
                  value={
                    key === "opacity" && r.opacity !== undefined
                      ? Number((r.opacity * 100).toFixed(8))
                      : r[key]
                  }
                  placeholder="继承"
                  onClear={
                    key === "maxWidth" || r[key] === undefined
                      ? undefined
                      : () => setField(i, key)
                  }
                  onCommit={(n) => setField(i, key, n)}
                />
              </label>
            ))}
          <div className="breakpoint-fill">
            <span>填充</span>
            <ColorField
              label={"断点 " + (i + 1) + " 填充"}
              color={
                r.fill ??
                rules
                  .filter((b) => b.maxWidth > r.maxWidth && b.fill)
                  .sort((a, b) => a.maxWidth - b.maxWidth)[0]?.fill ??
                baseFill
              }
              allowAlpha={false}
              disabled={disabled}
              onChange={(fill) => setFill(i, fill)}
            />
            <button
              type="button"
              className="icon-btn icon-btn-sm"
              aria-label={"断点 " + (i + 1) + " 恢复继承填充"}
              data-tip="恢复继承填充"
              disabled={disabled || r.fill === undefined}
              onClick={() => setFill(i)}
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </fieldset>
      ))}
      <button
        type="button"
        className="breakpoint-add"
        disabled={disabled || rules.length >= 8}
        onClick={add}
      >
        <Plus size={14} />
        添加断点
      </button>
    </details>
  );
}

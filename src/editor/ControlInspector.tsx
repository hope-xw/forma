import { mixedCheckbox } from "./react-events";
import {
  names,
  rangeError,
  segmentIndex,
  shared,
  useControlInspector,
  useSegments,
  useTextEntry,
  type Control,
  type Props,
  type SegmentsProps,
  type TextEntryProps,
} from "./useControlInspector";

import { ChevronDown, ChevronUp, Minus, Plus } from "./icons";
import "./control-inspector.css";

const kinds: Record<Control["kind"], string> = {
  button: "按钮",
  switch: "开关",
  checkbox: "复选框",
  textfield: "文本框",
  slider: "滑块",
  stepper: "步进器",
  progress: "进度条",
  segmented: "分段选择",
};

const numericDefaults = { min: 0, max: 100, step: 1 };

function TextEntry(props: TextEntryProps) {
  const {
    changeDraft,
    handleDraftKey,
    finishDraft,
    label,
    value,
    numeric,
    draft,
    error,
    errorId,
  } = useTextEntry(props);

  const input = (
    <input
      type="text"
      aria-label={label}
      inputMode={numeric ? "decimal" : undefined}
      value={draft ?? value ?? ""}
      placeholder={value === undefined ? "多值" : ""}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      onChange={changeDraft}
      onKeyDown={handleDraftKey}
      onBlur={finishDraft}
    />
  );
  return (
    <>
      {numeric ? (
        <label className="property-field">
          <span>{label}</span>
          {input}
        </label>
      ) : (
        input
      )}
      {error && (
        <span className="control-error" id={errorId} role="alert">
          {error}
        </span>
      )}
    </>
  );
}
function Flag({
  label,
  value,
  change,
}: {
  label: string;
  value: boolean | undefined;
  change: (v: boolean) => void;
}) {
  return (
    <label>
      <input
        type="checkbox"
        aria-label={label}
        ref={mixedCheckbox(value === undefined)}
        checked={value ?? false}
        onChange={(ev) => change(ev.currentTarget.checked)}
      />
      {label}
    </label>
  );
}
export { segmentIndex } from "./useControlInspector";

export { withSegments } from "./useControlInspector";

function Segments(props: SegmentsProps) {
  const {
    controls,
    options,
    active,
    list,
    move,
    add,
    chooseSegment,
    removeSegment,
    renameSegment,
    validateSegment,
  } = useSegments(props);

  if (!shared(controls, (c) => JSON.stringify(c.options ?? [])))
    return <div className="control-hint">所选控件的选项不同，请单独编辑</div>;
  return (
    <>
      <label className="control-row">
        默认选项
        <select
          aria-label="默认选项"
          value={active ?? ""}
          disabled={!options.length}
          onChange={chooseSegment}
        >
          {(active === undefined || active === -1) && (
            <option disabled value={active ?? ""}>
              {active === undefined ? "多值" : "请选择"}
            </option>
          )}
          {options.map((s, i) => (
            <option key={i} value={i}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <details ref={list} className="advanced-properties">
        <summary>选项 · {options.length}</summary>
        {options.map((s, i) => {
          const selected = controls.some((c) => segmentIndex(c) === i);
          const rows = [
            ["上移", ChevronUp, i === 0, () => move(i, -1)],
            ["下移", ChevronDown, i === options.length - 1, () => move(i, 1)],
            [
              "移除",
              Minus,
              selected || options.length === 1,
              () => removeSegment(i),
            ],
          ] as const;
          return (
            <div key={i} className="control-option">
              <TextEntry
                label={"选项 " + (i + 1)}
                value={s}
                validate={(value) => validateSegment(i, value)}
                commit={(value) => renameSegment(i, value)}
              />
              {rows.map(([action, Icon, disabled, onClick]) => (
                <button
                  type="button"
                  key={action}
                  aria-label={action + "选项 " + (i + 1)}
                  data-tip={action + "选项"}
                  data-tip-desc={
                    action === "移除" && selected
                      ? "请先指定其他默认选项"
                      : undefined
                  }
                  className="icon-btn icon-btn-sm"
                  disabled={disabled}
                  onClick={onClick}
                >
                  <Icon size={14} />
                </button>
              ))}
            </div>
          );
        })}
        <button
          type="button"
          className="control-add"
          onClick={add}
          disabled={options.length >= 20}
        >
          <Plus size={14} />
          {options.length >= 20 ? "最多 20 个选项" : "添加选项"}
        </button>
      </details>
    </>
  );
}

export { rangeError } from "./useControlInspector";
export function ControlInspector(props: Props) {
  const {
    nodes,
    controls,
    kind,
    protectedChild,
    readOnly,
    segments,
    setLabel,
    setValue,
    setDisabled,
    setNumber,
    numeric,
    toggle,
    fields,
  } = useControlInspector(props);

  return (
    <section
      className="control-inspector"
      aria-label="控件属性"
      key={JSON.stringify(nodes.map((n) => n.id))}
    >
      <div className="section-title">
        控件 · {kind ? kinds[kind] : "多种类型"}
      </div>
      <fieldset className="control-fields" disabled={readOnly}>
        <label
          className="control-row"
          data-tip="可访问名称"
          data-tip-desc="供读屏软件识别控件，不修改图层文字"
        >
          可访问名称
          <TextEntry
            label="可访问名称"
            value={shared(controls, (c) => c.label)}
            validate={(v) =>
              !v.trim()
                ? "请输入可访问名称"
                : v.length > 200
                  ? "最多 200 个字符，已超出 " + (v.length - 200) + " 个"
                  : undefined
            }
            commit={setLabel}
          />
        </label>
        {protectedChild ? (
          <div className="control-hint">
            实例内部控件，请在主组件中调整状态和选项
          </div>
        ) : (
          <>
            {kind === "textfield" && (
              <label className="control-row">
                初始文本
                <TextEntry
                  label="初始文本"
                  value={shared(controls, (c) => String(c.value))}
                  validate={(v) =>
                    v.length > 10000 ? "初始文本最多 10000 个字符" : undefined
                  }
                  commit={setValue}
                />
              </label>
            )}
            {numeric && (
              <div className="control-grid">
                {fields.map((key) => {
                  const label =
                    kind === "progress" && key === "value"
                      ? "当前值"
                      : names[key];
                  return (
                    <div key={key}>
                      <TextEntry
                        label={label}
                        numeric
                        step={
                          key === "value" && kind !== "progress"
                            ? shared(
                                controls,
                                (c) => c.step ?? numericDefaults.step,
                              )
                            : undefined
                        }
                        value={shared(controls, (c) =>
                          String(
                            key === "value"
                              ? c.value
                              : (c[key] ?? numericDefaults[key]),
                          ),
                        )}
                        validate={(raw) => rangeError(controls, key, raw)}
                        commit={(v) => setNumber(key, v)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
            {kind === "segmented" && <Segments {...segments} />}
            {controls.every((c) => c.kind !== "progress") && (
              <div className="control-flags">
                {toggle && (
                  <Flag
                    label={kind === "switch" ? "初始开启" : "初始选中"}
                    value={shared(controls, (c) => Boolean(c.value))}
                    change={setValue}
                  />
                )}
                <Flag
                  label="禁用控件"
                  value={shared(controls, (c) => c.disabled ?? false)}
                  change={setDisabled}
                />
              </div>
            )}
          </>
        )}
      </fieldset>
    </section>
  );
}

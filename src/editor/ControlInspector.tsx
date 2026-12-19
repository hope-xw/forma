import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Minus, Plus } from "./icons";
import type { EditorController } from "./useEditor";
import type { DesignNode } from "../domain/document";
import { instanceAncestor } from "../domain/tree";
import "./control-inspector.css";

type Control = NonNullable<DesignNode["control"]>;
type Props = {
  editor: EditorController;
  nodes: readonly DesignNode[];
  disabled: boolean;
};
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
const names = { value: "初始值", min: "最小值", max: "最大值", step: "步长" };
const numericDefaults = { min: 0, max: 100, step: 1 };
type NumericKey = keyof typeof names;
type Update = (transform: (control: Control) => Control) => void;

function shared<T>(controls: Control[], read: (control: Control) => T) {
  const first = read(controls[0]);
  return controls.every((c) => read(c) === first) ? first : undefined;
}

function TextEntry({
  label,
  value,
  commit,
  validate,
  numeric = false,
  step,
}: {
  label: string;
  value: string | undefined;
  commit: (raw: string) => void;
  validate: (raw: string) => string | undefined;
  numeric?: boolean;
  step?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const errorId = useId();
  const cancel = useRef(false);
  useEffect(() => {
    setDraft(null);
    setError(undefined);
  }, [value]);
  const input = (
    <input
      type="text"
      aria-label={label}
      inputMode={numeric ? "decimal" : undefined}
      value={draft ?? value ?? ""}
      placeholder={value === undefined ? "多值" : ""}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      onChange={(ev) => {
        setDraft(ev.currentTarget.value);
        setError(undefined);
      }}
      onKeyDown={(ev) => {
        if (ev.nativeEvent.isComposing) return;
        if (ev.key === "Escape" || ev.key === "Enter") {
          ev.preventDefault();
          ev.stopPropagation();
          if (ev.key === "Escape") cancel.current = true;
          else if (draft !== null) {
            const message = validate(draft);
            if (message) {
              setError(message);
              return;
            }
          }
          ev.currentTarget.blur();
        } else if (
          numeric &&
          (ev.key === "ArrowUp" || ev.key === "ArrowDown")
        ) {
          ev.preventDefault();
          const n = Number(draft ?? value);
          if (!Number.isFinite(n)) return;
          const next =
            n +
            (ev.key === "ArrowUp" ? 1 : -1) *
              (step ?? 1) *
              (ev.shiftKey ? 10 : ev.altKey && step === undefined ? 0.1 : 1);
          setDraft(String(Number(next.toPrecision(14))));
          setError(undefined);
        }
      }}
      onBlur={(ev) => {
        const raw = ev.currentTarget.value;
        const skip = cancel.current;
        cancel.current = false;
        if (!skip && raw !== value && (draft !== null || raw !== "")) {
          const message = validate(raw);
          if (message) {
            setError(message);
            return;
          }
          commit(raw);
        }
        setError(undefined);
        setDraft(null);
      }}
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
        ref={(el) => {
          if (el) el.indeterminate = value === undefined;
        }}
        checked={value ?? false}
        onChange={(ev) => change(ev.currentTarget.checked)}
      />
      {label}
    </label>
  );
}

export function segmentIndex(c: Control) {
  const options = c.options ?? [];
  const label = typeof c.value === "string" ? options.indexOf(c.value) : -1;
  const index = label >= 0 ? label : Number(c.value);
  return Number.isInteger(index) && index >= 0 && index < options.length
    ? index
    : -1;
}
export function withSegments(
  c: Control,
  options: string[],
  index: number,
): Control {
  const value = typeof c.value === "string" ? options[index] : index;
  return { ...c, options, value };
}
function Segments({
  controls,
  update,
}: {
  controls: Control[];
  update: Update;
}) {
  const options = controls[0].options ?? [];
  const active = shared(controls, segmentIndex);
  const list = useRef<HTMLDetailsElement>(null);
  if (!shared(controls, (c) => JSON.stringify(c.options ?? [])))
    return <div className="control-hint">所选控件的选项不同，请单独编辑</div>;
  const move = (index: number, dir: number) => {
    const next = options.slice();
    const target = index + dir;
    [next[index], next[target]] = [next[target], next[index]];
    update((c) => {
      const selected = segmentIndex(c);
      return withSegments(
        c,
        next,
        selected === index
          ? target
          : selected === target
            ? index
            : Math.max(0, selected),
      );
    });
  };
  const add = () => {
    let n = options.length + 1;
    while (options.includes("选项 " + n)) n++;
    const next = [...options, "选项 " + n];
    update((c) => withSegments(c, next, Math.max(0, segmentIndex(c))));
    requestAnimationFrame(() => {
      const field = list.current?.querySelectorAll("input")[next.length - 1];
      field?.focus();
      field?.select();
      field?.scrollIntoView({ block: "nearest" });
    });
  };
  return (
    <>
      <label className="control-row">
        默认选项
        <select
          aria-label="默认选项"
          value={active ?? ""}
          disabled={!options.length}
          onChange={(e) => {
            const index = Number(e.currentTarget.value);
            update((c) => withSegments(c, options, index));
          }}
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
              () => {
                const next = options.filter((_, j) => j !== i);
                update((c) => {
                  const old = segmentIndex(c);
                  return withSegments(
                    c,
                    next,
                    old > i ? old - 1 : Math.max(0, old),
                  );
                });
              },
            ],
          ] as const;
          return (
            <div key={i} className="control-option">
              <TextEntry
                label={"选项 " + (i + 1)}
                value={s}
                validate={(v) =>
                  !v.trim()
                    ? "请输入选项名称"
                    : v.trim().length > 200
                      ? "选项名称最多 200 个字符"
                      : options.some(
                            (option, j) => i !== j && option === v.trim(),
                          )
                        ? "选项名称已使用"
                        : undefined
                }
                commit={(v) => {
                  const next = options.slice();
                  next[i] = v.trim();
                  update((c) =>
                    withSegments(c, next, Math.max(0, segmentIndex(c))),
                  );
                }}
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

export function rangeError(controls: Control[], key: NumericKey, raw: string) {
  const n = Number(raw);
  if (
    !raw.trim() ||
    !Number.isFinite(n) ||
    !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(raw.trim())
  )
    return "请输入有效数字";
  for (const c of controls) {
    const min = key === "min" ? n : (c.min ?? 0),
      max = key === "max" ? n : (c.max ?? 100),
      step = key === "step" ? n : (c.step ?? 1),
      value = key === "value" ? n : Number(c.value);
    if (min >= max) return "最大值须大于最小值";
    if (value < min || value > max)
      return key === "value"
        ? "请输入 " + min + " 到 " + max + " 之间的值"
        : "范围须包含当前值 " + value;
    if (c.kind === "progress") continue;
    if (step <= 0) return "步长须大于 0";
    const steps = (value - min) / step;
    if (c.kind === "slider" && Math.abs(steps - Math.round(steps)) > 1e-8)
      return "初始值须从最小值按步长递增";
  }
}
export function ControlInspector({ editor: e, nodes, disabled }: Props) {
  const controls = nodes.map((n) => n.control!);
  const kind = shared(controls, (c) => c.kind);
  const protectedChild = nodes.some((n) => instanceAncestor(e.committed, n.id));
  const readOnly = disabled || e.devMode || e.hasPreview || !e.tabActive;
  const update: Update = (transform) => {
    if (
      readOnly ||
      e.previewRef.current ||
      e.historyRef.current.present !== e.committed
    )
      return;
    const operations = nodes.flatMap((node, i) => {
      const control = transform(controls[i]);
      return JSON.stringify(control) === JSON.stringify(controls[i])
        ? []
        : [{ type: "update" as const, id: node.id, patch: { control } }];
    });
    if (operations.length) e.attempt(() => e.apply(operations));
  };
  const numeric =
    kind === "slider" || kind === "stepper" || kind === "progress";
  const toggle = controls.every(
    (c) => c.kind === "switch" || c.kind === "checkbox",
  );
  const fields: NumericKey[] =
    kind === "progress"
      ? ["value", "min", "max"]
      : ["value", "step", "min", "max"];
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
            commit={(label) => update((c) => ({ ...c, label }))}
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
                  commit={(value) => update((c) => ({ ...c, value }))}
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
                        commit={(v) =>
                          update((c) => ({ ...c, [key]: Number(v) }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
            )}
            {kind === "segmented" && (
              <Segments controls={controls} update={update} />
            )}
            {controls.every((c) => c.kind !== "progress") && (
              <div className="control-flags">
                {toggle && (
                  <Flag
                    label={kind === "switch" ? "初始开启" : "初始选中"}
                    value={shared(controls, (c) => Boolean(c.value))}
                    change={(value) => update((c) => ({ ...c, value }))}
                  />
                )}
                <Flag
                  label="禁用控件"
                  value={shared(controls, (c) => c.disabled ?? false)}
                  change={(disabled) => update((c) => ({ ...c, disabled }))}
                />
              </div>
            )}
          </>
        )}
      </fieldset>
    </section>
  );
}

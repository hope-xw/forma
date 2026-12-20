import { useValueField, type ValueFieldProps } from "./usePrototypeComposer";
import { fieldKey } from "./field-events";
import {
  type PrototypeComposerProps,
  usePrototypeComposer,
} from "./usePrototypeComposer";
import {
  labels,
  triggerName,
  type Kind,
  type Trigger,
  type Catalog,
} from "./prototype-catalog";
import { actionSchema } from "../domain/prototype";
import { ColorField } from "./ColorField";
export {
  labels,
  triggerName,
  type Catalog,
  actionCatalog,
} from "./prototype-catalog";

export function ValueField(props: ValueFieldProps) {
  const {
    value,
    colorLabel,
    disabled,
    control,
    onChange,
    name,
    issue,
    validate,
    checkNumber,
    commitNumber,
    commitText,
    selectOption,
  } = useValueField(props);
  if (control?.kind === "segmented" && control.options?.length) {
    const named = typeof control.value === "string";
    const selected = named
      ? control.options.indexOf(String(value))
      : Number(value);
    const missing =
      !Number.isInteger(selected) ||
      selected < 0 ||
      selected >= control.options.length;
    return (
      <select
        disabled={disabled}
        aria-label={name}
        value={missing ? "" : selected}
        onChange={(ev) => selectOption(ev.target.value)}
      >
        {missing && (
          <option value="" disabled>
            选项不可用
          </option>
        )}
        {control.options.map((text, i) => (
          <option value={i} key={i}>
            {text}
          </option>
        ))}
      </select>
    );
  }
  if (
    colorLabel &&
    typeof value === "string" &&
    /^#[0-9a-f]{6}$/i.test(value)
  ) {
    return (
      <ColorField
        disabled={disabled}
        label={colorLabel}
        color={value}
        allowAlpha={false}
        onChange={(hex) => onChange(hex)}
      />
    );
  }
  if (typeof value === "number") {
    return (
      <div className="prototype-number">
        <input
          type="number"
          step="any"
          defaultValue={value}
          disabled={disabled}
          aria-label={name}
          aria-invalid={!!issue}
          aria-description={issue}
          onChange={checkNumber}
          onBlur={commitNumber}
          onKeyDown={fieldKey(value, validate)}
        />
        {issue && <small role="alert">{issue}</small>}
      </div>
    );
  }
  return typeof value === "boolean" ? (
    <select
      disabled={disabled}
      aria-label={name}
      value={String(value)}
      onChange={(e) => onChange(e.target.value === "true")}
    >
      <option value="true">真</option>
      <option value="false">假</option>
    </select>
  ) : (
    <input
      disabled={disabled}
      aria-label={name}
      key={String(value)}
      type="text"
      defaultValue={value}
      maxLength={10000}
      onBlur={(e) => commitText(e.target.value)}
      onKeyDown={fieldKey(value)}
    />
  );
}

export function TargetOptions({
  catalog,
  kind,
}: {
  catalog: Catalog;
  kind: Kind;
}) {
  const { boardGroups, boardName, node, controls, layerName, byId } = catalog;
  return kind === "navigate" || kind === "overlay"
    ? boardGroups
        .filter((p) => p.nodes.length)
        .map((p) => (
          <optgroup key={p.id} label={p.name}>
            {p.nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {boardName(n, p)}
              </option>
            ))}
          </optgroup>
        ))
    : (kind === "control" ? controls : [...byId.values()]).map((n) => (
        <option
          disabled={
            kind === "scrollTo"
              ? n.hidden || n.id === node.id
              : n.control?.kind === "button"
          }
          key={n.id}
          value={n.id}
        >
          {layerName(n)}
          {kind === "control" && n.control?.kind === "button"
            ? "（无可设状态）"
            : ""}
        </option>
      ));
}

// No editor writes until the user has picked a valid destination and confirms.
export function PrototypeComposer(props: PrototypeComposerProps) {
  const {
    selectKind,
    selectTarget,
    addInteraction,
    handleComposerKey,
    catalog,
    createRule,
    cancel,
    kind,
    trigger,
    setTrigger,
    delay,
    setDelay,
    target,
    setTarget,
    setValue,
    setInvalidValue,
    node,
    system,
    available,
    variablesFor,
    variableName,
    variable,
    destination,
    action,
    validDelay,
    ready,
    duplicate,
    title,
    editor,
  } = usePrototypeComposer(props);

  return (
    <div
      ref={editor}
      className="prototype-composer"
      role="group"
      aria-label={title}
      onKeyDown={handleComposerKey}
    >
      {createRule && (
        <>
          <strong>新建交互</strong>
          <label className="prototype-field">
            触发方式
            <select
              autoFocus
              aria-label="新交互触发方式"
              value={trigger}
              onChange={(ev) => setTrigger(ev.target.value as Trigger)}
            >
              <option value="" disabled>
                选择触发方式
              </option>
              {(["click", "hover", "delay"] as const).map((t) => (
                <option
                  key={t}
                  value={t}
                  disabled={t === "click" && node.control?.kind === "progress"}
                >
                  {triggerName(node, t)}
                </option>
              ))}
            </select>
          </label>
          {trigger === "delay" && (
            <label className="prototype-field">
              延迟
              <input
                type="number"
                min={0}
                max={60000}
                step={1}
                aria-label="新交互延迟毫秒"
                aria-invalid={!validDelay}
                value={delay}
                onChange={(ev) => setDelay(ev.target.value)}
              />
              <small>ms</small>
            </label>
          )}
          {!validDelay && <span role="alert">请输入 0–60000 的整数</span>}
          {duplicate && (
            <small role="status">已有相同的触发方式，请检查执行顺序。</small>
          )}
        </>
      )}
      {(!createRule || trigger) && (
        <label className="prototype-field">
          动作
          <select
            autoFocus={!createRule}
            aria-label="新动作类型"
            value={kind}
            onChange={(event) => selectKind(event.target.value)}
          >
            <option value="" disabled>
              选择动作
            </option>
            {(Object.keys(labels) as Kind[]).map((k) => (
              <option key={k} value={k} disabled={!available.includes(k)}>
                {labels[k]}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind && (variable || destination) && (
        <label className="prototype-field">
          {variable ? "变量" : "目标"}
          <select
            aria-label="新动作目标"
            value={target}
            onChange={(event) => selectTarget(event.target.value)}
          >
            <option value="" disabled>
              {variable ? "选择变量" : "选择目标"}
            </option>
            {variable ? (
              variablesFor(kind).map((v) => (
                <option key={v.id} value={v.id}>
                  {variableName(v)}
                </option>
              ))
            ) : (
              <TargetOptions catalog={catalog} kind={kind} />
            )}
          </select>
        </label>
      )}
      {kind === "openLink" && (
        <>
          <label className="prototype-field">
            链接
            <input
              type="url"
              aria-label="新动作链接"
              placeholder="https://"
              value={target}
              aria-invalid={!!target && !actionSchema.safeParse(action).success}
              onChange={(ev) => setTarget(ev.target.value)}
            />
          </label>
          {!!target && !actionSchema.safeParse(action).success && (
            <span role="alert">请输入完整的 HTTP 或 HTTPS 链接</span>
          )}
        </>
      )}
      {action && "value" in action && (
        <div className="prototype-field">
          值
          <ValueField
            key={target}
            name="新动作值"
            control={
              action.kind === "control"
                ? catalog.byId.get(action.target)?.control
                : undefined
            }
            onInvalid={setInvalidValue}
            colorLabel={
              action.kind === "set" &&
              system?.variables[action.variable]?.type === "color"
                ? "新动作赋值"
                : undefined
            }
            value={action.value}
            onChange={setValue}
          />
        </div>
      )}
      {kind === "input" &&
        (!node.control || node.control.kind === "button") && (
          <small>触发时写入「真」。</small>
        )}
      <div className="prototype-composer-buttons">
        <button type="button" onClick={cancel}>
          取消
        </button>
        <button
          className="prototype-save"
          type="button"
          disabled={!ready}
          onClick={addInteraction}
        >
          确认添加
        </button>
      </div>
    </div>
  );
}

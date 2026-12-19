import { useLayoutEffect, useRef, useState } from "react";
import type { DesignNode, DesignDocument } from "../domain/document";
import {
  actionSchema,
  type PrototypeAction,
  type Interaction,
} from "../domain/prototype";
import { resolveVariable } from "../domain/design-system";
import { ColorField } from "./ColorField";
export const labels: Record<PrototypeAction["kind"], string> = {
  navigate: "跳转至画板",
  overlay: "打开浮层",
  openLink: "打开外部链接",
  close: "关闭浮层",
  back: "返回",
  reset: "重新开始",
  scrollTo: "滚动到图层",
  control: "设置控件状态",
  set: "设置变量",
  toggle: "切换布尔变量",
  input: "写入触发值",
};
type Value = string | number | boolean;
export function ValueField({
  value,
  colorLabel,
  disabled = false,
  onChange,
  name = "值",
}: {
  value: Value;
  colorLabel?: string;
  disabled?: boolean;
  name?: string;
  onChange: (v: Value) => void;
}) {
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
      type={typeof value === "number" ? "number" : "text"}
      step={typeof value === "number" ? "any" : undefined}
      defaultValue={value}
      maxLength={typeof value === "string" ? 10000 : undefined}
      onBlur={(e) => {
        const v =
          typeof value === "number" ? e.target.valueAsNumber : e.target.value;
        if (typeof v === "number" && !Number.isFinite(v))
          e.currentTarget.value = String(value);
        else if (v !== value) onChange(v);
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || !["Enter", "Escape"].includes(e.key))
          return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") e.currentTarget.value = String(value);
        e.currentTarget.blur();
      }}
    />
  );
}

type Kind = PrototypeAction["kind"];
type Trigger = NonNullable<Interaction["trigger"]>;
type BoardGroup = { id: string; name: string; nodes: DesignNode[] };
const variableKinds = new Set<Kind>(["set", "toggle", "input"]);
const targetKinds = new Set<Kind>([
  "navigate",
  "overlay",
  "scrollTo",
  "control",
]);
export function triggerName(node: DesignNode, trigger: Trigger) {
  if (trigger === "hover") return "悬停时";
  if (trigger === "delay") return "延迟后";
  return !node.control || node.control.kind === "button"
    ? "点击时"
    : node.control.kind === "progress"
      ? "不支持点击"
      : "值变化时";
}
export function actionCatalog(
  doc: DesignDocument,
  node: DesignNode,
  boardGroups: BoardGroup[],
) {
  const system = doc.designSystem;
  const vars = Object.values(system?.variables ?? {});
  const targets = boardGroups.flatMap((p) => p.nodes);
  const controls = doc.nodes.filter((n) => n.control);
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const parentBoard = (n: DesignNode) => {
    let parent = n;
    while (parent.parentId) {
      const next = byId.get(parent.parentId);
      if (!next || next.type === "section") break;
      parent = next;
    }
    return parent;
  };
  const source = parentBoard(node);
  const boardName = (n: DesignNode, p: BoardGroup) =>
    n.id === source.id
      ? n.name + "（当前画板）"
      : p.id === boardGroups[0].id
        ? n.name
        : p.name + " / " + n.name;
  const layerName = (n: DesignNode) => {
    const parent = parentBoard(n);
    return (
      (n === parent ? "" : parent.name + " / ") +
      n.name +
      (n.hidden ? "（已隐藏）" : n.id === node.id ? "（当前图层）" : "")
    );
  };
  const multiCollection = Object.keys(system?.collections ?? {}).length > 1;
  const variableName = (v: (typeof vars)[number]) =>
    multiCollection
      ? (system?.collections[v.collectionId]?.name ?? "") + " / " + v.name
      : v.name;
  const initial = (id: string) =>
    resolveVariable(system!, id, system!.activeModes);
  const inputType = node.control ? typeof node.control.value : "boolean";
  const toggles = vars.filter((v) => v.type === "boolean"),
    inputs = vars.filter((v) => v.type === inputType);
  const variablesFor = (kind: Kind) =>
    kind === "toggle" ? toggles : kind === "input" ? inputs : vars;
  const firstLayer = doc.nodes.find((n) => !n.hidden && n.id !== node.id);
  const firstBoard = targets.find((n) => n.id !== source.id) ?? targets[0];
  function make(kind: Kind, id?: string): PrototypeAction | undefined {
    switch (kind) {
      case "navigate":
      case "overlay": {
        const target = id ?? firstBoard?.id;
        return target
          ? kind === "navigate"
            ? { kind, target }
            : { kind, target, position: "center" }
          : undefined;
      }
      case "scrollTo": {
        const target = id ?? firstLayer?.id;
        return target ? { kind, target } : undefined;
      }
      case "control": {
        const c = id ? byId.get(id) : controls[0];
        return c?.control
          ? { kind, target: c.id, value: c.control.value }
          : undefined;
      }
      case "set":
      case "toggle":
      case "input": {
        const v = id
          ? variablesFor(kind).find((item) => item.id === id)
          : variablesFor(kind)[0];
        return v
          ? kind === "set"
            ? { kind, variable: v.id, value: initial(v.id) }
            : { kind, variable: v.id }
          : undefined;
      }
      case "openLink":
        return { kind, url: "https://example.com" };
      case "back":
      case "close":
      case "reset":
        return { kind };
    }
  }
  const available = (Object.keys(labels) as Kind[]).filter(
    (kind) => !!make(kind),
  );
  return {
    node,
    boardGroups,
    controls,
    targets,
    system,
    vars,
    variablesFor,
    initial,
    inputType,
    make,
    available,
    layerName,
    boardName,
    variableName,
    byId,
  };
}
export type Catalog = ReturnType<typeof actionCatalog>;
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
          disabled={kind === "scrollTo" && (n.hidden || n.id === node.id)}
          key={n.id}
          value={n.id}
        >
          {layerName(n)}
        </option>
      ));
}

// No editor writes until the user has picked a valid destination and confirms.
export function PrototypeComposer({
  catalog,
  createRule = false,
  submit,
  cancel,
}: {
  catalog: Catalog;
  createRule?: boolean;
  submit(action: PrototypeAction, trigger?: Trigger, delayMs?: number): void;
  cancel(): void;
}) {
  const [kind, setKind] = useState<Kind | "">("");
  const [trigger, setTrigger] = useState<Trigger | "">("");
  const [delay, setDelay] = useState("1000");
  const [target, setTarget] = useState("");
  const [value, setValue] = useState<Value>();
  const { node, make, system, available, variablesFor, variableName } = catalog;
  const variable = kind && variableKinds.has(kind);
  const destination = kind && targetKinds.has(kind);
  const candidate =
    kind && (!(variable || destination) || target)
      ? make(kind, target || undefined)
      : undefined;
  const action =
    candidate?.kind === "openLink"
      ? { ...candidate, url: target.trim() }
      : candidate && "value" in candidate
        ? { ...candidate, value: value ?? candidate.value }
        : candidate;
  const validDelay =
    trigger !== "delay" ||
    (!!delay &&
      Number.isInteger(Number(delay)) &&
      Number(delay) >= 0 &&
      Number(delay) <= 60000);
  const ready =
    action &&
    actionSchema.safeParse(action).success &&
    (!createRule || (!!trigger && validDelay));
  const duplicate =
    createRule &&
    trigger &&
    [node.interaction, ...(node.interactions ?? [])].some(
      (r) =>
        r &&
        (r.trigger ?? "click") === trigger &&
        (r.actions?.length || r.otherwise?.length),
    );
  const title = createRule ? "新建交互" : "新建动作";
  const editor = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    editor.current?.scrollIntoView?.({ block: "nearest" });
  }, [trigger, kind, target, validDelay]);
  return (
    <div
      ref={editor}
      className="prototype-composer"
      role="group"
      aria-label={title}
      onKeyDown={(ev) => {
        if (ev.key === "Escape" && !ev.nativeEvent.isComposing) {
          ev.preventDefault();
          ev.stopPropagation();
          cancel();
        }
      }}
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
            onChange={(ev) => {
              setKind(ev.target.value as Kind);
              setTarget("");
              setValue(undefined);
            }}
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
            onChange={(ev) => {
              setTarget(ev.target.value);
              setValue(undefined);
            }}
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
            name="新动作值"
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
      {kind === "input" && !node.control && (
        <small>普通图层触发时写入「真」。</small>
      )}
      <div className="prototype-composer-buttons">
        <button type="button" onClick={cancel}>
          取消
        </button>
        <button
          className="prototype-save"
          type="button"
          disabled={!ready}
          onClick={() => {
            if (ready && action)
              submit(
                action,
                trigger || undefined,
                trigger === "delay" ? Number(delay) : undefined,
              );
          }}
        >
          确认添加
        </button>
      </div>
    </div>
  );
}

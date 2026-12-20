import {
  type MasterVariantsProps,
  useMasterVariants,
  type CombineVariantsProps,
  useCombineVariants,
} from "./useMasterVariants";
import { Plus, Check, RemoveVariant, Pencil } from "./icons";
import { isLocked } from "../domain/tree";

export function MasterVariants(props: MasterVariantsProps) {
  const {
    handleAxisKey,
    e,
    component,
    variant,
    id,
    axes,
    name,
    setName,
    setCurrent,
    next,
    setNext,
    axis,
    label,
    currentValue,
    choose,
    changed,
    arrangeVariants,
    unlinkVariant,
    editVariant,
    duplicateVariant,
  } = useMasterVariants(props);

  return (
    <details className="advanced-properties master-variants">
      <summary>组件变体 · {component.variants.length}</summary>
      <fieldset
        className="exposed-fields"
        disabled={isLocked(e.doc, id)}
        onKeyDown={handleAxisKey}
      >
        <button className="wide" onClick={arrangeVariants}>
          在画布排列组件集
        </button>
        {axes.length > 0 && (
          <div className="track-toolbar">
            <select
              aria-label="选择变体属性"
              value={axis ?? ""}
              onChange={(ev) => choose(ev.target.value || null)}
            >
              {axes.map((a) => (
                <option key={a}>{a}</option>
              ))}
              <option value="">新增属性…</option>
            </select>
            {axis && (
              <button
                className="icon-btn icon-btn-sm"
                aria-label="重命名变体属性"
                data-tip="重命名变体属性"
                onClick={() => setName(name === null ? axis : null)}
              >
                <Pencil size={13} />
              </button>
            )}
            {component.variants[0].id !== variant.id && (
              <button
                className="icon-btn icon-btn-sm"
                aria-label="移出变体集"
                data-tip="移出变体集"
                data-tip-desc="保留画布图层。使用中的变体须先替换。"
                onClick={unlinkVariant}
              >
                <RemoveVariant size={13} />
              </button>
            )}
          </div>
        )}
        {(!axis || name !== null) && (
          <label className="instance-property">
            属性名
            <input
              aria-label="变体属性名"
              maxLength={128}
              placeholder="属性名，如状态"
              value={name ?? axis ?? (axes.length ? "" : "状态")}
              onChange={(ev) => setName(ev.target.value)}
            />
          </label>
        )}
        <label className="instance-property">
          {axis ? "当前值" : "默认值"}
          <input
            aria-label="变体当前值"
            maxLength={200}
            value={currentValue}
            onChange={(ev) => setCurrent(ev.target.value)}
          />
        </label>
        {label && label !== axis && axes.includes(label) && (
          <small role="alert" className="property-error">
            已使用此属性名
          </small>
        )}
        {axis && changed && (
          <button
            className="wide"
            disabled={
              !label ||
              !currentValue.trim() ||
              (label !== axis && axes.includes(label))
            }
            onClick={editVariant}
          >
            <Check size={13} />
            应用变体属性
          </button>
        )}
        <div className="track-toolbar">
          <input
            aria-label="新增变体值"
            maxLength={200}
            placeholder="新增值，如「悬停」"
            value={next}
            onChange={(ev) => setNext(ev.target.value)}
          />
          <button
            className="icon-btn icon-btn-sm"
            aria-label="添加变体"
            data-tip="添加变体"
            data-tip-desc="复制当前主组件，新变体可以在画布中直接编辑"
            disabled={
              !label ||
              (!axis && axes.includes(label)) ||
              !next.trim() ||
              !currentValue.trim() ||
              changed ||
              component.variants.length >= 200
            }
            onClick={duplicateVariant}
          >
            <Plus size={14} />
          </button>
        </div>
      </fieldset>
    </details>
  );
}

export function CombineVariants(props: CombineVariantsProps) {
  const model = useCombineVariants(props);
  if (!model) return null;
  const {
    nodes,
    name,
    setName,
    axis,
    setAxis,
    values,
    setValues,
    labels,
    value,
    copies,
    duplicateValues,
    ready,
    combineVariants,
  } = model;

  return (
    <section>
      <details className="advanced-properties">
        <summary>组合为变体集</summary>
        <fieldset className="exposed-fields">
          <label className="instance-property">
            组件集名
            <input
              aria-label="组件集名称"
              maxLength={200}
              value={name}
              onChange={(ev) => setName(ev.target.value)}
            />
          </label>
          <label className="instance-property">
            属性名
            <input
              aria-label="组件集属性"
              maxLength={128}
              value={axis}
              onChange={(ev) => setAxis(ev.target.value)}
            />
          </label>
          {nodes.map((n) => (
            <label key={n.id} className="instance-property">
              <span className="truncate" title={n.name}>
                {labels.get(n.id)}
              </span>
              <input
                aria-label={"变体值 " + labels.get(n.id)}
                aria-invalid={duplicateValues.has(value(n).trim()) || undefined}
                aria-description={
                  duplicateValues.has(value(n).trim())
                    ? "变体值重复"
                    : undefined
                }
                value={value(n)}
                maxLength={200}
                onChange={(ev) =>
                  setValues({ ...values, [n.id]: ev.target.value })
                }
              />
            </label>
          ))}
          {duplicateValues.size > 0 && (
            <small role="alert" className="component-field-error">
              变体值重复，请为每个变体设置不同的值。
            </small>
          )}
          <button
            className="wide"
            disabled={!ready}
            data-tip="创建组件变体集"
            data-tip-desc={
              copies
                ? "已有主组件使用副本，保留原组件及其使用方"
                : "每个选中图层成为一个可在画布编辑的变体"
            }
            onClick={combineVariants}
          >
            <Plus size={13} />
            {copies ? "保留原主件，创建变体集" : "创建变体集"}
          </button>
        </fieldset>
      </details>
    </section>
  );
}

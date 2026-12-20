import { variantLabel } from "./variant-labels";
import { mixedCheckbox } from "./react-events";
import {
  componentKey,
  sameValue,
  useInstanceProperties,
  useMasterProperties,
  useSlotSwapPicker,
  useVariantProperties,
  type InstancePropertiesProps,
  type MasterPropertiesProps,
  type SlotOption,
  type SlotSwapPickerProps,
  type VariantPropertiesProps,
} from "./useComponentProperties";

import { createPortal } from "react-dom";
import { MasterVariants } from "./MasterVariants";
import { ChevronDown, Minus, Plus, Search, X } from "./icons";
import { isLocked } from "../domain/tree";
import { planSwapInstance } from "../domain/library";
import { resolveNode } from "../domain/design-system";

export function MasterProperties(props: MasterPropertiesProps) {
  const model = useMasterProperties(props);
  if (!model) return null;
  const {
    renameProperty,
    handlePropertyKeys,
    deleteProperty,
    exposeProperty,
    e,
    id,
    m,
    setTarget,
    kind,
    setKind,
    name,
    setName,
    properties,
    template,
    inherited,
    available,
    selected,
    propertyName,
    duplicate,
  } = model;

  return (
    <section>
      <MasterVariants
        key={id}
        editor={e}
        id={id}
        component={m.component}
        variant={m.variant}
      />
      <details className="advanced-properties">
        <summary>公开组件属性 · {properties.length}</summary>
        <fieldset disabled={isLocked(e.doc, id)} className="exposed-fields">
          {properties.map((p) => (
            <div key={p.id} className="track-toolbar">
              <input
                key={p.name}
                aria-label={"重命名属性 " + p.name}
                defaultValue={p.name}
                maxLength={100}
                onBlur={(ev) => renameProperty(p, ev)}
                onKeyDown={(ev) => handlePropertyKeys(p, ev)}
              />
              <small>
                {{ text: "文本", visible: "显示", swap: "嵌套替换" }[p.kind]}
              </small>
              <button
                className="icon-btn icon-btn-sm"
                aria-label={"移除属性 " + p.name}
                data-tip={"移除属性 " + p.name}
                onClick={() => deleteProperty(p)}
              >
                <Minus size={13} />
              </button>
            </div>
          ))}
          <label className="instance-property">
            类型
            <select
              aria-label="组件属性类型"
              value={kind}
              onChange={(ev) => setKind(ev.target.value as typeof kind)}
            >
              <option value="text">文本</option>
              <option value="inherited" disabled={!inherited.length}>
                来自嵌套实例
              </option>
              <option value="visible">显示 / 隐藏</option>
              <option
                value="swap"
                disabled={!template.some((n) => n.nestedSlot)}
              >
                嵌套实例替换
              </option>
            </select>
          </label>
          <label className="instance-property">
            目标图层
            <select
              aria-label="属性目标图层"
              value={selected?.id ?? ""}
              disabled={!selected}
              title={selected?.label}
              onChange={(ev) => setTarget(ev.target.value)}
            >
              {!selected && <option value="">无可用图层</option>}
              {available.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
          </label>
          <div className="track-toolbar">
            <input
              aria-label="组件属性名称"
              aria-invalid={duplicate || undefined}
              aria-description={duplicate ? "属性名称已被使用" : undefined}
              placeholder={selected?.suggested || "属性名称"}
              value={name}
              onChange={(ev) => setName(ev.target.value)}
            />
            <button
              className="icon-btn icon-btn-sm"
              disabled={!propertyName || !selected || duplicate}
              aria-label="公开属性"
              data-tip="公开属性"
              data-tip-desc="使设计师可以从实例根层编辑此值"
              onClick={exposeProperty}
            >
              <Plus size={14} />
            </button>
          </div>
          {duplicate && (
            <small className="component-field-error" role="alert">
              该名称已用于当前或曾用属性，请换个名称。
            </small>
          )}
        </fieldset>
      </details>
    </section>
  );
}

export { type InstanceSelection } from "./useComponentProperties";

function SlotSwapPicker(props: SlotSwapPickerProps) {
  const {
    togglePicker,
    changeQuery,
    clearSlot,
    chooseSlot,
    ariaLabel,
    disabled,
    value,
    options,
    allowReset,
    setOpen,
    open,
    query,
    blocked,
    check,
    trigger,
    popup,
    currentLabel,
    filtered,
  } = useSlotSwapPicker(props);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="slot-swap-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        disabled={disabled}
        title={currentLabel}
        data-tip={currentLabel}
        onClick={togglePicker}
      >
        <span className="truncate">{currentLabel}</span>
        <ChevronDown size={12} />
      </button>
      {open &&
        createPortal(
          <div
            ref={popup}
            className="binding-popover slot-swap-popover"
            role="dialog"
            aria-modal="true"
            aria-label={`选择 ${ariaLabel}`}
            tabIndex={-1}
          >
            <label className="binding-search">
              <Search size={12} />
              <input
                aria-label={`搜索 ${ariaLabel}`}
                placeholder={`搜索 ${options.length.toLocaleString()} 个组件变体…`}
                value={query}
                onChange={(event) => changeQuery(event.target.value)}
              />
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="关闭组件选择"
                data-tip="关闭"
                data-tip-kbd="Esc"
                onClick={() => setOpen(false)}
              >
                <X size={12} />
              </button>
            </label>
            {allowReset && (
              <button
                type="button"
                className={`binding-option ${value === "" ? "active" : ""}`}
                onClick={clearSlot}
              >
                <span>主组件默认</span>
              </button>
            )}
            {filtered.items.map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={`binding-option ${value === opt.key ? "active" : ""}`}
                title={`${opt.group} / ${opt.label}`}
                aria-disabled={blocked?.key === opt.key || undefined}
                aria-description={
                  blocked?.key === opt.key ? blocked.reason : undefined
                }
                onPointerEnter={() => check(opt)}
                onFocus={() => check(opt)}
                onClick={() => chooseSlot(opt)}
              >
                <span className="truncate">{opt.label}</span>
                <small className="truncate">{opt.group}</small>
                {blocked?.key === opt.key && (
                  <span role="status" className="component-field-error">
                    {blocked.reason}
                  </span>
                )}
              </button>
            ))}
            {filtered.total > filtered.items.length && (
              <div className="compact-empty">
                已显示前 {filtered.items.length} / {filtered.total}{" "}
                项，输入关键词缩小范围
              </div>
            )}
            {!filtered.items.length && (
              <div className="compact-empty">无匹配组件</div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

export function InstanceProperties(props: InstancePropertiesProps) {
  const {
    swapSlot,
    setInstanceVisibility,
    markInstanceText,
    changeInstanceText,
    handleInstanceTextKeys,
    e,
    selection,
    libs,
    selectionKey,
    locked,
    groups,
    choices,
    componentValue,
    swapComponent,
    targets,
  } = useInstanceProperties(props);

  return (
    <>
      {choices.length === 0 && selection.length === 1 && (
        <div className="instance-property">
          组件
          <strong
            className="truncate"
            title={selection[0].source.component.name}
          >
            {selection[0].source.component.name}
          </strong>
        </div>
      )}
      {choices.length > 0 && (
        <label className="instance-property">
          组件
          {choices.length > 40 ? (
            <SlotSwapPicker
              ariaLabel="替换实例组件"
              disabled={locked}
              value={componentValue}
              allowReset={false}
              options={choices.map(({ library, component }) => ({
                key: componentKey(library.id, component.id),
                label: component.name,
                group: library.name,
                validate: () => {
                  for (const { root, source } of selection) {
                    if (
                      source.component.id === component.id &&
                      source.library.id === library.id
                    )
                      continue;
                    planSwapInstance(
                      e.doc,
                      root.id,
                      library.id,
                      component.id,
                      component.variants[0].id,
                    );
                  }
                },
              }))}
              onSelect={swapComponent}
            />
          ) : (
            <select
              aria-label="替换实例组件"
              disabled={locked || choices.length === 1}
              data-tip={selection[0].source.component.name}
              data-tip-desc={
                choices.length === 1
                  ? "暂无其他相同根图层类型和模板键的组件"
                  : undefined
              }
              title={
                componentValue === undefined
                  ? undefined
                  : selection[0].source.library.name +
                    " / " +
                    selection[0].source.component.name
              }
              value={componentValue ?? "mixed"}
              onChange={(ev) => swapComponent(ev.target.value)}
            >
              {componentValue === undefined && (
                <option disabled value="mixed">
                  多值
                </option>
              )}
              {groups.map(
                ({ library, components }) =>
                  components.length > 0 && (
                    <optgroup key={library.id} label={library.name}>
                      {components.map((component) => (
                        <option
                          key={component.id}
                          value={componentKey(library.id, component.id)}
                        >
                          {component.name}
                        </option>
                      ))}
                    </optgroup>
                  ),
              )}
            </select>
          )}
        </label>
      )}
      {(selection[0].source.component.exposed ?? []).map((p) => {
        const bound = targets.flatMap(({ root, source, layers }) => {
          const prop = source.component.exposed?.find(
            (other) => other.name === p.name && other.kind === p.kind,
          );
          const layer = prop && layers.get(prop.target);
          return prop && layer
            ? [{ root, prop, layer: resolveNode(e.doc, layer) }]
            : [];
        });
        if (bound.length !== targets.length) return null;
        const disabled =
          locked || bound.some(({ layer }) => isLocked(e.doc, layer.id));
        const name = "实例属性 " + p.name;
        let field;
        if (p.kind === "swap") {
          const selected = bound.map(({ root, prop }) => {
            const ref = root.instance?.slots?.[prop.target];
            return ref
              ? JSON.stringify([ref.libraryId, ref.componentId, ref.variantId])
              : "";
          });
          const value = sameValue(selected);
          const selectedSet = new Set(selected.filter(Boolean));
          const grouped: {
            groupKey: string;
            groupLabel: string;
            items: SlotOption[];
          }[] = [];
          const flatOptions: SlotOption[] = [];
          for (const lib of libs) {
            for (const c of lib.components) {
              if (
                selection.some(
                  ({ source }) =>
                    source.library.id === lib.id &&
                    source.component.id === c.id,
                )
              )
                continue;
              const isAuxiliarySlot = c.category === "Figma 插槽内容";
              const items: SlotOption[] = [];
              for (const v of c.variants) {
                const key = JSON.stringify([lib.id, c.id, v.id]);
                if (isAuxiliarySlot && !selectedSet.has(key)) continue;
                const type = v.nodes.find((n) => !n.parentId)?.type;
                if (!bound.every(({ layer }) => layer.type === type)) continue;
                const option: SlotOption = {
                  key,
                  label: isAuxiliarySlot
                    ? `自定义插槽 · ${c.name}`
                    : `${c.name} · ${v.name}`,
                  group: `${lib.name} / ${c.name}`,
                };
                items.push(option);
                flatOptions.push(option);
              }
              if (items.length) {
                grouped.push({
                  groupKey: componentKey(lib.id, c.id),
                  groupLabel: `${lib.name} / ${c.name}`,
                  items,
                });
              }
            }
          }
          const applyChoice = (choice: string) =>
            swapSlot(bound, selected, choice);
          field =
            flatOptions.length > 40 ? (
              <SlotSwapPicker
                ariaLabel={name}
                disabled={disabled}
                value={value}
                options={flatOptions}
                onSelect={applyChoice}
              />
            ) : (
              <select
                aria-label={name}
                disabled={disabled}
                value={value ?? "mixed"}
                onChange={(ev) => applyChoice(ev.target.value)}
              >
                {value === undefined && (
                  <option disabled value="mixed">
                    多值
                  </option>
                )}
                <option value="">主组件默认</option>
                {grouped.map((g) => (
                  <optgroup key={g.groupKey} label={g.groupLabel}>
                    {g.items.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            );
        } else if (p.kind === "visible") {
          const value = sameValue(bound.map(({ layer }) => !layer.hidden));
          field = (
            <input
              type="checkbox"
              aria-label={name}
              aria-checked={value ?? "mixed"}
              disabled={disabled}
              checked={value ?? false}
              ref={mixedCheckbox(value === undefined)}
              onChange={(ev) => setInstanceVisibility(bound, ev)}
            />
          );
        } else {
          const value = sameValue(bound.map(({ layer }) => layer.text));
          field = (
            <input
              key={
                selectionKey +
                JSON.stringify(bound.map(({ layer }) => layer.text))
              }
              aria-label={name}
              disabled={disabled}
              maxLength={50000}
              defaultValue={value ?? ""}
              placeholder={value === undefined ? "多值" : undefined}
              onChange={markInstanceText}
              onBlur={(ev) => changeInstanceText(bound, ev)}
              onKeyDown={(ev) => handleInstanceTextKeys(value, ev)}
            />
          );
        }
        return (
          <label className="instance-property" key={p.id}>
            <span className="truncate" title={p.name}>
              {p.name}
            </span>
            {field}
          </label>
        );
      })}
      <VariantProperties editor={e} selection={selection} locked={locked} />
    </>
  );
}

function VariantProperties(props: VariantPropertiesProps) {
  const { selection, locked, first, selectAlternative } =
    useVariantProperties(props);

  return (
    <>
      {Object.keys(first.variant.properties).map((axis) => {
        if (
          selection.some(({ source }) => !(axis in source.variant.properties))
        )
          return null;
        // A new axis value must keep each instance's other properties, including mixed ones.
        const alternatives = selection.map(
          ({ source }) =>
            new Map(
              source.component.variants
                .filter((variant) =>
                  Object.entries(source.variant.properties).every(
                    ([key, value]) =>
                      key === axis || variant.properties[key] === value,
                  ),
                )
                .map((variant) => [variant.properties[axis], variant.id]),
            ),
        );
        const values = [
          ...new Set(
            first.component.variants
              .map((v) => v.properties[axis])
              .filter((v) => v !== undefined),
          ),
        ];
        const allValues = selection.map(
          ({ source }) => source.variant.properties[axis],
        );
        const axisLabel = variantLabel(first.library.id, first.component, axis);
        const value = sameValue(allValues);
        let mixed = "mixed";
        while (values.includes(mixed)) mixed += "_";
        return (
          <label className="instance-property" key={axis}>
            <span className="truncate" title={axisLabel}>
              {axisLabel}
            </span>
            <select
              aria-label={`实例 ${axis}`}
              title={value}
              disabled={locked}
              value={value ?? mixed}
              onChange={(ev) => selectAlternative(alternatives, ev)}
            >
              {value === undefined && (
                <option disabled value={mixed}>
                  多值
                </option>
              )}
              {values.map((v) => (
                <option
                  key={v}
                  value={v}
                  disabled={!alternatives.every((m) => m.has(v))}
                >
                  {variantLabel(first.library.id, first.component, axis, v)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </>
  );
}

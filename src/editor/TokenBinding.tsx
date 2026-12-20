import {
  type TokenBindingProps,
  useTokenBinding,
  type StyleBindingProps,
  useStyleBinding,
  type ModeSelectorsProps,
  useModeSelectors,
} from "./useTokenBinding";
import { isLocked } from "../domain/tree";
import { displayColor } from "../domain/color-profile";
import { createPortal } from "react-dom";
import { X, Variable, Unlink, Search, StyleSwatch, Plus } from "./icons";
import { propertyLabels } from "../domain/design-properties";
import { effectiveModes, resolveVariable } from "../domain/design-system";
export function TokenBinding(props: TokenBindingProps) {
  const {
    e,
    property,
    disabled,
    setOpen,
    query,
    setQuery,
    open,
    trigger,
    popup,
    mixedBound,
    system,
    token,
    variables,
    unlinkToken,
    selectToken,
  } = useTokenBinding(props);

  return (
    <div className={`token-binding ${token || mixedBound ? "bound" : ""}`}>
      <button
        ref={trigger}
        className="binding-trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        disabled={disabled}
        aria-label={`绑定变量 ${property}`}
        data-tip={
          token
            ? `${token.name} · ${token.description || "绑定变量"}`
            : mixedBound
              ? "混合变量绑定"
              : "应用变量"
        }
        data-tip-desc={propertyLabels[property]}
        data-tip-side="left"
        title={
          token
            ? `${token.name} · ${token.description || "绑定变量"}`
            : mixedBound
              ? "混合变量绑定"
              : "应用变量"
        }
        onClick={() => setOpen(!open)}
      >
        <Variable size={13} />
        {token && <span>{token.name.split("/").at(-1)}</span>}
        {mixedBound && <span>多值</span>}
      </button>
      {(token || mixedBound) && (
        <button
          disabled={disabled}
          title="解除变量绑定，保留当前值"
          aria-label={`解除变量 ${property}`}
          data-tip="解除变量绑定，保留当前值"
          onClick={unlinkToken}
        >
          <Unlink size={11} />
        </button>
      )}
      {open &&
        createPortal(
          <div
            ref={popup}
            aria-modal="true"
            tabIndex={-1}
            className="binding-popover"
            role="dialog"
            aria-label={`选择变量 ${property}`}
          >
            <label className="binding-search">
              <Search size={12} />
              <input
                aria-label={`搜索变量 ${property}`}
                placeholder="搜索变量"
                value={query}
                onChange={(ev) => setQuery(ev.target.value)}
              />
              <button
                className="icon-btn icon-btn-sm"
                aria-label="关闭变量列表"
                data-tip="关闭"
                data-tip-kbd="Esc"
                data-tip-side="top"
                onClick={() => setOpen(false)}
              >
                <X size={14} />
              </button>
            </label>
            {variables.map((v) => {
              const value = system
                ? resolveVariable(
                    system,
                    v.id,
                    effectiveModes(e.doc, e.selected[0]),
                  )
                : "";
              return (
                <button
                  className="binding-option"
                  key={v.id}
                  title={v.description}
                  onClick={() => selectToken(v)}
                >
                  {v.type === "color" ? (
                    <i
                      style={{
                        background: displayColor(
                          String(value),
                          e.doc.colorProfile,
                        ),
                      }}
                    />
                  ) : (
                    <Variable size={12} />
                  )}
                  <span>{v.name}</span>
                  <small>
                    {typeof value === "boolean"
                      ? value
                        ? "True"
                        : "False"
                      : String(value).slice(0, 20)}
                  </small>
                </button>
              );
            })}
            {!variables.length && (
              <div className="compact-empty">无匹配变量</div>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
export function StyleBinding(props: StyleBindingProps) {
  const {
    toggleCreation,
    handleStyleKey,
    e,
    placement,
    creating,
    setOpen,
    name,
    setName,
    locked,
    mixedBound,
    id,
    bound,
    open,
    trigger,
    popup,
    styles,
    kindLabel,
    nameError,
    createStyle,
    applyStyle,
    changeStyle,
    unlinkStyle,
  } = useStyleBinding(props);

  const createForm = creating && (
    <>
      <form
        className="style-create"
        onKeyDown={handleStyleKey}
        onSubmit={createStyle}
      >
        <input
          autoFocus
          aria-label="新样式名称"
          aria-invalid={!!nameError}
          aria-description={nameError}
          value={name}
          onChange={(ev) => setName(ev.target.value)}
          required
        />
        <button type="submit" disabled={locked || !!nameError}>
          创建
        </button>
      </form>
      {nameError && (
        <small
          role="alert"
          style={{ color: "var(--figma-danger)", fontSize: 11 }}
        >
          {nameError}
        </small>
      )}
    </>
  );
  if (placement === "header") {
    if (bound) return null;
    return (
      <>
        <button
          ref={trigger}
          type="button"
          className={`icon-btn icon-btn-sm ${open ? "active" : ""}`}
          disabled={locked}
          title={`应用或新建${kindLabel}`}
          aria-label={`应用或新建${kindLabel}`}
          aria-expanded={open}
          aria-haspopup="dialog"
          data-tip={kindLabel}
          data-tip-desc={
            styles.length
              ? `选择已有${kindLabel}（${styles.length}）或从当前选区新建`
              : `将当前属性存为可复用的${kindLabel}`
          }
          data-tip-side="left"
          onClick={() => setOpen((v) => !v)}
        >
          <StyleSwatch size={12} />
        </button>
        {open &&
          createPortal(
            <div
              ref={popup}
              aria-modal="true"
              tabIndex={-1}
              className="binding-popover style-picker-popover"
              role="dialog"
              aria-label={`选择${kindLabel}`}
            >
              <div className="style-picker-head">
                <span>{kindLabel}</span>
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  disabled={locked}
                  title={`从当前选区创建${kindLabel}`}
                  aria-label={`创建${kindLabel}`}
                  data-tip={`新建${kindLabel}`}
                  data-tip-side="top"
                  onClick={toggleCreation}
                >
                  <Plus size={13} />
                </button>
              </div>
              {createForm}
              {styles.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className="binding-option"
                  onClick={() => applyStyle(s)}
                >
                  {s.kind === "paint" && s.properties.fill ? (
                    <i
                      style={{
                        background: displayColor(
                          s.properties.fill,
                          e.doc.colorProfile,
                        ),
                      }}
                    />
                  ) : (
                    <StyleSwatch size={12} />
                  )}
                  <span>{s.name}</span>
                </button>
              ))}
              {!styles.length && !creating && (
                <div className="compact-empty">
                  暂无{kindLabel}，点击右上角 + 创建
                </div>
              )}
            </div>,
            document.body,
          )}
      </>
    );
  }

  if (placement === "body" && !bound) {
    return null;
  }

  return (
    <div className="style-binding">
      <select
        disabled={locked}
        aria-label={kindLabel}
        value={id ?? ""}
        onChange={changeStyle}
      >
        <option value="" disabled={mixedBound}>
          {mixedBound ? "多值" : kindLabel}
        </option>
        {styles.map((s) => (
          <option value={s.id} key={s.id}>
            {s.name}
            {s.sourceArchived ? "（源稿已归档）" : ""}
          </option>
        ))}
      </select>
      {bound && (
        <button
          disabled={locked}
          title="解除样式"
          aria-label={`解除${kindLabel}`}
          data-tip="解除样式"
          onClick={unlinkStyle}
        >
          <Unlink size={13} />
        </button>
      )}
      {placement === "inline" && (
        <button
          disabled={locked}
          ref={trigger}
          title="从当前选区创建样式"
          aria-label={`创建${kindLabel}`}
          data-tip="从当前选区创建样式"
          onClick={toggleCreation}
        >
          <Plus size={14} />
        </button>
      )}
      {createForm}
    </div>
  );
}
export function ModeSelectors(props: ModeSelectorsProps) {
  const model = useModeSelectors(props);
  if (!model) return null;
  const { e, document, system, multiCollections, changeMode } = model;

  return (
    <section className="mode-section">
      <div className="section-title">{document ? "文件模式" : "变量模式"}</div>
      {multiCollections.map((c) => {
        const allValues = e.selected.map((n) => n.variableModes?.[c.id] ?? "");
        const isMixed =
          !document &&
          allValues.length > 1 &&
          allValues.some((v) => v !== allValues[0]);
        const mode = document
          ? (system.activeModes[c.id] ?? c.defaultModeId)
          : isMixed
            ? "__mixed__"
            : (allValues[0] ?? "");
        return (
          <label className="mode-row" key={c.id}>
            <span data-tip={c.name}>{c.name}</span>
            <select
              disabled={
                Boolean(e.previewRef?.current && e.doc !== e.committed) ||
                (!document && e.selected.some((n) => isLocked(e.doc, n.id)))
              }
              aria-label={`模式 ${c.name}`}
              value={mode}
              onChange={(ev) => changeMode(c, ev)}
            >
              {isMixed && (
                <option value="__mixed__" hidden>
                  多值
                </option>
              )}
              {!document && <option value="">继承</option>}
              {c.modes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </section>
  );
}

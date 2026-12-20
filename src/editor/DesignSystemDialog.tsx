import { openPicker } from "./react-events";
import { fieldKey, commitField } from "./field-events";
import {
  colorAlpha,
  names,
  textStyleInputs,
  useDesignSystemDialog,
  type DesignSystemDialogProps,
} from "./useDesignSystemDialog";

import { BLEND_MODE_LABELS } from "./blend-modes";
import { editableRules } from "../domain/layout-breakpoints";
import { LayoutBreakpoints } from "./LayoutBreakpoints";
import {
  Diamond,
  ArrowUpRight,
  Palette,
  ToggleLeft,
  X,
  Plus,
  Search,
  Variable,
  Trash2,
  Download,
  Upload,
  Undo2,
  Redo2,
  Paintbrush,
  Type,
  EffectStyle,
  LayoutGrid,
} from "./icons";
import { resolveVariable } from "../domain/design-system";
import {
  variableProperties,
  propertyLabels,
  propertyType,
  styleGroups,
} from "../domain/design-properties";

import { PaintStack } from "./PaintStack";
import { GradientControls } from "./GradientEditor";
import { isLocked } from "../domain/tree";
import { ColorField } from "./ColorField";
const styleOptions: Record<string, Record<string, string>> = {
  fillBlendMode: BLEND_MODE_LABELS,
  strokeBlendMode: BLEND_MODE_LABELS,
  strokeAlign: { inside: "内侧", center: "居中", outside: "外侧" },
  strokeStyle: {
    solid: "实线",
    dashed: "虚线",
    dotted: "点线",
    double: "双线",
  },
  fontStyle: { normal: "常规", italic: "斜体" },
  textDecoration: { none: "无", underline: "下划线", "line-through": "删除线" },
  textTransform: {
    none: "原文",
    uppercase: "大写",
    lowercase: "小写",
    capitalize: "首字母大写",
  },
  verticalAlign: { top: "顶部", middle: "居中", bottom: "底部" },
  leadingTrim: { cap: "大写字高" },
};
function CommitInput({
  value,
  label,
  commit,
  type = "text",
  allowClear = false,
}: {
  value: string | number;
  label: string;
  commit(value: string): void;
  type?: string;
  allowClear?: boolean;
}) {
  return (
    <input
      key={String(value)}
      aria-label={label}
      type={type}
      defaultValue={value}
      onBlur={commitField(value, commit, type, allowClear)}
      onKeyDown={fieldKey(value)}
    />
  );
}

export function DesignSystemDialog(props: DesignSystemDialogProps) {
  const { e, view, actions, refs, state } = useDesignSystemDialog(props);

  return (
    <div
      className="modal-backdrop ds-floating-backdrop"
      style={{
        display: "grid",
        placeItems: "center",
        background: "transparent",
      }}
    >
      <div
        className="ds-dialog"
        ref={refs.modal}
        role="dialog"
        tabIndex={-1}
        aria-modal="false"
        aria-label="变量与样式"
        style={
          state.dragOffset.x || state.dragOffset.y
            ? {
                transform: `translate(clamp(min(0px, 50% - 50vw + 6px), ${state.dragOffset.x}px, max(0px, 50vw - 50% - 6px)), clamp(min(0px, 50% - 50dvh + 6px), ${state.dragOffset.y}px, max(0px, 50dvh - 50% - 6px)))`,
              }
            : undefined
        }
        onKeyDown={actions.handleDialogKeys}
      >
        <div className="ds-header" onPointerDown={actions.startHeaderDrag}>
          <strong>变量与样式</strong>
          <div className="ds-tabs">
            <button
              className={view === "variables" ? "active" : ""}
              onClick={() => actions.showSection("variables")}
            >
              变量
            </button>
            <button
              className={view === "styles" ? "active" : ""}
              onClick={() => actions.showSection("styles")}
            >
              样式
            </button>
          </div>
          <div className="ds-header-actions">
            <button
              className="icon-btn icon-btn-sm"
              title="撤销"
              aria-label="撤销设计系统修改"
              data-tip="撤销"
              data-tip-kbd="⌘Z"
              data-tip-desc="撤销上一次变量或样式修改"
              data-tip-side="bottom"
              disabled={!e.canUndo}
              onClick={actions.undo}
            >
              <Undo2 size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="重做"
              aria-label="重做设计系统修改"
              data-tip="重做"
              data-tip-kbd="⇧⌘Z"
              data-tip-desc="恢复已撤销的变量或样式修改"
              data-tip-side="bottom"
              disabled={!e.canRedo}
              onClick={actions.redo}
            >
              <Redo2 size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="导入变量与样式"
              aria-label="导入设计系统"
              data-tip="导入变量与样式"
              data-tip-desc="从本地 JSON 合并设计变量与样式集合"
              data-tip-side="bottom"
              onClick={openPicker(refs.file)}
            >
              <Upload size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              title="导出变量与样式"
              aria-label="导出设计系统"
              data-tip="导出变量与样式"
              data-tip-desc="下载当前设计系统的 JSON 文件以便团队共享"
              data-tip-side="bottom"
              onClick={actions.downloadDesignSystem}
            >
              <Download size={15} />
            </button>
            <button
              className="icon-btn icon-btn-sm"
              aria-label="关闭变量与样式"
              data-tip="关闭变量与样式"
              data-tip-kbd="Esc"
              data-tip-side="bottom"
              onClick={actions.close}
            >
              <X size={17} />
            </button>
          </div>
        </div>
        <div className="ds-body">
          <aside className="ds-sidebar">
            <div className="section-title">
              {view === "variables" ? "集合" : "样式分类"}
              {view === "variables" && (
                <button
                  className="icon-btn icon-btn-sm"
                  title="新建集合"
                  aria-label="新建集合"
                  data-tip="新建变量集合"
                  data-tip-desc="新增一组可支持多主题模式的变量集合"
                  data-tip-side="bottom"
                  onClick={actions.addCollection}
                >
                  <Plus size={14} />
                </button>
              )}
            </div>
            {view === "variables" ? (
              <>
                {state.collections.map((c) => {
                  const isActive = state.collection?.id === c.id;
                  return (
                    <div key={c.id}>
                      <button
                        className={`collection-item ${isActive && !state.groupFilter ? "active" : ""}`}
                        onClick={() => actions.selectCollection(c.id)}
                      >
                        <Variable size={14} />
                        <span>{c.name}</span>
                        <small>
                          {
                            Object.values(state.system.variables).filter(
                              (v) => v.collectionId === c.id,
                            ).length
                          }
                        </small>
                      </button>
                      {isActive && state.groups.length > 0 && (
                        <div>
                          <button
                            type="button"
                            className={`ds-group-item ${state.groupFilter === "" ? "active" : ""}`}
                            onClick={() => actions.setGroupFilter("")}
                          >
                            <span>全部变量</span>
                            <small>{state.collectionVariables.length}</small>
                          </button>
                          {state.groups.map(([groupName, count]) => (
                            <button
                              type="button"
                              key={groupName}
                              className={`ds-group-item ${state.groupFilter === groupName ? "active" : ""}`}
                              onClick={() => actions.setGroupFilter(groupName)}
                            >
                              <span className="truncate">{groupName}</span>
                              <small>{count}</small>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            ) : (
              state.styles.map((s) => (
                <button
                  className={`collection-item ${state.selected === s.id ? "active" : ""}`}
                  key={s.id}
                  onClick={() => actions.setSelected(s.id)}
                >
                  {s.kind === "paint" ? (
                    <Paintbrush size={14} />
                  ) : s.kind === "text" ? (
                    <Type size={14} />
                  ) : s.kind === "grid" ? (
                    <LayoutGrid size={14} />
                  ) : (
                    <EffectStyle size={14} />
                  )}
                  <span>
                    {s.name}
                    {s.sourceArchived ? "（源稿已归档）" : ""}
                  </span>
                </button>
              ))
            )}
            <div className="ds-library-actions">
              <button onClick={actions.mergeBuiltinSystem}>
                添加 Forma 基础体系
              </button>
              {Object.values(e.doc.tokens).length > 0 && (
                <button
                  title="迁移原有颜色变量及图层绑定"
                  onClick={actions.migrateTokens}
                >
                  迁移旧颜色变量
                </button>
              )}
            </div>
          </aside>
          <div className="ds-main">
            <div className="ds-toolbar">
              <label className="search-field">
                <Search size={14} />
                <input
                  aria-label="搜索变量或样式"
                  value={state.query}
                  placeholder="搜索"
                  onChange={(ev) => actions.setQuery(ev.target.value)}
                />
              </label>
              {view === "variables" && (
                <>
                  <select
                    aria-label="新变量类型"
                    value={state.type}
                    onChange={(ev) =>
                      actions.setType(ev.target.value as typeof state.type)
                    }
                  >
                    {Object.entries(names).map(([k, v]) => (
                      <option value={k} key={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={!state.collection}
                    onClick={actions.addVariable}
                  >
                    <Plus size={14} />
                    创建变量
                  </button>
                </>
              )}
              {view === "styles" && (
                <>
                  <select
                    aria-label="新建样式类型"
                    value={state.newStyleKind}
                    onChange={(ev) =>
                      actions.setNewStyleKind(
                        ev.target.value as typeof state.newStyleKind,
                      )
                    }
                  >
                    <option value="paint">颜色样式</option>
                    <option value="stroke">描边样式</option>
                    <option value="text">文字样式</option>
                    <option value="effect">效果样式</option>
                    <option value="grid">网格样式</option>
                  </select>
                  <button type="button" onClick={actions.addStyle}>
                    <Plus size={14} />
                    新建样式
                  </button>
                  <button
                    disabled={e.selected.length !== 1 || !state.style}
                    title="将当前选区的属性更新到此样式"
                    onClick={actions.recaptureStyle}
                  >
                    从选区更新样式
                  </button>
                </>
              )}
            </div>
            {state.error && (
              <div role="alert" className="ds-error">
                {state.error}
                <button
                  aria-label="清除设计系统错误"
                  data-tip="清除设计系统错误"
                  onClick={() => actions.setError("")}
                >
                  <X size={14} />
                </button>
              </div>
            )}
            {view === "variables" && state.collection && (
              <>
                <div className="collection-heading">
                  <CommitInput
                    label="集合名称"
                    value={state.collection.name}
                    commit={actions.renameCollection}
                  />
                  <button
                    title="删除集合（引用存在时阻止删除）"
                    aria-label="删除集合"
                    data-tip="删除集合（引用存在时阻止删除）"
                    onClick={actions.removeCollection}
                  >
                    <Trash2 size={13} />
                  </button>
                  <button onClick={actions.addMode}>
                    <Plus size={13} />
                    添加模式
                  </button>
                </div>
                <div className="variable-table-wrap">
                  <table className="variable-table">
                    <thead>
                      <tr>
                        <th>名称</th>
                        {state.collection.modes.map((m) => (
                          <th key={m.id}>
                            <div className="mode-heading">
                              <CommitInput
                                label={`模式名称 ${m.name}`}
                                value={m.name}
                                commit={(name) => actions.renameMode(m, name)}
                              />
                              <button
                                title={
                                  m.id === state.collection.defaultModeId
                                    ? "默认模式"
                                    : "设为默认模式"
                                }
                                aria-label={`设为默认 ${m.name}`}
                                data-tip={
                                  m.id === state.collection.defaultModeId
                                    ? "默认模式"
                                    : "设为默认模式"
                                }
                                className={
                                  m.id === state.collection.defaultModeId
                                    ? "active"
                                    : ""
                                }
                                onClick={() => actions.setDefaultMode(m)}
                              >
                                <Diamond size={14} />
                              </button>
                              <button
                                title="删除模式"
                                aria-label={`删除模式 ${m.name}`}
                                data-tip="删除模式"
                                disabled={
                                  m.id === state.collection.defaultModeId
                                }
                                onClick={() => actions.removeMode(m)}
                              >
                                <X size={14} />
                              </button>
                            </div>
                          </th>
                        ))}
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {state.variables.map((v) => (
                        <tr
                          key={v.id}
                          className={state.selected === v.id ? "selected" : ""}
                          onClick={() => actions.setSelected(v.id)}
                        >
                          <td>
                            <span
                              className="variable-type"
                              title={names[v.type]}
                            >
                              {v.type === "color" ? (
                                <Palette size={14} />
                              ) : v.type === "number" ? (
                                "#"
                              ) : v.type === "boolean" ? (
                                <ToggleLeft size={14} />
                              ) : (
                                "T"
                              )}
                            </span>
                            <CommitInput
                              label={`变量名称 ${v.name}`}
                              value={v.name}
                              commit={(name) => actions.renameVariable(v, name)}
                            />
                          </td>
                          {state.collection.modes.map((m) => {
                            const value = v.values[m.id],
                              alias = typeof value === "object";
                            return (
                              <td key={m.id}>
                                <div className="variable-value">
                                  {alias ? (
                                    <span
                                      className="alias-chip"
                                      title={String(
                                        resolveVariable(state.system, v.id, {
                                          ...state.system.activeModes,
                                          [state.collection.id]: m.id,
                                        }),
                                      )}
                                    >
                                      <ArrowUpRight size={14} />{" "}
                                      {
                                        state.system.variables[value.alias]
                                          ?.name
                                      }
                                    </span>
                                  ) : v.type === "color" ? (
                                    <ColorField
                                      label={`${v.name} ${m.name}`}
                                      allowAlpha={false}
                                      color={String(value)}
                                      onChange={(color) =>
                                        actions.updateValue(v, m.id, color)
                                      }
                                    />
                                  ) : v.type === "boolean" ? (
                                    <select
                                      aria-label={`${v.name} ${m.name}`}
                                      value={String(value)}
                                      onChange={(ev) =>
                                        actions.updateValue(
                                          v,
                                          m.id,
                                          ev.target.value === "true",
                                        )
                                      }
                                    >
                                      <option value="true">真</option>
                                      <option value="false">假</option>
                                    </select>
                                  ) : (
                                    <CommitInput
                                      label={`${v.name} ${m.name}`}
                                      value={String(value)}
                                      type={
                                        v.type === "number" ? "number" : "text"
                                      }
                                      commit={(text) =>
                                        actions.updateValue(
                                          v,
                                          m.id,
                                          v.type === "number"
                                            ? Number(text)
                                            : text,
                                        )
                                      }
                                    />
                                  )}
                                  <span
                                    className="alias-select-wrap"
                                    data-aliased={alias ? "true" : undefined}
                                  >
                                    <select
                                      className="alias-select"
                                      title={
                                        alias ? "更改或解除引用" : "引用变量"
                                      }
                                      aria-label={`引用 ${v.name} ${m.name}`}
                                      value={alias ? value.alias : ""}
                                      onChange={(ev) =>
                                        actions.setAlias(v, m, ev)
                                      }
                                    >
                                      <option value="">
                                        {alias ? "解除引用" : "引用变量…"}
                                      </option>
                                      {Object.values(state.system.variables)
                                        .filter(
                                          (x) =>
                                            x.id !== v.id && x.type === v.type,
                                        )
                                        .map((x) => (
                                          <option value={x.id} key={x.id}>
                                            {state.system.collections[
                                              x.collectionId
                                            ]?.name ?? "集合"}{" "}
                                            / {x.name}
                                          </option>
                                        ))}
                                    </select>
                                    <span
                                      className="alias-select-glyph"
                                      aria-hidden="true"
                                    >
                                      <ArrowUpRight size={14} />
                                    </span>
                                  </span>
                                </div>
                              </td>
                            );
                          })}
                          <td>
                            <button
                              title="删除变量（引用存在时阻止删除）"
                              aria-label={`删除变量 ${v.name}`}
                              data-tip="删除变量"
                              data-tip-desc="仍被图层、交互或其他变量引用时无法删除"
                              onClick={() => actions.removeVariable(v)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {view === "variables" && !state.collection && (
              <div className="compact-empty">
                <button onClick={actions.addCollection}>
                  <Plus size={14} />
                  创建集合
                </button>
              </div>
            )}
            {view === "styles" &&
              (state.style ? (
                <div className="style-detail">
                  <div className="style-detail-header">
                    <CommitInput
                      label="样式名称"
                      value={state.style.name}
                      commit={actions.renameStyle}
                    />
                    <button
                      title="应用到选区"
                      disabled={
                        !e.selected.length ||
                        e.selected.some((n) => isLocked(e.doc, n.id))
                      }
                      onClick={actions.applyStyle}
                    >
                      应用样式
                    </button>
                    <button
                      title="删除样式（仍被引用时阻止）"
                      aria-label="删除样式"
                      data-tip="删除样式（仍被引用时阻止）"
                      onClick={actions.removeStyle}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {styleGroups[state.style.kind]
                    .filter(
                      (key) =>
                        ![
                          "shadows",
                          "sketchGlass",
                          "figmaGlass",
                          "gradient",
                          "paints",
                          "strokePaints",
                          "gridBreakpoint",
                          "narrowColumns",
                          "narrowGap",
                        ].includes(key),
                    )
                    .map((key) => {
                      const value =
                        state.style.properties[
                          key as keyof typeof state.style.properties
                        ];
                      if (key === "strokeSides")
                        return (
                          <div className="property-grid" key={key}>
                            {(["top", "right", "bottom", "left"] as const).map(
                              (side) => {
                                const label = {
                                  top: "上边宽度",
                                  right: "右边宽度",
                                  bottom: "下边宽度",
                                  left: "左边宽度",
                                }[side];
                                return (
                                  <label key={side}>
                                    {label}
                                    <CommitInput
                                      label={label}
                                      allowClear
                                      type="number"
                                      value={
                                        state.style.properties.strokeSides?.[
                                          side
                                        ] ?? ""
                                      }
                                      commit={(raw) =>
                                        actions.setSideWidth(side, raw)
                                      }
                                    />
                                  </label>
                                );
                              },
                            )}
                          </div>
                        );
                      if (key === "layoutBreakpoints")
                        return (
                          <LayoutBreakpoints
                            key={key}
                            grid
                            rules={editableRules({
                              ...state.style.properties,
                              layout: "grid",
                            })}
                            commit={actions.saveBreakpoints}
                          />
                        );
                      return (
                        <label className="style-property" key={key}>
                          <span>{propertyLabels[key] ?? key}</span>
                          {key === "fill" ||
                          key === "stroke" ||
                          key === "color" ? (
                            <ColorField
                              label={
                                {
                                  fill: "样式填充",
                                  stroke: "样式描边",
                                  color: "样式文字颜色",
                                }[key]
                              }
                              color={String(value ?? "#ffffff")}
                              alpha={
                                state.style.properties[colorAlpha[key]] ?? 1
                              }
                              onChange={(fill, alpha, channel) =>
                                actions.changeStyleColor(
                                  key,
                                  fill,
                                  alpha,
                                  channel,
                                )
                              }
                            />
                          ) : key === "strokeVisible" ? (
                            <input
                              type="checkbox"
                              aria-label="样式描边可见"
                              checked={value !== false}
                              onChange={actions.toggleStyleStroke}
                            />
                          ) : styleOptions[key] ? (
                            <select
                              aria-label={`样式属性 ${key}`}
                              value={typeof value === "string" ? value : ""}
                              onChange={(ev) =>
                                actions.chooseStyleOption(key, ev)
                              }
                            >
                              <option value="">默认</option>
                              {Object.entries(styleOptions[key]).map(
                                ([v, label]) => (
                                  <option key={v} value={v}>
                                    {label}
                                  </option>
                                ),
                              )}
                            </select>
                          ) : (
                            <CommitInput
                              label={`样式属性 ${key}`}
                              allowClear
                              value={
                                typeof value === "string" ||
                                typeof value === "number"
                                  ? value
                                  : ""
                              }
                              type={
                                textStyleInputs.has(key) ? "text" : "number"
                              }
                              commit={(text) =>
                                actions.commitStyleProperty(key, text)
                              }
                            />
                          )}
                          {variableProperties.some((k) => k === key) && (
                            <select
                              aria-label={`样式变量 ${key}`}
                              value={
                                state.style.bindings[
                                  key as keyof typeof state.style.bindings
                                ] ?? ""
                              }
                              onChange={(ev) =>
                                actions.bindStyleVariable(key, ev)
                              }
                            >
                              <option value="">未绑定</option>
                              {Object.values(state.system.variables)
                                .filter(
                                  (v) =>
                                    v.type === propertyType(key) &&
                                    (!v.scopes.length ||
                                      v.scopes.includes(
                                        key as (typeof variableProperties)[number],
                                      )),
                                )
                                .map((v) => (
                                  <option value={v.id} key={v.id}>
                                    {v.name}
                                  </option>
                                ))}
                            </select>
                          )}
                        </label>
                      );
                    })}
                  {state.style.kind === "paint" && (
                    <>
                      <GradientControls
                        color={state.style.properties.fill ?? "#ffffff"}
                        system={state.system}
                        gradient={state.style.properties.gradient}
                        update={actions.changeGradient}
                      />
                      <PaintStack
                        layers={state.style.properties.paints}
                        system={state.system}
                        update={actions.changePaints}
                      />
                    </>
                  )}
                  {state.style.kind === "stroke" && (
                    <PaintStack
                      kind="stroke"
                      system={state.system}
                      layers={state.style.properties.strokePaints}
                      update={actions.changeStrokePaints}
                    />
                  )}
                  {state.style.kind === "effect" && (
                    <div className="section-title">
                      阴影
                      <button
                        className="icon-btn icon-btn-sm"
                        aria-label="添加样式阴影"
                        data-tip="添加阴影"
                        disabled={
                          (state.style.properties.shadows?.length ?? 0) >= 32
                        }
                        onClick={actions.addShadow}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  )}
                  {state.style.properties.shadows?.map((shadow, index) => (
                    <div className="style-shadow" key={index}>
                      <div className="section-title">
                        <strong>阴影 {index + 1}</strong>
                        <button
                          className="icon-btn icon-btn-sm"
                          aria-label={`删除样式阴影 ${index + 1}`}
                          data-tip="删除阴影"
                          onClick={() => actions.removeShadow(index)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                      {(["x", "y", "blur", "spread"] as const).map((key) => (
                        <label key={key}>
                          {
                            { x: "X", y: "Y", blur: "模糊", spread: "扩散" }[
                              key
                            ]
                          }
                          <CommitInput
                            label={`样式阴影 ${index + 1} ${key}`}
                            type="number"
                            value={shadow[key]}
                            commit={(value) =>
                              actions.changeShadowValue(index, key, value)
                            }
                          />
                        </label>
                      ))}
                      <ColorField
                        label={`样式阴影 ${index + 1}`}
                        color={shadow.color}
                        alpha={shadow.opacity}
                        onChange={(color, opacity) =>
                          actions.changeShadowColor(index, color, opacity)
                        }
                      />
                    </div>
                  ))}
                  <label className="detail-label">
                    描述
                    <CommitInput
                      label="样式描述"
                      value={state.style.description}
                      commit={actions.describeStyle}
                    />
                  </label>
                </div>
              ) : (
                <div className="compact-empty">选择样式</div>
              ))}
          </div>
          {view === "variables" && state.variable && (
            <aside className="variable-detail">
              <div className="section-title">
                {names[state.variable.type]}变量
                <button
                  className="icon-btn icon-btn-sm"
                  aria-label="关闭变量详情"
                  data-tip="关闭详情"
                  data-tip-side="left"
                  onClick={() => actions.setSelected("")}
                >
                  <X size={13} />
                </button>
              </div>
              <strong>{state.variable.name}</strong>
              <label className="detail-label">
                描述
                <CommitInput
                  label="变量描述"
                  value={state.variable.description}
                  commit={actions.describeVariable}
                />
              </label>
              <label className="detail-label">
                代码名称
                <CommitInput
                  label="变量代码名称"
                  value={state.variable.codeSyntax}
                  commit={actions.setCodeSyntax}
                />
              </label>
              <div className="section-title" title="各平台代码导出语法">
                多平台 Code Syntax
              </div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                {(
                  [
                    ["web", "Web (CSS)", "--color-accent"],
                    ["react", "React", "tokens.colorAccent"],
                    ["ios", "iOS", "Color.accent"],
                    ["android", "Android", "R.color.accent"],
                  ] as const
                ).map(([platform, platformLabel, placeholder]) => (
                  <label
                    key={platform}
                    className="detail-label"
                    style={{ margin: 0 }}
                  >
                    <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                      {platformLabel}
                    </span>
                    <input
                      key={`${state.variable.id}:${platform}:${state.variable.platformCodeSyntax?.[platform] ?? ""}`}
                      aria-label={`${platformLabel} 代码语法`}
                      placeholder={placeholder}
                      defaultValue={
                        state.variable.platformCodeSyntax?.[platform] ?? ""
                      }
                      onBlur={(ev) => actions.setPlatformSyntax(platform, ev)}
                      onKeyDown={(ev) => actions.handleSyntaxKeys(platform, ev)}
                    />
                  </label>
                ))}
              </div>
              <div className="section-title" title="未限制时允许所有同类型属性">
                作用域
                {!state.variable.scopes.length && <small>不限用途</small>}
                {state.variable.scopes.length > 0 && (
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    style={{
                      width: "auto",
                      padding: "0 6px",
                      fontSize: 10,
                    }}
                    title="清空作用域限制以允许所有同类型属性"
                    aria-label="重置变量作用域"
                    data-tip="允许全部同类型属性"
                    onClick={actions.clearScopes}
                  >
                    取消限制
                  </button>
                )}
              </div>
              <div className="scope-list">
                {variableProperties
                  .filter((k) => propertyType(k) === state.variable.type)
                  .map((scope) => (
                    <label key={scope}>
                      <input
                        type="checkbox"
                        checked={state.variable.scopes.includes(scope)}
                        onChange={(ev) => actions.changeScope(scope, ev)}
                      />
                      {propertyLabels[scope] ?? scope}
                    </label>
                  ))}
              </div>
            </aside>
          )}
        </div>
        <footer className="ds-footer">
          <span>
            {Object.keys(state.system.variables).length} 个变量 ·{" "}
            {Object.keys(state.system.styles).length} 个样式
          </span>
          <span title="更改将同步到引用这些变量与样式的图层，并可撤销">
            本地文件
          </span>
        </footer>
        <input
          ref={refs.file}
          type="file"
          accept=".json"
          hidden
          onChange={actions.importDesignSystem}
        />
      </div>
    </div>
  );
}

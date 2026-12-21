import { CornerCurvePicker } from "./CornerCurvePicker";
import {
  useGlassRange,
  type GlassControls,
  type GlassAdjustment,
} from "./inspector-glass";
import {
  preventDefault,
  cancelAndRun,
  mixedCheckbox,
  onDetailsToggle,
} from "./react-events";
import { activatePin } from "./field-events";
import {
  paddingSides,
  radiusCorners,
  useField,
  useInspectorPanel,
  useTextContent,
  type FieldProps,
  type InspectorProps,
  type TextContentProps,
} from "./useInspector";

import { layerIcon } from "./layer-icon";
import { canIncludeSetDrawing } from "../domain/variant-authoring";
import { localMasters } from "../domain/component-masters";
import { ControlInspector } from "./ControlInspector";
import { editableRules, layoutRuleAt } from "../domain/layout-breakpoints";
import { LayoutBreakpoints } from "./LayoutBreakpoints";
import { FontAssets } from "./FontAssets";
import { GridTracks } from "./GridTracks";
import { typeSettings } from "../domain/font-settings";
import { useContext } from "react";
import { createPortal } from "react-dom";
import {
  flow,
  flowGap,
  sizingMode,
  modeKey,
  type Axis,
  type SizeMode,
} from "../domain/sizing";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  AlignStartVertical as AlignLeftIcon,
  AlignCenterVertical as AlignCenterHIcon,
  AlignEndVertical as AlignRightIcon,
  AlignStartHorizontal as AlignTopIcon,
  AlignCenterHorizontal as AlignCenterVIcon,
  AlignEndHorizontal as AlignBottomIcon,
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  FreeLayout,
  RowLayout as RowFlow,
  ColumnLayout as ColumnFlow,
  Corners,
  PaddingSides,
  StrokeSides,
  Mask,
  ReleaseMask,
  WrapText,
  Grid2X2,
  Tidy,
  Flatten,
  SpaceX,
  SpaceY,
  FlipHorizontal2,
  FlipVertical2,
  TurnClockwise,
  AbsolutePosition,
  Eye,
  EyeOff,
  Link2,
  Unlink2,
  Lock,
  Unlock,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Italic,
  Underline,
  Strikethrough,
  Layers as MultipleLayers,
  Ellipsis,
  DevReady,
  LayoutPanelTop,
  Scissors,
  OutlinePath,
  Sparkles,
  X,
} from "./icons";

import { BLEND_MODE_LABELS } from "./blend-modes";
import type { NodeStyle } from "../domain/document";
import {
  instanceAncestor,
  isLocked,
  instanceOwner,
  isContainer,
} from "../domain/tree";
import { PopoverSurfaceContext } from "./useAnchoredPopover";
import { blendModes, maxShadows, parentTypeError } from "../domain/node";
import type { VariableProperty } from "../domain/design-properties";
import { InstanceInspector } from "./InstanceInspector";
import { ColorField } from "./ColorField";
import { PropertyGlyph, BooleanIcon } from "./property-icons";
import { GradientEditor } from "./GradientEditor";
import { PaintStack } from "./PaintStack";
import { ImageFillTrigger, ImageInspector } from "./ImageInspector";
import { VectorInspector } from "./VectorInspector";
import { booleanNames, type BooleanOperation } from "../domain/boolean-shapes";
import { SelectionColors } from "./SelectionColors";

import { SizeLimits } from "./SizeLimits";
import { TokenBinding, StyleBinding, ModeSelectors } from "./TokenBinding";
import { ScalePanel } from "./ScalePanel";
import { LayoutGuidesInspector } from "./LayoutGuidesInspector";
import { ExportPanel } from "./ExportPanel";

function Field(props: FieldProps) {
  const {
    focusField,
    finishFieldEdit,
    handleFieldKeys,
    property,
    label,
    prefixText,
    suffix,
    value,
    disabled,
    percent,
    isNumeric,
    disabledHint,
    hint,
    constrained,
    list,
    multilineExample,
    children,
    draft,
    invalid,
    canScrub,
    suppressDragClick,
    changeDraft,
    fillExample,
    scrub,
  } = useField(props);

  const Entry = multilineExample ? "textarea" : "input";
  return (
    <label
      className="property-field"
      title={label}
      data-tip={label}
      style={
        constrained && !invalid && !disabled
          ? { borderColor: "var(--figma-blue)" }
          : undefined
      }
      data-tip-desc={
        invalid
          ? invalid
          : disabled
            ? disabledHint
            : (hint ??
              (isNumeric
                ? (value === undefined
                    ? "所选图层的值不同，输入后统一修改。"
                    : canScrub
                      ? "左右拖动图标，"
                      : "") + "↑↓ 调整，Shift ×10，⌥ ×0.1，支持四则运算"
                : undefined))
      }
      data-tip-side="top"
    >
      <span
        className={`field-prefix ${canScrub ? "scrubbable" : ""}`}
        onPointerDown={scrub}
        onClick={suppressDragClick}
      >
        {prefixText ? (
          <span aria-hidden>{prefixText}</span>
        ) : (
          <PropertyGlyph property={property} label={label} />
        )}
      </span>
      <Entry
        aria-label={label}
        disabled={disabled}
        rows={multilineExample ? 2 : undefined}
        list={list}
        aria-invalid={invalid ? true : undefined}
        aria-description={invalid ? invalid : disabled ? disabledHint : hint}
        value={draft}
        placeholder={value === undefined ? "多值" : (multilineExample ?? "")}
        onFocus={focusField}
        onChange={(e) => changeDraft(e.target.value)}
        onBlur={finishFieldEdit}
        onKeyDown={handleFieldKeys}
      />
      {multilineExample && !disabled && !draft && (
        <button
          type="button"
          className="font-example"
          aria-label={`填入${label}示例`}
          onClick={fillExample}
        >
          填入示例
        </button>
      )}
      {multilineExample && invalid && (
        <small className="component-field-error" role="alert">
          {invalid}
        </small>
      )}
      {percent && <small>%</small>}
      {!percent && suffix && <small>{suffix}</small>}
      {children}
    </label>
  );
}
const paddingEdges = [
  ["left", "左边距"],
  ["top", "上边距"],
  ["right", "右边距"],
  ["bottom", "下边距"],
] as const;
function strokeWidths(style: NodeStyle) {
  const w = style.strokeWidth ?? 0;
  return (["top", "right", "bottom", "left"] as const).map(
    (edge) => style.strokeSides?.[edge] ?? w,
  );
}
function uniformValue(
  style: NodeStyle,
  group: "insets" | "corners" | "strokeSides",
) {
  const values =
    group === "insets"
      ? Object.values(paddingSides(style))
      : group === "corners"
        ? Object.values(radiusCorners(style))
        : strokeWidths(style);
  return values.every((v) => v === values[0]) ? values[0] : undefined;
}

const alignHints = {
  ok: "",
  preview: "请先确认或取消当前预览",
  locked: "选中包含锁定图层，请先解锁",
  instance: "组件实例内部图层不可直接对齐",
  inFlow: "自动布局内请调整布局对齐，或开启绝对定位后对齐",
  needMore: "请选中至少 2 个图层或容器内子图层",
  needThree: "请同时选中至少 3 个同级或独立图层",
};
export { type InspectorProps } from "./useInspector";

export function Inspector({ tabActive = true, ...props }: InspectorProps) {
  const surfaceActive = useContext(PopoverSurfaceContext) && tabActive;
  return (
    <PopoverSurfaceContext.Provider value={surfaceActive}>
      <InspectorPanel {...props} tabActive={surfaceActive} />
    </PopoverSurfaceContext.Provider>
  );
}

function LiquidGlassRange({ adjustment }: { adjustment: GlassAdjustment }) {
  const { value, name, blocked } = adjustment;
  const range = useGlassRange(adjustment);
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={1}
      value={value ?? 50}
      style={{
        background: `linear-gradient(to right, var(--ui-accent) ${value ?? 0}%,var(--bg-input-hover) ${value ?? 0}%) center / 100% 4px no-repeat`,
      }}
      disabled={blocked}
      aria-label={name + "滑块"}
      aria-valuetext={value === undefined ? "混合" : value + "%"}
      {...range}
    />
  );
}

function LiquidGlassControls({ model }: { model: GlassControls }) {
  const { disabled, sameMode, mode, canRestore, selectMode, controls } = model;
  return (
    <div className="liquid-controls">
      <label className="liquid-mode">
        <span>液态玻璃</span>
        <select
          aria-label="液态玻璃"
          disabled={disabled}
          value={sameMode ? mode : "mixed"}
          onChange={(ev) => selectMode(ev.target.value)}
        >
          {!sameMode && (
            <option value="mixed" disabled>
              混合
            </option>
          )}
          {mode === "custom" && (
            <option value="custom" disabled>
              自定义
            </option>
          )}
          <option value="off">关闭</option>
          {canRestore && <option value="restore">恢复上次设置</option>}
          <option value="regular">常规</option>
          <option value="clear">清透</option>
        </select>
      </label>
      {controls.map((adjustment) => {
        const { key, tip, label, value, blocked, name, preview, commit } =
          adjustment;
        return (
          <div className="liquid-adjust" key={key}>
            <span data-tip={tip}>{label}</span>
            <LiquidGlassRange adjustment={adjustment} />
            <Field
              prefixText="%"
              label={name}
              numeric
              disabled={blocked}
              value={value}
              onPreview={preview}
              onCommit={commit}
            />
          </div>
        );
      })}
    </div>
  );
}

function InspectorPanel(props: InspectorProps) {
  const { tabActive, e, nodes, node, state, actions, refs } =
    useInspectorPanel(props);

  const aiImageTrigger =
    nodes.length === 1 && node && node.type !== "vector" ? (
      <button
        type="button"
        className={`icon-btn icon-btn-sm ${state.aiStudioOpen ? "active" : ""}`}
        disabled={
          state.previewBlocked ||
          state.anyLocked ||
          Boolean(instanceAncestor(e.doc, node.id))
        }
        aria-label="AI 生图到当前图层"
        aria-pressed={state.aiStudioOpen}
        title="AI 生图"
        data-tip="AI 生图"
        data-tip-desc="使用已连接的图像服务生成图片并填充到当前图层"
        data-tip-side="left"
        onClick={() =>
          actions.setAiStudioNodeId((cur) => (cur === node.id ? null : node.id))
        }
      >
        <Sparkles size={13} />
      </button>
    ) : null;
  const sizing = (axis: Axis) => {
    const key = modeKey(axis);
    const canHug = nodes.every(
      (n) =>
        n.type === "text" ||
        (n.type === "button" && axis === "width") ||
        (flow(n) &&
          !n.text &&
          !e.doc.nodes.some(
            (c) => c.parentId === n.id && c.style[key] === "fill",
          )),
    );
    const canFill = nodes.every((n) => {
      const p = actions.parentOf(n);
      return flow(p) && p?.style[key] !== "hug";
    });
    return (
      <select
        aria-label={axis === "width" ? "宽度模式" : "高度模式"}
        title={axis === "width" ? "宽度模式" : "高度模式"}
        disabled={state.sizingDisabled}
        value={
          actions.common((n) => sizingMode(n, actions.parentOf(n), axis)) ?? ""
        }
        onChange={(event) =>
          actions.setSizing({ [axis]: event.target.value as SizeMode })
        }
      >
        <option value="" hidden>
          多值
        </option>
        <option value="fixed">固定</option>
        <option value="hug" disabled={!canHug}>
          适应内容
        </option>
        <option value="fill" disabled={!canFill}>
          填满容器
        </option>
      </select>
    );
  };
  const SelectionIcon =
    nodes.length === 1
      ? layerIcon(
          node,
          localMasters(e.committed).some((m) => m.nodeId === node.id),
        )
      : MultipleLayers;
  const numeric = (
    key: keyof NodeStyle,
    label: string,
    binding = true,
    prefixText?: string,
  ) => {
    const { overrides, dimension, onPreview, onCommit } =
      actions.numberField(key);
    const hint = actions.geometryHint(key);
    return (
      <Field
        key={state.scope + key}
        property={key}
        prefixText={prefixText}
        label={label}
        hint={hint}
        constrained={!!hint && (key === "width" || key === "height")}
        suffix={key === "rotation" ? "°" : undefined}
        numeric
        value={actions.common((n) =>
          overrides
            ? uniformValue(n.style, overrides)
            : key === "gap"
              ? flowGap(n.style)
              : key === "rowGap"
                ? (n.style.rowGap ?? flowGap(n.style))
                : key === "width" || key === "height"
                  ? Math.round(state.bounds.get(n.id)![key] * 100) / 100
                  : key === "opacity"
                    ? (n.style.opacity ?? 1)
                    : typeof n.style[key] === "number"
                      ? Math.round((n.style[key] as number) * 100) / 100
                      : (
                          {
                            fillOpacity: 1,
                            strokeWidth: 0,
                            blur: 0,
                            backdropBlur: 0,
                            fontWeight: 400,
                            lineHeight:
                              Math.round(n.style.fontSize * 1.4 * 100) / 100,
                            columns: 2,
                            columnSpan: 1,
                            rowSpan: 1,
                            narrowColumns: 1,
                            narrowGap: n.style.gap,
                            rotation: 0,
                            minColumnWidth: 0,
                            letterSpacing: 0,
                          } as Partial<Record<keyof NodeStyle, number>>
                        )[key],
        )}
        disabled={
          actions.protectedGeometry(key) ||
          (dimension && state.groupTargets.blocked)
        }
        disabledHint={
          dimension && state.groupTargets.blocked
            ? "请先解锁组内图层"
            : state.previewBlocked
              ? "预览期间无法修改"
              : state.anyLocked
                ? "请先解锁所选图层或其父层"
                : state.inFlow && (key === "x" || key === "y")
                  ? "位置由父容器的自动布局决定"
                  : "此属性由主组件控制"
        }
        percent={key === "opacity"}
        onPreview={onPreview}
        onCommit={onCommit}
      >
        {overrides ? (
          <button
            type="button"
            className="restore-sides"
            style={{
              flexShrink: 0,
              height: 22,
              padding: "0 3px",
              fontSize: 11,
            }}
            aria-label={`恢复统一${label}`}
            data-tip={`恢复统一${label}`}
            data-tip-desc="清除独立设置，恢复原统一值或绑定变量"
            data-tip-side="left"
            disabled={actions.protectedGeometry(key)}
            onClick={() => actions.restoreUniformStyle(overrides)}
          >
            恢复
          </button>
        ) : (
          binding && (
            <TokenBinding
              editor={e}
              property={key as VariableProperty}
              disabled={actions.protectedGeometry(key)}
            />
          )
        )}
      </Field>
    );
  };
  const colors = (property: "base" | "color" | "stroke", label: string) => {
    const { binding, ...paint } = actions.colorField(property);
    return (
      <div className="paint-row">
        <ColorField
          label={label}
          {...paint}
          disabled={state.anyLocked}
          palette={actions.getPalette}
        />
        {binding && (
          <TokenBinding
            editor={e}
            property={binding}
            disabled={state.anyLocked}
          />
        )}
      </div>
    );
  };

  return (
    <>
      {state.activeTool === "scale" && nodes.length > 0 && (
        <ScalePanel
          previewBlocked={state.previewBlocked}
          document={e.committed}
          selectedIds={e.selection}
          onApplyOperations={actions.applyScaleOps}
          onExitScale={actions.exitScaleMode}
        />
      )}
      <div className="object-heading">
        <SelectionIcon className="inspector-layer-kind" size={16} />
        <Field
          label="名称"
          disabled={nodes.length !== 1 || state.anyLocked}
          value={nodes.length === 1 ? node.name : `${nodes.length} 个图层`}
          onCommit={actions.renameLayer}
        />
        {actions.onOpenInlineAgent && (
          <button
            type="button"
            className={`icon-btn icon-btn-sm inspector-ai-btn ${state.agentConfigured ? "is-ready" : ""}`}
            title="用 AI 生成或编辑选中图层"
            aria-label="用 AI 生成或编辑选中图层"
            data-tip="AI 对话生成 / 编辑"
            data-tip-kbd="⌘↵"
            data-tip-desc={
              state.agentConfigured
                ? "为选中图层生成或修改设计"
                : "打开对话并配置模型"
            }
            data-tip-side="left"
            onClick={actions.onOpenInlineAgent}
          >
            <Sparkles size={16} />
          </button>
        )}
        {state.supportsDevStatus && (
          <button
            type="button"
            className={`icon-btn icon-btn-sm ${state.allDevReady ? "active" : ""}`}
            title={
              state.allDevReady
                ? "已标记为待开发 (点击取消)"
                : "标记为待开发 (Ready for dev)"
            }
            aria-label="切换待开发状态"
            aria-pressed={state.allDevReady}
            data-tip={state.allDevReady ? "取消待开发标记" : "标记为待开发"}
            data-tip-desc="在图层树与 Dev Mode 中高亮标出待交付页面或分区"
            data-tip-side="top"
            disabled={state.anyLocked}
            style={
              state.allDevReady
                ? {
                    color: "var(--forma-success)",
                    background: "rgba(20, 174, 92, 0.14)",
                  }
                : undefined
            }
            onClick={actions.toggleDevReady}
          >
            <DevReady size={14} />
          </button>
        )}
        <button
          className="icon-btn icon-btn-sm"
          title="显示 / 隐藏"
          aria-label="切换图层可见性"
          data-layer-visibility
          aria-pressed={
            nodes.every((n) => !n.hidden)
              ? true
              : nodes.every((n) => n.hidden)
                ? false
                : "mixed"
          }
          data-tip={nodes.every((n) => n.hidden) ? "显示图层" : "隐藏图层"}
          data-tip-kbd="⇧⌘H"
          data-tip-side="top"
          disabled={!actions.allowed("hide")}
          onClick={actions.hideSelection}
        >
          {nodes.every((n) => n.hidden) ? (
            <EyeOff size={14} />
          ) : (
            <Eye size={14} />
          )}
        </button>
        <button
          className="icon-btn icon-btn-sm"
          title="锁定 / 解锁"
          aria-label="切换图层锁定"
          aria-pressed={
            nodes.every((n) => n.locked)
              ? true
              : nodes.every((n) => !n.locked)
                ? false
                : "mixed"
          }
          data-tip={nodes.every((n) => n.locked) ? "解锁图层" : "锁定图层"}
          data-tip-kbd="⇧⌘L"
          data-tip-side="top"
          disabled={!actions.allowed("lock")}
          onClick={actions.lockSelection}
        >
          {nodes.every((n) => n.locked) ? (
            <Lock size={14} />
          ) : (
            <Unlock size={14} />
          )}
        </button>
      </div>
      {state.isSingleSection && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 6,
            padding: "6px 12px",
            borderBottom: "1px solid var(--border-subtle)",
            fontSize: 11,
            color: "var(--text-secondary)",
          }}
        >
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
          >
            <LayoutPanelTop size={13} />
            <span>画布分区 · {state.sectionChildCount} 个图层</span>
          </span>
          {(node.devStatus === "ready" || node.devStatus === "completed") && (
            <span
              style={{
                padding: "1px 6px",
                borderRadius: 4,
                fontSize: 10,
                fontWeight: 600,
                background: "rgba(20, 174, 92, 0.14)",
                color: "var(--forma-success)",
                border: "1px solid rgba(20, 174, 92, 0.3)",
              }}
            >
              {node.devStatus === "completed" ? "已完成" : "Ready for dev"}
            </span>
          )}
        </div>
      )}
      {state.isSingleSlice && (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "6px 12px",
              borderBottom: "1px solid var(--border-subtle)",
              fontSize: 11,
              color: "var(--text-secondary)",
            }}
          >
            <Scissors size={13} />
            <span>导出切片 · 仅用于静态与批量资产导出</span>
          </div>
          <section>
            <div className="section-title">位置与尺寸</div>
            <div className="property-grid">
              {numeric("x", "X", false)}
              {numeric("y", "Y", false)}
              {numeric("width", "宽度")}
              {numeric("height", "高度")}
            </div>
          </section>
          <ExportPanel
            previewBlocked={state.previewBlocked}
            document={e.committed}
            node={node}
            onUpdateSettings={actions.setExportSettings}
            onOpenBatchExport={actions.onOpenBatchExport}
          />
          <section>
            <button
              className="danger wide"
              disabled={!actions.allowed("delete")}
              onClick={actions.deleteSelection}
            >
              删除切片
            </button>
          </section>
        </>
      )}
      {!state.isSingleSlice && (
        <>
          {state.hasObjectActions && (
            <div className="object-actions-bar" aria-label="对象布尔与蒙版操作">
              {(actions.allowed("mask") || state.maskInBooleanGroup) && (
                <button
                  className="mask-action"
                  aria-label={
                    state.maskImageSource ? "用作位图蒙版" : "用作矢量蒙版"
                  }
                  title="用底层图层作蒙版"
                  data-tip={
                    state.maskImageSource ? "用作位图蒙版" : "用作矢量蒙版"
                  }
                  data-tip-kbd="⌃⌘M"
                  disabled={state.maskInBooleanGroup}
                  aria-description={
                    state.maskInBooleanGroup ? "请先选中整个布尔组" : undefined
                  }
                  data-tip-desc={
                    state.maskInBooleanGroup
                      ? "请先选中整个布尔组"
                      : "以最底层图层轮廓裁剪其上方的所选图层"
                  }
                  data-tip-side="top"
                  onClick={actions.createMask}
                >
                  <Mask size={14} />
                  {state.maskImageSource ? "用作位图蒙版" : "用作矢量蒙版"}
                </button>
              )}
              {node.maskSourceId &&
                nodes.length === 1 &&
                e.doc.nodes.find((n) => n.id === node.maskSourceId)?.image && (
                  <select
                    aria-label="蒙版类型"
                    value={node.maskType ?? "vector"}
                    disabled={
                      state.previewBlocked ||
                      isLocked(e.doc, node.id) ||
                      !!instanceOwner(e.doc, node.id)
                    }
                    onChange={actions.changeMaskType}
                  >
                    <option value="vector">矢量轮廓</option>
                    <option value="alpha">Alpha · 透明度</option>
                    <option value="luminance">亮度</option>
                  </select>
                )}
              {nodes.length === 1 && node.maskSourceId && (
                <button
                  className="mask-action"
                  aria-label="解除蒙版"
                  title="解除蒙版"
                  data-tip="解除蒙版"
                  data-tip-desc="恢复被裁剪的图层并取消蒙版关联"
                  data-tip-side="top"
                  disabled={!actions.allowed("releaseMask")}
                  onClick={actions.releaseMask}
                >
                  <ReleaseMask size={14} />
                  解除蒙版
                </button>
              )}
              {actions.allowed("union") && (
                <div
                  className="boolean-tools"
                  role="group"
                  aria-label="布尔运算"
                >
                  {(Object.keys(booleanNames) as BooleanOperation[]).map(
                    (mode) => (
                      <button
                        key={mode}
                        className="icon-btn icon-btn-sm"
                        aria-label={booleanNames[mode]}
                        data-tip={booleanNames[mode]}
                        title={booleanNames[mode]}
                        onClick={() => actions.changeBooleanOperation(mode)}
                      >
                        <BooleanIcon mode={mode} />
                      </button>
                    ),
                  )}
                </div>
              )}
              {nodes.length === 1 &&
                actions.parentOf(node)?.booleanOperation === "compound" && (
                  <select
                    aria-label="子路径运算"
                    value={node.operandOperation ?? "compound"}
                    disabled={
                      state.previewBlocked ||
                      isLocked(e.doc, node.id) ||
                      !!instanceOwner(e.doc, node.id)
                    }
                    onChange={actions.changeOperand}
                  >
                    <option value="compound">保留轮廓</option>
                    {Object.entries(booleanNames).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              {nodes.length === 1 && node.booleanOperation && (
                <select
                  aria-label="布尔运算类型"
                  value={node.booleanOperation}
                  disabled={
                    state.previewBlocked ||
                    isLocked(e.doc, node.id) ||
                    !!instanceOwner(e.doc, node.id)
                  }
                  onChange={actions.setBooleanMode}
                >
                  <option value="compound">复合路径</option>
                  {Object.entries(booleanNames).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              )}
              {nodes.length === 1 && node.booleanOperation && (
                <button
                  className="icon-btn icon-btn-sm"
                  title="拼合为矢量"
                  aria-label="拼合为矢量"
                  data-tip="拼合为矢量"
                  data-tip-kbd="⌘E"
                  disabled={
                    state.previewBlocked ||
                    isLocked(e.doc, node.id) ||
                    !!instanceOwner(e.doc, node.id)
                  }
                  onClick={actions.flattenBoolean}
                >
                  <Flatten size={14} />
                </button>
              )}
            </div>
          )}
          <fieldset
            disabled={state.previewBlocked}
            style={{ display: "contents" }}
          >
            <InstanceInspector editor={e} />
            {nodes.length > 0 && nodes.every((n) => n.control) && (
              <ControlInspector
                key={JSON.stringify(e.selection)}
                editor={e}
                nodes={nodes}
                disabled={state.anyLocked || state.previewBlocked}
              />
            )}
          </fieldset>
          <section>
            <div
              className="alignment-toolbar"
              hidden={
                nodes.length === 1 && !state.canAlign && !state.canDistribute
              }
            >
              {(
                [
                  { id: "left", name: "左对齐", icon: AlignLeftIcon },
                  { id: "center", name: "水平居中", icon: AlignCenterHIcon },
                  { id: "right", name: "右对齐", icon: AlignRightIcon },
                  { id: "top", name: "顶对齐", icon: AlignTopIcon },
                  { id: "middle", name: "垂直居中", icon: AlignCenterVIcon },
                  { id: "bottom", name: "底对齐", icon: AlignBottomIcon },
                ] as const
              ).map((a) => (
                <button
                  key={a.id}
                  data-align-id={a.id}
                  aria-label={a.name}
                  title={a.name}
                  data-tip={a.name}
                  data-tip-desc={
                    state.canAlign
                      ? "按选区边界或父容器对齐图层"
                      : alignHints[state.reason]
                  }
                  data-tip-side="top"
                  disabled={!state.canAlign}
                  onClick={() => actions.alignLayers(a.id)}
                >
                  <a.icon size={15} />
                </button>
              ))}
              <button
                data-align-id="horizontal"
                title="水平等距分布"
                aria-label="水平分布"
                data-tip="水平等距分布"
                data-tip-desc={
                  state.canDistribute
                    ? "使所选图层在水平方向均匀分布间距"
                    : alignHints[state.distributionReason]
                }
                data-tip-side="top"
                aria-description={state.distributionDescription}
                disabled={!state.canDistribute}
                onClick={actions.distributeHorizontally}
              >
                <AlignHorizontalSpaceAround size={15} />
              </button>
              <button
                data-align-id="vertical"
                title="垂直等距分布"
                aria-label="垂直分布"
                data-tip="垂直等距分布"
                data-tip-desc={
                  state.canDistribute
                    ? "使所选图层在垂直方向均匀分布间距"
                    : alignHints[state.distributionReason]
                }
                data-tip-side="top"
                aria-description={state.distributionDescription}
                disabled={!state.canDistribute}
                onClick={actions.distributeVertically}
              >
                <AlignVerticalSpaceAround size={15} />
              </button>
            </div>
            {e.smartGrid && (
              <div className="smart-controls">
                <button
                  title="智能整理"
                  aria-label="智能整理"
                  data-tip="智能整理排列"
                  data-tip-desc="自动对齐所选多个图层并统一行列间距"
                  data-tip-side="top"
                  disabled={!actions.allowed("tidy")}
                  onClick={actions.tidySelection}
                >
                  <Tidy size={15} />
                </button>
                {(["gapX", "gapY"] as const).map((axis) => (
                  <Field
                    key={axis}
                    numeric
                    property={axis === "gapX" ? "gap" : "rowGap"}
                    label={axis === "gapX" ? "选区水平间距" : "选区垂直间距"}
                    value={e.smartGrid![axis]}
                    disabled={
                      axis === "gapX"
                        ? e.smartGrid!.columns === 1
                        : e.smartGrid!.columns === e.smartGrid!.items.length
                    }
                    onCommit={(raw) => actions.setGap(axis, raw)}
                  />
                ))}
              </div>
            )}
            <div data-inspector-area="rotate" className="section-title">
              位置
              {state.hasAutoLayoutParent && (
                <button
                  type="button"
                  className={`icon-btn icon-btn-sm ${nodes.every((n) => n.style.absolutePosition) ? "active" : ""}`}
                  aria-label="忽略自动布局（绝对定位）"
                  aria-pressed={nodes.every((n) => !!n.style.absolutePosition)}
                  data-tip="绝对定位 (Ignore auto layout)"
                  data-tip-desc="使此图层脱离自动布局流，按 X/Y 坐标定位"
                  data-tip-side="left"
                  disabled={
                    state.previewBlocked ||
                    nodes.some(
                      (n) =>
                        isLocked(e.doc, n.id) || instanceAncestor(e.doc, n.id),
                    )
                  }
                  onClick={actions.toggleAbsolutePosition}
                >
                  <AbsolutePosition size={13} />
                </button>
              )}
            </div>
            <div className="property-grid">
              {numeric("x", "X", false)}
              {numeric("y", "Y", false)}
              {numeric("rotation", "旋转角度", false)}
              <div className="flip-group" role="group" aria-label="旋转与翻转">
                <button
                  type="button"
                  aria-label="顺时针旋转 90°"
                  data-tip="旋转 90°"
                  title="顺时针旋转 90°"
                  disabled={
                    state.previewBlocked ||
                    nodes.some(
                      (n) =>
                        isLocked(e.doc, n.id) || instanceAncestor(e.doc, n.id),
                    )
                  }
                  onClick={actions.rotateQuarterTurn}
                >
                  <TurnClockwise size={13} />
                </button>
                {(["flipX", "flipY"] as const).map((key, i) => (
                  <button
                    key={key}
                    aria-label={i ? "垂直翻转" : "水平翻转"}
                    data-tip={i ? "垂直翻转" : "水平翻转"}
                    data-tip-kbd={i ? "⇧V" : "⇧H"}
                    title={i ? "垂直翻转" : "水平翻转"}
                    disabled={
                      state.previewBlocked ||
                      nodes.some(
                        (n) =>
                          isLocked(e.doc, n.id) ||
                          instanceAncestor(e.doc, n.id),
                      )
                    }
                    aria-pressed={nodes.every((n) => n.style[key])}
                    onClick={() => actions.flipAxis(i)}
                  >
                    {i ? (
                      <FlipVertical2 size={14} />
                    ) : (
                      <FlipHorizontal2 size={14} />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </section>
          <section data-inspector-area="layout">
            <div className="section-title">
              布局
              <button
                className="icon-btn icon-btn-sm"
                disabled={state.sizingDisabled}
                title="锁定宽高比"
                aria-label="锁定宽高比"
                data-tip={state.ratio ? "已锁定宽高比" : "锁定宽高比"}
                data-tip-desc="修改宽或高时按原比例等比缩放"
                data-tip-side="left"
                aria-pressed={state.ratio}
                onClick={() => actions.setRatio(!state.ratio)}
              >
                {state.ratio ? <Link2 size={15} /> : <Unlink2 size={15} />}
              </button>
            </div>
            {nodes.every((n) => n.type === "frame") && (
              <div
                className="layout-options"
                role="group"
                aria-label="自动布局"
                style={{ marginBottom: 6 }}
              >
                {(["free", "row", "column", "grid"] as const).map(
                  (layout, i) => (
                    <button
                      className={
                        actions.common((n) => n.style.layout) === layout
                          ? "active"
                          : ""
                      }
                      aria-pressed={
                        actions.common((n) => n.style.layout) === layout
                      }
                      key={layout}
                      disabled={state.layoutDisabled}
                      title={
                        ["自由定位", "水平排列", "垂直排列", "网格布局"][i]
                      }
                      data-tip={
                        [
                          "自由定位",
                          "水平自动布局",
                          "垂直自动布局",
                          "网格布局",
                        ][i]
                      }
                      data-tip-kbd={i === 2 ? "⇧A" : undefined}
                      data-tip-desc={
                        [
                          "子图层使用坐标与约束自由定位",
                          "按水平行依次排布子图层并控制间距",
                          "按垂直列依次排布子图层并控制间距",
                          "按列数或最小列宽自动网格排布",
                        ][i]
                      }
                      data-tip-side="top"
                      aria-label={
                        ["自由定位", "水平排列", "垂直排列", "网格布局"][i]
                      }
                      onClick={() => actions.setLayout(layout)}
                    >
                      {
                        [
                          <FreeLayout size={15} />,
                          <RowFlow size={15} />,
                          <ColumnFlow size={15} />,
                          <Grid2X2 size={15} />,
                        ][i]
                      }
                    </button>
                  ),
                )}
              </div>
            )}
            <div className="property-grid">
              {numeric("width", "宽度")}
              {numeric("height", "高度")}
              {state.showSizing && sizing("width")}
              {state.showSizing && sizing("height")}
              {state.fixedGrid && (
                <>
                  {numeric("columnSpan", "跨列数", false)}
                  {numeric("rowSpan", "跨行数", false)}
                  <label className="grid-row-mode grid-cell-mode">
                    单元格
                    <select
                      aria-label="单元格位置"
                      disabled={actions.protectedGeometry("gridCell")}
                      value={
                        actions.common((n) =>
                          n.style.gridCell ? "explicit" : "auto",
                        ) ?? ""
                      }
                      onChange={actions.changeGridCellMode}
                    >
                      <option value="" hidden>
                        多值
                      </option>
                      <option value="auto">自动排列</option>
                      <option value="explicit">指定行列</option>
                    </select>
                  </label>
                  {nodes.every((n) => n.style.gridCell) &&
                    (["row", "column"] as const).map((key) => (
                      <Field
                        key={state.scope + key}
                        label={key === "row" ? "起始行" : "起始列"}
                        hint={key === "column" ? state.gridSummary : undefined}
                        validate={(raw) =>
                          actions.validateGridPosition(key, raw)
                        }
                        numeric
                        disabled={actions.protectedGeometry("gridCell")}
                        value={actions.common((n) => n.style.gridCell![key])}
                        onCommit={(v) => actions.setGridLine(key, v)}
                      />
                    ))}
                  {state.gridSummary && (
                    <div
                      role="status"
                      className="flow-caption"
                      style={{ gridColumn: "1 / -1" }}
                    >
                      {state.gridSummary}{" "}
                      <button
                        type="button"
                        disabled={
                          actions.protectedGeometry("gridCell") ||
                          actions.protectedGeometry("columnSpan")
                        }
                        data-tip="采用当前值"
                        data-tip-desc="以当前网格的有效位置和跨列数替换原设置"
                        onClick={actions.toggleGridSpan}
                      >
                        采用当前值
                      </button>
                    </div>
                  )}
                </>
              )}
              {state.inGrid &&
                !state.fixedGrid &&
                numeric("rowSpan", "跨行数", false)}
            </div>
            {nodes.every((n) => n.type === "frame") && (
              <div className="layout-check-row">
                <label className="compact-check">
                  <input
                    type="checkbox"
                    disabled={
                      state.anyLocked ||
                      nodes.some((n) => !!instanceOwner(e.doc, n.id))
                    }
                    checked={nodes.every((n) => n.style.clipContent)}
                    ref={mixedCheckbox(
                      nodes.some((n) => n.style.clipContent) &&
                        !nodes.every((n) => n.style.clipContent),
                    )}
                    onChange={actions.setClipContent}
                  />
                  裁剪内容
                </label>
                {nodes.every((n) => !n.parentId) && (
                  <label
                    className="compact-check"
                    title="导出页面的画板宽度跟随浏览器"
                  >
                    <input
                      type="checkbox"
                      disabled={state.anyLocked}
                      aria-label="跟随视口宽度"
                      checked={nodes.every((n) => n.style.viewportWidth)}
                      ref={mixedCheckbox(
                        actions.common((n) => !!n.style.viewportWidth) ===
                          undefined,
                      )}
                      onChange={actions.setViewportWidth}
                    />
                    跟随视口宽度
                  </label>
                )}
              </div>
            )}
            {nodes.every(
              (n) =>
                n.parentId &&
                (actions.parentOf(n)?.style.layout === "free" ||
                  n.style.absolutePosition),
            ) && (
              <div className="constraints-block">
                <div className="subsection-label">约束</div>
                <div className="constraints-row">
                  {(() => {
                    const cx = actions.common(
                      (n) => n.style.constraintX ?? "start",
                    );
                    const cy = actions.common(
                      (n) => n.style.constraintY ?? "start",
                    );
                    const locked =
                      state.previewBlocked ||
                      nodes.some(
                        (n) =>
                          isLocked(e.doc, n.id) ||
                          instanceAncestor(e.doc, n.id),
                      );
                    const on = "var(--inspector-action)",
                      off = "var(--border-strong)";
                    const clickPin = (
                      axis: "constraintX" | "constraintY",
                      target: "start" | "end" | "center",
                      shift: boolean,
                    ) =>
                      actions.pinConstraint(
                        locked,
                        cx,
                        cy,
                        axis,
                        target,
                        shift,
                      );
                    const pin = (
                      axis: "constraintX" | "constraintY",
                      target: "start" | "end" | "center",
                      label: string,
                      x: number,
                      y: number,
                      width: number,
                      height: number,
                    ) => {
                      const value = axis === "constraintX" ? cx : cy;
                      const active =
                        value === target ||
                        (target === "center"
                          ? value === "scale"
                          : value === "stretch");
                      const horizontal = axis === "constraintX";
                      const half = target === "center" ? 3.5 : 5;
                      return (
                        <g
                          className="pin-hit"
                          data-tip={label}
                          data-tip-desc={
                            target === "center"
                              ? undefined
                              : "按住 Shift 再选对边可设为拉伸"
                          }
                          aria-pressed={value === undefined ? "mixed" : active}
                          {...{
                            role: "button",
                            tabIndex: locked ? undefined : 0,
                            onMouseDown: locked ? preventDefault : undefined,
                            "aria-label": label,
                            "aria-disabled": locked,
                            onClick: (ev: React.MouseEvent) =>
                              activatePin(ev, (shift) =>
                                clickPin(axis, target, shift),
                              ),
                            onKeyDown: (ev: React.KeyboardEvent) =>
                              activatePin(ev, (shift) =>
                                clickPin(axis, target, shift),
                              ),
                          }}
                        >
                          <rect
                            fill="transparent"
                            x={x - width / 2}
                            y={y - height / 2}
                            width={width}
                            height={height}
                          />
                          <line
                            pointerEvents="none"
                            x1={horizontal ? x - half : x}
                            y1={horizontal ? y : y - half}
                            x2={horizontal ? x + half : x}
                            y2={horizontal ? y : y + half}
                            stroke={active ? on : off}
                            strokeLinecap="round"
                            strokeWidth={active ? 2.5 : 1.5}
                          />
                        </g>
                      );
                    };
                    return (
                      <svg
                        className="constraint-diagram constraints-diagram"
                        width="48"
                        height="48"
                        viewBox="0 0 48 48"
                        role="group"
                        aria-label="点击边缘切换约束（Shift+点击切换拉伸）"
                      >
                        <rect
                          x="1"
                          y="1"
                          width="46"
                          height="46"
                          rx="4"
                          fill="var(--bg-input)"
                          stroke="var(--border-subtle)"
                        />
                        <rect
                          x="16"
                          y="16"
                          width="16"
                          height="16"
                          rx="2"
                          fill="var(--bg-panel)"
                          stroke="var(--border-strong)"
                        />
                        {pin("constraintX", "start", "左侧约束", 8, 24, 16, 20)}
                        {pin("constraintX", "end", "右侧约束", 40, 24, 16, 20)}
                        {pin(
                          "constraintX",
                          "center",
                          "水平居中约束",
                          24,
                          20,
                          16,
                          8,
                        )}
                        {pin("constraintY", "start", "顶部约束", 24, 8, 16, 16)}
                        {pin("constraintY", "end", "底部约束", 24, 40, 16, 16)}
                        {pin(
                          "constraintY",
                          "center",
                          "垂直居中约束",
                          24,
                          28,
                          16,
                          8,
                        )}
                      </svg>
                    );
                  })()}
                  <div className="constraints-selects">
                    {(["constraintX", "constraintY"] as const).map((key, i) => (
                      <select
                        key={key}
                        aria-label={i ? "垂直约束" : "水平约束"}
                        title={i ? "垂直约束" : "水平约束"}
                        value={
                          actions.common((n) => n.style[key] ?? "start") ?? ""
                        }
                        disabled={
                          state.previewBlocked ||
                          nodes.some(
                            (n) =>
                              isLocked(e.doc, n.id) ||
                              instanceAncestor(e.doc, n.id),
                          )
                        }
                        onChange={(ev) => actions.changeConstraint(key, i, ev)}
                      >
                        <option hidden value="">
                          多值
                        </option>
                        {(
                          [
                            "start",
                            "center",
                            "end",
                            "stretch",
                            "scale",
                          ] as const
                        ).map((v, j) => (
                          <option key={v} value={v}>
                            {
                              (i
                                ? [
                                    "顶部",
                                    "垂直居中",
                                    "底部",
                                    "上下拉伸",
                                    "按高度缩放",
                                  ]
                                : [
                                    "左侧",
                                    "水平居中",
                                    "右侧",
                                    "左右拉伸",
                                    "按宽度缩放",
                                  ])[j]
                            }
                          </option>
                        ))}
                      </select>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {nodes.every((n) => n.type === "frame") && (
              <>
                {nodes.every((n) => n.style.layout !== "free") && (
                  <div className="flow-settings">
                    <div className="flow-placement">
                      <div
                        className="flow-anchor"
                        role="group"
                        aria-label="容器内对齐"
                      >
                        {(["start", "center", "end"] as const).flatMap(
                          (alignY, row) =>
                            (["start", "center", "end"] as const).map(
                              (alignX, col) => {
                                const label =
                                  ["上", "中", "下"][row] +
                                  ["左", "中", "右"][col] +
                                  "对齐";
                                return (
                                  <button
                                    key={alignX + alignY}
                                    title={label}
                                    aria-label={label}
                                    data-tip={label}
                                    aria-pressed={nodes.every(
                                      (n) =>
                                        (n.style.alignX ?? "start") ===
                                          alignX &&
                                        (n.style.alignY ?? "start") === alignY,
                                    )}
                                    disabled={state.layoutDisabled}
                                    onClick={() =>
                                      actions.alignContent(alignX, alignY)
                                    }
                                  >
                                    <i />
                                  </button>
                                );
                              },
                            ),
                        )}
                      </div>
                      <div className="flow-spacing">
                        {!state.hasRowGap && (
                          <span className="flow-caption">
                            {state.distributed ? "最小间距" : "图层间距"}
                          </span>
                        )}
                        <div className="flow-control-row">
                          {numeric(
                            "gap",
                            "间距",
                            true,
                            state.hasRowGap
                              ? state.distributed
                                ? "最小"
                                : "列距"
                              : undefined,
                          )}
                          {nodes.every(
                            (n) =>
                              n.style.layout === "row" ||
                              n.style.layout === "column",
                          ) && (
                            <button
                              type="button"
                              className={`icon-btn icon-btn-sm ${nodes.every((n) => n.style.justifyContent === "space-between") ? "active" : ""}`}
                              aria-label="两端对齐间距 (Space between)"
                              aria-pressed={nodes.every(
                                (n) =>
                                  n.style.justifyContent === "space-between",
                              )}
                              data-tip="主轴两端对齐 (Auto / Space between)"
                              data-tip-desc="在容器主轴方向自动均分子图层间距"
                              data-tip-side="left"
                              disabled={state.layoutDisabled}
                              onClick={actions.toggleSpaceBetween}
                            >
                              {nodes.every(
                                (n) => n.style.layout === "column",
                              ) ? (
                                <SpaceY size={14} />
                              ) : (
                                <SpaceX size={14} />
                              )}
                            </button>
                          )}
                          {nodes.every((n) => n.style.layout === "row") && (
                            <button
                              type="button"
                              title="自动换行"
                              aria-label="自动换行"
                              data-tip="自动换行"
                              data-tip-desc="水平排列超出容器宽度时自动折行显示"
                              data-tip-side="top"
                              aria-pressed={nodes.every((n) => n.style.wrap)}
                              className={`icon-btn icon-btn-sm ${nodes.every((n) => n.style.wrap) ? "active" : ""}`}
                              disabled={state.layoutDisabled}
                              onClick={actions.toggleWrap}
                            >
                              <WrapText size={15} />
                            </button>
                          )}
                        </div>
                        {state.hasRowGap &&
                          numeric("rowGap", "行间距", true, "行距")}
                      </div>
                    </div>
                    <div
                      className="flow-control-row flow-padding"
                      role="group"
                      aria-label="容器内边距"
                    >
                      {state.showInsets ? (
                        <div className="flow-insets">
                          {paddingEdges.map(([edge, label]) => (
                            <Field
                              key={state.scope + edge}
                              numeric
                              label={label}
                              value={actions.common(
                                (n) => paddingSides(n.style)[edge],
                              )}
                              disabled={state.layoutDisabled}
                              onCommit={(value) =>
                                actions.setPaddingSide(edge, value)
                              }
                            />
                          ))}
                        </div>
                      ) : (
                        numeric("padding", "内边距", true, "内边距")
                      )}
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        aria-label="独立内边距"
                        data-tip={
                          state.showInsets
                            ? "收起四边内边距"
                            : "分别设置四边内边距"
                        }
                        data-tip-desc={
                          state.showInsets
                            ? "收起后保留四边数值，输入统一值时才覆盖"
                            : "分别调整左、上、右、下内边距"
                        }
                        data-tip-side="left"
                        aria-pressed={
                          state.showInsets &&
                          state.hasInsets &&
                          !state.allInsets
                            ? "mixed"
                            : state.showInsets
                        }
                        disabled={state.layoutDisabled}
                        aria-expanded={state.showInsets}
                        onClick={() => actions.setInsetsOpen(!state.showInsets)}
                      >
                        <PaddingSides size={14} />
                      </button>
                    </div>
                    {nodes.every((n) => n.style.layout === "grid") && (
                      <div className="flow-grid-options">
                        {nodes.every((n) => !instanceOwner(e.doc, n.id)) && (
                          <StyleBinding editor={e} kind="grid" />
                        )}
                        {!nodes.some(
                          (n) => n.style.gridTracks && !n.style.minColumnWidth,
                        ) && numeric("columns", "列数", false, "列数")}
                        {nodes.length === 1 && !node.style.minColumnWidth && (
                          <GridTracks
                            key={state.scope}
                            previewBlocked={state.previewBlocked}
                            style={node.style}
                            disabled={actions.protectedGeometry("gridTracks")}
                            commit={actions.changeGridStyle}
                          />
                        )}
                        <label className="grid-row-mode">
                          网格行高
                          <select
                            aria-label="网格行高模式"
                            value={
                              actions.common((n) =>
                                n.style.gridRowHeight ? "fixed" : "auto",
                              ) ?? ""
                            }
                            disabled={actions.protectedGeometry(
                              "gridRowHeight",
                            )}
                            onChange={actions.changeGridRowHeight}
                          >
                            <option value="" disabled>
                              多值
                            </option>
                            <option value="auto">适应内容</option>
                            <option value="fixed">固定</option>
                          </select>
                        </label>
                        {nodes.every(
                          (n) => n.style.gridRowHeight !== undefined,
                        ) && numeric("gridRowHeight", "每行高度", false)}
                        {numeric(
                          "minColumnWidth",
                          "自适应最小列宽",
                          false,
                          "最小列宽",
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            <div className="layout-advanced-pair">
              <SizeLimits
                editor={e}
                nodes={nodes}
                disabled={
                  state.previewBlocked ||
                  nodes.some(
                    (n) =>
                      isLocked(e.doc, n.id) || !!instanceAncestor(e.doc, n.id),
                  )
                }
              />
              {nodes.every((n) => n.type === "frame") &&
                nodes.every(
                  (n) =>
                    JSON.stringify(editableRules(n.style)) ===
                    JSON.stringify(editableRules(node.style)),
                ) && (
                  <LayoutBreakpoints
                    key={state.scope}
                    activeMaxWidth={
                      nodes.length === 1
                        ? layoutRuleAt(
                            node.style,
                            state.bounds.get(node.id)?.width ??
                              node.style.width,
                          )?.maxWidth
                        : undefined
                    }
                    previewBlocked={state.previewBlocked}
                    grid={
                      node.style.layout === "grid" && !node.style.minColumnWidth
                    }
                    appearanceOnly={nodes.some(
                      (n) =>
                        n.style.layout === "free" ||
                        n.style.widthMode === "hug",
                    )}
                    baseFill={node.style.fill}
                    rules={editableRules(node.style)}
                    disabled={actions.protectedGeometry("layoutBreakpoints")}
                    commit={actions.saveResponsiveRules}
                  />
                )}
            </div>
          </section>
          <section data-inspector-area="appearance">
            <div className="section-title">
              <span>外观</span>
              <div className="section-actions">
                <select
                  className="header-ghost-select"
                  aria-label="混合模式"
                  title="混合模式"
                  disabled={state.anyLocked}
                  value={
                    actions.common(
                      (n) => n.style.blendMode ?? "pass-through",
                    ) ?? ""
                  }
                  onChange={actions.changeBlendMode}
                >
                  <option value="" hidden>
                    多值
                  </option>
                  {blendModes.map((mode) => (
                    <option key={mode} value={mode}>
                      {BLEND_MODE_LABELS[mode]}
                    </option>
                  ))}
                </select>
                {nodes.length === 1 &&
                  node.type !== "ellipse" &&
                  node.type !== "text" && (
                    <button
                      className="corner-toggle icon-btn icon-btn-sm"
                      disabled={state.anyLocked}
                      title="独立圆角"
                      aria-label="独立圆角"
                      data-tip={
                        state.showCorners ? "收起独立圆角" : "分别设置四角圆角"
                      }
                      data-tip-desc="收起后保留四角数值，输入统一值时才覆盖"
                      data-tip-side="left"
                      aria-pressed={state.showCorners}
                      aria-expanded={state.showCorners}
                      onClick={() => actions.setCornersOpen(!state.showCorners)}
                    >
                      <Corners size={14} />
                    </button>
                  )}
              </div>
            </div>
            <div className="property-grid">
              {numeric("opacity", "不透明度")}
              {!state.showCorners &&
                nodes.every((n) => n.type !== "ellipse" && n.type !== "text") &&
                numeric("radius", "圆角")}
            </div>
            {nodes.length === 1 &&
              node.type !== "ellipse" &&
              node.type !== "text" &&
              state.showCorners && (
                <div className="property-grid">
                  {(["tl", "tr", "bl", "br"] as const).map((key, index) => (
                    <Field
                      key={state.scope + key}
                      numeric
                      disabled={state.anyLocked}
                      label={
                        ["左上圆角", "右上圆角", "左下圆角", "右下圆角"][index]
                      }
                      value={radiusCorners(node.style)[key]}
                      onCommit={(v) => actions.setRadiusCorner(key, v)}
                    />
                  ))}
                </div>
              )}
            {state.supportsCurves && (
              <CornerCurvePicker
                value={state.curve}
                disabled={state.anyLocked}
                empty={state.emptyCorners}
                onChange={actions.changeCornerCurve}
              />
            )}
            {state.supportsCurves && state.curve === "custom" && (
              <label
                style={{
                  display: "grid",
                  gridTemplateColumns: "56px minmax(0, 1fr) 34px",
                  alignItems: "center",
                  gap: 6,
                  marginTop: 6,
                  fontSize: 11,
                  color: "var(--text-secondary)",
                }}
              >
                <span>圆角平滑</span>
                <input
                  type="range"
                  aria-label="圆角平滑"
                  disabled={state.anyLocked}
                  min={0}
                  max={100}
                  step={1}
                  style={{ width: "100%", minWidth: 0, margin: 0 }}
                  value={Math.round((state.smoothing ?? 0) * 100)}
                  aria-valuetext={state.smoothingText}
                  {...state.smoothingGesture.events}
                  onChange={actions.previewSmoothing}
                />
                <span
                  style={{
                    textAlign: "right",
                    fontVariantNumeric: "tabular-nums",
                    color: "var(--text-muted)",
                  }}
                >
                  {state.smoothingText}
                </span>
              </label>
            )}
          </section>
          {state.text && (
            <section data-inspector-area="typography fonts">
              <div className="section-title">
                <span>文字</span>
                <div className="section-actions">
                  <StyleBinding editor={e} kind="text" placement="header" />
                  {nodes.length === 1 && node.type === "text" && (
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      aria-label="文字转轮廓"
                      title="文字转轮廓 ⇧⌘O"
                      data-tip="文字转轮廓"
                      data-tip-kbd="⇧⌘O"
                      data-tip-desc="将当前文字转为可编辑矢量路径（支持系统字体与嵌入字体）"
                      data-tip-side="left"
                      disabled={!actions.allowed("outlineText")}
                      onClick={actions.outlineText}
                    >
                      <OutlinePath size={14} />
                    </button>
                  )}
                  <button
                    ref={refs.typeBtnRef}
                    type="button"
                    className={`icon-btn icon-btn-sm ${state.typeDetailsOpen ? "active" : ""}`}
                    aria-label="更多文字样式设置"
                    aria-expanded={state.typeOpen}
                    data-tip="文字详情 (Type details)"
                    data-tip-desc="斜体、装饰线、大小写、垂直对齐、溢出截断与文本框缩放"
                    data-tip-side="left"
                    disabled={!tabActive || state.anyLocked}
                    onClick={() => actions.setTypeDetailsOpen((v) => !v)}
                  >
                    <Ellipsis size={14} />
                  </button>
                </div>
              </div>
              <StyleBinding editor={e} kind="text" placement="body" />
              <Field
                label="字体"
                disabled={state.anyLocked}
                list="forma-font-families"
                value={actions.common(
                  (n) =>
                    e.doc.fonts?.[n.style.fontFamily ?? ""]?.name ??
                    n.style.fontFamily ??
                    "system-ui, sans-serif",
                )}
                onCommit={actions.setFontFamily}
              >
                <TokenBinding
                  editor={e}
                  property="fontFamily"
                  disabled={state.anyLocked}
                />
              </Field>
              <fieldset
                disabled={state.previewBlocked}
                style={{ display: "contents" }}
              >
                <FontAssets editor={e} nodes={nodes} />
              </fieldset>
              <datalist id="forma-font-families">
                <option value="Inter, -apple-system, sans-serif" />
                <option value="system-ui, -apple-system, PingFang SC, sans-serif" />
                <option value="SF Pro Display, -apple-system, sans-serif" />
                <option value="Georgia, serif" />
                <option value="JetBrains Mono, ui-monospace, monospace" />
              </datalist>
              <div className="property-grid">
                {numeric("fontWeight", "字重")}
                {numeric("fontSize", "字号")}
                {numeric("lineHeight", "行高")}
                {numeric("letterSpacing", "字距")}
              </div>
              <div
                className="text-alignment"
                role="group"
                aria-label="文字对齐"
              >
                {(["left", "center", "right", "justify"] as const).map(
                  (align, i) => (
                    <button
                      key={align}
                      disabled={state.anyLocked}
                      title={["左对齐", "居中", "右对齐", "两端对齐"][i]}
                      aria-label={`文字${["左对齐", "居中", "右对齐", "两端对齐"][i]}`}
                      data-tip={["左对齐", "居中", "右对齐", "两端对齐"][i]}
                      aria-pressed={
                        actions.common((n) => n.style.textAlign ?? "left") ===
                        align
                      }
                      className={
                        actions.common((n) => n.style.textAlign ?? "left") ===
                        align
                          ? "active"
                          : ""
                      }
                      onClick={() => actions.alignText(align)}
                    >
                      {
                        [
                          <AlignLeft size={14} />,
                          <AlignCenter size={14} />,
                          <AlignRight size={14} />,
                          <AlignJustify size={14} />,
                        ][i]
                      }
                    </button>
                  ),
                )}
              </div>
              <div
                className="type-inline-row"
                role="group"
                aria-label="文字样式与垂直对齐"
              >
                <button
                  type="button"
                  disabled={state.anyLocked}
                  aria-label="斜体"
                  data-tip="斜体"
                  aria-pressed={nodes.every(
                    (n) => n.style.fontStyle === "italic",
                  )}
                  onClick={actions.toggleItalic}
                >
                  <Italic size={13} />
                </button>
                <button
                  type="button"
                  disabled={state.anyLocked}
                  aria-label="下划线"
                  data-tip="下划线"
                  aria-pressed={nodes.every(
                    (n) => n.style.textDecoration === "underline",
                  )}
                  onClick={actions.toggleUnderline}
                >
                  <Underline size={13} />
                </button>
                <button
                  type="button"
                  disabled={state.anyLocked}
                  aria-label="删除线"
                  data-tip="删除线"
                  aria-pressed={nodes.every(
                    (n) => n.style.textDecoration === "line-through",
                  )}
                  onClick={actions.toggleStrike}
                >
                  <Strikethrough size={13} />
                </button>
                <button
                  type="button"
                  disabled={state.anyLocked}
                  aria-label="切换大小写"
                  data-tip="切换大小写 (无/大写/小写/首字母大写)"
                  aria-pressed={nodes.some(
                    (n) =>
                      !!n.style.textTransform &&
                      n.style.textTransform !== "none",
                  )}
                  onClick={actions.cycleTextCase}
                >
                  {node.style.textTransform === "uppercase"
                    ? "AA"
                    : node.style.textTransform === "lowercase"
                      ? "aa"
                      : node.style.textTransform === "capitalize"
                        ? "Aa"
                        : "A"}
                </button>
              </div>
              {state.typeOpen &&
                createPortal(
                  <div
                    ref={refs.typePopoverRef}
                    role="dialog"
                    aria-label="文字详情"
                    className="type-details-popover"
                    onKeyDown={actions.handleTypographyKeys}
                  >
                    <div className="type-details-header">
                      <span>文字详情</span>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        autoFocus
                        aria-label="关闭文字详情"
                        data-tip="关闭文字详情"
                        onClick={actions.closeTypeDetails}
                      >
                        <X size={13} />
                      </button>
                    </div>
                    <div>
                      <div className="subsection-label">大小写转换</div>
                      <div
                        className="type-inline-row"
                        role="group"
                        aria-label="文字大小写"
                      >
                        {(
                          [
                            ["none", "原样"],
                            ["uppercase", "AA"],
                            ["lowercase", "aa"],
                            ["capitalize", "Aa"],
                          ] as const
                        ).map(([val, lbl]) => (
                          <button
                            key={val}
                            type="button"
                            aria-pressed={
                              actions.common(
                                (n) => n.style.textTransform ?? "none",
                              ) === val
                            }
                            onClick={() => actions.setTextCase(val)}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="subsection-label">垂直对齐</div>
                      <div
                        className="type-inline-row"
                        style={{ gridTemplateColumns: "repeat(3, 1fr)" }}
                        role="group"
                        aria-label="文字垂直对齐"
                      >
                        {(
                          [
                            ["top", "顶部对齐", AlignVerticalJustifyStart],
                            ["middle", "垂直居中", AlignVerticalJustifyCenter],
                            ["bottom", "底部对齐", AlignVerticalJustifyEnd],
                          ] as const
                        ).map(([val, lbl, Icon]) => (
                          <button
                            key={val}
                            type="button"
                            aria-label={lbl}
                            data-tip={lbl}
                            aria-pressed={
                              actions.common(
                                (n) => n.style.verticalAlign ?? "top",
                              ) === val
                            }
                            onClick={() => actions.setVerticalAlignment(val)}
                          >
                            <Icon size={13} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="subsection-label">文本框缩放</div>
                      <div
                        className="type-inline-row"
                        style={{ gridTemplateColumns: "repeat(3, 1fr)" }}
                        role="group"
                        aria-label="文本框缩放模式"
                      >
                        <button
                          type="button"
                          aria-pressed={nodes.every(
                            (n) =>
                              n.style.widthMode === "hug" &&
                              n.style.heightMode === "hug",
                          )}
                          disabled={state.sizingDisabled}
                          onClick={() =>
                            actions.canEditTypeDetails() &&
                            actions.setSizing({ width: "hug", height: "hug" })
                          }
                        >
                          自动宽度
                        </button>
                        <button
                          type="button"
                          aria-pressed={nodes.every(
                            (n) =>
                              (n.style.widthMode ?? "fixed") === "fixed" &&
                              n.style.heightMode === "hug",
                          )}
                          disabled={state.sizingDisabled}
                          onClick={() =>
                            actions.canEditTypeDetails() &&
                            actions.setSizing({ width: "fixed", height: "hug" })
                          }
                        >
                          自动高度
                        </button>
                        <button
                          type="button"
                          aria-pressed={nodes.every(
                            (n) =>
                              (n.style.widthMode ?? "fixed") === "fixed" &&
                              (n.style.heightMode ?? "fixed") === "fixed",
                          )}
                          disabled={state.sizingDisabled}
                          onClick={() =>
                            actions.canEditTypeDetails() &&
                            actions.setSizing({
                              width: "fixed",
                              height: "fixed",
                            })
                          }
                        >
                          固定尺寸
                        </button>
                      </div>
                    </div>
                    <Field
                      label="最大行数截断"
                      prefixText="最大行数"
                      hint="输入 1 至 100 行，0 表示不限"
                      suffix={
                        nodes.every((n) => !n.style.maxLines)
                          ? "不限"
                          : undefined
                      }
                      numeric
                      disabled={state.anyLocked}
                      value={actions.common((n) => n.style.maxLines ?? 0)}
                      onCommit={actions.changeParagraphSpacing}
                    />
                  </div>,
                  document.body,
                )}
              <details className="advanced-properties">
                <summary>高级字体设置</summary>
                {typeSettings.map(({ key, label, example }) => (
                  <Field
                    key={state.scope + key}
                    label={label}
                    disabled={state.anyLocked}
                    validate={(raw) =>
                      actions.validateFontSettings(key, example, raw)
                    }
                    multilineExample={example}
                    value={actions.common((n) => n.style[key] ?? "")}
                    onCommit={(v) => actions.setFontSettings(key, v)}
                  />
                ))}
              </details>
              <details className="advanced-properties">
                <summary>
                  文本内容
                  <TokenBinding
                    editor={e}
                    property="text"
                    disabled={state.anyLocked}
                  />
                </summary>
                <TextContent
                  key={e.selection.join(",")}
                  disabled={state.anyLocked}
                  value={actions.common((n) => n.text)}
                  commit={actions.setTextContent}
                />
              </details>
            </section>
          )}
          {nodes.length === 1 && node.style.tint && (
            <section>
              <div className="section-title">
                <span>整体着色</span>
                <button
                  type="button"
                  className="remove-property icon-btn icon-btn-sm"
                  disabled={state.anyLocked}
                  title="移除整体着色"
                  aria-label="移除整体着色"
                  data-tip="移除整体着色"
                  data-tip-side="left"
                  onClick={actions.clearTint}
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <ColorField
                label="整体着色"
                color={node.style.tint.color}
                alpha={node.style.tint.opacity}
                palette={actions.getPalette}
                disabled={state.anyLocked}
                onCancelPreview={actions.cancelTint}
                onPreview={actions.previewTint}
                onChange={actions.changeTint}
              />
            </section>
          )}
          <section data-inspector-area="paint studio">
            {nodes.length === 1 &&
            (!["text", "group", "vector"].includes(node.type) ||
              node.vector?.fillFromStyle) ? (
              <PaintStack
                previewBlocked={state.previewBlocked}
                system={e.doc.designSystem}
                layers={node.style.paints}
                disabled={state.anyLocked}
                palette={actions.getPalette}
                cancelPreview={actions.cancelPaint}
                update={actions.setPaints}
                headerActions={
                  <>
                    {state.colorProperty === "fill" && (
                      <GradientEditor editor={e} placement="header" />
                    )}
                    <StyleBinding editor={e} kind="paint" placement="header" />
                    {state.colorProperty === "fill" &&
                      node.type !== "vector" && (
                        <>
                          <ImageFillTrigger editor={e} node={node} />
                          {aiImageTrigger}
                        </>
                      )}
                  </>
                }
              />
            ) : (
              <div className="section-title">
                <span>
                  {nodes.every(
                    (n) => n.type === "vector" && !n.vector?.fillFromStyle,
                  )
                    ? "路径默认颜色"
                    : "填充"}
                </span>
                <div className="section-actions">
                  {state.colorProperty === "fill" && (
                    <GradientEditor editor={e} placement="header" />
                  )}
                  <StyleBinding editor={e} kind="paint" placement="header" />
                  {state.colorProperty === "fill" && nodes.length === 1 && (
                    <>
                      <ImageFillTrigger editor={e} node={node} />
                      {aiImageTrigger}
                    </>
                  )}
                </div>
              </div>
            )}
            <StyleBinding editor={e} kind="paint" placement="body" />
            {!nodes.every((n) => !!n.style.gradient) && colors("base", "填充")}
            {state.colorProperty === "fill" && (
              <GradientEditor editor={e} placement="body" />
            )}
            {state.colorProperty === "fill" &&
              nodes.length === 1 &&
              node.type !== "vector" && (
                <ImageInspector
                  editor={e}
                  node={node}
                  hideWhenEmpty
                  forceShowStudio={state.aiStudioOpen}
                />
              )}
          </section>
          {nodes.length === 1 && node.type === "vector" && node.vector && (
            <fieldset
              key={node.id}
              disabled={state.previewBlocked || e.hasPreview}
              style={{ display: "contents" }}
            >
              <VectorInspector key={node.id} node={node} editor={e} />
            </fieldset>
          )}
          {state.text && state.colorProperty === "fill" && (
            <section>
              <div className="section-title">文字颜色</div>
              {colors("color", "文字")}
            </section>
          )}
          {!(nodes.length === 1 && node.type === "vector") && (
            <section
              className={
                !nodes.some((n) => n.style.strokeWidth)
                  ? "is-collapsed-section"
                  : undefined
              }
            >
              <div className="section-title">
                描边
                <div className="section-actions">
                  <StyleBinding editor={e} kind="stroke" placement="header" />
                  {nodes.length === 1 &&
                    (node.type === "rectangle" || node.type === "ellipse") &&
                    actions.allowed("outlineStroke") && (
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        aria-label="轮廓化描边"
                        title="轮廓化描边 ⇧⌘O"
                        data-tip="轮廓化描边"
                        data-tip-kbd="⇧⌘O"
                        data-tip-desc="将描边转为闭合填充的可编辑矢量轮廓"
                        data-tip-side="left"
                        onClick={actions.outlineStroke}
                      >
                        <OutlinePath size={14} />
                      </button>
                    )}
                  {nodes.some((n) => n.style.strokeWidth) && (
                    <>
                      <button
                        className="icon-btn icon-btn-sm"
                        disabled={state.anyLocked}
                        aria-label={
                          nodes.every((n) => n.style.strokeVisible === false)
                            ? "显示描边"
                            : "隐藏描边"
                        }
                        data-tip={
                          nodes.every((n) => n.style.strokeVisible === false)
                            ? "显示描边"
                            : "隐藏描边"
                        }
                        data-tip-side="left"
                        onClick={actions.toggleStroke}
                      >
                        {nodes.every((n) => n.style.strokeVisible === false) ? (
                          <EyeOff size={12} />
                        ) : (
                          <Eye size={12} />
                        )}
                      </button>
                      {nodes.length === 1 && (
                        <button
                          className={`icon-btn icon-btn-sm ${state.showStrokes ? "active" : ""}`}
                          disabled={state.anyLocked}
                          aria-label="独立边描边"
                          aria-pressed={state.showStrokes}
                          aria-expanded={state.showStrokes}
                          data-tip={
                            state.showStrokes
                              ? "收起独立描边"
                              : "分别设置上右下左描边宽度"
                          }
                          data-tip-side="left"
                          data-tip-desc="收起后保留四边数值，输入统一值时才覆盖"
                          onClick={() =>
                            actions.setStrokesOpen(!state.showStrokes)
                          }
                        >
                          <StrokeSides size={12} />
                        </button>
                      )}
                      <button
                        className="remove-property icon-btn icon-btn-sm"
                        disabled={state.anyLocked}
                        title="移除描边"
                        aria-label="移除描边"
                        data-tip="移除描边"
                        data-tip-side="left"
                        onClick={actions.clearStroke}
                      >
                        <Trash2 size={12} />
                      </button>
                    </>
                  )}
                  <button
                    className="icon-btn icon-btn-sm"
                    disabled={
                      state.anyLocked ||
                      (nodes.length === 1
                        ? (node.style.strokePaints?.length ?? 0) >= 16
                        : nodes.every((n) => !!n.style.strokeWidth))
                    }
                    title={
                      nodes.length === 1 && node.style.strokeWidth
                        ? "添加描边层"
                        : "添加描边"
                    }
                    aria-label={
                      nodes.length === 1 && node.style.strokeWidth
                        ? "添加描边层"
                        : "添加描边"
                    }
                    data-tip={
                      nodes.length === 1 && node.style.strokeWidth
                        ? "添加描边层"
                        : "添加描边"
                    }
                    data-tip-side="left"
                    onClick={actions.toggleStrokeWidth}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
              <StyleBinding editor={e} kind="stroke" placement="body" />
              {nodes.some((n) => n.style.strokeWidth) && (
                <>
                  {nodes.length === 1 && node.style.strokePaints?.length ? (
                    <PaintStack
                      previewBlocked={state.previewBlocked}
                      kind="stroke"
                      hideHeader
                      system={e.doc.designSystem}
                      layers={node.style.strokePaints}
                      disabled={state.anyLocked}
                      palette={actions.getPalette}
                      cancelPreview={actions.cancelStroke}
                      update={actions.setStrokePaints}
                    />
                  ) : (
                    colors("stroke", "描边")
                  )}
                  <div className="property-grid">
                    {numeric("strokeWidth", "粗细")}
                    <select
                      aria-label="描边线型"
                      disabled={state.anyLocked}
                      value={
                        actions.common((n) => n.style.strokeStyle ?? "solid") ??
                        ""
                      }
                      onChange={actions.setStrokeStyle}
                    >
                      <option value="" hidden>
                        多值
                      </option>
                      <option value="solid">实线</option>
                      <option value="dashed">虚线</option>
                      <option value="dotted">点线</option>
                      <option value="double">双线</option>
                    </select>
                  </div>
                  {state.showStrokes && (
                    <div className="property-grid" style={{ marginTop: 6 }}>
                      {(["top", "right", "bottom", "left"] as const).map(
                        (edge, idx) => (
                          <Field
                            key={state.scope + edge}
                            numeric
                            disabled={state.anyLocked}
                            prefixText={["上", "右", "下", "左"][idx]}
                            label={
                              ["上描边", "右描边", "下描边", "左描边"][idx]
                            }
                            value={
                              node.style.strokeSides?.[edge] ??
                              node.style.strokeWidth ??
                              0
                            }
                            onCommit={(v) => actions.setEdgeWidth(edge, v)}
                          />
                        ),
                      )}
                    </div>
                  )}
                  {(nodes.some((n) => n.style.strokeStyle === "dashed") ||
                    nodes.some((n) => !!n.style.strokeDash)) && (
                    <div style={{ marginBlock: 6 }}>
                      <Field
                        label="虚线样式"
                        prefixText="虚线"
                        disabled={state.anyLocked}
                        value={actions.common((n) => n.style.strokeDash ?? "")}
                        onCommit={actions.setDash}
                      />
                    </div>
                  )}
                  <div
                    className="stroke-placement"
                    role="group"
                    aria-label="描边位置"
                  >
                    {(["inside", "center", "outside"] as const).map(
                      (place, i) => {
                        const label = ["内描边", "居中描边", "外描边"][i];
                        return (
                          <button
                            key={place}
                            disabled={state.anyLocked}
                            aria-label={label}
                            data-tip={label}
                            title={label}
                            aria-pressed={nodes.every(
                              (n) =>
                                (n.style.strokeAlign ?? "inside") === place,
                            )}
                            onClick={() => actions.alignStroke(place)}
                          >
                            <svg
                              data-ui-icon={`strokeAlign-${place}`}
                              width="16"
                              height="16"
                              viewBox="0 0 18 18"
                              aria-hidden="true"
                            >
                              <rect
                                x="4.5"
                                y="4.5"
                                width="9"
                                height="9"
                                fill="none"
                                stroke="currentColor"
                                opacity="0.5"
                                strokeWidth="1"
                              />
                              <rect
                                x={6 - i * 1.5}
                                y={6 - i * 1.5}
                                width={6 + i * 3}
                                height={6 + i * 3}
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                              />
                            </svg>
                          </button>
                        );
                      },
                    )}
                  </div>
                </>
              )}
            </section>
          )}
          <section data-inspector-area="effects">
            <div className="section-title">
              <span>效果</span>
              <div className="section-actions">
                <StyleBinding editor={e} kind="effect" placement="header" />
                <button
                  className="icon-btn icon-btn-sm"
                  title="添加投影"
                  aria-label="添加投影"
                  data-tip="添加投影效果"
                  data-tip-desc={`新增一层可自定义偏移与模糊度的投影（最多 ${maxShadows} 层）`}
                  data-tip-side="left"
                  disabled={
                    state.anyLocked ||
                    nodes.some(
                      (n) => (n.style.shadows?.length ?? 0) >= maxShadows,
                    )
                  }
                  onClick={actions.addShadow}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
            <StyleBinding editor={e} kind="effect" placement="body" />
            {state.glass && (
              <LiquidGlassControls key={state.scope} model={state.glass} />
            )}
            {node.style.shadows
              ?.slice(0, state.sharedShadowCount)
              .map((shadow, index) => (
                <details
                  className="effect-detail"
                  key={index}
                  style={
                    shadow.visible === false ? { opacity: 0.55 } : undefined
                  }
                >
                  <summary>
                    <span>
                      {actions.common((n) => n.style.shadows![index].inset) ===
                      undefined
                        ? "混合阴影"
                        : shadow.inset
                          ? "内阴影"
                          : "投影"}
                    </span>
                    <small>
                      {actions.common((n) =>
                        [
                          n.style.shadows![index].x,
                          n.style.shadows![index].y,
                          n.style.shadows![index].blur,
                        ].join(", "),
                      ) ?? "多值"}
                    </small>
                    <button
                      className="icon-btn icon-btn-sm"
                      disabled={state.anyLocked}
                      aria-label={
                        shadow.visible === false
                          ? `显示阴影 ${index + 1}`
                          : `隐藏阴影 ${index + 1}`
                      }
                      data-tip={
                        shadow.visible === false ? "显示效果" : "隐藏效果"
                      }
                      data-tip-side="top"
                      onClick={cancelAndRun(() =>
                        actions.changeShadow(index, {
                          visible: shadow.visible === false,
                        }),
                      )}
                    >
                      {shadow.visible === false ? (
                        <EyeOff size={12} />
                      ) : (
                        <Eye size={12} />
                      )}
                    </button>
                    {([-1, 1] as const).map((step) => {
                      const label = step === -1 ? "上移阴影" : "下移阴影";
                      const Icon = step === -1 ? ChevronUp : ChevronDown;
                      return (
                        <button
                          key={step}
                          className="icon-btn icon-btn-sm"
                          aria-label={`${label} ${index + 1}`}
                          data-tip={label}
                          data-tip-side="top"
                          disabled={
                            state.anyLocked ||
                            index + step < 0 ||
                            index + step >= state.sharedShadowCount
                          }
                          onClick={cancelAndRun(() =>
                            actions.moveShadow(index, index + step),
                          )}
                        >
                          <Icon size={13} />
                        </button>
                      );
                    })}
                    <button
                      className="icon-btn icon-btn-sm"
                      disabled={state.anyLocked}
                      aria-label={`删除阴影 ${index + 1}`}
                      data-tip="删除效果"
                      title="删除效果"
                      onClick={(ev) => actions.deleteShadow(index, ev)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </summary>
                  <div className="property-grid">
                    {(
                      [
                        ["x", "X"],
                        ["y", "Y"],
                        ["blur", "模糊"],
                        ["spread", "扩散"],
                      ] as const
                    ).map(([key, short]) => (
                      <Field
                        key={key}
                        prefixText={short}
                        label={`阴影 ${index + 1} ${short}`}
                        numeric
                        disabled={state.anyLocked}
                        value={actions.common(
                          (n) => n.style.shadows![index][key],
                        )}
                        onCommit={(v) => actions.editShadowValue(index, key, v)}
                      />
                    ))}
                  </div>
                  <ColorField
                    label={`阴影 ${index + 1}`}
                    color={shadow.color}
                    alpha={shadow.opacity}
                    disabled={state.anyLocked}
                    palette={actions.getPalette}
                    mixedColor={
                      actions.common((n) => n.style.shadows![index].color) ===
                      undefined
                    }
                    mixedAlpha={
                      actions.common((n) => n.style.shadows![index].opacity) ===
                      undefined
                    }
                    onCancelPreview={() => actions.cancelShadow(index)}
                    onPreview={(color, opacity, channel) =>
                      actions.changeShadow(
                        index,
                        channel === "alpha" ? { opacity } : { color },
                        true,
                      )
                    }
                    onChange={(color, opacity, channel) =>
                      actions.changeShadow(index, {
                        ...(channel !== "alpha" && { color }),
                        ...(channel !== "color" && { opacity }),
                      })
                    }
                  />
                  <label className="compact-check">
                    <input
                      type="checkbox"
                      disabled={state.anyLocked}
                      checked={shadow.inset}
                      ref={mixedCheckbox(
                        actions.common((n) => n.style.shadows![index].inset) ===
                          undefined,
                      )}
                      onChange={(ev) =>
                        actions.changeShadow(index, {
                          inset: ev.target.checked,
                        })
                      }
                    />
                    内阴影
                  </label>
                </details>
              ))}
            <details
              className="advanced-properties"
              open={state.blurOpen}
              onToggle={onDetailsToggle(actions.setBlurOpen)}
            >
              <summary>模糊</summary>
              <div className="property-grid" style={{ alignItems: "center" }}>
                <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {numeric("blur", "图层模糊")}
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    disabled={state.anyLocked}
                    aria-label="切换图层模糊可见性"
                    data-tip={
                      nodes.every((n) => n.style.blurVisible === false)
                        ? "启用图层模糊"
                        : "暂时隐藏图层模糊"
                    }
                    onClick={actions.toggleBlur}
                  >
                    {nodes.every((n) => n.style.blurVisible === false) ? (
                      <EyeOff size={12} />
                    ) : (
                      <Eye size={12} />
                    )}
                  </button>
                </div>
                <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {numeric("backdropBlur", "背景模糊")}
                  </div>
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    disabled={state.anyLocked}
                    aria-label="切换背景模糊可见性"
                    data-tip={
                      nodes.every((n) => n.style.backdropBlurVisible === false)
                        ? "启用背景模糊"
                        : "暂时隐藏背景模糊"
                    }
                    onClick={actions.toggleBackdropBlur}
                  >
                    {nodes.every(
                      (n) => n.style.backdropBlurVisible === false,
                    ) ? (
                      <EyeOff size={12} />
                    ) : (
                      <Eye size={12} />
                    )}
                  </button>
                </div>
              </div>
            </details>
          </section>
          {nodes.length === 1 &&
            (node.type === "frame" || node.type === "section") && (
              <LayoutGuidesInspector
                previewBlocked={state.previewBlocked}
                node={node}
                locked={state.anyLocked}
                onChange={actions.setLayoutGuides}
              />
            )}
          <ModeSelectors editor={e} />
          <SelectionColors editor={e} />
          {nodes.length === 1 && (
            <ExportPanel
              previewBlocked={state.previewBlocked}
              document={e.committed}
              node={node}
              onUpdateSettings={actions.setExportSettings}
              onOpenBatchExport={actions.onOpenBatchExport}
            />
          )}
          <section>
            <details
              className="advanced-properties"
              open={state.moreOpen}
              onToggle={onDetailsToggle(actions.setMoreOpen)}
            >
              <summary>更多属性</summary>
              {state.moreOpen && (
                <>
                  <label className="mode-row">
                    父容器
                    <select
                      aria-label="父容器"
                      disabled={state.anyLocked || Boolean(state.parentHint)}
                      data-tip={state.parentHint && "父容器"}
                      data-tip-desc={state.parentHint}
                      value={state.currentParent}
                      onChange={actions.reparentLayers}
                    >
                      <option value="__mixed__" hidden disabled>
                        多值
                      </option>
                      <option value="">页面根层</option>
                      {e.doc.nodes
                        .filter(
                          (n) =>
                            n.id === state.currentParent ||
                            (isContainer(n) &&
                              !isLocked(e.doc, n.id) &&
                              !instanceOwner(e.doc, n.id) &&
                              !state.blocked.has(n.id) &&
                              nodes.every(
                                (child) => !parentTypeError(child, n),
                              ) &&
                              (!n.componentSet ||
                                nodes.every((child) =>
                                  canIncludeSetDrawing(e.doc, child.id, n.id),
                                ))),
                        )
                        .map((n) => (
                          <option value={n.id} key={n.id}>
                            {n.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <div className="mode-row">
                    <span>可见性</span>
                    <TokenBinding
                      editor={e}
                      property="visible"
                      disabled={state.anyLocked}
                    />
                  </div>
                  <button
                    className="danger wide"
                    disabled={!actions.allowed("delete")}
                    title={
                      nodes.some((n) => instanceAncestor(e.doc, n.id))
                        ? "组件内部图层需先分离实例"
                        : undefined
                    }
                    onClick={actions.deleteSelection}
                  >
                    删除所选图层
                  </button>
                </>
              )}
            </details>
          </section>
        </>
      )}
    </>
  );
}
function TextContent(props: TextContentProps) {
  const { changeText, handleTextKey, finishText, disabled, value, draft } =
    useTextContent(props);

  return (
    <textarea
      disabled={disabled}
      aria-label="文本内容"
      value={draft}
      placeholder={value === undefined ? "多值" : ""}
      onKeyDown={handleTextKey}
      data-tip="文本内容"
      data-tip-desc="回车换行，⌘ / Ctrl + 回车提交，Esc 取消"
      onChange={changeText}
      onBlur={finishText}
    />
  );
}

import { usePaintStack, type PaintStackProps } from "./usePaintStack";
import { createPortal } from "react-dom";
import { useState } from "react";
import {
  Eye,
  EyeOff,
  Minus,
  Plus,
  SlidersHorizontal,
  ChevronUp,
  ChevronDown,
  X,
} from "./icons";
import { useInspectorPopup } from "./useInspectorPopup";
import { BLEND_MODE_LABELS } from "./blend-modes";
import { blendModes } from "../domain/node";

import { ColorField } from "./ColorField";
import {
  GradientControls,
  GradientField,
  gradientLabels,
} from "./GradientEditor";
export function PaintStack(props: PaintStackProps) {
  const model = usePaintStack(props);
  const { root, layers, hideHeader, disabled, headerActions, label, addLayer } =
    model;
  const addName = props.addBase ? "添加填充" : "添加" + label + "层";
  return (
    <div className="stack-editor" ref={root}>
      {!hideHeader && (
        <div className="section-title">
          <span>{label}</span>
          <div className="section-actions">
            {headerActions}
            <button
              className="icon-btn icon-btn-sm"
              title={addName}
              aria-label={addName}
              data-stack-add=""
              data-tip={addName}
              data-tip-desc={
                props.addBase
                  ? "添加基础填充"
                  : `添加纯色或渐变${label}（最多 16 层）`
              }
              data-tip-side="left"
              disabled={disabled || (!props.addBase && layers.length >= 16)}
              onClick={props.addBase ?? addLayer}
            >
              <Plus size={14} />
            </button>
          </div>
        </div>
      )}
      {layers.map((paint, index) => (
        <PaintRow
          key={`${model.kind}:${paint.id}`}
          model={model}
          index={index}
        />
      ))}
    </div>
  );
}
function PaintRow({
  model,
  index,
}: {
  model: ReturnType<typeof usePaintStack>;
  index: number;
}) {
  const {
    layers,
    kind,
    disabled,
    palette,
    cancelPreview,
    label,
    change,
    move,
    removeLayer,
    toggleLayer,
    chooseBlend,
    bindLayer,
    setLayerColor,
    previewLayer,
    system,
    drag,
    rowKey,
  } = model;
  const paint = layers[index];
  const gradient = paint.gradient;
  const type = gradient ? gradientLabels[gradient.type] : "纯色";
  const name = `${label}层 ${index + 1}`;
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { trigger, popup, onDragPointerDown } = useInspectorPopup(open, close);
  return (
    <div
      className="paint-layer"
      data-stack-index={index}
      data-drag={drag.position(index)}
      data-visible={paint.visible}
    >
      {gradient ? (
        <GradientField
          name={name}
          gradient={gradient}
          alpha={paint.opacity}
          open={open}
          disabled={disabled}
          toggle={() => setOpen(true)}
          changeAlpha={(opacity) => change(index, { opacity })}
        />
      ) : (
        <ColorField
          label={`${label}层 ${index + 1}`}
          color={paint.color}
          alpha={paint.opacity}
          disabled={disabled}
          palette={palette}
          onCancelPreview={disabled ? undefined : cancelPreview}
          onPreview={
            cancelPreview
              ? (color, opacity, channel) =>
                  previewLayer(index, color, opacity, channel)
              : undefined
          }
          onChange={(color, opacity, channel) =>
            setLayerColor(index, color, opacity, channel)
          }
        />
      )}
      <button
        type="button"
        className="icon-btn icon-btn-sm paint-settings"
        ref={trigger}
        aria-label={name + " 设置"}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-tip={name + " · " + type}
        data-tip-desc={
          layers.length > 1
            ? "设置类型和混合模式，拖动此按钮或按 ⌥ ↑ / ↓ 排序"
            : "设置类型和混合模式"
        }
        data-tip-side="left"
        aria-keyshortcuts={
          layers.length > 1 ? "Alt+ArrowUp Alt+ArrowDown" : undefined
        }
        onClick={(ev) => !drag.consumed(ev) && setOpen(!open)}
        onPointerDown={
          layers.length > 1 ? (ev) => drag.start(ev, index) : undefined
        }
        onKeyDown={(ev) => rowKey(ev, index)}
      >
        <SlidersHorizontal size={14} />
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        title={`切换${label}可见性`}
        aria-label={`切换${label}可见性`}
        data-tip={`${paint.visible ? "隐藏" : "显示"}${label}层`}
        data-tip-side="top"
        disabled={disabled}
        aria-pressed={paint.visible}
        onClick={() => toggleLayer(index)}
      >
        {paint.visible ? <Eye size={16} /> : <EyeOff size={16} />}
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        title={`删除${label}层`}
        aria-label={`删除${label}层`}
        data-stack-remove=""
        data-tip={`删除${label}层`}
        data-tip-side="top"
        disabled={disabled}
        onClick={() => removeLayer(index)}
      >
        <Minus size={16} />
      </button>

      {open &&
        createPortal(
          <div
            ref={popup}
            className="inspector-popup paint-popup"
            role="dialog"
            aria-label={name + " 设置"}
            data-popover-surface=""
          >
            <div className="effect-header" onPointerDown={onDragPointerDown}>
              <strong>{name}</strong>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                data-tip="关闭设置"
                aria-label="关闭色层设置"
                data-tip-side="top"
                onClick={close}
              >
                <X size={16} />
              </button>
            </div>
            <div className="effect-body">
              <label className="mode-row">
                <span>混合模式</span>
                <select
                  aria-label={`${label}层 ${index + 1} 混合模式`}
                  disabled={disabled}
                  value={paint.blendMode ?? "normal"}
                  onChange={(ev) => chooseBlend(index, ev.target.value)}
                >
                  {blendModes
                    .filter((m) => m !== "pass-through")
                    .map((m) => (
                      <option key={m} value={m}>
                        {BLEND_MODE_LABELS[m]}
                      </option>
                    ))}
                </select>
              </label>
              {system && kind === "stroke" && (
                <>
                  {(["color", "opacity"] as const).map((channel) => {
                    const prop =
                      channel === "color"
                        ? "colorVariableId"
                        : "opacityVariableId";
                    const title =
                      channel === "color" ? "颜色变量" : "透明度变量";
                    const allowed = Object.values(system.variables).filter(
                      (v) =>
                        v.type === (channel === "color" ? "color" : "number") &&
                        (!v.scopes.length ||
                          v.scopes.includes(
                            channel === "color" ? "stroke" : "strokeOpacity",
                          ) ||
                          v.id === paint[prop]),
                    );
                    return (
                      <label key={prop} className="mode-row">
                        <span>{title}</span>
                        <select
                          aria-label={`${label}层 ${index + 1} ${title}`}
                          disabled={disabled}
                          value={paint[prop] ?? ""}
                          onChange={(e) =>
                            bindLayer(index, prop, e.target.value)
                          }
                        >
                          <option value="">未绑定</option>
                          {allowed.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
                </>
              )}
              <GradientControls
                property={kind}
                system={system}
                disabled={disabled}
                color={paint.color}
                gradient={paint.gradient}
                cancelPreview={disabled ? undefined : cancelPreview}
                update={(gradient, preview) =>
                  change(index, { gradient }, preview)
                }
              />

              {layers.length > 1 && (
                <div className="effect-position">
                  <span>{label}顺序</span>
                  {([-1, 1] as const).map((step) => {
                    const title = (step < 0 ? "上移" : "下移") + label;
                    const Arrow = step < 0 ? ChevronUp : ChevronDown;
                    return (
                      <button
                        key={step}
                        type="button"
                        className="icon-btn icon-btn-sm"
                        title={title}
                        aria-label={title}
                        data-tip={title}
                        data-tip-side="top"
                        data-tip-kbd={step < 0 ? "⌥ ↑" : "⌥ ↓"}
                        disabled={
                          disabled ||
                          index + step < 0 ||
                          index + step >= layers.length
                        }
                        onClick={() => move(index, step)}
                      >
                        <Arrow size={14} />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function PaintActions({
  label,
  disabled,
  visible,
  toggle,
  remove,
}: {
  label: string;
  disabled: boolean;
  visible: boolean | "mixed";
  toggle(): void;
  remove(): void;
}) {
  const action = (visible === true ? "隐藏" : "显示") + label;
  return (
    <>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        disabled={disabled}
        aria-label={action}
        aria-pressed={visible}
        data-tip={action}
        data-tip-side="top"
        onClick={toggle}
      >
        {visible === false ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        disabled={disabled}
        aria-label={"移除" + label}
        data-stack-remove=""
        data-tip={"移除" + label}
        data-tip-side="top"
        onClick={remove}
      >
        <Minus size={16} />
      </button>
    </>
  );
}

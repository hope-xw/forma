import {
  useGradientControls,
  type GradientControlsProps,
} from "./useGradientEditor";
import {
  type GradientEditorProps,
  useGradientEditor,
} from "./useGradientEditor";
import { Minus, Plus, X } from "./icons";
import { createPortal } from "react-dom";
import { useInspectorPopup } from "./useInspectorPopup";
import { maxGradientStops } from "../domain/document-limits";
import { useContext, type Ref } from "react";
import { displayColor } from "../domain/color-profile";
import { FileColorContext } from "./color-context";
import { gradientCss } from "../compiler/paints";
import { DraftNumberInput } from "./GridTracks";
import { ColorField } from "./ColorField";
export { useInspectorPreview } from "./useGradientEditor";

export function GradientEditor(props: GradientEditorProps) {
  const model = useGradientEditor(props);
  if (!model) return null;
  const { e, placement, scope, preview, nodes, locked, applyGradient } = model;

  return (
    <GradientControls
      key={scope}
      system={e.doc.designSystem}
      disabled={locked || preview.blocked}
      placement={placement}
      onSelectKind={props.onSelectKind}
      color={nodes[0].style.fill}
      gradient={nodes[0].style.gradient}
      selection={nodes.map((n) => n.style.gradient)}
      cancelPreview={preview.cancel}
      apply={applyGradient}
    />
  );
}

export function GradientControls(props: GradientControlsProps) {
  const {
    gradient,
    system,
    disabled,
    placement,
    cancelPreview,
    all,
    common,
    kind,
    sharedStops,
    selectGradient,
    setAngle,
    setStopColor,
    setStopVariable,
    setOffset,
    removeStop,
    addStop,
    previewStop,
    property,
  } = useGradientControls(props);
  const profile = useContext(FileColorContext);
  const typeLabel = property === "stroke" ? "描边类型" : "填充类型";
  const typeSelect = (
    <select
      className={placement === "header" ? "header-ghost-select" : undefined}
      aria-label={typeLabel}
      title={typeLabel}
      disabled={disabled}
      value={kind ?? ""}
      onChange={(ev) => selectGradient(ev.target.value)}
    >
      <option value="" hidden>
        多值
      </option>
      <option value="solid">纯色</option>
      <option value="linear">线性渐变</option>
      <option value="radial">径向渐变</option>
      <option value="angular">角度渐变</option>
      <option value="diamond">菱形渐变</option>
    </select>
  );
  if (placement === "header") return typeSelect;
  if (placement === "body" && (!kind || !gradient)) return null;
  return (
    <fieldset
      className="gradient-editor"
      disabled={disabled}
      style={{ border: 0, padding: 0, margin: 0 }}
    >
      {placement === "inline" && (
        <label className="mode-row">
          <span>类型</span>
          {typeSelect}
        </label>
      )}
      {kind && gradient && (
        <>
          <div
            className="gradient-preview"
            style={{
              background: gradientCss(
                {
                  ...gradient,
                  stops: gradient.stops.map((stop) => ({
                    ...stop,
                    color: displayColor(stop.color, profile),
                  })),
                },
                1,
              ),
            }}
          />
          {(gradient.type === "linear" || gradient.type === "angular") && (
            <label className="mode-row">
              <span>角度</span>
              <DraftNumberInput
                aria-label="渐变角度"
                min={0}
                max={360}
                disabled={disabled}
                placeholder="多值"
                value={common((g) => g?.angle)}
                onCommit={setAngle}
              />
            </label>
          )}
          {gradient.stops.slice(0, sharedStops).map((stop, index) => (
            <div className="gradient-stop-row" key={index}>
              <ColorField
                disabled={disabled}
                label={`色标 ${index + 1}`}
                color={stop.color}
                alpha={stop.opacity}
                mixedColor={common((g) => g?.stops[index].color) === undefined}
                mixedAlpha={
                  common((g) => g?.stops[index].opacity) === undefined
                }
                onCancelPreview={disabled ? undefined : cancelPreview}
                onPreview={
                  cancelPreview
                    ? (color, opacity, channel) =>
                        previewStop(index, color, opacity, channel)
                    : undefined
                }
                onChange={(color, opacity, channel) =>
                  setStopColor(index, color, opacity, channel)
                }
              />
              {system && (
                <select
                  className="gradient-variable"
                  aria-label={`色标 ${index + 1} 颜色变量`}
                  title="色标颜色变量"
                  value={
                    common((g) => g?.stops[index].variableId ?? "") ?? "mixed"
                  }
                  onChange={(event) =>
                    setStopVariable(index, event.target.value)
                  }
                >
                  <option value="mixed" hidden>
                    多值
                  </option>
                  <option value="">直接颜色</option>
                  {Object.values(system.variables)
                    .filter(
                      (v) =>
                        v.type === "color" &&
                        (!v.scopes.length || v.scopes.includes(property)),
                    )
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                </select>
              )}
              <DraftNumberInput
                aria-label={`色标 ${index + 1} 位置`}
                title="位置 %"
                min={0}
                max={100}
                disabled={disabled}
                placeholder="多值"
                value={common((g) => Math.round(g!.stops[index].offset * 100))}
                onCommit={(value) => setOffset(index, value)}
              />
              <button
                title="删除色标"
                aria-label={`删除色标 ${index + 1}`}
                data-tip="删除色标"
                disabled={sharedStops <= 2}
                onClick={() => removeStop(index)}
              >
                <Minus size={14} />
              </button>
            </div>
          ))}
          <button
            className="wide"
            disabled={all.some((g) => g!.stops.length >= maxGradientStops)}
            onClick={addStop}
          >
            <Plus size={14} />
            添加色标
          </button>
        </>
      )}
    </fieldset>
  );
}

type PaintGradient = NonNullable<GradientControlsProps["gradient"]>;
export const gradientLabels = {
  linear: "线性渐变",
  radial: "径向渐变",
  angular: "角度渐变",
  diamond: "菱形渐变",
};

interface GradientFieldProps {
  name: string;
  gradient: PaintGradient;
  alpha?: number;
  disabled: boolean;
  open: boolean;
  trigger?: Ref<HTMLButtonElement>;
  toggle(): void;
  changeAlpha(value: number): void;
}
export function GradientField({
  name,
  gradient,
  alpha,
  disabled,
  open,
  trigger,
  toggle,
  changeAlpha,
}: GradientFieldProps) {
  const profile = useContext(FileColorContext);
  const type = gradientLabels[gradient.type];
  return (
    <div className="paint-field">
      <button
        type="button"
        ref={trigger}
        className="paint-gradient"
        aria-label={name + " " + type}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-tip={"编辑" + type}
        data-tip-side="left"
        onClick={toggle}
      >
        <i
          style={{
            background: gradientCss(
              {
                ...gradient,
                stops: gradient.stops.map((stop) => ({
                  ...stop,
                  color: displayColor(stop.color, profile),
                })),
              },
              alpha ?? 1,
            ),
          }}
        />
        <span>{type}</span>
      </button>
      <span>
        <DraftNumberInput
          aria-label={name + "不透明度"}
          min={0}
          max={100}
          value={alpha === undefined ? undefined : Math.round(alpha * 100)}
          placeholder="多值"
          disabled={disabled}
          onCommit={(value) => changeAlpha(value / 100)}
        />
        %
      </span>
    </div>
  );
}

export function BaseGradientField({
  editor,
  onOpen,
  open,
  ...props
}: Omit<GradientFieldProps, "name" | "trigger" | "toggle"> & {
  editor: GradientEditorProps["editor"];
  onOpen(next: boolean): void;
}) {
  const close = () => onOpen(false);
  const { trigger, popup, onDragPointerDown } = useInspectorPopup(open, close);
  return (
    <>
      <GradientField
        {...props}
        name="填充"
        trigger={trigger}
        open={open}
        toggle={() => onOpen(!open)}
      />
      {open &&
        createPortal(
          <div
            ref={popup}
            role="dialog"
            aria-label="渐变设置"
            className="inspector-popup paint-popup"
            data-popover-surface=""
          >
            <div className="effect-header" onPointerDown={onDragPointerDown}>
              <strong>{gradientLabels[props.gradient.type]}</strong>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="关闭渐变设置"
                data-tip="关闭渐变设置"
                data-tip-side="top"
                onClick={close}
              >
                <X size={16} />
              </button>
            </div>
            <div className="effect-body">
              <GradientEditor editor={editor} placement="body" />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

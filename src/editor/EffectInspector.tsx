import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import { ColorField } from "./ColorField";
import { Field } from "./InspectorField";
import {
  BackdropBlur,
  Check,
  ChevronDown,
  ChevronUp,
  DropShadow,
  Eye,
  EyeOff,
  GlassLens,
  GripVertical,
  InnerShadow,
  LayerBlur,
  Layers,
  Minus,
  Plus,
  X,
} from "./icons";
import {
  useGlassRange,
  type GlassAdjustment,
  type GlassControls,
} from "./inspector-glass";
import type { EffectEditor, InspectorEffect } from "./inspector-effects";
import { useInspectorPopup } from "./useInspectorPopup";
import { preventDefault } from "./react-events";
import { useEffectInspector, useEffectTypeMenu } from "./useEffectInspector";

const symbols = {
  dropShadow: DropShadow,
  innerShadow: InnerShadow,
  blur: LayerBlur,
  backdropBlur: BackdropBlur,
  liquidGlass: GlassLens,
  mixed: Layers,
};

type Controls = ReturnType<typeof useEffectInspector>;
type Model = { model: EffectEditor; controls: Controls };
type BlurBindings = Record<"blur" | "backdropBlur", ReactNode>;

function TypeMenu({ model, controls, row }: Model & { row?: InspectorEffect }) {
  const menu = useEffectTypeMenu(model, controls.choose, row);
  const Icon = row ? symbols[row.kind] : Plus;
  const label = row ? "切换效果类型" : "添加效果";
  return (
    <>
      <button
        type="button"
        ref={menu.trigger}
        className={row ? "effect-type" : "icon-btn icon-btn-sm effect-add"}
        aria-label={label}
        data-stack-add={row ? undefined : ""}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        disabled={model.disabled || menu.options.every((o) => !!o.reason)}
        data-tip={label}
        data-tip-side={row ? "top" : "left"}
        onClick={menu.toggle}
      >
        <Icon size={row ? 16 : 14} />
        {row && (
          <>
            {row.name}
            <ChevronDown size={12} />
          </>
        )}
      </button>
      {menu.open &&
        createPortal(
          <div
            ref={menu.popup}
            role="menu"
            aria-label="效果类型"
            className="effect-menu"
            onKeyDown={menu.keys}
          >
            {menu.options.map(({ kind, label, checked, reason }) => {
              const Symbol = symbols[kind];
              return (
                <button
                  type="button"
                  key={kind}
                  data-kind={kind}
                  role={row ? "menuitemradio" : "menuitem"}
                  aria-checked={row ? checked : undefined}
                  aria-disabled={reason ? true : undefined}
                  aria-description={reason}
                  tabIndex={-1}
                  data-tip={reason}
                  data-tip-side="left"
                  onPointerDown={reason ? preventDefault : undefined}
                  onPointerMove={menu.highlight}
                  onClick={() => menu.pick(kind)}
                >
                  <Symbol size={16} />
                  {label}
                  {checked && <Check size={14} />}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
function LiquidGlassRange({ adjustment }: { adjustment: GlassAdjustment }) {
  const { value, name, blocked } = adjustment;
  const range = useGlassRange(adjustment);
  return (
    <input
      type="range"
      data-escape-local={adjustment.adjusting ? "" : undefined}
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
  const { disabled, sameMode, mode, selectMode, controls } = model;
  return (
    <div className="liquid-controls">
      <div className="liquid-mode" role="group" aria-label="玻璃预设">
        {(
          [
            ["regular", "常规"],
            ["clear", "清透"],
          ] as const
        ).map(([id, title]) => (
          <button
            key={id}
            type="button"
            disabled={disabled}
            aria-pressed={sameMode && mode === id}
            onClick={() => selectMode(id)}
          >
            {title}
          </button>
        ))}
        {(!sameMode || mode === "custom") && (
          <span>{sameMode ? "自定义" : "混合"}</span>
        )}
      </div>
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

function Settings({
  model,
  controls,
  row,
  bindings,
}: Model & { row: InspectorEffect; bindings: BlurBindings }) {
  const detail = model.settings(row);
  const { slot } = row;
  if (detail.type === "glass")
    return detail.controls ? (
      <LiquidGlassControls model={detail.controls} />
    ) : (
      <p role="status">切回纯色填充后可调整液态玻璃。</p>
    );
  if (detail.type === "blur")
    return (
      <div className="effect-blur">
        <span>模糊</span>
        <Field {...detail.field} property={detail.property} suffix="px">
          {!row.partial && bindings[detail.property]}
        </Field>
      </div>
    );
  return (
    <>
      <div className="property-grid">
        {detail.fields.map((field) => (
          <Field key={field.label} {...field} />
        ))}
      </div>
      <ColorField {...detail.color} />
      {row.reorder && typeof slot === "number" && (
        <div className="effect-position">
          <span>阴影顺序</span>
          {([-1, 1] as const).map((step) => {
            const title = step < 0 ? "上移" : "下移";
            const Arrow = step < 0 ? ChevronUp : ChevronDown;
            return (
              <button
                type="button"
                key={step}
                className="icon-btn icon-btn-sm"
                aria-label={title + row.id}
                data-tip={title + "阴影"}
                data-tip-kbd={step < 0 ? "⌥ ↑" : "⌥ ↓"}
                data-tip-side="top"
                disabled={slot + step < 0 || slot + step >= model.commonShadows}
                onClick={() => controls.reorder(slot, slot + step)}
              >
                <Arrow size={14} />
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function EffectItem({
  model,
  controls,
  row,
  bindings,
}: Model & { row: InspectorEffect; bindings: BlurBindings }) {
  const active = controls.active === row;
  const { trigger, popup, onDragPointerDown } = useInspectorPopup(
    active,
    controls.close,
  );
  const Icon = symbols[row.kind];
  const visible = row.visible !== false;
  const toggle = row.visible === true ? "隐藏" : "显示";
  return (
    <div
      className="effect-row"
      data-drag={controls.drag.position(row.slot)}
      data-stack-index={typeof row.slot === "number" ? row.slot : undefined}
      data-visible={row.visible}
    >
      <button
        type="button"
        ref={trigger}
        className="effect-name"
        aria-label={`编辑${row.name}${typeof row.slot === "number" ? " " + (row.slot + 1) : ""}`}
        disabled={model.disabled}
        aria-expanded={active}
        aria-haspopup="dialog"
        data-tip={`编辑${row.name}`}
        data-tip-desc={row.description}
        data-tip-side="left"
        aria-description={row.description}
        aria-keyshortcuts={
          row.reorder ? "Alt+ArrowUp Alt+ArrowDown" : undefined
        }
        onClick={(ev) => controls.toggle(row, ev)}
        onKeyDown={(ev) => controls.rowKey(ev, row)}
      >
        <span
          className={row.reorder ? "effect-grip" : undefined}
          onPointerDown={
            row.reorder ? (ev) => controls.drag.start(ev, row.slot) : undefined
          }
        >
          <Icon size={16} />
          {row.reorder && <GripVertical size={16} />}
        </span>
        {row.name}
        {row.partial && <small>部分</small>}
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        disabled={model.disabled}
        aria-label={toggle + row.id}
        aria-pressed={row.visible}
        data-tip={toggle + row.name}
        data-tip-side="top"
        onClick={row.toggle}
      >
        {visible ? <Eye size={16} /> : <EyeOff size={16} />}
      </button>
      <button
        type="button"
        className="icon-btn icon-btn-sm"
        disabled={model.disabled}
        aria-label={"移除" + row.id}
        data-stack-remove=""
        data-tip={"移除" + row.name}
        data-tip-side="top"
        onClick={() => controls.remove(row)}
      >
        <Minus size={16} />
      </button>
      {active &&
        createPortal(
          <div
            ref={popup}
            role="dialog"
            aria-label="效果设置"
            data-popover-surface=""
            className="inspector-popup effect-popup"
          >
            <div className="effect-header" onPointerDown={onDragPointerDown}>
              <TypeMenu model={model} controls={controls} row={row} />
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="关闭效果设置"
                data-tip="关闭效果设置"
                data-tip-side="top"
                onClick={controls.close}
              >
                <X size={16} />
              </button>
            </div>
            <div className="effect-body">
              <Settings
                model={model}
                controls={controls}
                row={row}
                bindings={bindings}
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function EffectInspector({
  model,
  styleButton,
  styleBinding,
  bindings,
}: {
  model: EffectEditor;
  styleButton?: ReactNode;
  styleBinding?: ReactNode;
  bindings: BlurBindings;
}) {
  const controls = useEffectInspector(model);
  return (
    <section
      data-inspector-area="effects"
      ref={controls.root}
      className={
        model.rows.length
          ? "effect-inspector"
          : "effect-inspector is-collapsed-section"
      }
      aria-label="效果"
    >
      <div className="section-title">
        <span>效果</span>
        <div className="section-actions">
          {styleButton}
          <TypeMenu model={model} controls={controls} />
        </div>
      </div>
      {styleBinding}
      {model.rows.map((row) => (
        <EffectItem
          key={row.slot}
          row={row}
          model={model}
          controls={controls}
          bindings={bindings}
        />
      ))}
    </section>
  );
}

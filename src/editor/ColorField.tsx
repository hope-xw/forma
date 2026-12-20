import { selectInput } from "./react-events";
import { useColorField, type Props } from "./useColorField";
import { convertColor, displayColor } from "../domain/color-profile";
import { createPortal } from "react-dom";
import { Check, Pipette, X } from "./icons";
import { hexToHsv, hsvToHex, hexToRgb } from "../domain/color";
import { contrastRatio, wcagGrade } from "../domain/design-lint";
export { type PaintChannel } from "./color-context";

function compositeOver(fgHex: string, fgAlpha: number, bgHex: string): string {
  const a = Math.max(0, Math.min(1, fgAlpha));
  if (a >= 0.999) return fgHex;
  const [fr, fg, fb] = hexToRgb(fgHex);
  const [br, bg, bb] = hexToRgb(bgHex);
  const r = Math.round(fr * a + br * (1 - a));
  const g = Math.round(fg * a + bg * (1 - a));
  const b = Math.round(fb * a + bb * (1 - a));
  return "#" + [r, g, b].map((n) => n.toString(16).padStart(2, "0")).join("");
}

export function ColorField(props: Props) {
  const { state, actions, refs } = useColorField(props);

  return (
    <div className="paint-field">
      <button
        ref={refs.button}
        aria-expanded={state.open}
        aria-haspopup="dialog"
        className={`paint-swatch checker ${state.mixedColor ? "mixed-color" : ""}`}
        data-tip={state.pickerLabel}
        disabled={state.disabled}
        aria-label={state.pickerLabel}
        title={state.label}
        onClick={actions.togglePicker}
      >
        {!state.mixedColor && (
          <i
            style={{
              background: displayColor(state.color, state.profile),
              opacity: state.alpha,
            }}
          />
        )}
      </button>
      <input
        aria-label={state.inlineLabels?.hex ?? `${state.label} HEX`}
        disabled={state.disabled}
        placeholder={state.mixedColor ? "多值" : undefined}
        value={state.inline}
        aria-invalid={state.badHex || undefined}
        aria-description={state.badHex ? state.hexHint : undefined}
        data-tip={state.badHex ? state.hexHint : undefined}
        onChange={(event) => actions.editHex(event.target.value)}
        onBlur={actions.commitHexDraft}
        onKeyDown={actions.handleHexKeys}
        onFocus={selectInput}
      />
      {state.allowAlpha && (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            flexShrink: 0,
            paddingLeft: 4,
            borderLeft: "1px solid var(--border-subtle)",
          }}
        >
          <input
            type="number"
            className="paint-alpha-input"
            aria-label={state.inlineLabels?.alpha ?? `${state.label}不透明度`}
            title="不透明度 (%)"
            disabled={state.disabled}
            min={0}
            max={100}
            placeholder={state.mixedAlpha ? "多值" : undefined}
            value={state.alphaDraft}
            onFocus={selectInput}
            onChange={(e) => actions.setAlphaDraft(e.target.value)}
            onBlur={actions.commitOpacity}
            onKeyDown={actions.opacityKeyDown}
          />
          <span className="paint-alpha" aria-hidden="true">
            %
          </span>
        </span>
      )}
      {state.open &&
        createPortal(
          <div
            ref={refs.modal}
            role="dialog"
            aria-modal="true"
            aria-label={`颜色 · ${state.label}`}
            className="color-popover"
          >
            <div
              className="panel-heading"
              onPointerDown={actions.inPicker(actions.onDragPointerDown)}
            >
              <strong>{state.label}</strong>
              <button
                className="icon-btn icon-btn-sm"
                aria-label="关闭颜色选择器"
                data-tip="关闭颜色选择器"
                data-tip-kbd="Esc"
                onClick={actions.inPicker(actions.closePicker)}
              >
                <X size={14} />
              </button>
            </div>
            <div className="color-popover-body">
              <div
                className="color-sv"
                role="slider"
                aria-label="饱和度与亮度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(state.hsv.s * 100)}
                aria-valuetext={`${Math.round(state.hsv.s * 100)}%, ${Math.round(state.hsv.v * 100)}%`}
                tabIndex={0}
                style={{
                  backgroundColor: displayColor(
                    hsvToHex({ h: state.hsv.h, s: 1, v: 1 }),
                    state.profile,
                  ),
                }}
                onPointerDown={actions.inPicker(actions.beginSpectrum)}
                onPointerMove={actions.inPicker(actions.dragSpectrum)}
                {...state.sliderEndEvents}
                onKeyDown={actions.inPicker(actions.handleSpectrumKey)}
              >
                <span
                  style={{
                    left: `${state.hsv.s * 100}%`,
                    top: `${(1 - state.hsv.v) * 100}%`,
                    background: displayColor(state.draft, state.profile),
                  }}
                />
              </div>
              <div className="color-sliders">
                <button
                  title={state.canSample ? "吸管" : "当前浏览器不支持屏幕吸管"}
                  aria-label="吸管"
                  data-tip={
                    state.canSample ? "吸管" : "当前浏览器不支持屏幕吸管"
                  }
                  disabled={!state.canSample}
                  onClick={actions.inPicker(actions.sample)}
                >
                  <Pipette size={17} />
                </button>
                <div>
                  <input
                    className="hue-slider"
                    type="range"
                    aria-label="色相"
                    min="0"
                    max="359"
                    value={state.hsv.h}
                    onPointerDown={actions.inPicker((ev) =>
                      actions.beginSlider(ev, "color"),
                    )}
                    {...state.sliderEndEvents}
                    onChange={actions.inPicker((e) =>
                      actions.fromHsv(
                        { ...state.hsv, h: Number(e.target.value) },
                        refs.sliderDragging.current?.target !== e.currentTarget,
                      ),
                    )}
                  />
                  <input
                    hidden={!state.allowAlpha}
                    className="alpha-slider"
                    style={{
                      backgroundImage: `linear-gradient(90deg,transparent,${displayColor(state.draft, state.profile)}), repeating-conic-gradient(#d4d4dc 0% 25%, #ffffff 0% 50%)`,
                      backgroundSize: "100% 100%, 8px 8px",
                    }}
                    type="range"
                    aria-label="颜色透明度"
                    min="0"
                    max="100"
                    value={Math.round(state.opacity * 100)}
                    onPointerDown={actions.inPicker((ev) =>
                      actions.beginSlider(ev, "alpha"),
                    )}
                    {...state.sliderEndEvents}
                    onChange={actions.inPicker((e) =>
                      actions.change(
                        state.draft,
                        Number(e.target.value) / 100,
                        refs.sliderDragging.current?.target !== e.currentTarget,
                        "alpha",
                      ),
                    )}
                  />
                </div>
              </div>
              <div className="color-values">
                <select
                  aria-label="颜色模型"
                  value={state.model}
                  onChange={actions.inPicker((e) => {
                    actions.setModel(e.target.value as typeof state.model);
                    actions.setInvalid(false);
                  })}
                >
                  {["HEX", "RGB", "HSL", "HSB", "CSS"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
                <input
                  placeholder={state.mixedColor ? "多值" : undefined}
                  aria-label="颜色值"
                  aria-invalid={state.invalid}
                  aria-description={state.colorHint}
                  value={state.input}
                  onChange={actions.inPicker((e) => {
                    actions.setInvalid(false);
                    actions.setInput(e.target.value);
                  })}
                  onBlur={actions.inPicker(actions.commitInput)}
                  onKeyDown={actions.inPicker(actions.handlePickerFieldKey)}
                />
                <input
                  type="number"
                  hidden={!state.allowAlpha}
                  aria-label="颜色不透明度百分比"
                  min="0"
                  max="100"
                  placeholder={state.mixedAlpha ? "多值" : undefined}
                  value={state.alphaDraft}
                  onChange={actions.inPicker((e) =>
                    actions.setAlphaDraft(e.currentTarget.value),
                  )}
                  data-escape-local
                  onBlur={actions.inPicker(actions.commitOpacity)}
                  onKeyDown={actions.inPicker(actions.opacityKeyDown)}
                />
              </div>
              {state.colorHint && (
                <small
                  role="alert"
                  style={{
                    display: "block",
                    padding: "0 12px",
                    color: "var(--figma-danger)",
                    fontSize: 11,
                  }}
                >
                  {state.colorHint}
                </small>
              )}
              <div
                className="color-contrast-bar"
                role="status"
                aria-label="WCAG 对比度检查"
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                  padding: "5px 8px",
                  borderRadius: 6,
                  background: "var(--bg-muted, rgba(128,128,128,0.08))",
                  border:
                    "1px solid var(--border-subtle, rgba(128,128,128,0.18))",
                  fontSize: 11,
                  marginTop: 6,
                }}
              >
                {(() => {
                  const background = convertColor(
                    state.effectiveContrastBg,
                    state.profile,
                    "srgb",
                  );
                  const effectiveFg = compositeOver(
                    convertColor(state.draft, state.profile, "srgb"),
                    state.allowAlpha ? state.opacity : 1,
                    background,
                  );
                  const { ratio, aa, aaa } = wcagGrade(
                    contrastRatio(effectiveFg, background),
                  );
                  return (
                    <>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <button
                          type="button"
                          disabled={Boolean(state.contrastAgainst)}
                          title={
                            state.contrastAgainst
                              ? `对照背景 ${state.effectiveContrastBg.toUpperCase()}`
                              : "点击切换亮色/深色背景对比"
                          }
                          aria-label="对比度参照背景"
                          data-tip={
                            state.contrastAgainst
                              ? `对照背景 ${state.effectiveContrastBg.toUpperCase()}`
                              : "切换亮色/深色参照背景"
                          }
                          onClick={actions.inPicker(() =>
                            actions.setFallbackBg((b) =>
                              b === "#ffffff" ? "#1e1e1e" : "#ffffff",
                            ),
                          )}
                          style={{
                            width: 24,
                            height: 18,
                            borderRadius: 4,
                            border:
                              "1px solid var(--border-subtle, rgba(128,128,128,0.3))",
                            background,
                            color: effectiveFg,
                            fontSize: 10,
                            fontWeight: 700,
                            lineHeight: 1,
                            padding: 0,
                            display: "inline-grid",
                            placeItems: "center",
                            cursor: state.contrastAgainst
                              ? "default"
                              : "pointer",
                          }}
                        >
                          Aa
                        </button>
                        <span
                          style={{
                            fontVariantNumeric: "tabular-nums",
                            fontWeight: 600,
                            color: "var(--text-primary)",
                          }}
                        >
                          {ratio.toFixed(2)}:1
                        </span>
                      </div>
                      <div
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        <span
                          style={{
                            padding: "1px 5px",
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 600,
                            background: aa
                              ? "rgba(20, 174, 92, 0.16)"
                              : "rgba(242, 72, 34, 0.14)",
                            color: aa
                              ? "var(--forma-success)"
                              : "var(--figma-danger, #f24822)",
                          }}
                        >
                          AA{" "}
                          <span role="img" aria-label={aa ? "通过" : "未通过"}>
                            {aa ? <Check size={12} /> : <X size={12} />}
                          </span>
                        </span>
                        <span
                          style={{
                            padding: "1px 5px",
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 600,
                            background: aaa
                              ? "rgba(20, 174, 92, 0.16)"
                              : "rgba(128, 128, 128, 0.14)",
                            color: aaa
                              ? "var(--forma-success)"
                              : "var(--text-secondary, #555968)",
                          }}
                        >
                          AAA{" "}
                          <span role="img" aria-label={aaa ? "通过" : "未通过"}>
                            {aaa ? <Check size={12} /> : <X size={12} />}
                          </span>
                        </span>
                      </div>
                    </>
                  );
                })()}
              </div>
              <div className="color-swatches">
                <span>文件颜色</span>
                <div>
                  {[
                    ...new Set([
                      state.color,
                      ...(typeof state.palette === "function"
                        ? state.palette()
                        : state.palette),
                      "#ffffff",
                      "#000000",
                    ]),
                  ]
                    .slice(0, 18)
                    .map((hex) => (
                      <button
                        key={hex}
                        aria-label={`使用颜色 ${hex}`}
                        title={hex}
                        data-tip={hex}
                        style={{ background: displayColor(hex, state.profile) }}
                        onClick={actions.inPicker(() => {
                          actions.setHsv(hexToHsv(hex));
                          actions.change(hex);
                        })}
                      />
                    ))}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

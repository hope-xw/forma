import {
  useScalePanel,
  type ScalePanelProps,
  MIN_FACTOR,
  MAX_FACTOR,
} from "./useScalePanel";
import { Maximize2, X } from "./icons";
import type { ScaleAnchor } from "../domain/scale-tool";
import "./figma-panels.css";
export { type ScalePanelProps } from "./useScalePanel";

const PRESET_FACTORS = [0.5, 0.75, 1.5, 2, 3] as const;

const ANCHOR_POINTS: { id: ScaleAnchor; label: string }[] = [
  { id: "tl", label: "左上基准点" },
  { id: "tc", label: "上中基准点" },
  { id: "tr", label: "右上基准点" },
  { id: "ml", label: "左中基准点" },
  { id: "mc", label: "中心基准点" },
  { id: "mr", label: "右中基准点" },
  { id: "bl", label: "左下基准点" },
  { id: "bc", label: "下中基准点" },
  { id: "br", label: "右下基准点" },
];

export function ScalePanel(props: ScalePanelProps) {
  const {
    previewBlocked,
    onExitScale,
    draft,
    setDraft,
    anchor,
    setAnchor,
    baseBox,
    lockedOnly,
    baseW,
    baseH,
    minDimension,
    maxDimension,
    factor,
    validDrafts,
    draftError,
    factorDraft,
    widthDraft,
    heightDraft,
    canApply,
    applyScale,
    finishKey,
    restoreInvalid,
  } = useScalePanel(props);

  return (
    <section className="fp-section fp-scale-panel" aria-label="等比缩放工具">
      <div className="section-title">
        <span className="fp-section-heading">
          <Maximize2 size={12} aria-hidden="true" />
          比例缩放
          <kbd className="fp-kbd-inline">K</kbd>
        </span>
        <button
          type="button"
          className="icon-btn icon-btn-sm"
          aria-label="退出缩放模式"
          title="退出缩放模式 (V)"
          data-tip="退出缩放模式"
          data-tip-kbd="V"
          data-tip-desc="切换回选择工具"
          data-tip-side="left"
          onClick={onExitScale}
        >
          <X size={13} />
        </button>
      </div>

      {!baseBox ? (
        <div className="fp-empty-inline">请先在画布中选择要等比缩放的图层</div>
      ) : (
        <>
          <div className="fp-scale-presets" role="group" aria-label="快捷倍率">
            {PRESET_FACTORS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`fp-pill-btn ${Math.abs(factor - preset) < 0.005 ? "is-active" : ""}`}
                disabled={lockedOnly || previewBlocked}
                aria-pressed={Math.abs(factor - preset) < 0.005}
                onClick={() =>
                  setDraft({ field: "factor", raw: String(preset) })
                }
              >
                {preset}×
              </button>
            ))}
          </div>

          <div className="fp-scale-body">
            <div className="fp-scale-inputs">
              <label className="fp-inline-field">
                <span>倍率</span>
                <input
                  type="number"
                  step={0.1}
                  min={MIN_FACTOR}
                  max={MAX_FACTOR}
                  aria-label="缩放倍率"
                  aria-invalid={draft.field === "factor" && !validDrafts}
                  disabled={lockedOnly || previewBlocked}
                  value={factorDraft}
                  onChange={(ev) =>
                    setDraft({ field: "factor", raw: ev.target.value })
                  }
                  onBlur={restoreInvalid}
                  onKeyDown={finishKey}
                />
                <em>×</em>
              </label>

              <div className="fp-scale-wh">
                <label className="fp-inline-field">
                  <span>W</span>
                  <input
                    type="number"
                    min={minDimension(baseW)}
                    max={maxDimension(baseW)}
                    step="any"
                    aria-invalid={draft.field === "width" && !validDrafts}
                    aria-label="目标宽度"
                    disabled={lockedOnly || previewBlocked}
                    value={widthDraft}
                    onChange={(ev) =>
                      setDraft({ field: "width", raw: ev.target.value })
                    }
                    onBlur={restoreInvalid}
                    onKeyDown={finishKey}
                  />
                </label>
                <label className="fp-inline-field">
                  <span>H</span>
                  <input
                    type="number"
                    min={minDimension(baseH)}
                    max={maxDimension(baseH)}
                    step="any"
                    aria-invalid={draft.field === "height" && !validDrafts}
                    aria-label="目标高度"
                    disabled={lockedOnly || previewBlocked}
                    value={heightDraft}
                    onChange={(ev) =>
                      setDraft({ field: "height", raw: ev.target.value })
                    }
                    onBlur={restoreInvalid}
                    onKeyDown={finishKey}
                  />
                </label>
              </div>
            </div>

            <div className="fp-anchor-wrap">
              <span className="fp-anchor-caption">基准点</span>
              <div
                className="fp-anchor-grid"
                role="group"
                aria-label="缩放基准点"
              >
                {ANCHOR_POINTS.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    className={`fp-anchor-cell ${anchor === pt.id ? "is-active" : ""}`}
                    disabled={lockedOnly || previewBlocked}
                    aria-label={pt.label}
                    aria-pressed={anchor === pt.id}
                    title={pt.label}
                    data-tip={pt.label}
                    data-tip-side="top"
                    onClick={() => setAnchor(pt.id)}
                  >
                    <i aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {lockedOnly ? (
            <div className="fp-scale-note is-warn">
              当前选区已锁定或位于受保护组件内部，无法等比缩放
            </div>
          ) : draftError ? (
            <div className="fp-scale-note is-warn" role="status">
              {draftError}
            </div>
          ) : (
            <div className="fp-scale-note">
              同步缩放字号、圆角、描边、间距与阴影
              {canApply && (
                <strong>
                  {" "}
                  · {Math.round(baseBox.width)}×{Math.round(baseBox.height)} →{" "}
                  {widthDraft}×{heightDraft}
                </strong>
              )}
            </div>
          )}

          <div className="fp-scale-actions">
            <button
              type="button"
              className="primary fp-scale-apply"
              disabled={!canApply}
              onClick={applyScale}
            >
              应用等比缩放
            </button>
            <button
              type="button"
              className="fp-scale-exit"
              onClick={onExitScale}
            >
              退出缩放 (V)
            </button>
          </div>
        </>
      )}
    </section>
  );
}

import { ChevronLeft, ChevronRight, Plus, X } from "./icons";
import { AssetPreview } from "./AssetPreview";
import { onBackdrop } from "./react-events";
import {
  type TemplatePreviewDialogProps,
  useTemplatePreviewDialog,
} from "./useTemplatePreviewDialog";
export { templatePreview } from "./useTemplatePreviewDialog";

export function TemplatePreviewDialog(props: TemplatePreviewDialogProps) {
  const { templates } = props;
  const {
    t,
    close,
    preview,
    stage,
    index,
    modal,
    appearance,
    actual,
    scale,
    step,
    setAppearance,
    onKeyDown,
    toggleScale,
    insertPage,
  } = useTemplatePreviewDialog(props);
  return (
    <div className="modal-backdrop" onMouseDown={onBackdrop(close)}>
      <div
        className="template-dialog"
        ref={modal}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="页面预览"
        onKeyDown={onKeyDown}
      >
        <div className="template-preview-bar">
          <div className="template-preview-title" aria-live="polite">
            <strong>{t.name}</strong>
            <span>
              {t.device && t.device + " · "}
              {t.width} × {t.height}
            </span>
          </div>
          {templates.length > 1 && (
            <div className="template-preview-nav">
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="上一套页面"
                data-tip="上一套页面"
                data-tip-kbd="←"
                onClick={() => step(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {index + 1} / {templates.length}
              </span>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="下一套页面"
                data-tip="下一套页面"
                data-tip-kbd="→"
                onClick={() => step(1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          <div
            className="template-preview-switch"
            role="group"
            aria-label="预览外观"
          >
            {(["Light", "Dark"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={appearance === mode}
                onClick={() => setAppearance(mode)}
              >
                {mode === "Light" ? "浅色" : "深色"}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭页面预览"
            data-tip="关闭预览"
            data-tip-kbd="Esc"
            data-tip-side="bottom"
            onClick={close}
          >
            <X size={16} />
          </button>
        </div>
        <div
          ref={stage}
          className="template-preview-canvas"
          data-appearance={appearance}
        >
          {preview ? <AssetPreview {...preview} scale={scale} /> : "预览不可用"}
        </div>
        <div className="template-preview-bar">
          <span className="template-preview-description">{t.description}</span>
          <button
            type="button"
            className="template-preview-zoom"
            onClick={toggleScale}
          >
            {actual ? "适应窗口" : "原始尺寸"}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!preview}
            onClick={insertPage}
          >
            <Plus size={14} />
            插入页面
          </button>
        </div>
      </div>
    </div>
  );
}

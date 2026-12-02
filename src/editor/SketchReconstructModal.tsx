import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent as ReactClipboardEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  AlertTriangle,
  ImagePlus,
  Layers,
  PenTool,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  ReconstructComponentStrictness,
  ReconstructSourceKind,
} from "../agent/vision-reconstruct";
import type { ComponentLibrary } from "../domain/library-schema";
import { useModalDialog } from "./useModalDialog";
import "./agent-wave-b.css";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export interface SketchReconstructAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface SketchReconstructSubmitPayload {
  attachment: SketchReconstructAttachment;
  sourceKind: ReconstructSourceKind;
  targetLibraryId?: string;
  strictness: ReconstructComponentStrictness;
  notes: string;
}

export interface SketchReconstructModalProps {
  open: boolean;
  libraries: ComponentLibrary[];
  activeLibraryId?: string | null;
  supportsVision: boolean;
  initialAttachment?: SketchReconstructAttachment | null;
  busy?: boolean;
  onClose(): void;
  onOpenModelConfig(): void;
  onSubmit(payload: SketchReconstructSubmitPayload): void;
}

export function SketchReconstructModal({
  open,
  libraries,
  activeLibraryId,
  supportsVision,
  initialAttachment = null,
  busy = false,
  onClose,
  onOpenModelConfig,
  onSubmit,
}: SketchReconstructModalProps) {
  if (!open) return null;
  return (
    <SketchReconstructModalInner
      libraries={libraries}
      activeLibraryId={activeLibraryId}
      supportsVision={supportsVision}
      initialAttachment={initialAttachment}
      busy={busy}
      onClose={onClose}
      onOpenModelConfig={onOpenModelConfig}
      onSubmit={onSubmit}
    />
  );
}

function SketchReconstructModalInner({
  libraries,
  activeLibraryId,
  supportsVision,
  initialAttachment = null,
  busy = false,
  onClose,
  onOpenModelConfig,
  onSubmit,
}: Omit<SketchReconstructModalProps, "open">) {
  const dialog = useModalDialog(true, onClose);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const initialLibraryId =
    activeLibraryId && libraries.some((lib) => lib.id === activeLibraryId)
      ? activeLibraryId
      : (libraries[0]?.id ?? "");

  const [sourceKind, setSourceKind] =
    useState<ReconstructSourceKind>("screenshot");
  const [targetLibraryId, setTargetLibraryId] = useState(initialLibraryId);
  const [strictness, setStrictness] =
    useState<ReconstructComponentStrictness>("hybrid-native");
  const [notes, setNotes] = useState("");
  const [attachment, setAttachment] =
    useState<SketchReconstructAttachment | null>(initialAttachment);
  const [dragOver, setDragOver] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setAttachment(initialAttachment ?? null);
    setLocalError("");
  }, [initialAttachment]);

  const stopHotkeyPropagation = (ev: ReactKeyboardEvent<HTMLElement>) => {
    if (ev.key !== "Escape") {
      ev.stopPropagation();
    }
  };

  const loadImageFile = (file: File) => {
    setLocalError("");
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setLocalError("仅支持 PNG、JPG、WebP 格式的参考截图或草图。");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setLocalError("参考图片体积不能超过 8 MB，请压缩后重试。");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAttachment({
          name: file.name || "reference-image.png",
          mimeType: file.type,
          dataUrl: reader.result,
        });
      } else {
        setLocalError("图片读取失败，请重新选择文件。");
      }
    };
    reader.onerror = () => {
      setLocalError("图片读取失败，请检查文件权限。");
    };
    reader.readAsDataURL(file);
  };

  const handleDrop = (ev: ReactDragEvent<HTMLDivElement>) => {
    ev.preventDefault();
    ev.stopPropagation();
    setDragOver(false);
    const file = ev.dataTransfer?.files?.[0];
    if (file) loadImageFile(file);
  };

  const handlePaste = (ev: ReactClipboardEvent<HTMLElement>) => {
    const items = ev.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === "file" && ALLOWED_MIME_TYPES.has(item.type)) {
        const file = item.getAsFile();
        if (file) {
          ev.preventDefault();
          loadImageFile(file);
          break;
        }
      }
    }
  };

  const canSubmit = Boolean(attachment) && supportsVision && !busy;

  return (
    <div
      className="modal-backdrop wave-modal-backdrop"
      onMouseDown={(ev) => {
        if (ev.target === ev.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sketch-reconstruct-title"
        tabIndex={-1}
        className="wave-modal-dialog"
        onPaste={handlePaste}
      >
        <div className="wave-modal-head">
          <div className="wave-modal-title-wrap">
            <span className="wave-modal-title-icon" aria-hidden="true">
              <ImagePlus size={15} />
            </span>
            <div>
              <h2 id="sketch-reconstruct-title" className="wave-modal-title">
                截图 / 草图智能重构为组件
              </h2>
              <p className="wave-modal-subtitle">
                将竞品截图或手绘线框草图重建为 100% 可编辑的原生 Forma
                图层与组件实例
              </p>
            </div>
          </div>
          <button
            type="button"
            className="wave-icon-btn"
            disabled={busy}
            aria-label="关闭截图草图重构对话框"
            title="关闭"
            data-tip="关闭"
            data-tip-desc="关闭截图与草图重构面板（Esc）"
            data-tip-side="left"
            onClick={onClose}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="wave-modal-body">
          {!supportsVision && (
            <div className="wave-alert-banner is-warning" role="alert">
              <div className="wave-alert-banner-text">
                <AlertTriangle size={15} aria-hidden="true" />
                <span>
                  当前激活的 AI
                  模型尚未启用视觉识图（Vision）能力，无法解析截图或手绘草图。
                </span>
              </div>
              <button
                type="button"
                className="wave-b-btn-primary is-purple wave-b-btn-sm"
                aria-label="前往启用支持识图的模型"
                title="前往启用支持识图的模型"
                data-tip="启用识图模型"
                data-tip-desc="打开模型配置并切换至支持视觉识图的多模态模型"
                data-tip-side="bottom"
                onClick={onOpenModelConfig}
              >
                前往启用支持识图的模型
              </button>
            </div>
          )}

          {localError && (
            <div className="wave-alert-banner is-error" role="alert">
              <span>{localError}</span>
            </div>
          )}

          {/* Source Kind Switch */}
          <div className="wave-field-group">
            <span className="wave-field-label">重构模式</span>
            <div
              className="wave-segmented"
              role="radiogroup"
              aria-label="选择截图或草图重构模式"
            >
              <button
                type="button"
                role="radio"
                aria-checked={sourceKind === "screenshot"}
                aria-label="竞品截图高保真重构"
                title="竞品截图高保真重构"
                data-tip="竞品截图高保真重构"
                data-tip-desc="保留视觉节奏、卡片密度与层级，并映射到目标组件库 Token"
                data-tip-side="bottom"
                className={`wave-segmented-btn${sourceKind === "screenshot" ? " is-active" : ""}`}
                onClick={() => setSourceKind("screenshot")}
              >
                <Layers size={13} aria-hidden="true" />
                竞品截图高保真重构
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={sourceKind === "sketch"}
                aria-label="白板/草图语义成稿"
                title="白板/草图语义成稿"
                data-tip="白板/草图语义成稿"
                data-tip-desc="识别手绘线框并规整为 8pt 间距网格、规范对齐与真实文案"
                data-tip-side="bottom"
                className={`wave-segmented-btn${sourceKind === "sketch" ? " is-active" : ""}`}
                onClick={() => setSourceKind("sketch")}
              >
                <PenTool size={13} aria-hidden="true" />
                白板/草图语义成稿
              </button>
            </div>
          </div>

          {/* Image Dropzone / Paste / Picker */}
          <div className="wave-field-group">
            <span className="wave-field-label">参考截图或草图（≤ 8 MB）</span>
            <input
              ref={fileInputRef}
              type="file"
              hidden
              accept="image/png,image/jpeg,image/webp"
              onChange={(ev) => {
                const file = ev.target.files?.[0];
                if (file) loadImageFile(file);
                ev.target.value = "";
              }}
            />

            {attachment ? (
              <div className="wave-reconstruct-preview">
                <img
                  src={attachment.dataUrl}
                  alt={attachment.name}
                  className="wave-reconstruct-thumb"
                />
                <div className="wave-reconstruct-meta">
                  <span className="wave-reconstruct-filename">
                    {attachment.name}
                  </span>
                  <span className="wave-field-hint">
                    {attachment.mimeType} · 支持直接粘贴新图片替换
                  </span>
                </div>
                <button
                  type="button"
                  className="wave-b-btn-secondary wave-b-btn-sm"
                  disabled={busy}
                  aria-label="重新选择参考图"
                  title="更换图片"
                  data-tip="更换图片"
                  data-tip-desc="重新从本地选择截图或手绘草图"
                  data-tip-side="top"
                  onClick={() => fileInputRef.current?.click()}
                >
                  更换
                </button>
                <button
                  type="button"
                  className="wave-icon-btn"
                  disabled={busy}
                  aria-label="移除参考图片"
                  title="移除图片"
                  data-tip="移除图片"
                  data-tip-desc="清除已上传的截图或草图"
                  data-tip-side="top"
                  onClick={() => setAttachment(null)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div
                className={`wave-dropzone${dragOver ? " is-drag-over" : ""}`}
                onDragOver={(ev) => {
                  ev.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
              >
                <Upload size={18} aria-hidden="true" />
                <div className="wave-field-hint">
                  拖拽图片到此处、使用 Ctrl/Cmd+V 粘贴剪贴板截图，或点击选择文件
                </div>
                <div className="wave-dropzone-actions">
                  <button
                    type="button"
                    className="wave-b-btn-secondary wave-b-btn-sm"
                    disabled={busy}
                    aria-label="选择截图或草图文件"
                    title="选择图片"
                    data-tip="选择图片"
                    data-tip-desc="从本地选取 PNG / JPG / WebP 截图或草图（不超过 8 MB）"
                    data-tip-side="bottom"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus size={13} aria-hidden="true" />
                    选择截图 / 草图
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Target Library & Strictness */}
          <div className="wave-reconstruct-grid">
            <div className="wave-field-group">
              <label
                htmlFor="wave-reconstruct-library"
                className="wave-field-label"
              >
                优先映射至指定组件库
              </label>
              <select
                id="wave-reconstruct-library"
                className="wave-select-input"
                value={targetLibraryId}
                disabled={busy}
                aria-label="优先映射至指定组件库"
                title="选择目标组件库"
                data-tip="目标组件库"
                data-tip-desc="重构时优先将识别到的按钮、表单和卡片映射为所选组件库的受保护实例"
                data-tip-side="bottom"
                onChange={(ev) => setTargetLibraryId(ev.target.value)}
                onKeyDown={stopHotkeyPropagation}
              >
                <option value="">不绑定组件库（纯原生图层）</option>
                {libraries.map((lib) => (
                  <option key={lib.id} value={lib.id}>
                    {lib.name}（{lib.components.length} 组件）
                  </option>
                ))}
              </select>
            </div>

            <div className="wave-field-group">
              <span className="wave-field-label">组件映射严格度</span>
              <div
                className="wave-segmented"
                role="radiogroup"
                aria-label="组件映射严格度"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={strictness === "strict-library"}
                  aria-label="严格映射组件实例"
                  title="严格映射组件实例"
                  data-tip="严格映射组件实例"
                  data-tip-desc="尽可能全部映射为目标组件库实例，仅保留最少布局骨架"
                  data-tip-side="bottom"
                  className={`wave-segmented-btn${strictness === "strict-library" ? " is-active" : ""}`}
                  onClick={() => setStrictness("strict-library")}
                >
                  严格映射组件实例
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={strictness === "hybrid-native"}
                  aria-label="组件库与原生自定义模块混排"
                  title="组件库 + 原生自定义模块混排"
                  data-tip="组件库 + 原生混排"
                  data-tip-desc="标准控件映射为组件实例，特色头图或复杂模块用原生自动布局重构"
                  data-tip-side="bottom"
                  className={`wave-segmented-btn${strictness === "hybrid-native" ? " is-active" : ""}`}
                  onClick={() => setStrictness("hybrid-native")}
                >
                  组件库 + 原生混排
                </button>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="wave-field-group">
            <label
              htmlFor="wave-reconstruct-notes"
              className="wave-field-label"
            >
              补充说明（可选）
            </label>
            <textarea
              id="wave-reconstruct-notes"
              className="wave-textarea-input"
              value={notes}
              disabled={busy}
              placeholder="补充说明：如改为浅色模式、保留顶部三栏统计卡"
              aria-label="重构补充说明"
              title="重构补充说明"
              data-tip="重构补充说明"
              data-tip-desc="附加主题、配色、文案语言或保留模块的定制要求"
              data-tip-side="top"
              onChange={(ev) => setNotes(ev.target.value)}
              onKeyDown={stopHotkeyPropagation}
              onKeyUp={(ev) => ev.stopPropagation()}
            />
          </div>
        </div>

        <div className="wave-modal-footer">
          <span className="wave-field-hint">
            输出为可编辑原生图层，不会将界面栅格化为死图
          </span>
          <div className="wave-modal-footer-actions">
            <button
              type="button"
              className="wave-b-btn-secondary"
              disabled={busy}
              aria-label="取消重构"
              title="取消"
              data-tip="取消"
              data-tip-desc="取消截图/草图重构并关闭对话框"
              data-tip-side="top"
              onClick={onClose}
            >
              取消
            </button>
            <button
              type="button"
              className="wave-b-btn-primary is-purple"
              disabled={!canSubmit}
              aria-label="开始重构到画布"
              title="开始重构到画布"
              data-tip="开始重构到画布"
              data-tip-desc="发送图片与目标组件库约束，生成可预览采纳的原生重构提案"
              data-tip-side="top"
              onClick={() => {
                if (!attachment) return;
                onSubmit({
                  attachment,
                  sourceKind,
                  ...(targetLibraryId ? { targetLibraryId } : {}),
                  strictness,
                  notes: notes.trim(),
                });
              }}
            >
              <Sparkles size={13} aria-hidden="true" />
              {busy ? "正在重构..." : "开始重构到画布"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

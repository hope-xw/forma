import { mixedCheckbox, onBackdrop } from "./react-events";
import {
  MAX_EXPORT_ROWS,
  useBatchExportModal,
  useExportPanel,
  useExportSuffix,
  type BatchExportModalProps,
  type ExportPanelProps,
  type ExportSuffixProps,
} from "./useExportPanel";

import {
  Download,
  FolderArchive,
  PreviewImage as ImageIcon,
  Minus,
  Plus,
  Scissors,
  X,
} from "./icons";
import type { ExportSetting } from "../domain/document";
import "./figma-panels.css";
export { type ExportPanelProps } from "./useExportPanel";

export { type BatchExportModalProps } from "./useExportPanel";

const SCALE_OPTIONS = [0.5, 1, 1.5, 2, 3, 4] as const;

function ExportSuffix(props: ExportSuffixProps) {
  const {
    handleSuffixKey,
    finishSuffix,
    label,
    scale,
    suffix,
    disabled,
    draft,
    setDraft,
  } = useExportSuffix(props);

  return (
    <input
      type="text"
      aria-label={label}
      placeholder={scale === 1 ? "后缀" : `@${scale}x`}
      data-tip="文件名后缀"
      data-tip-desc="留空跟随倍率，1x 不加后缀。手填后保持不变"
      disabled={disabled}
      maxLength={64}
      value={draft ?? suffix}
      onChange={(ev) => setDraft(ev.currentTarget.value.slice(0, 64))}
      onKeyDown={handleSuffixKey}
      onBlur={finishSuffix}
    />
  );
}

export function ExportPanel(props: ExportPanelProps) {
  const {
    document,
    node,
    onOpenBatchExport,
    previewOpen,
    setPreviewOpen,
    exporting,
    error,
    localBatchOpen,
    setLocalBatchOpen,
    locked,
    hasSavedSettings,
    rows,
    setActiveRow,
    primaryRow,
    filename,
    outputSize,
    previewUrl,
    updateRow,
    addRow,
    removeRow,
    handleExport,
    handleOpenBatch,
  } = useExportPanel(props);

  return (
    <section
      data-inspector-area="assets.export"
      className="fp-section fp-export-section"
      aria-label="导出设置"
    >
      <div className="section-title">
        <span className="fp-section-heading">
          导出
          {hasSavedSettings && rows.length > 1 && (
            <span className="fp-count-pill">{rows.length}</span>
          )}
        </span>
        <div className="section-actions">
          <button
            type="button"
            className={`icon-btn icon-btn-sm ${previewOpen ? "active" : ""}`}
            aria-label="切换导出预览"
            aria-expanded={previewOpen}
            title="预览导出效果"
            data-tip="导出预览"
            data-tip-desc={
              outputSize
                ? outputSize + " px"
                : "展开预览，查看当前规格的输出尺寸"
            }
            data-tip-side="left"
            onClick={() => setPreviewOpen((v) => !v)}
          >
            <ImageIcon size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="批量导出切图与切片"
            title="批量导出…"
            data-tip="批量导出全部切图与切片"
            data-tip-kbd="⇧⌘E"
            data-tip-side="left"
            onClick={handleOpenBatch}
          >
            <FolderArchive size={13} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            disabled={locked || rows.length >= MAX_EXPORT_ROWS}
            aria-label="添加导出配置"
            title="添加导出配置"
            data-tip="添加导出配置"
            data-tip-desc={
              locked
                ? "图层已锁定，无法新增持久化导出配置"
                : rows.length >= MAX_EXPORT_ROWS
                  ? `单图层最多配置 ${MAX_EXPORT_ROWS} 组导出规格`
                  : "新增多倍率或多格式导出预设（如 @2x PNG、SVG）"
            }
            data-tip-side="left"
            onClick={addRow}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>

      <div className="fp-export-rows">
        {rows.map((row, idx) => {
          const isPrimary = idx === 0;
          return (
            <div
              key={row.id}
              className="fp-export-row"
              onFocusCapture={() => setActiveRow(row.id)}
            >
              <select
                aria-label={isPrimary ? "导出倍率" : `导出倍率 ${idx + 1}`}
                disabled={locked}
                value={String(row.scale)}
                onChange={(ev) =>
                  updateRow(idx, { scale: Number(ev.target.value) || 1 })
                }
              >
                {SCALE_OPTIONS.map((s) => (
                  <option key={s} value={String(s)}>
                    {s}x
                  </option>
                ))}
                {!SCALE_OPTIONS.includes(
                  row.scale as (typeof SCALE_OPTIONS)[number],
                ) && <option value={String(row.scale)}>{row.scale}x</option>}
              </select>

              <ExportSuffix
                label={isPrimary ? "导出后缀" : `导出后缀 ${idx + 1}`}
                scale={row.scale}
                suffix={row.suffix}
                disabled={locked}
                commit={(suffix) => updateRow(idx, { suffix })}
              />

              <select
                aria-label={isPrimary ? "导出格式" : `导出格式 ${idx + 1}`}
                disabled={locked}
                value={row.format}
                onChange={(ev) =>
                  updateRow(idx, {
                    format: ev.target.value as ExportSetting["format"],
                  })
                }
              >
                <option value="png">PNG</option>
                <option value="jpeg">JPG</option>
                <option value="webp">WebP</option>
                <option value="svg">SVG</option>
              </select>

              <button
                type="button"
                className="icon-btn icon-btn-sm"
                disabled={locked || !hasSavedSettings}
                aria-label={
                  isPrimary ? "移除导出配置" : `移除导出配置 ${idx + 1}`
                }
                title="移除导出配置"
                data-tip="移除导出配置"
                data-tip-desc={
                  !hasSavedSettings
                    ? "默认单次导出行不可删除"
                    : "移除此条导出规格"
                }
                data-tip-side="left"
                onClick={() => removeRow(idx)}
              >
                <Minus size={13} />
              </button>
            </div>
          );
        })}
      </div>

      {previewOpen && (
        <div className="fp-export-preview-box">
          <div className="fp-export-preview-stage">
            {previewUrl ? (
              <img src={previewUrl} alt={`${node.name} 导出预览`} />
            ) : (
              <span className="fp-empty-inline">无法生成预览</span>
            )}
          </div>
          <div className="fp-export-preview-meta">
            <span className="truncate" data-tip={filename}>
              {filename}
            </span>
            <span>
              {primaryRow.format.toUpperCase()} @{primaryRow.scale}x
              {outputSize && " · " + outputSize}
            </span>
          </div>
        </div>
      )}

      <button
        type="button"
        className="fp-export-primary-btn"
        aria-label="导出所选图层"
        title="导出所选图层"
        data-tip="导出所选图层"
        data-tip-desc={
          rows.length > 1
            ? `将 ${rows.length} 组导出规格打包为 ZIP 下载`
            : `下载 ${filename}`
        }
        data-tip-side="top"
        disabled={exporting}
        onClick={() => void handleExport()}
      >
        <Download size={13} aria-hidden="true" />
        {exporting
          ? "正在导出…"
          : rows.length > 1
            ? `导出 ${node.name} (${rows.length} 项 ZIP)`
            : `导出 ${node.name}`}
      </button>

      {error && (
        <div className="fp-export-error" role="alert">
          {error}
        </div>
      )}

      {!onOpenBatchExport && (
        <BatchExportModal
          open={localBatchOpen}
          document={document}
          onClose={() => setLocalBatchOpen(false)}
        />
      )}
    </section>
  );
}

export function BatchExportModal(props: BatchExportModalProps) {
  const model = useBatchExportModal(props);
  if (!model) return null;
  const {
    onClose,
    dialogRef,
    targets,
    selectedPaths,
    busy,
    error,
    selectedTargets,
    allChecked,
    toggleAll,
    toggleOne,
    handleBatchDownload,
  } = model;

  return (
    <div className="modal-backdrop" onMouseDown={onBackdrop(onClose)}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="批量导出素材"
        tabIndex={-1}
        className="fp-modal-dialog"
      >
        <div className="fp-modal-header">
          <div className="fp-panel-title">
            <FolderArchive size={15} aria-hidden="true" />
            <strong>批量导出素材</strong>
            <span className="fp-count-pill">{targets.length}</span>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            aria-label="关闭批量导出"
            title="关闭批量导出"
            data-tip="关闭"
            data-tip-kbd="Esc"
            data-tip-side="left"
            onClick={onClose}
          >
            <X size={14} />
          </button>
        </div>

        {targets.length > 0 && (
          <div className="fp-modal-toolbar">
            <label className="compact-check" style={{ marginTop: 0 }}>
              <input
                type="checkbox"
                ref={mixedCheckbox(!allChecked && selectedTargets.length > 0)}
                checked={allChecked}
                onChange={toggleAll}
              />
              全选（已选 {selectedTargets.length} / {targets.length} 项）
            </label>
            <span>名称含 / 将自动生成子文件夹</span>
          </div>
        )}

        <div className="fp-modal-body">
          {targets.length === 0 ? (
            <div className="fp-empty-state">
              <FolderArchive
                size={24}
                className="fp-empty-state-icon"
                aria-hidden="true"
              />
              <strong>暂无待批量导出的图层或切片</strong>
              <p>
                在右侧「导出」面板为图层点击 + 添加导出配置，或使用切片工具 (S)
                框选需要切图的区域
              </p>
            </div>
          ) : (
            <div className="fp-batch-list">
              {targets.map((target) => {
                const checked = selectedPaths.has(target.path);
                return (
                  <label
                    key={target.path}
                    className={`fp-batch-item ${checked ? "is-selected" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(target.path)}
                    />
                    <div className="fp-batch-item-info">
                      <span className="fp-batch-filename truncate">
                        {target.path}
                      </span>
                      <span className="fp-batch-sub truncate">
                        来源图层：{target.nodeName}
                      </span>
                    </div>
                    <div className="fp-batch-badges">
                      {target.nodeType === "slice" && (
                        <span className="fp-format-badge is-slice">
                          <Scissors size={10} aria-hidden="true" /> 切片
                        </span>
                      )}
                      <span className="fp-format-badge">@{target.scale}x</span>
                      <span className="fp-format-badge">{target.format}</span>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          {error && (
            <div className="fp-export-error" role="alert">
              {error}
            </div>
          )}
        </div>

        <div className="fp-modal-footer">
          <button type="button" className="fp-scale-exit" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            className="primary fp-scale-apply"
            style={{ flex: "0 0 auto" }}
            disabled={busy || selectedTargets.length === 0}
            onClick={() => void handleBatchDownload()}
          >
            <Download size={13} aria-hidden="true" />
            {busy ? "正在打包 ZIP…" : `导出 ZIP (${selectedTargets.length} 项)`}
          </button>
        </div>
      </div>
    </div>
  );
}

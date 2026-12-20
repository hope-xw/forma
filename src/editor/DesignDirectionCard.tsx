import { openPicker } from "./react-events";
import {
  useDesignDirectionCard,
  DESIGN_DIRECTION_PRESETS,
  type DesignDirectionCardProps,
} from "./useDesignDirectionCard";
import {
  BookOpen,
  Check,
  ChevronRight,
  Download,
  LoaderCircle,
  Sparkles,
  Upload,
} from "./icons";
import "./agent-wave-a.css";

export { type DesignDirectionDraft } from "./agent/models";
export { type DesignDirectionPreset } from "./useDesignDirectionCard";

export { DESIGN_DIRECTION_PRESETS } from "./useDesignDirectionCard";

export { type DesignDirectionCardProps } from "./useDesignDirectionCard";

/** Collapsible DESIGN.md art-direction card embedded in AgentPanel. */
export function DesignDirectionCard(props: DesignDirectionCardProps) {
  const {
    editInstructions,
    disabled,
    busy,
    onExtractFromDocument,
    expanded,
    setExpanded,
    markdown,
    presetId,
    extracting,
    feedback,
    fileInputRef,
    lineCount,
    isDirty,
    badgeText,
    handleSelectPreset,
    handleExtract,
    handleImportFile,
    handleExport,
    handleSave,
  } = useDesignDirectionCard(props);

  return (
    <section className="wave-direction-card" aria-label="DESIGN.md 美术指导">
      <div className="wave-direction-bar">
        <button
          type="button"
          className="wave-direction-toggle"
          aria-expanded={expanded}
          aria-label={
            expanded ? "收起 DESIGN.md 美术指导" : "展开 DESIGN.md 美术指导"
          }
          title="DESIGN.md 美术指导"
          data-tip="DESIGN.md 美术指导"
          data-tip-desc="设定全局排版、色彩与布局约束，所有 AI 生成将自动遵循"
          data-tip-side="bottom"
          onClick={() => setExpanded((prev) => !prev)}
        >
          <BookOpen
            size={13}
            className="wave-direction-toggle-icon"
            aria-hidden="true"
          />
          <span className="wave-direction-title">DESIGN.md 美术指导</span>
          <span
            className={`wave-direction-badge ${lineCount > 0 ? "is-active" : ""}`}
          >
            {badgeText}
          </span>
          <ChevronRight
            size={13}
            className={`wave-direction-chevron ${expanded ? "is-open" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {expanded && (
        <div className="wave-direction-drawer">
          <div
            className="wave-direction-presets"
            role="group"
            aria-label="美术指导风格预设"
          >
            {DESIGN_DIRECTION_PRESETS.map((preset) => {
              const active = presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={disabled || busy}
                  aria-pressed={active}
                  aria-label={`选择预设：${preset.label}`}
                  title={preset.desc}
                  data-tip={preset.label}
                  data-tip-desc={preset.desc}
                  data-tip-side="top"
                  className={`wave-direction-chip ${active ? "is-active" : ""}`}
                  onClick={() => handleSelectPreset(preset)}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <textarea
            className="wave-direction-textarea"
            aria-label="编辑 DESIGN.md 美术指导"
            data-tip="DESIGN.md 内容"
            data-tip-desc="支持 Markdown 编写色板、字体、圆角与组件复用规范（上限 32,000 字）"
            data-tip-side="left"
            disabled={disabled || busy}
            maxLength={32000}
            placeholder={
              "在此编写文档级 DESIGN.md 美术指导，或点击上方预设 / 从当前画布提取…"
            }
            value={markdown}
            onChange={(event) => editInstructions(event.target.value)}
          />

          <div className="wave-direction-meta">
            <span>
              {lineCount} 行 · {markdown.length.toLocaleString()} / 32,000 字
            </span>
            <span>{feedback || (isDirty ? "有未应用改动" : "已同步文档")}</span>
          </div>

          <div className="wave-direction-actions">
            <button
              type="button"
              className="wave-btn-secondary wave-btn-sm"
              disabled={
                disabled || busy || extracting || !onExtractFromDocument
              }
              aria-label="从当前画布提取美术指导"
              title="从当前画布提取"
              data-tip="从当前画布提取"
              data-tip-desc="读取画布色板、圆角、间距与字体变量自动生成 DESIGN.md"
              data-tip-side="top"
              onClick={handleExtract}
            >
              {extracting ? (
                <LoaderCircle size={11} className="agent-spin" />
              ) : (
                <Sparkles size={11} />
              )}
              从当前画布提取
            </button>

            <button
              type="button"
              className="wave-btn-secondary wave-btn-sm"
              disabled={disabled || busy}
              aria-label="导入 .md 美术指导文件"
              title="导入 .md"
              data-tip="导入 .md"
              data-tip-desc="从本地导入 DESIGN.md 或纯文本规范文件"
              data-tip-side="top"
              onClick={openPicker(fileInputRef)}
            >
              <Upload size={11} />
              导入 .md
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.txt"
              hidden
              aria-label="选择 DESIGN.md 文件"
              onChange={handleImportFile}
            />

            <button
              type="button"
              className="wave-btn-ghost wave-btn-sm"
              disabled={disabled || busy}
              aria-label="导出 DESIGN.md 文件"
              title="导出 DESIGN.md"
              data-tip="导出"
              data-tip-desc="将当前美术指导下载为本地 DESIGN.md 文件"
              data-tip-side="top"
              onClick={handleExport}
            >
              <Download size={11} />
              导出
            </button>

            <div className="wave-direction-actions-right">
              <button
                type="button"
                className="wave-btn-primary is-purple wave-btn-sm"
                disabled={disabled || busy}
                aria-label="应用美术指导到文档"
                title="应用到文档"
                data-tip="应用到文档"
                data-tip-desc="保存为文档级 DESIGN.md 并纳入一步撤销历史"
                data-tip-side="top"
                onClick={handleSave}
              >
                <Check size={11} />
                应用到文档
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

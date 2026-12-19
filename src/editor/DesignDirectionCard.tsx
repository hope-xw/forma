import { useEffect, useRef, useState, type ChangeEvent } from "react";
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

export interface DesignDirectionDraft {
  markdown: string;
  presetId?: string;
  updatedAt?: string;
}

export interface DesignDirectionPreset {
  id: string;
  label: string;
  desc: string;
  markdown: string;
}

export const DESIGN_DIRECTION_PRESETS: readonly DesignDirectionPreset[] = [
  {
    id: "minimal-whitespace",
    label: "极简留白",
    desc: "克制中性灰底、大呼吸留白与 1px 细描边层次",
    markdown: [
      "# DESIGN.md — 极简留白",
      "",
      "## 色彩与表面",
      "- 主画布采用柔和冷灰 (#F7F8FA)，卡片纯白 (#FFFFFF) 配合 1px 细描边 (#E5E7EB)",
      "- 主强调色保持克制单色 (#18181B / #0D99FF)，严禁高饱和渐变堆砌",
      "",
      "## 排版与节奏",
      "- 标题与正文保留清晰字重阶梯，大号留白优先于分割线",
      "- 容器内边距 >= 20px，卡片圆角统一 12px，保持呼吸感",
    ].join("\n"),
  },
  {
    id: "dense-saas",
    label: "高密 SaaS",
    desc: "紧凑信息密度、高对比表格与清晰操作区隔",
    markdown: [
      "# DESIGN.md — 高密 SaaS",
      "",
      "## 信息密度与栅格",
      "- 采用 8px 紧凑网格，卡片内边距 12–16px，区块间距 12px",
      "- 数据指标使用等宽数字 (tabular-nums)，状态标签与操作按钮同行对齐",
      "",
      "## 交互与色彩",
      "- 主操作蓝 (#0D99FF)，成功绿 (#14AE5C)，警告琥珀与危险红清晰区分",
      "- 圆角收紧至 6–8px，优先使用边框与浅底色区隔层级而非重阴影",
    ].join("\n"),
  },
  {
    id: "warm-editorial",
    label: "暖调刊物",
    desc: "暖米纸张肌理、衬线标题对比与杂志级版式",
    markdown: [
      "# DESIGN.md — 暖调刊物",
      "",
      "## 品牌质感",
      "- 暖米色纸张底 (#FAF7F2)，深炭墨文字 (#1F1B18)，陶土/焦糖点缀色 (#B85D3B)",
      "- 大标题采用优雅衬线排版气质，配合精细的字距与行高控制",
      "",
      "## 版式构图",
      "- 强调非对称留白与跨栏标题，图片采用 4:3 或 16:9 清晰裁切",
      "- 减少生硬投影，使用极细暖灰分隔线建立阅读秩序",
    ].join("\n"),
  },
  {
    id: "dark-tech",
    label: "深色科技",
    desc: "深邃炭黑层次、冷光微边框与高精度工程质感",
    markdown: [
      "# DESIGN.md — 深色科技",
      "",
      "## 暗色层级",
      "- 背景深炭 (#0F1117)，面板表面 (#171A23) 与输入槽 (#1F2430) 逐级提亮",
      "- 使用 1px 半透明冷白边框建立精密轮廓，避免大面积刺眼纯白",
      "",
      "## 光感与强调",
      "- 紫蓝冷光主色 (#9747FF / #0D99FF)，重点数据与核心 CTA 保留高对比度",
      "- 关键数值、代码或版本号采用等宽字体增强工程可信度",
    ].join("\n"),
  },
];

export interface DesignDirectionCardProps {
  value: DesignDirectionDraft | null;
  defaultExpanded?: boolean;
  disabled?: boolean;
  busy?: boolean;
  onSave: (draft: DesignDirectionDraft) => void;
  onExtractFromDocument?: () =>
    | Promise<DesignDirectionDraft | string | void>
    | DesignDirectionDraft
    | string
    | void;
}

function countNonEmptyLines(markdown: string): number {
  const trimmed = markdown.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
}

/** Collapsible DESIGN.md art-direction card embedded in AgentPanel. */
export function DesignDirectionCard({
  value,
  defaultExpanded = false,
  disabled = false,
  busy = false,
  onSave,
  onExtractFromDocument,
}: DesignDirectionCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [markdown, setMarkdown] = useState(value?.markdown ?? "");
  const [presetId, setPresetId] = useState<string | undefined>(value?.presetId);
  const [extracting, setExtracting] = useState(false);
  const [feedback, setFeedback] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setMarkdown(value?.markdown ?? "");
    setPresetId(value?.presetId);
  }, [value?.markdown, value?.presetId, value?.updatedAt]);

  const activePreset = DESIGN_DIRECTION_PRESETS.find((p) => p.id === presetId);
  const lineCount = countNonEmptyLines(markdown);
  const savedMarkdown = value?.markdown ?? "";
  const isDirty = markdown !== savedMarkdown || presetId !== value?.presetId;

  const badgeText = activePreset
    ? `${activePreset.label} · ${lineCount} 行`
    : lineCount > 0
      ? `${lineCount} 行`
      : "未设定";

  const handleSelectPreset = (preset: DesignDirectionPreset) => {
    if (disabled || busy) return;
    setMarkdown(preset.markdown);
    setPresetId(preset.id);
    setFeedback(`已载入「${preset.label}」模板`);
  };

  const handleExtract = async () => {
    if (!onExtractFromDocument || disabled || busy || extracting) return;
    setExtracting(true);
    setFeedback("");
    try {
      const result = await onExtractFromDocument();
      if (typeof result === "string") {
        setMarkdown(result);
        setPresetId(undefined);
        setFeedback("已从当前画布提取风格指南");
      } else if (result && typeof result === "object") {
        setMarkdown(result.markdown);
        setPresetId(result.presetId);
        setFeedback("已从当前画布提取风格指南");
      }
    } finally {
      setExtracting(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    const text = await file.text();
    const nextMarkdown = text.slice(0, 32000);
    setMarkdown(nextMarkdown);
    setPresetId(undefined);
    setFeedback(`已导入 ${file.name}`);
  };

  const handleExport = () => {
    if (typeof document === "undefined" || typeof URL === "undefined") return;
    const content = markdown.trim()
      ? markdown
      : "# DESIGN.md\n\n尚未填写美术指导内容。\n";
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "DESIGN.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setFeedback("已导出 DESIGN.md");
  };

  const handleSave = () => {
    if (disabled || busy) return;
    onSave({
      markdown: markdown.slice(0, 32000),
      presetId,
      updatedAt: new Date().toISOString(),
    });
    setFeedback("已应用到当前文档");
  };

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
            onChange={(e) => {
              setMarkdown(e.target.value);
              setPresetId(undefined);
              if (feedback) setFeedback("");
            }}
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
              onClick={() => fileInputRef.current?.click()}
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

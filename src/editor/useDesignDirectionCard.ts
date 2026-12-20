import { useEditorPort } from "./useEditorPort";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import type { DesignDirectionDraft } from "./agent/models";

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

export function useDesignDirectionCard({
  value,
  defaultExpanded = false,
  disabled = false,
  busy = false,
  onSave,
  onExtractFromDocument,
}: DesignDirectionCardProps) {
  const host = useEditorPort("host");
  const { download } = useEditorPort("files");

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
    const text = await host.readText(file);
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
    download("DESIGN.md", content, "text/markdown;charset=utf-8");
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
  return {
    editInstructions(value: string) {
      setMarkdown(value);
      setPresetId(undefined);
      if (feedback) setFeedback("");
    },

    disabled,
    busy,
    onExtractFromDocument,
    expanded,
    setExpanded,
    markdown,
    setMarkdown,
    presetId,
    setPresetId,
    extracting,
    feedback,
    setFeedback,
    fileInputRef,
    lineCount,
    isDirty,
    badgeText,
    handleSelectPreset,
    handleExtract,
    handleImportFile,
    handleExport,
    handleSave,
  };
}

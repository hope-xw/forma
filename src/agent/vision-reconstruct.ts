import type { VariableValue } from "../domain/design-system-schema";
import type { DesignDocument } from "../domain/document";
import type { ComponentLibrary } from "../domain/library-schema";

export type ReconstructSourceKind = "screenshot" | "sketch";
export type ReconstructComponentStrictness = "strict-library" | "hybrid-native";

export interface VisionReconstructInput {
  sourceKind: ReconstructSourceKind;
  targetLibrary?: ComponentLibrary;
  document: DesignDocument;
  notes?: string;
  strictness?: ReconstructComponentStrictness;
}

function formatVariableValue(value: VariableValue | undefined): string {
  if (value === undefined) return "";
  if (typeof value === "object" && value !== null && "alias" in value) {
    return `alias(${value.alias})`;
  }
  return String(value);
}

function summarizeLibraryTokens(library: ComponentLibrary): string[] {
  const ds = library.designSystem;
  if (!ds) return [];
  const lines: string[] = [];
  const collections = Object.values(ds.collections);
  const variables = Object.values(ds.variables);
  const styles = Object.values(ds.styles);

  if (collections.length > 0) {
    lines.push(
      `主题集合：${collections
        .slice(0, 8)
        .map((c) => `${c.name}[${c.modes.map((m) => m.name).join("/")}]`)
        .join("、")}`,
    );
  }
  if (variables.length > 0) {
    lines.push(
      "设计 Token 变量（优先复用）：",
      ...variables.slice(0, 36).map((v) => {
        const col = ds.collections[v.collectionId];
        const firstModeId = col?.defaultModeId ?? Object.keys(v.values)[0];
        const sample = firstModeId
          ? formatVariableValue(v.values[firstModeId])
          : "";
        const syntax = v.codeSyntax ? ` · code: ${v.codeSyntax}` : "";
        return `  - ${v.name} (${v.type}${sample ? ` = ${sample}` : ""}${syntax})`;
      }),
    );
    if (variables.length > 36) {
      lines.push(
        `  - ...其余 ${variables.length - 36} 个变量请沿用同一命名体系`,
      );
    }
  }
  if (styles.length > 0) {
    lines.push(
      `可复用样式（Styles）：${styles
        .slice(0, 20)
        .map((s) => `${s.name}(${s.kind})`)
        .join("、")}`,
    );
  }
  return lines;
}

function summarizeLibraryComponents(library: ComponentLibrary): string[] {
  const lines: string[] = [
    `目标组件库：${library.name} (libraryId: "${library.id}", 共 ${library.components.length} 个组件)`,
  ];
  if (library.description) {
    lines.push(`组件库简介：${library.description}`);
  }
  if (library.aiGuide?.summary) {
    lines.push(`组件库 AI 指南：${library.aiGuide.summary}`);
  }
  if (library.aiGuide?.visualPrinciples?.length) {
    lines.push(
      `视觉原则：${library.aiGuide.visualPrinciples.slice(0, 6).join("；")}`,
    );
  }
  if (library.aiGuide?.compositionRules?.length) {
    lines.push(
      `组合规则：${library.aiGuide.compositionRules.slice(0, 6).join("；")}`,
    );
  }

  lines.push(
    "可用组件清单（重构时使用 data-forma-component / data-forma-variant 绑定实例）：",
  );
  for (const comp of library.components.slice(0, 50)) {
    const variants = comp.variants
      .slice(0, 8)
      .map((v) => `${v.id}(${v.name})`)
      .join(", ");
    const exposed = (comp.exposed ?? [])
      .slice(0, 8)
      .map((p) => `${p.name}:${p.kind}`)
      .join(", ");
    const tier = comp.assetTier ? `[${comp.assetTier}] ` : "";
    const hint = comp.aiHints?.whenToUse
      ? ` — 适用: ${comp.aiHints.whenToUse}`
      : "";
    lines.push(
      `  - data-forma-component="${comp.id}" | ${tier}${comp.name} (${comp.category}) | variants: [${variants}]${exposed ? ` | props: [${exposed}]` : ""}${hint}`,
    );
  }
  if (library.components.length > 50) {
    lines.push(`  - ...其余 ${library.components.length - 50} 个组件`);
  }

  lines.push(...summarizeLibraryTokens(library));
  return lines;
}

/**
 * Build a structured Vision-to-Forma reconstruction prompt that maps uploaded screenshots
 * or hand-drawn sketches into 100% editable native Forma layers and target-library component instances.
 */
export function buildVisionReconstructPrompt(input: VisionReconstructInput): {
  prompt: string;
  systemHints: string[];
  unmatchedSlotsHint: string;
} {
  const strictness: ReconstructComponentStrictness =
    input.strictness ?? "hybrid-native";
  const hasLibrary = Boolean(input.targetLibrary);

  const sourceDirective =
    input.sourceKind === "sketch"
      ? [
          "### 输入源特征：白板 / 手绘线框草图（Sketch-to-UI）",
          "- 从草图结构中识别信息层级、区块划分、导航/表单/卡片意图，并自动规整为干净的 8pt 间距网格（如外边距 24px、区块间距 16px–24px、元素间距 8px–12px）。",
          "- 自动补全合理对齐、可读字号层级（标题 / 正文 / 辅助说明）、均衡内边距以及贴合业务语境的真实中文/英文占位文案，不要保留草图式的歪斜几何或无意义占位符。",
        ]
      : [
          "### 输入源特征：竞品截图 / 视觉稿（Screenshot-to-UI）",
          "- 精准还原截面的视觉节奏、栏位结构、卡片密度、信息层级与明暗对比关系。",
          "- 将截图中的控件语义与色板/字号重映射到目标组件库与设计 Token 上，输出结构清晰的自动布局画板，而非像素贴图。",
        ];

  const reconstructionRules = [
    "### Forma 原生重构与结构规范（必须遵守）",
    "- 优先调用 `propose_html_design`（HTML-First）或 `propose_design_changes`（Blueprint）生成 **100% 可编辑的原生 Forma 图层**（自动布局 `frame`、可编辑 `text`、交互 `button` 与组件实例）。",
    "- 严禁将整张界面或文字区域输出为扁平图片、严禁使用无语义的占位矩形堆砌替代真实文本与组件结构。",
    hasLibrary
      ? `- 当画面中的按钮、输入框、卡片、导航栏、标签、弹窗、列表项等元素与目标组件库匹配时，必须在 HTML 中显式标注 \`data-forma-component="<componentId>"\` 与 \`data-forma-variant="<variantId>"\`（以及对应文本/可见性覆盖），使其在 Forma 画布中直接实例化为可切换变体的受保护组件实例（libraryId: "${input.targetLibrary!.id}"）。`
      : "- 当前未绑定外部组件库，请使用规范的语义化自动布局容器（row / column / grid）、圆角卡片、按钮与文档 Token 构建整洁的原生 Forma 组件结构。",
  ];

  const unmatchedSlotsHint = hasLibrary
    ? strictness === "strict-library"
      ? `严格映射模式：所有标准交互控件与展示模块均优先映射为 "${input.targetLibrary!.name}" 的 \`data-forma-component\` 实例；仅当截图/草图中存在目标库完全未覆盖的复合业务容器时，才使用最少量的原生自动布局 \`frame\` 作为布局骨架并绑定同一套设计 Token。`
      : `混排模式（组件库 + 原生自定义）：标准基础控件与可复用区块映射为 "${input.targetLibrary!.name}" 的 \`data-forma-component\` 实例；对于页面特有的品牌头图、数据概览卡或自定义异形组合模块，使用原生自动布局 \`frame\` / \`text\` / \`button\` 构建并严格对齐目标库的色彩、字体与间距 Token。`
    : "纯原生模式：未指定目标组件库，所有界面模块均直接重构为带自动布局、语义命名和 Token 绑定的原生 Forma 图层。";

  const libraryLines = input.targetLibrary
    ? summarizeLibraryComponents(input.targetLibrary)
    : [];

  const directionMarkdown = input.document.designDirection?.markdown?.trim();
  const docTokenEntries = Object.values(input.document.tokens ?? {});

  const sections: string[] = [
    input.sourceKind === "sketch"
      ? "请根据用户附带的白板/手绘草图，在当前 Forma 文档中语义成稿并重建为完整可编辑的原生设计画板。"
      : "请根据用户附带的参考界面截图，在当前 Forma 文档中执行高保真设计重构，并映射为可编辑的原生图层与组件实例。",
    "",
    ...sourceDirective,
    "",
    ...reconstructionRules,
    "",
    `### 组件映射严格度：${strictness === "strict-library" ? "严格映射组件实例 (strict-library)" : "组件库 + 原生自定义模块混排 (hybrid-native)"}`,
    `- ${unmatchedSlotsHint}`,
  ];

  if (libraryLines.length > 0) {
    sections.push("", "### 目标组件库与 Token 上下文", ...libraryLines);
  }

  if (directionMarkdown) {
    sections.push(
      "",
      "### 当前文档 DESIGN.md 设计方向（必须兼顾）",
      directionMarkdown.slice(0, 4000),
    );
  }

  if (docTokenEntries.length > 0) {
    sections.push(
      "",
      `### 当前文档色板 Token（${docTokenEntries.length} 个）`,
      docTokenEntries
        .slice(0, 20)
        .map((t) => `${t.name}: ${t.value}`)
        .join(" | "),
    );
  }

  const notes = input.notes?.trim();
  if (notes) {
    sections.push("", "### 设计师补充说明", notes);
  }

  const systemHints = [
    `sourceKind=${input.sourceKind}`,
    `strictness=${strictness}`,
    input.targetLibrary
      ? `targetLibrary=${input.targetLibrary.id}:${input.targetLibrary.name}`
      : "targetLibrary=none",
    "output=editable-native-forma-layers(propose_html_design|propose_design_changes)",
    ...(directionMarkdown ? ["respectDocumentDesignDirection=true"] : []),
  ];

  return {
    prompt: sections.join("\n").trim(),
    systemHints,
    unmatchedSlotsHint,
  };
}

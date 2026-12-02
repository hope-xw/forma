import { z } from "zod";
import { hexToHsv } from "./color";
import { resolveVariable } from "./design-system";
import type { DesignDocument } from "./document";

export const styleTokensSchema = z.object({
  density: z.number().min(0.5).max(2).default(1),
  radiusScale: z.number().min(0).max(2.5).default(1),
  saturation: z.number().min(0.2).max(1.8).default(1),
  primaryHueShift: z.number().min(-180).max(180).default(0),
  fontMood: z
    .enum(["modern", "editorial", "mono", "playful"])
    .default("modern"),
});

export const designDirectionSchema = z.object({
  markdown: z.string().max(32_000),
  presetId: z.string().max(64).optional(),
  styleTokens: styleTokensSchema.optional(),
  updatedAt: z.string().max(64).optional(),
});

export type StyleTokenSliders = z.infer<typeof styleTokensSchema>;
export type FontMood = StyleTokenSliders["fontMood"];
export type DesignDirectionSpec = z.infer<typeof designDirectionSchema>;

export const FONT_MOOD_FAMILIES: Record<
  FontMood,
  { label: string; heading: string; body: string }
> = {
  modern: {
    label: "现代无衬线 (Modern)",
    heading:
      "'Inter', 'SF Pro Display', 'PingFang SC', -apple-system, sans-serif",
    body: "'Inter', 'SF Pro Text', 'PingFang SC', -apple-system, sans-serif",
  },
  editorial: {
    label: "编辑部衬线 (Editorial)",
    heading: "'Songti SC', 'Noto Serif SC', 'Playfair Display', Georgia, serif",
    body: "'PingFang SC', 'SF Pro Text', -apple-system, sans-serif",
  },
  mono: {
    label: "等宽工程 (Mono)",
    heading: "'JetBrains Mono', 'SF Mono', ui-monospace, monospace",
    body: "'JetBrains Mono', 'SF Mono', 'PingFang SC', ui-monospace, monospace",
  },
  playful: {
    label: "圆润亲和 (Playful)",
    heading:
      "'Nunito', 'Fredoka', 'PingFang SC', 'Hiragino Maru Gothic ProN', sans-serif",
    body: "'Nunito', 'PingFang SC', 'SF Pro Text', -apple-system, sans-serif",
  },
};

export interface DesignDirectionPreset {
  id: string;
  name: string;
  description: string;
  markdown: string;
  styleTokens: StyleTokenSliders;
}

export const DESIGN_DIRECTION_PRESETS: readonly DesignDirectionPreset[] = [
  {
    id: "swiss-minimal",
    name: "Swiss Minimal",
    description: "克制网格秩序、高对比黑白灰与精准留白",
    styleTokens: {
      density: 1.15,
      radiusScale: 0.5,
      saturation: 0.75,
      primaryHueShift: 0,
      fontMood: "modern",
    },
    markdown: [
      "# DESIGN.md — Swiss Minimal",
      "",
      "## Art Direction",
      "- Clarity through strict modular alignment, generous whitespace, and crisp typographic hierarchy.",
      "- Let negative space and hairline 1px borders structure content instead of heavy drop shadows.",
      "",
      "## Palette",
      "- Canvas / Surface: `#FFFFFF` / `#F8FAFC`",
      "- Primary Ink: `#0F172A` · Secondary Ink: `#475569`",
      "- Single Accent: `#111827` or `#2563EB` reserved strictly for primary CTAs",
      "",
      "## Typography & Geometry",
      "- Display & Body: Inter / SF Pro / PingFang SC with tight display tracking and tabular numbers",
      "- Corner Radius: crisp `4px–8px` cards and buttons; zero decorative clutter",
      "- Spacing Rhythm: 8pt grid (`24px` outer padding, `16px–24px` section rhythm)",
    ].join("\n"),
  },
  {
    id: "saas-pro",
    name: "SaaS Pro",
    description: "Linear / Vercel 式高效率工具界面，层次分明",
    styleTokens: {
      density: 0.9,
      radiusScale: 1,
      saturation: 1,
      primaryHueShift: 0,
      fontMood: "modern",
    },
    markdown: [
      "# DESIGN.md — SaaS Pro",
      "",
      "## Art Direction",
      "- High-clarity productivity workspace with layered surfaces, compact density, and crisp interactive states.",
      "- Prioritize scannability: clear KPI cards, status pills, keyboard-first actions, and balanced table rhythm.",
      "",
      "## Palette",
      "- Background: `#F8FAFC` · Elevated Card: `#FFFFFF` · Border: `#E2E8F0`",
      "- Brand Primary: `#635BFF` · Info: `#0D99FF` · Success: `#10B981`",
      "- Text Primary: `#0F172A` · Text Muted: `#64748B`",
      "",
      "## Typography & Geometry",
      "- Sans UI Stack with crisp medium/semibold headings and `13px–14px` dense metadata",
      "- Corner Radius: `8px` controls, `12px` cards, `999px` status badges",
      "- Spacing Rhythm: compact `12px–16px` card padding and `8px–12px` control gaps",
    ].join("\n"),
  },
  {
    id: "editorial-warm",
    name: "Editorial Warm",
    description: "Aesop / Kinfolk 式杂志排版、暖纸质表面与衬线标题",
    styleTokens: {
      density: 1.25,
      radiusScale: 0.75,
      saturation: 0.85,
      primaryHueShift: 0,
      fontMood: "editorial",
    },
    markdown: [
      "# DESIGN.md — Editorial Warm",
      "",
      "## Art Direction",
      "- Warm tactile editorial sensibility pairing high-contrast serif headlines with calm, breathable layouts.",
      "- Use photography with natural lighting and generous breathing room around stories and quotes.",
      "",
      "## Palette",
      "- Paper Surface: `#FAF7F2` · Card Cream: `#F3EDE2` · Hairline: `#E5DDD0`",
      "- Ink Primary: `#1F1A17` · Secondary Warm Gray: `#6B6257`",
      "- Accent Terracotta / Bronze: `#9A5B32`",
      "",
      "## Typography & Geometry",
      "- Display Headings: Songti SC / Noto Serif SC / Georgia (`24px–36px`)",
      "- Body Copy: PingFang SC / SF Pro Text (`15px`, `1.5x` line-height)",
      "- Corner Radius: understated `4px–10px`; wide `24px–32px` section padding",
    ].join("\n"),
  },
  {
    id: "dark-neon",
    name: "Dark Neon",
    description: "暗黑沉浸玻璃拟态、高饱和冷冽霓虹强调色",
    styleTokens: {
      density: 1,
      radiusScale: 1.25,
      saturation: 1.25,
      primaryHueShift: 0,
      fontMood: "mono",
    },
    markdown: [
      "# DESIGN.md — Dark Neon",
      "",
      "## Art Direction",
      "- Deep obsidian surfaces with subtle translucent glass layers, luminous 1px rim highlights, and high-energy accents.",
      "- Maintain >= 7:1 contrast on primary text over dark gradients.",
      "",
      "## Palette",
      "- Deep Canvas: `#090D16` · Elevated Surface: `#111827` · Glass Border: `#1E293B`",
      "- Neon Accent: `#22D3EE` · Secondary Violet: `#8B5CF6`",
      "- Foreground Ink: `#F8FAFC` · Muted Slate: `#94A3B8`",
      "",
      "## Typography & Geometry",
      "- Mono-accented headings & tabular readouts paired with crisp sans body",
      "- Corner Radius: `14px–20px` cards, `999px` floating glass pills",
      "- Spacing Rhythm: `16px–20px` padding with subtle backdrop blur",
    ].join("\n"),
  },
];

function detectFontMoodFromFamilies(families: string[]): FontMood {
  const joined = families.join(" ").toLowerCase();
  if (/mono|courier|consolas|menlo|jetbrains|fira code/.test(joined))
    return "mono";
  if (/serif|songti|georgia|playfair|times|garamond|mincho/.test(joined))
    return "editorial";
  if (/nunito|fredoka|quicksand|rounded|maru|comic/.test(joined))
    return "playful";
  return "modern";
}

function topEntries(counts: Map<string, number>, limit: number): string[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key]) => key);
}

function median(values: number[], fallback: number): number {
  if (!values.length) return fallback;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Inspect active designSystem variables, tokens, and canvas nodes to synthesize
 * a concise, editable DESIGN.md specification for the document.
 */
export function extractDesignDirectionFromDocument(
  doc: DesignDocument,
): DesignDirectionSpec {
  const colorCounts = new Map<string, number>();
  const surfaceCounts = new Map<string, number>();
  const textCounts = new Map<string, number>();
  const fontFamilies: string[] = [];
  const radii: number[] = [];
  const paddings: number[] = [];
  const gaps: number[] = [];

  const bump = (map: Map<string, number>, value: string, weight = 1) => {
    const normalized = value.toUpperCase();
    map.set(normalized, (map.get(normalized) ?? 0) + weight);
  };

  for (const node of doc.nodes) {
    const s = node.style;
    if (node.type === "frame" || node.type === "rectangle") {
      if (s.fillOpacity !== 0) {
        bump(surfaceCounts, s.fill);
        bump(colorCounts, s.fill);
      }
      if (s.radius < 999) radii.push(s.radius);
    }
    if (node.type === "button") {
      if (s.fillOpacity !== 0) bump(colorCounts, s.fill, 2);
      if (s.colorOpacity !== 0) bump(textCounts, s.color);
      if (s.radius < 999) radii.push(s.radius);
    }
    if (node.type === "text") {
      if (s.colorOpacity !== 0) bump(textCounts, s.color);
    }
    if (node.type === "frame" && s.layout !== "free") {
      paddings.push(s.padding);
      if (s.gap >= 0) gaps.push(s.gap);
    }
    if (s.fontFamily) fontFamilies.push(s.fontFamily);
  }

  const tokenLines: string[] = [];
  for (const token of Object.values(doc.tokens)) {
    tokenLines.push(`- ${token.name}: \`${token.value.toUpperCase()}\``);
    bump(colorCounts, token.value, 2);
  }

  const ds = doc.designSystem;
  const dsColorLines: string[] = [];
  const dsNumberLines: string[] = [];
  if (ds) {
    for (const v of Object.values(ds.variables)) {
      let resolved: string | number | boolean | undefined;
      try {
        resolved = resolveVariable(ds, v.id, ds.activeModes);
      } catch {
        resolved = undefined;
      }
      if (v.type === "color" && typeof resolved === "string") {
        dsColorLines.push(`- ${v.name}: \`${resolved.toUpperCase()}\``);
        bump(colorCounts, resolved, 2);
      } else if (v.type === "number" && typeof resolved === "number") {
        dsNumberLines.push(`- ${v.name}: \`${resolved}\``);
      }
    }
  }

  const accentColors = [...colorCounts.entries()]
    .filter(([hex]) => hexToHsv(hex).s >= 0.18)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([hex]) => `\`${hex}\``);
  const surfaceColors = topEntries(surfaceCounts, 3).map((c) => `\`${c}\``);
  const inkColors = topEntries(textCounts, 3).map((c) => `\`${c}\``);

  const fontMood = detectFontMoodFromFamilies(fontFamilies);
  const uniqueFonts = [...new Set(fontFamilies)].slice(0, 4);
  const medianRadius = median(radii, 8);
  const medianPadding = median(paddings, 16);
  const medianGap = median(gaps, 12);

  const lines = [
    `# DESIGN.md — ${doc.name}`,
    "",
    "## Palette & Tokens",
    surfaceColors.length
      ? `- Surface Fills: ${surfaceColors.join(", ")}`
      : "- Surface Fills: `#FFFFFF`, `#F8FAFC`",
    accentColors.length
      ? `- Primary / Accent Colors: ${accentColors.join(", ")}`
      : "- Primary / Accent Colors: `#635BFF`",
    inkColors.length
      ? `- Typography Ink: ${inkColors.join(", ")}`
      : "- Typography Ink: `#0F172A`, `#64748B`",
    ...tokenLines.slice(0, 8),
    ...dsColorLines.slice(0, 8),
    "",
    "## Typography",
    `- Font Mood: \`${fontMood}\` (${FONT_MOOD_FAMILIES[fontMood].label})`,
    uniqueFonts.length
      ? `- Detected Families: ${uniqueFonts.map((f) => `\`${f}\``).join(", ")}`
      : `- Default Stack: ${FONT_MOOD_FAMILIES[fontMood].body}`,
    "",
    "## Spacing & Geometry",
    `- Typical Container Padding: \`${medianPadding}px\` · Gap: \`${medianGap}px\``,
    `- Typical Corner Radius: \`${medianRadius}px\``,
    ...dsNumberLines.slice(0, 6),
  ];

  return {
    markdown: lines.join("\n").slice(0, 32_000),
    styleTokens: {
      density: 1,
      radiusScale: 1,
      saturation: 1,
      primaryHueShift: 0,
      fontMood,
    },
    updatedAt: new Date().toISOString(),
  };
}

/** Build a compact, prompt-ready art direction section from DESIGN.md. */
export function summarizeDesignDirectionForPrompt(
  spec?: DesignDirectionSpec,
): string {
  if (!spec) return "";
  const body = spec.markdown.trim();
  const tokens = spec.styleTokens;
  if (!body && !tokens) return "";

  const parts: string[] = ["## DESIGN.md Art Direction (Active Style Guide)"];
  if (spec.presetId) parts.push(`Preset: ${spec.presetId}`);
  if (body) {
    const clipped =
      body.length > 4000 ? `${body.slice(0, 4000)}\n...(truncated)` : body;
    parts.push(clipped);
  }
  if (tokens) {
    parts.push(
      `Active Style Tokens: density=${tokens.density}x, radiusScale=${tokens.radiusScale}x, saturation=${tokens.saturation}x, primaryHueShift=${tokens.primaryHueShift}deg, fontMood=${tokens.fontMood} (${FONT_MOOD_FAMILIES[tokens.fontMood].heading})`,
    );
  }
  return parts.join("\n");
}

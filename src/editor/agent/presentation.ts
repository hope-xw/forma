import type { DesignDocument } from "../../domain/document";
import type { DesignEpisode } from "../../domain/project-memory";
import {
  detectProviderFromKey,
  listPublicProviderPresets,
} from "../../contracts/provider-registry";
import type {
  CapabilitySource,
  ModelCapabilities,
} from "../../contracts/model-capabilities";
import type {
  ProviderProtocol,
  AgentMention,
  KeyProviderGuess,
} from "../../application/ports/agent";
export const FALLBACK_PROVIDERS = listPublicProviderPresets();

const PROVIDER_META: Record<string, { monogram: string; accent: string }> = {
  openai: { monogram: "OA", accent: "#10a37f" },
  anthropic: { monogram: "CL", accent: "#d97757" },
  gemini: { monogram: "GM", accent: "#4285f4" },
  openrouter: { monogram: "OR", accent: "#6366f1" },
  kimi: { monogram: "KM", accent: "#0d99ff" },
  deepseek: { monogram: "DS", accent: "#4d6bfe" },
  qwen: { monogram: "QW", accent: "#6f42c1" },
  zhipu: { monogram: "ZP", accent: "#2563eb" },
  minimax: { monogram: "MM", accent: "#ec4899" },
  doubao: { monogram: "DB", accent: "#14b8a6" },
  siliconflow: { monogram: "SF", accent: "#8b5cf6" },
  ollama: { monogram: "OL", accent: "#64748b" },
  custom: { monogram: "GW", accent: "#f59e0b" },
};

export function providerBadgeStyle(providerId: string): {
  monogram: string;
  accent: string;
} {
  return (
    PROVIDER_META[providerId] ?? {
      monogram: providerId.slice(0, 2).toUpperCase() || "AI",
      accent: "#0d99ff",
    }
  );
}

export function guessProviderFromKey(rawKey: string): KeyProviderGuess {
  const guess = detectProviderFromKey(rawKey);
  if (!guess.providerId) return guess;
  return {
    ...guess,
    label: FALLBACK_PROVIDERS.find((p) => p.id === guess.providerId)?.name,
  };
}

export function formatCapabilitySourceLabel(source?: CapabilitySource): string {
  return {
    "provider-api": "接口实时声明",
    "builtin-catalog": "模型目录",
    "user-override": "手动覆写",
    heuristic: "启发式估算",
  }[source ?? "heuristic"];
}

export function formatContextWindow(tokens: number): string {
  if (!Number.isFinite(tokens) || tokens <= 0) return "标准上下文";
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (tokens >= 1000) {
    return `${Math.round(tokens / 1000)}K`;
  }
  return String(tokens);
}

export function formatProtocolLabel(protocol: ProviderProtocol): string {
  switch (protocol) {
    case "openai-chat":
      return "OpenAI 协议";
    case "anthropic-messages":
      return "Anthropic 协议";
    case "gemini-native":
      return "Gemini 原生";
    case "auto":
      return "自动适配协议";
  }
}

export function formatStructuredOutputLabel(
  mode: ModelCapabilities["structuredOutput"],
): string {
  switch (mode) {
    case "json_schema":
      return "JSON Schema";
    case "json_object":
      return "JSON 模式";
    case "tool_call":
      return "Tool Call";
    case "prompt_json":
      return "Prompt JSON";
  }
}

export function collectDocumentMentions(
  doc: DesignDocument,
  episodes: readonly DesignEpisode[] = [],
): AgentMention[] {
  const items: AgentMention[] = [];
  const seen = new Set<string>();
  const push = (item: AgentMention) => {
    const key = `${item.kind}:${item.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  for (const library of Object.values(doc.libraries ?? {})) {
    for (const component of library.components) {
      push({
        kind: "component",
        id: `${library.id}/${component.id}`,
        label: component.name,
      });
    }
  }

  for (const variable of Object.values(doc.designSystem?.variables ?? {})) {
    push({
      kind: "variable",
      id: variable.id,
      label: variable.name,
    });
  }
  for (const [tokenId, token] of Object.entries(doc.tokens ?? {})) {
    push({
      kind: "variable",
      id: tokenId,
      label: token.name,
    });
  }

  for (const style of Object.values(doc.designSystem?.styles ?? {})) {
    push({
      kind: "style",
      id: style.id,
      label: style.name,
    });
  }

  for (const node of doc.nodes) {
    if (
      node.parentId === null ||
      node.type === "frame" ||
      node.type === "section"
    ) {
      push({
        kind: "node",
        id: node.id,
        label: node.name,
      });
    }
  }

  for (const ep of episodes) {
    push({ kind: "episode", id: ep.id, label: ep.title });
  }
  return items;
}

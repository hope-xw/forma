import { lookupCatalogModel } from "../contracts/model-catalog";
import type { ProviderProtocol } from "../contracts/provider-registry";
import type {
  ModelCapabilityOverrides,
  ModelCapabilities,
  RawDiscoveredModelMetadata,
  DiscoveredModel,
} from "../contracts/model-capabilities";
const NON_CHAT_MODEL_PATTERN =
  /(embedding|embed|whisper|tts|dall-e|image-gen|imagen|moderation|rerank|audio-preview|realtime|transcribe|speech|veo-|sora|flux|stable-diffusion|midjourney|bge-|text-similarity|code-search|davinci-002|babbage-002|computer-use|aqa|text-bison|chat-bison|gemma-2b-it-embed)/i;

function stripModelNamespace(modelId: string): string {
  const trimmed = modelId.trim();
  const slash = trimmed.lastIndexOf("/");
  return slash >= 0 ? trimmed.slice(slash + 1) : trimmed;
}

export function positiveTokenLimit(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function mergeCapabilityFields(
  base: ModelCapabilities,
  fields: ModelCapabilityOverrides | undefined,
  source: "provider-api" | "user-override",
): ModelCapabilities {
  if (!fields) return base;
  const { supportsVision, supportsTools, isReasoning, structuredOutput } =
    fields;
  const context = positiveTokenLimit(fields.maxContextTokens)
    ? fields.maxContextTokens
    : undefined;
  const output = positiveTokenLimit(fields.maxOutputTokens)
    ? fields.maxOutputTokens
    : undefined;
  if (
    [
      supportsVision,
      supportsTools,
      isReasoning,
      structuredOutput,
      context,
      output,
    ].every((value) => value === undefined)
  )
    return base;
  return {
    ...base,
    supportsVision: supportsVision ?? base.supportsVision,
    supportsTools: supportsTools ?? base.supportsTools ?? false,
    isReasoning: isReasoning ?? base.isReasoning,
    structuredOutput: structuredOutput ?? base.structuredOutput,
    maxContextTokens: context ?? base.maxContextTokens,
    maxOutputTokens: output ?? base.maxOutputTokens,
    visionKnown: supportsVision !== undefined || Boolean(base.visionKnown),
    contextKnown: context !== undefined || Boolean(base.contextKnown),
    capabilitySource: source,
  };
}

export function applyCapabilityOverrides(
  base: ModelCapabilities,
  overrides?: ModelCapabilityOverrides,
): ModelCapabilities {
  return mergeCapabilityFields(base, overrides, "user-override");
}

export function resolveModelCapabilities({
  providerId,
  protocol,
  modelId,
  apiMeta,
  overrides,
}: {
  providerId: string;
  protocol: ProviderProtocol;
  modelId: string;
  apiMeta?: RawDiscoveredModelMetadata;
  overrides?: ModelCapabilityOverrides;
}): ModelCapabilities {
  const id = stripModelNamespace(modelId).toLowerCase();
  const local = providerId === "ollama";
  const catalog = lookupCatalogModel(providerId, modelId);
  const openAIReasoner = /^o1(?:[-_.]|$)/.test(id);
  const base: ModelCapabilities = {
    protocol,
    supportsStreaming: true,
    supportsVision:
      catalog?.supportsVision ??
      /vision|llava|minicpm-v|pixtral|qwen2-vl|^claude-(3|4|sonnet|opus)|^gemini-/.test(
        id,
      ),
    supportsTools: catalog?.supportsTools ?? false,
    isReasoning:
      catalog?.isReasoning ??
      (openAIReasoner || /thinking|reasoner|^r1|^qwq/.test(id)),
    maxContextTokens: catalog?.maxContextTokens ?? (local ? 32_000 : 128_000),
    maxOutputTokens: catalog?.maxOutputTokens ?? (local ? 4_096 : 8_192),
    temperatureMode:
      catalog?.temperatureMode ?? (openAIReasoner ? "omit" : "normal"),
    tokenLimitParam:
      catalog?.tokenLimitParam ??
      (openAIReasoner && protocol === "openai-chat"
        ? "max_completion_tokens"
        : "max_tokens"),
    structuredOutput:
      catalog?.structuredOutput ??
      (protocol === "anthropic-messages"
        ? "tool_call"
        : local
          ? "prompt_json"
          : "json_object"),
    capabilitySource: catalog ? "builtin-catalog" : "heuristic",
    visionKnown: Boolean(catalog),
    contextKnown: Boolean(catalog),
  };
  const auto = mergeCapabilityFields(
    base,
    apiMeta && { ...apiMeta, maxContextTokens: apiMeta.contextWindow },
    "provider-api",
  );
  return applyCapabilityOverrides(auto, overrides);
}

export function inferModelCapabilities(
  providerId: string,
  protocol: ProviderProtocol,
  modelId: string,
  apiMeta?: RawDiscoveredModelMetadata,
  overrides?: ModelCapabilityOverrides,
): ModelCapabilities {
  return resolveModelCapabilities({
    providerId,
    protocol,
    modelId,
    apiMeta,
    overrides,
  });
}

export function isChatDesignModel(modelId: string): boolean {
  const id = modelId.trim();
  if (!id) return false;
  if (NON_CHAT_MODEL_PATTERN.test(id)) return false;
  return true;
}

function scoreModelForDesign(
  modelId: string,
  recommendedOrder: readonly string[],
): number {
  const lower = modelId.toLowerCase();
  const base = stripModelNamespace(lower);
  let score = 0;

  const flash = /^deepseek-(?:flash$|v4(?:\.1)?-flash)/.test(base);
  const pro = /^deepseek-v4(?!.*flash)/.test(base);
  const recIndex = recommendedOrder.findIndex(
    (rec) =>
      rec.toLowerCase() === lower ||
      (flash && rec === "deepseek-flash") ||
      (pro && rec === "deepseek-v4-pro"),
  );
  if (recIndex >= 0) {
    score += 1000 - recIndex * 35;
  }

  // Flagship UI-design suitability boosts
  if (flash) score += 540;
  else if (
    pro ||
    /^(claude-(opus|sonnet|fable)-5|gemini-[34]|kimi-k3|glm-5|minimax-m2)/.test(
      base,
    )
  )
    score += 500;
  else if (base.startsWith("claude-sonnet-4")) score += 460;
  else if (base.startsWith("claude-3-7-sonnet")) score += 440;
  else if (base.startsWith("claude-3-5-sonnet")) score += 420;
  else if (base.startsWith("claude-opus-4")) score += 410;
  else if (
    base.startsWith("gpt-4.1") &&
    !base.includes("nano") &&
    !base.includes("mini")
  )
    score += 450;
  else if (
    base.startsWith("gpt-5") &&
    !base.includes("nano") &&
    !base.includes("mini")
  )
    score += 440;
  else if (base === "gpt-4o" || base.startsWith("gpt-4o-20")) score += 425;
  else if (base.startsWith("gemini-2.5-pro")) score += 450;
  else if (base.startsWith("gemini-2.5-flash") && !base.includes("lite"))
    score += 420;
  else if (base.startsWith("gemini-2.0-flash")) score += 390;
  else if (base.includes("kimi-k2.5")) score += 450;
  else if (base.includes("kimi-k2")) score += 420;
  else if (base === "deepseek-chat" || base.includes("deepseek-v3"))
    score += 430;
  else if (base.startsWith("qwen-max") || base.startsWith("qwen3-coder"))
    score += 430;
  else if (base.startsWith("qwen-plus") || base.includes("qwen2.5-72b"))
    score += 400;
  else if (
    base.startsWith("glm-4.5") &&
    !base.includes("air") &&
    !base.includes("flash")
  )
    score += 430;
  else if (base.startsWith("glm-4-plus")) score += 410;
  else if (base.includes("minimax-m1")) score += 420;
  else if (base.includes("doubao-seed")) score += 420;
  else if (base.includes("doubao-1-5-pro")) score += 400;

  // Mild preference for non-mini/non-lite models as default flagship
  if (
    base.includes("mini") ||
    base.includes("lite") ||
    base.includes("haiku") ||
    base.includes("nano")
  ) {
    score -= 30;
  }
  if (base.includes("reasoner") || base.includes("-r1")) {
    score -= 25;
  }
  if (
    base.includes("deprecated") ||
    base.includes("legacy") ||
    base.includes("0301") ||
    base.includes("0613")
  ) {
    score -= 200;
  }

  return score;
}

export function buildDiscoveredModels(
  providerId: string,
  protocol: ProviderProtocol,
  rawModels: readonly (string | RawDiscoveredModelMetadata)[],
  recommendedOrder: readonly string[] = [],
  preferredModel?: string,
): DiscoveredModel[] {
  const byId = new Map<string, RawDiscoveredModelMetadata>();
  for (const raw of rawModels) {
    const model = typeof raw === "string" ? { id: raw } : raw;
    const id = model.id.trim();
    if (isChatDesignModel(id) && !byId.has(id)) byId.set(id, model);
  }
  const preferred = preferredModel?.trim();
  if (preferred && !byId.has(preferred)) byId.set(preferred, { id: preferred });

  const ids = [...byId.keys()].sort(
    (a, b) =>
      scoreModelForDesign(b, recommendedOrder) -
        scoreModelForDesign(a, recommendedOrder) || a.localeCompare(b),
  );
  const recSet = new Set(recommendedOrder.map((m) => m.toLowerCase()));
  return ids.map((id, index) => {
    const model = byId.get(id)!;
    const displayName =
      model.displayName?.trim() ||
      lookupCatalogModel(providerId, id)?.displayName;
    return {
      id,
      label:
        displayName && displayName !== id
          ? `${id} (${displayName.slice(0, 256)})`
          : id,
      capabilities: inferModelCapabilities(providerId, protocol, id, model),
      recommended: index < 3 || recSet.has(id.toLowerCase()),
    };
  });
}

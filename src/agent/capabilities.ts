import {
  detectProviderFromKey,
  findPresetByBaseUrl,
  getProviderPreset,
  normalizeBaseUrl,
  type ProviderPreset,
  type ProviderProtocol,
} from "./provider-registry";

import type {
  ModelCapabilities,
  RawDiscoveredModelMetadata,
  DiscoveredModel,
} from "../contracts/model-capabilities";
export type * from "../contracts/model-capabilities";
import {
  positiveTokenLimit,
  buildDiscoveredModels,
  isChatDesignModel,
} from "../application/model-capabilities";
export {
  applyCapabilityOverrides,
  resolveModelCapabilities,
  inferModelCapabilities,
  isChatDesignModel,
  buildDiscoveredModels,
} from "../application/model-capabilities";
export interface ProbeInput {
  providerId?: string;
  apiKey?: string;
  baseUrl?: string;
  preferredModel?: string;
}

export interface ProbeResult {
  ok: true;
  providerId: string;
  providerName: string;
  baseUrl: string;
  protocol: ProviderProtocol;
  detectedBy: "key-prefix" | "probe" | "preset" | "custom-probe" | "local";
  selectedModel: string;
  models: DiscoveredModel[];
  capabilities: ModelCapabilities;
  probeNote?: string;
}

const PROBE_TIMEOUT_MS = 6000;
interface EndpointProbeOutcome {
  ok: boolean;
  status: number;
  protocol: ProviderProtocol;
  baseUrl: string;
  models: RawDiscoveredModelMetadata[];
}

function makeTimeoutSignal(
  callerSignal?: AbortSignal,
  timeoutMs = PROBE_TIMEOUT_MS,
): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return callerSignal ? AbortSignal.any([callerSignal, timeout]) : timeout;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function textValue(value: unknown): string | undefined {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

function boolValue(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function visionFromModalities(raw: unknown): boolean | undefined {
  if (
    !Array.isArray(raw) ||
    !raw.length ||
    !raw.every((v) => typeof v === "string" && v.trim())
  )
    return undefined;
  return raw.some((v) => /^(image|vision)$/i.test(v.trim()));
}

export function parseOpenAIModelsBody(
  body: unknown,
  protocol: ProviderProtocol = "openai-chat",
): RawDiscoveredModelMetadata[] | null {
  const obj = record(body);
  const standard = Array.isArray(obj.data);
  const items = standard ? obj.data : obj.models;
  if (!Array.isArray(items)) return null;
  const models: RawDiscoveredModelMetadata[] = [];
  for (const item of items) {
    const m = record(item);
    // Some compatible gateways use a models list of bare IDs or name-only objects.
    const id =
      textValue(m.id) ??
      (!standard ? (textValue(item) ?? textValue(m.name)) : undefined);
    if (!id) continue;
    const architecture = record(m.architecture);
    const caps = record(m.capabilities);
    const parameters = Array.isArray(m.supported_parameters)
      ? m.supported_parameters
      : [];
    const input = textValue(architecture.modality)?.split("->")[0];
    models.push({
      id,
      displayName: textValue(m.display_name) ?? textValue(m.name),
      contextWindow: [
        m.context_window,
        m.context_length,
        m.max_context_length,
        m.max_input_tokens,
        m.input_token_limit,
      ].find(positiveTokenLimit),
      maxOutputTokens: [
        m.max_output_tokens,
        m.max_completion_tokens,
        m.output_token_limit,
        record(m.top_provider).max_completion_tokens,
        protocol === "anthropic-messages" ? m.max_tokens : undefined,
      ].find(positiveTokenLimit),
      supportsVision:
        visionFromModalities(m.input_modalities) ??
        visionFromModalities(architecture.input_modalities) ??
        (input ? /image|vision/i.test(input) : undefined) ??
        visionFromModalities(m.modalities) ??
        visionFromModalities(record(m.modalities).input) ??
        boolValue(caps.vision) ??
        boolValue(record(caps.image_input).supported) ??
        boolValue(m.supports_vision),
      supportsTools:
        boolValue(caps.tools) ??
        boolValue(caps.function_calling) ??
        (parameters.includes("tools") || undefined),
      isReasoning:
        boolValue(caps.reasoning) ??
        boolValue(caps.thinking) ??
        boolValue(record(caps.thinking).supported) ??
        (parameters.includes("reasoning") ||
          parameters.includes("include_reasoning") ||
          undefined),
      structuredOutput: parameters.includes("structured_outputs")
        ? "json_schema"
        : undefined,
    });
  }
  return models;
}

export function parseGeminiModelsBody(
  body: unknown,
): RawDiscoveredModelMetadata[] | null {
  const items = record(body).models;
  if (!Array.isArray(items)) return null;
  const models: RawDiscoveredModelMetadata[] = [];
  for (const item of items) {
    const m = record(item);
    const id = textValue(m.name)?.replace(/^models\//, "");
    if (
      !id ||
      (Array.isArray(m.supportedGenerationMethods) &&
        !m.supportedGenerationMethods.includes("generateContent"))
    )
      continue;
    models.push({
      id,
      displayName: textValue(m.displayName),
      contextWindow: positiveTokenLimit(m.inputTokenLimit)
        ? m.inputTokenLimit
        : undefined,
      maxOutputTokens: positiveTokenLimit(m.outputTokenLimit)
        ? m.outputTokenLimit
        : undefined,
    });
  }
  return models;
}

async function probeSingleEndpoint(
  baseUrl: string,
  protocol: ProviderProtocol,
  apiKey: string,
  extraHeaders: Record<string, string> | undefined,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
  detectGatewayProtocol = false,
): Promise<EndpointProbeOutcome> {
  const cleanUrl = normalizeBaseUrl(baseUrl);
  const endpoint = `${cleanUrl}/models`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(extraHeaders ?? {}),
  };

  if (protocol === "openai-chat") {
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  } else if (protocol === "anthropic-messages") {
    if (apiKey) headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (protocol === "gemini-native") {
    if (apiKey) headers["x-goog-api-key"] = apiKey;
  }

  try {
    const response = await fetchImpl(endpoint, {
      method: "GET",
      headers,
      // Regional fallback uses preset URLs. A redirect must not forward API-key headers.
      redirect: "error",
      signal: makeTimeoutSignal(signal),
    });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        protocol,
        baseUrl: cleanUrl,
        models: [],
      };
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return {
        ok: false,
        status: 502,
        protocol,
        baseUrl: cleanUrl,
        models: [],
      };
    }

    // A custom gateway may answer an OpenAI-style probe with a native Gemini list.
    const items = record(body).models;
    const nativeGatewayList =
      detectGatewayProtocol &&
      Array.isArray(items) &&
      items.some((item) => {
        const { id, name, supportedGenerationMethods } = record(item);
        return (
          !id &&
          typeof name === "string" &&
          name.startsWith("models/") &&
          (Array.isArray(supportedGenerationMethods) ||
            name.startsWith("models/gemini"))
        );
      });
    let effectiveProtocol: ProviderProtocol = nativeGatewayList
      ? "gemini-native"
      : protocol;
    let models =
      effectiveProtocol === "gemini-native"
        ? parseGeminiModelsBody(body)
        : parseOpenAIModelsBody(body, protocol);
    // Other Gemini proxies return OpenAI-style IDs with a native models/ prefix.
    if (
      detectGatewayProtocol &&
      effectiveProtocol === "openai-chat" &&
      models?.length &&
      models.every((model) => model.id.startsWith("models/gemini"))
    ) {
      effectiveProtocol = "gemini-native";
      models = models.map((model) => ({
        ...model,
        id: model.id.slice("models/".length),
      }));
    }
    return {
      ok: models !== null,
      status: models !== null ? 200 : 502,
      protocol: effectiveProtocol,
      baseUrl: cleanUrl,
      models: models ?? [],
    };
  } catch {
    return {
      ok: false,
      status: 0,
      protocol,
      baseUrl: cleanUrl,
      models: [],
    };
  }
}

async function probeOllama(
  baseUrl: string,
  preferredModel: string | undefined,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<ProbeResult> {
  const preset = getProviderPreset("ollama")!;
  const cleanUrl = normalizeBaseUrl(baseUrl || preset.defaultBaseUrl);
  const openAIResult = await probeSingleEndpoint(
    cleanUrl,
    "openai-chat",
    "",
    undefined,
    fetchImpl,
    signal,
  );

  let models = openAIResult.models;
  const origin = new URL(cleanUrl).origin;
  let reachable = openAIResult.ok;

  if (!reachable) {
    // Also try Ollama native /api/tags endpoint on the same origin
    try {
      const resp = await fetchImpl(`${origin}/api/tags`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: makeTimeoutSignal(signal),
      });
      if (resp.ok) {
        reachable = true;
        const items = record(await resp.json()).models;
        if (Array.isArray(items)) {
          models = items.flatMap((item) => {
            const m = record(item);
            const id = textValue(m.name) ?? textValue(m.model);
            return id ? [{ id }] : [];
          });
        }
      }
    } catch {
      // ignore fallback failure
    }
  }

  if (!reachable) {
    throw new Error(
      "无法连接本机 Ollama 服务（请先运行 ollama serve，或检查地址设置）",
    );
  }

  await Promise.all(
    models.slice(0, 8).map(async (model) => {
      try {
        const response = await fetchImpl(`${origin}/api/show`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: model.id }),
          signal: makeTimeoutSignal(signal, 2000),
        });
        if (!response.ok) return;
        const detail = record(await response.json());
        if (
          Array.isArray(detail.capabilities) &&
          detail.capabilities.every((c) => typeof c === "string")
        ) {
          model.supportsVision = detail.capabilities.includes("vision");
          model.supportsTools = detail.capabilities.includes("tools");
          model.isReasoning = detail.capabilities.includes("thinking");
        }
        for (const [key, value] of Object.entries(record(detail.model_info))) {
          if (key.endsWith(".context_length") && positiveTokenLimit(value)) {
            model.contextWindow = value;
            break;
          }
        }
      } catch {
        // Older Ollama versions and remote proxies may not expose model details.
      }
    }),
  );
  signal?.throwIfAborted();
  const useFallback = models.length === 0;
  const discovered = buildDiscoveredModels(
    "ollama",
    "openai-chat",
    useFallback ? preset.recommendedModels : models,
    preset.recommendedModels,
    preferredModel,
  );
  const selected =
    (preferredModel &&
      discovered.find((m) => m.id === preferredModel.trim())) ||
    discovered[0];

  return {
    ok: true,
    providerId: "ollama",
    providerName: preset.name,
    baseUrl: cleanUrl,
    protocol: "openai-chat",
    detectedBy: "local",
    selectedModel: selected.id,
    models: discovered,
    capabilities: selected.capabilities,
    ...(useFallback
      ? {
          probeNote:
            "已连接本机 Ollama，但尚未拉取任何模型，请先执行 ollama pull 后刷新",
        }
      : {}),
  };
}

async function probePreset(
  preset: ProviderPreset,
  apiKey: string,
  overrideBaseUrl: string | undefined,
  preferredModel: string | undefined,
  detectedBy: ProbeResult["detectedBy"],
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<ProbeResult> {
  const protocol: ProviderProtocol =
    preset.protocol === "auto" ? "openai-chat" : preset.protocol;
  const candidateUrls = overrideBaseUrl?.trim()
    ? [normalizeBaseUrl(overrideBaseUrl)]
    : preset.baseUrls;

  if (!candidateUrls.length) {
    throw new Error("请提供有效的模型服务地址");
  }

  let saw401 = false;
  let fallbackUrl: string | null = null;
  let lastStatus = 0;

  for (const url of candidateUrls) {
    const outcome = await probeSingleEndpoint(
      url,
      protocol,
      apiKey,
      preset.extraHeaders,
      fetchImpl,
      signal,
    );

    if (outcome.ok) {
      const usableModels = outcome.models.filter((model) =>
        isChatDesignModel(model.id),
      );
      const useCuratedFallback = usableModels.length === 0;
      const models = buildDiscoveredModels(
        preset.id,
        protocol,
        useCuratedFallback ? preset.recommendedModels : usableModels,
        preset.recommendedModels,
        preferredModel,
      );
      if (!models.length) {
        throw new Error(`未在 ${preset.shortName} 找到可用的对话模型`);
      }
      const selected =
        (preferredModel &&
          models.find((m) => m.id === preferredModel.trim())) ||
        models[0];
      return {
        ok: true,
        providerId: preset.id,
        providerName: preset.name,
        baseUrl: outcome.baseUrl,
        protocol,
        detectedBy,
        selectedModel: selected.id,
        models,
        capabilities: selected.capabilities,
        ...(useCuratedFallback
          ? { probeNote: "模型列表为空，已载入推荐模型" }
          : {}),
      };
    }

    lastStatus = outcome.status;
    if (outcome.status === 401) {
      saw401 = true;
      continue;
    }
    if (outcome.status === 403 || outcome.status === 404) {
      if (!fallbackUrl) fallbackUrl = outcome.baseUrl;
      continue;
    }
  }

  if (
    fallbackUrl &&
    (preset.recommendedModels.length > 0 || preferredModel?.trim())
  ) {
    const models = buildDiscoveredModels(
      preset.id,
      protocol,
      preset.recommendedModels,
      preset.recommendedModels,
      preferredModel,
    );
    const selected =
      (preferredModel && models.find((m) => m.id === preferredModel.trim())) ||
      models[0];
    return {
      ok: true,
      providerId: preset.id,
      providerName: preset.name,
      baseUrl: fallbackUrl,
      protocol,
      detectedBy,
      selectedModel: selected.id,
      models,
      capabilities: selected.capabilities,
      probeNote: "该网关限制了模型列表接口，已自动载入推荐模型",
    };
  }

  if (saw401) {
    throw new Error(
      `${preset.shortName} 鉴权失败（HTTP 401），请检查 API Key 是否正确或已启用`,
    );
  }
  if (lastStatus >= 400) {
    throw new Error(
      `${preset.shortName} 连接失败（HTTP ${lastStatus}），请检查服务地址或账户状态`,
    );
  }
  throw new Error(`无法连接到 ${preset.shortName}，请检查网络连接或稍后重试`);
}

async function probeCustomGateway(
  baseUrl: string,
  apiKey: string,
  preferredModel: string | undefined,
  fetchImpl: typeof fetch,
  signal?: AbortSignal,
): Promise<ProbeResult> {
  const cleanUrl = normalizeBaseUrl(baseUrl);
  if (!cleanUrl) {
    throw new Error("自定义网关需要提供 Base URL");
  }

  // Build candidate protocol probes:
  // 1) OpenAI-compatible on cleanUrl (and cleanUrl/v1 if not versioned)
  // 2) Anthropic Messages on cleanUrl (and cleanUrl/v1 if not versioned)
  // 3) Gemini Native on cleanUrl (and cleanUrl/v1beta if not versioned)
  const hasVersionSuffix = /\/v\d+(beta\d*)?$/i.test(cleanUrl);
  const attempts: { url: string; protocol: ProviderProtocol }[] = [
    { url: cleanUrl, protocol: "openai-chat" },
    { url: cleanUrl, protocol: "anthropic-messages" },
    { url: cleanUrl, protocol: "gemini-native" },
  ];
  if (!hasVersionSuffix) {
    attempts.push(
      { url: `${cleanUrl}/v1`, protocol: "openai-chat" },
      { url: `${cleanUrl}/v1`, protocol: "anthropic-messages" },
      { url: `${cleanUrl}/v1beta`, protocol: "gemini-native" },
    );
  }

  // Reorder subtly if key prefix gives a strong hint for protocol
  const keyHint = detectProviderFromKey(apiKey);
  if (keyHint.providerId === "anthropic") {
    attempts.sort((a, b) =>
      a.protocol === "anthropic-messages"
        ? -1
        : b.protocol === "anthropic-messages"
          ? 1
          : 0,
    );
  } else if (keyHint.providerId === "gemini") {
    attempts.sort((a, b) =>
      a.protocol === "gemini-native"
        ? -1
        : b.protocol === "gemini-native"
          ? 1
          : 0,
    );
  }

  let saw401 = false;
  let sawForbiddenOrNotFound = false;

  for (const attempt of attempts) {
    const outcome = await probeSingleEndpoint(
      attempt.url,
      attempt.protocol,
      apiKey,
      undefined,
      fetchImpl,
      signal,
      true,
    );
    if (outcome.ok) {
      const models = buildDiscoveredModels(
        "custom",
        outcome.protocol,
        outcome.models,
        [],
        preferredModel,
      );
      if (!models.length) continue;
      const selected =
        (preferredModel &&
          models.find((m) => m.id === preferredModel.trim())) ||
        models[0];
      return {
        ok: true,
        providerId: "custom",
        providerName: "自定义兼容网关",
        baseUrl: outcome.baseUrl,
        protocol: outcome.protocol,
        detectedBy: "custom-probe",
        selectedModel: selected.id,
        models,
        capabilities: selected.capabilities,
      };
    }
    if (outcome.status === 401) saw401 = true;
    if (outcome.status === 403 || outcome.status === 404) {
      sawForbiddenOrNotFound = true;
    }
  }

  if (sawForbiddenOrNotFound && preferredModel?.trim()) {
    const fallbackProtocol: ProviderProtocol =
      keyHint.providerId === "anthropic"
        ? "anthropic-messages"
        : keyHint.providerId === "gemini"
          ? "gemini-native"
          : "openai-chat";
    const models = buildDiscoveredModels(
      "custom",
      fallbackProtocol,
      [preferredModel.trim()],
      [],
      preferredModel,
    );
    return {
      ok: true,
      providerId: "custom",
      providerName: "自定义兼容网关",
      baseUrl: cleanUrl,
      protocol: fallbackProtocol,
      detectedBy: "custom-probe",
      selectedModel: models[0].id,
      models,
      capabilities: models[0].capabilities,
      probeNote: "网关未开放 /models 列表接口，已按指定模型保存配置",
    };
  }

  if (saw401) {
    throw new Error("自定义网关鉴权失败（HTTP 401），请检查 API Key");
  }
  throw new Error(
    "无法自动识别该自定义网关协议，请检查 Base URL 是否可访问，或在高级选项中填写模型名称",
  );
}

export async function probeProvider(
  input: ProbeInput,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<ProbeResult> {
  const rawProviderId = (input.providerId ?? "auto").trim() || "auto";
  const apiKey = (input.apiKey ?? "").trim();
  const rawBaseUrl = (input.baseUrl ?? "").trim();
  const preferredModel = input.preferredModel?.trim() || undefined;

  if (rawProviderId === "ollama") {
    return probeOllama(rawBaseUrl, preferredModel, fetchImpl, signal);
  }

  if (rawProviderId === "custom") {
    return probeCustomGateway(
      rawBaseUrl,
      apiKey,
      preferredModel,
      fetchImpl,
      signal,
    );
  }

  if (rawProviderId !== "auto") {
    const preset = getProviderPreset(rawProviderId);
    if (!preset) {
      throw new Error(`未知的模型供应商：${rawProviderId}`);
    }
    if (preset.requiresKey && !apiKey) {
      throw new Error(`请输入 ${preset.shortName} 的 API Key`);
    }
    return probePreset(
      preset,
      apiKey,
      rawBaseUrl || undefined,
      preferredModel,
      "preset",
      fetchImpl,
      signal,
    );
  }

  // providerId === "auto"
  if (rawBaseUrl) {
    const matchedPreset = findPresetByBaseUrl(rawBaseUrl);
    if (matchedPreset) {
      if (matchedPreset.id === "ollama") {
        return probeOllama(rawBaseUrl, preferredModel, fetchImpl, signal);
      }
      if (matchedPreset.requiresKey && !apiKey) {
        throw new Error(`请输入 ${matchedPreset.shortName} 的 API Key`);
      }
      return probePreset(
        matchedPreset,
        apiKey,
        rawBaseUrl,
        preferredModel,
        "preset",
        fetchImpl,
        signal,
      );
    }
    return probeCustomGateway(
      rawBaseUrl,
      apiKey,
      preferredModel,
      fetchImpl,
      signal,
    );
  }

  const keyMatch = detectProviderFromKey(apiKey);
  if (keyMatch.confidence === "high" && keyMatch.providerId) {
    const preset = getProviderPreset(keyMatch.providerId)!;
    return probePreset(
      preset,
      apiKey,
      undefined,
      preferredModel,
      "key-prefix",
      fetchImpl,
      signal,
    );
  }

  throw new Error("无法仅凭密钥前缀唯一识别供应商，请先选择模型供应商后再连接");
}

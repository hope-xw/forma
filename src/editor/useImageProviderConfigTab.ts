import { useState, type FormEvent } from "react";
import {
  IMAGE_PROVIDER_PRESETS as providerCatalog,
  type ImageProviderId,
} from "../contracts/image-providers";
export type { ImageProviderId } from "../contracts/image-providers";

export interface ImageProviderPreset {
  id: ImageProviderId;
  name: string;
  shortName: string;
  monogram: string;
  accent: string;
  description: string;
  defaultBaseUrl: string;
  requiresKey: boolean;
  keyHint?: string;
  defaultModel: string;
  models: readonly string[];
  supportsCutoutUrl?: boolean;
}

export const IMAGE_PROVIDER_PRESETS: readonly ImageProviderPreset[] = [
  {
    id: "openai-image",
    name: "OpenAI Images",
    shortName: "GPT-Image",
    monogram: "OA",
    accent: "linear-gradient(135deg, #10a37f, #0d7a5f)",
    description: "GPT-Image-1 / DALL·E 3 高保真生图与局部编辑",
    defaultBaseUrl: "https://api.openai.com/v1",
    requiresKey: true,
    keyHint: "sk-...",
    defaultModel: "gpt-image-1",
    models: ["gpt-image-1", "dall-e-3"],
  },
  {
    id: "bfl-flux",
    name: "Black Forest Labs",
    shortName: "FLUX",
    monogram: "FL",
    accent: "linear-gradient(135deg, #2b2d42, #11131d)",
    description: "FLUX Pro 1.1 / Dev / Schnell 摄影级光影与材质生图",
    defaultBaseUrl: "https://api.bfl.ml/v1",
    requiresKey: true,
    keyHint: "bfl-...",
    defaultModel: "flux-pro-1.1",
    models: ["flux-pro-1.1", "flux-dev", "flux-schnell"],
  },
  {
    id: "volc-doubao",
    name: "火山方舟 · 豆包生图",
    shortName: "豆包 Seedream",
    monogram: "DB",
    accent: "linear-gradient(135deg, #2b6ef2, #6f4cff)",
    description: "Seedream 中文语义与电商海报生图能力",
    defaultBaseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    requiresKey: true,
    keyHint: "ark-...",
    defaultModel: "doubao-seedream-3-0-t2i",
    models: ["doubao-seedream-3-0-t2i", "doubao-seedream-4-0"],
  },
  {
    id: "siliconflow-image",
    name: "硅基流动",
    shortName: "SiliconFlow",
    monogram: "SF",
    accent: "linear-gradient(135deg, #6d28d9, #4f46e5)",
    description: "聚合 Kolors / FLUX / Qwen-Image 开放图像模型",
    defaultBaseUrl: "https://api.siliconflow.cn/v1",
    requiresKey: true,
    keyHint: "sk-...",
    defaultModel: "Kwai-Kolors/Kolors",
    models: [
      "Kwai-Kolors/Kolors",
      "black-forest-labs/FLUX.1-schnell",
      "Qwen/Qwen-Image",
    ],
  },
  ...(
    [
      ["gemini-image", "Gemini", "G", "生成人物、产品和场景位图", "#4266ae"],
      ["dashscope-wanx", "通义万相", "万", "中文提示词与电商商品图", "#6b49bb"],
      [
        "recraft-vector",
        "原生 SVG",
        "R",
        "生成可缩放的矢量插画与图标",
        "#455b41",
      ],
    ] as const
  ).map(([id, shortName, monogram, description, accent]) => {
    const preset = providerCatalog[id];
    return {
      id,
      shortName,
      monogram,
      description,
      accent,
      name: preset.name,
      models: preset.models,
      requiresKey: preset.requiresKey,
      defaultModel: preset.models[0],
      defaultBaseUrl: preset.baseUrl,
    };
  }),
  {
    id: "comfyui-local",
    name: "本机 ComfyUI",
    shortName: "ComfyUI",
    monogram: "CF",
    accent: "linear-gradient(135deg, #14ae5c, #0d7a40)",
    description: "连接本机回环工作流接口，免 API Key 运行本地权重",
    defaultBaseUrl: "http://127.0.0.1:8188",
    requiresKey: false,
    defaultModel: "flux1-dev.safetensors",
    models: ["flux1-dev.safetensors", "sd_xl_base_1.0.safetensors"],
  },
  {
    id: "custom-image",
    name: "自定义生图 / 抠图",
    shortName: "自定义端点",
    monogram: "CU",
    accent: "linear-gradient(135deg, #64748b, #475569)",
    description: "兼容 OpenAI Images / 自定义换背景与去背抠图 HTTP 接口",
    defaultBaseUrl: "",
    requiresKey: false,
    keyHint: "可选 Bearer Token",
    defaultModel: "custom-image-v1",
    models: ["custom-image-v1"],
    supportsCutoutUrl: true,
  },
];

export interface MaskedImageProviderProfile {
  id: string;
  providerId: ImageProviderId | string;
  providerName: string;
  label?: string;
  maskedKey: string;
  baseUrl: string;
  model: string;
  cutoutUrl?: string;
  updatedAt?: string;
}

import type { SaveImageProviderPayload as SaveImageProviderInput } from "../application/ports/agent";
export type { SaveImageProviderInput };
export interface ImageProviderConfigTabProps {
  autoReuseChatKey?: boolean;
  reusableChatImageProviders: ImageProviderId[];
  onReuseChange(enabled: boolean): void;
  profiles: MaskedImageProviderProfile[];
  activeProfileId: string | null;
  busy?: boolean;
  error?: string;
  notice?: string;
  onSave(input: SaveImageProviderInput): void | Promise<void>;
  onActivate(profileId: string): void | Promise<void>;
  onTest(profileId: string): void | Promise<void>;
  onDelete(profileId: string): void | Promise<void>;
  onRefresh?(): void | Promise<void>;
}

export const CUSTOM_MODEL_SENTINEL = "__custom__";

/** UI3 BYOK image provider configuration panel matching ModelConfigModal. */
export function useImageProviderConfigTab({
  autoReuseChatKey,
  reusableChatImageProviders,
  onReuseChange,
  profiles,
  activeProfileId,
  busy = false,
  error,
  notice,
  onSave,
  onActivate,
  onTest,
  onDelete,
  onRefresh,
}: ImageProviderConfigTabProps) {
  const [selectedId, setSelectedId] = useState<ImageProviderId>("openai-image");
  const selectedPreset =
    IMAGE_PROVIDER_PRESETS.find((p) => p.id === selectedId) ??
    IMAGE_PROVIDER_PRESETS[0];

  const [baseUrl, setBaseUrl] = useState(selectedPreset.defaultBaseUrl);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(selectedPreset.defaultModel);
  const [customModelMode, setCustomModelMode] = useState(
    selectedPreset.id === "custom-image",
  );
  const [cutoutUrl, setCutoutUrl] = useState("");
  const [label, setLabel] = useState("");

  const isLocalComfy = selectedPreset.id === "comfyui-local";
  const isCustom = selectedPreset.id === "custom-image";

  const handleSelectPreset = (preset: ImageProviderPreset) => {
    setSelectedId(preset.id);
    setBaseUrl(preset.defaultBaseUrl);
    setApiKey("");
    setShowKey(false);
    setModel(preset.defaultModel);
    setCustomModelMode(preset.id === "custom-image");
    setCutoutUrl("");
    setLabel("");
  };

  const canSubmit =
    !busy &&
    Boolean(baseUrl.trim()) &&
    Boolean(model.trim()) &&
    (!selectedPreset.requiresKey || Boolean(apiKey.trim()));

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSave({
      providerId: selectedPreset.id,
      label: label.trim() || undefined,
      baseUrl: baseUrl.trim(),
      apiKey: isLocalComfy ? undefined : apiKey.trim() || undefined,
      model: model.trim(),
      cutoutUrl: isCustom && cutoutUrl.trim() ? cutoutUrl.trim() : undefined,
    });
  };

  function chooseModel(value: string) {
    if (value === CUSTOM_MODEL_SENTINEL) setCustomModelMode(true);
    else setModel(value);
  }
  function resetModel() {
    setCustomModelMode(false);
    setModel(selectedPreset.defaultModel);
  }
  return {
    autoReuseChatKey,
    reusableChatImageProviders,
    onReuseChange,
    profiles,
    activeProfileId,
    busy,
    error,
    notice,
    onActivate,
    onTest,
    onDelete,
    onRefresh,
    selectedPreset,
    baseUrl,
    setBaseUrl,
    apiKey,
    setApiKey,
    showKey,
    setShowKey,
    model,
    setModel,
    customModelMode,
    cutoutUrl,
    setCutoutUrl,
    label,
    setLabel,
    isLocalComfy,
    isCustom,
    handleSelectPreset,
    canSubmit,
    handleSubmit,
    chooseModel,
    resetModel,
  };
}

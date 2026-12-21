import { z } from "zod";
import { imageId, imageSchema } from "../domain/images";

export const imageProviderIdSchema = z.enum([
  "openai-image",
  "bfl-flux",
  "volc-doubao",
  "siliconflow-image",
  "gemini-image",
  "dashscope-wanx",
  "recraft-vector",
  "comfyui-local",
  "custom-image",
]);
export type ImageProviderId = z.infer<typeof imageProviderIdSchema>;
export interface ImageProviderPreset {
  id: ImageProviderId;
  name: string;
  baseUrl: string;
  models: string[];
  supportsGenerate: boolean;
  supportsReplaceBg: boolean;
  supportsRemoveBg: boolean;
  supportsVector?: boolean;
  reusableChatProviderIds?: string[];
  requiresKey: boolean;
}
export const IMAGE_PROVIDER_PRESETS: Record<
  ImageProviderId,
  ImageProviderPreset
> = {
  "openai-image": {
    id: "openai-image",
    reusableChatProviderIds: ["openai"],
    name: "OpenAI / GPT-Image",
    baseUrl: "https://api.openai.com/v1",
    models: ["gpt-image-1", "dall-e-3"],
    supportsGenerate: true,
    supportsReplaceBg: true,
    supportsRemoveBg: true,
    requiresKey: true,
  },
  "bfl-flux": {
    id: "bfl-flux",
    reusableChatProviderIds: [],
    name: "Flux / Black Forest Labs",
    baseUrl: "https://api.bfl.ai/v1",
    models: ["flux-pro-1.1", "flux-kontext-pro"],
    supportsGenerate: true,
    supportsReplaceBg: true,
    supportsRemoveBg: false,
    requiresKey: true,
  },
  "volc-doubao": {
    id: "volc-doubao",
    reusableChatProviderIds: ["doubao", "volcengine", "ark"],
    name: "豆包 / 火山方舟 Seedream",
    baseUrl: "https://ark.cn-beijing.volces.com/api/v3",
    models: ["doubao-seedream-3-0-t2i-250415"],
    supportsGenerate: true,
    supportsReplaceBg: false,
    supportsRemoveBg: false,
    requiresKey: true,
  },
  "siliconflow-image": {
    id: "siliconflow-image",
    reusableChatProviderIds: ["siliconflow"],
    name: "硅基流动 SiliconFlow",
    baseUrl: "https://api.siliconflow.cn/v1",
    models: ["black-forest-labs/FLUX.1-schnell", "Kwai-Kolors/Kolors"],
    supportsGenerate: true,
    supportsReplaceBg: false,
    supportsRemoveBg: false,
    requiresKey: true,
  },
  "gemini-image": {
    id: "gemini-image",
    name: "Google Gemini / Nano Banana",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    models: [
      "gemini-2.5-flash-image",
      "gemini-2.0-flash-preview-image-generation",
      "imagen-3.0-generate-002",
    ],
    supportsGenerate: true,
    supportsReplaceBg: false,
    supportsRemoveBg: false,
    supportsVector: false,
    requiresKey: true,
    reusableChatProviderIds: ["gemini", "google"],
  },
  "dashscope-wanx": {
    id: "dashscope-wanx",
    name: "阿里通义万相 Wanx",
    baseUrl: "https://dashscope.aliyuncs.com/api/v1",
    models: ["wan2.7-image-pro", "wan2.6-t2i", "wanx2.1-t2i-turbo"],
    supportsGenerate: true,
    supportsReplaceBg: false,
    supportsRemoveBg: false,
    supportsVector: false,
    requiresKey: true,
    reusableChatProviderIds: ["qwen", "dashscope", "aliyun"],
  },
  "recraft-vector": {
    id: "recraft-vector",
    name: "Recraft 原生矢量 SVG",
    baseUrl: "https://api.recraft.ai/v1",
    models: ["recraftv3"],
    supportsGenerate: true,
    supportsReplaceBg: false,
    supportsRemoveBg: false,
    supportsVector: true,
    requiresKey: true,
    reusableChatProviderIds: [],
  },
  "comfyui-local": {
    id: "comfyui-local",
    reusableChatProviderIds: [],
    name: "本地 ComfyUI",
    baseUrl: "http://127.0.0.1:8188",
    models: ["sd_xl_base_1.0.safetensors"],
    supportsGenerate: true,
    supportsReplaceBg: true,
    supportsRemoveBg: true,
    requiresKey: false,
  },
  "custom-image": {
    id: "custom-image",
    reusableChatProviderIds: [],
    name: "自定义兼容生图/抠图接口",
    baseUrl: "",
    models: [],
    supportsGenerate: true,
    supportsReplaceBg: true,
    supportsRemoveBg: true,
    requiresKey: false,
  },
};
export function findReusableImageProviderForChat(
  chatProviderId: string,
): ImageProviderId | null {
  const id = chatProviderId.trim().toLowerCase();
  return (
    Object.values(IMAGE_PROVIDER_PRESETS).find((p) =>
      p.reusableChatProviderIds?.includes(id),
    )?.id ?? null
  );
}

export function listPublicImagePresets() {
  return structuredClone(Object.values(IMAGE_PROVIDER_PRESETS));
}
export function maskImageApiKey(key: string) {
  return key ? "••••" + (key.length > 8 ? key.slice(-4) : "") : "";
}

export function validateImageEndpoint(
  rawUrl: string,
  providerId: ImageProviderId,
): URL {
  const url = new URL(rawUrl);
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(host);
  if (url.username || url.password) throw Error("图像服务地址不能包含凭据");
  if (
    url.protocol === "http:" &&
    loopback &&
    (providerId === "custom-image" || providerId === "comfyui-local") &&
    /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?=[:/?#]|$)/i.test(rawUrl)
  )
    return url;
  if (url.protocol !== "https:")
    throw Error("图像服务需要 HTTPS 或显式本机回环地址");
  // URL canonicalizes IPv4 aliases and IPv6 before this check. Only global unicast IPv6 is eligible.
  if (
    loopback ||
    host.endsWith(".") ||
    /^(?:192\.0\.2|198\.51\.100|203\.0\.113)\./.test(host) ||
    (!host.includes(".") && !host.startsWith("[")) ||
    /\.(localhost|local|internal)$/.test(host) ||
    /^(?:0|10|127)\.|^169\.254\.|^172\.(?:1[6-9]|2\d|3[01])\.|^192\.(?:168|0|88\.99)\.|^100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^198\.(?:18|19)\.|^(?:22[4-9]|2[3-5]\d)\./.test(
      host,
    ) ||
    (host.startsWith("[") &&
      (!/^\[[23][a-f0-9]{3}:/.test(host) ||
        /^\[(?:2002:|2001:(?:[a-f0-9]{1,2}:|:|1[a-f0-9]{2}:|db8:)|3fff:)/.test(
          host,
        )))
  )
    throw Error("禁止访问私有或保留的图像服务地址");
  return url;
}
export const imageByteLimit = 12 * 1024 * 1024;
const prompt = z.string().trim().min(1).max(8000);
const size = z.number().int().min(1).max(4096).optional();
export const imageGenerationInputSchema = z.strictObject({
  prompt,
  width: size,
  height: size,
  aspectRatio: z.enum(["1:1", "16:9", "9:16", "4:3", "3:4", "3:2"]).optional(),
  profileId: z.string().optional(),
});
export const imageEditInputSchema = z.strictObject({
  mode: z.enum(["replace_bg", "remove_bg", "variation"]),
  prompt: prompt.optional(),
  imageDataUrl: z.string().max(32 + 4 * Math.ceil(imageByteLimit / 3)),
  preferLocal: z.boolean().optional(),
  profileId: z.string().optional(),
});
export const imagePipelineResultSchema = z.strictObject({
  assetId: imageId,
  asset: imageSchema,
  engine: z.enum(["remote-plugin", "local-alpha-matting"]),
  providerId: z.string(),
  model: z.string().optional(),
  note: z.string().optional(),
});
export type ImageGenerationInput = z.infer<typeof imageGenerationInputSchema>;
export type ImageEditInput = z.infer<typeof imageEditInputSchema>;
export type ImagePipelineResult = z.infer<typeof imagePipelineResultSchema>;

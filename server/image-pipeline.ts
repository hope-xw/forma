import { pinnedAssetRequest, readLimited } from "../src/agent/media-assets";
import { sanitizeSvgMarkup } from "../src/agent/iconify-client";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { z } from "zod";
import {
  imageByteLimit,
  imageGenerationInputSchema,
  imageEditInputSchema,
  IMAGE_PROVIDER_PRESETS,
  validateImageEndpoint,
  type ImageGenerationInput,
  type ImageEditInput,
  type ImagePipelineResult,
} from "../src/agent/image-providers";
import { imageId, imageSchema } from "../src/domain/images";
import { inspectImageBytes } from "../src/infrastructure/design-import/image";
import {
  ImageConfigStore,
  type ResolvedImageProviderProfile,
  type ReusableChatProfile,
} from "./image-config-store";

export type ImageProviderProfile = Pick<
  ResolvedImageProviderProfile,
  "providerId" | "model" | "baseUrl" | "apiKey" | "cutoutUrl"
>;
export interface ImagePipelineOptions {
  profile?: ImageProviderProfile | null;
  store?: ImageConfigStore;
  chatProfiles?: ReusableChatProfile[];
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}
const unconfigured =
  "未配置图像生成插件，请在模型与生图设置中连接生图服务；仍可使用内置 44 张摄影目录与本地导入";
function resolveProfile(
  id: string | undefined,
  options: ImagePipelineOptions,
  preferVector?: boolean,
) {
  return options.profile === undefined
    ? (options.store ?? new ImageConfigStore()).resolveEffectiveProfile({
        profileId: id,
        preferVector,
        chatProfiles: options.chatProfiles,
      })
    : options.profile;
}
function checkedAsset(bytes: Buffer, name: string) {
  if (bytes.length > imageByteLimit) throw Error("图片超过 12 MiB");
  const { width, height, mime } = inspectImageBytes(bytes);
  return {
    assetId: imageId.parse(
      "img-" + createHash("sha256").update(bytes).digest("hex"),
    ),
    asset: imageSchema.parse({
      width,
      height,
      name: name.slice(0, 255),
      data: "data:image/" + mime + ";base64," + bytes.toString("base64"),
    }),
  };
}
function decodeBase64(encoded: string) {
  if (
    !encoded.length ||
    encoded.length > 4 * Math.ceil(imageByteLimit / 3) ||
    encoded.length % 4 ||
    /[^A-Za-z0-9+/=]/.test(encoded)
  )
    throw Error("图片 Base64 无效或超过 12 MiB");
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.toString("base64") !== encoded || bytes.length > imageByteLimit)
    throw Error("图片 Base64 无效");
  return bytes;
}
function transport(p: ImageProviderProfile, options: ImagePipelineOptions) {
  const endpoint = (raw: string) => {
    const url = validateImageEndpoint(raw, p.providerId);
    if (url.search || url.hash) throw Error("图像服务地址不能包含查询或片段");
    return url;
  };
  const base = endpoint(p.baseUrl);
  const cutout = p.cutoutUrl === undefined ? undefined : endpoint(p.cutoutUrl);
  if (IMAGE_PROVIDER_PRESETS[p.providerId].requiresKey && !p.apiKey)
    throw Error("请配置图像服务密钥");
  const timeout = AbortSignal.timeout(120000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;
  const auth: Record<string, string> = !p.apiKey
    ? {}
    : p.providerId === "gemini-image"
      ? { "x-goog-api-key": p.apiKey }
      : p.providerId === "bfl-flux"
        ? { "x-key": p.apiKey }
        : { authorization: "Bearer " + p.apiKey };
  async function read(url: URL, init: RequestInit, limit: number) {
    signal.throwIfAborted();
    const opts = { ...init, redirect: "error" as const, signal };
    const res =
      options.fetchImpl && options.fetchImpl !== globalThis.fetch
        ? await options.fetchImpl(url.href, opts)
        : await pinnedAssetRequest(url, opts, p.providerId);
    if (!res.ok || res.redirected) {
      await res.body?.cancel();
      throw Error("图像服务 HTTP " + res.status);
    }
    return readLimited(res, limit);
  }
  const path = (route: string) =>
    new URL(base.href.replace(/\/$/, "") + "/" + route);
  async function json(url: URL, body?: object): Promise<unknown> {
    const authHeaders = url.origin === base.origin ? auth : {};
    const form = body instanceof FormData;
    const bytes = await read(
      url,
      {
        method: body ? "POST" : "GET",
        headers:
          body && !form
            ? { ...authHeaders, "content-type": "application/json" }
            : authHeaders,
        body: form ? body : body ? JSON.stringify(body) : undefined,
      },
      17 * 1024 * 1024,
    );
    return JSON.parse(bytes.toString("utf8"));
  }
  function download(raw: string) {
    const url = new URL(raw);
    validateImageEndpoint(
      raw,
      url.origin === base.origin ? p.providerId : "openai-image",
    );
    return read(url, {}, imageByteLimit);
  }
  return { base, cutout, path, json, download, signal, auth };
}
export async function testImageProviderConnection(
  id: string,
  options: ImagePipelineOptions = {},
): Promise<{ ok: boolean; note: string }> {
  const p = resolveProfile(id, options);
  if (!p) throw Error("找不到图像服务配置");
  const t = transport(p, options);
  const comfy = p.providerId === "comfyui-local";
  if (!comfy && !["openai-image", "siliconflow-image"].includes(p.providerId))
    return { ok: true, note: "已校验地址和所需凭据，未发送生成请求" };
  const url = t.path(comfy ? "system_stats" : "models");
  const init: RequestInit = {
    method: "GET",
    headers: t.auth,
    redirect: "error",
    signal: AbortSignal.any([t.signal, AbortSignal.timeout(6000)]),
  };
  let response: Response;
  try {
    response =
      options.fetchImpl && options.fetchImpl !== globalThis.fetch
        ? await options.fetchImpl(url.href, init)
        : await pinnedAssetRequest(url, init, p.providerId);
    await response.body?.cancel();
  } catch {
    throw Error("图像服务连接失败或超时");
  }
  if (!response.redirected && response.ok)
    return { ok: true, note: "图像服务连接成功" };
  if (!response.redirected && !comfy && [404, 405].includes(response.status))
    return { ok: true, note: "已连接服务器，但模型列表接口不可用，未验证密钥" };
  throw Error("图像服务 HTTP " + response.status);
}
type Transport = ReturnType<typeof transport>;
async function poll<T>(
  signal: AbortSignal,
  check: () => Promise<T | undefined>,
) {
  for (let i = 0; i < 60; i++) {
    if (i) await delay(1000, undefined, { signal });
    const result = await check();
    if (result !== undefined) return result;
  }
  throw Error("等待图像服务超时");
}
type Edit = { mode: ImageEditInput["mode"]; bytes: Buffer; mime: string };
function uploadForm(edit: Edit) {
  const form = new FormData();
  form.set(
    "image",
    new Blob([new Uint8Array(edit.bytes)], { type: "image/" + edit.mime }),
    "forma-" + randomUUID() + "." + edit.mime,
  );
  return form;
}
function comfyWorkflow(
  p: ImageProviderProfile,
  input: ImageGenerationInput,
  filename?: string,
  mode?: Edit["mode"],
) {
  const graph: Record<
    string,
    { class_type: string; inputs: Record<string, unknown> }
  > = {};
  const node = (id: string, type: string, inputs: Record<string, unknown>) => {
    graph[id] = { class_type: type, inputs };
    return [id, 0];
  };
  const source = filename
    ? node("10", "LoadImage", { image: filename })
    : undefined;
  const cutout =
    mode === "remove_bg" || mode === "replace_bg"
      ? node("11", "InspyrenetRembg", {
          image: source,
          torchscript_jit: "default",
        })
      : undefined;
  let output = cutout;
  if (mode !== "remove_bg") {
    const model = node("1", "CheckpointLoaderSimple", { ckpt_name: p.model });
    const text = (id: string, value: string) =>
      node(id, "CLIPTextEncode", { clip: ["1", 1], text: value });
    const latent =
      mode === "variation"
        ? node("4", "VAEEncode", { pixels: source, vae: ["1", 2] })
        : node("4", "EmptyLatentImage", {
            width: input.width,
            height: input.height,
            batch_size: 1,
          });
    const samples = node("5", "KSampler", {
      model,
      positive: text("2", input.prompt),
      negative: text("3", ""),
      latent_image: latent,
      seed: Math.floor(Math.random() * 2 ** 32),
      steps: 20,
      cfg: 7,
      sampler_name: "euler",
      scheduler: "normal",
      denoise: mode === "variation" ? 0.55 : 1,
    });
    output = node("6", "VAEDecode", { samples, vae: ["1", 2] });
    if (mode === "replace_bg")
      output = node("7", "ImageCompositeMasked", {
        destination: output,
        source,
        mask: ["11", 1],
        x: 0,
        y: 0,
        resize_source: true,
      });
  }
  node("9", "SaveImage", { images: output, filename_prefix: "Forma" });
  return graph;
}
const comfyImage = z.object({
  filename: z.string().min(1),
  subfolder: z.string().default(""),
  type: z.literal("output").default("output"),
});
async function comfy(
  t: Transport,
  p: ImageProviderProfile,
  input: ImageGenerationInput,
  edit?: Edit,
) {
  let filename: string | undefined;
  if (edit)
    filename = z
      .object({ name: z.string().min(1) })
      .parse(await t.json(t.path("upload/image"), uploadForm(edit))).name;
  const graph = comfyWorkflow(p, input, filename, edit?.mode);
  const { prompt_id: id } = z
    .object({ prompt_id: z.string().regex(/^[\w-]+$/) })
    .parse(await t.json(t.path("prompt"), { prompt: graph }));
  const history = z.record(
    z.string(),
    z.object({
      status: z.object({ status_str: z.string() }).optional(),
      outputs: z
        .record(
          z.string(),
          z.object({ images: z.array(comfyImage).optional() }),
        )
        .optional(),
    }),
  );
  const image = await poll(t.signal, async () => {
    const job = history.parse(await t.json(t.path("history/" + id)))[id];
    if (job?.status?.status_str === "error")
      throw Error("ComfyUI 工作流执行失败");
    return Object.values(job?.outputs ?? {}).flatMap((o) => o.images ?? [])[0];
  });
  return t.download(t.path("view?" + new URLSearchParams(image)).href);
}
async function bfl(
  t: Transport,
  model: string,
  input: ImageGenerationInput,
  edit?: Edit,
) {
  if (!/^[a-z0-9][\w.-]*$/i.test(model)) throw Error("Flux 模型名无效");
  const body = model.startsWith("flux-kontext")
    ? {
        prompt: input.prompt,
        aspect_ratio: input.aspectRatio,
        input_image: edit?.bytes.toString("base64"),
      }
    : { prompt: input.prompt, width: input.width, height: input.height };
  const { polling_url } = z
    .object({ polling_url: z.string() })
    .parse(await t.json(t.path(model), body));
  const url = validateImageEndpoint(polling_url, "bfl-flux");
  if (
    url.origin !== t.base.origin &&
    !(url.port === "" && /^api(?:\.[a-z0-9-]+)*\.bfl\.ai$/.test(url.hostname))
  )
    throw Error("Flux 轮询地址无效");
  const sample = await poll(t.signal, async () => {
    const job = z
      .object({
        status: z.string(),
        result: z.object({ sample: z.string() }).nullish(),
      })
      .parse(await t.json(url));
    if (job.status === "Ready" && job.result) return job.result.sample;
    if (job.status !== "Pending" && job.status !== "Processing")
      throw Error("Flux 图像任务失败");
  });
  return t.download(sample);
}
async function gemini(
  t: Transport,
  model: string,
  input: ImageGenerationInput,
) {
  const route = "models/" + encodeURIComponent(model);
  if (model.startsWith("imagen-")) {
    const payload = await t.json(t.path(route + ":predict"), {
      instances: [{ prompt: input.prompt }],
      parameters: { sampleCount: 1, aspectRatio: input.aspectRatio ?? "1:1" },
    });
    const { predictions } = z
      .object({
        predictions: z
          .array(z.object({ bytesBase64Encoded: z.string() }))
          .min(1),
      })
      .parse(payload);
    return decodeBase64(predictions[0].bytesBase64Encoded);
  }
  if (!model.startsWith("gemini-")) throw Error("不支持此 Gemini 生图模型");
  const payload = await t.json(t.path(route + ":generateContent"), {
    contents: [{ parts: [{ text: input.prompt }] }],
    generationConfig: { responseModalities: ["IMAGE"] },
  });
  const part = z.object({
    inlineData: z
      .object({
        data: z.string(),
        mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(),
      })
      .optional(),
  });
  const { candidates } = z
    .object({
      candidates: z
        .array(z.object({ content: z.object({ parts: z.array(part) }) }))
        .min(1),
    })
    .parse(payload);
  const image = candidates[0].content.parts.find(
    (p) => p.inlineData,
  )?.inlineData;
  if (!image) throw Error("Gemini 未返回图片");
  const bytes = decodeBase64(image.data);
  const { mime } = inspectImageBytes(bytes);
  if (
    !["png", "jpeg", "webp"].includes(mime) ||
    (image.mimeType && image.mimeType !== "image/" + mime)
  )
    throw Error("Gemini 图片格式无效");
  return bytes;
}

async function wanx(t: Transport, model: string, input: ImageGenerationInput) {
  const payload = await t.json(
    t.path("services/aigc/multimodal-generation/generation"),
    {
      model,
      input: {
        messages: [{ role: "user", content: [{ text: input.prompt }] }],
      },
      parameters: { size: input.width + "*" + input.height, watermark: false },
    },
  );
  const part = z.object({
    image: z.string().optional(),
    url: z.string().optional(),
    b64_json: z.string().optional(),
  });
  const { output } = z
    .object({
      output: z.object({
        choices: z
          .array(z.object({ message: z.object({ content: z.array(part) }) }))
          .optional(),
        results: z.array(part).optional(),
      }),
    })
    .parse(payload);
  const items = [
    ...(output.choices?.[0]?.message.content ?? []),
    ...(output.results ?? []),
  ];
  for (const item of items) {
    if (item.b64_json) return decodeBase64(item.b64_json);
    if (item.url) return t.download(item.url);
    if (item.image) {
      if (
        /^[a-z][a-z0-9+.-]*:/i.test(item.image) &&
        !item.image.startsWith("data:")
      )
        return t.download(item.image);
      return decodeBase64(
        item.image.replace(/^data:image\/(?:png|jpeg|webp);base64,/, ""),
      );
    }
  }
  throw Error("通义万相未返回图片");
}

const vectorInput = imageGenerationInputSchema
  .pick({ prompt: true, profileId: true })
  .extend({
    style: z.string().trim().min(1).max(120).default("vector_illustration"),
  });
export async function generateVectorSvg(
  input: unknown,
  options: ImagePipelineOptions = {},
) {
  const req = vectorInput.parse(input);
  const p = resolveProfile(req.profileId, options, true);
  if (p?.providerId !== "recraft-vector")
    throw Error("未配置 Recraft 矢量服务");
  const t = transport(p, options);
  const { prompt, style } = req;
  let payload: unknown;
  try {
    payload = await t.json(t.path("vectors/generate"), { prompt, style });
  } catch (error) {
    if (!(
      error instanceof Error && /^图像服务 HTTP (404|405)$/.test(error.message)
    ))
      throw error;
    payload = await t.json(t.path("images/generations"), {
      prompt,
      style,
      model: p.model,
      response_format: "b64_json",
    });
  }
  const item = z.object({
    svg: z.string().optional(),
    b64_json: z.string().optional(),
    url: z.string().optional(),
  });
  const [result] = z.object({ data: z.array(item).min(1) }).parse(payload).data;
  const svg =
    result.svg ??
    (result.b64_json
      ? decodeBase64(result.b64_json)
      : await t.download(z.string().parse(result.url))
    ).toString("utf8");
  return {
    svg: sanitizeSvgMarkup(svg),
    providerId: p.providerId,
    model: p.model,
  };
}

async function plugin(
  input: ImageGenerationInput,
  p: ImageProviderProfile,
  options: ImagePipelineOptions,
  edit?: Edit,
): Promise<ImagePipelineResult> {
  const t = transport(p, options);
  const [x, y] = (input.aspectRatio ?? "1:1").split(":").map(Number);
  const width = input.width ?? Math.round(128 * Math.min(1, x / y)) * 8;
  const height = input.height ?? Math.round(128 * Math.min(1, y / x)) * 8;
  const dims = { ...input, width, height };
  let model = p.model,
    bytes: Buffer;
  if (p.providerId === "recraft-vector") throw Error("请使用矢量素材生成入口");
  if (p.providerId === "gemini-image") bytes = await gemini(t, model, dims);
  else if (p.providerId === "dashscope-wanx")
    bytes = await wanx(t, model, dims);
  else if (p.providerId === "comfyui-local")
    bytes = await comfy(t, p, dims, edit);
  else if (p.providerId === "bfl-flux") {
    if (edit) model = "flux-kontext-pro";
    bytes = await bfl(t, model, dims, edit);
  } else {
    let body: object;
    if (edit) {
      if (p.providerId === "openai-image" && model === "dall-e-3")
        throw Error("DALL·E 3 不支持改图，请选择 GPT-Image");
      const form = uploadForm(edit);
      form.set("prompt", input.prompt);
      form.set("model", model);
      if (edit.mode === "remove_bg") form.set("background", "transparent");
      if (p.providerId === "custom-image") form.set("mode", edit.mode);
      body = form;
    } else {
      let size = width + "x" + height;
      if (p.providerId === "openai-image") {
        const long = model === "dall-e-3" ? 1792 : 1536;
        size =
          width === height
            ? "1024x1024"
            : width > height
              ? long + "x1024"
              : "1024x" + long;
      }
      body =
        p.providerId === "siliconflow-image"
          ? { model, prompt: input.prompt, image_size: size }
          : { model, prompt: input.prompt, size };
    }
    const response = await t.json(
      edit?.mode === "remove_bg" && p.providerId === "custom-image" && t.cutout
        ? t.cutout
        : t.path(edit ? "images/edits" : "images/generations"),
      body,
    );
    const items = z
      .object({ b64_json: z.string().optional(), url: z.string().optional() })
      .array()
      .min(1);
    const standard = z.object({ data: items });
    const item =
      p.providerId === "siliconflow-image"
        ? z
            .union([
              standard.transform((r) => r.data),
              z.object({ images: items }).transform((r) => r.images),
            ])
            .parse(response)[0]
        : standard.parse(response).data[0];
    bytes = item.b64_json
      ? decodeBase64(item.b64_json)
      : await t.download(z.string().parse(item.url));
  }
  return {
    ...checkedAsset(bytes, input.prompt),
    engine: "remote-plugin",
    providerId: p.providerId,
    model,
  };
}
async function runPlugin(...args: Parameters<typeof plugin>) {
  try {
    return await plugin(...args);
  } catch (error) {
    if (!(error instanceof Error)) throw Error("图像服务请求失败");
    const key = args[1].apiKey;
    if (key && error.message.includes(key))
      throw Error(error.message.split(key).join("••••"));
    throw error;
  }
}
export async function generateImageAsset(
  input: unknown,
  options: ImagePipelineOptions = {},
) {
  const req = imageGenerationInputSchema.parse(input);
  const p = resolveProfile(req.profileId, options, false);
  if (!p) throw Error(unconfigured);
  return runPlugin(req, p, options);
}
export async function editImageAsset(
  input: unknown,
  options: ImagePipelineOptions = {},
): Promise<ImagePipelineResult> {
  options.signal?.throwIfAborted();
  const req = imageEditInputSchema.parse(input);
  const header = /^data:image\/(png|jpeg|webp);base64,/.exec(req.imageDataUrl);
  if (!header) throw Error("需要 PNG、JPEG 或 WebP Base64 图片");
  const bytes = decodeBase64(req.imageDataUrl.slice(header[0].length));
  const { mime, width, height } = inspectImageBytes(bytes);
  if (mime !== header[1]) throw Error("图片格式与声明不一致");
  const p =
    req.mode === "remove_bg" && req.preferLocal
      ? null
      : resolveProfile(req.profileId, options);
  if (
    req.mode === "remove_bg" &&
    (!p || !IMAGE_PROVIDER_PRESETS[p.providerId].supportsRemoveBg)
  ) {
    return {
      ...checkedAsset(removeBackgroundLocalMatting(bytes), "本地去背"),
      engine: "local-alpha-matting",
      providerId: "local-matting",
      note: "已使用本地前景边缘抠图（可在设置中接入云端专业抠图模型）",
    };
  }
  if (!p) throw Error(unconfigured);
  if (!IMAGE_PROVIDER_PRESETS[p.providerId].supportsReplaceBg)
    throw Error("当前图像服务不支持此改图操作");
  const instruction = {
    remove_bg:
      "Remove the background. Preserve the subject and return transparent pixels.",
    replace_bg:
      "Replace only the background, preserving the foreground subject.",
    variation: "Create a variation of the supplied image.",
  }[req.mode];
  return runPlugin(
    {
      prompt: [instruction, req.prompt].filter(Boolean).join(" "),
      width: Math.max(64, Math.min(2048, Math.round(width / 8) * 8)),
      height: Math.max(64, Math.min(2048, Math.round(height / 8) * 8)),
    },
    p,
    options,
    { mode: req.mode, mime, bytes },
  );
}

function paeth(left: number, up: number, corner: number) {
  const estimate = left + up - corner;
  const a = Math.abs(estimate - left),
    b = Math.abs(estimate - up),
    c = Math.abs(estimate - corner);
  return a <= b && a <= c ? left : b <= c ? up : corner;
}
function pngChunk(type: string, data: Buffer) {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length);
  chunk.write(type, 4, "ascii");
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, -4)), chunk.length - 4);
  return chunk;
}
// Canvas clients can normalize JPEG/WebP, indexed and interlaced inputs to an
// 8-bit RGB(A) PNG using canvas.toDataURL("image/png") before requesting local removal.
function decodeCanvasPng(bytes: Buffer) {
  const { width, height, mime } = inspectImageBytes(bytes);
  if (
    mime !== "png" ||
    bytes[24] !== 8 ||
    ![2, 6].includes(bytes[25]) ||
    bytes[26] ||
    bytes[27] ||
    bytes[28]
  )
    throw Error(
      "本地去背需要 8 位非交错 RGB/RGBA PNG，请先将图片转换为 PNG 或连接云端抠图插件",
    );
  if (bytes.length > imageByteLimit || width * height > 12_000_000)
    throw Error("图片超出本地去背容量");
  const channels = bytes[25] === 6 ? 4 : 3;
  const data: Buffer[] = [];
  let ended = false;
  for (let i = 8; i + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(i),
      end = i + 8 + length;
    if (
      end + 4 > bytes.length ||
      crc32(bytes.subarray(i + 4, end)) !== bytes.readUInt32BE(end)
    )
      throw Error("PNG 数据损坏");
    const type = bytes.toString("ascii", i + 4, i + 8);
    if (type === "IHDR" && (i !== 8 || length !== 13))
      throw Error("PNG 头无效");
    if (type === "tRNS") throw Error("请先将透明色 PNG 转换为 RGBA PNG");
    if (type === "IDAT") data.push(bytes.subarray(i + 8, end));
    if (type === "IEND") {
      ended = length === 0 && end + 4 === bytes.length;
      break;
    }
    i = end + 4;
  }
  if (!ended) throw Error("PNG 数据不完整");
  const stride = width * channels,
    row = stride + 1;
  const raw = inflateSync(Buffer.concat(data), {
    maxOutputLength: height * row,
  });
  if (raw.length !== height * row) throw Error("PNG 扫描行长度无效");
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * row];
    if (filter > 4) throw Error("PNG 滤波类型无效");
    for (let x = 0; x < stride; x++) {
      const i = y * row + 1 + x;
      const left = x >= channels ? raw[i - channels] : 0,
        up = y ? raw[i - row] : 0,
        corner = y && x >= channels ? raw[i - row - channels] : 0;
      const predictor =
        filter === 1
          ? left
          : filter === 2
            ? up
            : filter === 3
              ? Math.floor((left + up) / 2)
              : filter === 4
                ? paeth(left, up, corner)
                : 0;
      raw[i] += predictor;
      const offset = (y * width + Math.floor(x / channels)) * 4;
      pixels[offset + (x % channels)] = raw[i];
      if (channels === 3) pixels[offset + 3] = 255;
    }
  }
  return { width, height, pixels };
}
export function removeBackgroundLocalMatting(bytes: Buffer): Buffer {
  const { width, height, pixels } = decodeCanvasPng(bytes);
  const count = width * height;
  const border: number[] = [];
  for (let x = 0; x < width; x++) {
    border.push(x);
    if (height > 1) border.push(count - width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    border.push(y * width);
    if (width > 1) border.push(y * width + width - 1);
  }
  // The most frequent quantized border color resists isolated foreground touches.
  const bins = new Map<
    number,
    { n: number; r: number; g: number; b: number }
  >();
  for (const i of border) {
    const [r, g, b, a] = pixels.subarray(i * 4, i * 4 + 4);
    if (!a) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bin = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bin.n++;
    bin.r += r;
    bin.g += g;
    bin.b += b;
    bins.set(key, bin);
  }
  const bg = [...bins.values()].sort((a, b) => b.n - a.n)[0];
  if (bg) {
    const r = bg.r / bg.n,
      g = bg.g / bg.n,
      b = bg.b / bg.n;
    const visited = new Uint8Array(count),
      queue = new Uint32Array(count);
    let head = 0,
      tail = 0;
    const visit = (i: number) => {
      if (visited[i]) return;
      visited[i] = 1;
      const j = 4 * i;
      const dist = Math.max(
        Math.abs(pixels[j] - r),
        Math.abs(pixels[j + 1] - g),
        Math.abs(pixels[j + 2] - b),
      );
      if (dist >= 64 && pixels[j + 3]) return;
      pixels[j + 3] = Math.round(pixels[j + 3] * Math.max(0, (dist - 16) / 48));
      queue[tail++] = i;
    };
    for (const i of border) visit(i);
    while (head < tail) {
      const i = queue[head++],
        x = i % width;
      if (x) visit(i - 1);
      if (x + 1 < width) visit(i + 1);
      if (i >= width) visit(i - width);
      if (i + width < count) visit(i + width);
    }
  }
  const header = Buffer.from(bytes.subarray(16, 29));
  header[9] = 6;
  const stride = 4 * width,
    raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++)
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([
    bytes.subarray(0, 8),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

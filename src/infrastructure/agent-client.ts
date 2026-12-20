import { createSignal } from "../application/signal";
import type { DesignDocument } from "../domain/document";
import type {
  ComponentLibrary,
  LibraryAiGuide,
} from "../domain/library-schema";
import {
  scanReactCodebaseToLibrary,
  type ScannedSourceFile,
} from "../agent/code-connect-scanner";
import type { GeneratedLibraryPlaybook } from "../agent/library-intelligence";
import type { PartialDesignSnapshot } from "../agent/streaming-parser";
import type {
  HarnessBridgeSubmission,
  HarnessChatResult,
  HarnessStreamEvent,
} from "../agent/harness/types";
import {
  IMAGE_PROVIDER_PRESETS as IMAGE_BACKEND_PRESETS,
  type ImageEditInput,
  type ImageGenerationInput,
  type ImagePipelineResult,
  type ImageProviderId,
} from "../agent/image-providers";
import {
  listPublicProviderPresets,
  type ProviderPresetPublic,
} from "../agent/provider-registry";
import type { SkillSettings } from "../agent/skills";
import type { HtmlDesignDraftProposal } from "../agent/forma-tools";
import type { VisualCritiqueResult } from "../agent/design-engine";
import type {
  SkillSummary,
  SkillsListResponse,
  SkillDetail,
  ImportSkillPayload,
  MaskedProviderProfile,
  AgentStatusResponse,
  DetectProviderRequest,
  DetectProviderResponse,
  SaveProviderProfileRequest,
  UpdateProviderProfileRequest,
  AgentAttachment,
  AgentChatRequest,
  AgentChatProgress,
  AgentChatResult,
  MaskedImageProviderProfileView,
  DetectedManagedCliPublic,
  SearchProviderId,
  SearchProvidersStatusResponse,
  SearchProviderPatch,
  ImageProvidersStatusResponse,
  SaveImageProviderPayload,
  CodeConnectScanResult,
  HarnessChatCallbacks,
} from "../application/ports/agent";
export type * from "../application/ports/agent";

export const IMAGE_CONFIGURED_HINT_KEY = "forma.image.configured-hint";

export function hasConfiguredImageHint(): boolean {
  try {
    return (
      typeof localStorage !== "undefined" &&
      localStorage.getItem(IMAGE_CONFIGURED_HINT_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export function syncConfiguredImageHint(configured: boolean): void {
  try {
    if (typeof localStorage !== "undefined") {
      if (configured) localStorage.setItem(IMAGE_CONFIGURED_HINT_KEY, "1");
      else localStorage.removeItem(IMAGE_CONFIGURED_HINT_KEY);
    }
  } catch {
    // A blocked preference write must not hide a successful configuration.
  }
  imageConfiguration.emit(configured);
}
const imageConfiguration = createSignal<boolean>();
export const onImageConfiguration = imageConfiguration.subscribe;

export const AGENT_CONFIGURED_HINT_KEY = "forma.agent.configured-hint";

export function hasConfiguredAgentHint(): boolean {
  if (
    typeof window !== "undefined" &&
    (window as Window & { formaDesktop?: { agentConfigured?: boolean } })
      .formaDesktop?.agentConfigured === true
  )
    return true;
  try {
    return (
      typeof localStorage !== "undefined" &&
      localStorage.getItem(AGENT_CONFIGURED_HINT_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export function syncConfiguredAgentHint(configured: boolean): void {
  try {
    if (typeof localStorage === "undefined") return;
    if (configured) localStorage.setItem(AGENT_CONFIGURED_HINT_KEY, "1");
    else localStorage.removeItem(AGENT_CONFIGURED_HINT_KEY);
  } catch {
    // Storage can be unavailable in private or restricted contexts.
  }
}

export function readImageFileAsAttachment(
  file: File,
  maxBytes = 8 * 1024 * 1024,
): Promise<AgentAttachment> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("请选择 PNG、JPEG 或 WebP 参考图"));
      return;
    }
    if (file.size > maxBytes) {
      reject(new Error("参考图大小不能超过 8 MB"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("读取参考图失败"));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("无法编码参考图"));
        return;
      }
      resolve({
        name: file.name || "参考图",
        mimeType: file.type,
        dataUrl: reader.result,
      });
    };
    reader.readAsDataURL(file);
  });
}

function normalizeStatus(raw: unknown): AgentStatusResponse {
  const data = (
    raw && typeof raw === "object" ? raw : {}
  ) as Partial<AgentStatusResponse>;
  const profiles = Array.isArray(data.profiles) ? data.profiles : [];
  const activeProfile = data.activeProfile ?? null;
  const activeProfileId =
    typeof data.activeProfileId === "string"
      ? data.activeProfileId
      : (activeProfile?.id ?? null);
  return {
    configured: Boolean(data.configured),
    activeProfileId,
    activeProfile,
    profiles,
  };
}

async function parseErrorResponse(
  response: Response,
  fallback: string,
): Promise<string> {
  const text = await response.text().catch(() => "");
  if (!text) return `${fallback}（HTTP ${response.status}）`;
  try {
    const parsed = JSON.parse(text) as { error?: unknown; message?: unknown };
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error;
    }
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return parsed.message;
    }
  } catch {
    // Plain text fallback below
  }
  return text.length > 220 ? `${text.slice(0, 220)}…` : text;
}

export async function fetchProviders(
  signal?: AbortSignal,
): Promise<ProviderPresetPublic[]> {
  const response = await fetch("/api/agent/providers", {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(
      await parseErrorResponse(response, "获取模型供应商列表失败"),
    );
  }
  const data = (await response.json()) as {
    providers?: ProviderPresetPublic[];
  };
  return Array.isArray(data.providers) && data.providers.length > 0
    ? data.providers
    : listPublicProviderPresets();
}

export async function fetchAgentStatus(
  signal?: AbortSignal,
): Promise<AgentStatusResponse> {
  const response = await fetch("/api/agent/status", {
    method: "GET",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response, "无法连接本地 AI 服务"));
  }
  const status = normalizeStatus(await response.json());
  signal?.throwIfAborted();
  syncConfiguredAgentHint(Boolean(status.configured && status.activeProfile));
  return status;
}

function requireSelectedProvider(id: string) {
  if (!id?.trim() || id.trim() === "auto")
    throw new Error("请先选择模型供应商");
}

export async function detectProvider(
  payload: DetectProviderRequest,
  signal?: AbortSignal,
): Promise<DetectProviderResponse> {
  requireSelectedProvider(payload.providerId);
  const response = await fetch("/api/agent/detect", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response, "连接模型服务失败"));
  }
  return (await response.json()) as DetectProviderResponse;
}

export async function saveProviderProfile(
  payload: SaveProviderProfileRequest,
  signal?: AbortSignal,
): Promise<{ profile: MaskedProviderProfile; status: AgentStatusResponse }> {
  requireSelectedProvider(payload.providerId);
  const response = await fetch("/api/agent/profiles", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response, "保存模型配置失败"));
  }
  const data = (await response.json()) as {
    profile: MaskedProviderProfile;
    status: AgentStatusResponse;
  };
  const res = { profile: data.profile, status: normalizeStatus(data.status) };
  syncConfiguredAgentHint(
    Boolean(res.status.configured && res.status.activeProfile),
  );
  return res;
}

export async function updateProviderProfile(
  id: string,
  payload: UpdateProviderProfileRequest,
  signal?: AbortSignal,
): Promise<{ profile: MaskedProviderProfile; status: AgentStatusResponse }> {
  const response = await fetch(
    `/api/agent/profiles/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal,
    },
  );
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response, "更新模型配置失败"));
  }
  const data = (await response.json()) as {
    profile: MaskedProviderProfile;
    status: AgentStatusResponse;
  };
  const res = { profile: data.profile, status: normalizeStatus(data.status) };
  syncConfiguredAgentHint(
    Boolean(res.status.configured && res.status.activeProfile),
  );
  return res;
}

export async function deleteProviderProfile(
  id: string,
  signal?: AbortSignal,
): Promise<{ deleted: true; status: AgentStatusResponse }> {
  const response = await fetch(
    `/api/agent/profiles/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: { Accept: "application/json" },
      signal,
    },
  );
  if (!response.ok) {
    throw new Error(await parseErrorResponse(response, "删除模型配置失败"));
  }
  const data = (await response.json()) as {
    deleted: true;
    status: AgentStatusResponse;
  };
  const res = { deleted: data.deleted, status: normalizeStatus(data.status) };
  syncConfiguredAgentHint(
    Boolean(res.status.configured && res.status.activeProfile),
  );
  return res;
}

async function requestAgentJson<T>(
  path: string,
  method: string,
  signal?: AbortSignal,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api/agent/${path}`, {
    method,
    signal,
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(await parseErrorResponse(response, "本机 AI 服务请求失败"));
  return response.json();
}

export function fetchLibraryPlaybook(
  library: ComponentLibrary,
  existingGuide?: LibraryAiGuide,
  signal?: AbortSignal,
) {
  return requestAgentJson<GeneratedLibraryPlaybook>(
    "library-playbook",
    "POST",
    signal,
    { library, existingGuide },
  );
}

export async function requestVisualCritique(
  req: {
    prompt: string;
    htmlDraft: HtmlDesignDraftProposal;
    renderedImageDataUrl: string;
    renderedImages?: Array<{ refId?: string; name: string; dataUrl: string }>;
    document?: DesignDocument;
    selection?: string | null;
    profileId?: string;
    model?: string;
    activeSkills?: string[];
  },
  signal?: AbortSignal,
): Promise<VisualCritiqueResult> {
  return requestAgentJson<VisualCritiqueResult>(
    "critique",
    "POST",
    signal,
    req,
  );
}

export function refreshProviderProfile(id: string, signal?: AbortSignal) {
  return requestAgentJson<{
    profile: MaskedProviderProfile;
    status: AgentStatusResponse;
    probeNote?: string;
  }>(`profiles/${encodeURIComponent(id)}/refresh`, "POST", signal, {});
}

export function fetchSkills(signal?: AbortSignal) {
  return requestAgentJson<SkillsListResponse>("skills", "GET", signal);
}

export async function fetchSkillDetail(id: string, signal?: AbortSignal) {
  const { skill } = await requestAgentJson<{ skill: SkillDetail }>(
    `skills/${encodeURIComponent(id)}`,
    "GET",
    signal,
  );
  return skill;
}

export function rescanSkills(signal?: AbortSignal) {
  return requestAgentJson<SkillsListResponse>(
    "skills/rescan",
    "POST",
    signal,
    {},
  );
}

export function updateSkillSettings(
  patch: Pick<SkillSettings, "scanExternalStandardDirs">,
  signal?: AbortSignal,
) {
  return requestAgentJson<SkillsListResponse>(
    "skills/settings",
    "POST",
    signal,
    patch,
  );
}

export function importSkill(payload: ImportSkillPayload, signal?: AbortSignal) {
  return requestAgentJson<SkillsListResponse & { skill: SkillSummary }>(
    "skills/import",
    "POST",
    signal,
    payload,
  );
}

export function setSkillEnabled(
  id: string,
  enabled: boolean,
  signal?: AbortSignal,
) {
  return requestAgentJson<SkillsListResponse>(
    `skills/${encodeURIComponent(id)}`,
    "PATCH",
    signal,
    { enabled },
  );
}

export function deleteSkill(id: string, signal?: AbortSignal) {
  return requestAgentJson<SkillsListResponse>(
    `skills/${encodeURIComponent(id)}`,
    "DELETE",
    signal,
  );
}
export function fetchManagedCliStatus(signal?: AbortSignal) {
  return requestAgentJson<{ clis: DetectedManagedCliPublic[] }>(
    "cli/status",
    "GET",
    signal,
  );
}
export function fetchSearchProviders(signal?: AbortSignal) {
  return requestAgentJson<SearchProvidersStatusResponse>(
    "search-providers",
    "GET",
    signal,
  );
}
const searchProviderChanges = createSignal<void>();
export const onSearchProvidersChanged = searchProviderChanges.subscribe;
function notifySearchProviderChange(status: SearchProvidersStatusResponse) {
  searchProviderChanges.emit();
  return status;
}
export function updateSearchProviders(
  patch: SearchProviderPatch,
  signal?: AbortSignal,
) {
  return requestAgentJson<SearchProvidersStatusResponse>(
    "search-providers",
    "PATCH",
    signal,
    patch,
  ).then(notifySearchProviderChange);
}
export function deleteSearchProvider(
  id: SearchProviderId,
  signal?: AbortSignal,
) {
  return requestAgentJson<SearchProvidersStatusResponse>(
    "search-providers/" + encodeURIComponent(id),
    "DELETE",
    signal,
  ).then(notifySearchProviderChange);
}

interface RawImageProfile {
  id: string;
  providerId: ImageProviderId | string;
  name?: string;
  providerName?: string;
  label?: string;
  maskedKey: string;
  baseUrl: string;
  model: string;
  cutoutUrl?: string;
  updatedAt?: string;
}

function normalizeImageProfile(
  raw: RawImageProfile,
): MaskedImageProviderProfileView {
  const presetName =
    raw.providerId in IMAGE_BACKEND_PRESETS
      ? IMAGE_BACKEND_PRESETS[raw.providerId as ImageProviderId].name
      : raw.providerId;
  const providerName = raw.providerName || presetName;
  const label =
    raw.label || (raw.name && raw.name !== presetName ? raw.name : undefined);
  return {
    id: raw.id,
    providerId: raw.providerId,
    providerName,
    ...(label ? { label } : {}),
    maskedKey: raw.maskedKey ?? "",
    baseUrl: raw.baseUrl,
    model: raw.model,
    ...(raw.cutoutUrl ? { cutoutUrl: raw.cutoutUrl } : {}),
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}
interface RawImageStatus {
  autoReuseChatKey?: boolean;
  reusableChatImageProviders?: ImageProviderId[];
  configured?: boolean;
  activeProfileId?: string | null;
  activeProfile?: RawImageProfile | null;
  profiles?: RawImageProfile[];
}
function normalizeImageProvidersStatus(
  raw: RawImageStatus,
): ImageProvidersStatusResponse {
  const profiles = Array.isArray(raw.profiles)
    ? raw.profiles.map(normalizeImageProfile)
    : [];
  const activeProfile = raw.activeProfile
    ? normalizeImageProfile(raw.activeProfile)
    : (profiles[0] ?? null);
  const configured = Boolean(raw.configured && activeProfile);
  syncConfiguredImageHint(configured);
  return {
    configured,
    autoReuseChatKey: raw.autoReuseChatKey ?? false,
    reusableChatImageProviders: raw.reusableChatImageProviders ?? [],
    activeProfileId: raw.activeProfileId ?? activeProfile?.id ?? null,
    activeProfile,
    profiles,
  };
}

export async function fetchImageProviders(
  signal?: AbortSignal,
): Promise<ImageProvidersStatusResponse> {
  const raw = await requestAgentJson<RawImageStatus>(
    "image-providers",
    "GET",
    signal,
  );
  return normalizeImageProvidersStatus(raw);
}

export async function updateImageReuseSetting(
  autoReuseChatKey: boolean,
  signal?: AbortSignal,
) {
  const raw = await requestAgentJson<RawImageStatus>(
    "image-providers",
    "PATCH",
    signal,
    { autoReuseChatKey },
  );
  return normalizeImageProvidersStatus(raw);
}

export async function saveImageProvider(
  input: SaveImageProviderPayload,
  signal?: AbortSignal,
): Promise<ImageProvidersStatusResponse> {
  const raw = await requestAgentJson<RawImageStatus>(
    "image-providers",
    "POST",
    signal,
    {
      providerId: input.providerId,
      ...(input.label?.trim() ? { name: input.label.trim() } : {}),
      baseUrl: input.baseUrl,
      model: input.model,
      apiKey: input.apiKey ?? "",
      ...(input.cutoutUrl?.trim() ? { cutoutUrl: input.cutoutUrl.trim() } : {}),
    },
  );
  return normalizeImageProvidersStatus(raw);
}

export async function activateImageProvider(
  id: string,
  signal?: AbortSignal,
): Promise<ImageProvidersStatusResponse> {
  const raw = await requestAgentJson<RawImageStatus>(
    `image-providers/${encodeURIComponent(id)}/activate`,
    "POST",
    signal,
    {},
  );
  return normalizeImageProvidersStatus(raw);
}

export function testImageProvider(id: string, signal?: AbortSignal) {
  return requestAgentJson<{ ok: boolean; note?: string }>(
    `image-providers/${encodeURIComponent(id)}/test`,
    "POST",
    signal,
    {},
  );
}

export async function deleteImageProvider(
  id: string,
  signal?: AbortSignal,
): Promise<ImageProvidersStatusResponse> {
  const raw = await requestAgentJson<RawImageStatus>(
    `image-providers/${encodeURIComponent(id)}`,
    "DELETE",
    signal,
  );
  return normalizeImageProvidersStatus(raw);
}

export function generateImageStudio(
  input: ImageGenerationInput,
  signal?: AbortSignal,
) {
  return requestAgentJson<ImagePipelineResult>(
    "images/generate",
    "POST",
    signal,
    input,
  );
}

export function editImageStudio(input: ImageEditInput, signal?: AbortSignal) {
  return requestAgentJson<ImagePipelineResult>(
    "images/edit",
    "POST",
    signal,
    input,
  );
}

export function scanCodeConnectRepo(
  input: {
    repoPath: string;
    importPrefix?: string;
    libraryName?: string;
    existingLibrary?: ComponentLibrary;
  },
  signal?: AbortSignal,
) {
  return requestAgentJson<CodeConnectScanResult>(
    "code-connect/scan",
    "POST",
    signal,
    input,
  );
}

export function scanCodeConnectBrowserFiles(input: {
  files: ScannedSourceFile[];
  importPrefix?: string;
  libraryName?: string;
  existingLibrary?: ComponentLibrary;
}): CodeConnectScanResult {
  return scanReactCodebaseToLibrary(input.files, {
    importPrefix: input.importPrefix,
    libraryName: input.libraryName,
    existingLibrary: input.existingLibrary,
  });
}

function parseSseBlock(block: string): { event: string; data: string } | null {
  const trimmed = block.trim();
  if (!trimmed) return null;
  let event = "message";
  const dataLines: string[] = [];
  for (const rawLine of trimmed.split(/\r?\n/)) {
    if (rawLine.startsWith(":")) continue;
    const colon = rawLine.indexOf(":");
    const field = colon === -1 ? rawLine : rawLine.slice(0, colon);
    let value = colon === -1 ? "" : rawLine.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") {
      event = value || "message";
    } else if (field === "data") {
      dataLines.push(value);
    }
  }
  if (!dataLines.length) return null;
  return { event, data: dataLines.join("\n") };
}

export async function streamAgentChat(
  payload: AgentChatRequest,
  onProgress?: (progress: AgentChatProgress) => void,
  signal?: AbortSignal,
  onPartial?: (snapshot: PartialDesignSnapshot) => void,
  onEvent?: (event: HarnessStreamEvent) => void,
): Promise<AgentChatResult> {
  const endpoint =
    payload.executor === "local-codex"
      ? "/api/agent/local-codex/chat"
      : "/api/agent/chat";
  return readChatStream<AgentChatResult>(
    endpoint,
    payload,
    { onProgress, onPartial, onEvent },
    signal,
  );
}

export async function submitHarnessBridgeResult(
  submission: HarnessBridgeSubmission,
  bridgeToken: string,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/agent/harness/tool-result", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forma-Bridge-Token": bridgeToken,
    },
    body: JSON.stringify(submission),
    signal,
  });
  if (!response.ok)
    throw new Error(await parseErrorResponse(response, "画布工具结果回传失败"));
}

const harnessEvents = {
  section_preview: true,
  warning: true,
  plan_updated: true,
  qa_result: true,
  web_search_result: true,
  harness_init: true,
  thought_delta: true,
  text_delta: true,
  tool_start: true,
  tool_result: true,
  canvas_op: true,
  bridge_request: true,
  working_state: true,
  compaction: true,
  skill_activated: true,
} satisfies Record<HarnessStreamEvent["type"], true>;

export function streamHarnessChat(
  payload: AgentChatRequest,
  callbacks: HarnessChatCallbacks,
  signal?: AbortSignal,
): Promise<HarnessChatResult> {
  return readChatStream<HarnessChatResult>(
    "/api/agent/chat",
    { ...payload, harnessMode: true },
    callbacks,
    signal,
  );
}

async function readChatStream<
  Result extends AgentChatResult | HarnessChatResult,
>(
  endpoint: string,
  payload: AgentChatRequest,
  { onEvent, onProgress, onPartial }: HarnessChatCallbacks,
  signal?: AbortSignal,
): Promise<Result> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream, application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response, "AI 设计生成失败"));
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("text/event-stream") || !response.body) {
    const json = (await response.json()) as Result & {
      error?: string;
    };
    if (json.error) {
      throw new Error(json.error);
    }
    return json;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: Result | null = null;
  let streamError: string | null = null;

  const handleBlock = (rawBlock: string) => {
    const parsed = parseSseBlock(rawBlock);
    if (!parsed) return;
    let body: unknown;
    try {
      body = JSON.parse(parsed.data);
    } catch {
      if (parsed.event === "error") {
        streamError = parsed.data || "生成失败";
      }
      return;
    }

    if (parsed.event === "progress") {
      const p = body as Partial<AgentChatProgress>;
      if (typeof p.message === "string") {
        onProgress?.({
          stage: typeof p.stage === "string" ? p.stage : "generating",
          message: p.message,
          detail: typeof p.detail === "string" ? p.detail : undefined,
        });
      }
    } else if (parsed.event === "partial") {
      onPartial?.(body as PartialDesignSnapshot);
    } else if (parsed.event === "result") {
      finalResult = body as Result;
    } else if (parsed.event === "error") {
      const errObj = body as { error?: unknown; message?: unknown };
      streamError =
        typeof errObj.error === "string"
          ? errObj.error
          : typeof errObj.message === "string"
            ? errObj.message
            : "AI 生成失败";
    } else if (
      onEvent &&
      Object.hasOwn(harnessEvents, parsed.event) &&
      body &&
      typeof body === "object"
    ) {
      onEvent({ ...body, type: parsed.event } as HarnessStreamEvent);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        handleBlock(block);
        if (streamError) {
          throw new Error(streamError);
        }
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      handleBlock(buffer);
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }

  if (streamError) {
    throw new Error(streamError);
  }
  if (!finalResult) {
    throw new Error("模型连接提前中断，未收到完整生成结果");
  }
  return finalResult;
}
export async function cancelDraftRequest(
  runId: string,
  token: string,
  taskId: string,
  signal: AbortSignal,
) {
  const response = await fetch("/api/agent/harness/cancel-page-draft", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forma-Bridge-Token": token,
    },
    body: JSON.stringify({ runId, taskId }),
    signal,
  });
  if (!response.ok)
    throw Error(
      response.status === 409 ? "此页起稿已结束" : "未能停止此页起稿",
    );
}

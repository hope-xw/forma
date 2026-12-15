import { agentTargets } from "../src/agent/edit-scope";
import {
  ModelRequestBudget,
  missingDeliverable,
  requestedPages,
  seedConfirmedScope,
} from "../src/agent/harness/delivery-checkpoint";
import {
  cancelPageDraftPath,
  cancelPageDraftSchema,
} from "./page-task-controls";
import { runManagedDelivery } from "./managed-delivery";
import {
  parallelPageScopeAllowed,
  ParallelPages,
} from "../src/agent/harness/parallel-pages";
import { codexPageAdapter } from "./codex-pages";
import { resumeDesignPlanSchema } from "../src/agent/harness/design-plan-schema";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { bridgeSubmissionSchema, HarnessBridgeHub } from "./agent-bridge";
import {
  resolveHarnessRoute,
  runHarnessDesignChat,
  type HarnessStreamEvent,
  type HarnessChatResult,
  type CriticModelConfig,
  type RunHarnessChatOptions,
} from "../src/agent/harness";
import {
  emptyArtboards,
  HarnessCanvasToolExecutor,
} from "../src/agent/harness/canvas-tools";
import { buildHarnessSystemPrompt } from "../src/agent/harness/context-manager";
import { ProgressiveSkillLoader } from "../src/agent/harness/skill-loader";
import { runDeterministicArtboardQa } from "../src/agent/qa/deterministic-qa";
import { createVisualAssetRouter } from "../src/agent/asset-router";
import {
  SearchConfigStore,
  runWebSearch,
  fetchReferenceSummary,
} from "./search-providers";
import { HarnessMcpSessionRegistry } from "./mcp-harness-tools";
import { detectManagedClis, runManagedCliHarness } from "./managed-harness";
import { scanLocalCodebase } from "./code-connect";
import { runLocalCodex } from "./local-codex";
import pkg from "../package.json";
import { imageAssets } from "../src/domain/images";
import { parseDocument } from "../src/domain/document";
import {
  assetTierSchema,
  libraryAiGuideSchema,
  parseLibrary,
} from "../src/domain/library-schema";
import { generateLibraryPlaybook } from "../src/agent/library-intelligence";
import {
  htmlArtboardSchema,
  scopeProposalSchema,
} from "../src/agent/forma-tools";
import {
  inferModelCapabilities,
  probeProvider,
} from "../src/agent/capabilities";
import {
  critiquePngDataUrl,
  designChatTimeoutMs,
  runDesignChat,
  runVisualCritique,
} from "../src/agent/design-engine";
import { generationSchema } from "../src/agent/provider";
import { listPublicProviderPresets } from "../src/agent/provider-registry";
import { jsonRpcErrorCodes } from "./a2a-protocol";
import {
  A2ARpcError,
  createA2AServer,
  type A2ARuntimeAdapter,
} from "./a2a-server";
import { ImageConfigStore } from "./image-config-store";
import {
  editImageAsset,
  generateImageAsset,
  generateVectorSvg,
  testImageProviderConnection,
} from "./image-pipeline";
import { listPublicImagePresets } from "../src/agent/image-providers";
import type { ImageGeneratorCallback } from "../src/agent/media-assets";
import { designDirectionSchema } from "../src/domain/design-direction";
import {
  AgentConfigStore,
  type ResolvedProviderProfile,
} from "./agent-config-store";
import {
  clearSessionProposalByTask,
  getLiveSession,
  recordSessionClient,
  resolveBearerSessionKey,
  runSessionDesignSystem,
  runSessionExportReact,
  runSessionLint,
  runSessionRenderPreview,
  sessionRequest,
  submitSessionProposal,
} from "./agent-sessions";
import {
  createFormaMcpHttpHandler,
  createHarnessMcpHttpHandler,
} from "./mcp-http";
import {
  runDelegatedDesignTask,
  type DelegateDesignRunner,
} from "./runtime-capabilities";
import { SkillRegistry } from "./skill-registry";

export interface AgentHttpOptions {
  configDir?: string;
  origins?: string[];
  allowSameHostLoopback?: boolean;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  store?: AgentConfigStore;
  imageStore?: ImageConfigStore;
  skillRegistry?: SkillRegistry;
  workspaceDir?: string;
}

const DEFAULT_ORIGINS = [
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
  "forma://app",
];

const detectSchema = z.object({
  providerId: z.string().trim().max(64).optional(),
  apiKey: z.string().max(4096).optional(),
  baseUrl: z.string().trim().max(1024).optional(),
  preferredModel: z.string().trim().max(200).optional(),
});

const capabilityOverridesSchema = z
  .object({
    supportsVision: z.boolean().optional(),
    supportsTools: z.boolean().optional(),
    isReasoning: z.boolean().optional(),
    maxContextTokens: z.number().int().positive().optional(),
    maxOutputTokens: z.number().int().positive().optional(),
    structuredOutput: z
      .enum(["json_schema", "json_object", "tool_call", "prompt_json"])
      .optional(),
  })
  .nullish();

const routingPreference = z.enum(["auto", "fast", "flagship"]).optional();
const routingModel = z.string().trim().min(1).max(200);
const createProfileSchema = z.object({
  routingPreference,
  fastModel: routingModel.optional(),
  flagshipModel: routingModel.optional(),
  capabilityOverrides: capabilityOverridesSchema,
  providerId: z.string().trim().max(64).optional(),
  apiKey: z.string().max(4096).optional(),
  baseUrl: z.string().trim().max(1024).optional(),
  selectedModel: z.string().trim().max(200).optional(),
  label: z.string().trim().max(120).optional(),
});

const updateProfileSchema = z.object({
  routingPreference,
  fastModel: routingModel.nullable().optional(),
  flagshipModel: routingModel.nullable().optional(),
  capabilityOverrides: capabilityOverridesSchema,
  activate: z.boolean().optional(),
  selectedModel: z.string().trim().min(1).max(200).optional(),
  label: z.string().trim().min(1).max(120).optional(),
  baseUrl: z.string().trim().max(1024).optional(),
  apiKey: z.string().max(4096).trim().optional(),
});

const skillImportSchema = z.union([
  z.strictObject({
    skillMd: z.string().min(1),
    slug: z.string().optional(),
    resources: z
      .array(z.object({ path: z.string(), content: z.string() }))
      .optional(),
  }),
  z.strictObject({ localDirPath: z.string().min(1) }),
]);
const skillSettingsSchema = z.strictObject({
  scanExternalStandardDirs: z.boolean().optional(),
});
const skillEnabledSchema = z.strictObject({ enabled: z.boolean() });
const codeConnectScanSchema = z
  .strictObject({
    repoPath: z.string().trim().min(1).max(2048).optional(),
    files: z
      .array(
        z.strictObject({
          path: z.string().min(1).max(512),
          content: z.string().max(512 * 1024),
        }),
      )
      .max(500)
      .optional(),
    importPrefix: z.string().trim().max(240).optional(),
    libraryName: z.string().trim().max(160).optional(),
    libraryId: z.string().trim().max(128).optional(),
    existingLibrary: z.unknown().optional(),
    pruneMissing: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.repoPath || v.files?.length), {
    message: "必须提供本地仓库路径或待扫描源码文件列表",
  });

const libraryPlaybookRequestSchema = z.strictObject({
  library: z.unknown(),
  existingGuide: libraryAiGuideSchema.optional(),
});
const targetLibraryId = z.string().trim().min(1).max(128);
const memoryId = z.string().max(128).optional();
const episodeId = z.string().min(1).max(128);
const episodeName = z.string().max(200).trim().min(1);
const recalledEpisodeSchema = z.strictObject({
  id: episodeId,
  title: z.string().max(120).trim().min(1),
  sourceFileKey: z.string().min(1).max(200),
  sourceFileName: episodeName,
  isCurrentFile: z.boolean(),
  libraryId: episodeId.optional(),
  libraryName: episodeName.optional(),
  prompt: z.string().max(16000),
  summary: z.string().max(2000),
  mode: z.enum(["generate", "edit"]),
  screens: z
    .array(
      z.strictObject({
        rootId: episodeId,
        name: episodeName,
        role: z.enum(["primary", "overlay", "exception", "detail"]),
        width: z.number().nonnegative(),
        height: z.number().nonnegative(),
        nodeCount: z.number().int().positive(),
        componentIds: z.array(episodeId).max(64),
        sampleTexts: z.array(z.string().max(240)).max(6),
      }),
    )
    .max(24),
  componentsUsed: z
    .array(
      z.strictObject({
        libraryId: episodeId,
        componentId: episodeId,
        componentName: episodeName,
        assetTier: assetTierSchema.optional(),
        variantId: episodeId.optional(),
        count: z.number().int().positive(),
      }),
    )
    .max(64),
  customModules: z.array(episodeName).max(32),
  decisions: z
    .array(
      z.strictObject({
        question: z.string().max(240).trim().min(1),
        choice: z.string().max(400).trim().min(1),
      }),
    )
    .max(16),
  tags: z.array(z.string().max(64).trim().min(1)).max(32),
  createdAt: z.iso.datetime({ offset: true }).max(64),
  pinned: z.boolean().optional(),
  explicitlyMentioned: z.boolean().optional(),
  matchScore: z.number().optional(),
  matchReasons: z.array(z.string().max(160)).max(12).optional(),
});

const harnessId = z.string().trim().min(1).max(256);
const chatFields = z.object({
  pinContext: z
    .strictObject({
      pins: z
        .array(
          z.strictObject({
            id: z.string().min(1).max(128),
            x: z.number().finite(),
            y: z.number().finite(),
            targetNodeId: z.string().max(128),
            targetName: z.string().max(200),
            note: z.string().max(1000).optional(),
          }),
        )
        .max(24),
      regionBounds: z
        .strictObject({
          x: z.number().finite(),
          y: z.number().finite(),
          width: z.number().finite(),
          height: z.number().finite(),
        })
        .optional(),
      targetNodeIds: z.array(z.string().min(1).max(128)).max(32).optional(),
    })
    .optional(),
  routingPreference,
  explorationCount: z.number().int().min(1).max(3).optional(),
  designDirection: designDirectionSchema.optional(),
  targetLibraryId: targetLibraryId.nullable().optional(),
  confirmedScope: scopeProposalSchema.optional(),
  memoryScope: z
    .strictObject({
      projectId: z.string().max(205).optional(),
      projectName: z.string().max(160).optional(),
      fileKey: z.string().max(200).optional(),
      libraryId: memoryId,
      userId: memoryId,
    })
    .optional(),
  recalledEpisodes: z.array(recalledEpisodeSchema).max(8).optional(),
  generationMode: z.enum(["auto", "html", "blueprint"]).optional(),
  activeSkills: z.array(z.string().trim().min(1).max(120)).max(16).optional(),
  prompt: z.string().trim().min(1).max(16000),
  document: z.unknown(),
  selection: z.string().nullable(),
  selectionCount: z.number().int().nonnegative().max(100000).optional(),
  selectionIds: z.array(harnessId).max(100000).optional(),
  protectedEdits: z
    .array(
      z.strictObject({
        nodeId: harnessId,
        fields: z.array(z.string().min(1).max(128)).max(256),
      }),
    )
    .max(100000)
    .optional(),
  profileId: z.string().trim().min(1).max(128).optional(),
  model: z.string().trim().min(1).max(200).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(16000),
      }),
    )
    .max(40)
    .optional(),
  mentions: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({
          kind: z.enum(["component", "variable", "style", "node"]),
          id: z.string().min(1).max(260),
          label: z.string().max(200),
        }),
        z.strictObject({
          kind: z.literal("episode"),
          id: episodeId,
          label: z.string().max(200),
        }),
      ]),
    )
    .max(40)
    .optional(),
  attachments: z
    .array(
      z.object({
        name: z.string().max(200),
        mimeType: z.string().max(64),
        dataUrl: z.string().max(20_000_000),
      }),
    )
    .max(4)
    .optional(),
  viewportCenter: z
    .object({
      x: z.number().finite(),
      y: z.number().finite(),
    })
    .optional(),
});

// Legacy generation must preserve the same edit scope as chat. Unknown
// fields on a Zod object are otherwise stripped before proposal validation.
const scopedGenerationSchema = generationSchema.extend({
  selectionCount: chatFields.shape.selectionCount,
  selectionIds: chatFields.shape.selectionIds,
  pinContext: chatFields.shape.pinContext,
  protectedEdits: chatFields.shape.protectedEdits,
});
const skillIds = z.array(z.string().trim().min(1).max(120)).max(64);
const chatRequestSchema = chatFields
  .extend({
    resumeDesignPlan: resumeDesignPlanSchema.optional(),
    parallelPages: z.boolean().optional(),
    parallelPageLimit: z
      .union([z.literal(2), z.literal(3), z.literal(4)])
      .optional(),
    maxModelRequests: z.number().int().positive().max(100000).optional(),
    harnessMode: z.boolean().optional(),
    engineMode: z.enum(["builtin", "managed-cli"]).optional(),
    managedCli: z.enum(["claude", "codex", "opencode", "dsh"]).optional(),
    webSearchEnabled: z.boolean().optional(),
    allowNetworkMedia: z.boolean().optional(),
    criticModel: z.string().trim().min(1).max(160).optional(),
    bridgeRunId: harnessId.optional(),
    supportsClientBridge: z.boolean().optional(),
    sessionId: harnessId.optional(),
    sessionSummary: z.string().max(32000).optional(),
    nodeLedger: z
      .array(
        z.strictObject({
          nodeId: harnessId,
          name: z.string().max(1024),
          kind: z.enum(["artboard", "section", "layer", "component"]),
          parentId: harnessId.nullable(),
          width: z.number().optional(),
          height: z.number().optional(),
          turnIndex: z.number().int().nonnegative(),
          updatedAt: z.string().max(64),
        }),
      )
      .max(20000)
      .optional(),
    manualEditDiff: z
      .array(
        z.strictObject({
          kind: z.enum(["added", "updated", "removed", "moved"]),
          nodeId: harnessId,
          name: z.string().max(1024),
          detail: z.string().max(4000),
        }),
      )
      .max(2000)
      .optional(),
    pinnedSkillIds: skillIds.optional(),
    excludedSkillIds: skillIds.optional(),
    forceCompact: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    const mentions = value.mentions ?? [];
    if (mentions.filter((m) => m.kind === "episode").length > 8)
      ctx.addIssue({
        code: "custom",
        path: ["mentions"],
        message: "单轮最多引用 8 条历史需求档案",
      });
    const recalledIds = new Set(value.recalledEpisodes?.map((ep) => ep.id));
    mentions.forEach((mention, index) => {
      if (mention.kind === "episode" && !recalledIds.has(mention.id))
        ctx.addIssue({
          code: "custom",
          path: ["mentions", index, "id"],
          message: "引用的历史需求档案不在本轮召回上下文中",
        });
    });
  });

const count = z.number().int().nonnegative().optional();
const localizedArtboard = htmlArtboardSchema.extend({
  // The original HTML can now contain up to twelve localized 1.5 MiB photos.
  html: z.string().min(1).max(27_000_000),
  css: z.string().max(27_000_000).optional(),
  placement: z.object({ x: z.number(), y: z.number() }).optional(),
  imagesLocalized: count,
  iconsHydrated: count,
  componentSlotsResolved: count,
});
const screenshotUrl = z.string().max(20_000_000).regex(critiquePngDataUrl);
const critiqueRequestSchema = chatFields
  .pick({
    prompt: true,
    activeSkills: true,
    profileId: true,
    model: true,
  })
  .extend({
    document: z.unknown().optional(),
    selection: z.string().nullable().optional(),
    renderedImageDataUrl: screenshotUrl.optional(),
    renderedImages: z
      .array(
        z.object({
          refId: z.string().min(1).max(256).optional(),
          name: z.string().min(1).max(120),
          dataUrl: screenshotUrl,
        }),
      )
      .min(1)
      .max(8)
      .optional(),
    htmlDraft: localizedArtboard
      .omit({ refId: true, role: true, parentRef: true })
      .extend({
        artboards: z.array(localizedArtboard).min(1).max(8).optional(),
        targetLibraryId: targetLibraryId.optional(),
        snapLibraryTokens: z.boolean().optional(),
        images: imageAssets.optional(),
        reply: z.string().min(1),
        summary: z.string(),
      }),
  })
  .refine(
    (ctx) => ctx.renderedImageDataUrl || ctx.renderedImages,
    "视觉自审需要 PNG 截图",
  );

function sendJson(res: ServerResponse, status: number, body: unknown) {
  if (res.writableEnded) return;
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readJsonBody(
  req: IncomingMessage,
  maxBytes = 128_000_000,
): Promise<unknown> {
  let bytes = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buf.length;
    if (bytes > maxBytes) {
      throw new Error("请求体积超过限制");
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error("请求体不是有效的 JSON");
  }
}

function sanitizeError(
  error: unknown,
  fallback: string,
  secrets: string[] = [],
): string {
  let msg = error instanceof Error ? error.message : fallback;
  for (const secret of secrets) {
    const s = secret.trim();
    if (s && msg.includes(s)) {
      msg = msg.split(s).join("••••");
    }
  }
  return msg || fallback;
}

function isLoopbackHost(host: string): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host);
}

function hasLocalEditorOrigin(req: IncomingMessage) {
  const origin = req.headers.origin ?? "";
  return (
    origin === "forma://app" ||
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin)
  );
}

function chatModelOptions(
  profile: ResolvedProviderProfile,
  requested?: string,
) {
  const model = requested ?? profile.selectedModel;
  const capabilities =
    model === profile.selectedModel
      ? profile.capabilities
      : (profile.models.find((entry) => entry.id === model)?.capabilities ??
        inferModelCapabilities(profile.providerId, profile.protocol, model));
  return {
    adapterConfig: {
      providerId: profile.providerId,
      baseUrl: profile.baseUrl,
      apiKey: profile.apiKey,
      extraHeaders: profile.extraHeaders,
      model,
      capabilities,
    },
    providerName: profile.providerName,
  };
}

export function resolveCritic(
  profile: ResolvedProviderProfile | null,
  selectedModel?: string,
  requested?: string,
): CriticModelConfig | null {
  if (!profile) return null;
  const { adapterConfig } = chatModelOptions(profile, selectedModel);
  if (!requested && !adapterConfig.capabilities.supportsVision) return null;
  return {
    ...adapterConfig,
    protocol: profile.protocol,
    model: requested || adapterConfig.model,
  };
}

async function hasRequestBody(req: IncomingMessage): Promise<boolean> {
  // Chunked requests may have a body even when Content-Length is absent.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if (chunk.length) return true;
  }
  return false;
}

export function createAgentRequestHandler(options: AgentHttpOptions = {}) {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const imageStore =
    options.imageStore ??
    new ImageConfigStore({ configDir: options.configDir });
  const store =
    options.store ??
    new AgentConfigStore({
      configDir: options.configDir,
      env,
    });
  const searchStore = new SearchConfigStore({ configDir: options.configDir });
  const harnessMcpRegistry = new HarnessMcpSessionRegistry();
  const harnessMcpHandler = createHarnessMcpHttpHandler({
    registry: harnessMcpRegistry,
  });
  function resolvedChatProfiles(preferredId?: string) {
    const { activeProfileId, profiles } = store.getStatus();
    const ids = new Set([
      preferredId,
      activeProfileId,
      ...profiles.map((p) => p.id),
    ]);
    return [...ids].flatMap((id) => {
      const profile = id && store.getResolvedProfile(id);
      return profile ? [profile] : [];
    });
  }
  const imageStatus = () => ({
    presets: listPublicImagePresets(),
    ...imageStore.getStatus(resolvedChatProfiles()),
  });
  const skillRegistry =
    options.skillRegistry ??
    new SkillRegistry({
      configDir: options.configDir,
      workspaceDir: options.workspaceDir,
    });

  const configuredOrigins = new Set(
    options.origins ??
      (env.DEV_ORIGINS ? env.DEV_ORIGINS.split(",") : DEFAULT_ORIGINS)
        .map((o) => o.trim())
        .filter(Boolean),
  );

  const allowSameHostLoopback = options.allowSameHostLoopback ?? true;

  const isAllowedOrigin = (req: IncomingMessage): boolean => {
    const origin = req.headers.origin;
    if (!origin) return false;
    if (configuredOrigins.has(origin)) return true;
    const host = req.headers.host ?? "";
    return (
      allowSameHostLoopback &&
      isLoopbackHost(host) &&
      (origin === `http://${host}` || origin === `https://${host}`)
    );
  };

  const bridgeHub = new HarnessBridgeHub();
  const isBridgeLoopback = (req: IncomingMessage) =>
    isLoopbackHost(req.headers.host ?? "") &&
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
      req.socket.remoteAddress ?? "",
    );
  let activeGenerations = 0;

  const delegateRunner: DelegateDesignRunner = async (input) => {
    const profile = store.getResolvedProfile();
    if (!profile) {
      throw Object.assign(
        new Error(
          "Forma 尚未配置 AI 模型，请先在 Forma 模型配置中连接供应商；只读查询、画板出图、React 导出与直接提交事务仍可离线使用",
        ),
        { status: 503 },
      );
    }
    if (activeGenerations >= 3) {
      throw Object.assign(new Error("生成任务繁忙，请稍后重试"), {
        status: 429,
      });
    }
    activeGenerations++;
    try {
      const result = await runDesignChat(
        {
          prompt: input.prompt,
          document: input.document,
          selection: input.selection,
          generationMode: input.generationMode ?? "auto",
          targetLibraryId: input.targetLibraryId,
        },
        {
          adapterConfig: {
            providerId: profile.providerId,
            baseUrl: profile.baseUrl,
            apiKey: profile.apiKey,
            model: profile.selectedModel,
            capabilities: profile.capabilities,
            extraHeaders: profile.extraHeaders,
          },
          providerName: profile.providerName,
          enableScopePlan: false,
          skillProvider: skillRegistry.asRuntimeProvider(),
          fetchImpl,
          signal: AbortSignal.timeout(designChatTimeoutMs),
        },
      );
      return {
        transaction: result.transaction,
        reply: result.reply,
        toolTrace: result.toolTrace,
        diagnostics: result.diagnostics,
      };
    } finally {
      activeGenerations--;
    }
  };

  const mcpHttpHandler = createFormaMcpHttpHandler({
    isAllowedOrigin,
    delegateRunner,
    version: pkg.version,
  });

  const toA2ASession = (key: string) => {
    const session = getLiveSession(key);
    if (!session) return null;
    return {
      sessionKey: session.key,
      approvalMode: session.approvalMode,
      writeEnabled: session.writeEnabled,
      documentId: session.context.document.id,
      documentName: session.context.document.name,
      revision: session.context.document.revision,
      selection: session.context.selection,
    };
  };

  const a2aAdapter: A2ARuntimeAdapter = {
    authenticate(authHeader) {
      const key = resolveBearerSessionKey(authHeader);
      return key ? toA2ASession(key) : null;
    },
    recordClient(sessionKey, clientName) {
      recordSessionClient(sessionKey, { name: clientName, protocol: "a2a" });
    },
    async auditDesign(sessionKey, input) {
      const lint = runSessionLint(sessionKey, { rootId: input.rootId });
      const designSystem = runSessionDesignSystem(sessionKey, { kind: "all" });
      return { issues: lint.issues, designSystem };
    },
    async renderPreview(sessionKey, input) {
      return runSessionRenderPreview(sessionKey, input);
    },
    async exportReact(sessionKey, input) {
      return runSessionExportReact(sessionKey, input);
    },
    async generateProposal(sessionKey, input) {
      const live = getLiveSession(sessionKey);
      if (!live) {
        throw new A2ARpcError(
          jsonRpcErrorCodes.internalError,
          "外部 Agent 会话已结束",
        );
      }
      if (!live.writeEnabled) {
        throw new A2ARpcError(
          jsonRpcErrorCodes.permissionDenied,
          "当前外部连接处于只读模式，不允许写入画布",
        );
      }
      if (input.transaction !== undefined) {
        const submitted = submitSessionProposal(sessionKey, input.transaction, {
          source: "a2a",
          taskId: input.taskId,
          summary: input.prompt.slice(0, 120),
        });
        const after = getLiveSession(sessionKey);
        return {
          proposalId: submitted.id,
          operations: submitted.operations,
          reply: `已生成包含 ${submitted.operations} 项改动的设计方案`,
          autoApply: after?.approvalMode === "auto-apply",
        };
      }
      if (!store.getResolvedProfile()) {
        throw new A2ARpcError(
          jsonRpcErrorCodes.modelNotConfigured,
          "Forma 尚未配置 AI 模型，请先在 Forma 模型配置中连接供应商；只读审校、React 导出或携带 transaction 数据仍可离线执行",
        );
      }
      const generated = await runDelegatedDesignTask(
        live.context.document,
        live.context.selection,
        null,
        {
          prompt: input.prompt,
          selectionId: input.selectionId,
          targetLibraryId: input.targetLibraryId,
        },
        delegateRunner,
      );
      if (!generated.transaction) {
        throw new A2ARpcError(
          jsonRpcErrorCodes.internalError,
          generated.reply || "模型未返回设计事务",
        );
      }
      const submitted = submitSessionProposal(
        sessionKey,
        generated.transaction,
        {
          source: "a2a",
          taskId: input.taskId,
          summary: input.prompt.slice(0, 120),
        },
      );
      const after = getLiveSession(sessionKey);
      return {
        proposalId: submitted.id,
        operations: submitted.operations,
        reply: generated.reply,
        autoApply: after?.approvalMode === "auto-apply",
        diagnostics: generated.diagnostics,
      };
    },
    clearTaskProposal(sessionKey, taskId) {
      clearSessionProposalByTask(sessionKey, taskId);
    },
    getSessionSnapshot(sessionKey) {
      return toA2ASession(sessionKey);
    },
  };

  const a2aServer = createA2AServer({
    adapter: a2aAdapter,
    version: pkg.version,
    isAllowedOrigin,
  });

  const handler = async (req: IncomingMessage, res: ServerResponse) => {
    const urlObj = new URL(req.url ?? "/", "http://127.0.0.1");
    const pathname = urlObj.pathname;
    const method = (req.method ?? "GET").toUpperCase();

    // 0. Zero-config local MCP Streamable HTTP & A2A endpoints
    if (pathname === "/mcp/harness") {
      await harnessMcpHandler(req, res);
      return;
    }
    if (pathname === "/mcp") {
      await mcpHttpHandler(req, res);
      return;
    }
    if (pathname === "/.well-known/agent-card.json") {
      const host = req.headers.host ?? "127.0.0.1:5174";
      a2aServer.handleAgentCard(req, res, `http://${host}`);
      return;
    }
    if (pathname === "/api/a2a") {
      await a2aServer.handleRpc(req, res);
      return;
    }

    // 1. Existing & upgraded external MCP / A2A workspace sessions
    if (pathname.startsWith("/api/agent/sessions")) {
      try {
        const result = await sessionRequest(
          req,
          () => readJsonBody(req),
          isAllowedOrigin(req),
          {
            delegateRunner,
            onCompleteTask: (sessionKey, taskId, body) =>
              a2aServer.completeTaskFromEditor(sessionKey, taskId, {
                note: body.note,
              }),
            onRejectTask: async (sessionKey, taskId, body) =>
              a2aServer.rejectTaskFromEditor(sessionKey, taskId, body.reason),
            listSessionTasks: (sessionKey) =>
              a2aServer.listInboxTasks(sessionKey),
          },
        );
        if (
          pathname === "/api/agent/sessions" &&
          method === "POST" &&
          result &&
          typeof result === "object" &&
          !("endpointBase" in result)
        ) {
          const host = req.headers.host ?? "";
          if (isLoopbackHost(host)) {
            sendJson(res, 200, { ...result, endpointBase: `http://${host}` });
            return;
          }
        }
        sendJson(res, 200, result);
      } catch (err) {
        const status =
          err &&
          typeof err === "object" &&
          "status" in err &&
          typeof (err as { status?: unknown }).status === "number"
            ? (err as { status: number }).status
            : 400;
        sendJson(res, status, {
          error: sanitizeError(err, "会话请求失败"),
        });
      }
      return;
    }

    const imageCollection = pathname === "/api/agent/image-providers";
    const cliStatus = pathname === "/api/agent/cli/status";
    const searchCollection = pathname === "/api/agent/search-providers";
    const searchProvider = /^\/api\/agent\/search-providers\/([^/]+)$/.exec(
      pathname,
    );
    if (cliStatus || searchCollection || searchProvider) {
      if (
        !isBridgeLoopback(req) ||
        (req.headers.origin &&
          !(hasLocalEditorOrigin(req) && isAllowedOrigin(req)))
      ) {
        sendJson(res, 403, { error: "仅允许本机访问代理配置" });
        return;
      }
      if (method === "GET" && !searchProvider) {
        try {
          if (cliStatus) {
            const detected = await detectManagedClis({ filesystemOnly: true });
            sendJson(res, 200, {
              clis: detected.map(({ executablePath: _path, ...info }) => info),
            });
          } else sendJson(res, 200, searchStore.getStatus());
        } catch (err) {
          sendJson(res, 400, { error: sanitizeError(err, "读取代理配置失败") });
        }
        return;
      }
    }
    if (imageCollection && method === "GET") {
      try {
        sendJson(res, 200, imageStatus());
      } catch (error) {
        sendJson(res, 400, { error: sanitizeError(error, "读取图像服务失败") });
      }
      return;
    }
    // 2. GET /api/agent/providers
    if (pathname === "/api/agent/providers" && method === "GET") {
      sendJson(res, 200, { providers: listPublicProviderPresets() });
      return;
    }

    // 3. GET /api/agent/status
    if (pathname === "/api/agent/status" && method === "GET") {
      sendJson(res, 200, store.getStatus());
      return;
    }

    if (pathname === "/api/agent/skills" && method === "GET") {
      sendJson(res, 200, skillRegistry.listSkills());
      return;
    }

    const skillPath = /^\/api\/agent\/skills\/([^/]+)$/.exec(pathname)?.[1];
    const skillId =
      skillPath && !["rescan", "import", "settings"].includes(skillPath)
        ? skillPath
        : undefined;
    if (skillId && method === "GET") {
      const skill = skillRegistry.getSkillDetail(skillId);
      if (skill) sendJson(res, 200, { skill });
      else sendJson(res, 404, { error: "Skill 不存在" });
      return;
    }

    // All remaining endpoints are mutating — verify Origin!
    const profileIdMatch = /^\/api\/agent\/profiles\/([^/]+)$/.exec(pathname);
    const refreshMatch =
      method === "POST" &&
      /^\/api\/agent\/profiles\/([^/]+)\/refresh$/.exec(pathname);
    const rescan = skillPath === "rescan" && method === "POST";
    const importSkill = skillPath === "import" && method === "POST";
    const updateSettings =
      skillPath === "settings" && (method === "POST" || method === "PATCH");
    const localCodexChat =
      pathname === "/api/agent/local-codex/chat" ||
      pathname === "/api/agent/local-codex";
    const imageProfile =
      /^\/api\/agent\/image-providers\/([^/]+)(?:\/(activate|test))?$/.exec(
        pathname,
      );
    const imageAction = imageProfile?.[2];
    const imageSettings = imageCollection && method === "PATCH";
    const searchMutation =
      (searchCollection && method === "PATCH") ||
      (searchProvider && method === "DELETE");
    const imageMutation =
      (imageCollection && method === "POST") ||
      (imageProfile &&
        (imageAction
          ? method === "POST"
          : ["PATCH", "DELETE"].includes(method)));
    const imageOperation =
      method === "POST" &&
      /^\/api\/agent\/images\/(generate|edit)$/.exec(pathname);
    const bridgeResult =
      pathname === "/api/agent/harness/tool-result" && method === "POST";
    const cancelDraft = pathname === cancelPageDraftPath && method === "POST";
    const isKnownMutatingRoute =
      cancelDraft ||
      searchMutation ||
      imageSettings ||
      bridgeResult ||
      imageMutation ||
      imageOperation ||
      refreshMatch ||
      rescan ||
      importSkill ||
      updateSettings ||
      (skillId && (method === "PATCH" || method === "DELETE")) ||
      (pathname === "/api/agent/detect" && method === "POST") ||
      (pathname === "/api/agent/profiles" && method === "POST") ||
      (Boolean(profileIdMatch) &&
        (method === "PATCH" || method === "DELETE")) ||
      ((pathname === "/api/agent/chat" || localCodexChat) &&
        method === "POST") ||
      (pathname === "/api/agent/code-connect/scan" && method === "POST") ||
      (pathname === "/api/agent/library-playbook" && method === "POST") ||
      (pathname === "/api/agent/critique" && method === "POST") ||
      (pathname === "/api/agent/generate" && method === "POST");

    if (!isKnownMutatingRoute) {
      sendJson(res, 404, { error: "接口不存在" });
      return;
    }

    if (!isAllowedOrigin(req)) {
      sendJson(res, 403, { error: "请求来源不允许" });
      return;
    }

    if (method === "POST" || method === "PATCH") {
      const contentType = req.headers["content-type"]
        ?.split(";", 1)[0]
        .trim()
        .toLowerCase();
      const optionalBody = refreshMatch || rescan || imageAction;
      try {
        if (contentType === "application/json") {
          if (optionalBody) await readJsonBody(req, 1_000_000);
        } else if (
          !optionalBody ||
          contentType !== undefined ||
          (await hasRequestBody(req))
        ) {
          sendJson(res, 415, { error: "必须使用 JSON 请求" });
          return;
        }
      } catch (err) {
        sendJson(res, 400, { error: sanitizeError(err, "读取请求失败") });
        return;
      }
    }

    if (bridgeResult || cancelDraft) {
      if (!isBridgeLoopback(req)) {
        sendJson(res, 403, { error: "画布桥接仅限本机" });
        return;
      }
      const token = req.headers["x-forma-bridge-token"];
      if (typeof token !== "string" || !token) {
        sendJson(res, 403, { error: "缺少画布桥接凭据" });
        return;
      }
      try {
        if (cancelDraft) {
          const { runId, taskId } = cancelPageDraftSchema.parse(
            await readJsonBody(req, 4096),
          );
          const result = bridgeHub.cancelPageDraft(token, runId, taskId);
          sendJson(
            res,
            result.ok ? 200 : result.status,
            result.ok ? result : { error: result.error },
          );
          return;
        }
        const submission = bridgeSubmissionSchema.parse(
          await readJsonBody(req),
        );
        const result = bridgeHub.submitResult(token, submission);
        sendJson(
          res,
          result.ok ? 200 : result.status,
          result.ok ? result : { error: result.error },
        );
      } catch {
        sendJson(res, 400, { error: "画布响应格式无效" });
      }
      return;
    }
    if (searchMutation || imageSettings) {
      try {
        if (imageSettings) {
          const { autoReuseChatKey } = z
            .strictObject({ autoReuseChatKey: z.boolean() })
            .parse(await readJsonBody(req, 32768));
          imageStore.setAutoReuseChatKey(autoReuseChatKey);
          sendJson(res, 200, imageStatus());
        } else {
          const status = searchProvider
            ? searchStore.deleteProvider(searchProvider[1])
            : searchStore.patch(await readJsonBody(req, 32768));
          sendJson(res, 200, status);
        }
      } catch {
        sendJson(res, 400, {
          error: "服务配置无效，请检查供应商、密钥和接口地址",
        });
      }
      return;
    }
    if (imageMutation) {
      try {
        const id = decodeURIComponent(imageProfile?.[1] ?? "");
        if (imageAction === "test") {
          sendJson(
            res,
            200,
            await testImageProviderConnection(id, {
              store: imageStore,
              fetchImpl: options.fetchImpl,
            }),
          );
        } else if (method === "DELETE") {
          imageStore.deleteProfile(id);
          sendJson(res, 200, {
            ok: true,
            deleted: true,
            ...imageStatus(),
          });
        } else {
          const profile =
            imageAction === "activate"
              ? imageStore.activateProfile(id)
              : imageCollection
                ? imageStore.createProfile(await readJsonBody(req, 1_000_000))
                : imageStore.updateProfile(
                    id,
                    await readJsonBody(req, 1_000_000),
                  );
          sendJson(res, 200, { ok: true, profile, ...imageStatus() });
        }
      } catch (err) {
        sendJson(res, 400, { error: sanitizeError(err, "图像服务配置失败") });
      }
      return;
    }
    if (imageOperation) {
      const controller = new AbortController();
      req.on("aborted", () => controller.abort());
      res.on("close", () => {
        if (!res.writableEnded) controller.abort();
      });
      try {
        const operation =
          imageOperation[1] === "generate"
            ? generateImageAsset
            : editImageAsset;
        const result = await operation(
          await readJsonBody(req, 17 * 1024 * 1024),
          {
            store: imageStore,
            chatProfiles: resolvedChatProfiles(),
            fetchImpl: options.fetchImpl,
            signal: controller.signal,
          },
        );
        sendJson(res, 200, result);
      } catch (err) {
        const error = sanitizeError(err, "图像处理失败");
        sendJson(res, error.startsWith("未配置图像生成插件") ? 503 : 400, {
          error,
        });
      }
      return;
    }
    if (pathname === "/api/agent/code-connect/scan") {
      try {
        const { existingLibrary, ...input } = codeConnectScanSchema.parse(
          await readJsonBody(req),
        );
        const scanned = await scanLocalCodebase({
          ...input,
          existingLibrary:
            existingLibrary === undefined
              ? undefined
              : parseLibrary(existingLibrary),
        });
        sendJson(res, 200, { ok: true, ...scanned });
      } catch (err) {
        const code = (err as NodeJS.ErrnoException | null)?.code;
        const message = err instanceof Error ? err.message : "";
        let error = "代码库扫描失败，请检查仓库路径和源码文件";
        if (code === "ENOENT") error = "仓库目录或源码文件不存在";
        else if (
          code === "ENOTDIR" ||
          message === "Expected repository directory"
        )
          error = "请选择有效的仓库目录";
        else if (code === "EACCES" || code === "EPERM")
          error = "没有权限读取仓库目录或源码文件";
        else if (
          /Restricted|escapes repository|without traversal/i.test(message)
        )
          error = "仓库路径受限，请选择允许扫描的目录";
        else if (message === "仓库目录规模过大，请缩小扫描子目录范围")
          error = message;
        else if (/too large|exceeds|file count/i.test(message))
          error = "源码文件数量或大小超出扫描限制";
        else if (message === "No exported React components found")
          error = "未找到导出的 React 组件";
        sendJson(res, 400, { error });
      }
      return;
    }
    if (pathname === "/api/agent/library-playbook") {
      try {
        const { library, existingGuide } = libraryPlaybookRequestSchema.parse(
          await readJsonBody(req),
        );
        sendJson(res, 200, {
          ok: true,
          ...generateLibraryPlaybook(parseLibrary(library), existingGuide),
        });
      } catch (err) {
        sendJson(res, 400, {
          error: sanitizeError(err, "生成组件库说明书失败"),
        });
      }
      return;
    }

    if (skillPath) {
      try {
        if (rescan) {
          sendJson(res, 200, skillRegistry.rescan());
        } else if (importSkill) {
          const input = skillImportSchema.parse(await readJsonBody(req));
          const skill =
            "skillMd" in input
              ? skillRegistry.importSkill(input)
              : skillRegistry.importLocalDirectory(input.localDirPath);
          sendJson(res, 200, { skill, ...skillRegistry.listSkills() });
        } else if (updateSettings) {
          const patch = skillSettingsSchema.parse(
            await readJsonBody(req, 1_000_000),
          );
          sendJson(res, 200, skillRegistry.updateSettings(patch));
        } else if (method === "PATCH") {
          const { enabled } = skillEnabledSchema.parse(
            await readJsonBody(req, 1_000_000),
          );
          sendJson(res, 200, skillRegistry.setSkillEnabled(skillPath, enabled));
        } else {
          sendJson(res, 200, skillRegistry.deleteUserSkill(skillPath));
        }
      } catch (err) {
        sendJson(res, 400, { error: sanitizeError(err, "Skill 管理请求失败") });
      }
      return;
    }

    // 4. POST /api/agent/detect
    if (pathname === "/api/agent/detect" && method === "POST") {
      let secretKey = "";
      const controller = new AbortController();
      req.on("aborted", () => controller.abort());
      res.on("close", () => {
        if (!res.writableEnded) controller.abort();
      });
      try {
        const input = detectSchema.parse(await readJsonBody(req, 1_000_000));
        secretKey = input.apiKey ?? "";
        const result = await probeProvider(input, fetchImpl, controller.signal);
        sendJson(res, 200, result);
      } catch (err) {
        sendJson(res, 400, {
          error: sanitizeError(err, "模型探测失败", [secretKey]),
        });
      }
      return;
    }

    // 5. POST /api/agent/profiles
    if (pathname === "/api/agent/profiles" && method === "POST") {
      let secretKey = "";
      const controller = new AbortController();
      req.on("aborted", () => controller.abort());
      res.on("close", () => {
        if (!res.writableEnded) controller.abort();
      });
      try {
        const input = createProfileSchema.parse(
          await readJsonBody(req, 1_000_000),
        );
        secretKey = input.apiKey ?? "";
        const probed = await probeProvider(
          {
            providerId: input.providerId,
            apiKey: input.apiKey,
            baseUrl: input.baseUrl,
            preferredModel: input.selectedModel,
          },
          fetchImpl,
          controller.signal,
        );
        const profile = store.createProfile({
          providerId: probed.providerId,
          providerName: probed.providerName,
          label: input.label,
          routingPreference: input.routingPreference,
          fastModel: input.fastModel,
          flagshipModel: input.flagshipModel,
          capabilityOverrides: input.capabilityOverrides,
          apiKey: (input.apiKey ?? "").trim(),
          baseUrl: probed.baseUrl,
          protocol: probed.protocol,
          selectedModel: probed.selectedModel,
          models: probed.models,
          capabilities: probed.capabilities,
        });
        sendJson(res, 200, {
          profile,
          status: store.getStatus(),
        });
      } catch (err) {
        sendJson(res, 400, {
          error: sanitizeError(err, "保存模型连接失败", [secretKey]),
        });
      }
      return;
    }

    // PATCH /profiles/:id and POST /profiles/:id/refresh share the credential probe.
    const updateMatch = refreshMatch || (method === "PATCH" && profileIdMatch);
    if (updateMatch) {
      let secretKey = "";
      const controller = new AbortController();
      req.on("aborted", () => controller.abort());
      res.on("close", () => {
        if (!res.writableEnded) controller.abort();
      });
      try {
        const id = decodeURIComponent(updateMatch[1]);
        const patch = refreshMatch
          ? {}
          : updateProfileSchema.parse(await readJsonBody(req, 1_000_000));
        secretKey = patch.apiKey ?? "";

        if (
          refreshMatch ||
          patch.apiKey !== undefined ||
          patch.baseUrl !== undefined
        ) {
          const existing = store.getResolvedProfile(id);
          if (existing?.id !== id) throw new Error("指定的模型连接配置不存在");
          if (existing.source === "env") {
            throw new Error(
              "环境变量配置为只读，请在服务端 .env 中修改或新建本地连接",
            );
          }
          secretKey = patch.apiKey ?? existing.apiKey;
          const probed = await probeProvider(
            {
              providerId: existing.providerId,
              apiKey: secretKey,
              baseUrl: patch.baseUrl ?? existing.baseUrl,
              preferredModel: patch.selectedModel ?? existing.selectedModel,
            },
            fetchImpl,
            controller.signal,
          );
          // A concurrent credential change must not pair its new key with the
          // old gateway from this probe. Unrelated edits and overrides can merge.
          const latest = store.getResolvedProfile(id);
          if (
            !latest ||
            latest.apiKey !== existing.apiKey ||
            latest.baseUrl !== existing.baseUrl ||
            latest.selectedModel !== existing.selectedModel
          ) {
            sendJson(res, 409, { error: "探测期间模型连接已变更，请重试" });
            return;
          }
          const profile = store.updateProfile(id, {
            ...patch,
            baseUrl: probed.baseUrl,
            protocol: probed.protocol,
            selectedModel: probed.selectedModel,
            models: probed.models,
            capabilities: probed.capabilities,
            providerId: probed.providerId,
            providerName: probed.providerName,
          });
          sendJson(res, 200, {
            profile,
            status: store.getStatus(),
            ...(refreshMatch && { probeNote: probed.probeNote }),
          });
          return;
        }

        const profile = store.updateProfile(id, patch);
        sendJson(res, 200, { profile, status: store.getStatus() });
      } catch (err) {
        sendJson(res, 400, {
          error: sanitizeError(err, "更新模型连接失败", [secretKey]),
        });
      }
      return;
    }

    // 7. DELETE /api/agent/profiles/:id
    if (profileIdMatch && method === "DELETE") {
      try {
        const id = decodeURIComponent(profileIdMatch[1]);
        store.deleteProfile(id);
        sendJson(res, 200, { deleted: true, status: store.getStatus() });
      } catch (err) {
        sendJson(res, 400, {
          error: sanitizeError(err, "删除模型连接失败"),
        });
      }
      return;
    }

    const critique = pathname === "/api/agent/critique";
    if (
      (pathname === "/api/agent/chat" || localCodexChat || critique) &&
      method === "POST"
    ) {
      if (activeGenerations >= 3) {
        sendJson(res, 429, { error: "生成任务繁忙，请稍后重试" });
        return;
      }
      const wantsSse =
        !critique &&
        (req.headers.accept ?? "").toLowerCase().includes("text/event-stream");
      activeGenerations++;
      const controller = new AbortController();
      req.on("aborted", () => controller.abort());
      res.on("close", () => {
        if (!res.writableEnded) controller.abort();
      });

      let profileApiKey = "";
      let sseStarted = false;
      const writeSse = (event: string, data: unknown) => {
        if (res.writableEnded) return;
        if (!sseStarted) {
          sseStarted = true;
          res.writeHead(200, {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-store, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          });
          res.socket?.setNoDelay?.(true);
          res.flushHeaders?.();
        }
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      try {
        const body = await readJsonBody(req);
        const input = critique
          ? { kind: "critique" as const, ...critiqueRequestSchema.parse(body) }
          : { kind: "chat" as const, ...chatRequestSchema.parse(body) };
        if (input.kind === "chat" && localCodexChat) {
          if (!isBridgeLoopback(req) || !hasLocalEditorOrigin(req))
            throw Error("本机 Codex 仅可从本机编辑器使用");
          if (input.selectionCount !== (input.selection ? 1 : 0))
            throw Error("请单选图层进行改稿，或清空选区生成流程");
          if (wantsSse)
            writeSse("progress", {
              stage: "processing",
              message: input.selection
                ? "Codex 正在读取选区并准备改稿…"
                : "Codex 正在规划画板、浮层与交互…",
            });
          const result = await runLocalCodex(
            parseDocument(input.document),
            input.selection,
            input.prompt,
            AbortSignal.any([controller.signal, AbortSignal.timeout(180000)]),
            wantsSse
              ? (delta) => writeSse("text_delta", { step: 1, delta })
              : undefined,
          );
          if (!controller.signal.aborted) {
            if (wantsSse) {
              writeSse("result", result);
              res.end();
            } else sendJson(res, 200, result);
          }
          return;
        }
        const profile = store.getResolvedProfile(input.profileId);
        const managed =
          input.kind === "chat" &&
          input.harnessMode === true &&
          input.engineMode === "managed-cli" &&
          wantsSse;
        if (!profile && !managed) {
          sendJson(res, 503, {
            error: "尚未配置模型供应商，请先点击配置模型连接",
          });
          return;
        }
        profileApiKey = profile?.apiKey ?? "";
        // Streaming harnesses have per-provider idle guards and a client disconnect
        // signal. An active design should not be cut off by a total wall clock.
        const signal =
          input.kind === "chat" && input.harnessMode === true && wantsSse
            ? controller.signal
            : AbortSignal.any([
                controller.signal,
                AbortSignal.timeout(designChatTimeoutMs),
              ]);
        const chatProfiles = resolvedChatProfiles(input.profileId);
        const bitmapProfile = imageStore.resolveEffectiveProfile({
          preferVector: false,
          chatProfiles,
        });
        const allowNetworkMedia =
          input.kind !== "chat" || input.allowNetworkMedia !== false;
        const imageGenerator: ImageGeneratorCallback | undefined =
          bitmapProfile && allowNetworkMedia
            ? (args, { signal }) =>
                generateImageAsset(args, {
                  profile: bitmapProfile,
                  fetchImpl,
                  signal,
                })
            : undefined;
        const shared = { fetchImpl, signal, imageGenerator, allowNetworkMedia };
        const modelOptions = profile && {
          ...chatModelOptions(profile, input.model),
          ...shared,
          routingPreference:
            (input.kind === "chat" ? input.routingPreference : undefined) ??
            profile.routingPreference,
          fastModel: profile.fastModel,
          flagshipModel: profile.flagshipModel,
          models: profile.models,
        };
        if (input.kind === "chat" && input.harnessMode === true && wantsSse) {
          if (!isBridgeLoopback(req)) {
            sendJson(res, 403, { error: "画布桥接仅限本机" });
            return;
          }
          const ctx = {
            ...input,
            document: parseDocument(input.document),
            runId: input.bridgeRunId ?? randomUUID(),
          };
          agentTargets(ctx, ctx.document);
          const onEvent = (event: HarnessStreamEvent) =>
            writeSse(event.type, event);
          if (managed && !hasLocalEditorOrigin(req)) {
            sendJson(res, 403, { error: "本机 CLI 仅可从本机编辑器使用" });
            return;
          }
          if (managed && ctx.supportsClientBridge === false) {
            sendJson(res, 400, { error: "本机 CLI 需要编辑器画布桥接" });
            return;
          }
          const vectorProfile = imageStore.resolveEffectiveProfile({
            preferVector: true,
            chatProfiles,
          });
          const usedAssetIds = new Set<string>();
          const router = createVisualAssetRouter({
            usedAssetIds,
            allowNetwork: allowNetworkMedia,
            fetchImpl,
            generateBitmap: imageGenerator,
            generateVector:
              vectorProfile && allowNetworkMedia
                ? (args, { signal }) =>
                    generateVectorSvg(args, {
                      profile: vectorProfile,
                      fetchImpl,
                      signal,
                    })
                : undefined,
          });
          const search = input.webSearchEnabled
            ? searchStore.getResolvedConfig()
            : undefined;
          const searchReady =
            search?.enabled &&
            (search.activeProvider
              ? search.providers[search.activeProvider]
              : Object.values(search.providers).some(Boolean));
          const tools = {
            ...shared,
            onEvent,
            iconResolver: router.resolveIcon,
            assetResolver: router.resolveAsset,
            assetBatchResolver: router.resolveBatch,
            usedAssetIds,
            deterministicQa: runDeterministicArtboardQa,
            criticModelConfig: resolveCritic(
              managed ? null : profile,
              input.model,
              input.criticModel,
            ),
            // Re-read the global switch on every call, including later calls in this turn.
            webSearch: searchReady
              ? (query, opts) =>
                  runWebSearch(query, {
                    ...opts,
                    store: searchStore,
                    fetchImpl,
                  })
              : undefined,
            fetchReference: searchReady
              ? (url, signal) =>
                  fetchReferenceSummary(url, {
                    signal,
                    store: searchStore,
                    fetchImpl,
                  })
              : undefined,
            skillProvider: skillRegistry.asRuntimeProvider(),
          } satisfies Partial<RunHarnessChatOptions>;
          const run = bridgeHub.registerRun(ctx.runId, (request) =>
            onEvent({ type: "bridge_request", request }),
          );
          const keepalive = setInterval(() => {
            if (!res.writableEnded && !res.destroyed)
              res.write(": keepalive\n\n");
          }, 8_000);
          try {
            const start = (
              routeInfo: NonNullable<HarnessChatResult["routeInfo"]>,
            ) =>
              onEvent({
                type: "harness_init",
                runId: ctx.runId,
                bridgeToken: run.bridgeToken,
                sessionId: ctx.sessionId,
                routeInfo,
              });
            let result: HarnessChatResult;
            if (managed) {
              const cliId = input.managedCli ?? "codex";
              const modelUsed = "cli:" + cliId;
              const routeInfo = {
                tier: "balanced" as const,
                reason: "使用本机 CLI",
                fastPath: false,
                modelUsed,
              };
              start(routeInfo);
              const capabilities = {
                ...inferModelCapabilities(
                  "managed-cli",
                  "openai-chat",
                  modelUsed,
                ),
                supportsVision: cliId !== "dsh",
              };
              const enableScopePlan =
                !ctx.selection &&
                !ctx.selectionCount &&
                !ctx.resumeDesignPlan &&
                !ctx.confirmedScope;
              const skills = new ProgressiveSkillLoader(
                tools.skillProvider,
                ctx,
              );
              // The CLI manages its own turns. Limit isolated worker calls
              // separately and leave the main editor invocation in control.
              const workerBudget = new ModelRequestBudget(ctx.maxModelRequests);
              const parallel =
                cliId === "codex" &&
                ctx.parallelPages &&
                !ctx.attachments?.length &&
                parallelPageScopeAllowed(ctx)
                  ? new ParallelPages(
                      ctx,
                      codexPageAdapter(workerBudget),
                      workerBudget,
                      onEvent,
                      run.dispatcher.openPageDraftAttempt,
                    )
                  : undefined;
              const executor = new HarnessCanvasToolExecutor(
                ctx,
                {
                  ...tools,
                  onEvent: parallel?.onEvent ?? onEvent,
                  bridge: run.dispatcher,
                  capabilities,
                  enableScopePlan,
                },
                skills,
              );
              if (!ctx.resumeDesignPlan)
                await seedConfirmedScope(executor, ctx.confirmedScope, signal);
              const required =
                ctx.confirmedScope?.screens.length ||
                requestedPages(ctx.prompt);
              const inspect = () => {
                const plan = executor.planManager.plan;
                const gate = executor.evaluateCompletionGate();
                const missing = gate.allowStop
                  ? missingDeliverable(executor, required)
                  : undefined;
                return {
                  plan,
                  verifiedFlows:
                    (plan?.flows.length ?? 0) - gate.missingFlows.length,
                  ...(missing
                    ? { allowStop: false, reminderMessage: missing }
                    : gate),
                };
              };
              const system = buildHarnessSystemPrompt({
                ctx,
                capabilities,
                skillCatalogPrompt: skills.buildTier1CatalogPrompt(),
                preloadedSkills: skills.preloadedSkills,
                enableScopePlan,
                supportsClientBridge: true,
                emptyArtboards: emptyArtboards(ctx.document),
                resumeDesignPlan: executor.planManager.plan,
              });
              const cli = await runManagedDelivery({
                signal,
                inspect,
                onContinue: () =>
                  onEvent({
                    type: "working_state",
                    state: {
                      runId: ctx.runId,
                      activeArtboardIds: executor.getActiveArtboardIds(),
                      currentLabel: "接续未完成的设计",
                      completedSections: executor.completedSections,
                    },
                  }),
                invoke: (continuation) =>
                  runManagedCliHarness({
                    cliId,
                    webSearchEnabled: ctx.webSearchEnabled,
                    mcpBaseUrl: `http://${req.headers.host}`,
                    executor,
                    registry: harnessMcpRegistry,
                    runId: ctx.runId,
                    signal,
                    onEvent: parallel?.onEvent ?? onEvent,
                    afterPageTool: parallel
                      ? async (step, taskSignal, tool) => {
                          if (
                            tool === "set_design_plan" &&
                            (executor.planManager.plan?.screens.length ?? 0) >
                              parallel.limit
                          )
                            return;
                          const receipt = await parallel.run(
                            executor,
                            step,
                            taskSignal,
                            90000,
                          );
                          if (!receipt) return;
                          return {
                            parallelPages: receipt,
                            ...(tool === "set_design_plan" && {
                              plan: executor.planManager.plan,
                            }),
                          };
                        }
                      : undefined,
                    prompt: [
                      ctx.sessionSummary,
                      ...(ctx.history ?? []).map(
                        (turn) => turn.role + ": " + turn.text,
                      ),
                      ctx.prompt,
                      continuation,
                    ]
                      .filter(Boolean)
                      .join("\n\n"),
                    systemPrompt: [
                      system.fullPrompt,
                      ...(parallel
                        ? [
                            parallel.instructions,
                            "A set_design_plan or finish_artboard result includes parallelPages when workers ran. Wait for it before other calls. Review actual renders, preserve successful compositions and fix only concrete defects. Do not reshape native artwork for stylistic uniformity. Use the returned IDs for missing links only. If checks and wiring are complete and the renders meet the brief, finish immediately.",
                          ]
                        : []),
                      ...(ctx.explorationCount === 3
                        ? [
                            "请使用 propose_html_design 或 propose_design_changes 在同一提案中提交三个不同方向的画板，供设计师比较。",
                          ]
                        : []),
                      ctx.webSearchEnabled === true
                        ? "Use web_search and fetch_reference for references when available."
                        : "Web reference search is off for this turn. Do not use native CLI search or browsing tools.",
                      "Use Forma MCP tools for canvas changes. Set a design plan for multiple screens, batch related icons or assets when needed, and build each required screen with append_html_section. Choose sections to fit its content and purpose. Finish and repair each artboard, then verify every required prototype connection.",
                    ].join("\n"),
                  }),
              });
              const gate = inspect();
              const warning = !gate.allowStop
                ? "本轮设计尚未完成。" + gate.reminderMessage
                : undefined;
              if (warning) onEvent({ type: "warning", message: warning });
              const directApplied = executor.hasCanvasProgress();
              const proposal = !directApplied
                ? executor.latestLegacyProposal
                : undefined;
              const htmlDraft = !directApplied
                ? executor.latestLegacyHtmlDraft
                : undefined;
              const scopeProposal = !directApplied
                ? executor.latestScopeProposal?.scopeProposal
                : undefined;
              result = {
                ...cli,
                stoppedReason:
                  warning && cli.stoppedReason === "completed"
                    ? "step_budget"
                    : cli.stoppedReason,
                reply: [cli.reply, warning].filter(Boolean).join("\n"),
                summary: [cli.summary, warning].filter(Boolean).join("\n"),
                transaction: proposal?.transaction,
                htmlDraft,
                scopeProposal,
                directApplied,
                modelUsed,
                capabilities,
                routeInfo,
                providerId: "managed-cli",
                providerName: {
                  codex: "Codex CLI",
                  claude: "Claude Code",
                  opencode: "OpenCode",
                  dsh: "DeepSeek dsh",
                }[cliId],
                mode: directApplied
                  ? executor.createdRootIds.length
                    ? "generate"
                    : "edit"
                  : scopeProposal
                    ? "clarify"
                    : htmlDraft
                      ? "generate"
                      : (proposal?.mode ?? "answer"),
                stats: proposal?.stats ?? executor.stats,
                createdRootIds: directApplied
                  ? executor.createdRootIds
                  : (proposal?.createdRootIds ?? []),
                nodeLedger: executor.nodeLedger,
                activatedSkills: [...skills.activatedSkills],
                toolTrace: executor.toolTrace,
                designPlan: executor.planManager.plan,
                qaReports: executor.qaReports,
              };
            } else {
              if (!modelOptions) throw Error("尚未配置模型供应商");
              const harnessOptions = {
                ...modelOptions,
                ...tools,
                bridge:
                  ctx.supportsClientBridge === false
                    ? undefined
                    : run.dispatcher,
              };
              start(resolveHarnessRoute(ctx, harnessOptions).routeInfo);
              result = await runHarnessDesignChat(ctx, harnessOptions);
            }
            writeSse("result", result);
            res.end();
          } finally {
            clearInterval(keepalive);
            run.cleanup();
          }
          return;
        }
        if (!modelOptions) throw Error("尚未配置模型供应商");
        if (input.kind === "critique") {
          const result = await runVisualCritique(
            {
              ...input,
              document:
                input.document === undefined
                  ? undefined
                  : parseDocument(input.document),
            },
            modelOptions,
          );
          sendJson(res, 200, { ok: true, ...result });
          return;
        }
        const document = parseDocument(input.document);
        agentTargets(input, document);
        const result = await runDesignChat(
          { ...input, document },
          {
            ...modelOptions,
            onPartial: wantsSse
              ? (partial) => writeSse("partial", partial)
              : undefined,
            skillProvider: skillRegistry.asRuntimeProvider(),
            onProgress: wantsSse
              ? (progress) => writeSse("progress", progress)
              : undefined,
          },
        );

        if (wantsSse) {
          writeSse("result", result);
          res.end();
        } else {
          sendJson(res, 200, result);
        }
      } catch (err) {
        const errorMsg = sanitizeError(err, "生成失败", [profileApiKey]);
        if (wantsSse && sseStarted) {
          writeSse("error", { error: errorMsg });
          res.end();
        } else if (!res.writableEnded) {
          sendJson(res, 400, { error: errorMsg });
        }
      } finally {
        activeGenerations--;
      }
      return;
    }

    // 9. POST /api/agent/generate (100% backward compatible)
    if (pathname === "/api/agent/generate" && method === "POST") {
      if (activeGenerations >= 3) {
        sendJson(res, 429, { error: "生成任务繁忙，请稍后重试" });
        return;
      }
      const profile = store.getResolvedProfile();
      if (!profile) {
        sendJson(res, 503, {
          error:
            "模型未配置。请在模型设置面板中配置供应商，或设置服务端 MODEL_BASE_URL、MODEL_API_KEY 和 MODEL_ID。",
        });
        return;
      }
      activeGenerations++;
      const controller = new AbortController();
      req.on("aborted", () => controller.abort());
      res.on("close", () => {
        if (!res.writableEnded) controller.abort();
      });
      try {
        const input = scopedGenerationSchema.parse(await readJsonBody(req));
        const document = parseDocument(input.document);
        agentTargets(input, document);
        const signal = AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(180_000),
        ]);
        const result = await runDesignChat(
          {
            ...input,
            document,
            generationMode: "blueprint",
          },
          {
            adapterConfig: {
              providerId: profile.providerId,
              baseUrl: profile.baseUrl,
              apiKey: profile.apiKey,
              model: profile.selectedModel,
              capabilities: profile.capabilities,
              extraHeaders: profile.extraHeaders,
            },
            providerName: profile.providerName,
            enableScopePlan: false,
            skillProvider: skillRegistry.asRuntimeProvider(),
            fetchImpl,
            signal,
          },
        );
        if (!result.transaction) {
          sendJson(res, 400, { error: result.reply || "模型未返回设计事务" });
          return;
        }
        sendJson(res, 200, {
          transaction: result.transaction,
          toolTrace: result.toolTrace,
          activatedSkills: result.activatedSkills,
          diagnostics: result.diagnostics,
        });
      } catch (err) {
        if (!res.writableEnded) {
          sendJson(res, 400, {
            error: sanitizeError(err, "生成失败", [profile.apiKey]),
          });
        }
      } finally {
        activeGenerations--;
      }
    }
  };

  function ownsHarnessCallback(
    pathname: string,
    headers: IncomingMessage["headers"],
  ) {
    if (pathname === "/mcp/harness")
      return !!harnessMcpRegistry.resolve(headers.authorization);
    const token = headers["x-forma-bridge-token"];
    return (
      (pathname === "/api/agent/harness/tool-result" ||
        pathname === cancelPageDraftPath) &&
      typeof token === "string" &&
      bridgeHub.ownsToken(token)
    );
  }
  return Object.assign(handler, { store, skillRegistry, ownsHarnessCallback });
}

export { createAgentRequestHandler as createAgentHttpHandler };

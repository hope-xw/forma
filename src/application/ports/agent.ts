import type { DesignDocument } from "../../domain/document";
import type { DesignDirectionSpec } from "../../domain/design-direction";
import type {
  ComponentLibrary,
  LibraryAiGuide,
} from "../../domain/library-schema";
import type {
  DesignMemoryScope,
  EpisodeDecisionRecord,
  PinContextItem,
  PinContextPayload,
  RecalledEpisodePayload,
  ScopeProposal,
} from "../../agent/context-builder";
import type {
  CodeConnectScanReport,
  ScannedSourceFile,
} from "../../agent/code-connect-scanner";

import type { GeneratedLibraryPlaybook } from "../../agent/library-intelligence";
import type { Transaction } from "../../agent/provider";
import type { RouteTier, RoutingPreference } from "../../agent/model-routing";
import type { PartialDesignSnapshot } from "../../agent/streaming-parser";
import type {
  HarnessEngineMode,
  ManagedCliId,
  HarnessBridgeSubmission,
  HarnessChatResult,
  HarnessNodeLedgerEntry,
  HarnessStreamEvent,
  ManualEditSummary,
} from "../../agent/harness/types";
import type {
  ImageEditInput,
  ImageGenerationInput,
  ImagePipelineResult,
  ImageProviderId,
} from "../../agent/image-providers";
import type {
  KeyDetectionResult,
  ProviderPresetPublic,
} from "../../agent/provider-registry";
import type {
  CapabilitySource,
  DiscoveredModel,
  ModelCapabilities,
  ModelCapabilityOverrides,
} from "../../agent/capabilities";
import type {
  SkillCompatibilityReport,
  SkillSummary as AgentSkillSummary,
  SkillSettings,
  SkillsListResponse as AgentSkillsListResponse,
} from "../../agent/skills";
import type {
  AgentToolTraceItem,
  HtmlDesignDraftProposal,
} from "../../agent/forma-tools";
import type { VisualCritiqueResult } from "../../agent/design-engine";
import type { CompileDiagnostic } from "../../agent/blueprint-compiler";
export type {
  DesignMemoryScope,
  EpisodeScreenSummary,
  EpisodeComponentRef,
  EpisodeDecisionRecord,
  RecalledEpisodePayload,
  ScopeDecisionOption,
  ScopeProposal,
  ScopeScreenPlan,
} from "../../agent/context-builder";
export type { GeneratedLibraryPlaybook } from "../../agent/library-intelligence";
export type {
  ProviderPresetPublic,
  CapabilitySource,
  DiscoveredModel,
  ModelCapabilities,
  ModelCapabilityOverrides,
  SkillCompatibilityReport,
  SkillSettings,
  AgentToolTraceItem,
  HtmlDesignDraftProposal,
  VisualCritiqueResult,
  CompileDiagnostic,
};
export type {
  DesignDirectionSpec,
  PartialDesignSnapshot,
  RouteTier,
  RoutingPreference,
  ImageProviderId,
  ImageGenerationInput,
  ImageEditInput,
  ImagePipelineResult,
  PinContextItem,
  PinContextPayload,
  CodeConnectScanReport,
  ScannedSourceFile,
};
export type { ProviderRegion } from "../../agent/provider-registry";
export type { StructuredOutputMode } from "../../agent/capabilities";
export type { SkillCompatibilityLevel } from "../../agent/skills";
export type AgentProtocol = ModelCapabilities["protocol"];
export type GenerationMode = "auto" | "html" | "blueprint";
export type ProviderProtocol = ProviderPresetPublic["protocol"];
export interface SkillSummary extends Omit<AgentSkillSummary, "compatibility"> {
  compatibility?: SkillCompatibilityReport;
}
export interface SkillsListResponse extends Omit<
  AgentSkillsListResponse,
  "skills"
> {
  skills: SkillSummary[];
}
export type SkillDetail = SkillSummary & {
  instructions: string;
};
export type ImportSkillPayload =
  | {
      skillMd: string;
      slug?: string;
      resources?: {
        path: string;
        content: string;
      }[];
    }
  | {
      localDirPath: string;
    };
export interface MaskedProviderProfile {
  id: string;
  providerId: string;
  providerName: string;
  label: string;
  maskedKey: string;
  baseUrl: string;
  protocol: AgentProtocol;
  selectedModel: string;
  models: DiscoveredModel[];
  capabilities: ModelCapabilities;
  modelOverrides?: Record<string, ModelCapabilityOverrides>;
  activeModelOverrides?: ModelCapabilityOverrides;
  routingPreference?: RoutingPreference;
  fastModel?: string;
  flagshipModel?: string;
  source: "saved" | "env";
  updatedAt: string;
}
export interface AgentStatusResponse {
  configured: boolean;
  activeProfileId: string | null;
  activeProfile: MaskedProviderProfile | null;
  profiles: MaskedProviderProfile[];
}
export interface DetectProviderRequest {
  providerId: string;
  apiKey?: string;
  baseUrl?: string;
  preferredModel?: string;
}
export interface DetectProviderResponse {
  ok: true;
  providerId: string;
  providerName: string;
  baseUrl: string;
  protocol: AgentProtocol;
  detectedBy: string;
  selectedModel: string;
  models: DiscoveredModel[];
  capabilities: ModelCapabilities;
  probeNote?: string;
}
export interface SaveProviderProfileRequest {
  capabilityOverrides?: ModelCapabilityOverrides;
  providerId: string;
  apiKey?: string;
  baseUrl?: string;
  selectedModel?: string;
  label?: string;
}
export interface UpdateProviderProfileRequest {
  capabilityOverrides?: ModelCapabilityOverrides | null;
  activate?: boolean;
  selectedModel?: string;
  label?: string;
  baseUrl?: string;
  apiKey?: string;
  routingPreference?: RoutingPreference;
  fastModel?: string | null;
  flagshipModel?: string | null;
}
export interface AgentMention {
  kind: "component" | "variable" | "style" | "node" | "episode";
  id: string;
  label: string;
}
export interface AgentAttachment {
  name: string;
  mimeType: string;
  dataUrl: string;
}
export interface AgentHistoryTurn {
  role: "user" | "assistant";
  text: string;
}
export interface AgentChatRequest {
  harnessMode?: boolean;
  engineMode?: HarnessEngineMode;
  managedCli?: ManagedCliId;
  webSearchEnabled?: boolean;
  allowNetworkMedia?: boolean;
  criticModel?: string;
  bridgeRunId?: string;
  supportsClientBridge?: boolean;
  sessionId?: string;
  sessionSummary?: string;
  parallelPages?: boolean;
  parallelPageLimit?: 2 | 3 | 4;
  maxModelRequests?: number;
  resumeDesignPlan?: HarnessChatResult["designPlan"];
  nodeLedger?: HarnessNodeLedgerEntry[];
  manualEditDiff?: ManualEditSummary[];
  pinnedSkillIds?: string[];
  excludedSkillIds?: string[];
  forceCompact?: boolean;
  executor?: "local-codex";
  targetLibraryId?: string | null;
  confirmedScope?: ScopeProposal;
  memoryScope?: DesignMemoryScope;
  recalledEpisodes?: RecalledEpisodePayload[];
  generationMode?: GenerationMode;
  activeSkills?: string[];
  prompt: string;
  document: DesignDocument;
  selection: string | null;
  selectionCount?: number;
  selectionIds?: string[];
  protectedEdits?: import("../../agent/edit-scope").ProtectedEdit[];
  profileId?: string;
  model?: string;
  history?: AgentHistoryTurn[];
  mentions?: AgentMention[];
  attachments?: AgentAttachment[];
  viewportCenter?: {
    x: number;
    y: number;
  };
  routingPreference?: RoutingPreference;
  explorationCount?: number;
  designDirection?: DesignDirectionSpec;
  pinContext?: PinContextPayload;
}
export interface AgentChatProgress {
  stage: string;
  message: string;
  detail?: string;
}
export interface AgentChatStats {
  created: number;
  updated: number;
  removed: number;
  componentsInserted: number;
  tokensBound: number;
}
export interface AgentChatResult {
  recalledEpisodeIds?: string[];
  htmlDraft?: HtmlDesignDraftProposal;
  critiqueNotes?: string[];
  toolTrace?: AgentToolTraceItem[];
  activatedSkills?: string[];
  diagnostics?: CompileDiagnostic[];
  mode: "generate" | "edit" | "answer" | "clarify";
  scopeProposal?: ScopeProposal;
  targetLibraryId?: string;
  reply: string;
  summary: string;
  transaction?: Transaction;
  createdRootIds: string[];
  stats: AgentChatStats;
  modelUsed: string;
  providerId: string;
  providerName: string;
  routeInfo?: {
    tier: RouteTier;
    modelUsed: string;
    reason: string;
    fastPath: boolean;
  };
  capabilities?: ModelCapabilities;
}
export interface ProposalEpisodeMeta {
  prompt: string;
  summary?: string;
  mode: "generate" | "edit";
  targetLibraryId?: string;
  decisions?: EpisodeDecisionRecord[];
  customModules?: string[];
  screenRoles?: Record<string, "primary" | "overlay" | "exception" | "detail">;
  recalledEpisodeIds?: string[];
}
export interface PendingAgentProposal {
  codexSelection?: string | null;
  transaction: Transaction;
  summary: string;
  reply: string;
  createdRootIds: string[];
  stats?: AgentChatResult["stats"];
  source: "chat" | "external" | "manual";
  episodeMeta?: ProposalEpisodeMeta;
}
export interface KeyProviderGuess extends KeyDetectionResult {
  label?: string;
}
export interface MaskedImageProviderProfileView {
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
export interface DetectedManagedCliPublic {
  id: ManagedCliId;
  name: string;
  installed: boolean;
  version?: string;
  supportsMcp: boolean;
  supportsWebSearch: boolean;
  installHint: string;
}
export type SearchProviderId = "tavily" | "brave" | "exa";
export interface SearchProvidersStatusResponse {
  enabled: boolean;
  activeProvider?: SearchProviderId;
  presets: { id: SearchProviderId; name: string }[];
  providers: Record<
    SearchProviderId,
    { configured: boolean; maskedKey: string; baseUrl?: string }
  >;
}
export interface SearchProviderPatch {
  enabled?: boolean;
  activeProvider?: SearchProviderId;
  provider?: {
    id: SearchProviderId;
    apiKey?: string;
    baseUrl?: string;
  };
}
export interface ImageProvidersStatusResponse {
  autoReuseChatKey: boolean;
  reusableChatImageProviders: ImageProviderId[];
  configured: boolean;
  activeProfileId: string | null;
  activeProfile: MaskedImageProviderProfileView | null;
  profiles: MaskedImageProviderProfileView[];
}
export interface SaveImageProviderPayload {
  providerId: ImageProviderId;
  label?: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  cutoutUrl?: string;
}
export interface CodeConnectScanResult {
  library: ComponentLibrary;
  report: CodeConnectScanReport;
}
export interface HarnessChatCallbacks {
  onEvent?: (event: HarnessStreamEvent) => void;
  onProgress?: (progress: AgentChatProgress) => void;
  onPartial?: (snapshot: PartialDesignSnapshot) => void;
}

export interface AgentPort {
  onImageConfiguration(listener: (configured: boolean) => void): () => void;
  hasConfiguredImageHint(): boolean;
  syncConfiguredImageHint(configured: boolean): void;
  hasConfiguredAgentHint(): boolean;
  syncConfiguredAgentHint(configured: boolean): void;
  readImageFileAsAttachment(
    file: File,
    maxBytes?: number,
  ): Promise<AgentAttachment>;
  fetchProviders(signal?: AbortSignal): Promise<ProviderPresetPublic[]>;
  fetchAgentStatus(signal?: AbortSignal): Promise<AgentStatusResponse>;
  detectProvider(
    payload: DetectProviderRequest,
    signal?: AbortSignal,
  ): Promise<DetectProviderResponse>;
  saveProviderProfile(
    payload: SaveProviderProfileRequest,
    signal?: AbortSignal,
  ): Promise<{
    profile: MaskedProviderProfile;
    status: AgentStatusResponse;
  }>;
  updateProviderProfile(
    id: string,
    payload: UpdateProviderProfileRequest,
    signal?: AbortSignal,
  ): Promise<{
    profile: MaskedProviderProfile;
    status: AgentStatusResponse;
  }>;
  deleteProviderProfile(
    id: string,
    signal?: AbortSignal,
  ): Promise<{
    deleted: true;
    status: AgentStatusResponse;
  }>;
  fetchLibraryPlaybook(
    library: ComponentLibrary,
    existingGuide?: LibraryAiGuide,
    signal?: AbortSignal,
  ): Promise<GeneratedLibraryPlaybook>;
  requestVisualCritique(
    req: {
      prompt: string;
      htmlDraft: HtmlDesignDraftProposal;
      renderedImageDataUrl: string;
      renderedImages?: Array<{
        refId?: string;
        name: string;
        dataUrl: string;
      }>;
      document?: DesignDocument;
      selection?: string | null;
      profileId?: string;
      model?: string;
      activeSkills?: string[];
    },
    signal?: AbortSignal,
  ): Promise<VisualCritiqueResult>;
  refreshProviderProfile(
    id: string,
    signal?: AbortSignal,
  ): Promise<{
    profile: MaskedProviderProfile;
    status: AgentStatusResponse;
    probeNote?: string;
  }>;
  fetchSkills(signal?: AbortSignal): Promise<SkillsListResponse>;
  fetchSkillDetail(id: string, signal?: AbortSignal): Promise<SkillDetail>;
  rescanSkills(signal?: AbortSignal): Promise<SkillsListResponse>;
  updateSkillSettings(
    patch: Pick<SkillSettings, "scanExternalStandardDirs">,
    signal?: AbortSignal,
  ): Promise<SkillsListResponse>;
  importSkill(
    payload: ImportSkillPayload,
    signal?: AbortSignal,
  ): Promise<
    SkillsListResponse & {
      skill: SkillSummary;
    }
  >;
  setSkillEnabled(
    id: string,
    enabled: boolean,
    signal?: AbortSignal,
  ): Promise<SkillsListResponse>;
  deleteSkill(id: string, signal?: AbortSignal): Promise<SkillsListResponse>;
  fetchManagedCliStatus(signal?: AbortSignal): Promise<{
    clis: DetectedManagedCliPublic[];
  }>;
  fetchSearchProviders(
    signal?: AbortSignal,
  ): Promise<SearchProvidersStatusResponse>;
  onSearchProvidersChanged(listener: () => void): () => void;
  updateSearchProviders(
    patch: SearchProviderPatch,
    signal?: AbortSignal,
  ): Promise<SearchProvidersStatusResponse>;
  deleteSearchProvider(
    id: SearchProviderId,
    signal?: AbortSignal,
  ): Promise<SearchProvidersStatusResponse>;
  fetchImageProviders(
    signal?: AbortSignal,
  ): Promise<ImageProvidersStatusResponse>;
  updateImageReuseSetting(
    autoReuseChatKey: boolean,
    signal?: AbortSignal,
  ): Promise<ImageProvidersStatusResponse>;
  saveImageProvider(
    input: SaveImageProviderPayload,
    signal?: AbortSignal,
  ): Promise<ImageProvidersStatusResponse>;
  activateImageProvider(
    id: string,
    signal?: AbortSignal,
  ): Promise<ImageProvidersStatusResponse>;
  testImageProvider(
    id: string,
    signal?: AbortSignal,
  ): Promise<{
    ok: boolean;
    note?: string;
  }>;
  deleteImageProvider(
    id: string,
    signal?: AbortSignal,
  ): Promise<ImageProvidersStatusResponse>;
  generateImageStudio(
    input: ImageGenerationInput,
    signal?: AbortSignal,
  ): Promise<ImagePipelineResult>;
  editImageStudio(
    input: ImageEditInput,
    signal?: AbortSignal,
  ): Promise<ImagePipelineResult>;
  scanCodeConnectRepo(
    input: {
      repoPath: string;
      importPrefix?: string;
      libraryName?: string;
      existingLibrary?: ComponentLibrary;
    },
    signal?: AbortSignal,
  ): Promise<CodeConnectScanResult>;
  scanCodeConnectBrowserFiles(input: {
    files: ScannedSourceFile[];
    importPrefix?: string;
    libraryName?: string;
    existingLibrary?: ComponentLibrary;
  }): CodeConnectScanResult;
  streamAgentChat(
    payload: AgentChatRequest,
    onProgress?: (progress: AgentChatProgress) => void,
    signal?: AbortSignal,
    onPartial?: (snapshot: PartialDesignSnapshot) => void,
    onEvent?: (event: HarnessStreamEvent) => void,
  ): Promise<AgentChatResult>;
  submitHarnessBridgeResult(
    submission: HarnessBridgeSubmission,
    bridgeToken: string,
    signal?: AbortSignal,
  ): Promise<void>;
  streamHarnessChat(
    payload: AgentChatRequest,
    callbacks: HarnessChatCallbacks,
    signal?: AbortSignal,
  ): Promise<HarnessChatResult>;
  cancelDraftRequest(
    runId: string,
    token: string,
    taskId: string,
    signal: AbortSignal,
  ): Promise<void>;
}

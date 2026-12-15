import type { Operation } from "../../domain/commands";
import type { DesignDocument } from "../../domain/document";
import type { ImageAsset } from "../../domain/images";
import type { ModelCapabilities } from "../capabilities";
import type {
  CompileBlueprintStats,
  CompileDiagnostic,
} from "../blueprint-compiler";
import type { DesignChatContext, ScopeProposal } from "../context-builder";
import type {
  AgentToolTraceItem,
  HtmlDesignDraftProposal,
  SkillRuntimeProvider,
} from "../forma-tools";
import type { RouteTier, RoutingPreference } from "../model-routing";
import type { Transaction } from "../provider";
import type { DiscoveredModel } from "../capabilities";

import type {
  DeterministicQaReport,
  VisualCriticReport,
  IconResolverFn,
  VisualAssetResolverFn,
  VisualAssetResolveRequest,
  VisualAssetResolveResult,
  WebSearchFn,
  FetchReferenceFn,
} from "../qa/types";
export type * from "../qa/types";

export type DesignPlanScreenStatus =
  "pending" | "in_progress" | "qa_failed" | "done";
export interface DesignPlanScreen {
  key: string;
  title: string;
  width: number;
  height: number;
  role: "primary" | "detail" | "overlay" | "exception";
  status: DesignPlanScreenStatus;
  artboardId?: string;
  sectionsBuilt: number;
  qaScore?: number;
  qaPass?: boolean;
  visualReview?: "passed" | "failed" | "skipped";
  repairRounds: number;
}
export type DeliveryFileKind = "react_project" | "editable_design";
export interface TurnDeliveryFile {
  kind: DeliveryFileKind;
  filename: string;
  blob?: Blob;
  error?: string;
}
export interface DesignTaskPlan {
  deliverables?: DeliveryFileKind[];
  summary: string;
  screens: DesignPlanScreen[];
  flows: { from: string; to: string; trigger: string; sourceLabel?: string }[];
  updatedAt: string;
}
export type HarnessEngineMode = "builtin" | "managed-cli";
export type ManagedCliId = "claude" | "codex" | "opencode" | "dsh";
export interface HarnessQaReports {
  l1: DeterministicQaReport[];
  l2: VisualCriticReport[];
}

export interface CriticModelConfig {
  providerId: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  protocol: ModelCapabilities["protocol"];
  extraHeaders?: Record<string, string>;
}

/** Compact record of artboards/sections created or edited in the current session. */
export interface HarnessNodeLedgerEntry {
  nodeId: string;
  name: string;
  kind: "artboard" | "section" | "layer" | "component";
  parentId: string | null;
  width?: number;
  height?: number;
  turnIndex: number;
  updatedAt: string;
}

/** Deterministic summary of designer manual edits performed between agent turns. */
export interface ManualEditSummary {
  kind: "added" | "updated" | "removed" | "moved";
  nodeId: string;
  name: string;
  detail: string;
}

/** Persistent multi-turn timeline entry displayed in AgentTimeline and saved in session history. */
export interface HarnessTimelineItem {
  id: string;
  step: number;
  kind:
    | "thought"
    | "tool"
    | "canvas"
    | "skill"
    | "compaction"
    | "warning"
    | "qa"
    | "search";
  title: string;
  detail?: string;
  toolName?: string;
  status: "running" | "ok" | "warning" | "error";
  score?: number;
  qaSkipped?: boolean;
  durationMs?: number;
  createdNodeIds?: string[];
  artboardId?: string;
}

/** Live working state rendered by CanvasWorkingHud over actively built artboards. */
export interface CanvasWorkingState {
  runId: string;
  activeArtboardIds: string[];
  tasks?: {
    taskId: string;
    artboardId: string;
    title: string;
    phase: "preparing" | "applying" | "checking";
    lane: 1 | 2 | 3 | 4;
  }[];
  currentLabel: string;
  completedSections: number;
  estimatedSections?: number;
  recentSectionNodeId?: string;
  /** Optional world-space Y cursor inside active artboard for bottom skeleton hint. */
  activeArtboardUsedHeight?: number;
}

export interface HarnessRouteInfo {
  tier: RouteTier;
  modelUsed: string;
  reason: string;
  fastPath: boolean;
}

export interface CompileHtmlSectionBridgePayload {
  artboardId: string;
  sectionName: string;
  html: string;
  css?: string;
  images?: Record<string, ImageAsset>;
  replaceNodeId?: string;
  targetLibraryId?: string;
  snapLibraryTokens?: boolean;
  /** Map of known artboard refIds -> nodeIds so cross-artboard data-forma-nav links resolve cleanly. */
  artboardRefMap?: Record<string, string>;
}

export interface CompileHtmlSectionBridgeResult {
  sectionNodeId: string;
  createdNodeIds: string[];
  nodeCount: number;
  measuredWidth: number;
  measuredHeight: number;
  artboardWidth: number;
  artboardHeight: number;
  usedHeight: number;
  remainingHeight: number;
  componentsInserted: number;
  tokensBound: number;
  layoutWarnings: string[];
  /** Exact Forma operations already applied to the live browser canvas so server state stays in lockstep. */
  appliedOperations: Operation[];
}

export interface CaptureScreenshotBridgePayload {
  artboardId: string;
  scale?: number;
}

export interface CaptureScreenshotBridgeResult {
  artboardId: string;
  name: string;
  width: number;
  height: number;
  dataUrl: string;
}

export type HarnessBridgeRequest =
  | {
      runId: string;
      callId: string;
      kind: "compile_html_section";
      payload: CompileHtmlSectionBridgePayload;
    }
  | {
      runId: string;
      callId: string;
      kind: "capture_screenshot";
      payload: CaptureScreenshotBridgePayload;
    };

export interface HarnessBridgeSubmission {
  runId: string;
  callId: string;
  ok: boolean;
  data?: CompileHtmlSectionBridgeResult | CaptureScreenshotBridgeResult;
  error?: string;
}

/** Unified SSE event union emitted by POST /api/agent/chat when harnessMode is enabled. */
export type HarnessStreamEvent =
  | {
      type: "section_preview";
      replaceNodeId?: string;
      id: string;
      artboardId: string;
      html: string;
      css?: string;
      sectionName?: string;
    }
  | { type: "warning"; title?: string; message: string }
  | { type: "plan_updated"; plan: DesignTaskPlan }
  | {
      type: "qa_result";
      tier: "L1" | "L2";
      skippedReason?: string;
      artboardId: string;
      artboardName: string;
      pass: boolean;
      score?: number;
      p0Count: number;
      p1Count: number;
      summary: string;
      round?: number;
    }
  | {
      type: "web_search_result";
      query: string;
      provider: string;
      count: number;
      topTitles: string[];
    }
  | {
      type: "harness_init";
      runId: string;
      bridgeToken: string;
      sessionId?: string;
      routeInfo: HarnessRouteInfo;
    }
  | {
      type: "thought_delta";
      step: number;
      delta: string;
    }
  | {
      type: "text_delta";
      discardStep?: boolean;
      step: number;
      delta: string;
    }
  | {
      type: "tool_start";
      step: number;
      callId: string;
      name: string;
      label: string;
      targetSummary?: string;
    }
  | {
      type: "tool_result";
      step: number;
      callId: string;
      name: string;
      label: string;
      status: "ok" | "warning" | "error";
      summary: string;
      durationMs: number;
      error?: string;
    }
  | {
      type: "canvas_op";
      step: number;
      opId: string;
      operations: Operation[];
      createdNodeIds?: string[];
      focusNodeIds?: string[];
      workingArtboardId?: string;
      sectionLabel?: string;
      completedSections?: number;
      estimatedSections?: number;
    }
  | {
      type: "bridge_request";
      request: HarnessBridgeRequest;
    }
  | {
      type: "working_state";
      state: CanvasWorkingState;
    }
  | {
      type: "compaction";
      reason: "threshold" | "manual";
      removedTurns: number;
      summary: string;
      estimatedTokensBefore: number;
      estimatedTokensAfter: number;
    }
  | {
      type: "skill_activated";
      skillId: string;
      skillName: string;
      tier: 2 | 3;
      reason?: string;
    };

/** Extended input context for Harness runs (backward-compatible superset of DesignChatContext). */
export interface HarnessChatContext extends DesignChatContext {
  parallelPages?: boolean;
  /** Maximum simultaneous page workers. Legacy parallelPages=true requests use two. */
  parallelPageLimit?: 2 | 3 | 4;
  maxModelRequests?: number;
  resumeDesignPlan?: DesignTaskPlan;
  engineMode?: HarnessEngineMode;
  managedCli?: ManagedCliId;
  webSearchEnabled?: boolean;
  criticModel?: string;
  harnessMode?: boolean;
  runId?: string;
  sessionId?: string;
  sessionSummary?: string;
  nodeLedger?: HarnessNodeLedgerEntry[];
  manualEditDiff?: ManualEditSummary[];
  pinnedSkillIds?: string[];
  excludedSkillIds?: string[];
  supportsClientBridge?: boolean;
  /** Compact trigger requested explicitly by the designer. */
  forceCompact?: boolean;
}

/** Final payload returned at the end of a Harness chat turn (compatible with AgentChatResult). */
export interface HarnessChatResult {
  mode: "generate" | "edit" | "answer" | "clarify";
  reply: string;
  summary: string;
  /** True when changes were already streamed directly onto the live canvas via canvas_op / bridge. */
  directApplied: boolean;
  /** Non-empty only for non-direct fallback paths (headless/API/legacy proposal). */
  transaction?: Transaction;
  htmlDraft?: HtmlDesignDraftProposal;
  scopeProposal?: ScopeProposal;
  targetLibraryId?: string;
  createdRootIds: string[];
  stats: CompileBlueprintStats;
  diagnostics?: CompileDiagnostic[];
  critiqueNotes?: string[];
  toolTrace?: AgentToolTraceItem[];
  activatedSkills?: string[];
  recalledEpisodeIds?: string[];
  routeInfo?: HarnessRouteInfo;
  modelUsed: string;
  providerId: string;
  providerName: string;
  capabilities: ModelCapabilities;
  /** Updated session artifacts persisted by client for subsequent turns. */
  sessionSummary?: string;
  nodeLedger?: HarnessNodeLedgerEntry[];
  designPlan?: DesignTaskPlan;
  qaReports?: HarnessQaReports;
  timeline?: HarnessTimelineItem[];
  compacted?: boolean;
  modelRequests?: number;
  stoppedReason?:
    | "completed"
    | "aborted"
    | "doom_loop"
    | "step_budget"
    | "request_limit"
    | "idle_timeout"
    | "scope_clarify";
}

/** Client-side bridge executor invoked by the Harness server when a browser tab is attached. */
export interface ClientBridgeDispatcher {
  openPageDraftAttempt?(
    taskId: string,
    parent: AbortSignal,
  ): {
    signal: AbortSignal;
    close(): void;
    seal(): void;
  };
  requestCompileHtmlSection(
    payload: CompileHtmlSectionBridgePayload,
    signal: AbortSignal,
  ): Promise<CompileHtmlSectionBridgeResult>;
  requestCaptureScreenshot(
    payload: CaptureScreenshotBridgePayload,
    signal: AbortSignal,
  ): Promise<CaptureScreenshotBridgeResult>;
}

/** Harness runtime options passed into runHarnessDesignChat. */
export interface RunHarnessChatOptions {
  iconResolver?: IconResolverFn;
  assetResolver?: VisualAssetResolverFn;
  assetBatchResolver?: (
    items: VisualAssetResolveRequest[],
    signal: AbortSignal,
  ) => Promise<VisualAssetResolveResult[]>;
  usedAssetIds?: Set<string>;
  webSearch?: WebSearchFn;
  fetchReference?: FetchReferenceFn;
  deterministicQa?: (
    doc: DesignDocument,
    artboardId: string,
    options?: {
      placeholderAssetIds?: ReadonlySet<string>;
      layoutWarnings?: string[];
    },
  ) => DeterministicQaReport;
  criticModelConfig?: CriticModelConfig | null;
  useAiSdk?: boolean;
  adapterConfig: {
    providerId: string;
    baseUrl: string;
    apiKey: string;
    model: string;
    capabilities: ModelCapabilities;
    extraHeaders?: Record<string, string>;
    models?: DiscoveredModel[];
  };
  models?: DiscoveredModel[];
  routingPreference?: RoutingPreference;
  fastModel?: string;
  flagshipModel?: string;
  providerName: string;
  fetchImpl?: typeof fetch;
  signal: AbortSignal;
  skillProvider?: SkillRuntimeProvider;
  allowNetworkMedia?: boolean;
  imageGenerator?: import("../media-assets").ImageGeneratorCallback;
  enableScopePlan?: boolean;
  maxSteps?: number;
  idleTimeoutMs?: number;
  bridge?: ClientBridgeDispatcher;
  onEvent?: (event: HarnessStreamEvent) => void;
}

/** Structure of a persisted multi-turn session stored in IndexedDB per fileKey. */
export interface PersistedAgentTurn {
  /** Read-only receipt of the request, not a setting for future turns. */
  webSearchRequested?: boolean;
  /** Local IndexedDB blobs, retained with the turn and never part of model requests. */
  delivery?: { files: TurnDeliveryFile[]; revision: number; startId?: string };
  requestedFiles?: DeliveryFileKind[];
  modelRequests?: number;
  id: string;
  role: "user" | "assistant";
  text: string;
  summary?: string;
  mode?: HarnessChatResult["mode"];
  stoppedReason?: HarnessChatResult["stoppedReason"];
  directApplied?: boolean;
  rolledBack?: boolean;
  createdRootIds?: string[];
  stats?: CompileBlueprintStats;
  modelUsed?: string;
  providerName?: string;
  activatedSkills?: string[];
  designPlan?: DesignTaskPlan;
  qaReports?: HarnessQaReports;
  timeline?: HarnessTimelineItem[];
  thoughtText?: string;
  scopeProposal?: ScopeProposal;
  scopeConfirmed?: boolean;
  scopeChoices?: string[];
  sourcePrompt?: string;
  sourceMessageId?: string;
  sourceSkills?: string[];
  recalledEpisodeIds?: string[];
  diagnostics?: CompileDiagnostic[];
  critiqueNotes?: string[];
  toolTrace?: AgentToolTraceItem[];
  createdAt: string;
}

export interface PersistedAgentSession {
  id: string;
  fileKey: string;
  documentId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lastRevision: number;
  /** Full current-page baseline remains local. Only protected field names travel to the executor. */
  lastDigestPageId?: string;
  lastDigestEpoch?: number;
  lastDigestLifetime?: string;
  protectedEdits?: import("../edit-scope").ProtectedEdit[];
  /** Local checkpoints for other pages visited by this session. Never sent to the model. */
  inactivePageBaselines?: Record<
    string,
    {
      digest: NonNullable<PersistedAgentSession["lastNodeDigest"]>;
      protectedEdits?: import("../edit-scope").ProtectedEdit[];
    }
  >;
  lastNodeDigest?: Record<
    string,
    {
      snapshot?: DesignDocument["nodes"][number];
      name: string;
      parentId: string | null;
      text?: string;
      x: number;
      y: number;
      width: number;
      height: number;
      fill?: string;
      color?: string;
    }
  >;
  sessionSummary?: string;
  nodeLedger: HarnessNodeLedgerEntry[];
  turns: PersistedAgentTurn[];
}

export interface WorkingDocumentState {
  document: DesignDocument;
  appliedOpCount: number;
  createdRootIds: string[];
  workingArtboardIds: Set<string>;
  completedSectionsByArtboard: Map<string, number>;
}

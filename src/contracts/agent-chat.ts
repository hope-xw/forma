import type { DesignDocument } from "../domain/document";
import type { DesignDirectionSpec } from "../domain/design-direction";
import type { RecalledEpisodePayload } from "../domain/project-memory";
import type { Transaction } from "../domain/proposal";
import type { ModelCapabilities } from "./model-capabilities";
import type { HtmlArtboardSpec, HtmlDesignDraft } from "./design-input";
export type {
  EpisodeScreenSummary,
  EpisodeComponentRef,
  EpisodeDecisionRecord,
  RecalledEpisodePayload,
} from "../domain/project-memory";
export interface AdapterImageAttachment {
  name?: string;
  mimeType: string;
  dataUrl: string;
}

export interface AdapterToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface AdapterMessage {
  role: "system" | "user" | "assistant" | "tool";
  toolCalls?: AdapterToolCall[];
  toolCallId?: string;
  toolName?: string;
  reasoningContent?: string;
  geminiParts?: GeminiPart[];
  text: string;
  images?: AdapterImageAttachment[];
}

export interface GeminiPart {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
}
export interface AgentMention {
  kind: "component" | "variable" | "style" | "node" | "episode";
  id: string;
  label: string;
}

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  text: string;
}

export interface DesignMemoryScope {
  projectId?: string;
  projectName?: string;
  fileKey?: string;
  libraryId?: string;
  userId?: string;
}

export interface ScopeScreenPlan {
  refId: string;
  name: string;
  role: "primary" | "overlay" | "exception" | "detail";
  parentRef?: string;
  width: number;
  height: number;
  summary: string;
  reusedComponents?: string[];
  customModules?: string[];
}

export interface ScopeDecisionOption {
  question: string;
  defaultChoice: string;
  alternatives?: string[];
}

export interface ScopeProposal {
  summary: string;
  targetLibraryId?: string;
  targetLibraryName?: string;
  screens: ScopeScreenPlan[];
  reusedAssets: string[];
  customModules: string[];
  decisions?: ScopeDecisionOption[];
}

export interface PinContextItem {
  id: string;
  x: number;
  y: number;
  targetNodeId: string;
  targetName: string;
  note?: string;
}

export interface PinContextPayload {
  pins: PinContextItem[];
  regionBounds?: { x: number; y: number; width: number; height: number };
  targetNodeIds?: string[];
}

export interface DesignChatContext {
  prompt: string;
  targetLibraryId?: string | null;
  confirmedScope?: ScopeProposal;
  memoryScope?: DesignMemoryScope;
  recalledEpisodes?: RecalledEpisodePayload[];
  generationMode?: "auto" | "html" | "blueprint";
  explorationCount?: number;
  designDirection?: DesignDirectionSpec;
  routingPreference?: "auto" | "fast" | "flagship";
  pinContext?: PinContextPayload;
  document: DesignDocument;
  selection: string | null;
  selectionCount?: number;
  selectionIds?: string[];
  protectedEdits?: import("../domain/edit-scope").ProtectedEdit[];
  history?: ChatHistoryTurn[];
  mentions?: AgentMention[];
  activeSkills?: string[];
  attachments?: AdapterImageAttachment[];
  viewportCenter?: { x: number; y: number };
}

export type RoutingPreference = "auto" | "fast" | "flagship";
export type RouteTier = "fast" | "balanced" | "flagship";

export interface CompileBlueprintStats {
  created: number;
  updated: number;
  removed: number;
  componentsInserted: number;
  tokensBound: number;
}

export interface CompileDiagnostic {
  severity: "warning" | "error";
  code: string;
  message: string;
  suggestion?: string;
}

export interface HtmlPreparationStats {
  imagesLocalized?: number;
  iconsHydrated?: number;
  componentSlotsResolved?: number;
}
export type HtmlDesignDraftProposal = Omit<HtmlDesignDraft, "artboards"> &
  HtmlPreparationStats & {
    reply: string;
    summary: string;
    artboards?: (HtmlArtboardSpec & HtmlPreparationStats)[];
  };

export interface AgentToolTraceItem {
  name: string;
  status: "ok" | "warning" | "error";
  summary: string;
  durationMs: number;
  detail?: string;
}

export interface PartialDesignSnapshot {
  sequence: number;
  kind: "artboard" | "html-chunk" | "blueprint-edits";
  boardIndex?: number;
  boardName?: string;
  directionTitle?: string;
  partialDraft?: HtmlDesignDraftProposal;
  partialEdits?: unknown[];
}

export type AgentProgressStage =
  "analyzing" | "planning" | "generating" | "validating" | "repairing" | "done";

export interface AgentProgressEvent {
  stage: AgentProgressStage;
  message: string;
  detail?: string;
}

export interface AgentChatResult {
  routeInfo?: {
    tier: RouteTier;
    modelUsed: string;
    reason: string;
    fastPath: boolean;
  };
  htmlDraft?: HtmlDesignDraftProposal;
  critiqueNotes?: string[];
  toolTrace?: AgentToolTraceItem[];
  activatedSkills?: string[];
  recalledEpisodeIds?: string[];
  diagnostics?: CompileDiagnostic[];
  mode: "generate" | "edit" | "answer" | "clarify";
  scopeProposal?: ScopeProposal;
  targetLibraryId?: string;
  reply: string;
  summary: string;
  transaction?: Transaction;
  createdRootIds: string[];
  stats: CompileBlueprintStats;
  modelUsed: string;
  providerId: string;
  providerName: string;
  capabilities: ModelCapabilities;
}

export interface VisualCritiqueResult {
  improved: boolean;
  htmlDraft: HtmlDesignDraftProposal;
  critiqueNotes: string[];
  reply: string;
  summary: string;
  toolTrace: AgentToolTraceItem[];
  modelUsed: string;
}

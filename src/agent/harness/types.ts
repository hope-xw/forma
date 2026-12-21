export type * from "../../contracts/agent-session";
import type {
  CriticModelConfig,
  CompileHtmlSectionBridgePayload,
  CompileHtmlSectionBridgeResult,
  CaptureScreenshotBridgePayload,
  CaptureScreenshotBridgeResult,
  HarnessStreamEvent,
} from "../../contracts/agent-session";
import type { DesignDocument } from "../../domain/document";
import type { RoutingPreference } from "../../contracts/agent-chat";
import type {
  ModelCapabilities,
  DiscoveredModel,
} from "../../contracts/model-capabilities";
import type { SkillRuntimeProvider } from "../../contracts/skills";
import type {
  DeterministicQaReport,
  IconResolverFn,
  VisualAssetResolverFn,
  VisualAssetResolveRequest,
  VisualAssetResolveResult,
  WebSearchFn,
  FetchReferenceFn,
} from "../qa/types";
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

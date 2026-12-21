import type { StructuredOutputMode } from "./model-catalog";
import type { ProviderProtocol } from "./provider-registry";
export type { StructuredOutputMode } from "./model-catalog";
export type CapabilitySource =
  "user-override" | "provider-api" | "builtin-catalog" | "heuristic";

export interface ModelCapabilityOverrides {
  supportsVision?: boolean;
  supportsTools?: boolean;
  isReasoning?: boolean;
  maxContextTokens?: number;
  maxOutputTokens?: number;
  structuredOutput?: StructuredOutputMode;
}

export interface RawDiscoveredModelMetadata {
  id: string;
  displayName?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  supportsVision?: boolean;
  supportsTools?: boolean;
  isReasoning?: boolean;
  structuredOutput?: StructuredOutputMode;
}

export interface ModelCapabilities {
  supportsTools?: boolean;
  capabilitySource?: CapabilitySource;
  visionKnown?: boolean;
  contextKnown?: boolean;
  protocol: ProviderProtocol;
  structuredOutput: StructuredOutputMode;
  supportsVision: boolean;
  supportsStreaming: boolean;
  isReasoning: boolean;
  maxContextTokens: number;
  maxOutputTokens: number;
  temperatureMode: "normal" | "fixed_one" | "omit";
  tokenLimitParam: "max_tokens" | "max_completion_tokens";
}

export interface DiscoveredModel {
  id: string;
  label: string;
  capabilities: ModelCapabilities;
  recommended?: boolean;
}

import type {
  AdapterImageAttachment,
  AdapterResponse,
  AdapterToolCall,
  AdapterToolDefinition,
} from "../adapters";
import type { HarnessNodeLedgerEntry } from "./types";
export interface HarnessToolExecutionOutcome {
  result: Record<string, unknown>;
  ok: boolean;
  status: "ok" | "warning" | "error";
  summary: string;
  mutatedCanvas: boolean;
  error?: string;
  imageAttachment?: AdapterImageAttachment;
  stopWithClarify?: boolean;
}

export interface HarnessLoopControls {
  getMaxSteps?: () => number;
  evaluateCompletionGate?: (response?: AdapterResponse) => {
    allowStop: boolean;
    reminderMessage?: string;
  };
  onArtboardCompleted?: (artboardId: string) => void;
}

export interface HarnessToolExecutorInterface extends HarnessLoopControls {
  listTools(): AdapterToolDefinition[];
  labelForTool(
    name: string,
    rawArgs: string,
  ): { label: string; targetSummary?: string };
  executeTool(
    call: AdapterToolCall,
    step: number,
    signal: AbortSignal,
  ): Promise<HarnessToolExecutionOutcome>;
  hasCanvasProgress(): boolean;
  getNodeLedger(): HarnessNodeLedgerEntry[];
  getActiveArtboardIds(): string[];
  canPreviewSection?(artboardId: string, replaceNodeId?: string): boolean;
  finishRemainingArtboards?(step: number): void;
}

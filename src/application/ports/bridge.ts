import { z } from "zod";
import type { DesignDocument } from "../../domain/document";
import {
  bridgeApprovalModeSchema,
  bridgeConnectedClientSchema,
  bridgeInboxTaskSchema,
  type BridgeApprovalMode,
  type BridgeTabSummary,
} from "../external-bridge";

export const pairSchema = z.object({
  key: z.string().min(1),
  editor: z.string().min(1),
  endpointBase: z.string().optional(),
  approvalMode: bridgeApprovalModeSchema.optional(),
  writeEnabled: z.boolean().optional(),
});
export type Pair = z.infer<typeof pairSchema> & { initialCanvas: string };

export const syncSchema = z.object({
  approvalMode: bridgeApprovalModeSchema.optional(),
  writeEnabled: z.boolean().optional(),
  connectedClients: bridgeConnectedClientSchema.array().optional(),
  tasks: bridgeInboxTaskSchema.array().optional(),
  proposal: z
    .object({
      id: z.string().min(1),
      transaction: z.unknown(),
      source: z.enum(["mcp", "a2a"]).default("mcp"),
      taskId: z.string().optional(),
      summary: z.string().optional(),
      autoApply: z.boolean().default(false),
    })
    .nullish(),
});

type Workspace = {
  document: DesignDocument;
  selection: string | null;
  tabs: BridgeTabSummary[];
  activeTabId: string | null;
  approvalMode: BridgeApprovalMode;
  writeEnabled: boolean;
};
export type BridgeCommand =
  | { kind: "ack"; proposalId: string; status: "applied" | "discarded" }
  | {
      kind: "complete";
      taskId: string;
      note?: string;
      document: DesignDocument;
    }
  | { kind: "reject"; taskId: string; reason?: string };
export class SessionEndedError extends Error {}
export interface BridgePort {
  origin(): string | undefined;
  connect(workspace: Workspace): Promise<z.infer<typeof pairSchema>>;
  close(pair: Pair): Promise<void>;
  sync(
    pair: Pair,
    changes: Omit<Workspace, "document"> & { document?: DesignDocument },
    legacy: boolean,
    signal: AbortSignal,
  ): Promise<{ data: z.infer<typeof syncSchema>; legacy: boolean }>;
  send(pair: Pair, command: BridgeCommand): Promise<void>;
}

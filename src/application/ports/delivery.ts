import type { DesignDocument, ExportSetting } from "../../domain/document";
import type { ProtectedFlow } from "../../domain/protected-flow";
import type {
  DeliveryFileKind,
  DesignTaskPlan,
  PersistedAgentTurn,
} from "../../contracts/agent-session";
import type { ExportTarget } from "../export-targets";
type Hop = Pick<
  ProtectedFlow["steps"][number],
  "sourceId" | "nodeId" | "targetId"
>;
export interface FlowExport {
  flowId: string;
  revision: number;
  projectHash: string;
  flowHash: string;
  documentId: string;
  pageId: string;
  exportId: string;
  steps: Hop[];
}
export type ProjectConflict = {
  path: string;
  localContent: string;
  incomingContent: string;
};
export type ProjectRevisionPreview = {
  added: string[];
  modified: string[];
  removed: string[];
  preserved: string[];
  conflicts: ProjectConflict[];
};
export interface WritebackReview {
  changes: string[];
  warnings: string[];
  conflicts: string[];
  next: DesignDocument;
}
export interface TurnDeliveryInput {
  doc: DesignDocument;
  kinds: DeliveryFileKind[];
  plan?: DesignTaskPlan;
  rootIds?: string[];
  selection?: string | null;
  appVersion?: string;
}
export interface DeliveryPort {
  loadProtectedFlow(fileKey: string, doc: DesignDocument): ProtectedFlow | null;
  saveProtectedFlow(
    fileKey: string,
    doc: DesignDocument,
    flow: ProtectedFlow | null,
  ): void;
  onProtectedFlowChanged(listener: () => void): () => void;
  parseFlowReceipt(
    raw: string,
    expected: FlowExport,
  ): Promise<{ passed: boolean; completed: number; error?: string }>;
  prepareTurnDelivery(
    input: TurnDeliveryInput,
  ): Promise<NonNullable<PersistedAgentTurn["delivery"]>>;
  reviewProjectWriteback(
    doc: DesignDocument,
    file: File,
  ): Promise<WritebackReview>;
  applyReactProjectUpdate(
    doc: DesignDocument,
    zipBytes: Uint8Array,
    resolutions: Record<string, "local" | "incoming">,
  ): Promise<void>;
  previewReactProjectUpdate(
    doc: DesignDocument,
    zipBytes: Uint8Array,
  ): Promise<ProjectRevisionPreview>;
  downloadReactProject(
    doc: DesignDocument,
    selection?: string[],
    scope?: "file" | "selection",
    flow?: ProtectedFlow,
  ): Promise<FlowExport | undefined>;
  downloadAsset(
    doc: DesignDocument,
    nodeId: string,
    setting: Pick<ExportSetting, "format" | "scale">,
    filename: string,
  ): Promise<void>;
  downloadAssets(
    doc: DesignDocument,
    targets: readonly ExportTarget[],
    filename: string,
  ): Promise<void>;
}

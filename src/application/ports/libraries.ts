import type { ComponentLibrary } from "../../domain/library-schema";
export type WorkspaceLibrarySourceKind =
  "json" | "figma" | "sketch" | "packaged";
export type WorkspaceLibraryRecord = {
  id: string;
  name: string;
  revision: number;
  savedAt: string;
  sourceKind: WorkspaceLibrarySourceKind;
  componentCount: number;
  variantCount: number;
  library: ComponentLibrary;
};

export class WorkspaceLibraryConflictError extends Error {
  constructor(readonly current: WorkspaceLibraryRecord) {
    super("工作区组件库已变更，请刷新后重试");
    this.name = "WorkspaceLibraryConflictError";
  }
}

export type WorkspaceScopeFence = {
  fileKey: string;
  projectId: string | null;
  fileEpoch: number;
  projectEpoch: number;
  expectedDocId?: string;
  expectedDocumentEpoch?: number;
  expectedLifetimeToken?: string;
};
export type WorkspaceAiGuideUpdateResult =
  | { status: "updated"; record: WorkspaceLibraryRecord }
  | { status: "not-found" }
  | { status: "conflict"; currentRevision: number }
  | { status: "error"; message: string };

export type Subscription = { id: string; url: string; name: string };
export interface LibraryPort {
  getEnabledBuiltinLibraries(
    docId: string,
    installedLibraryIds?: Iterable<string>,
    defaultIds?: readonly string[],
  ): string[];
  setEnabledBuiltinLibraries(docId: string, ids: readonly string[]): string[];
  readWorkspaceScopeFence(
    fileKey: string,
    projectId?: string | null,
    expectedDocId?: string,
    expectedDocumentEpoch?: number,
  ): Promise<WorkspaceScopeFence>;
  listWorkspaceLibraries(): Promise<WorkspaceLibraryRecord[]>;
  getWorkspaceLibraryRecord(id: string): Promise<WorkspaceLibraryRecord | null>;
  hasAppliedCatalogCommit(commitId: string): Promise<boolean>;
  acknowledgeCatalogCommit(commitId: string): Promise<void>;
  saveWorkspaceLibraryDurable(
    input: ComponentLibrary,
    sourceKind: WorkspaceLibrarySourceKind,
    expected?: {
      revision: number;
      savedAt: string;
    },
  ): Promise<WorkspaceLibraryRecord>;
  saveWorkspaceLibraryIfUnchanged(
    input: ComponentLibrary,
    sourceKind: WorkspaceLibrarySourceKind,
    expected?: Pick<WorkspaceLibraryRecord, "revision" | "savedAt"> | null,
    options?: {
      expectedFence?: WorkspaceScopeFence;
      commitId?: string;
    },
  ): Promise<WorkspaceLibraryRecord>;
  saveWorkspaceLibrary(
    input: ComponentLibrary,
    sourceKind: WorkspaceLibrarySourceKind,
  ): Promise<WorkspaceLibraryRecord>;
  deleteWorkspaceLibrary(id: string): Promise<void>;
  updateWorkspaceLibraryAiGuide(
    id: string,
    expectedRevision: number,
    aiGuide: ComponentLibrary["aiGuide"],
  ): Promise<WorkspaceAiGuideUpdateResult>;
  subscriptions(doc: string): Subscription[];
  saveSubscription(
    doc: string,
    id: string,
    link?: Subscription,
  ): Subscription[];
  fetchLibrary(address: string, signal: AbortSignal): Promise<ComponentLibrary>;
  readLibraryFile(file: File): Promise<ComponentLibrary>;
  downloadLibrary(library: ComponentLibrary, name?: string): void;
  publishLibrary(
    library: ComponentLibrary,
    address: string,
    token: string,
  ): Promise<{ url: string; unchanged: boolean }>;
  lastPublishAddress(): string;
}

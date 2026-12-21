import type { DesignDocument } from "../../domain/document";
import type { ColorProfile } from "../../domain/color-profile";
import type { ProjectSpace } from "../../domain/project-memory";
export interface SaveOptions {
  replacedDocument?: boolean;
  backup?: ReplacementBackup;
}
export interface DocumentRepository {
  load(): Promise<DesignDocument | null>;
  save(document: DesignDocument, options?: SaveOptions): Promise<void>;
  getLifetimeToken?(): string | undefined;
  getDocumentEpoch?(): number | undefined;
  recovery(): Promise<DesignDocument | null>;
  backup(): Promise<unknown>;
}
export interface LocalFileSummary {
  lifetimeToken?: string;
  key: string;
  name: string;
  updatedAt: number;
  pages: number;
}
export type FileSummary = LocalFileSummary;
export interface ReplacementBackup {
  document: DesignDocument;
  stillCurrent: () => boolean;
}

export type QuickStartPreset = "blank" | "mobile" | "desktop" | "ai";

export type OpenFileTab = (target: {
  fileKey: string;
  title: string;
  preset?: QuickStartPreset;
}) => void;

export function homeUrl(): string {
  return "./";
}

export function editorFileUrl(
  fileUrlString: string,
  preset?: QuickStartPreset,
): string {
  // Older workspaces store the original untitled document at the root URL.
  const base = fileUrlString === "./" ? "?editor=1" : fileUrlString;
  if (!preset || preset === "blank") return base;
  const [beforeHash, hash] = base.split(/#(.*)/s);
  const [path, query] = beforeHash.split("?");
  const params = new URLSearchParams(query);
  params.delete("ai");
  params.delete("preset");
  if (preset === "ai") params.set("ai", "1");
  else params.set("preset", preset);
  return (
    path + "?" + params.toString() + (hash === undefined ? "" : "#" + hash)
  );
}

export interface DeletedFile {
  id: string;
  name: string;
  deletedAt: number;
  bytes: number;
  pages: number;
  project: Pick<ProjectSpace, "id" | "name"> | null;
}
type FileGuard = { expectedLifetimeToken?: string };
export interface FilePort {
  exportRecoveryBackup(document: DesignDocument): void;
  repository(key?: string): DocumentRepository & { readonly key: string };
  readNativeDocument(file: Blob): Promise<DesignDocument>;
  readExample(
    example: "aura-showcase" | "mobile-studio" | "forma-mobile",
  ): Promise<DesignDocument>;
  replacementCopy(original: DesignDocument, date?: Date): DesignDocument;
  verifyReplacementAssets(doc: DesignDocument): Promise<void>;
  nativeDocumentBlob(doc: DesignDocument): Blob;
  fileUrl(key: string): string;
  cachedRecentFiles(): FileSummary[];
  recentFiles(): Promise<FileSummary[]>;
  readLocalDocument(
    key: string,
    options?: FileGuard,
  ): Promise<DesignDocument | null>;
  readLocalPreview(key: string): Promise<DesignDocument | null>;
  createLocalFile(doc: DesignDocument): Promise<string>;
  createLocalFileWithKey(
    doc: DesignDocument,
  ): Promise<{ key: string; url: string }>;
  deleteLocalFile(key: string, options?: FileGuard): Promise<void>;
  renameLocalFile(
    key: string,
    name: string,
    options?: FileGuard,
  ): Promise<void>;
  recycleLocalFile(request: {
    file: FileSummary;
    projectId: string | null;
    active?: DesignDocument;
  }): Promise<void>;
  listDeletedFiles(): Promise<DeletedFile[]>;
  permanentlyDeleteFile(id: string): Promise<void>;
  restoreDeletedFile(id: string): Promise<{
    key: string;
    name: string;
    project?: ProjectSpace;
    retained: boolean;
  }>;
  createBrowserFile(
    doc: DesignDocument,
    projectId?: string | null,
  ): Promise<string>;
  newDesignFile(options?: {
    projectId?: string | null;
    preset?: QuickStartPreset;
    name?: string;
  }): Promise<void>;
  newBlankFile(projectId?: string | null): Promise<void>;
  createDocumentTab(
    open: OpenFileTab,
    doc: DesignDocument,
    projectId?: string | null,
    preset?: QuickStartPreset,
  ): Promise<void>;
  createDesignTab(
    open: OpenFileTab,
    preset: QuickStartPreset,
    projectId?: string | null,
  ): Promise<void>;
  preferredProfile(): ColorProfile;
  setPreferredProfile(profile: ColorProfile): void;
  download(name: string, content: string | Blob, type?: string): void;
  downloadFormaFile(doc: DesignDocument, appVersion?: string): string;
  saveFormaDocument(
    doc: DesignDocument,
    options?: { fileKey?: string; saveAs?: boolean; appVersion?: string },
  ): Promise<
    | { saved: true; fileName: string; filePath?: string }
    | { saved: false; canceled: true }
  >;
}

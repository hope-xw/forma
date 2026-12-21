import type { DesignEpisode, ProjectSpace } from "../../domain/project-memory";
export type ProjectInput = Pick<
  ProjectSpace,
  "name" | "description" | "defaultLibraryId"
>;
export type ProjectPatch = Partial<
  Pick<ProjectSpace, "name" | "description">
> & {
  defaultLibraryId?: string | null;
};
export type EpisodePatch = Partial<
  Pick<DesignEpisode, "title" | "pinned" | "summary">
>;
export class ProjectMemoryUnavailableError extends Error {
  readonly code = "PROJECT_MEMORY_UNAVAILABLE" as const;
}
export function isProjectMemoryUnavailableError(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "PROJECT_MEMORY_UNAVAILABLE"
  );
}
export class FileLifetimeMismatchError extends Error {
  readonly code = "FILE_LIFETIME_MISMATCH" as const;
}
export function isFileLifetimeMismatchError(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "FILE_LIFETIME_MISMATCH"
  );
}
export type GetFileProjectOptions = {
  expectedDocumentEpoch?: number;
  requireBoundLifetime?: boolean;
  requireDurable?: boolean;
  expectedLifetimeToken?: string;
  expectedDocId?: string;
};
export type EpisodeMutationGuard = {
  expectedDocumentEpoch?: number;
  expectedIdentityKey?: string;
  expectedScopeId?: string;
  sourceFileKey?: string;
  expectedLifetimeToken?: string;
  requireBoundLifetime?: boolean;
  expectedDocId?: string;
  expectedSnapshotKey?: string;
};
export type EpisodeSaveReceipt = { episode: DesignEpisode; durable: boolean };
export type AssignmentOptions = {
  expectedLifetimeToken?: string;
  migrateDraftEpisodes?: boolean;
  requireDurable?: boolean;
};

export interface MemoryPort {
  subscribeProjectMemory(listener: () => void): () => void;
  isProjectMemoryDurable(): Promise<boolean>;
  listProjectSpaces(): Promise<ProjectSpace[]>;
  createProjectSpace(
    input: ProjectInput,
    options?: { requireDurable?: boolean },
  ): Promise<ProjectSpace>;
  updateProjectSpace(
    id: string,
    patch: ProjectPatch,
    options?: { expectedAssignedFileKey?: string },
  ): Promise<ProjectSpace>;
  deleteProjectSpace(
    id: string,
  ): Promise<{ unassignedFiles: string[]; deletedEpisodes: number }>;
  listFileProjectAssignments(): Promise<Record<string, string>>;
  getFileProjectSpace(
    fileKey: string,
    options?: GetFileProjectOptions,
  ): Promise<ProjectSpace | null>;
  assignFileToProject(
    fileKey: string,
    projectId: string | null,
    options?: AssignmentOptions,
  ): Promise<{ project: ProjectSpace | null; migratedEpisodes: number }>;
  withFileProjectScopeLock<T>(
    fileKey: string,
    task: () => Promise<T>,
    options?: { projectId?: string },
  ): Promise<T>;
  listScopeEpisodes(
    scopeProjectId: string,
    options?: { requireDurable?: boolean },
  ): Promise<DesignEpisode[]>;
  countEpisodesByScope(): Promise<Record<string, number>>;
  saveDesignEpisodeWithReceipt(
    episode: DesignEpisode,
  ): Promise<EpisodeSaveReceipt>;
  updateDesignEpisode(
    id: string,
    patch: EpisodePatch,
    guard?: EpisodeMutationGuard,
  ): Promise<DesignEpisode | null>;
  deleteDesignEpisode(
    id: string,
    guard?: EpisodeMutationGuard,
  ): Promise<boolean>;
}

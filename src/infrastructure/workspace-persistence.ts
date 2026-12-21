import type {
  GetFileProjectOptions,
  AssignmentOptions,
} from "../application/ports/memory";
import type { ProjectSpace } from "../domain/project-memory";
import { createFileRecovery } from "./file-recovery";
import { defaultConnection, MemoryDatabaseConnection } from "./memory-database";
import {
  IndexedDbMemoryRecords,
  type FileMutationCheck,
  type DeletionOptions,
  type Activation,
} from "./project-memory-repository";

// The default file, memory and publication adapters use the same transaction
// queue. Alternate repository instances keep their own connection and journal.
export class IndexedDbProjectMemoryRepository extends IndexedDbMemoryRecords {
  constructor(
    checkFile?: FileMutationCheck,
    connection = new MemoryDatabaseConnection(),
  ) {
    super(checkFile, connection);
  }

  override assignFileToProject(
    fileKey: string,
    projectId: string | null,
    options?: AssignmentOptions,
  ) {
    return this.assignWithGuard(
      this.checkFile ?? fileRecovery.assertFileMemoryWritable,
      fileKey,
      projectId,
      options,
    );
  }
}

export const repository = new IndexedDbProjectMemoryRepository(
  undefined,
  defaultConnection,
);
export function removeFileMemoryState(
  fileKey: string,
  options?: DeletionOptions,
) {
  return repository.removeDeletedFileState(fileKey, options);
}
export function clearFileMemoryTombstone(
  fileKey: string,
  activation?: Activation,
  options?: { requireDurable?: boolean },
) {
  return repository.clearFileTombstone(fileKey, activation, options);
}
export const fileRecovery = createFileRecovery({
  removeFileMemoryState,
  clearFileMemoryTombstone,
});

export const listProjectSpaces = () => repository.listProjects();
export const getFileProjectSpace = (
  fileKey: string,
  options?: GetFileProjectOptions,
): Promise<ProjectSpace | null> => repository.getFileProject(fileKey, options);
export const assignFileToProject = (
  fileKey: string,
  projectId: string | null,
  options?: AssignmentOptions,
): Promise<{ project: ProjectSpace | null; migratedEpisodes: number }> =>
  repository.assignFileToProject(fileKey, projectId, options);

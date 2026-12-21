import type {
  ProjectInput,
  ProjectPatch,
  EpisodePatch,
  EpisodeMutationGuard,
  EpisodeSaveReceipt,
} from "../application/ports/memory";
import type { DesignEpisode, ProjectSpace } from "../domain/project-memory";
import { repository } from "./workspace-persistence";
export {
  listProjectSpaces,
  getFileProjectSpace,
  assignFileToProject,
  IndexedDbProjectMemoryRepository,
  clearFileMemoryTombstone,
  removeFileMemoryState,
} from "./workspace-persistence";
export {
  MemoryProjectMemoryRepository,
  subscribeProjectMemory,
  withFileProjectScopeLock,
  registerLiveFileStateReader,
  type ProjectMemoryRepository,
} from "./project-memory-repository";
export { checkWorkspaceFenceOp } from "./workspace-fences";
export {
  ProjectMemoryUnavailableError,
  FileLifetimeMismatchError,
  type GetFileProjectOptions,
  type EpisodeMutationGuard,
  type EpisodeSaveReceipt,
  type AssignmentOptions,
  isProjectMemoryUnavailableError,
  isFileLifetimeMismatchError,
} from "../application/ports/memory";

export const isProjectMemoryDurable = () => repository.isDurable();
export const createProjectSpace = (
  input: ProjectInput,
  options?: { requireDurable?: boolean },
): Promise<ProjectSpace> => repository.createProject(input, options);
export const updateProjectSpace = (
  id: string,
  patch: ProjectPatch,
  options?: { expectedAssignedFileKey?: string },
): Promise<ProjectSpace> => repository.updateProject(id, patch, options);
export const deleteProjectSpace = (id: string) => repository.deleteProject(id);
export const listFileProjectAssignments = () =>
  repository.listFileAssignments();
export const listScopeEpisodes = (
  scopeProjectId: string,
  options?: { requireDurable?: boolean },
): Promise<DesignEpisode[]> => repository.listEpisodes(scopeProjectId, options);
export const countEpisodesByScope = () => repository.countEpisodesByScope();
export async function saveDesignEpisodeWithReceipt(
  episode: DesignEpisode,
): Promise<EpisodeSaveReceipt> {
  return repository.saveEpisodeWithReceipt(episode);
}
export const saveDesignEpisode = (episode: DesignEpisode) =>
  repository.saveEpisode(episode);
export const updateDesignEpisode = (
  id: string,
  patch: EpisodePatch,
  guard?: EpisodeMutationGuard,
): Promise<DesignEpisode | null> => repository.updateEpisode(id, patch, guard);
export const deleteDesignEpisode = (
  id: string,
  guard?: EpisodeMutationGuard,
): Promise<boolean> => repository.deleteEpisode(id, guard);

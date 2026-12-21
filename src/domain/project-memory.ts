import { z } from "zod";
import { assetTierSchema, isSafeIdentifierKey } from "./library-model";
export const DEFAULT_MEMORY_USER_ID = "local-default";
const id = z.string().min(1).max(128);
const fileKeySchema = z.string().min(1).max(200);
const name = z.string().trim().min(1).max(200);
const timestamp = z.iso.datetime({ offset: true });
const scope = z.union([
  z.string().startsWith("proj:").min(6).max(133),
  z.string().startsWith("file:").min(6).max(205),
]);
export const projectSpaceSchema = z.strictObject({
  id,
  name: z.string().trim().min(1).max(120),
  description: z.string().max(400).optional(),
  defaultLibraryId: id
    .refine(isSafeIdentifierKey, "默认组件库 ID 不能为保留键名")
    .optional(),
  createdAt: timestamp,
  updatedAt: timestamp,
});
export type ProjectSpace = z.infer<typeof projectSpaceSchema>;

export const fileProjectAssignmentSchema = z.strictObject({
  fileKey: fileKeySchema,
  projectId: id,
  updatedAt: timestamp,
});
export type FileProjectAssignment = z.infer<typeof fileProjectAssignmentSchema>;

export const episodeScreenSchema = z.strictObject({
  rootId: id,
  name,
  role: z.enum(["primary", "overlay", "exception", "detail"]),
  width: z.number().nonnegative(),
  height: z.number().nonnegative(),
  nodeCount: z.number().int().positive(),
  componentIds: z.array(id).max(64),
  sampleTexts: z.array(z.string().max(240)).max(6),
});
export type EpisodeScreenSummary = z.infer<typeof episodeScreenSchema>;
export const episodeComponentRefSchema = z.strictObject({
  libraryId: id,
  componentId: id,
  componentName: name,
  assetTier: assetTierSchema.optional(),
  variantId: id.optional(),
  count: z.number().int().positive(),
});
export type EpisodeComponentRef = z.infer<typeof episodeComponentRefSchema>;
export const episodeDecisionSchema = z.strictObject({
  question: z.string().trim().min(1).max(240),
  choice: z.string().trim().min(1).max(400),
});
export type EpisodeDecisionRecord = z.infer<typeof episodeDecisionSchema>;

const episodeFields = {
  id,
  title: z.string().trim().min(1).max(120),
  sourceFileKey: fileKeySchema,
  sourceFileName: name,
  libraryId: id.optional(),
  libraryName: name.optional(),
  prompt: z.string().max(16000),
  summary: z.string().max(2000),
  mode: z.enum(["generate", "edit"]),
  screens: z.array(episodeScreenSchema).max(24),
  componentsUsed: z.array(episodeComponentRefSchema).max(64),
  customModules: z.array(name).max(32),
  decisions: z.array(episodeDecisionSchema).max(16),
  tags: z.array(z.string().trim().min(1).max(64)).max(32),
  createdAt: timestamp,
  pinned: z.boolean().optional(),
};
export const designEpisodeSchema = z.strictObject({
  ...episodeFields,
  scopeProjectId: scope,
  sourceDocId: id,
  sourceLifetimeToken: id.optional(),
  sourceDocumentEpoch: z.number().int().positive().optional(),
  snapshotKey: z.string().min(1).max(160).optional(),
  captureId: id.optional(),
  legacyIdentity: z.string().min(1).max(512).optional(),
  userId: id.default(DEFAULT_MEMORY_USER_ID),
  thumbnailSvg: z.string().max(48_000).optional(),
  updatedAt: timestamp,
});
export type DesignEpisode = z.infer<typeof designEpisodeSchema>;

export const recalledEpisodeSchema = z.strictObject({
  ...episodeFields,
  isCurrentFile: z.boolean(),
  explicitlyMentioned: z.boolean().optional(),
  matchScore: z.number().optional(),
  matchReasons: z.array(z.string().max(160)).max(12).optional(),
});
export type RecalledEpisodePayload = z.infer<typeof recalledEpisodeSchema>;

export interface ResolvedMemoryScope {
  scopeProjectId: string;
  projectSpaceId?: string;
  scopeLabel: string;
  isProjectSpace: boolean;
  fileKey: string;
  libraryId?: string;
  userId: string;
}
export const projectScopeId = (projectId: string) => "proj:" + projectId;
export const fileScopeId = (fileKey: string) => "file:" + fileKey;
export function resolveProjectMemoryScope(input: {
  fileKey: string;
  project?: ProjectSpace | null;
  libraryId?: string;
  userId?: string;
}): ResolvedMemoryScope {
  const { fileKey, project } = input;
  return {
    scopeProjectId: project ? projectScopeId(project.id) : fileScopeId(fileKey),
    projectSpaceId: project?.id,
    scopeLabel: project?.name ?? "未归类草稿（单稿记忆）",
    isProjectSpace: !!project,
    fileKey,
    libraryId: input.libraryId ?? project?.defaultLibraryId,
    userId: input.userId ?? DEFAULT_MEMORY_USER_ID,
  };
}

// Documents have revisions but no wall clock. Unstamped snapshots get a stable
// identity here and their actual archive time on the first repository commit.
export const UNSAVED_EPISODE_TIMESTAMP = "1970-01-01T00:00:00.000Z";

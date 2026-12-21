import { maxPageNodes } from "./document-limits";
import { fontAssets } from "./fonts";
import { designSystemSchema } from "./design-system-schema";
import { designDirectionSchema } from "./design-direction-schema";
import { z } from "zod";
import { imageAssets } from "./image-schema";
import {
  nodeSchema as baseNodeSchema,
  styleSchema as baseStyleSchema,
} from "./node";
import { librarySchema } from "./library-model";
export const nodeStyleSchema = baseStyleSchema.extend({
  textWrap: z.enum(["wrap", "nowrap"]).optional(),
});
export { nodeStyleSchema as styleSchema };
export const nodeSchema = baseNodeSchema.extend({ style: nodeStyleSchema });
export type NodeStyle = z.infer<typeof nodeStyleSchema>;
export type DesignNode = z.infer<typeof nodeSchema>;

const id = z.string().min(1).max(128);
const guidesSchema = z
  .array(z.object({ id, axis: z.enum(["x", "y"]), value: z.number().finite() }))
  .max(1000)
  .refine(
    (list) => new Set(list.map((g) => g.id)).size === list.length,
    "辅助线 ID 重复",
  );
export type Guide = z.infer<typeof guidesSchema>[number];
export const commentReplySchema = z.object({
  id,
  author: z.string().min(1).max(80),
  text: z.string().min(1).max(4000),
  createdAt: z.string().max(64),
});
export const commentSchema = z.object({
  id,
  x: z.number().finite(),
  y: z.number().finite(),
  nodeId: id.optional(),
  author: z.string().min(1).max(80).default("设计师"),
  text: z.string().min(1).max(4000),
  createdAt: z.string().max(64),
  resolved: z.boolean().default(false),
  replies: z.array(commentReplySchema).max(100).default([]),
});
export const commentsSchema = z
  .array(commentSchema)
  .max(500)
  .refine(
    (list) => new Set(list.map((c) => c.id)).size === list.length,
    "评论 ID 重复",
  );
export type CommentReply = z.infer<typeof commentReplySchema>;
export type DesignComment = z.infer<typeof commentSchema>;
const pageBackgroundFields = {
  pageBackground: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  pageBackgroundOpacity: z.number().min(0).max(1).optional(),
  pageBackgroundVisible: z.boolean().optional(),
};
const importIssue = z.object({
  node: z.string().max(4096),
  detail: z.string().max(8192),
  count: z.number().int().positive().optional(),
});
export type ImportIssue = z.infer<typeof importIssue>;
export const importReportSchema = z.object({
  version: z.literal(1),
  format: z.enum(["Sketch", "Figma"]),
  filename: z.string().max(1024),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  sourceNodes: z.number().int().nonnegative(),
  issues: z.array(importIssue).max(500_000),
});
export type ImportReport = z.infer<typeof importReportSchema>;
export const documentSchema = z.object({
  importReport: importReportSchema.optional(),
  schemaVersion: z.literal(1),
  id,
  name: z.string().min(1).max(200),
  revision: z.number().int().nonnegative(),
  colorProfile: z.enum(["srgb", "display-p3"]).optional(),
  exportColorProfile: z.enum(["srgb", "display-p3"]).optional(),
  activePage: id.optional(),
  ...pageBackgroundFields,
  guides: guidesSchema.optional(),
  comments: commentsSchema.optional(),
  pages: z
    .array(
      z.object({
        id,
        name: z.string().trim().min(1).max(120),
        ...pageBackgroundFields,
        guides: guidesSchema.optional(),
        comments: commentsSchema.optional(),
        nodes: z.array(nodeSchema).max(maxPageNodes).optional(),
      }),
    )
    .min(1)
    .max(100)
    .optional(),
  nodes: z.array(nodeSchema).max(maxPageNodes),
  images: imageAssets.optional(),
  fonts: fontAssets.optional(),
  designSystem: designSystemSchema.optional(),
  designDirection: designDirectionSchema.optional(),
  libraries: z.record(id, librarySchema).optional(),
  tokens: z.record(
    id,
    z.object({
      name: z.string(),
      value: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    }),
  ),
});
export type DesignDocument = z.infer<typeof documentSchema>;
export type PageRecord = NonNullable<DesignDocument["pages"]>[number];

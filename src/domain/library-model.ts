import { fontAssets } from "./fonts";
import { z } from "zod";
import { designSystemSchema } from "./design-system-schema";
import { nodeSchema } from "./node";
import { imageAssets } from "./image-schema";

export const OFFICIAL_BUILTIN_LIBRARY_IDS: ReadonlySet<string> = new Set([
  "forma-mobile-v1",
  "forma-material3-v1",
  "forma-antd5-v1",
  "forma-shadcn-v1",
]);

export function isSafeIdentifierKey(value: string) {
  return !["__proto__", "constructor", "prototype"].includes(value);
}
export function migratedLibraryId(id: string) {
  return isSafeIdentifierKey(id) ? id : "legacy-lib-" + id;
}

const id = z.string().min(1).max(128);
export const assetTierSchema = z.enum(["page", "block", "component"]);
export type AssetTier = z.infer<typeof assetTierSchema>;

export const componentAiHintsSchema = z.object({
  whenToUse: z.string().max(500).optional(),
  avoidWhen: z.string().max(500).optional(),
  tags: z.array(z.string().max(40)).max(16).optional(),
  maxTextChars: z.number().int().positive().max(2000).optional(),
  slotsNote: z.string().max(500).optional(),
});
export type ComponentAiHints = z.infer<typeof componentAiHintsSchema>;

export const libraryAiGuideSchema = z.object({
  summary: z.string().max(1000).optional(),
  platform: z.string().max(80).optional(),
  visualPrinciples: z.array(z.string().max(240)).max(20).optional(),
  compositionRules: z.array(z.string().max(240)).max(20).optional(),
  exceptionPatterns: z.array(z.string().max(240)).max(20).optional(),
  playbookMarkdown: z.string().max(64_000).optional(),
  generatedAt: z.string().max(64).optional(),
  revision: z.number().int().nonnegative().optional(),
});
export type LibraryAiGuide = z.infer<typeof libraryAiGuideSchema>;

export const codeConnectPropSchema = z.object({
  propName: z.string().min(1).max(120),
  kind: z.enum(["variant", "text", "visible", "boolean", "enum", "slot"]),
  values: z.array(z.string().max(120)).max(64).optional(),
  defaultValue: z.union([z.string().max(400), z.boolean()]).optional(),
});
export const codeConnectSchema = z.object({
  framework: z.literal("react").default("react"),
  sourcePath: z.string().min(1).max(512),
  importPath: z.string().min(1).max(512),
  exportName: z.string().min(1).max(120),
  storyTitle: z.string().max(200).optional(),
  propsMap: z
    .record(z.string().min(1).max(120), codeConnectPropSchema)
    .default({}),
  variantBindings: z
    .record(
      z.string().min(1).max(120),
      z.record(
        z.string().max(120),
        z.union([z.string().max(400), z.boolean()]),
      ),
    )
    .optional(),
  snippetTemplate: z.string().max(4000).optional(),
  syncedAt: z.string().max(64).optional(),
  sourceHash: z.string().max(128).optional(),
});
export type CodeConnectSpec = z.infer<typeof codeConnectSchema>;
export type CodeConnectPropSpec = z.infer<typeof codeConnectPropSchema>;

export const exposedProperty = z.object({
  id,
  name: z.string().trim().min(1).max(100),
  previousNames: z.array(z.string().trim().min(1).max(100)).max(100).optional(),
  kind: z.enum(["text", "visible", "swap"]),
  target: id,
});
export type ExposedProperty = z.infer<typeof exposedProperty>;
export const librarySchema = z.object({
  format: z.literal("forma/library"),
  version: z.literal(1),
  id: id.refine(isSafeIdentifierKey, {
    error: (issue) => "组件库 ID 不能为保留键名 " + String(issue.input),
  }),
  name: z.string().min(1).max(200),
  description: z.string().max(2000),
  revision: z.number().int().nonnegative(),
  images: imageAssets.optional(),
  fonts: fontAssets.optional(),
  designSystem: designSystemSchema.optional(),
  aiGuide: libraryAiGuideSchema.optional(),
  source: z.object({
    name: z.string().max(200),
    url: z.url().optional(),
    license: z.string().max(2000),
  }),
  components: z
    .array(
      z.object({
        id,
        name: z.string().min(1).max(200),
        category: z.string().min(1).max(200),
        codeConnect: codeConnectSchema.optional(),
        assetTier: assetTierSchema.optional(),
        aiHints: componentAiHintsSchema.optional(),
        exposed: z.array(exposedProperty).max(100).optional(),
        master: z.object({ documentId: id, nodeId: id }).optional(),
        description: z.string().max(2000),
        variants: z
          .array(
            z.object({
              id,
              name: z.string().min(1).max(200),
              masterNodeId: id.optional(),
              properties: z.record(id, z.string().max(200)),
              nodes: z.array(nodeSchema).min(1).max(1000),
            }),
          )
          .min(1)
          .max(200),
      }),
    )
    .min(1)
    .max(4096),
});
export type ComponentLibrary = z.infer<typeof librarySchema>;
export type LibraryComponent = ComponentLibrary["components"][number];
export type ComponentVariant = LibraryComponent["variants"][number];

import { z } from "zod";
import { componentRef } from "./node";
import { fontAsset, fontId } from "./fonts";
import { designDirectionSchema } from "./design-direction-schema";
import { designSystemSchema } from "./design-system-schema";
import { variableProperties } from "./variable-properties";
import { documentSchema, nodeSchema, styleSchema } from "./document-schema";
import { librarySchema, exposedProperty } from "./library-model";
import { imageId, imageSchema } from "./image-schema";

const id = z.string().min(1).max(128);
const axisName = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine((name) => !["__proto__", "constructor", "prototype"].includes(name));
const valueName = z.string().trim().min(1).max(200);
export const variantOperations = [
  z.object({
    type: z.literal("addComponentVariant"),
    id,
    newId: id,
    variantId: id,
    axis: axisName,
    value: valueName,
    defaultValue: valueName.optional(),
  }),
  z.object({
    type: z.literal("editVariantProperty"),
    id,
    axis: axisName,
    newAxis: axisName,
    value: valueName,
  }),
  z.object({ type: z.literal("unlinkComponentVariant"), id }),
  z.object({ type: z.literal("arrangeComponentSet"), id }),
  z.object({ type: z.literal("includeSetDrawing"), id, setId: id }),
  z.object({
    type: z.literal("createVariantSet"),
    canvas: z.literal(true).optional(),
    libraryId: id,
    name: valueName,
    axis: axisName,
    members: z
      .array(z.object({ id, value: valueName, variantId: id }))
      .min(2)
      .max(200),
  }),
] as const;
export type VariantChange = z.infer<(typeof variantOperations)[number]>;
const nodePatchSchema = nodeSchema
  .pick({
    name: true,
    text: true,
    textRuns: true,
    hidden: true,
    locked: true,
    devStatus: true,
    exportSettings: true,
    annotations: true,
    fillToken: true,
    instance: true,
    templateKey: true,
    vector: true,
    control: true,
    interaction: true,
    interactions: true,
    image: true,
    sourceTextShape: true,
    sourceTextLayout: true,
    booleanOperation: true,
    operandOperation: true,
    compoundWindingRule: true,
    maskSourceId: true,
    maskType: true,
    siblingMask: true,
    variableBindings: true,
    variableModes: true,
    styleBindings: true,
    styleOverrides: true,
    instanceOverrides: true,
  })
  .partial();
const stylePatchSchema = styleSchema.partial();
const operationSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("setGuides"),
    guides: documentSchema.shape.guides.unwrap(),
  }),
  z.object({ type: z.literal("putFont"), id: fontId, font: fontAsset }),
  z.object({
    type: z.literal("convertToVector"),
    id: z.string(),
    vector: nodeSchema.shape.vector.unwrap(),
    patch: nodePatchSchema.optional(),
    style: stylePatchSchema.optional(),
  }),
  z.object({ type: z.literal("flattenBoolean"), id: z.string() }),
  z.object({ type: z.literal("putImage"), id: imageId, image: imageSchema }),
  z.object({
    type: z.literal("bindVariable"),
    id: z.string(),
    property: z.enum(variableProperties),
    variableId: z.string().optional(),
  }),
  z.object({
    type: z.literal("applyStyle"),
    slot: z.enum(["paint", "stroke", "text", "grid", "effect"]).optional(),
    id: z.string(),
    styleId: z.string(),
  }),
  z.object({ type: z.literal("setDesignSystem"), system: designSystemSchema }),
  z.object({
    type: z.literal("setDesignDirection"),
    direction: designDirectionSchema.nullable(),
  }),
  z.object({
    type: z.literal("switchInstance"),
    id: z.string(),
    variantId: z.string(),
    reset: z.boolean().optional(),
  }),
  ...variantOperations,
  z.object({
    type: z.literal("setComponentProperties"),
    id: z.string(),
    libraryId: z.string(),
    componentId: z.string(),
    properties: z.array(exposedProperty).max(100),
  }),
  z.object({
    type: z.literal("setInstanceSlot"),
    id: z.string(),
    property: z.string(),
    value: componentRef.optional(),
  }),
  z.object({
    type: z.literal("swapInstance"),
    id: z.string(),
    libraryId: z.string(),
    componentId: z.string(),
    variantId: z.string(),
  }),
  z.object({ type: z.literal("detachInstance"), id: z.string() }),
  z.object({
    type: z.literal("insertComponent"),
    libraryId: z.string(),
    componentId: z.string(),
    variantId: z.string(),
    parentId: z.string().nullable(),
    position: z.object({ x: z.number().finite(), y: z.number().finite() }),
  }),
  z.object({
    type: z.literal("updateLibrary"),
    library: librarySchema,
    componentIds: z.array(z.string()).max(1000).optional(),
    decisions: z.record(z.string(), z.enum(["local", "incoming"])).optional(),
    expectedRevision: z.number().int().nonnegative(),
  }),
  z.object({ type: z.literal("putLibrary"), library: librarySchema }),
  z.object({
    type: z.literal("removeLibrary"),
    libraryId: z.string().min(1).max(128),
  }),
  z.object({ type: z.literal("create"), node: nodeSchema }),
  z.object({
    type: z.literal("update"),
    id: z.string(),
    patch: nodePatchSchema,
    style: stylePatchSchema.optional(),
  }),
  z.object({ type: z.literal("remove"), id: z.string() }),
  z.object({
    type: z.literal("move"),
    id: z.string(),
    parentId: z.string().nullable(),
    index: z.number().int().nonnegative().optional(),
  }),
  z.object({
    type: z.literal("reorder"),
    id: z.string(),
    index: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal("putToken"),
    id: z.string().min(1).max(128),
    token: z.object({
      name: z.string(),
      value: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    }),
  }),
]);
export const transactionSchema = z.object({
  baseRevision: z.number().int().nonnegative(),
  operations: z.array(operationSchema).min(1).max(20000),
});
// The provider consumes transactionSchema for selection-scoped proposals. Page
// metadata edits use the editor transaction schema so they cannot escape a selection.
const backgroundOperation = z.object({
  type: z.literal("setPageBackground"),
  color: documentSchema.shape.pageBackground,
  opacity: documentSchema.shape.pageBackgroundOpacity,
  visible: documentSchema.shape.pageBackgroundVisible,
});
const commentsOperation = z.object({
  type: z.literal("setComments"),
  comments: documentSchema.shape.comments.unwrap(),
});
const documentOperationSchema = z.discriminatedUnion("type", [
  ...operationSchema.options,
  backgroundOperation,
  commentsOperation,
]);
export const documentTransactionSchema = transactionSchema.extend({
  operations: z.array(documentOperationSchema).min(1).max(20000),
});
export type Operation = z.infer<typeof documentOperationSchema>;

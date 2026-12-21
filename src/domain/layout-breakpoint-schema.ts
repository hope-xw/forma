import { z } from "zod";
const spacing = z.number().min(0).max(1000);
const rule = z.object({
  maxWidth: z.number().int().min(1).max(10000),
  columns: z.number().int().min(1).max(64).optional(),
  gap: spacing.optional(),
  rowGap: spacing.optional(),
  padding: spacing.optional(),
  radius: spacing.optional(),
  opacity: z.number().min(0).max(1).optional(),
  fill: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});
export type LayoutRule = z.infer<typeof rule>;
export const layoutBreakpoints = z
  .array(rule)
  .max(9)
  .refine(
    (rules) => new Set(rules.map((r) => r.maxWidth)).size === rules.length,
    "每个断点须使用不同的最大宽度",
  );

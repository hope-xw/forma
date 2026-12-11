import { z } from "zod";

const id = z.string().min(1).max(256);
const title = z.string().trim().min(1).max(120);
const screen = z.strictObject({
  key: id,
  title,
  width: z.number().min(120).max(4096),
  height: z.number().min(120).max(12000),
  role: z.enum(["primary", "detail", "overlay", "exception"]),
});
export const designPlanInputSchema = z.strictObject({
  summary: z.string().min(1).max(4000),
  deliverables: z
    .array(z.enum(["react_project", "editable_design"]))
    .max(2)
    .optional(),
  screens: z.array(screen).min(1).max(32),
  flows: z
    .array(
      z.strictObject({
        from: id,
        to: id,
        trigger: title,
        sourceLabel: title.optional(),
      }),
    )
    .max(128),
});
export const resumeDesignPlanSchema = designPlanInputSchema.extend({
  screens: z
    .array(
      screen.extend({
        status: z.enum(["pending", "in_progress", "qa_failed", "done"]),
        artboardId: id.optional(),
        sectionsBuilt: z.number().int().nonnegative(),
        repairRounds: z.number().int().nonnegative(),
        qaPass: z.boolean().optional(),
        visualReview: z.enum(["passed", "failed", "skipped"]).optional(),
        qaScore: z.number().optional(),
      }),
    )
    .min(1)
    .max(32),
  updatedAt: z.string().max(64),
});

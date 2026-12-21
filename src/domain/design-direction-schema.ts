import { z } from "zod";
export const styleTokensSchema = z.object({
  density: z.number().min(0.5).max(2).default(1),
  radiusScale: z.number().min(0).max(2.5).default(1),
  saturation: z.number().min(0.2).max(1.8).default(1),
  primaryHueShift: z.number().min(-180).max(180).default(0),
  fontMood: z
    .enum(["modern", "editorial", "mono", "playful"])
    .default("modern"),
});

export const designDirectionSchema = z.object({
  markdown: z.string().max(32_000),
  presetId: z.string().max(64).optional(),
  styleTokens: styleTokensSchema.optional(),
  updatedAt: z.string().max(64).optional(),
});

export type StyleTokenSliders = z.infer<typeof styleTokensSchema>;
export type FontMood = StyleTokenSliders["fontMood"];
export type DesignDirectionSpec = z.infer<typeof designDirectionSchema>;

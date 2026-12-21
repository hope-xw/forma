import { z } from "zod";
const id = z.string().min(1).max(128);
const value = z.union([
  z.string().max(10000),
  z.number().finite(),
  z.boolean(),
]);
export const transitionSchema = z.object({
  type: z.enum([
    "instant",
    "dissolve",
    "move-in",
    "push",
    "slide-in",
    "smart-animate",
  ]),
  direction: z.enum(["left", "right", "top", "bottom"]).optional(),
  duration: z.number().nonnegative().finite().optional(),
  easing: z.enum(["linear", "ease-out", "ease-in-out"]).optional(),
});
export const actionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("navigate"),
    transition: transitionSchema.optional(),
    target: id,
    resetScroll: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("overlay"),
    transition: transitionSchema.optional(),
    target: id,
    position: z.enum(["center", "bottom"]),
  }),
  z.object({
    kind: z.literal("openLink"),
    url: z.url({ protocol: /^https?$/ }).regex(/^https?:\/\//i),
  }),
  z.object({ kind: z.literal("back") }),
  z.object({ kind: z.literal("close") }),
  z.object({ kind: z.literal("reset") }),
  z.object({ kind: z.literal("scrollTo"), target: id }),
  z.object({ kind: z.literal("control"), target: id, value }),
  z.object({ kind: z.literal("set"), variable: id, value }),
  z.object({ kind: z.literal("input"), variable: id }),
  z.object({ kind: z.literal("toggle"), variable: id }),
]);
const sequence = z.array(actionSchema).max(64);
export const maxComponentStates = 16;
const variantRef = z.object({
  libraryId: id.refine((key) => !Object.hasOwn(Object.prototype, key)),
  componentId: id,
  variantId: id,
});
export const interactionSchema = z.object({
  requiresOnline: z.literal(true).optional(),
  trigger: z.enum(["click", "hover", "delay"]).optional(),
  delayMs: z.number().int().min(0).max(2147483647).optional(),
  flow: z.string().trim().min(1).max(100).optional(),
  scroll: z.enum(["vertical", "horizontal", "both"]).optional(),
  // Component state is local to this occurrence, independent of page navigation.
  variantChange: z
    .object({
      trigger: z.enum(["hover", "click"]),
      from: variantRef,
      to: variantRef,
      motion: z
        .object({
          easing: z.literal("spring-preset-one"),
          durationMs: z.number().finite().min(1).max(10000),
        })
        .optional(),
      disabled: z.literal(true).optional(),
    })
    .optional(),
  condition: z
    .object({
      variable: id,
      operator: z.enum(["equals", "different", "greater", "less"]),
      value,
    })
    .optional(),
  actions: sequence.optional(),
  otherwise: sequence.optional(),
});
export type Interaction = z.infer<typeof interactionSchema>;
export type PrototypeAction = z.infer<typeof actionSchema>;

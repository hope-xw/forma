import { z } from "zod";

export const pluginPrefixLimit = 16;
const plainText = (text: string) =>
  /[^\s\p{Cf}]/u.test(text) &&
  !/[<>\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}]/u.test(text);

export function pluginPrefixReason(prefix: string): string | undefined {
  if (
    typeof prefix !== "string" ||
    !prefix ||
    prefix.length > pluginPrefixLimit ||
    !plainText(prefix) ||
    /[/\\]/.test(prefix)
  )
    return "请输入 1–16 个字符的前缀，不能全为空白或包含路径分隔符、尖括号、控制符。";
}

const label = z.string().max(64).refine(plainText);
const identifier = (max: number) =>
  z
    .string()
    .max(max)
    .regex(/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/)
    .refine(
      (id) =>
        !id
          .split(".")
          .some(
            (part) =>
              part === "prototype" || Object.hasOwn(Object.prototype, part),
          ),
    );
const threshold = z.number().int().min(1).max(4096);
const common = { id: identifier(32), label };
const readName = z.literal("selection.name.read");
const proposeName = z.literal("selection.name.propose");

// The rule determines the exact permission set for this command, independently
// of every other command in the package.
export const pluginCommandSchema = z.union([
  z.strictObject({
    ...common,
    requires: z.tuple([z.literal("selection.size.read")]),
    rule: z.strictObject({
      kind: z.literal("minSize"),
      width: threshold,
      height: threshold,
    }),
  }),
  z.strictObject({
    ...common,
    requires: z.union([
      z.tuple([readName, proposeName]),
      z.tuple([proposeName, readName]),
    ]),
    rule: z.strictObject({
      kind: z.literal("prefixName"),
      defaultPrefix: z.string().refine((s) => !pluginPrefixReason(s)),
    }),
  }),
]);

export const pluginManifestSchema = z.strictObject({
  api: z.literal(1),
  id: identifier(48),
  version: z.string().regex(/^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/),
  name: label,
  author: label,
  commands: z
    .array(pluginCommandSchema)
    .min(1)
    .max(16)
    .refine(
      (commands) => new Set(commands.map((c) => c.id)).size === commands.length,
    ),
});
export type PluginManifest = z.infer<typeof pluginManifestSchema>;
export type PluginCommand = z.infer<typeof pluginCommandSchema>;

// A handle is a fresh symbol for one explicit selection in one call. The
// interpreter is synchronous and has no lookup service for the source nodes.
type SizeInput = { handle: symbol; width: number; height: number };
type NameInput = { handle: symbol; name: string };

export function checkMinimumSize(
  rule: Extract<PluginCommand["rule"], { kind: "minSize" }>,
  input: SizeInput[],
) {
  return input.flatMap(({ handle, width, height }) => {
    const tooNarrow = width < rule.width,
      tooShort = height < rule.height;
    return tooNarrow || tooShort
      ? [{ handle, width, height, tooNarrow, tooShort }]
      : [];
  });
}

export function prefixLayerNames(prefix: string, input: NameInput[]) {
  return input.flatMap(({ handle, name }) =>
    name.startsWith(prefix) ? [] : [{ handle, name: prefix + name }],
  );
}

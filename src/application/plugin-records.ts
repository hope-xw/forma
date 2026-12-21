import { z } from "zod";
import {
  pluginManifestSchema,
  type PluginManifest,
} from "../domain/plugin-rules";
import { stableHash } from "../domain/stable-hash";

export const pluginFileByteLimit = 64 * 1024;
const recordSchema = z.strictObject({
  manifest: pluginManifestSchema,
  digest: z.string(),
  builtin: z.boolean(),
  enabled: z.boolean(),
});
export type PluginRecord = z.infer<typeof recordSchema>;

// An identity for the parsed settings, not proof of who authored the file.
function record(manifest: PluginManifest, builtin: boolean): PluginRecord {
  return {
    manifest,
    digest: stableHash(JSON.stringify(manifest)),
    enabled: true,
    builtin,
  };
}
export const builtinPlugin = record(
  pluginManifestSchema.parse({
    api: 1,
    id: "forma.selection",
    version: "1.0.0",
    name: "选区工具",
    author: "Forma",
    commands: [
      {
        id: "size",
        label: "检查控件尺寸",
        requires: ["selection.size.read"],
        rule: { kind: "minSize", width: 44, height: 44 },
      },
      {
        id: "prefix",
        label: "批量添加名称前缀",
        requires: ["selection.name.read", "selection.name.propose"],
        rule: { kind: "prefixName", defaultPrefix: "控件 · " },
      },
    ],
  }),
  true,
);
function reserved(id: string) {
  return id === "forma" || id.startsWith("forma.");
}

// JSON.parse keeps the last occurrence of a key. After checking the grammar,
// inspect key tokens as decoded strings so even escaped duplicates are rejected.
function rejectDuplicateKeys(source: string) {
  const stack: Set<string>[] = [];
  for (const [token] of source.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}]/g)) {
    if (token === "{") stack.push(new Set());
    else if (token === "}") stack.pop();
    else if (token.endsWith(":")) {
      const key: string = JSON.parse(token.slice(0, -1));
      const fields = stack.at(-1)!;
      if (
        fields.has(key) ||
        key === "prototype" ||
        Object.hasOwn(Object.prototype, key)
      )
        throw Error("插件含有重复或保留字段。");
      fields.add(key);
    }
  }
}

export function parsePluginFile(bytes: Uint8Array): PluginRecord {
  if (bytes.byteLength > pluginFileByteLimit)
    throw Error("插件文件不能超过 64 KiB。");
  let source: string, value: unknown;
  try {
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    value = JSON.parse(source);
  } catch {
    throw Error("请选择 UTF-8 编码的 JSON 规则文件。");
  }
  rejectDuplicateKeys(source);
  if (
    value &&
    typeof value === "object" &&
    "commands" in value &&
    Array.isArray(value.commands) &&
    value.commands.length > 16
  )
    throw Error("一个插件最多包含 16 条命令。");
  const parsed = pluginManifestSchema.safeParse(value);
  if (!parsed.success)
    throw Error(
      "无效的插件清单。请检查 API 版本、标识、命令、参数和权限声明。",
    );
  if (reserved(parsed.data.id)) throw Error("forma 是内置插件保留的标识。");
  return record(parsed.data, false);
}

/** Revalidate local settings. Stored data can disable the built-in but can
 * never supply its commands or turn a local manifest into a built-in. */
export function restorePluginRecords(value: unknown): PluginRecord[] {
  const records: PluginRecord[] = [];
  let enabled = true;
  const seen = new Set<string>();
  if (!Array.isArray(value)) throw Error("插件列表格式无效。");
  for (const entry of value) {
    const parsed = recordSchema.safeParse(entry);
    if (!parsed.success) throw Error("本机插件记录无效。");
    const item = parsed.data,
      id = item.manifest.id;
    if (seen.has(id)) throw Error("本机插件标识重复。");
    seen.add(id);
    if (item.builtin) {
      if (
        id !== builtinPlugin.manifest.id ||
        item.digest !== builtinPlugin.digest ||
        JSON.stringify(item.manifest) !== JSON.stringify(builtinPlugin.manifest)
      )
        throw Error("内置插件记录无效。");
      enabled = item.enabled;
    } else {
      if (reserved(id) || item.digest !== record(item.manifest, false).digest)
        throw Error("本机插件内容与授权记录不符。");
      records.push(item);
    }
  }
  return [{ ...builtinPlugin, enabled }, ...records];
}

export function assertPluginUpgrade(
  previous: PluginRecord | undefined,
  incoming: PluginRecord,
) {
  if (incoming.builtin || reserved(incoming.manifest.id))
    throw Error("不能替换内置插件。");
  if (!previous) return;
  if (previous.builtin || previous.manifest.id !== incoming.manifest.id)
    throw Error("插件标识不匹配。");
  const old = previous.manifest.version.split(".").map(Number);
  for (const [index, part] of incoming.manifest.version.split(".").entries()) {
    if (Number(part) > old[index]) return;
    if (Number(part) < old[index]) break;
  }
  throw Error("同一插件已安装，请选择版本号更高的规则文件。");
}

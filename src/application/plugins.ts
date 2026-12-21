import { localMasters } from "../domain/component-masters";
import {
  nodeSchema,
  type DesignDocument,
  type DesignNode,
} from "../domain/document";
import type { Operation } from "../domain/commands";
import { layoutBounds } from "../domain/geometry";
import { ancestors } from "../domain/tree";
import { findLayer } from "../domain/scene-index";
import {
  pluginCommandSchema,
  pluginPrefixReason,
  prefixLayerNames,
  checkMinimumSize,
  type PluginCommand,
} from "../domain/plugin-rules";
import { collectExportTargets } from "./export-targets";

export {
  type PluginManifest,
  type PluginCommand,
  pluginPrefixLimit,
  pluginPrefixReason,
} from "../domain/plugin-rules";
export {
  type PluginRecord,
  builtinPlugin,
  parsePluginFile,
  restorePluginRecords,
  assertPluginUpgrade,
  pluginFileByteLimit,
} from "./plugin-records";

export const pluginSelectionLimit = 500;

export function pluginSelectionReason(
  doc: DesignDocument,
  selection: readonly string[],
  kind: PluginCommand["rule"]["kind"],
): string | undefined {
  if (!selection.length) return "请先选择图层。";
  if (selection.length > pluginSelectionLimit)
    return "一次最多处理 500 个图层，请缩小选区。";
  const invalid = "选区已变化，请重新选择图层。";
  if (new Set(selection).size !== selection.length) return invalid;
  const masters =
    kind === "prefixName"
      ? new Set(localMasters(doc).map((master) => master.nodeId))
      : null;
  for (const id of selection) {
    const node = findLayer(doc, id);
    if (!node) return invalid;
    if (!masters) continue;
    for (const layer of [node, ...ancestors(doc, id)]) {
      if (layer.locked) return "选区中有已锁定的图层或父级。";
      if (layer.componentSet || layer.instance || masters.has(layer.id))
        return "不能批量修改主组件、组件集、实例及其内部图层的名称。";
    }
  }
}

function selectionHandles(
  doc: DesignDocument,
  selection: readonly string[],
  kind: PluginCommand["rule"]["kind"],
) {
  const reason = pluginSelectionReason(doc, selection, kind);
  if (reason) throw Error(reason);
  return new Map(selection.map((id) => [Symbol(), findLayer(doc, id)!]));
}

/** Resolve once, in the host, without exposing a way to request more data. */
export function consumePluginHandle(
  handles: Map<symbol, DesignNode>,
  handle: symbol,
) {
  const node = handles.get(handle);
  if (!node) throw Error("插件返回了无效或重复的图层引用。");
  handles.delete(handle);
  return node;
}

export function runSizeCheck(
  doc: DesignDocument,
  selection: readonly string[],
  command: PluginCommand,
) {
  const parsed = pluginCommandSchema.safeParse(command);
  if (!parsed.success || parsed.data.rule.kind !== "minSize")
    throw Error("当前命令无权检查尺寸。");
  const handles = selectionHandles(doc, selection, "minSize");
  const bounds = layoutBounds(doc);
  const input = Array.from(handles, ([handle, node]) => {
    const box = bounds.get(node.id);
    if (!box) throw Error("选区已变化，无法读取图层尺寸。");
    return { handle, width: box.width, height: box.height };
  });
  return checkMinimumSize(parsed.data.rule, input).map(
    ({ handle, ...result }) => {
      const { id, name } = consumePluginHandle(handles, handle);
      return { id, name, ...result };
    },
  );
}

type PathChange = { before: string; after: string };
type NameChange = {
  id: string;
  before: string;
  after: string;
  paths: PathChange[];
};
export type PluginRename = {
  changes: NameChange[];
  operations: Operation[];
  validateResult: (before: DesignDocument, after: DesignDocument) => void;
};

function exportImpact(
  before: DesignDocument,
  after: DesignDocument,
  changes: Map<string, NameChange>,
) {
  const old = collectExportTargets(before),
    next = collectExportTargets(after);
  // Layer order and exportSettings are immutable in a rename, so the pair's
  // index identifies the same setting, including identical repeated settings.
  if (old.length !== next.length) throw Error("导出范围已变化，请重新预览。");
  for (const [index, target] of next.entries()) {
    const from = old[index];
    if (
      from.nodeId !== target.nodeId ||
      from.format !== target.format ||
      from.scale !== target.scale ||
      from.suffix !== target.suffix
    )
      throw Error("导出设置已变化，请重新预览。");
    if (from.path === target.path) continue;
    const change = changes.get(target.nodeId);
    if (!change) throw Error("改名会改变其他图层的导出路径，请换一个前缀。");
    change.paths.push({ before: from.path, after: target.path });
  }
}

// Ignore object insertion order and absent optional fields, as in serialized
// Forma files. Do not stringify the entire file and its embedded media.
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => sameValue(v, b[i]))
    );
  for (const key of Object.keys(a)) {
    if (
      !sameValue(
        Reflect.get(a, key),
        Object.hasOwn(b, key) ? Reflect.get(b, key) : undefined,
      )
    )
      return false;
  }
  for (const key of Object.keys(b)) {
    if (!Object.hasOwn(a, key) && Reflect.get(b, key) !== undefined)
      return false;
  }
  return true;
}

export function preparePluginRename(
  doc: DesignDocument,
  selection: readonly string[],
  command: PluginCommand,
  prefix: string,
): PluginRename {
  const parsed = pluginCommandSchema.safeParse(command);
  if (!parsed.success || parsed.data.rule.kind !== "prefixName")
    throw Error("当前命令无权提议改名。");
  const reason = pluginPrefixReason(prefix);
  if (reason) throw Error(reason);
  const handles = selectionHandles(doc, selection, "prefixName");
  const input = Array.from(handles, ([handle, node]) => ({
    handle,
    name: node.name,
  }));
  const edits = new Map<string, NameChange>();
  const operations: Operation[] = [];
  for (const { handle, name } of prefixLayerNames(prefix, input)) {
    const node = consumePluginHandle(handles, handle);
    if (!nodeSchema.shape.name.safeParse(name).success)
      throw Error("改名后的图层名称过长，请缩短前缀。");
    edits.set(node.id, {
      id: node.id,
      before: node.name,
      after: name,
      paths: [],
    });
    operations.push({ type: "update", id: node.id, patch: { name } });
  }
  // Project only the promised names for the preview. The actual shared
  // transaction may also propagate layout and master changes. Compare its
  // complete result to this independent projection before recording history.
  const expected: DesignDocument = {
    ...doc,
    revision: doc.revision + 1,
    nodes: doc.nodes.map((node) => {
      const edit = edits.get(node.id);
      return edit ? { ...node, name: edit.after } : node;
    }),
  };
  if (edits.size) exportImpact(doc, expected, edits);
  let consumed = false;
  return {
    changes: [...edits.values()],
    operations,
    validateResult(before, after) {
      if (consumed) throw Error("改名预览已失效，请重新运行插件。");
      consumed = true;
      if (
        !edits.size ||
        before !== doc ||
        before.revision + 1 !== expected.revision
      )
        throw Error("改名预览已失效，请重新运行插件。");
      if (!sameValue(expected, after))
        throw Error("修改超出预览范围，已取消本次改名。");
    },
  };
}

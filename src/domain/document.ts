import {
  assetByteLength,
  maxDocumentAssetBytes,
  maxAssetBytes,
} from "./asset-bytes";
import { materializeSlots } from "./component-slots";
import { validateDesignSystem } from "./design-system";
import { createNode as createBaseNode, validateLayerGeometry } from "./node";
import { validateLibrary } from "./library-schema";
import {
  documentSchema,
  type DesignDocument,
  type DesignNode,
} from "./document-schema";
export * from "./document-schema";
export {
  layoutGuideSchema,
  exportSettingSchema,
  annotationSchema,
  defaultStyle,
} from "./node";
export type { LayoutGuide, ExportSetting, Annotation } from "./node";
export function createNode(
  type: DesignNode["type"],
  parentId: string | null = null,
): DesignNode {
  const node = createBaseNode(type, parentId);
  // A new button uses the renderer's historical 8px inset until edited.
  if (type === "button") node.style.padding = 0;
  return node;
}
/** Resource bytes are immutable strings. Clone editable metadata without copying hundreds of MiB through structuredClone. */
export function cloneDocument(doc: DesignDocument): DesignDocument {
  const { images, fonts, libraries, ...rest } = doc;
  function assets<T extends { data: string }>(table: Record<string, T>) {
    return Object.fromEntries(
      Object.entries(table).map(([id, { data, ...fields }]) => [
        id,
        { ...structuredClone(fields), data } as T,
      ]),
    );
  }
  const copy: DesignDocument = structuredClone(rest);
  if (images) copy.images = assets(images);
  if (fonts) copy.fonts = assets(fonts);
  if (libraries)
    copy.libraries = Object.fromEntries(
      Object.entries(libraries).map(([key, { images, fonts, ...spec }]) => [
        key,
        {
          ...structuredClone(spec),
          ...(images ? { images: assets(images) } : {}),
          ...(fonts ? { fonts: assets(fonts) } : {}),
        },
      ]),
    );
  return copy;
}
export function parseDocument(input: unknown): DesignDocument {
  const doc = documentSchema.parse(input);
  const resources = new Map<string, string>();
  let assetBytes = 0;
  for (const scope of [doc, ...Object.values(doc.libraries ?? {})]) {
    for (const table of [scope.images, scope.fonts])
      for (const [id, asset] of Object.entries(table ?? {})) {
        const existing = resources.get(id);
        if (existing !== undefined) {
          if (existing !== asset.data)
            throw Error("同一资源 ID 的内容不一致：" + id);
          continue;
        }
        resources.set(id, asset.data);
        const length = assetByteLength(asset.data);
        if (length > maxAssetBytes) throw Error("单个资源超过 32 MiB：" + id);
        assetBytes += length;
        if (assetBytes > maxDocumentAssetBytes)
          throw Error("文件的独立图片与字体总量超过 256 MiB");
      }
  }
  if (doc.pages || doc.activePage) {
    const pages = doc.pages ?? [];
    if (
      new Set(pages.map((page) => page.id)).size !== pages.length ||
      !pages.some((page) => page.id === doc.activePage)
    )
      throw new Error("页面目录无效");
    const identifiers = new Set(doc.nodes.map((node) => node.id));
    for (const page of pages) {
      if (page.id === doc.activePage) {
        if (
          page.nodes ||
          page.guides ||
          page.comments ||
          page.pageBackground !== undefined ||
          page.pageBackgroundOpacity !== undefined ||
          page.pageBackgroundVisible !== undefined
        )
          throw new Error("活动页面内容重复");
      } else {
        if (!page.nodes) throw new Error("页面缺少图层");
        for (const node of page.nodes) {
          if (identifiers.has(node.id)) throw new Error("跨页图层 ID 重复");
          identifiers.add(node.id);
        }
        validatePage({ ...doc, nodes: page.nodes });
      }
    }
  }
  validatePage(doc);
  for (const [key, library] of Object.entries(doc.libraries ?? {})) {
    if (key !== library.id) throw new Error("组件库 ID 不一致");
    validateLibrary(library);
  }
  return doc;
}
function validatePage(doc: DesignDocument) {
  const nodes = new Map(doc.nodes.map((node) => [node.id, node]));
  if (nodes.size !== doc.nodes.length) throw new Error("图层 ID 重复");
  for (const node of doc.nodes) {
    validateLayerGeometry(node, nodes);
    if (node.image && !doc.images?.[node.image.assetId])
      throw new Error("图层缺少图像资源：" + node.name);
    if (node.fillToken && !doc.tokens[node.fillToken])
      throw new Error("颜色变量引用不存在");
    const seen = new Set([node.id]);
    let parentId = node.parentId;
    while (parentId !== null) {
      if (seen.has(parentId)) throw new Error("图层层级不能成环");
      seen.add(parentId);
      if (seen.size > 256) throw new Error("图层嵌套超过 256 层");
      const parent = nodes.get(parentId);
      if (!parent || !["frame", "group", "section"].includes(parent.type))
        throw new Error("父图层必须是存在的 Frame、Group 或 Section");
      parentId = parent.parentId;
    }
  }
  for (const node of doc.nodes)
    if (node.instance) {
      const { libraryId, componentId, variantId } = node.instance;
      const component = doc.libraries?.[libraryId]?.components.find(
        (c) => c.id === componentId,
      );
      const v = component?.variants.find((v) => v.id === variantId);
      if (!v) throw new Error("组件实例引用不存在");
      if (node.instance.slots) materializeSlots(doc, v, node.instance.slots);
    }
  validateDesignSystem(doc, nodes);
  return doc;
}

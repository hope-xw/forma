import { validateDesignSystem } from "./design-system";
import { validateLayerGeometry } from "./node";
import { librarySchema, type ComponentLibrary } from "./library-model";
export * from "./library-model";

/** Libraries are portable, immutable snapshots. No network assets or implicit references. */
export function validateLibrary(library: ComponentLibrary) {
  const componentIds = new Set<string>();
  let total = 0;
  for (const c of library.components) {
    const firstRoot = c.variants[0].nodes.find((n) => n.parentId === null);
    if (componentIds.has(c.id)) throw new Error("组件 ID 重复");
    componentIds.add(c.id);
    const props = c.exposed ?? [];
    const names = props.flatMap((p) => [p.name, ...(p.previousNames ?? [])]);
    if (
      new Set(props.map((p) => p.id)).size !== props.length ||
      new Set(names).size !== names.length
    )
      throw Error("组件属性名称或 ID 重复");
    for (const p of props)
      if (
        !c.variants.some((v) =>
          v.nodes.some(
            (n) =>
              n.templateKey === p.target &&
              (p.kind !== "swap" || !!n.nestedSlot) &&
              (p.kind !== "text" || n.type === "text" || n.type === "button"),
          ),
        )
      )
        throw Error("组件属性缺少目标图层：" + p.name);
    const variants = new Set<string>();
    const drawings = new Set(c.master ? [c.master.nodeId] : []);
    for (const v of c.variants) {
      if (v.masterNodeId) {
        if (!c.master || drawings.has(v.masterNodeId) || v === c.variants[0])
          throw Error("变体主组件图层链接无效或重复");
        drawings.add(v.masterNodeId);
      }
      const root = v.nodes.find((n) => n.parentId === null);
      if (
        root?.type !== firstRoot?.type ||
        root?.templateKey !== firstRoot?.templateKey
      )
        throw new Error("同一组件的根类型与模板键必须一致");
      if (variants.has(v.id)) throw new Error("变体 ID 重复");
      variants.add(v.id);
      total += v.nodes.length;
      if (total > 50000) throw new Error("组件库超过 50000 图层，请拆分导入");
      if (library.designSystem)
        validateDesignSystem({
          schemaVersion: 1,
          id: library.id,
          name: library.name,
          revision: library.revision,
          tokens: {},
          nodes: v.nodes,
          designSystem: library.designSystem,
        });
      const nodes = new Map(v.nodes.map((n) => [n.id, n]));
      if (nodes.size !== v.nodes.length) throw new Error("模板图层 ID 重复");
      if (v.nodes.filter((n) => n.parentId === null).length !== 1)
        throw new Error("每个变体必须只有一个根图层");
      const keys = new Set<string>();
      for (const n of v.nodes) {
        validateLayerGeometry(n, nodes);
        if (n.image && !library.images?.[n.image.assetId])
          throw new Error("组件库缺少图像资源");
        if (
          n.fillToken ||
          n.instance ||
          (!library.designSystem &&
            (n.variableBindings || n.variableModes || n.styleBindings))
        )
          throw new Error("组件模板必须自包含，不能引用外部变量或实例");
        if (!n.templateKey || keys.has(n.templateKey))
          throw new Error("模板键缺失或重复");
        keys.add(n.templateKey);
        const seen = new Set([n.id]);
        let parentId = n.parentId;
        while (parentId !== null) {
          if (seen.has(parentId) || seen.size > 256)
            throw new Error("组件层级成环或过深");
          seen.add(parentId);
          const parent = nodes.get(parentId);
          if (!parent || !["frame", "group"].includes(parent.type))
            throw new Error("组件父图层无效");
          parentId = parent.parentId;
        }
      }
    }
  }
}
export function parseLibrary(input: unknown): ComponentLibrary {
  const library = librarySchema.parse(input);
  validateLibrary(library);
  return library;
}

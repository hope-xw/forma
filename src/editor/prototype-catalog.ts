import type { DesignNode, DesignDocument } from "../domain/document";
import {
  prototypeInputType,
  type PrototypeAction,
  type Interaction,
} from "../domain/prototype";
import { resolveVariable } from "../domain/design-system";
export const labels: Record<PrototypeAction["kind"], string> = {
  navigate: "跳转至画板",
  overlay: "打开浮层",
  openLink: "打开外部链接",
  close: "关闭浮层",
  back: "返回",
  reset: "重新开始",
  scrollTo: "滚动到图层",
  control: "设置控件状态",
  set: "设置变量",
  toggle: "切换布尔变量",
  input: "写入触发值",
};
export type Kind = PrototypeAction["kind"];
export type Trigger = NonNullable<Interaction["trigger"]>;
export type BoardGroup = { id: string; name: string; nodes: DesignNode[] };
export const variableKinds = new Set<Kind>(["set", "toggle", "input"]);
export const targetKinds = new Set<Kind>([
  "navigate",
  "overlay",
  "scrollTo",
  "control",
]);
export function triggerName(node: DesignNode, trigger: Trigger) {
  if (trigger === "hover") return "悬停时";
  if (trigger === "delay") return "延迟后";
  return !node.control || node.control.kind === "button"
    ? "点击时"
    : node.control.kind === "progress"
      ? "不支持点击"
      : "值变化时";
}
export function actionCatalog(
  doc: DesignDocument,
  node: DesignNode,
  boardGroups: BoardGroup[],
) {
  const system = doc.designSystem;
  const vars = Object.values(system?.variables ?? {});
  const targets = boardGroups.flatMap((p) => p.nodes);
  const controls = doc.nodes.filter((n) => n.control);
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const parentBoard = (n: DesignNode) => {
    let parent = n;
    while (parent.parentId) {
      const next = byId.get(parent.parentId);
      if (!next || next.type === "section") break;
      parent = next;
    }
    return parent;
  };
  const source = parentBoard(node);
  const boardName = (n: DesignNode, p: BoardGroup) =>
    n.id === source.id
      ? n.name + "（当前画板）"
      : p.id === boardGroups[0].id
        ? n.name
        : p.name + " / " + n.name;
  const layerName = (n: DesignNode) => {
    const parent = parentBoard(n);
    return (
      (n === parent ? "" : parent.name + " / ") +
      n.name +
      (n.hidden ? "（已隐藏）" : n.id === node.id ? "（当前图层）" : "")
    );
  };
  const multiCollection = Object.keys(system?.collections ?? {}).length > 1;
  const variableName = (v: (typeof vars)[number]) =>
    multiCollection
      ? (system?.collections[v.collectionId]?.name ?? "") + " / " + v.name
      : v.name;
  const initial = (id: string) =>
    resolveVariable(system!, id, system!.activeModes);
  const inputType = prototypeInputType(node);
  const toggles = vars.filter((v) => v.type === "boolean"),
    inputs = vars.filter((v) => v.type === inputType);
  const variablesFor = (kind: Kind) =>
    kind === "toggle" ? toggles : kind === "input" ? inputs : vars;
  const firstLayer = doc.nodes.find((n) => !n.hidden && n.id !== node.id);
  const firstBoard = targets.find((n) => n.id !== source.id) ?? targets[0];
  function make(kind: Kind, id?: string): PrototypeAction | undefined {
    switch (kind) {
      case "navigate":
      case "overlay": {
        const target = id ?? firstBoard?.id;
        return target
          ? kind === "navigate"
            ? { kind, target }
            : { kind, target, position: "center" }
          : undefined;
      }
      case "scrollTo": {
        const target = id ?? firstLayer?.id;
        return target ? { kind, target } : undefined;
      }
      case "control": {
        const c = id
          ? byId.get(id)
          : controls.find((n) => n.control?.kind !== "button");
        return c?.control
          ? { kind, target: c.id, value: c.control.value }
          : undefined;
      }
      case "set":
      case "toggle":
      case "input": {
        const v = id
          ? variablesFor(kind).find((item) => item.id === id)
          : variablesFor(kind)[0];
        return v
          ? kind === "set"
            ? { kind, variable: v.id, value: initial(v.id) }
            : { kind, variable: v.id }
          : undefined;
      }
      case "openLink":
        return { kind, url: "https://example.com" };
      case "back":
      case "close":
      case "reset":
        return { kind };
    }
  }
  const available = (Object.keys(labels) as Kind[]).filter(
    (kind) => !!make(kind),
  );
  return {
    node,
    boardGroups,
    controls,
    targets,
    system,
    vars,
    variablesFor,
    initial,
    inputType,
    make,
    available,
    layerName,
    boardName,
    variableName,
    byId,
  };
}
export type Catalog = ReturnType<typeof actionCatalog>;

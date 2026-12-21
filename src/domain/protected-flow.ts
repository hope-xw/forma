import { z } from "zod";
import type { Operation } from "./transaction-schema";
import type { DesignDocument, DesignNode } from "./document";
import { isSceneFrame, nodeInteractions } from "./prototype";
import { childrenOf, findLayer } from "./scene-index";
import { ancestors, instanceOwner, isLocked, isVisible } from "./tree";

const id = z.string().min(1).max(128);
const name = z.string().trim().min(1).max(100);
const hopSchema = z.object({ sourceId: id, nodeId: id, targetId: id });
const stepSchema = hopSchema
  .extend({
    sourceName: z.string().max(200),
    targetName: z.string().max(200),
    label: z.string().min(1).max(500),
  })
  .strict();
export type FlowHop = z.infer<typeof hopSchema>;
export type FlowStep = z.infer<typeof stepSchema>;

function connected(steps: FlowHop[]) {
  const seen = new Map<string, FlowHop>();
  return steps.every((step, index) => {
    if (
      step.sourceId === step.targetId ||
      (index && steps[index - 1].targetId !== step.sourceId)
    )
      return false;
    const prior = seen.get(step.nodeId);
    seen.set(step.nodeId, step);
    return (
      !prior ||
      (prior.sourceId === step.sourceId && prior.targetId === step.targetId)
    );
  });
}

export const protectedFlowSchema = z.strictObject({
  version: z.literal(1),
  id,
  documentId: id,
  pageId: id,
  revision: z.number().int().nonnegative(),
  name,
  steps: z.array(stepSchema).min(1).max(64).refine(connected),
});
export type ProtectedFlow = z.infer<typeof protectedFlowSchema>;
export type FlowDifference = {
  step: FlowStep;
  actual?: FlowStep;
  changedText: boolean;
  changedTarget: boolean;
  blocked?: string;
};

export function flowPageId(doc: DesignDocument) {
  return doc.activePage ?? "first";
}

function board(doc: DesignDocument, id: string, role: string) {
  const node = findLayer(doc, id);
  if (!node) throw Error(role + "画板已删除或不在当前页，请重新记录流程");
  const parents = ancestors(doc, id);
  if (
    !isSceneFrame(node, new Map(parents.map((p) => [p.id, p]))) ||
    !isVisible(doc, id)
  )
    throw Error(role + "必须是当前页可见的顶层画板");
  return node;
}

// A hotspot often owns the interaction while its child supplies the visible
// caption. Never use captions to discover a replacement for a missing ID.
function caption(doc: DesignDocument, node: DesignNode) {
  const labels: string[] = [];
  const pending = [node];
  while (pending.length) {
    const layer = pending.pop()!;
    if (layer.control && layer.control.kind !== "button") continue;
    if (layer !== node && !isVisible(doc, layer.id)) continue;
    if (layer.variableBindings?.text) continue;
    if (layer.text && (layer.type === "text" || layer.type === "button"))
      labels.push(layer.text);
    if (layer.type === "frame" || layer.type === "group") {
      const children = childrenOf(doc, layer.id);
      for (let i = children.length - 1; i >= 0; i--) pending.push(children[i]);
    }
  }
  const value =
    labels.join(" · ") || node.control?.label || node.name || "点按";
  if (value.length > 500) throw Error("操作文字过长，请选择更具体的按钮");
  return value;
}

function navigation(node: DesignNode) {
  const rules = nodeInteractions(node);
  const clicks = rules.filter(
    (rule) =>
      (rule.trigger ?? "click") === "click" &&
      (rule.actions?.length || rule.otherwise?.length),
  );
  if (!clicks.length)
    throw Error("点按跳转已移除或触发方式已变，请重新记录流程");
  if (clicks.length !== 1) throw Error("有多条点按规则，无法确定要恢复的跳转");
  const rule = clicks[0];
  const action = rule.actions?.[0];
  if (
    rule.condition ||
    rule.requiresOnline ||
    rule.otherwise?.length ||
    rule.actions?.length !== 1 ||
    action?.kind !== "navigate" ||
    rules.some(
      (r) => r.variantChange?.trigger === "click" && !r.variantChange.disabled,
    )
  )
    throw Error("仅支持一次点按直接跳转到一个画板，不支持条件或组合动作");
  return { rule, action };
}

function currentStep(doc: DesignDocument, hop: FlowHop): FlowStep {
  const source = board(doc, hop.sourceId, "起点");
  const node = findLayer(doc, hop.nodeId);
  if (!node) throw Error("触发图层已删除或不在当前页，请重新记录流程");
  if (
    node.id !== source.id &&
    !ancestors(doc, node.id).some((layer) => layer.id === source.id)
  )
    throw Error("触发图层已移出原画板，请重新记录流程");
  if (
    !isVisible(doc, node.id) ||
    node.type === "slice" ||
    node.type === "section" ||
    node.control?.disabled
  )
    throw Error("触发图层不可用，请检查可见性和禁用状态");
  if (node.control && node.control.kind !== "button")
    throw Error("暂不支持表单控件的状态变化");
  const { action } = navigation(node);
  const target = board(doc, action.target, "当前目标");
  return {
    sourceId: source.id,
    nodeId: node.id,
    targetId: target.id,
    sourceName: source.name.slice(0, 200),
    targetName: target.name.slice(0, 200),
    label: caption(doc, node),
  };
}

export function createProtectedFlow(
  doc: DesignDocument,
  title: string,
  hops: FlowHop[],
): ProtectedFlow {
  const parsedName = name.safeParse(title);
  if (!parsedName.success) throw Error("请输入 1 至 100 个字符的流程名称");
  const parsed = z.array(hopSchema).min(1).max(64).safeParse(hops);
  if (!parsed.success) throw Error("请记录 1 至 64 步有效跳转");
  if (!connected(parsed.data))
    throw Error("跳转路径不连续或目标不唯一，请从起点重新记录");
  const steps = parsed.data.map((hop) => {
    const step = currentStep(doc, hop);
    if (step.targetId !== hop.targetId)
      throw Error("实际跳转与当前设计不符，请重新预览");
    return step;
  });
  return {
    version: 1,
    id: crypto.randomUUID(),
    documentId: doc.id,
    pageId: flowPageId(doc),
    revision: doc.revision,
    name: parsedName.data,
    steps,
  };
}

function inspect(
  doc: DesignDocument,
  step: FlowStep,
  issue?: string,
): FlowDifference {
  const diff: FlowDifference = {
    step,
    changedText: false,
    changedTarget: false,
  };
  if (issue) return { ...diff, blocked: issue };
  try {
    const actual = currentStep(doc, step);
    diff.actual = actual;
    diff.changedText = actual.label !== step.label;
    diff.changedTarget = actual.targetId !== step.targetId;
    if (diff.changedTarget) {
      board(doc, step.targetId, "原目标");
      if (isLocked(doc, step.nodeId)) diff.blocked = "触发图层或父图层已锁定";
      else if (instanceOwner(doc, step.nodeId))
        diff.blocked = "组件实例受保护，请在主组件中检查跳转";
    }
  } catch (error) {
    diff.blocked =
      error instanceof Error ? error.message : "无法核对跳转，请重新记录";
  }
  return diff;
}

export function compareProtectedFlow(
  doc: DesignDocument,
  flow: ProtectedFlow,
): FlowDifference[] {
  const parsed = protectedFlowSchema.safeParse(flow);
  if (!parsed.success) throw Error("流程记录损坏或版本不受支持，请重新记录");
  const issue =
    flow.documentId !== doc.id || flow.pageId !== flowPageId(doc)
      ? "流程不属于当前文件或页面"
      : flow.revision > doc.revision
        ? "当前稿件早于流程记录，请核对文件版本"
        : undefined;
  return parsed.data.steps.map((step) => inspect(doc, step, issue));
}

export function restoreFlowStep(
  doc: DesignDocument,
  flow: ProtectedFlow,
  index: number,
  expectedRevision = doc.revision,
): Operation[] {
  if (doc.revision !== expectedRevision)
    throw Error("文件已变化，请重新核对后恢复");
  if (!Number.isInteger(index) || index < 0) throw Error("找不到要恢复的步骤");
  const diff = compareProtectedFlow(doc, flow)[index];
  if (!diff) throw Error("找不到要恢复的步骤");
  if (diff.blocked) throw Error(diff.blocked);
  if (!diff.changedTarget) return [];
  const node = findLayer(doc, diff.step.nodeId)!;
  const { rule, action } = navigation(node);
  const replacement = {
    ...rule,
    actions: [{ ...action, target: diff.step.targetId }],
  };
  const patch =
    node.interaction === rule
      ? { interaction: replacement }
      : {
          interactions: node.interactions!.map((r) =>
            r === rule ? replacement : r,
          ),
        };
  return [{ type: "update", id: node.id, patch: structuredClone(patch) }];
}

import type { DesignDocument, DesignNode } from "../../domain/document";
import type { SlotRef } from "../../domain/component-slots";
import { maxComponentStates } from "../../domain/prototype";
import { guid, obj, rows, type Fields, type Report } from "./figma-layer";

// Limit playback to the measured preset. Never pass an arbitrary easing
// string or coefficients from the archive into the browser.
function springMotion(action: Fields) {
  const curve = action.easingFunction;
  const seconds = action.transitionDuration;
  if (
    action.transitionType !== "SMART_ANIMATE" ||
    action.easingType !== "SPRING_PRESET_ONE" ||
    typeof seconds !== "number" ||
    !Number.isFinite(seconds) ||
    seconds < 0.001 ||
    seconds > 10 ||
    !Array.isArray(curve) ||
    curve.length !== 4 ||
    ![1, 10800, 120, 0].every((n, i) => curve[i] === n)
  )
    return;
  return { easing: "spring-preset-one" as const, durationMs: seconds * 1000 };
}

// The Kiwi document is untrusted. Accept only a single internal component
// state edge. Never execute source actions, URLs or custom expressions.
export function importVariantChange(
  raw: Fields,
  node: DesignNode,
  refs: ReadonlyMap<string, SlotRef>,
  report: Report,
) {
  if (raw.prototypeInteractions == null) return;
  const id = guid(raw.guid) || node.id;
  const unsupported = (reason: string) =>
    report(id, "原型交互未迁移：" + reason);
  if (
    !Array.isArray(raw.prototypeInteractions) ||
    raw.prototypeInteractions.length > 64
  )
    return unsupported("交互记录格式不受支持");
  const rules = rows(raw.prototypeInteractions).filter(
    (r) => r.isDeleted !== true,
  );
  if (!rules.length) return;
  if (rules.length !== 1) return unsupported("包含多个触发规则");
  const [rule] = rules;
  const event = obj(rule.event);
  const trigger =
    event.interactionType === "ON_HOVER"
      ? "hover"
      : event.interactionType === "ON_CLICK"
        ? "click"
        : undefined;
  if (!trigger || Object.keys(event).length !== 1)
    return unsupported("触发条件不受支持");
  if (!Array.isArray(rule.actions) || rule.actions.length !== 1)
    return unsupported("仅支持单个本地组件状态切换");
  const action = obj(rule.actions[0]);
  if (
    (rule.isDeleted !== undefined && rule.isDeleted !== false) ||
    (rule.stateManagementVersion !== undefined &&
      rule.stateManagementVersion !== 1) ||
    action.connectionType !== "INTERNAL_NODE" ||
    action.navigationType !== "SWAP_STATE" ||
    (action.transitionResetVideoPosition !== undefined &&
      action.transitionResetVideoPosition !== false) ||
    Object.keys(rule).some(
      (k) =>
        ![
          "id",
          "event",
          "actions",
          "isDeleted",
          "stateManagementVersion",
        ].includes(k),
    ) ||
    Object.keys(action).some(
      (k) =>
        ![
          "transitionNodeID",
          "transitionType",
          "transitionDuration",
          "easingType",
          "connectionType",
          "navigationType",
          "easingFunction",
          "transitionResetVideoPosition",
        ].includes(k),
    )
  )
    return unsupported("仅支持单个本地组件状态切换");
  const from = refs.get(
    raw.type === "SYMBOL"
      ? guid(raw.guid)
      : raw.type === "INSTANCE"
        ? guid(obj(raw.symbolData).symbolID)
        : "",
  );
  const to = refs.get(guid(action.transitionNodeID));
  if (!from || !to || from.variantId === to.variantId)
    return unsupported("未找到可用的源或目标组件状态");
  const motion = springMotion(action);
  node.interaction = {
    variantChange: {
      trigger,
      from: { ...from },
      to: { ...to },
      ...(motion && { motion }),
    },
  };
  if (
    !motion &&
    action.transitionType &&
    action.transitionType !== "INSTANT_TRANSITION"
  )
    report(id, "已迁移组件状态切换，动效按即时切换显示");
}

// A Figma GUID is unique within the source, even across packed libraries.
// Check long chains once per source edge, including rules on private symbols.
export function reportVariantLimits(doc: DesignDocument, report: Report) {
  const roots = new Map<string, DesignNode>();
  for (const library of Object.values(doc.libraries ?? {}))
    for (const component of library.components)
      for (const variant of component.variants)
        roots.set(variant.id, variant.nodes[0]);
  const checked = new Set<string>();
  function check(node: DesignNode) {
    let edge = node.interaction?.variantChange;
    if (!edge) return;
    const origin = edge.from.variantId;
    const key = origin + "/" + edge.to.variantId;
    if (checked.has(key)) return;
    checked.add(key);
    const seen = new Set([origin]);
    while (edge && !seen.has(edge.to.variantId)) {
      if (seen.size >= maxComponentStates) {
        report(
          origin,
          "原型交互链过长，单次预览最多支持 " +
            maxComponentStates +
            " 个组件状态",
        );
        break;
      }
      seen.add(edge.to.variantId);
      edge = roots.get(edge.to.variantId)?.interaction?.variantChange;
    }
  }
  for (const library of Object.values(doc.libraries ?? {}))
    for (const component of library.components)
      for (const variant of component.variants) variant.nodes.forEach(check);
  doc.nodes.forEach(check);
  for (const page of doc.pages ?? []) page.nodes?.forEach(check);
}

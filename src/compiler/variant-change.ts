import type { DesignDocument, DesignNode } from "../domain/document";
import { variantFor, type SlotRef } from "../domain/component-slots";
import { effectiveModes } from "../domain/design-system";
import { maxComponentStates } from "../domain/prototype";
import type {
  RuntimeNode,
  VariantAppearance,
  VariantState,
} from "../runtime/runtime-model";

const position = new Set([
  "position",
  "left",
  "top",
  "right",
  "bottom",
  "width",
  "height",
  "transform",
  "display",
]);
const same = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

// Match template keys locally. An imported nested component has its outer
// instance's template keys, so the occurrence is walked alongside its source.
function appearance(
  byId: ReadonlyMap<string, DesignNode>,
  current: RuntimeNode,
  from: RuntimeNode,
  to: RuntimeNode,
  root = true,
): VariantAppearance {
  const result: VariantAppearance = {};
  const explicit = byId.get(current.id)?.instanceOverrides ?? [];
  for (const name of new Set([
    ...Object.keys(from.style),
    ...Object.keys(to.style),
  ])) {
    if (root && position.has(name)) continue;
    if (
      explicit.includes("style." + name) ||
      (name === "background" &&
        explicit.some((k) =>
          [
            "fillToken",
            "style.fill",
            "style.fillOpacity",
            "style.paints",
            "style.gradient",
          ].includes(k),
        )) ||
      (name.startsWith("border") &&
        explicit.some((k) => k.startsWith("style.stroke")))
    )
      continue;
    const k = name as keyof RuntimeNode["style"];
    if (
      same(from.style[k], to.style[k]) ||
      !same(current.style[k], from.style[k])
    )
      continue;
    if (to.style[k] === undefined) (result.unset ??= []).push(name);
    else Object.assign((result.style ??= {}), { [name]: to.style[k] });
  }
  for (const key of [
    "vector",
    "capsule",
    "boxPaint",
    "strokePaints",
    "boxShadows",
    "inkPaints",
    "inkShadows",
    "blendedPaints",
  ] as const) {
    if (
      explicit.includes(key) ||
      same(from[key], to[key]) ||
      !same(current[key], from[key])
    )
      continue;
    if (to[key] === undefined) (result.clear ??= []).push(key);
    else Object.assign((result.visual ??= {}), { [key]: to[key] });
  }
  if (current.children.length !== from.children.length) return result;
  const source = new Map(from.children.map((n, i) => [n.key, i]));
  const actual = new Map(current.children.map((n, i) => [n.key, i]));
  const children: NonNullable<VariantAppearance["children"]> = to.children.map(
    (target) => {
      const original = source.get(target.key);
      const index = actual.get(target.key) ?? original;
      if (
        original === undefined ||
        index === undefined ||
        current.children[index].type !== target.type
      )
        return { artwork: target };
      return {
        index,
        patch: appearance(
          byId,
          current.children[index],
          from.children[original],
          target,
          false,
        ),
      };
    },
  );
  if (
    children.length !== current.children.length ||
    children.some(
      (c, i) => "artwork" in c || c.index !== i || Object.keys(c.patch).length,
    )
  )
    result.children = children;
  return result;
}

// Compile only the states reachable from this occurrence, once per template
// and mode. A cycle links back by numeric index, never by embedding a subtree.
export function attachVariantStates(
  doc: DesignDocument,
  roots: RuntimeNode[],
  byId: ReadonlyMap<string, DesignNode>,
  symbolic: boolean,
  render: (doc: DesignDocument) => RuntimeNode | undefined,
) {
  const templates = new Map<string, RuntimeNode>();
  const key = (r: SlotRef) =>
    JSON.stringify([r.libraryId, r.componentId, r.variantId]);
  const visit = (node: RuntimeNode) => {
    node.children.forEach(visit);
    const source = byId.get(node.id);
    const change = source?.interaction?.variantChange;
    if (!change || change.disabled) return;
    const modes =
      !symbolic && doc.designSystem
        ? effectiveModes(doc, source, byId)
        : undefined;
    const template = (ref: SlotRef) => {
      const id = key(ref) + JSON.stringify(modes);
      const previous = templates.get(id);
      if (previous) return previous;
      const variant = variantFor(doc, ref);
      if (!variant) return;
      const result = render({
        ...doc,
        pages: undefined,
        activePage: undefined,
        nodes: variant.nodes,
        designSystem:
          modes && doc.designSystem
            ? { ...doc.designSystem, activeModes: modes }
            : doc.designSystem,
      });
      if (result) templates.set(id, result);
      return result;
    };
    const base = template(change.from);
    if (!base || base.type !== node.type) return;
    const states: VariantState[] = [{ id: change.from.variantId }];
    const seen = new Map([[key(change.from), 0]]);
    let edge: typeof change | undefined = change;
    while (edge && !edge.disabled) {
      const target: SlotRef = edge.to;
      const index = seen.get(key(target));
      if (index === undefined && states.length >= maxComponentStates) break;
      const destination = template(target);
      if (!destination || destination.type !== base.type) break;
      const state = states[states.length - 1];
      state.trigger = edge.trigger;
      if (edge.motion) state.motion = edge.motion;
      state.next = index ?? states.length;
      if (index !== undefined) break;
      seen.set(key(target), states.length);
      states.push({
        id: target.variantId,
        patch: appearance(byId, node, base, destination),
      });
      edge = variantFor(doc, target)?.nodes.find((n) => !n.parentId)
        ?.interaction?.variantChange;
      if (edge && key(edge.from) !== key(target)) break;
    }
    if (states.length > 1) node.variantStates = states;
  };
  roots.forEach(visit);
}

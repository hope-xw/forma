import { transact } from "../domain/commands";
import type { DesignDocument, DesignNode } from "../domain/document";
import {
  emptyDesignSystem,
  type DesignSystem,
} from "../domain/design-system-schema";
import {
  actionSchema,
  isSceneFrame,
  nodeInteractions,
  prototypeIssues,
  transitionSchema,
  type Interaction,
  type PrototypeAction,
} from "../domain/prototype";
import type { Transaction } from "../domain/proposal";

type Value = string | number | boolean;
export interface ParsedFormaVarSpec {
  name: string;
  type: "boolean" | "number" | "string";
  defaultValue: Value;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function literal(raw: string): Value {
  if (raw === "true" || raw === "false") return raw === "true";
  if (raw && Number.isFinite(Number(raw))) return Number(raw);
  return raw;
}

export function parseFormaVarSpecs(raw: string): ParsedFormaVarSpec[] {
  function parse(entry: unknown): ParsedFormaVarSpec[] {
    if (typeof entry === "string") {
      const parts = /^([^:]+):(boolean|number|string):([\s\S]*)$/.exec(
        entry.trim(),
      );
      return parts
        ? parse({ name: parts[1], type: parts[2], defaultValue: parts[3] })
        : [];
    }
    if (!record(entry) || typeof entry.name !== "string") return [];
    const name = entry.name.trim(),
      type = entry.type;
    if (
      !name ||
      name.length > 124 ||
      !["boolean", "number", "string"].includes(String(type))
    )
      return [];
    const rawValue = entry.defaultValue ?? entry.default ?? entry.value;
    const value =
      typeof rawValue === "string" && type !== "string"
        ? literal(rawValue.trim())
        : rawValue;
    if (
      (type === "string" &&
        typeof value === "string" &&
        value.length <= 10000) ||
      (type === "number" &&
        typeof value === "number" &&
        Number.isFinite(value)) ||
      (type === "boolean" && typeof value === "boolean")
    )
      return [{ name, type, defaultValue: value }];
    return [];
  }
  if (!raw.trimStart().startsWith("[")) return parse(raw);
  try {
    const entries: unknown = JSON.parse(raw);
    return Array.isArray(entries) ? entries.flatMap(parse) : [];
  } catch {
    return [];
  }
}

export const prototypeStateCollectionName = "原型状态 / Prototype State";
function unusedId(prefix: string, definitions: Record<string, unknown>) {
  let id = prefix,
    i = 1;
  while (Object.hasOwn(definitions, id)) id = prefix.slice(0, 118) + "-" + i++;
  return id;
}

export function synthesizePrototypeVariables(
  doc: DesignDocument,
  specs: ParsedFormaVarSpec[],
) {
  const original = doc.designSystem ?? emptyDesignSystem();
  let designSystem: DesignSystem = original;
  let collection = Object.values(original.collections).find(
    (c) => c.name === prototypeStateCollectionName,
  );
  const varIdByName = new Map(
    Object.values(original.variables)
      .filter((v) => v.collectionId === collection?.id)
      .map((v) => [v.name, v.id]),
  );
  for (const spec of specs) {
    if (varIdByName.has(spec.name)) continue;
    if (designSystem === original)
      designSystem = { ...original, variables: { ...original.variables } };
    if (!collection) {
      const id = unusedId("prototype-state", original.collections);
      collection = {
        id,
        name: prototypeStateCollectionName,
        modes: [{ id: "default", name: "Default" }],
        defaultModeId: "default",
      };
      designSystem.collections = { ...original.collections, [id]: collection };
    }
    const id = unusedId(
      "state-" + spec.name.slice(0, 122),
      designSystem.variables,
    );
    designSystem.variables[id] = {
      id,
      collectionId: collection.id,
      name: spec.name,
      type: spec.type,
      values: Object.fromEntries(
        collection.modes.map((m) => [m.id, spec.defaultValue]),
      ),
      description: "",
      codeSyntax: "",
      scopes: [],
    };
    varIdByName.set(spec.name, id);
  }
  return { designSystem, varIdByName, changed: designSystem !== original };
}

export interface DeclarativeElementInteraction {
  interaction?: Interaction;
  variableBindings?: DesignNode["variableBindings"];
  input?: string;
}

export const wiringSelector = [
  "flow",
  "scroll",
  "nav",
  "overlay",
  "action",
  "condition",
  "bind",
  "bind-text",
  "bind-visible",
]
  .map((k) => "[data-forma-" + k + "]")
  .join(",");

export function parseDeclarativeElementInteraction(
  el: Element,
): DeclarativeElementInteraction | null {
  if (!el.matches(wiringSelector)) return null;
  const attr = (key: string) => el.getAttribute("data-forma-" + key)?.trim();
  const rule: Interaction = {};
  const flow = attr("flow"),
    scroll = attr("scroll"),
    event = attr("trigger");
  if (flow) rule.flow = flow.slice(0, 100);
  if (scroll === "vertical" || scroll === "horizontal" || scroll === "both")
    rule.scroll = scroll;
  if (event === "hover" || event === "delay" || event === "click")
    rule.trigger = event;
  if (event === "delay" && attr("delay")) {
    const ms = Number(attr("delay"));
    if (Number.isInteger(ms) && ms >= 0 && ms <= 2147483647) rule.delayMs = ms;
  }
  const [type, direction, duration, easing] = (attr("transition") ?? "").split(
    ":",
  );
  const parsed = transitionSchema.safeParse({
    type,
    direction: direction || undefined,
    duration: duration ? Number(duration) : undefined,
    easing: easing || undefined,
  });
  const transition = parsed.success ? { transition: parsed.data } : {};
  const navigate = (ref: string): PrototypeAction => ({
    kind: "navigate",
    target: "ref:" + ref,
    ...transition,
  });
  const overlay = (ref: string): PrototypeAction => ({
    kind: "overlay",
    target: "ref:" + ref,
    position: attr("overlay-pos") === "bottom" ? "bottom" : "center",
    ...transition,
  });
  const actions: PrototypeAction[] = [],
    otherwise: PrototypeAction[] = [];
  function sequence(raw: string | undefined, branch: PrototypeAction[]) {
    for (const item of raw?.split(";") ?? []) {
      const cmd = item.trim(),
        [kind, ...args] = cmd.split(":");
      const arg = args.join(":").trim();
      if (cmd === "back" || cmd === "close" || cmd === "reset")
        branch.push({ kind: cmd });
      else if (kind === "toggle" && arg)
        branch.push({ kind, variable: "var:" + arg });
      else if (kind === "set" && arg.indexOf("=") > 0) {
        const eq = arg.indexOf("=");
        branch.push({
          kind,
          variable: "var:" + arg.slice(0, eq).trim(),
          value: arg.slice(eq + 1).trim(),
        });
      } else if (kind === "navigate" && arg) branch.push(navigate(arg));
      else if (kind === "overlay" && arg) branch.push(overlay(arg));
      else if (
        kind === "submit" &&
        branch === actions &&
        args.length === 2 &&
        args.every(Boolean)
      ) {
        rule.requiresOnline = true;
        actions.push(navigate(args[0]));
        otherwise.push(navigate(args[1]));
      }
    }
  }
  const input = attr("bind");
  if (input) actions.push({ kind: "input", variable: "var:" + input });
  sequence(attr("action"), actions);
  const nav = attr("nav"),
    modal = attr("overlay");
  if (nav) actions.push(navigate(nav));
  if (modal) actions.push(overlay(modal));
  sequence(attr("else"), otherwise);
  if (actions.length) rule.actions = actions;
  if (otherwise.length) rule.otherwise = otherwise;
  const condition = attr("condition");
  if (condition) {
    const op = /^([^=!<>]+?)(==|!=|>|<)(.*)$/.exec(condition);
    const operators = {
      "==": "equals",
      "!=": "different",
      ">": "greater",
      "<": "less",
    } as const;
    // An invalid guard must never turn a guarded command into an unconditional one.
    rule.condition = {
      variable: "var:" + (op?.[1].trim() ?? ""),
      operator: operators[op?.[2] as keyof typeof operators] ?? "equals",
      value: op?.[3].trim() ?? "",
    };
  }
  const text = attr("bind-text"),
    visible = attr("bind-visible");
  return {
    ...(Object.keys(rule).length && { interaction: rule }),
    input,
    ...(text || visible
      ? {
          variableBindings: {
            ...(text && { text: "var:" + text }),
            ...(visible && { visible: "var:" + visible }),
          },
        }
      : {}),
  };
}

export function verifyInteractiveFlowTransaction(
  baseDoc: DesignDocument,
  tx: Transaction,
  refs: ReadonlyMap<string, string> = new Map(),
  primaryId?: string,
) {
  const transaction = structuredClone(tx);
  const warnings: string[] = [];
  // For mixed edits the reference graph must reflect moves, removals, visibility
  // changes and component expansion. Defer only wiring while replaying layout.
  const mixed = tx.operations.some(
    (op) =>
      ![
        "create",
        "setDesignSystem",
        "putLibrary",
        "putImage",
        "putToken",
      ].includes(op.type),
  );
  const graph = mixed
    ? transact(baseDoc, {
        ...tx,
        operations: tx.operations.map((op) => {
          if (op.type !== "create" && op.type !== "update") return op;
          const fields = op.type === "create" ? op.node : op.patch;
          const bindings = { ...fields.variableBindings };
          delete bindings.text;
          delete bindings.visible;
          const layout = {
            interaction: undefined,
            interactions: undefined,
            ...(fields.variableBindings && { variableBindings: bindings }),
          };
          return op.type === "create"
            ? { ...op, node: { ...op.node, ...layout } }
            : { ...op, patch: { ...op.patch, ...layout } };
        }),
      })
    : baseDoc;
  const local = new Map(graph.nodes.map((n) => [n.id, n]));
  const created: DesignNode[] = [];
  let system = baseDoc.designSystem;
  for (const op of transaction.operations) {
    if (op.type === "setDesignSystem") system = op.system;
    if (op.type === "create") {
      if (!mixed) local.set(op.node.id, op.node);
      created.push(op.node);
    }
  }
  const scenes = new Set<string>();
  for (const list of [
    local,
    ...(baseDoc.pages ?? []).map(
      (p) => new Map((p.nodes ?? []).map((n) => [n.id, n])),
    ),
  ])
    for (const n of list.values())
      if (!n.hidden && isSceneFrame(n, list)) scenes.add(n.id);
  const variables = system?.variables ?? {};
  const { varIdByName } = synthesizePrototypeVariables(
    { ...baseDoc, designSystem: system },
    [],
  );
  const variable = (id: string) =>
    id.startsWith("var:") ? (varIdByName.get(id.slice(4)) ?? id.slice(4)) : id;
  const target = (id: string) =>
    id.startsWith("ref:") ? (refs.get(id.slice(4)) ?? id.slice(4)) : id;
  const matches = (id: string, value: Value) => {
    const type = variables[id]?.type;
    return type === "color"
      ? typeof value === "string" && /^#[a-f\d]{6}$/i.test(value)
      : type === typeof value;
  };
  function clean(n: DesignNode, rule: Interaction) {
    const warn = (reason: string) => warnings.push(n.name + " · " + reason);
    if (rule.flow && !scenes.has(n.id)) {
      delete rule.flow;
      warn("流程起点必须是可见画板");
    }
    const c = rule.condition;
    if (c) {
      const symbolic = c.variable.startsWith("var:");
      c.variable = variable(c.variable);
      if (
        symbolic &&
        typeof c.value === "string" &&
        variables[c.variable]?.type !== "string"
      )
        c.value = literal(c.value);
      if (
        !matches(c.variable, c.value) ||
        (["greater", "less"].includes(c.operator) &&
          typeof c.value !== "number")
      ) {
        warn("忽略无效条件 " + c.variable);
        delete rule.condition;
        delete rule.actions;
        delete rule.otherwise;
      }
    }
    for (const branch of ["actions", "otherwise"] as const) {
      if (!rule[branch]) continue;
      rule[branch] = rule[branch]
        .filter((a) => {
          let valid = true;
          if ("target" in a) {
            a.target = target(a.target);
            const dest = local.get(a.target);
            valid =
              a.kind === "navigate" || a.kind === "overlay"
                ? scenes.has(a.target)
                : !!dest;
            if (a.kind === "control")
              valid =
                !!dest?.control && typeof dest.control.value === typeof a.value;
          }
          if ("variable" in a) {
            const symbolic = a.variable.startsWith("var:");
            a.variable = variable(a.variable);
            if (
              a.kind === "set" &&
              symbolic &&
              typeof a.value === "string" &&
              variables[a.variable]?.type !== "string"
            )
              a.value = literal(a.value);
            valid =
              a.kind === "set"
                ? matches(a.variable, a.value)
                : a.kind === "toggle"
                  ? variables[a.variable]?.type === "boolean"
                  : matches(a.variable, n.control?.value ?? true);
          }
          if (!valid || !actionSchema.safeParse(a).success) {
            warn("忽略无效动作 " + JSON.stringify(a));
            return false;
          }
          return true;
        })
        .slice(0, 64);
    }
  }
  for (const op of transaction.operations) {
    const n =
      op.type === "create"
        ? local.get(op.node.id)
        : op.type === "update"
          ? local.get(op.id)
          : undefined;
    if (!n) continue;
    const patch =
      op.type === "update" ? op.patch : op.type === "create" ? op.node : n;
    if (op.type === "create" && !n.control) {
      const input = nodeInteractions(op.node)
        .flatMap((r) => r.actions ?? [])
        .find((a) => a.kind === "input" && a.variable.startsWith("var:"));
      if (input?.kind === "input") {
        const type = variables[variable(input.variable)]?.type;
        if (type === "boolean" || type === "string" || type === "number") {
          op.node.control = n.control = {
            kind:
              type === "boolean"
                ? "switch"
                : type === "number"
                  ? "slider"
                  : "textfield",
            label: n.name.slice(0, 200),
            value: type === "boolean" ? false : type === "number" ? 0 : "",
          };
        }
      }
    }
    if (patch.interaction) clean(n, patch.interaction);
    for (const rule of patch.interactions ?? []) clean(n, rule);
    for (const key of ["text", "visible"] as const) {
      const bindings = patch.variableBindings,
        id = bindings?.[key];
      if (!bindings || !id) continue;
      const v = variables[variable(id)];
      if (
        v &&
        v.type === (key === "text" ? "string" : "boolean") &&
        (!v.scopes.length || v.scopes.includes(key))
      )
        bindings[key] = v.id;
      else {
        delete bindings[key];
        warnings.push(n.name + " · 忽略无效绑定 " + id);
      }
    }
  }
  const roots = created.filter((n) => scenes.has(n.id));
  if (
    scenes.size >= 2 &&
    roots.length &&
    !roots.some(
      (n) =>
        (!primaryId || n.id === primaryId) &&
        nodeInteractions(n).some((r) => r.flow),
    ) &&
    created.some((n) =>
      nodeInteractions(n).some((r) =>
        [...(r.actions ?? []), ...(r.otherwise ?? [])].some(
          (a) => a.kind === "navigate" || a.kind === "overlay",
        ),
      ),
    )
  ) {
    const start = roots.find((n) => n.id === primaryId) ?? roots[0];
    (start.interaction ??= {}).flow = start.name.slice(0, 100) || "Prototype";
  }
  const after = transact(baseDoc, transaction);
  const remaining = prototypeIssues(after);
  if (remaining.length)
    throw new Error("原型校验未通过：" + remaining.join("；"));
  const rules = after.nodes.flatMap(nodeInteractions);
  return {
    transaction,
    stats: {
      flowCount: rules.filter((r) => r.flow).length,
      ruleCount: rules.filter((r) => r.actions?.length || r.otherwise?.length)
        .length,
      variableCount: Object.keys(variables).length,
    },
    warnings,
  };
}

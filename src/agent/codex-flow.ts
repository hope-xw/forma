import { z } from "zod";
import { iconToFormaVector } from "./icon-library";
import { antd5TemplateLibrary, antd5Themes } from "../design-system/antd5";
import { integrateLibrarySystem } from "../domain/library-design-system";
import { instantiateComponent } from "../domain/library";
import {
  createNode,
  type DesignDocument,
  type DesignNode,
} from "../domain/document";
import type { Interaction } from "../domain/prototype";
import { validateProposal, type Transaction } from "./provider";

const key = z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/);
const actionSchema = z.strictObject({
  label: z.string().min(1).max(18),
  kind: z.enum(["navigate", "overlay", "close", "submit"]),
  target: z.string().max(40),
  failure: z.string().max(40),
  style: z.enum(["primary", "secondary", "danger"]),
});
const screenSchema = z.strictObject({
  key,
  role: z.enum(["list", "detail", "dialog", "empty", "failure", "page"]),
  title: z.string().min(1).max(30),
  description: z.string().max(100),
  status: z.string().max(8),
  rows: z
    .array(
      z.strictObject({
        label: z.string().min(1).max(14),
        value: z.string().min(1).max(32),
      }),
    )
    .max(8),
  actions: z.array(actionSchema).max(4),
});
export const flowSchema = z.strictObject({
  message: z.string().max(300),
  screens: z.array(screenSchema).max(10),
});
type Screen = z.infer<typeof screenSchema>;
type Action = z.infer<typeof actionSchema>;
type Role = keyof typeof antd5Themes.Light;

function verifyGraph(screens: Screen[]) {
  const byKey = new Map(screens.map((s) => [s.key, s]));
  if (byKey.size !== screens.length || screens[0].role === "dialog")
    throw Error("流程需要唯一画板标识和页面入口");
  const reachable = new Set([screens[0].key]);
  for (const from of reachable) {
    const screen = byKey.get(from)!;
    for (const a of screen.actions) {
      if (a.kind === "close") {
        if (screen.role !== "dialog" || a.target || a.failure)
          throw Error("关闭动作只能用于当前浮层");
        continue;
      }
      const target = byKey.get(a.target);
      if (!target || (a.kind === "overlay") !== (target.role === "dialog"))
        throw Error("流程动作的目标画板无效");
      reachable.add(a.target);
      if (a.kind === "submit") {
        if (byKey.get(a.failure)?.role !== "failure" || a.target === a.failure)
          throw Error("提交动作需要不同的成功和失败目标");
        reachable.add(a.failure);
      } else if (a.failure) throw Error("普通导航不能设置失败目标");
    }
  }
  if (reachable.size !== screens.length)
    throw Error("流程含有从入口无法到达的画板");
}

export function compileCodexFlow(doc: DesignDocument, raw: unknown) {
  const plan = flowSchema.parse(raw);
  const screens = plan.screens;
  const stats = {
    created: 0,
    updated: 0,
    removed: 0,
    componentsInserted: 0,
    tokensBound: 0,
  };
  const base = {
    providerId: "local-codex",
    providerName: "本机 Codex",
    modelUsed: "Codex CLI",
    stats,
  };
  if (!screens.length)
    return {
      ...base,
      mode: "answer",
      reply: plan.message,
      summary: plan.message,
      createdRootIds: [],
    };
  verifyGraph(screens);
  const { library, system } = integrateLibrarySystem(
    doc,
    antd5TemplateLibrary(doc),
  );
  const variables = new Map(
    Object.values(library.designSystem!.variables).map((v) => [
      v.codeSyntax,
      v.id,
    ]),
  );
  const operations: Transaction["operations"] = [];
  const ids = new Map(screens.map((s) => [s.key, crypto.randomUUID()]));
  const empties = screens.filter(
    (s) =>
      s.role === "empty" &&
      screens.some((p) =>
        p.actions.some((a) => a.kind === "submit" && a.target === s.key),
      ),
  );
  // A single collection can become empty after submission. Returning to its list or detail
  // within this player session must retain that state.
  const settled =
    empties.length === 1 &&
    screens.filter((s) => s.role === "list").length === 1
      ? crypto.randomUUID()
      : undefined;
  let designSystem = system!;
  if (settled) {
    const collection = crypto.randomUUID();
    designSystem = {
      ...designSystem,
      collections: {
        ...designSystem.collections,
        [collection]: {
          id: collection,
          name: screens[0].title,
          defaultModeId: "default",
          modes: [{ id: "default", name: "默认" }],
        },
      },
      variables: {
        ...designSystem.variables,
        [settled]: {
          id: settled,
          collectionId: collection,
          name: screens[0].title + " / 已提交",
          description: "当前原型会话中的提交状态",
          codeSyntax: "",
          type: "boolean",
          scopes: [],
          values: { default: false },
        },
      },
    };
  }
  if (designSystem !== doc.designSystem)
    operations.push({ type: "setDesignSystem", system: designSystem });
  if (JSON.stringify(doc.libraries?.[library.id]) !== JSON.stringify(library))
    operations.push({ type: "putLibrary", library });
  const boardDoc = {
    ...doc,
    designSystem,
    libraries: { ...doc.libraries, [library.id]: library },
    nodes: [...doc.nodes],
  };
  const rootX = doc.nodes.reduce(
    (v, n) =>
      n.parentId === null ? Math.max(v, n.style.x + n.style.width + 96) : v,
    0,
  );
  function paint(
    n: DesignNode,
    field: "fill" | "color" | "stroke",
    role: Role,
  ) {
    n.style[field] = antd5Themes.Light[role];
    (n.variableBindings ??= {})[field] = variables.get(
      "--antd5-color-" + role,
    )!;
  }
  function rule(a: Action): Interaction {
    if (a.kind === "close") return { actions: [{ kind: "close" }] };
    const target = ids.get(a.target)!;
    if (a.kind === "overlay")
      return { actions: [{ kind: "overlay", target, position: "center" }] };
    if (a.kind === "navigate")
      return { actions: [{ kind: "navigate", target }] };
    const success: NonNullable<Interaction["actions"]> = [];
    if (settled && a.target === empties[0].key)
      success.push({ kind: "set", variable: settled, value: true });
    success.push({ kind: "navigate", target });
    return {
      requiresOnline: true,
      actions: success,
      otherwise: [{ kind: "navigate", target: ids.get(a.failure)! }],
    };
  }
  for (const [index, screen] of screens.entries()) {
    const dialog = screen.role === "dialog";
    const width = dialog ? 344 : 390,
      inset = 24,
      inner = width - inset * 2;
    const board = createNode("frame");
    board.id = ids.get(screen.key)!;
    board.name = screen.title;
    Object.assign(board.style, {
      x: rootX + (index % 4) * 490,
      y: Math.floor(index / 4) * 1040,
      width,
      height: 760,
      padding: 0,
      radius: dialog ? 16 : 0,
    });
    paint(board, "fill", dialog ? "colorBgElevated" : "colorBgLayout");
    if (index === 0) board.interaction = { flow: screen.title };
    if (settled && (screen.role === "list" || screen.role === "detail"))
      board.interactions = [
        {
          trigger: "delay",
          delayMs: 0,
          condition: { variable: settled, operator: "equals", value: true },
          actions: [{ kind: "navigate", target: ids.get(empties[0].key)! }],
        },
      ];
    boardDoc.nodes.push(board);
    operations.push({ type: "create", node: board });
    function layer(
      type: "rectangle" | "text" | "vector",
      name: string,
      x: number,
      y: number,
      w: number,
      h: number,
    ) {
      const n = createNode(type, board.id);
      n.name = name;
      n.text = type === "text" ? name : "";
      Object.assign(n.style, {
        x,
        y,
        width: w,
        height: h,
        padding: 0,
        radius: 0,
        fillOpacity: type === "text" ? 0 : 1,
        fontFamily: "system-ui, -apple-system, sans-serif",
      });
      operations.push({ type: "create", node: n });
      return n;
    }
    function text(
      value: string,
      x: number,
      y: number,
      w: number,
      h: number,
      size: number,
      weight: number,
      color: Role,
    ) {
      const n = layer("text", value, x, y, w, h);
      Object.assign(n.style, {
        fontSize: size,
        fontWeight: weight,
        lineHeight: Math.ceil(size * 1.45),
      });
      paint(n, "color", color);
      return n;
    }
    function box(
      name: string,
      x: number,
      y: number,
      w: number,
      h: number,
      radius: number,
      role: Role,
    ) {
      const n = layer("rectangle", name, x, y, w, h);
      n.style.radius = radius;
      paint(n, "fill", role);
      return n;
    }
    function component(
      kind: "button" | "tag",
      variant: string,
      label: string,
      x: number,
      y: number,
      w: number,
      interaction?: Interaction,
    ) {
      const componentId = "antd-" + kind;
      const definition = library.components.find((c) => c.id === componentId)!;
      const placed = instantiateComponent(
        boardDoc,
        { ...library, components: [definition] },
        componentId,
        "Light-" + variant,
        board.id,
        { x: board.style.x + x, y: board.style.y + y },
      );
      for (const op of placed.operations)
        if (op.type === "create") {
          const n = op.node;
          if (n.id === placed.id) {
            n.name = label;
            n.style.width = w;
            delete n.variableModes;
            if (interaction) n.interaction = interaction;
            if (kind === "button") {
              n.text = label;
              if (n.control) n.control.label = label;
            }
          } else if (n.templateKey === "label") {
            n.name = label;
            n.text = label;
            n.style.width = w - 6;
          }
          operations.push(op);
        }
      stats.componentsInserted++;
    }
    const feedback = screen.role === "empty" || screen.role === "failure";
    let y = feedback
      ? Math.max(48, 176 - screen.rows.length * 16 - screen.actions.length * 12)
      : dialog
        ? 26
        : 44;
    if (feedback) {
      const error = screen.role === "failure";
      box(
        error ? "错误状态背景" : "空状态背景",
        (width - 64) / 2,
        y,
        64,
        64,
        32,
        error ? "colorErrorBg" : "colorPrimaryBg",
      );
      const icon = layer(
        "vector",
        error ? "未能提交" : "空列表",
        (width - 30) / 2,
        y + 17,
        30,
        30,
      );
      icon.style.fillOpacity = 0;
      icon.vector =
        iconToFormaVector(error ? "circle-alert" : "inbox") ?? undefined;
      for (const path of icon.vector?.paths ?? []) {
        delete path.fillColor;
        delete path.strokeColor;
      }
      paint(icon, "color", error ? "colorError" : "colorPrimary");
      y += 84;
    }
    if (screen.status) {
      const tone =
        screen.role === "failure"
          ? "Red"
          : screen.role === "empty"
            ? "Default"
            : "Blue";
      component(
        "tag",
        tone,
        screen.status,
        feedback
          ? (width - Math.max(64, screen.status.length * 14 + 16)) / 2
          : inset,
        y,
        Math.max(64, screen.status.length * 14 + 16),
      );
      y += 36;
    }
    const titleSize = dialog ? 23 : 30;
    const titleLines = Math.max(
      1,
      Math.ceil((screen.title.length * titleSize) / inner),
    );
    const titleH = titleLines * Math.ceil(titleSize * 1.45);
    const heading = text(
      screen.title,
      inset,
      y,
      inner,
      titleH,
      titleSize,
      650,
      "colorText",
    );
    if (feedback) heading.style.textAlign = "center";
    y += titleH + 8;
    if (screen.description) {
      const h = Math.max(
        24,
        Math.ceil((screen.description.length * 15) / inner) * 24,
      );
      const summary = text(
        screen.description,
        inset,
        y,
        inner,
        h,
        15,
        400,
        "colorTextSecondary",
      );
      if (feedback) summary.style.textAlign = "center";
      y += h + 12;
    }
    if (screen.rows.length) {
      y += 12;
      const heights = screen.rows.map((r) =>
        Math.max(
          50,
          Math.ceil((r.value.length * 15) / (inner - 134)) * 23 + 24,
        ),
      );
      box(
        "信息卡片",
        inset,
        y,
        inner,
        heights.reduce((a, b) => a + b),
        12,
        "colorBgBase",
      );
      screen.rows.forEach((r, i) => {
        const h = heights[i];
        text(
          r.label,
          inset + 14,
          y + 12,
          98,
          h - 16,
          14,
          400,
          "colorTextSecondary",
        );
        const v = text(
          r.value,
          inset + 114,
          y + 12,
          inner - 128,
          h - 16,
          15,
          550,
          "colorText",
        );
        v.style.textAlign = "right";
        y += h;
        if (i < screen.rows.length - 1)
          box("分隔线", inset + 14, y - 1, inner - 28, 1, 0, "colorSplit");
      });
    }
    y += 24;
    for (const a of screen.actions) {
      component(
        "button",
        (
          {
            primary: "Primary",
            secondary: "Default",
            danger: "Danger",
          } as const
        )[a.style] + "-Large",
        a.label,
        inset,
        y,
        inner,
        rule(a),
      );
      y += 52;
    }
    board.style.height = dialog ? y + 12 : Math.max(720, y + 32);
  }
  for (const op of operations)
    if (op.type === "create") {
      stats.created++;
      stats.tokensBound += Object.keys(op.node.variableBindings ?? {}).length;
    }
  const transaction = validateProposal(
    { document: doc, selection: null, prompt: "生成流程" },
    { baseRevision: doc.revision, operations },
  );
  const summary = `新增 ${screens.length} 个画板、${stats.componentsInserted} 个组件实例`;
  return {
    ...base,
    mode: "generate",
    summary,
    reply: plan.message || summary,
    createdRootIds: [...ids.values()],
    transaction,
  };
}

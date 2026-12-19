import { useState, useRef } from "react";
import "./prototype-inspector.css";
import {
  LocateFixed,
  ArrowUp,
  ArrowDown,
  Minus,
  Plus,
  Play,
  Trash2,
  Variable,
} from "lucide-react";
import type { EditorController } from "./useEditor";
import type { Interaction, PrototypeAction } from "../domain/prototype";
import {
  actionSchema,
  isSceneFrame,
  prototypeIssues,
} from "../domain/prototype";
import { resolveVariable } from "../domain/design-system";
import { variantFor } from "../domain/component-slots";
import { isLocked } from "../domain/tree";
import type { DesignNode } from "../domain/document";
import { DraftNumberInput } from "./GridTracks";
import { ColorField } from "./ColorField";

const labels: Record<PrototypeAction["kind"], string> = {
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
// Focus stays inside the edited branch, even when its last action is removed.
function focusAfterEdit(container: Element | null, selector: string) {
  if (!container) return;
  requestAnimationFrame(() => {
    if (!container.isConnected) return;
    const target = container.querySelector<HTMLElement>(selector);
    if (!target) return;
    target.focus({ preventScroll: true });
    const row = target.closest(".prototype-action, .prototype-settings");
    row?.scrollIntoView({ block: "nearest" });
    target.scrollIntoView({ block: "nearest" });
  });
}

type Value = string | number | boolean;
function ValueField({
  value,
  colorLabel,
  disabled = false,
  onChange,
}: {
  value: Value;
  colorLabel?: string;
  disabled?: boolean;
  onChange: (v: Value) => void;
}) {
  if (
    colorLabel &&
    typeof value === "string" &&
    /^#[0-9a-f]{6}$/i.test(value)
  ) {
    return (
      <ColorField
        disabled={disabled}
        label={colorLabel}
        color={value}
        allowAlpha={false}
        onChange={(hex) => onChange(hex)}
      />
    );
  }
  return typeof value === "boolean" ? (
    <select
      disabled={disabled}
      aria-label="值"
      value={String(value)}
      onChange={(e) => onChange(e.target.value === "true")}
    >
      <option value="true">真</option>
      <option value="false">假</option>
    </select>
  ) : (
    <input
      disabled={disabled}
      aria-label="值"
      key={String(value)}
      type={typeof value === "number" ? "number" : "text"}
      defaultValue={value}
      maxLength={typeof value === "string" ? 10000 : undefined}
      onBlur={(e) => {
        const v =
          typeof value === "number" ? e.target.valueAsNumber : e.target.value;
        if (typeof v === "number" && !Number.isFinite(v))
          e.currentTarget.value = String(value);
        else if (v !== value) onChange(v);
      }}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || !["Enter", "Escape"].includes(e.key))
          return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === "Escape") e.currentTarget.value = String(value);
        e.currentTarget.blur();
      }}
    />
  );
}
export function PrototypeInspector({
  editor: e,
  openVariables,
}: {
  editor: EditorController;
  openVariables: () => void;
}) {
  const [origin, setOrigin] = useState<{
    file: string;
    page: string;
    id: string;
  } | null>(null);
  const cancelledRef = useRef(false);
  const activePage = e.doc.activePage ?? e.doc.pages?.[0]?.id ?? "first";
  function reveal(page: string, id: string) {
    // Switching pages replaces history and would dismiss an active proposal.
    if (page !== activePage && e.previewRef?.current) return;
    const nodes =
      page === activePage
        ? e.doc.nodes
        : e.doc.pages?.find((p) => p.id === page)?.nodes;
    if (!nodes?.some((n) => n.id === id)) {
      setOrigin(null);
      e.setError("连线图层已不存在");
      return;
    }
    if (page !== activePage) e.switchPage(page);
    e.setSelection([id]);
    requestAnimationFrame(() => e.api.current?.fit([id]));
  }
  const node = e.selected.length === 1 ? e.selected[0] : undefined;
  const activeById = new Map(e.doc.nodes.map((n) => [n.id, n]));
  const boards = e.doc.nodes.filter(
    (n) => isSceneFrame(n, activeById) && !n.hidden,
  );
  const boardGroups = [
    {
      name:
        e.doc.pages?.find((p) => p.id === e.doc.activePage)?.name ?? "当前页面",
      id: activePage,
      nodes: boards,
    },
    ...(e.doc.pages ?? [])
      .filter((p) => p.nodes)
      .map((p) => {
        const pMap = new Map(p.nodes!.map((n) => [n.id, n]));
        return {
          name: p.name,
          id: p.id,
          nodes: p.nodes!.filter((n) => isSceneFrame(n, pMap) && !n.hidden),
        };
      }),
  ];
  const locate = (target: string) => {
    const group = boardGroups.find((p) => p.nodes.some((b) => b.id === target));
    if (group && node) {
      setOrigin({ file: e.doc.id, page: activePage, id: node.id });
      reveal(group.id, target);
    }
  };
  const flows = boardGroups.flatMap((group) =>
    group.nodes
      .filter((b) => b.interaction?.flow)
      .map((b) => ({ group, board: b })),
  );
  const targetBoards = boardGroups.flatMap((p) => p.nodes);
  const rule = node?.interaction ?? {};
  const change = rule.variantChange;
  const component =
    change &&
    e.doc.libraries?.[change.from.libraryId]?.components.find(
      (c) => c.id === change.from.componentId,
    );
  const states =
    component?.variants
      .filter((v) => v.id !== change?.from.variantId)
      .map((v) => ({
        name: v.name,
        ref: { ...change!.from, variantId: v.id },
      })) ?? [];
  if (change) {
    // Some local Figma snapshots store the destination as a separate symbol.
    const initial = variantFor(e.doc, change.from)?.nodes.find(
      (n) => !n.parentId,
    )?.interaction?.variantChange;
    for (const ref of [initial?.to, change.to]) {
      if (!ref || states.some((s) => s.ref.variantId === ref.variantId))
        continue;
      states.push({
        name: variantFor(e.doc, ref)?.name ?? "目标状态不可用",
        ref,
      });
    }
  }
  const extraRules = node?.interactions ?? [];
  const previewBlocked = Boolean(
    e.previewRef?.current && e.doc !== e.committed,
  );
  const disabled = previewBlocked || (!!node && isLocked(e.doc, node.id));
  const patch = (p: Partial<Interaction>) =>
    !disabled &&
    !e.previewRef?.current &&
    e.update({ interaction: { ...rule, ...p } });
  const updateExtraRules = (next: Interaction[]) =>
    !disabled &&
    !e.previewRef?.current &&
    e.update({ interactions: next.length ? next : undefined });
  const patchExtra = (ruleIndex: number, p: Partial<Interaction>) =>
    updateExtraRules(
      extraRules.map((item, idx) =>
        idx === ruleIndex ? { ...item, ...p } : item,
      ),
    );
  const addExtraInteraction = () => {
    const primaryTrigger = rule.trigger ?? "click";
    const nextTrigger: NonNullable<Interaction["trigger"]> =
      primaryTrigger === "hover" ? "click" : "hover";
    const board =
      targetBoards.find((b) => b.id !== node?.id) ?? targetBoards[0];
    const defaultAction: PrototypeAction = board
      ? { kind: "navigate", target: board.id }
      : { kind: "back" };
    updateExtraRules([
      ...extraRules,
      {
        trigger: nextTrigger,
        actions: [defaultAction],
      },
    ]);
  };
  return (
    <div className="page-inspector prototype-panel">
      {origin?.file === e.doc.id && (
        <button
          disabled={previewBlocked && origin.page !== activePage}
          onClick={() => {
            reveal(origin.page, origin.id);
            setOrigin(null);
          }}
        >
          返回连线来源
        </button>
      )}
      {flows.length > 0 && (
        <section className="prototype-flows">
          <details className="advanced-properties" open={!node}>
            <summary>全部流程起点 · {flows.length}</summary>
            {flows.map(({ group, board }) => (
              <button
                key={group.id + ":" + board.id}
                disabled={previewBlocked && group.id !== activePage}
                className="local-style-row"
                onClick={(ev) => {
                  const details = ev.currentTarget.closest("details");
                  if (details) details.open = false;
                  reveal(group.id, board.id);
                }}
              >
                <Play size={12} />
                <span className="truncate">{board.interaction!.flow}</span>
                {group.id !== activePage && (
                  <small className="truncate">{group.name}</small>
                )}
              </button>
            ))}
          </details>
        </section>
      )}
      {node ? (
        <fieldset aria-label={node.name + "的原型设置"} key={node.id}>
          <section className="prototype-settings">
            <div className="section-title">
              <span className="truncate" title={node.name}>
                {node.name}
              </span>
              {disabled && (
                <small>{previewBlocked ? "预览中" : "已锁定"}</small>
              )}
            </div>
            {isSceneFrame(node, activeById) && (
              <label className="prototype-field">
                流程起点
                <input
                  aria-label="流程名称"
                  key={node.id + rule.flow}
                  defaultValue={rule.flow ?? ""}
                  placeholder="输入流程名称"
                  maxLength={100}
                  disabled={disabled}
                  onBlur={(ev) => {
                    if (cancelledRef.current) {
                      cancelledRef.current = false;
                      return;
                    }
                    const flow = ev.target.value.trim() || undefined;
                    ev.currentTarget.value = flow ?? "";
                    if (flow !== rule.flow) patch({ flow });
                  }}
                  onKeyDown={(ev) => {
                    if (ev.nativeEvent.isComposing) return;
                    if (ev.key === "Escape" || ev.key === "Enter") {
                      ev.preventDefault();
                      ev.stopPropagation();
                      cancelledRef.current = ev.key === "Escape";
                      if (cancelledRef.current)
                        ev.currentTarget.value = rule.flow ?? "";
                      ev.currentTarget.blur();
                    }
                  }}
                />
              </label>
            )}
            {node.type === "frame" && (
              <label className="prototype-field">
                溢出滚动
                <select
                  aria-label="溢出滚动"
                  disabled={disabled}
                  value={rule.scroll ?? ""}
                  onChange={(ev) =>
                    patch({
                      scroll:
                        (ev.target.value as Interaction["scroll"]) || undefined,
                    })
                  }
                >
                  <option value="">无</option>
                  <option value="vertical">垂直</option>
                  <option value="horizontal">水平</option>
                  <option value="both">双向</option>
                </select>
              </label>
            )}
          </section>
          {change && (
            <section className="prototype-settings">
              <div className="section-title">切换组件状态</div>
              <label className="prototype-field">
                触发
                <select
                  aria-label="组件状态触发方式"
                  value={change.disabled ? "none" : change.trigger}
                  disabled={disabled}
                  onChange={(event) => {
                    const trigger = event.target.value;
                    patch({
                      variantChange:
                        trigger === "click" || trigger === "hover"
                          ? { ...change, trigger, disabled: undefined }
                          : { ...change, disabled: true },
                    });
                  }}
                >
                  <option value="hover">悬停时，移出恢复</option>
                  <option value="click">点击时</option>
                  <option value="none">停用</option>
                </select>
              </label>
              <label className="prototype-field">
                切换到
                <select
                  aria-label="目标组件状态"
                  value={change.to.variantId}
                  disabled={disabled || change.disabled}
                  onChange={(event) => {
                    const to = states.find(
                      (s) => s.ref.variantId === event.target.value,
                    )?.ref;
                    if (to) patch({ variantChange: { ...change, to } });
                  }}
                >
                  {states.map(({ name, ref }) => (
                    <option key={ref.variantId} value={ref.variantId}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </section>
          )}
          <section className="prototype-rule">
            <div className="section-title">
              {extraRules.length ? "交互 1" : "交互"}
              <button
                className="icon-btn icon-btn-sm"
                aria-label="管理原型变量"
                disabled={disabled}
                data-tip="管理原型变量"
                data-tip-desc="创建变量，用于条件判断或赋值"
                onClick={() => {
                  if (!e.previewRef?.current) openVariables();
                }}
              >
                <Variable size={14} />
              </button>
            </div>
            <RuleEditor
              key={node.id}
              editor={e}
              node={node}
              rule={rule}
              patch={patch}
              disabled={disabled}
              boardGroups={boardGroups}
              locate={locate}
            />
          </section>
          {extraRules.map((extra, rIdx) => {
            return (
              <section
                key={node.id + ":extra:" + rIdx}
                data-extra-rule={rIdx}
                className="prototype-rule"
              >
                <div className="section-title">
                  交互 {rIdx + 2}
                  <button
                    type="button"
                    className="icon-btn icon-btn-sm"
                    disabled={disabled}
                    aria-label={`删除交互 ${rIdx + 2}`}
                    data-tip="删除此交互"
                    onClick={(ev) => {
                      const fieldset = ev.currentTarget.closest("fieldset");
                      updateExtraRules(extraRules.filter((_, j) => j !== rIdx));
                      focusAfterEdit(
                        fieldset,
                        rIdx < extraRules.length - 1
                          ? `[data-extra-rule="${rIdx}"] .prototype-trigger`
                          : ".prototype-add",
                      );
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
                <RuleEditor
                  editor={e}
                  node={node}
                  rule={extra}
                  number={rIdx + 2}
                  patch={(p) => patchExtra(rIdx, p)}
                  disabled={disabled}
                  boardGroups={boardGroups}
                  locate={locate}
                />
              </section>
            );
          })}
          <section>
            <button
              type="button"
              className="prototype-add"
              aria-label="添加交互"
              disabled={disabled || extraRules.length >= 16}
              onClick={(ev) => {
                addExtraInteraction();
                focusAfterEdit(
                  ev.currentTarget.closest("fieldset"),
                  `[data-extra-rule="${extraRules.length}"] .prototype-trigger`,
                );
              }}
            >
              <Plus size={14} />
              添加交互
            </button>
          </section>
        </fieldset>
      ) : (
        <section className="prototype-empty">选择单个图层以编辑交互</section>
      )}
      {prototypeIssues(e.doc).map((issue, i) => (
        <p key={i} role="status">
          {issue}
        </p>
      ))}
    </div>
  );
}

function RuleEditor({
  editor: e,
  rule,
  patch,
  node,
  number,
  boardGroups,
  locate,
  disabled,
}: {
  editor: EditorController;
  rule: Interaction;
  node: DesignNode;
  number?: number;
  boardGroups: { id: string; name: string; nodes: DesignNode[] }[];
  locate(target: string): void;
  patch(change: Partial<Interaction>): void;
  disabled: boolean;
}) {
  const escapedLink = useRef<HTMLInputElement | null>(null);
  // Removing the last condition would also delete the alternate action list.
  const [pendingRemoval, setPendingRemoval] = useState<{
    rule: Interaction;
    source: HTMLInputElement | HTMLSelectElement;
  } | null>(null);
  function removeCondition() {
    patch({
      condition: undefined,
      requiresOnline: undefined,
      otherwise: undefined,
    });
  }
  function clearCondition(source: HTMLInputElement | HTMLSelectElement) {
    if (rule.otherwise?.length) setPendingRemoval({ rule, source });
    else removeCondition();
  }
  function closeConfirmation() {
    pendingRemoval?.source.focus();
    setPendingRemoval(null);
  }
  const label = (name: string) => (number ? `交互 ${number} ${name}` : name);
  const targetBoards = boardGroups.flatMap((p) => p.nodes);
  const controls = e.doc.nodes.filter((n) => n.control);
  const system = e.doc.designSystem;
  const vars = Object.values(system?.variables ?? {});
  const setType = (a: Extract<PrototypeAction, { kind: "set" }>) =>
    system?.variables[a.variable]?.type ?? typeof a.value;
  const variableType = (a: Extract<PrototypeAction, { variable: string }>) =>
    a.kind === "toggle"
      ? "boolean"
      : a.kind === "input"
        ? node.control
          ? typeof node.control.value
          : "boolean"
        : setType(a);
  const initial = (id: string) =>
    resolveVariable(system!, id, system!.activeModes);
  function make(kind: PrototypeAction["kind"]): PrototypeAction | undefined {
    const board =
      targetBoards.find((b) => b.id !== node?.id) ?? targetBoards[0];
    switch (kind) {
      case "navigate":
      case "overlay":
        return (
          board &&
          (kind === "navigate"
            ? { kind, target: board.id }
            : { kind, target: board.id, position: "center" })
        );
      case "scrollTo":
        return node && { kind, target: node.id };
      case "control":
        return (
          controls[0] && {
            kind,
            target: controls[0].id,
            value: controls[0].control!.value,
          }
        );
      case "input":
      case "toggle":
      case "set": {
        const v = vars.find((v) =>
          kind === "toggle"
            ? v.type === "boolean"
            : kind === "input"
              ? v.type ===
                (node?.control ? typeof node.control.value : "boolean")
              : true,
        );
        return (
          v &&
          (kind === "set"
            ? { kind, variable: v.id, value: initial(v.id) }
            : { kind, variable: v.id })
        );
      }
      case "openLink":
        return { kind, url: "https://example.com" };
      case "back":
      case "close":
      case "reset":
        return { kind };
    }
  }
  function sequence(key: "actions" | "otherwise") {
    const list = rule[key] ?? [];
    const replace = (i: number, a: PrototypeAction) =>
      patch({ [key]: list.map((old, j) => (j === i ? a : old)) });
    const onlineOnly = rule.requiresOnline && !rule.condition;
    const branch =
      key === "otherwise"
        ? onlineOnly
          ? "离线时"
          : "否则"
        : onlineOnly
          ? "联网时"
          : rule.condition
            ? "条件成立时"
            : "动作";
    const addLabel =
      number && key === "actions"
        ? `添加交互 ${number} 动作`
        : label(key === "otherwise" ? "添加否则动作" : "添加动作");
    const focusAction = (button: HTMLElement, index: number) =>
      focusAfterEdit(
        button.closest(".prototype-sequence"),
        index < 0
          ? ".prototype-add-action"
          : `[data-action-index="${index}"] select`,
      );
    const reorder = (button: HTMLElement, i: number, j: number) => {
      const next = list.slice();
      [next[i], next[j]] = [next[j], next[i]];
      patch({ [key]: next });
      focusAction(button, j);
    };
    return (
      <div
        role="group"
        aria-label={label(branch)}
        className="prototype-sequence"
      >
        <div className="section-title">
          {branch}
          <button
            type="button"
            className="prototype-add-action icon-btn icon-btn-sm"
            aria-label={addLabel}
            data-tip={branch === "动作" ? "添加动作" : `${branch} · 添加动作`}
            disabled={disabled || list.length >= 64}
            onClick={(ev) => {
              patch({ [key]: [...list, make("navigate") ?? { kind: "back" }] });
              focusAction(ev.currentTarget, list.length);
            }}
          >
            <Plus size={14} />
          </button>
        </div>
        {list.map((a, i) => (
          <div
            key={i}
            role="group"
            aria-label={`${branch} ${i + 1}`}
            className="prototype-action"
            data-action-index={i}
          >
            <div className="prototype-row prototype-action-type">
              <select
                disabled={disabled}
                aria-label={label("动作类型")}
                value={a.kind}
                onChange={(ev) => {
                  const next = make(ev.target.value as PrototypeAction["kind"]);
                  if (!next) return;
                  if (
                    (a.kind === "navigate" || a.kind === "overlay") &&
                    (next.kind === "navigate" || next.kind === "overlay") &&
                    targetBoards.some((n) => n.id === a.target)
                  )
                    next.target = a.target;
                  replace(i, next);
                }}
              >
                {Object.entries(labels).map(([k, name]) => (
                  <option
                    key={k}
                    value={k}
                    disabled={!make(k as PrototypeAction["kind"])}
                  >
                    {name}
                  </option>
                ))}
              </select>
              <button
                aria-label={label("上移动作")}
                className="icon-btn icon-btn-sm"
                data-tip="上移动作"
                disabled={disabled || i === 0}
                onClick={(ev) => reorder(ev.currentTarget, i, i - 1)}
              >
                <ArrowUp size={13} />
              </button>
              <button
                aria-label={label("下移动作")}
                className="icon-btn icon-btn-sm"
                data-tip="下移动作"
                disabled={disabled || i === list.length - 1}
                onClick={(ev) => reorder(ev.currentTarget, i, i + 1)}
              >
                <ArrowDown size={13} />
              </button>
              <button
                disabled={disabled}
                aria-label={number ? `删除交互 ${number} 动作` : "删除动作"}
                className="icon-btn icon-btn-sm"
                data-tip="删除动作"
                onClick={(ev) => {
                  patch({ [key]: list.filter((_, j) => j !== i) });
                  focusAction(ev.currentTarget, Math.min(i, list.length - 2));
                }}
              >
                <Minus size={13} />
              </button>
            </div>
            {a.kind === "openLink" && (
              <label className="prototype-field">
                链接
                <input
                  disabled={disabled}
                  aria-label={label("链接地址")}
                  type="url"
                  placeholder="https://example.com"
                  key={node.id + ":" + a.url}
                  defaultValue={a.url}
                  onBlur={(ev) => {
                    const input = ev.currentTarget;
                    if (escapedLink.current === input) {
                      escapedLink.current = null;
                      return;
                    }
                    const url = input.value.trim();
                    const candidate = { ...a, url };
                    if (!actionSchema.safeParse(candidate).success) {
                      input.value = a.url;
                      e.setError("请输入有效的 http:// 或 https:// 链接");
                      return;
                    }
                    input.value = url;
                    if (url !== a.url) replace(i, candidate);
                  }}
                  onKeyDown={(ev) => {
                    if (
                      ev.nativeEvent.isComposing ||
                      (ev.key !== "Enter" && ev.key !== "Escape")
                    )
                      return;
                    ev.preventDefault();
                    ev.stopPropagation();
                    if (ev.key === "Escape") {
                      escapedLink.current = ev.currentTarget;
                      ev.currentTarget.value = a.url;
                    }
                    ev.currentTarget.blur();
                  }}
                />
              </label>
            )}
            {"target" in a && (
              <div className="prototype-row prototype-field">
                目标
                <select
                  disabled={disabled}
                  aria-label={label("动作目标")}
                  value={a.target}
                  onChange={(ev) => {
                    const target = ev.target.value;
                    replace(
                      i,
                      a.kind === "control"
                        ? {
                            ...a,
                            target,
                            value: controls.find((n) => n.id === target)!
                              .control!.value,
                          }
                        : { ...a, target },
                    );
                  }}
                >
                  {!(
                    a.kind === "overlay" || a.kind === "navigate"
                      ? targetBoards
                      : a.kind === "control"
                        ? controls
                        : e.doc.nodes
                  ).some((n) => n.id === a.target) && (
                    <option value={a.target} disabled>
                      目标已删除
                    </option>
                  )}
                  {a.kind === "navigate" || a.kind === "overlay"
                    ? boardGroups
                        .filter((p) => p.nodes.length)
                        .map((p, idx) => (
                          <optgroup key={idx} label={p.name}>
                            {p.nodes.map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.name}
                              </option>
                            ))}
                          </optgroup>
                        ))
                    : (a.kind === "control" ? controls : e.doc.nodes).map(
                        (n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ),
                      )}
                </select>
                {(a.kind === "navigate" || a.kind === "overlay") && node && (
                  <button
                    className="icon-btn icon-btn-sm"
                    aria-label={label("定位目标画板")}
                    data-tip="定位目标画板"
                    data-tip-desc="在设计画布中查看连线目标"
                    disabled={
                      !targetBoards.some((b) => b.id === a.target) ||
                      (Boolean(
                        e.previewRef?.current && e.doc !== e.committed,
                      ) &&
                        !boardGroups[0].nodes.some((b) => b.id === a.target))
                    }
                    onClick={() => locate(a.target)}
                  >
                    <LocateFixed size={13} />
                  </button>
                )}
              </div>
            )}
            {(a.kind === "navigate" || a.kind === "overlay") && (
              <>
                <div className="prototype-row prototype-field">
                  转场
                  <select
                    disabled={disabled}
                    aria-label={label("转场动画")}
                    value={a.transition?.type ?? "instant"}
                    onChange={(ev) => {
                      const type = ev.target.value as NonNullable<
                        typeof a.transition
                      >["type"];
                      replace(i, {
                        ...a,
                        transition:
                          type === "instant"
                            ? undefined
                            : {
                                type,
                                direction:
                                  a.transition?.direction ??
                                  (a.kind === "overlay" ? "top" : "left"),
                                duration: a.transition?.duration ?? 300,
                                easing: a.transition?.easing ?? "ease-out",
                              },
                      });
                    }}
                  >
                    <option value="instant">瞬间切换</option>
                    <option value="dissolve">溶解淡入</option>
                    <option value="smart-animate">智能动画</option>
                    <option value="move-in">移入</option>
                    <option value="push">推入</option>
                    <option value="slide-in">滑入</option>
                  </select>
                  {a.transition && a.transition.type !== "instant" && (
                    <label className="prototype-duration property-field">
                      <DraftNumberInput
                        disabled={disabled}
                        aria-label={label("转场时长毫秒")}
                        min={0}
                        max={5000}
                        value={a.transition.duration ?? 300}
                        onCommit={(duration) =>
                          replace(i, {
                            ...a,
                            transition: { ...a.transition!, duration },
                          })
                        }
                      />
                      <small aria-hidden="true">ms</small>
                    </label>
                  )}
                </div>
                {a.transition && a.transition.type !== "instant" && (
                  <div className="prototype-row prototype-field prototype-motion">
                    动效
                    {!["smart-animate", "dissolve"].includes(
                      a.transition.type,
                    ) && (
                      <select
                        disabled={disabled}
                        aria-label={label("转场方向")}
                        value={a.transition.direction ?? "left"}
                        onChange={(ev) =>
                          replace(i, {
                            ...a,
                            transition: {
                              ...a.transition!,
                              direction: ev.target.value as
                                "left" | "right" | "top" | "bottom",
                            },
                          })
                        }
                      >
                        <option value="left">向左</option>
                        <option value="right">向右</option>
                        <option value="top">向上</option>
                        <option value="bottom">向下</option>
                      </select>
                    )}
                    <select
                      disabled={disabled}
                      aria-label={label("缓动曲线")}
                      value={a.transition.easing ?? "ease-out"}
                      onChange={(ev) =>
                        replace(i, {
                          ...a,
                          transition: {
                            ...a.transition!,
                            easing: ev.target.value as
                              "linear" | "ease-out" | "ease-in-out",
                          },
                        })
                      }
                    >
                      <option value="ease-out">缓出</option>
                      <option value="ease-in-out">缓入缓出</option>
                      <option value="linear">线性</option>
                    </select>
                  </div>
                )}
              </>
            )}
            {a.kind === "navigate" && (
              <label className="prototype-check">
                <input
                  aria-label={label("重置目标滚动位置")}
                  disabled={disabled}
                  type="checkbox"
                  checked={!!a.resetScroll}
                  onChange={(ev) =>
                    replace(i, { ...a, resetScroll: ev.target.checked })
                  }
                />
                重置目标滚动位置
              </label>
            )}
            {a.kind === "overlay" && (
              <label className="prototype-field">
                浮层位置
                <select
                  disabled={disabled}
                  aria-label={label("浮层位置")}
                  value={a.position}
                  onChange={(ev) =>
                    replace(i, {
                      ...a,
                      position: ev.target.value as typeof a.position,
                    })
                  }
                >
                  <option value="center">居中</option>
                  <option value="bottom">底部</option>
                </select>
              </label>
            )}
            {a.kind === "set" && (
              <label className="prototype-field">
                赋值类型
                <select
                  disabled={disabled}
                  aria-label={label("赋值类型")}
                  value={setType(a)}
                  onChange={(ev) => {
                    const first = vars.find((v) => v.type === ev.target.value);
                    if (first)
                      replace(i, {
                        ...a,
                        variable: first.id,
                        value: initial(first.id),
                      });
                  }}
                >
                  {[...new Set(vars.map((v) => v.type))].map((type) => (
                    <option key={type} value={type}>
                      {
                        {
                          color: "颜色",
                          string: "文本",
                          number: "数值",
                          boolean: "布尔",
                        }[type]
                      }
                    </option>
                  ))}
                </select>
              </label>
            )}
            {"variable" in a && (
              <label className="prototype-field">
                目标变量
                <select
                  disabled={disabled}
                  aria-label={label("目标变量")}
                  value={a.variable}
                  onChange={(ev) => {
                    const variable = ev.target.value;
                    replace(
                      i,
                      a.kind === "set"
                        ? { ...a, variable, value: initial(variable) }
                        : { ...a, variable },
                    );
                  }}
                >
                  {system?.variables[a.variable]?.type !== variableType(a) && (
                    <option value={a.variable} disabled>
                      变量不可用
                    </option>
                  )}
                  {vars
                    .filter((v) => v.type === variableType(a))
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {"value" in a && (
              <div className="prototype-field">
                值
                <ValueField
                  disabled={disabled}
                  value={a.value}
                  colorLabel={
                    "variable" in a &&
                    system?.variables[a.variable]?.type === "color"
                      ? label("赋值")
                      : undefined
                  }
                  onChange={(value) => replace(i, { ...a, value })}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    );
  }
  return (
    <>
      <div className="prototype-settings">
        <div className="prototype-row prototype-field">
          触发方式
          {number || !node.control || node.control.kind === "button" ? (
            <>
              <select
                aria-label={label("触发方式")}
                disabled={disabled}
                className="prototype-trigger"
                value={rule.trigger ?? "click"}
                onChange={(ev) => {
                  const trigger = ev.target.value as NonNullable<
                    Interaction["trigger"]
                  >;
                  patch({
                    trigger: trigger === "click" ? undefined : trigger,
                    ...(trigger === "delay"
                      ? { delayMs: rule.delayMs ?? 1000 }
                      : { delayMs: undefined }),
                  });
                }}
              >
                <option value="click">点击时</option>
                <option value="hover">悬停时</option>
                <option value="delay">延迟后</option>
              </select>
              {rule.trigger === "delay" && (
                <label className="prototype-duration property-field">
                  <DraftNumberInput
                    aria-label={label("延迟毫秒")}
                    disabled={disabled}
                    min={0}
                    max={60000}
                    step={1}
                    value={rule.delayMs ?? 1000}
                    onCommit={(delayMs) => patch({ delayMs })}
                  />
                  <small aria-hidden="true">ms</small>
                </label>
              )}
            </>
          ) : (
            <span>值变化时</span>
          )}
        </div>
        <label className="prototype-field">
          变量条件
          <select
            disabled={disabled || (!vars.length && !rule.condition)}
            aria-label={label("条件变量")}
            value={rule.condition?.variable ?? ""}
            onChange={(ev) => {
              const id = ev.target.value;
              if (!id && !rule.requiresOnline) clearCondition(ev.currentTarget);
              else
                patch({
                  condition: id
                    ? { variable: id, operator: "equals", value: initial(id) }
                    : undefined,
                });
            }}
          >
            <option value="">
              {!vars.length && !rule.condition ? "暂无变量" : "无"}
            </option>
            {rule.condition &&
              !vars.some((v) => v.id === rule.condition?.variable) && (
                <option value={rule.condition.variable} disabled>
                  变量已删除
                </option>
              )}
            {vars.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        {rule.condition && (
          <div className="prototype-row prototype-test">
            <select
              disabled={disabled}
              aria-label={label("比较方式")}
              value={rule.condition.operator}
              onChange={(ev) =>
                patch({
                  condition: {
                    ...rule.condition!,
                    operator: ev.target.value as NonNullable<
                      Interaction["condition"]
                    >["operator"],
                  },
                })
              }
            >
              <option value="equals">等于</option>
              <option value="different">不等于</option>
              {typeof rule.condition.value === "number" && (
                <>
                  <option value="greater">大于</option>
                  <option value="less">小于</option>
                </>
              )}
            </select>
            <ValueField
              disabled={disabled}
              value={rule.condition.value}
              colorLabel={
                system?.variables[rule.condition.variable]?.type === "color"
                  ? label("条件")
                  : undefined
              }
              onChange={(value) =>
                patch({ condition: { ...rule.condition!, value } })
              }
            />
          </div>
        )}
        <label className="prototype-check">
          <input
            aria-label={label("需要联网")}
            type="checkbox"
            disabled={disabled}
            checked={!!rule.requiresOnline}
            onChange={(ev) => {
              if (!ev.target.checked && !rule.condition)
                clearCondition(ev.currentTarget);
              else
                patch({ requiresOnline: ev.target.checked ? true : undefined });
            }}
          />
          需要联网
        </label>
        {pendingRemoval?.rule === rule && !disabled && (
          <div
            className="prototype-confirm"
            onKeyDown={(ev) => {
              if (ev.key !== "Escape") return;
              ev.preventDefault();
              ev.stopPropagation();
              closeConfirmation();
            }}
          >
            <span role="status">
              取消条件将一并删除 {rule.otherwise?.length} 个备用动作。
            </span>
            <button type="button" autoFocus onClick={closeConfirmation}>
              取消
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                closeConfirmation();
                removeCondition();
              }}
            >
              确认删除
            </button>
          </div>
        )}
      </div>
      {sequence("actions")}
      {(rule.condition || rule.requiresOnline) && sequence("otherwise")}
    </>
  );
}

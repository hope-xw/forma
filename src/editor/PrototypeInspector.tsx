import { useState, useRef } from "react";
import "./prototype-inspector.css";
import {
  LocateFixed,
  MoveUp,
  MoveDown,
  Minus,
  Plus,
  ChevronRight,
  Trash2,
  Variable,
} from "./icons";
import type { EditorController } from "./useEditor";
import type { Interaction, PrototypeAction } from "../domain/prototype";
import {
  actionSchema,
  isSceneFrame,
  hiddenSceneFrame,
  prototypeIssues,
} from "../domain/prototype";

import { variantFor } from "../domain/component-slots";
import { isLocked } from "../domain/tree";
import type { DesignNode } from "../domain/document";
import { DraftNumberInput } from "./GridTracks";
import {
  labels,
  ValueField,
  PrototypeComposer,
  actionCatalog,
  TargetOptions,
  type Catalog,
  triggerName,
} from "./PrototypeComposer";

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
    (n) => isSceneFrame(n, activeById) && !hiddenSceneFrame(n, activeById),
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
          nodes: p.nodes!.filter(
            (n) => isSceneFrame(n, pMap) && !hiddenSceneFrame(n, pMap),
          ),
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
  const catalog = node ? actionCatalog(e.doc, node, boardGroups) : undefined;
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
  const [draft, setDraft] = useState<{ node: DesignNode; slot: string } | null>(
    null,
  );
  // A draft belongs to the current selection only. Revisiting a previous
  // layer must not resurrect an empty composer or take focus from the tree.
  if (draft && draft.node !== node) setDraft(null);
  const drafting = draft?.node === node ? draft?.slot : null;
  const openDraft = (slot: string | null) =>
    setDraft(node && slot ? { node, slot } : null);
  const [flowsOpen, setFlowsOpen] = useState<boolean | null>(null);
  const selectedIssues = node ? prototypeIssues(e.doc, node.id) : [];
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
          <details
            className="advanced-properties"
            open={flowsOpen ?? !node}
            onToggle={(ev) => setFlowsOpen(ev.currentTarget.open)}
          >
            <summary>全部流程起点 · {flows.length}</summary>
            {flows.map(({ group, board }) => (
              <button
                key={group.id + ":" + board.id}
                disabled={previewBlocked && group.id !== activePage}
                className="local-style-row"
                aria-current={board.id === node?.id ? "location" : undefined}
                data-tip="定位流程起点"
                data-tip-desc={group.name + " / " + board.name}
                onClick={() => reveal(group.id, board.id)}
              >
                <LocateFixed size={14} />
                <span className="truncate">{board.interaction!.flow}</span>
                {group.id !== activePage && (
                  <small className="truncate">{group.name}</small>
                )}
              </button>
            ))}
          </details>
        </section>
      )}
      {node && catalog ? (
        <fieldset
          aria-label={node.name + "的原型设置"}
          key={JSON.stringify([e.doc.id, activePage, node.id])}
        >
          <section className="prototype-settings">
            <div className="section-title">
              <span className="truncate" title={node.name}>
                {node.name}
              </span>
              {node.hidden && <small>已隐藏</small>}
              {disabled && (
                <small>{previewBlocked ? "预览中" : "已锁定"}</small>
              )}
            </div>
            {(node.type === "section" || node.type === "slice") && (
              <small>
                {node.type === "section" ? "分区" : "切片"}
                不参与原型播放。请选择画板或画板内的图层设置交互。
              </small>
            )}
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
          {[rule, ...extraRules].map((item, index) => (
            <RuleEditor
              key={node.id + ":" + index}
              editor={e}
              node={node}
              rule={item}
              number={index ? index + 1 : undefined}
              patch={index ? (p) => patchExtra(index - 1, p) : patch}
              disabled={disabled}
              catalog={catalog}
              creating={
                drafting === index + "/actions"
                  ? "actions"
                  : drafting === index + "/otherwise"
                    ? "otherwise"
                    : null
              }
              setCreating={(key) => openDraft(key ? index + "/" + key : null)}
              locate={locate}
              openVariables={openVariables}
              remove={() =>
                updateExtraRules(extraRules.filter((_, j) => j !== index - 1))
              }
            />
          ))}
          <AddInteraction
            catalog={catalog}
            creating={drafting === "extra"}
            setCreating={(flag) => openDraft(flag ? "extra" : null)}
            disabled={disabled || extraRules.length >= 16}
            add={(interaction) =>
              updateExtraRules([...extraRules, interaction])
            }
          />
        </fieldset>
      ) : (
        <section className="prototype-empty">
          {e.selected.length > 1
            ? "一次只能编辑一个图层"
            : "选择图层以设置交互"}
        </section>
      )}
      {[...new Set(selectedIssues)].map((issue, i) => (
        <p key={i} role="status">
          {issue.replace(/缺少变量 .+$/, "变量已删除，请重新选择变量")}
        </p>
      ))}
    </div>
  );
}

function AddInteraction({
  catalog,
  disabled,
  add,
  creating,
  setCreating,
}: {
  catalog: Catalog;
  disabled: boolean;
  add(rule: Interaction): void;
  creating: boolean;
  setCreating(flag: boolean): void;
}) {
  const section = useRef<HTMLElement>(null);
  const count = catalog.node.interactions?.length ?? 0;
  return (
    <section ref={section}>
      {creating && !disabled ? (
        <PrototypeComposer
          catalog={catalog}
          createRule
          cancel={() => {
            setCreating(false);
            focusAfterEdit(section.current, ".prototype-add");
          }}
          submit={(action, trigger, delayMs) => {
            setCreating(false);
            add({ trigger, delayMs, actions: [action] });
            focusAfterEdit(
              section.current?.closest("fieldset") ?? null,
              `[data-extra-rule="${count}"] .prototype-trigger`,
            );
          }}
        />
      ) : (
        <button
          type="button"
          className="prototype-add"
          aria-label="添加交互"
          disabled={disabled}
          onClick={() => setCreating(true)}
        >
          <Plus size={14} />
          添加交互
        </button>
      )}
      {count >= 16 && <small>最多添加 16 条附加交互</small>}
    </section>
  );
}

function RuleEditor({
  editor: e,
  rule,
  patch,
  node,
  number,
  catalog,
  creating,
  setCreating,
  locate,
  openVariables,
  remove,
  disabled,
}: {
  editor: EditorController;
  rule: Interaction;
  node: DesignNode;
  number?: number;
  catalog: Catalog;
  creating: "actions" | "otherwise" | null;
  setCreating(key: "actions" | "otherwise" | null): void;
  openVariables(): void;
  remove(): void;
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
  const {
    boardGroups,
    targets: targetBoards,
    controls,
    system,
    vars,
    initial,
    make,
  } = catalog;
  const [collapsed, setCollapsed] = useState(false);
  const [folded, setFolded] = useState({ actions: false, otherwise: false });
  // Remount edited rows on structural changes. Two actions can have identical
  // serialized values while only one has an invalid, uncommitted number.
  const [version, setVersion] = useState({ actions: 0, otherwise: 0 });
  const [deleting, setDeleting] = useState<Interaction | null>(null);
  const section = useRef<HTMLElement>(null);
  const remember = useRef<
    Record<
      "actions" | "otherwise",
      { resetScroll?: boolean; position?: "center" | "bottom" }[]
    >
  >({ actions: [], otherwise: [] });
  const length = (rule.actions?.length ?? 0) + (rule.otherwise?.length ?? 0);
  const heading = number
    ? "交互 " + number
    : node.interactions?.length
      ? "交互 1"
      : "交互";
  const first = rule.actions?.[0] ?? rule.otherwise?.[0];
  const destination =
    first &&
    ("target" in first
      ? (catalog.byId.get(first.target)?.name ??
        catalog.targets.find((n) => n.id === first.target)?.name)
      : "variable" in first
        ? system?.variables[first.variable]?.name
        : undefined);
  const trigger = rule.trigger ?? "click";
  const when =
    trigger === "delay"
      ? "延迟 " + (rule.delayMs ?? 1000) + " ms"
      : triggerName(node, trigger);
  const summary = [
    when,
    first ? labels[first.kind] : "未设置动作",
    destination,
    length > 1 ? "+" + (length - 1) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const progress = node.control?.kind === "progress";
  const invalidTrigger = progress && trigger === "click";
  const deleteRule = () => {
    setDeleting(null);
    setCreating(null);
    setPendingRemoval(null);
    remove();
    focusAfterEdit(
      section.current?.closest("fieldset") ?? null,
      number && number <= (node.interactions?.length ?? 0)
        ? `[data-extra-rule="${number - 2}"] .prototype-disclosure`
        : ".prototype-add",
    );
  };
  const setType = (a: Extract<PrototypeAction, { kind: "set" }>) =>
    system?.variables[a.variable]?.type ?? typeof a.value;
  const variableType = (a: Extract<PrototypeAction, { variable: string }>) =>
    a.kind === "toggle"
      ? "boolean"
      : a.kind === "input"
        ? catalog.inputType
        : setType(a);
  function sequence(key: "actions" | "otherwise") {
    const list = rule[key] ?? [];
    const memory = remember.current[key];
    const hidden = folded[key] && list.length > 1;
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
      [memory[i], memory[j]] = [memory[j], memory[i]];
      setVersion({ ...version, [key]: version[key] + 1 });
      patch({ [key]: next });
      focusAction(button, j);
    };
    return (
      <div
        role="group"
        aria-label={label(branch)}
        className="prototype-sequence"
        data-branch={key}
      >
        <div className="section-title">
          {list.length > 1 ? (
            <button
              type="button"
              className="prototype-disclosure"
              aria-expanded={!hidden}
              onClick={() => {
                if (creating === key) setCreating(null);
                setFolded({ ...folded, [key]: !hidden });
              }}
            >
              <ChevronRight size={14} />
              {branch} · {list.length}
            </button>
          ) : (
            branch
          )}
          <button
            type="button"
            className="prototype-add-action icon-btn icon-btn-sm"
            aria-label={addLabel}
            data-tip={branch === "动作" ? "添加动作" : `${branch} · 添加动作`}
            disabled={disabled || list.length >= 64 || invalidTrigger}
            aria-expanded={creating === key}
            onClick={(ev) => {
              setCreating(creating === key ? null : key);
              setFolded({ ...folded, [key]: false });
              if (creating !== key)
                focusAfterEdit(
                  ev.currentTarget.closest(".prototype-sequence"),
                  ".prototype-composer select",
                );
            }}
          >
            <Plus size={14} />
          </button>
        </div>
        {list.length >= 64 && <small>每个分支最多设置 64 个动作</small>}
        {creating === key && !disabled && !hidden && !invalidTrigger && (
          <PrototypeComposer
            key={key}
            catalog={catalog}
            cancel={() => {
              setCreating(null);
              focusAfterEdit(
                section.current,
                `[data-branch="${key}"] .prototype-add-action`,
              );
            }}
            submit={(action) => {
              setCreating(null);
              patch({ [key]: [...list, action] });
              focusAfterEdit(
                section.current,
                `[data-branch="${key}"] [data-action-index="${list.length}"] select`,
              );
            }}
          />
        )}
        {!hidden &&
          list.map((a, i) => (
            <div
              key={key + ":" + version[key] + ":" + i}
              role="group"
              aria-label={`${branch} ${i + 1}`}
              className="prototype-action"
              data-action-index={i}
            >
              <div className="prototype-row prototype-action-type">
                {list.length > 1 && (
                  <small className="prototype-index">{i + 1}</small>
                )}
                <select
                  disabled={disabled}
                  aria-label={label("动作类型")}
                  value={a.kind}
                  onChange={(ev) => {
                    const next = make(
                      ev.target.value as PrototypeAction["kind"],
                    );
                    if (!next) return;
                    if (
                      (a.kind === "navigate" || a.kind === "overlay") &&
                      (next.kind === "navigate" || next.kind === "overlay") &&
                      targetBoards.some((n) => n.id === a.target)
                    ) {
                      next.target = a.target;
                      if (a.transition) next.transition = a.transition;
                      const previous = memory[i] ?? {};
                      if (a.kind === "navigate")
                        previous.resetScroll = a.resetScroll;
                      else previous.position = a.position;
                      if (next.kind === "navigate") {
                        if (previous.resetScroll !== undefined)
                          next.resetScroll = previous.resetScroll;
                      } else next.position = previous.position ?? "center";
                      memory[i] = previous;
                    } else memory[i] = {};
                    replace(i, next);
                  }}
                >
                  {Object.entries(labels).map(([k, name]) => (
                    <option
                      key={k}
                      value={k}
                      disabled={
                        !catalog.available.includes(
                          k as PrototypeAction["kind"],
                        )
                      }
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
                  <MoveUp size={13} />
                </button>
                <button
                  aria-label={label("下移动作")}
                  className="icon-btn icon-btn-sm"
                  data-tip="下移动作"
                  disabled={disabled || i === list.length - 1}
                  onClick={(ev) => reorder(ev.currentTarget, i, i + 1)}
                >
                  <MoveDown size={13} />
                </button>
                <button
                  disabled={disabled}
                  aria-label={number ? `删除交互 ${number} 动作` : "删除动作"}
                  className="icon-btn icon-btn-sm"
                  data-tip="删除动作"
                  onClick={(ev) => {
                    memory.splice(i, 1);
                    setVersion({ ...version, [key]: version[key] + 1 });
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
                        {catalog.byId.has(a.target) ||
                        e.doc.pages?.some((p) =>
                          p.nodes?.some((item) => item.id === a.target),
                        )
                          ? "目标不可用"
                          : "目标已删除"}
                      </option>
                    )}
                    <TargetOptions catalog={catalog} kind={a.kind} />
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
                              ? { ...a.transition, type }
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
                          feedback="inline"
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
                      const first = vars.find(
                        (v) => v.type === ev.target.value,
                      );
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
                    {system?.variables[a.variable]?.type !==
                      variableType(a) && (
                      <option value={a.variable} disabled>
                        {a.kind === "input" &&
                        node.control?.kind === "button" &&
                        system?.variables[a.variable]?.type ===
                          typeof node.control.value
                          ? catalog.variableName(system.variables[a.variable]) +
                            "（旧绑定）"
                          : "变量不可用"}
                      </option>
                    )}
                    {vars
                      .filter((v) => v.type === variableType(a))
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {catalog.variableName(v)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {a.kind === "input" &&
                node.control?.kind === "button" &&
                system?.variables[a.variable]?.type ===
                  typeof node.control.value &&
                typeof node.control.value !== "boolean" && (
                  <small>
                    旧绑定仍写入按钮原值「{String(node.control.value)}
                    」。改选布尔变量后写入「真」。
                  </small>
                )}
              {"value" in a && (
                <div className="prototype-field">
                  值
                  <ValueField
                    disabled={disabled}
                    key={JSON.stringify([
                      a.kind,
                      a.kind === "control" ? a.target : a.variable,
                      a.value,
                    ])}
                    control={
                      a.kind === "control"
                        ? catalog.byId.get(a.target)?.control
                        : undefined
                    }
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
    <section
      ref={section}
      data-extra-rule={number ? number - 2 : undefined}
      className="prototype-rule"
    >
      <div className="section-title">
        <button
          type="button"
          className="prototype-disclosure"
          aria-expanded={!collapsed}
          aria-label={heading}
          title={collapsed ? summary : undefined}
          onClick={() => {
            setCollapsed(!collapsed);
            setPendingRemoval(null);
            setCreating(null);
            setDeleting(null);
          }}
        >
          <ChevronRight size={14} />
          {heading}
        </button>
        {number ? (
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            disabled={disabled}
            aria-label={"删除交互 " + number}
            data-tip="删除此交互"
            onClick={() => {
              if (length > 1 || rule.otherwise?.length) setDeleting(rule);
              else deleteRule();
            }}
          >
            <Trash2 size={14} />
          </button>
        ) : (
          <button
            type="button"
            className="icon-btn icon-btn-sm"
            disabled={disabled}
            aria-label="管理原型变量"
            data-tip="管理原型变量"
            data-tip-desc="创建变量，用于条件判断或赋值"
            onClick={() => {
              if (!e.previewRef?.current) openVariables();
            }}
          >
            <Variable size={14} />
          </button>
        )}
      </div>
      {deleting === rule && !disabled && (
        <div
          className="prototype-confirm"
          onKeyDown={(ev) => {
            if (ev.key === "Escape") {
              ev.preventDefault();
              ev.stopPropagation();
              setDeleting(null);
              focusAfterEdit(section.current, ".section-title .icon-btn");
            }
          }}
        >
          <span role="status">
            将删除「{heading}」中的 {length} 个动作，确认继续？
          </span>
          <button
            type="button"
            autoFocus
            onClick={() => {
              setDeleting(null);
              focusAfterEdit(section.current, ".section-title .icon-btn");
            }}
          >
            取消
          </button>
          <button type="button" className="danger" onClick={deleteRule}>
            确认删除
          </button>
        </div>
      )}
      {collapsed ? (
        <button
          type="button"
          className="prototype-summary"
          title={summary}
          onClick={() => {
            setCollapsed(false);
            focusAfterEdit(
              section.current,
              ".section-title .prototype-disclosure",
            );
          }}
        >
          {summary}
        </button>
      ) : (
        <>
          <div className="prototype-settings">
            <div className="prototype-row prototype-field">
              触发方式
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
                    delayMs:
                      trigger === "delay"
                        ? (rule.delayMs ?? 1000)
                        : rule.delayMs,
                  });
                }}
              >
                <option value="click" disabled={progress}>
                  {invalidTrigger ? "选择触发方式" : triggerName(node, "click")}
                </option>
                <option value="hover">悬停时</option>
                <option value="delay">延迟后</option>
              </select>
              {rule.trigger === "delay" && (
                <label className="prototype-duration property-field">
                  <DraftNumberInput
                    feedback="inline"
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
            </div>
            {invalidTrigger && (
              <small>进度条为只读控件，可使用悬停或延迟触发。</small>
            )}
            <label className="prototype-field">
              变量条件
              <select
                disabled={disabled || (!vars.length && !rule.condition)}
                aria-label={label("条件变量")}
                value={rule.condition?.variable ?? ""}
                onChange={(ev) => {
                  const id = ev.target.value;
                  if (!id && !rule.requiresOnline)
                    clearCondition(ev.currentTarget);
                  else
                    patch({
                      condition: id
                        ? {
                            variable: id,
                            operator: "equals",
                            value: initial(id),
                          }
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
                    {catalog.variableName(v)}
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
                  key={JSON.stringify([
                    rule.condition.variable,
                    rule.condition.value,
                  ])}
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
                    patch({
                      requiresOnline: ev.target.checked ? true : undefined,
                    });
                }}
              />
              需要联网
            </label>
            {rule.condition && rule.requiresOnline && (
              <small>需联网且满足变量条件，否则执行备用动作。</small>
            )}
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
          {(rule.condition ||
            rule.requiresOnline ||
            !!rule.otherwise?.length) &&
            sequence("otherwise")}
        </>
      )}
    </section>
  );
}

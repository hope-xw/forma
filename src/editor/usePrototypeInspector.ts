import { usePanelIntent } from "./usePanelIntent";
import {
  actionSchema,
  hiddenSceneFrame,
  isSceneFrame,
  prototypeIssues,
  type Interaction,
  type PrototypeAction,
} from "../domain/prototype";

import {
  actionCatalog,
  labels,
  triggerName,
  type Catalog,
} from "./prototype-catalog";
import { useState, useRef } from "react";
import type { EditorController } from "./useEditor";

import { variantFor } from "../domain/component-slots";
import { isLocked } from "../domain/tree";
import type { DesignNode } from "../domain/document";

export type PrototypeInspectorProps = {
  editor: EditorController;
  openVariables: () => void;
};
export function usePrototypeInspector({
  editor: e,
  openVariables,
}: PrototypeInspectorProps) {
  const origin = e.prototypeOrigin,
    setOrigin = e.setPrototypeOrigin;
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
  usePanelIntent(["flows", "addInteraction", "origin"], (id) => {
    if (id === "flows") setFlowsOpen(true);
    if (id === "addInteraction" && !disabled) openDraft("extra");
    if (id === "origin" && origin) {
      reveal(origin.page, origin.id);
      setOrigin(null);
    }
  });
  const selectedIssues = node ? prototypeIssues(e.doc, node.id) : [];
  function finishFlowName(ev: React.FocusEvent<HTMLInputElement>) {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    const flow = ev.target.value.trim() || undefined;
    ev.currentTarget.value = flow ?? "";
    if (flow !== rule.flow) patch({ flow });
  }
  function handleFlowNameKey(ev: React.KeyboardEvent<HTMLInputElement>) {
    if (ev.nativeEvent.isComposing) return;
    if (ev.key === "Escape" || ev.key === "Enter") {
      ev.preventDefault();
      ev.stopPropagation();
      cancelledRef.current = ev.key === "Escape";
      if (cancelledRef.current) ev.currentTarget.value = rule.flow ?? "";
      ev.currentTarget.blur();
    }
  }
  function changeVariantTrigger(event: React.ChangeEvent<HTMLSelectElement>) {
    if (!change) return;
    const trigger = event.target.value;
    patch({
      variantChange:
        trigger === "click" || trigger === "hover"
          ? { ...change, trigger, disabled: undefined }
          : { ...change, disabled: true },
    });
  }
  return {
    selectVariant(id: string) {
      if (!change) return;
      const to = states.find((s) => s.ref.variantId === id)?.ref;
      if (to) patch({ variantChange: { ...change, to } });
    },

    returnToOrigin() {
      if (!origin) return;
      reveal(origin.page, origin.id);
      setOrigin(null);
    },

    changeVariantTrigger,
    finishFlowName,
    handleFlowNameKey,
    e,
    openVariables,
    origin,
    setOrigin,
    activePage,
    reveal,
    node,
    activeById,
    locate,
    flows,
    catalog,
    rule,
    change,
    states,
    extraRules,
    previewBlocked,
    disabled,
    patch,
    updateExtraRules,
    patchExtra,
    drafting,
    openDraft,
    flowsOpen,
    setFlowsOpen,
    selectedIssues,
  };
}

// Focus stays inside the edited branch, even when its last action is removed.
export function focusAfterEdit(container: Element | null, selector: string) {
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

export type AddInteractionProps = {
  catalog: Catalog;
  disabled: boolean;
  add(rule: Interaction): void;
  creating: boolean;
  setCreating(flag: boolean): void;
};
export function useAddInteraction({
  catalog,
  disabled,
  add,
  creating,
  setCreating,
}: AddInteractionProps) {
  const section = useRef<HTMLElement>(null);
  const count = catalog.node.interactions?.length ?? 0;
  function submitInteraction(
    action: PrototypeAction,
    trigger: Interaction["trigger"],
    delayMs: number | undefined,
  ) {
    setCreating(false);
    add({ trigger, delayMs, actions: [action] });
    focusAfterEdit(
      section.current?.closest("fieldset") ?? null,
      `[data-extra-rule="${count}"] .prototype-trigger`,
    );
  }
  return {
    cancelNewInteraction() {
      setCreating(false);
      focusAfterEdit(section.current, ".prototype-add");
    },
    submitInteraction,
    catalog,
    disabled,
    creating,
    setCreating,
    section,
    count,
  };
}

export type RuleEditorProps = {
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
};
export function useRuleEditor({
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
}: RuleEditorProps) {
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
  function sequenceActions(key: "actions" | "otherwise") {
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
    const reorder = (
      event: React.MouseEvent<HTMLElement>,
      i: number,
      j: number,
    ) => {
      const button = event.currentTarget;
      const next = list.slice();
      [next[i], next[j]] = [next[j], next[i]];
      [memory[i], memory[j]] = [memory[j], memory[i]];
      setVersion({ ...version, [key]: version[key] + 1 });
      patch({ [key]: next });
      focusAction(button, j);
    };
    const toggleList = () => {
      if (creating === key) setCreating(null);
      setFolded({ ...folded, [key]: !hidden });
    };
    const openComposer = (ev: React.MouseEvent<HTMLButtonElement>) => {
      setCreating(creating === key ? null : key);
      setFolded({ ...folded, [key]: false });
      if (creating !== key)
        focusAfterEdit(
          ev.currentTarget.closest(".prototype-sequence"),
          ".prototype-composer select",
        );
    };
    const cancelComposer = () => {
      setCreating(null);
      focusAfterEdit(
        section.current,
        `[data-branch="${key}"] .prototype-add-action`,
      );
    };
    const appendAction = (action: PrototypeAction) => {
      setCreating(null);
      patch({ [key]: [...list, action] });
      focusAfterEdit(
        section.current,
        `[data-branch="${key}"] [data-action-index="${list.length}"] select`,
      );
    };
    const changeKind = (
      i: number,
      a: PrototypeAction,
      ev: React.ChangeEvent<HTMLSelectElement>,
    ) => {
      const next = make(ev.target.value as PrototypeAction["kind"]);
      if (!next) return;
      if (
        (a.kind === "navigate" || a.kind === "overlay") &&
        (next.kind === "navigate" || next.kind === "overlay") &&
        targetBoards.some((n) => n.id === a.target)
      ) {
        next.target = a.target;
        if (a.transition) next.transition = a.transition;
        const previous = memory[i] ?? {};
        if (a.kind === "navigate") previous.resetScroll = a.resetScroll;
        else previous.position = a.position;
        if (next.kind === "navigate") {
          if (previous.resetScroll !== undefined)
            next.resetScroll = previous.resetScroll;
        } else next.position = previous.position ?? "center";
        memory[i] = previous;
      } else memory[i] = {};
      replace(i, next);
    };
    const removeAction = (
      i: number,
      ev: React.MouseEvent<HTMLButtonElement>,
    ) => {
      memory.splice(i, 1);
      setVersion({ ...version, [key]: version[key] + 1 });
      patch({ [key]: list.filter((_, j) => j !== i) });
      focusAction(ev.currentTarget, Math.min(i, list.length - 2));
    };
    const saveLink = (
      i: number,
      a: Extract<PrototypeAction, { kind: "openLink" }>,
      ev: React.FocusEvent<HTMLInputElement>,
    ) => {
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
    };
    const editLink = (
      a: Extract<PrototypeAction, { kind: "openLink" }>,
      ev: React.KeyboardEvent<HTMLInputElement>,
    ) => {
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
    };
    const selectTarget = (
      i: number,
      a: Extract<PrototypeAction, { target: string }>,
      ev: React.ChangeEvent<HTMLSelectElement>,
    ) => {
      const target = ev.target.value;
      replace(
        i,
        a.kind === "control"
          ? {
              ...a,
              target,
              value: controls.find((n) => n.id === target)!.control!.value,
            }
          : { ...a, target },
      );
    };
    const changeTransition = (
      i: number,
      a: Extract<PrototypeAction, { kind: "navigate" | "overlay" }>,
      ev: React.ChangeEvent<HTMLSelectElement>,
    ) => {
      const type = ev.target.value as NonNullable<typeof a.transition>["type"];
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
    };
    const changeDuration = (
      i: number,
      a: Extract<PrototypeAction, { kind: "navigate" | "overlay" }>,
      duration: number,
    ) =>
      replace(i, {
        ...a,
        transition: { ...a.transition!, duration },
      });
    const changeDirection = (
      i: number,
      a: Extract<PrototypeAction, { kind: "navigate" | "overlay" }>,
      ev: React.ChangeEvent<HTMLSelectElement>,
    ) =>
      replace(i, {
        ...a,
        transition: {
          ...a.transition!,
          direction: ev.target.value as "left" | "right" | "top" | "bottom",
        },
      });
    const changeEasing = (
      i: number,
      a: Extract<PrototypeAction, { kind: "navigate" | "overlay" }>,
      ev: React.ChangeEvent<HTMLSelectElement>,
    ) =>
      replace(i, {
        ...a,
        transition: {
          ...a.transition!,
          easing: ev.target.value as "linear" | "ease-out" | "ease-in-out",
        },
      });
    const changeScroll = (
      i: number,
      a: Extract<PrototypeAction, { kind: "navigate" }>,
      ev: React.ChangeEvent<HTMLInputElement>,
    ) => replace(i, { ...a, resetScroll: ev.target.checked });
    const changeOverlayPosition = (
      i: number,
      a: Extract<PrototypeAction, { kind: "overlay" }>,
      ev: React.ChangeEvent<HTMLSelectElement>,
    ) =>
      replace(i, {
        ...a,
        position: ev.target.value as typeof a.position,
      });
    const changeVariableType = (
      i: number,
      a: Extract<PrototypeAction, { kind: "set" }>,
      ev: React.ChangeEvent<HTMLSelectElement>,
    ) => {
      const first = vars.find((v) => v.type === ev.target.value);
      if (first)
        replace(i, {
          ...a,
          variable: first.id,
          value: initial(first.id),
        });
    };
    const changeVariable = (
      i: number,
      a: Extract<PrototypeAction, { variable: string }>,
      ev: React.ChangeEvent<HTMLSelectElement>,
    ) => {
      const variable = ev.target.value;
      replace(
        i,
        a.kind === "set"
          ? { ...a, variable, value: initial(variable) }
          : { ...a, variable },
      );
    };
    const changeValue = (
      i: number,
      a: Extract<PrototypeAction, { kind: "set" | "control" }>,
      value: string | number | boolean,
    ) => replace(i, { ...a, value });
    return {
      toggleList,
      openComposer,
      cancelComposer,
      appendAction,
      changeKind,
      removeAction,
      saveLink,
      editLink,
      selectTarget,
      changeTransition,
      changeDuration,
      changeDirection,
      changeEasing,
      changeScroll,
      changeOverlayPosition,
      changeVariableType,
      changeVariable,
      changeValue,
      list,
      hidden,
      branch,
      addLabel,
      reorder,
    };
  }
  const toggleDetails = () => {
    setCollapsed(!collapsed);
    setPendingRemoval(null);
    setCreating(null);
    setDeleting(null);
  };
  const requestDelete = () => {
    if (length > 1 || rule.otherwise?.length) setDeleting(rule);
    else deleteRule();
  };
  const showVariables = () => {
    if (!e.previewRef?.current) openVariables();
  };
  const handleDeleteKeys = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      setDeleting(null);
      focusAfterEdit(section.current, ".section-title .icon-btn");
    }
  };
  const cancelDelete = () => {
    setDeleting(null);
    focusAfterEdit(section.current, ".section-title .icon-btn");
  };
  const expandDetails = () => {
    setCollapsed(false);
    focusAfterEdit(section.current, ".section-title .prototype-disclosure");
  };
  const changeTrigger = (ev: React.ChangeEvent<HTMLSelectElement>) => {
    const trigger = ev.target.value as NonNullable<Interaction["trigger"]>;
    patch({
      trigger: trigger === "click" ? undefined : trigger,
      delayMs: trigger === "delay" ? (rule.delayMs ?? 1000) : rule.delayMs,
    });
  };
  const changeDelay = (delayMs: number) => patch({ delayMs });
  const changeCondition = (ev: React.ChangeEvent<HTMLSelectElement>) => {
    const id = ev.target.value;
    if (!id && !rule.requiresOnline) clearCondition(ev.currentTarget);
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
  };
  const changeOperator = (ev: React.ChangeEvent<HTMLSelectElement>) =>
    patch({
      condition: {
        ...rule.condition!,
        operator: ev.target.value as NonNullable<
          Interaction["condition"]
        >["operator"],
      },
    });
  const changeComparedValue = (value: string | number | boolean) =>
    patch({ condition: { ...rule.condition!, value } });
  const toggleRequiresOnline = (ev: React.ChangeEvent<HTMLInputElement>) => {
    if (!ev.target.checked && !rule.condition) clearCondition(ev.currentTarget);
    else
      patch({
        requiresOnline: ev.target.checked ? true : undefined,
      });
  };
  const handleRemoveKeys = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    closeConfirmation();
  };
  const confirmRemoval = () => {
    closeConfirmation();
    removeCondition();
  };
  return {
    e,
    node,
    state: {
      rule,
      number,
      catalog,
      creating,
      disabled,
      pendingRemoval,
      boardGroups,
      targetBoards,
      controls,
      system,
      vars,
      collapsed,
      version,
      deleting,
      length,
      heading,
      summary,
      progress,
      invalidTrigger,
    },
    actions: {
      locate,
      closeConfirmation,
      label,
      deleteRule,
      setType,
      variableType,
      sequenceActions,
      toggleDetails,
      requestDelete,
      showVariables,
      handleDeleteKeys,
      cancelDelete,
      expandDetails,
      changeTrigger,
      changeDelay,
      changeCondition,
      changeOperator,
      changeComparedValue,
      toggleRequiresOnline,
      handleRemoveKeys,
      confirmRemoval,
    },
    refs: { section },
  };
}

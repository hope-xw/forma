import { isLocked } from "../domain/tree";
import { useState, useRef, useLayoutEffect } from "react";
import { useAnchoredPopover } from "./useAnchoredPopover";
import { useModalDialog } from "./useModalDialog";
import type { EditorController } from "./useEditor";
import {
  propertyType,
  type VariableProperty,
  type StyleKind,
} from "../domain/design-properties";
import {
  bindVariable,
  detachVariable,
  applyReusableStyle,
  detachReusableStyle,
  captureStyle,
} from "../domain/design-system-actions";
import { emptyDesignSystem } from "../domain/design-system-schema";

export type TokenBindingProps = {
  editor: EditorController;
  property: VariableProperty;
  disabled?: boolean;
};
export function useTokenBinding({
  editor: e,
  property,
  disabled: controlDisabled = false,
}: TokenBindingProps) {
  const disabled =
    controlDisabled || Boolean(e.previewRef?.current && e.doc !== e.committed);
  const [requestedOpen, setOpen] = useState(false),
    [query, setQuery] = useState("");
  const open = requestedOpen && !disabled;
  const trigger = useRef<HTMLButtonElement>(null),
    popup = useModalDialog(open, () => setOpen(false));
  useAnchoredPopover({
    open,
    triggerRef: trigger,
    popoverRef: popup,
    preferredSide: "left",
    onClose: () => setOpen(false),
  });
  useLayoutEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  useLayoutEffect(() => {
    if (!open) setQuery("");
  }, [open]);
  const ids = e.selected.map((n) => n.variableBindings?.[property]);
  const allSame = ids.every((x) => x === ids[0]);
  const id = allSame ? ids[0] : undefined;
  const mixedBound = !allSame && ids.some(Boolean);
  const system = e.doc.designSystem;
  const token = id ? system?.variables[id] : undefined;
  const variables = open
    ? Object.values(system?.variables ?? {}).filter(
        (v) =>
          v.type === propertyType(property) &&
          (!v.scopes.length || v.scopes.includes(property)) &&
          v.name.toLowerCase().includes(query.toLowerCase()),
      )
    : [];
  const unlinkToken = () =>
    !e.previewRef?.current &&
    e.attempt(() =>
      e.apply(e.selected.map((n) => detachVariable(e.doc, n, property))),
    );
  const selectToken = (v: (typeof variables)[number]) => {
    if (e.previewRef?.current) return;
    e.attempt(() =>
      e.apply(e.selected.map((n) => bindVariable(n, property, v.id))),
    );
    setOpen(false);
  };
  return {
    e,
    property,
    disabled,
    setOpen,
    query,
    setQuery,
    open,
    trigger,
    popup,
    mixedBound,
    system,
    token,
    variables,
    unlinkToken,
    selectToken,
  };
}

export type StyleBindingProps = {
  editor: EditorController;
  kind: StyleKind;
  placement?: "inline" | "header" | "body";
};
export function useStyleBinding({
  editor: e,
  kind,
  placement = "inline",
}: StyleBindingProps) {
  const [creating, setCreating] = useState(false),
    [requestedOpen, setOpen] = useState(false),
    [name, setName] = useState("");
  const locked =
    !e.selected.length ||
    Boolean(e.previewRef?.current && e.doc !== e.committed) ||
    e.selected.some((n) => isLocked(e.doc, n.id));
  const source = e.selected[0];
  const bindings = e.selected.map((n) => n.styleBindings?.[kind]);
  const mixedBound = bindings.some((id) => id !== bindings[0]);
  const id = mixedBound ? undefined : bindings[0];
  const bound = Boolean(id) || mixedBound;
  const open = requestedOpen && !locked && !bound && placement === "header";
  const close = () => {
    setOpen(false);
    setCreating(false);
  };
  const trigger = useRef<HTMLButtonElement>(null),
    popup = useModalDialog(open, close);
  useAnchoredPopover({
    open,
    triggerRef: trigger,
    popoverRef: popup,
    preferredSide: "left",
    onClose: close,
  });
  useLayoutEffect(() => {
    if (locked || (bound && placement === "header")) close();
  }, [locked, bound, placement]);
  const system = e.doc.designSystem;
  const styles = Object.values(system?.styles ?? {}).filter(
    (s) =>
      (!s.sourceArchived || s.id === id) &&
      (s.kind === kind ||
        (kind === "stroke" &&
          s.kind === "paint" &&
          !s.properties.gradient &&
          !s.properties.paints?.some((p) => p.gradient))),
  );
  const kindLabel = {
    paint: "颜色样式",
    stroke: "描边样式",
    text: "文字样式",
    grid: "网格样式",
    effect: "效果样式",
  }[kind];
  const baseName =
    {
      paint: "Color",
      stroke: "Stroke",
      text: "Text",
      grid: "Grid",
      effect: "Effect",
    }[kind] + "/New style";

  const styleNames = new Set(
    Object.values(system?.styles ?? {})
      .filter((s) => s.kind === kind)
      .map((s) => s.name),
  );
  let defaultName = baseName;
  for (let index = 2; styleNames.has(defaultName); index++)
    defaultName = baseName + " " + index;
  const trimmed = name.trim();
  const nameError = !trimmed
    ? "请输入样式名称"
    : trimmed.length > 200
      ? "样式名称不能超过 200 个字符"
      : styleNames.has(trimmed)
        ? "同类样式名称重复，请更换名称"
        : undefined;
  const createStyle = (ev: React.SubmitEvent<HTMLFormElement>) => {
    ev.preventDefault();
    if (locked || nameError || e.previewRef?.current) return;
    e.attempt(() => {
      const style = captureStyle(e.doc, source, kind, trimmed),
        next = structuredClone(e.doc.designSystem ?? emptyDesignSystem());
      next.styles[style.id] = style;
      e.apply([
        { type: "setDesignSystem", system: next },
        ...e.selected.map((n) => applyReusableStyle(n, style, kind)),
      ]);
      close();
    });
  };
  const applyStyle = (s: (typeof styles)[number]) => {
    if (e.previewRef?.current) return;
    e.attempt(() =>
      e.apply(e.selected.map((n) => applyReusableStyle(n, s, kind))),
    );
    setOpen(false);
  };
  const changeStyle = (ev: React.ChangeEvent<HTMLSelectElement>) => {
    if (locked || e.previewRef?.current) return;
    const style = system?.styles[ev.target.value];
    e.attempt(() =>
      e.apply(
        e.selected.map((n) =>
          style
            ? applyReusableStyle(n, style, kind)
            : detachReusableStyle(e.doc, n, kind),
        ),
      ),
    );
  };
  const unlinkStyle = () =>
    !e.previewRef?.current &&
    e.attempt(() =>
      e.apply(
        e.selected
          .filter((n) => n.styleBindings?.[kind])
          .map((n) => detachReusableStyle(e.doc, n, kind)),
      ),
    );
  function handleStyleKey(ev: React.KeyboardEvent<HTMLFormElement>) {
    if (ev.key === "Escape" && !ev.nativeEvent.isComposing) {
      ev.stopPropagation();
      close();
      trigger.current?.focus();
    }
  }
  return {
    toggleCreation() {
      setName(defaultName);
      setCreating((v) => !v);
    },

    handleStyleKey,
    e,
    placement,
    creating,
    setCreating,
    setOpen,
    name,
    setName,
    locked,
    mixedBound,
    id,
    bound,
    open,
    trigger,
    popup,
    styles,
    kindLabel,
    defaultName,
    nameError,
    createStyle,
    applyStyle,
    changeStyle,
    unlinkStyle,
  };
}

export type ModeSelectorsProps = {
  editor: EditorController;
  document?: boolean;
};
export function useModeSelectors({
  editor: e,
  document = false,
}: ModeSelectorsProps) {
  const system = e.doc.designSystem;
  const multiCollections = system
    ? Object.values(system.collections).filter((c) => c.modes.length > 1)
    : [];
  if (!system || !multiCollections.length) return null;
  const changeMode = (
    c: (typeof multiCollections)[number],
    ev: React.ChangeEvent<HTMLSelectElement>,
  ) =>
    !e.previewRef?.current &&
    e.attempt(() => {
      if (document) {
        const next = structuredClone(system);
        next.activeModes[c.id] = ev.target.value;
        e.apply([{ type: "setDesignSystem", system: next }]);
      } else
        e.apply(
          e.selected.map((node) => {
            const modes = { ...node.variableModes };
            if (ev.target.value) modes[c.id] = ev.target.value;
            else delete modes[c.id];
            return {
              type: "update",
              id: node.id,
              patch: { variableModes: modes },
            };
          }),
        );
    });
  return { e, document, system, multiCollections, changeMode };
}

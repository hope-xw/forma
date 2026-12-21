import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as KeyEvent,
} from "react";
import type { EffectKind, EffectSlot } from "../domain/effects";
import type { EffectEditor, InspectorEffect } from "./inspector-effects";
import { useStackDrag } from "./useStackDrag";
import { useAnchoredPopover } from "./useAnchoredPopover";

export function useEffectInspector(model: EffectEditor) {
  const [selected, select] = useState<EffectSlot>();
  const root = useRef<HTMLElement>(null);
  const active = model.disabled
    ? undefined
    : model.rows.find((row) => row.slot === selected);
  const close = () => select(undefined);
  useLayoutEffect(() => {
    if (!active) select(undefined);
  }, [active?.slot]);
  function choose(kind: EffectKind, source?: InspectorEffect) {
    const slot = model.choose(kind, source);
    if (slot !== undefined) select(slot);
  }

  const drag = useStackDrag(
    model.commonShadows,
    model.disabled,
    model.move,
    root,
  );
  function reorder(index: number, target: number) {
    if (target < 0 || target >= model.commonShadows || target === index) return;
    model.move(index, target);
    if (selected === index) select(target);
    else
      root.current
        ?.querySelectorAll<HTMLButtonElement>("[data-stack-index] .effect-name")
        [target]?.focus();
  }
  function rowKey(event: KeyEvent, row: InspectorEffect) {
    if (
      !row.reorder ||
      typeof row.slot !== "number" ||
      !event.altKey ||
      !["ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    reorder(row.slot, row.slot + (event.key === "ArrowUp" ? -1 : 1));
  }
  function remove(row: InspectorEffect) {
    close();
    row.remove();
  }
  return {
    root,
    active,
    choose,
    close,
    drag,
    rowKey,
    remove,
    reorder,
    toggle: (row: InspectorEffect, ev: React.MouseEvent) => {
      if (!drag.consumed(ev)) select(active === row ? undefined : row.slot);
    },
  };
}

export function useEffectTypeMenu(
  model: EffectEditor,
  choose: (kind: EffectKind, source?: InspectorEffect) => void,
  source?: InspectorEffect,
) {
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  useAnchoredPopover({
    open,
    triggerRef: trigger,
    popoverRef: popup,
    preferredSide: source ? "top" : "left",
    gap: 4,
    onClose: close,
  });
  function buttons() {
    return Array.from(
      popup.current?.querySelectorAll<HTMLButtonElement>(
        'button:not([aria-disabled="true"])',
      ) ?? [],
    );
  }
  // The highlighted item and the item activated by Enter must always be
  // the same, even after switching to keys with the pointer still on a row.
  function highlight(event: React.PointerEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    if (
      event.pointerType === "touch" ||
      button.matches(':focus, [aria-disabled="true"]')
    )
      return;
    button.focus({ preventScroll: true });
  }
  useLayoutEffect(() => {
    if (open) {
      const items = buttons();
      (
        items.find((el) => el.getAttribute("aria-checked") === "true") ??
        items.find((el) => el.dataset.kind === "dropShadow") ??
        items[0]
      )?.focus({ preventScroll: true });
    }
  }, [open]);
  useLayoutEffect(() => {
    if (model.disabled) close();
  }, [model.disabled]);
  function keys(e: KeyEvent) {
    if (e.nativeEvent.isComposing) return;
    const items = buttons();
    if (e.key === "Escape" || e.key === "Tab") {
      e.stopPropagation();
      e.preventDefault();
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? items.length - 1
          : (i + (e.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
    items[next]?.focus();
  }
  function pick(kind: EffectKind) {
    if (model.types(source).find((t) => t.kind === kind)?.reason) return;
    close();
    choose(kind, source);
  }
  return {
    open,
    trigger,
    popup,
    toggle: () => setOpen((v) => !v),
    pick,
    keys,
    highlight,
    options: model.types(source),
  };
}

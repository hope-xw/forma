import { useLayoutEffect, useRef, useState } from "react";
import type { NodeStyle } from "../domain/document";
import { listenAll } from "./events";

export function evalMath(raw: string): number | null {
  const s = raw.trim();
  if (!s || s.length > 256) return null;
  const simple = Number(s);
  if (Number.isFinite(simple)) return simple;
  if (!/^[\d.\s+\-*/()]+$/.test(s)) return null;
  let i = 0;
  const skip = () => {
    while (i < s.length && s[i] === " ") i++;
  };
  const parseExpr = (): number => {
    let val = parseTerm();
    for (;;) {
      skip();
      if (s[i] === "+") {
        i++;
        val += parseTerm();
      } else if (s[i] === "-") {
        i++;
        val -= parseTerm();
      } else break;
    }
    return val;
  };
  const parseTerm = (): number => {
    let val = parseFactor();
    for (;;) {
      skip();
      if (s[i] === "*") {
        i++;
        val *= parseFactor();
      } else if (s[i] === "/") {
        i++;
        const rhs = parseFactor();
        val = rhs === 0 ? NaN : val / rhs;
      } else break;
    }
    return val;
  };
  const parseFactor = (): number => {
    skip();
    if (s[i] === "+") {
      i++;
      return parseFactor();
    }
    if (s[i] === "-") {
      i++;
      return -parseFactor();
    }
    if (s[i] === "(") {
      i++;
      const val = parseExpr();
      skip();
      if (s[i] !== ")") return NaN;
      i++;
      return val;
    }
    const start = i;
    while (i < s.length && ((s[i] >= "0" && s[i] <= "9") || s[i] === ".")) i++;
    if (i === start) return NaN;
    return Number(s.slice(start, i));
  };
  const result = parseExpr();
  skip();
  return i === s.length && Number.isFinite(result) ? result : null;
}

export type FieldProps = {
  property?: keyof NodeStyle;
  label: string;
  prefixText?: string;
  suffix?: string;
  value: string | number | undefined;
  onCommit(value: string): void;
  onPreview?(value: string): void;
  validate?(value: string): string | undefined;
  disabled?: boolean;
  percent?: boolean;
  numeric?: boolean;
  disabledHint?: string;
  hint?: string;
  constrained?: boolean;
  list?: string;
  multilineExample?: string;
  children?: React.ReactNode;
};
export function useField({
  property,
  label,
  prefixText,
  suffix,
  value,
  onCommit,
  onPreview,
  validate,
  disabled = false,
  percent = false,
  numeric: isNumeric = false,
  disabledHint,
  hint,
  constrained,
  list,
  multilineExample,
  children,
}: FieldProps) {
  const displayValue =
    value === undefined
      ? ""
      : String(
          percent && typeof value === "number"
            ? Math.round(value * 10000) / 100
            : typeof value === "number"
              ? Math.round(value * 100) / 100
              : value,
        );
  // A released preview can have the same value as the committed document.
  // Drop the local override instead of restoring the pointerdown snapshot.
  const [override, setDraft] = useState<string | null>(null);
  const draft = override ?? displayValue;
  const cancelledRef = useRef(false);
  const [invalid, setInvalid] = useState<string>();
  useLayoutEffect(() => {
    setDraft(null);
    setInvalid(undefined);
  }, [displayValue, disabled]);
  const parseDraft = (raw: string) => {
    const unit = percent ? "%" : suffix;
    const text = raw.trim();
    return evalMath(
      unit && text.endsWith(unit) ? text.slice(0, -unit.length) : text,
    );
  };
  const canScrub = isNumeric && !disabled && typeof value === "number";
  const validationMessage = (raw: string) =>
    isNumeric && raw.trim() && parseDraft(raw) === null
      ? "请输入数字或四则运算，按 Esc 恢复"
      : validate?.(raw);
  const stopScrub = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  useLayoutEffect(() => () => stopScrub.current?.(), [disabled]);
  const scrub = (ev: React.PointerEvent) => {
    if (
      ev.button !== 0 ||
      stopScrub.current ||
      !isNumeric ||
      disabled ||
      typeof value !== "number"
    )
      return;
    ev.preventDefault();
    dragged.current = false;
    const startX = ev.clientX;
    const base = percent ? Math.round(value * 10000) / 100 : value;
    const target = ev.currentTarget as HTMLElement;
    target.setPointerCapture(ev.pointerId);
    let last = base;
    const onMove = (moveEv: PointerEvent) => {
      if (moveEv.pointerId !== ev.pointerId) return;
      const dx = moveEv.clientX - startX;
      const step = moveEv.shiftKey ? 10 : moveEv.altKey ? 0.1 : 1;
      const rawNext =
        Math.round((base + Math.round(dx / 2) * step) * 100) / 100;
      const next = percent ? Math.max(0, Math.min(100, rawNext)) : rawNext;
      if (next !== last) {
        dragged.current = true;
        last = next;
        setDraft(String(next));
        onPreview?.(percent ? String(next / 100) : String(next));
      }
    };
    const detach = () => {
      stopScrub.current = null;
      stopTargetEvents();
    };
    const cancel = () => {
      detach();
      setDraft(null);
      onPreview?.("");
      if (target.hasPointerCapture?.(ev.pointerId))
        target.releasePointerCapture(ev.pointerId);
    };
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      dragged.current = true;
      cancel();
    };
    stopScrub.current = cancel;
    const onUp = (event: PointerEvent) => {
      if (event.pointerId !== ev.pointerId) return;
      detach();
      setDraft(null);
      if (event.type === "pointerup" && last !== base)
        onCommit(
          percent
            ? String(Math.max(0, Math.min(100, last)) / 100)
            : String(last),
        );
      else onPreview?.("");
    };
    const stopTargetEvents = listenAll((on) => {
      on(target, "pointermove", onMove);
      on(target, "pointerup", onUp);
      on(target, "pointercancel", onUp);
      on(target, "lostpointercapture", onUp);
      on(window, "keydown", cancelOnEscape, true);
      on(window, "blur", cancel);
    });
  };
  const finishFieldEdit = (
    event:
      | React.FocusEvent<HTMLInputElement>
      | React.FocusEvent<HTMLTextAreaElement, Element>,
  ) => {
    const input = event.currentTarget.value;
    const error =
      !cancelledRef.current && !disabled && validationMessage(input);
    if (error) {
      setInvalid(error);
      return;
    }
    setInvalid(undefined);
    setDraft(null);
    if (disabled || cancelledRef.current) return;
    if (
      (input !== "" || !isNumeric) &&
      (input !== displayValue || (constrained && override !== null))
    ) {
      if (isNumeric) {
        const computed = parseDraft(input);
        if (computed === null) return;
        const clamped = percent
          ? Math.max(0, Math.min(100, computed))
          : computed;
        onCommit(percent ? String(clamped / 100) : String(clamped));
      } else {
        onCommit(input);
      }
    }
  };
  const handleFieldKeys = (
    e:
      | React.KeyboardEvent<HTMLInputElement>
      | React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (isNumeric && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      if (draft.trim() === "") return;
      const cur = parseDraft(draft);
      if (cur === null || !Number.isFinite(cur)) return;
      const delta =
        (e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 10 : e.altKey ? 0.1 : 1);
      const next = Math.round((cur + delta) * 100) / 100;
      const clamped = percent ? Math.max(0, Math.min(100, next)) : next;
      setDraft(null);
      onCommit(percent ? String(clamped / 100) : String(clamped));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const error = validationMessage(draft);
      if (error) {
        setInvalid(error);
        e.currentTarget.select();
        return;
      }
      e.currentTarget.blur();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setDraft(null);
      setInvalid(undefined);
      // Keep the enclosing inspector active. A second Escape dismisses it.
      if (
        override !== null &&
        e.currentTarget.closest("[data-popover-surface]")
      )
        return;
      cancelledRef.current = true;
      e.currentTarget.blur();
    }
  };

  function focusField(
    e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    cancelledRef.current = false;
    e.currentTarget.select();
  }
  return {
    focusField,
    finishFieldEdit,
    handleFieldKeys,
    property,
    label,
    prefixText,
    suffix,
    value,
    disabled,
    percent,
    isNumeric,
    disabledHint,
    hint,
    constrained,
    list,
    multilineExample,
    children,
    draft,
    dirty: override !== null,
    invalid,
    canScrub,
    suppressDragClick(event: React.MouseEvent) {
      if (dragged.current) event.preventDefault();
    },
    changeDraft(value: string) {
      setInvalid(undefined);
      setDraft(value);
    },
    fillExample(event: React.MouseEvent<HTMLButtonElement>) {
      if (!multilineExample) return;
      const area = event.currentTarget.parentElement?.querySelector("textarea");
      setDraft(multilineExample);
      setInvalid(undefined);
      area?.focus();
    },
    scrub,
  };
}

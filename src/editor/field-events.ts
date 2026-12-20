import type { FocusEvent, KeyboardEvent } from "react";

// Uncontrolled inspector fields commit on blur. Escape restores the value
// before blur and IME confirmation never doubles as an editor command.
export function fieldKey(
  value: string | number,
  validate?: (input: HTMLInputElement) => boolean,
) {
  return (event: KeyboardEvent<HTMLInputElement>) => {
    if (
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      !["Enter", "Escape"].includes(event.key)
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") event.currentTarget.value = String(value);
    if (!validate || validate(event.currentTarget)) event.currentTarget.blur();
  };
}

export function commitField(
  value: string | number,
  commit: (value: string) => void,
  type: string,
  allowClear: boolean,
) {
  return (event: FocusEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (input.value === String(value)) return;
    const draft = input.value;
    const badInput = input.validity.badInput;
    // Restore the last accepted value even if the transaction is rejected.
    input.value = String(value);
    if (
      type === "number" &&
      (badInput ||
        (!allowClear && !draft.trim()) ||
        !Number.isFinite(Number(draft)))
    )
      return;
    commit(draft);
  };
}

export function commitImageNumber(
  value: number,
  commit: (next: number) => void,
) {
  return (event: FocusEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const next = input.valueAsNumber;
    if (!input.validity.valid || !Number.isFinite(next))
      input.value = String(value);
    else if (next !== value) commit(next);
  };
}

export function activatePin(
  event: React.MouseEvent | KeyboardEvent,
  activate: (shift: boolean) => void,
) {
  if ("key" in event) {
    if (
      event.nativeEvent.isComposing ||
      (event.key !== "Enter" && event.key !== " ")
    )
      return;
    event.preventDefault();
    event.stopPropagation();
  }
  activate(event.shiftKey);
}

/** Move focus together with the selected option within this one field. */
export function horizontalChoice<T>(
  values: readonly T[],
  index: number,
  value: T | undefined,
  onChange: (next: T) => void,
) {
  return (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.stopPropagation();
    const count = values.length;
    if (!count) return;
    const next = (index + (event.key === "ArrowRight" ? 1 : count - 1)) % count;
    const button =
      event.currentTarget.parentElement?.querySelectorAll("button")[next];
    if (!button || button.disabled) return;
    button.focus();
    if (value !== values[next]) onChange(values[next]);
  };
}

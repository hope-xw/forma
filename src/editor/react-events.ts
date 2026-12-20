import type {
  ChangeEvent,
  DragEvent,
  FocusEvent,
  RefObject,
  SyntheticEvent,
} from "react";

// React owns registration. These bindings decide propagation and focus, then
// hand a value or a single intent to the controller. No document or host access.
export function stopPropagation(event: SyntheticEvent) {
  event.stopPropagation();
}

export function preventDefault(event: SyntheticEvent) {
  event.preventDefault();
}

export function consumeEvent(event: SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function stopAndRun(action: () => void) {
  return (event: SyntheticEvent) => {
    event.stopPropagation();
    action();
  };
}

export function cancelAndRun(action: () => void) {
  return (event: SyntheticEvent) => {
    event.preventDefault();
    action();
  };
}

export function onBackdrop(dismiss: () => void, disabled = false) {
  return (event: SyntheticEvent) => {
    if (!disabled && event.target === event.currentTarget) dismiss();
  };
}

// A null blur destination can mean that the window itself lost focus. Keep
// popovers open in that case unless the owner explicitly opts out.
export function whenFocusLeaves(
  close: () => void,
  options: { trigger?: RefObject<Element | null>; closeOnNull?: boolean } = {},
) {
  return (event: FocusEvent) => {
    const next = event.relatedTarget;
    if (!next && !options.closeOnNull) return;
    if (
      next &&
      (next === options.trigger?.current || event.currentTarget.contains(next))
    )
      return;
    close();
  };
}

export function whenDragLeaves(exit: () => void) {
  return (event: DragEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      exit();
  };
}

export function onDetailsToggle(setOpen: (open: boolean) => void) {
  return (event: SyntheticEvent<HTMLDetailsElement>) =>
    setOpen(event.currentTarget.open);
}

export function openPicker(ref: RefObject<HTMLInputElement | null>) {
  return () => ref.current?.click();
}

export function takeFiles(receive: (files: FileList | null) => void) {
  return (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    // Retain the original FileList. Reset even after an error so choosing
    // the same file twice still dispatches a change.
    try {
      receive(input.files);
    } finally {
      input.value = "";
    }
  };
}

export function takeFile(receive: (file: File) => void) {
  return takeFiles((files) => {
    const file = files?.[0];
    if (file) receive(file);
  });
}

export function selectInput(
  event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>,
) {
  event.currentTarget.select();
}

export function mixedCheckbox(mixed: boolean) {
  return (input: HTMLInputElement | null) => {
    if (input) input.indeterminate = mixed;
  };
}

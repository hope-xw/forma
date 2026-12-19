import { useRef, type InputHTMLAttributes } from "react";

/** Keep the native thumb, but commit one edit per gesture. Escape also blocks the
 * native input events that can still arrive until the pointer is released. */
export function useRangeGesture(commit: () => void, cancel: () => void) {
  const pointer = useRef<"idle" | "active" | "cancelled">("idle");
  const discard = () => {
    if (pointer.current === "active") pointer.current = "cancelled";
    cancel();
  };
  const endPointer = () => {
    pointer.current = "idle";
    cancel();
  };
  const events: InputHTMLAttributes<HTMLInputElement> = {
    onPointerDown(event) {
      if (event.button !== 0) return;
      pointer.current = "active";
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerUp() {
      const finish = pointer.current !== "cancelled";
      pointer.current = "idle";
      if (finish) commit();
    },
    onPointerCancel: endPointer,
    onLostPointerCapture() {
      if (pointer.current !== "idle") endPointer();
    },
    onBlur() {
      if (pointer.current === "idle") commit();
      else discard();
    },
    onKeyDown(event) {
      if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      discard();
    },
    onKeyUp(event) {
      if (
        pointer.current === "idle" &&
        /^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/.test(event.key)
      )
        commit();
    },
  };
  return { events, cancelled: () => pointer.current === "cancelled" };
}

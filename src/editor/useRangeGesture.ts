import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";
import { listenAll } from "./events";

const rangeKey = /^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/;

/** Native range controls own their thumb capture. Listen at the owner window
 * while dragging, including on WebKit where clicking a range need not focus it. */
export function useRangeGesture(commit: () => void, cancel: () => void) {
  const pointer = useRef<number | null>(null);
  const suppressed = useRef(false);
  const stop = useRef<(() => void) | undefined>(undefined);
  const current = useRef({ commit, cancel });
  current.current = { commit, cancel };
  useLayoutEffect(() => () => stop.current?.(), []);

  function finish(apply: boolean) {
    if (!apply && pointer.current !== null) suppressed.current = true;
    pointer.current = null;
    stop.current?.();
    stop.current = undefined;
    if (!apply) current.current.cancel();
    else if (!suppressed.current) current.current.commit();
  }
  function discard() {
    // Gecko may emit one final native input *after* pointerup and mouseup.
    // Only a new gesture can re-arm the slider after Escape.
    suppressed.current = pointer.current !== null;
    current.current.cancel();
  }
  const events: InputHTMLAttributes<HTMLInputElement> = {
    onFocus() {
      if (pointer.current === null) suppressed.current = false;
    },
    onPointerDown(event) {
      if (event.button !== 0 || event.isPrimary === false) return;
      stop.current?.();
      suppressed.current = false;
      const id = event.pointerId;
      pointer.current = id;
      const host = event.currentTarget.ownerDocument.defaultView;
      if (!host) return;
      stop.current = listenAll((on) => {
        on(host, "pointerup", (e) => {
          if (e.pointerId === id) finish(true);
        });
        on(host, "pointercancel", (e) => {
          if (e.pointerId === id) finish(false);
        });
        on(host, "blur", () => finish(false));
        on(
          host,
          "keydown",
          (e) => {
            if (e.isComposing || e.key !== "Escape") return;
            e.preventDefault();
            e.stopImmediatePropagation();
            discard();
          },
          true,
        );
      });
    },
    onPointerUp(event) {
      if (pointer.current === null || event.pointerId === pointer.current)
        finish(true);
    },
    onPointerCancel(event) {
      if (pointer.current === null || pointer.current === event.pointerId)
        finish(false);
    },
    onBlur() {
      if (pointer.current === null && !suppressed.current) commit();
    },
    onKeyDown(event) {
      if (event.nativeEvent.isComposing) return;
      if (pointer.current === null && rangeKey.test(event.key))
        suppressed.current = false;
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      discard();
    },
    onKeyUp(event) {
      if (
        pointer.current === null &&
        rangeKey.test(event.key) &&
        !suppressed.current
      )
        commit();
    },
  };
  return { events, cancelled: () => suppressed.current };
}

import {
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as Pointer,
} from "react";
import { listenAll } from "./events";

export function useStackDrag(
  count: number,
  disabled: boolean,
  reorder: (from: number, to: number) => void,
  root: React.RefObject<HTMLElement | null>,
) {
  const [marker, setMarker] = useState<{ from: number; to: number }>();
  const suppressClick = useRef<HTMLElement | null>(null);
  const stop = useRef<() => void>(undefined);
  useLayoutEffect(
    () => () => {
      stop.current?.();
    },
    [disabled, count],
  );
  function start(event: Pointer<HTMLElement>, index: number | string) {
    if (
      typeof index !== "number" ||
      event.button !== 0 ||
      !event.isPrimary ||
      stop.current ||
      disabled
    )
      return;
    suppressClick.current = null;
    const handle = event.currentTarget;
    const panel = root.current?.closest<HTMLElement>(
      ".right-panel, .ds-main, .ds-content",
    );
    const targets =
      root.current?.querySelectorAll<HTMLElement>("[data-stack-index]");
    if (!targets || !panel) return;
    const pointer = event.pointerId;
    const y = event.clientY;
    let dragging = false;
    let target = index;
    handle.setPointerCapture(pointer);
    let frame: number | undefined;
    let pointerY = y;
    const track = () => {
      const bounds = panel.getBoundingClientRect();
      const step =
        pointerY > bounds.bottom - 24 ? 8 : pointerY < bounds.top + 54 ? -8 : 0;
      const before = panel.scrollTop;
      if (step) panel.scrollTop += step;
      let nearest = Infinity;
      for (let i = 0; i < count; i++) {
        const r = targets[i].getBoundingClientRect();
        const delta = Math.abs(pointerY - r.top - r.height / 2);
        if (delta < nearest) {
          target = i;
          nearest = delta;
        }
      }
      setMarker((current) =>
        current?.from === index && current.to === target
          ? current
          : { from: index, to: target },
      );
      if (before !== panel.scrollTop) frame = requestAnimationFrame(track);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== pointer || (!dragging && Math.abs(e.clientY - y) < 4))
        return;
      dragging = true;
      pointerY = e.clientY;
      if (frame !== undefined) cancelAnimationFrame(frame);
      track();
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      stop.current?.();
      if (dragging && e.type === "pointerup") reorder(index, target);
    };
    const listeners = listenAll((on) => {
      on(handle, "pointermove", move);
      on(handle, "pointerup", end);
      on(handle, "pointercancel", end);
      on(handle, "lostpointercapture", end);
      on(
        window,
        "keydown",
        (e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          e.stopPropagation();
          stop.current?.();
        },
        true,
      );
      on(window, "blur", () => stop.current?.());
    });
    stop.current = () => {
      listeners();
      if (frame !== undefined) cancelAnimationFrame(frame);
      if (handle.hasPointerCapture(pointer))
        handle.releasePointerCapture(pointer);
      // A pointer drag can end in a native click on the icon.
      if (dragging) suppressClick.current = handle;
      stop.current = undefined;
      setMarker(undefined);
    };
  }
  function position(slot: number | string) {
    if (!marker) return;
    if (slot === marker.from) return "moving";
    if (slot === marker.to) return marker.from > marker.to ? "before" : "after";
  }
  function consumed(e: React.MouseEvent) {
    const ignored =
      e.detail > 0 && suppressClick.current?.contains(e.target as Node);
    suppressClick.current = null;
    return ignored;
  }
  return { start, position, consumed };
}

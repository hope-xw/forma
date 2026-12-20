import { useEditorPort } from "./useEditorPort";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";

type Side = "left" | "right";

export type PanelDividerProps = {
  side: Side;
  panelId?: string;
  visible: boolean;
  panelRef?: RefObject<HTMLElement | null>;
};
export function usePanelDivider({
  side,
  visible,
  panelRef,
  panelId,
}: PanelDividerProps) {
  const preferences = useEditorPort("preferences");

  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; width: number; previous: string } | null>(
    null,
  );
  function findPanel(handle: HTMLElement) {
    return (
      panelRef?.current ??
      (panelId
        ? handle.ownerDocument.getElementById(panelId)
        : (handle
            .closest(".app")
            ?.querySelector<HTMLElement>("#" + side + "-panel") ??
          handle.ownerDocument.getElementById(side + "-panel")))
    );
  }
  const minimum = side === "left" ? 200 : 256;
  const maximum = side === "left" ? 360 : 400;
  const property = "--preferred-" + side;
  const key = "forma.editor.panel." + side;
  const [width, setWidth] = useState(minimum);
  function resize(value: number, persist: boolean) {
    const size = Math.max(minimum, Math.min(maximum, Math.round(value)));
    ref.current?.parentElement?.style.setProperty(property, size + "px");
    setWidth(size);
    if (persist)
      try {
        preferences.put(key, String(size));
      } catch {
        /* Storage may be unavailable in a private session. */
      }
  }
  useLayoutEffect(() => {
    const handle = ref.current!;
    const host = handle.parentElement!;
    try {
      const saved = Number(preferences.get(key));
      if (saved >= minimum && saved <= maximum)
        host.style.setProperty(property, saved + "px");
    } catch {
      /* Use the responsive default. */
    }
    const panel = findPanel(handle);
    if (!panel) return;
    const observer = new ResizeObserver(() => {
      if (panel.offsetWidth) setWidth(panel.offsetWidth);
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, [key, maximum, minimum, property, side, panelRef, panelId]);
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || drag.current) return;
    const panel = findPanel(e.currentTarget);
    if (!panel?.offsetWidth) return;
    e.preventDefault();
    e.currentTarget.focus();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      x: e.clientX,
      width: panel.offsetWidth,
      previous: e.currentTarget.parentElement!.style.getPropertyValue(property),
    };
  };
  const continueResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d)
      resize(d.width + (e.clientX - d.x) * (side === "left" ? 1 : -1), false);
  };
  const finishResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d) {
      drag.current = null;
      resize(d.width + (e.clientX - d.x) * (side === "left" ? 1 : -1), true);
    }
  };
  const cancelResize = () => {
    if (drag.current) {
      ref.current?.parentElement?.style.setProperty(
        property,
        drag.current.previous,
      );
      drag.current = null;
    }
  };
  const handleDividerKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const delta =
      (e.key === "ArrowRight" ? 1 : -1) *
      (side === "left" ? 1 : -1) *
      (e.shiftKey ? 32 : 8);
    resize(
      e.key === "Home" ? minimum : e.key === "End" ? maximum : width + delta,
      true,
    );
  };

  return {
    startResize,
    continueResize,
    finishResize,
    cancelResize,
    handleDividerKeys,
    side,
    visible,
    panelId,
    ref,
    minimum,
    maximum,
    width,
  };
}

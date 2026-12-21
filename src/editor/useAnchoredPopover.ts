import { listen, listenAll } from "./events";
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";

export const PopoverOwnerContext =
  createContext<RefObject<HTMLElement | null> | null>(null);
export const PopoverSurfaceContext = createContext<boolean>(true);
export const PopoverDocumentSessionContext = createContext<number>(0);
// A modal trap can share the same portal. Only the anchor returns its focus.
export const anchoredFocusOwners = new WeakSet<HTMLElement>();

// A nested picker may render in a separate portal. Its events still belong
// to the surface containing the trigger, including when a grandchild is open.
const portalTriggers = new WeakMap<Node, Node>();
function containsPopupTarget(popup: HTMLElement, node: Node | null) {
  for (
    let current = node;
    current;
    current = portalTriggers.get(current) ?? current.parentNode
  )
    if (current === popup) return true;
  return false;
}

export function canRestoreFocus(el: HTMLElement | null): el is HTMLElement {
  if (
    !el?.isConnected ||
    el.closest("[hidden], [inert]") ||
    el.getClientRects().length === 0
  )
    return false;
  const { visibility, display } = window.getComputedStyle(el);
  return (
    visibility !== "hidden" && visibility !== "collapse" && display !== "none"
  );
}

type Side = "left" | "bottom" | "top";
type Point = { left: number; top: number };
type Anchor = Pick<DOMRect, "left" | "right" | "top" | "bottom">;
type Size = Pick<DOMRect, "width" | "height">;

interface LayoutOptions {
  triggerRect: Anchor;
  popRect: Size;
  viewportWidth: number;
  viewportHeight: number;
  preferredSide?: Side;
  gap?: number;
  padding?: number;
  draggedPosition?: Point;
}

export function computeAnchoredPopoverLayout({
  triggerRect: anchor,
  popRect: { width, height },
  viewportWidth,
  viewportHeight,
  preferredSide = "left",
  gap = 8,
  padding = 12,
  draggedPosition,
}: LayoutOptions) {
  const lastLeft = Math.max(padding, viewportWidth - width - padding);
  const lastTop = Math.max(padding, viewportHeight - height - padding);
  let left = anchor.left - width - gap;
  let top = anchor.top;
  if (preferredSide === "top") {
    left = anchor.left;
    const above = anchor.top - height - gap;
    top = above >= padding ? above : anchor.bottom + gap;
  } else if (preferredSide === "bottom") {
    left = anchor.right - width;
    if (
      (left < padding || left > lastLeft) &&
      anchor.left >= padding &&
      anchor.left <= lastLeft
    )
      left = anchor.left;
    top = anchor.bottom + gap;
    const above = anchor.top - height - gap;
    if (top + height > viewportHeight - padding && above >= padding)
      top = above;
  } else if (left < padding) {
    left = anchor.right + gap;
  }
  left = Math.max(padding, Math.min(lastLeft, draggedPosition?.left ?? left));
  top = Math.max(padding, Math.min(lastTop, draggedPosition?.top ?? top));
  return {
    left,
    top,
    maxHeight: Math.max(160, Math.floor(viewportHeight - top - padding)),
    maxWidth: Math.max(200, Math.floor(viewportWidth - padding * 2)),
  };
}

interface PopoverOptions {
  open: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  popoverRef: RefObject<HTMLElement | null>;
  preferredSide?: Side;
  gap?: number;
  padding?: number;
  draggable?: boolean;
  onClose?: () => void;
}

/** Owns the portaled element's fixed geometry for the duration of each open session. */
export function useAnchoredPopover({
  open,
  triggerRef,
  popoverRef,
  preferredSide = "left",
  gap = 8,
  padding = 12,
  draggable = false,
  onClose,
}: PopoverOptions) {
  const surfaceActive = useContext(PopoverSurfaceContext);
  const docSession = useContext(PopoverDocumentSessionContext);
  const openedDocSession = useRef<number | null>(null);
  const surfaceActiveRef = useRef(surfaceActive);
  surfaceActiveRef.current = surfaceActive;
  const restoreFocus = useRef(false);
  const close = useRef(onClose);
  const dismissHidden = useCallback(() => {
    restoreFocus.current = false;
    close.current?.();
  }, []);
  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useLayoutEffect(() => {
    if (open) {
      openedDocSession.current ??= docSession;
      if (!surfaceActive || openedDocSession.current !== docSession)
        dismissHidden();
    } else {
      const trigger = triggerRef.current;
      if (
        surfaceActive &&
        openedDocSession.current === docSession &&
        restoreFocus.current &&
        canRestoreFocus(trigger)
      )
        trigger.focus({ preventScroll: true });
      openedDocSession.current = null;
      restoreFocus.current = false;
    }
  }, [open, surfaceActive, docSession, triggerRef, dismissHidden]);
  const beginDrag =
    useRef<(event: ReactPointerEvent<HTMLElement>) => void>(undefined);

  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const popup = popoverRef.current;
    if (!open || !popup) return;
    anchoredFocusOwners.add(popup);
    if (!surfaceActive || openedDocSession.current !== docSession) return;
    if (!trigger) {
      dismissHidden();
      return;
    }
    portalTriggers.set(popup, trigger);
    let anchorLost = false;
    let dragged: Point | undefined;
    let endDrag: (() => void) | undefined;
    const position = (anchor: Anchor, size: Size) => {
      // Keep the edited property and adjacent controls visible when there is room.
      const panel =
        preferredSide === "left"
          ? trigger
              .closest(".right-panel, [data-popover-surface]")
              ?.getBoundingClientRect()
          : undefined;
      const layout = computeAnchoredPopoverLayout({
        triggerRect:
          panel && panel.left >= size.width + gap + padding
            ? {
                left: panel.left,
                right: anchor.right,
                top: anchor.top,
                bottom: anchor.bottom,
              }
            : anchor,
        popRect: size,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        preferredSide,
        gap,
        padding,
        draggedPosition: dragged,
      });
      Object.assign(popup.style, {
        position: "fixed",
        left: layout.left + "px",
        top: layout.top + "px",
        maxHeight: layout.maxHeight + "px",
        maxWidth: layout.maxWidth + "px",
      });
      if (dragged) dragged = { left: layout.left, top: layout.top };
    };
    let measured = false;
    let retryFrame: number | undefined;
    const measure = () => {
      if (anchorLost) return;
      if (
        !surfaceActiveRef.current ||
        !trigger.isConnected ||
        trigger.closest("[hidden]")
      ) {
        anchorLost = true;
        dismissHidden();
        return;
      }
      const anchor = trigger.getBoundingClientRect();
      if (!anchor.width && !anchor.height) {
        if (!measured) {
          retryFrame ??= requestAnimationFrame(() => {
            retryFrame = undefined;
            measured = true;
            measure();
          });
        } else {
          anchorLost = true;
          dismissHidden();
        }
        return;
      }
      measured = true;
      if (retryFrame !== undefined) {
        cancelAnimationFrame(retryFrame);
        retryFrame = undefined;
      }
      // Lift the previous anchor's height limit before measuring. A growing form or a
      // taller window can then reclaim room above the trigger in the same layout pass.
      popup.style.maxWidth =
        Math.max(200, Math.floor(window.innerWidth - 2 * padding)) + "px";
      popup.style.maxHeight =
        Math.max(160, window.innerHeight - 2 * padding) + "px";
      position(anchor, popup.getBoundingClientRect());
    };
    measure();
    if (anchorLost) return;
    const observer = new ResizeObserver(measure);
    observer.observe(trigger);
    observer.observe(popup);
    // A capped border box need not resize when options are added inside it.
    const content = new MutationObserver(measure);
    content.observe(popup, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    const stopWindowEvents = listenAll((on) => {
      on(window, "resize", measure);
      on(window, "scroll", measure, true);
    });
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !containsPopupTarget(popup, event.target) &&
        !trigger.contains(event.target) &&
        close.current
      ) {
        // Closing on pointerdown would otherwise unmount a dirty input before
        // the browser delivers its blur commit.
        const focused = document.activeElement;
        if (focused instanceof HTMLElement && popup.contains(focused))
          focused.blur();
        close.current();
      }
    };
    const stopOutsideClick = listen(document, "pointerdown", outside, true);

    // React may detach the portal (and clear activeElement) before layout cleanup.
    let focusInside = containsPopupTarget(popup, document.activeElement);
    const trackFocus = (event: FocusEvent) => {
      if (popup.isConnected)
        focusInside = containsPopupTarget(popup, event.target as Node);
    };
    const stopTrackingFocus = listen(document, "focusin", trackFocus, true);

    if (draggable)
      beginDrag.current = (event) => {
        if (
          event.button !== 0 ||
          endDrag ||
          (event.target as Element).closest(
            "button, input, select, textarea, a",
          )
        )
          return;
        event.preventDefault();
        const handle = event.currentTarget;
        const id = event.pointerId;
        const rect = popup.getBoundingClientRect();
        dragged = { left: rect.left, top: rect.top };
        let x = event.clientX,
          y = event.clientY;
        const move = (next: PointerEvent) => {
          if (next.pointerId !== id || !dragged) return;
          dragged.left += next.clientX - x;
          dragged.top += next.clientY - y;
          x = next.clientX;
          y = next.clientY;
          // Integrate from the last clamped position so reversing a single pixel
          // at any edge moves the panel immediately.
          position(
            trigger.getBoundingClientRect(),
            popup.getBoundingClientRect(),
          );
        };
        const finish = (next: PointerEvent) => {
          if (next.pointerId === id) endDrag?.();
        };
        endDrag = () => {
          stopHandleEvents();
          if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
          endDrag = undefined;
        };
        handle.setPointerCapture(id);
        const stopHandleEvents = listenAll((on) => {
          on(handle, "pointermove", move);
          on(handle, "pointerup", finish);
          on(handle, "pointercancel", finish);
          on(handle, "lostpointercapture", finish);
        });
      };

    return () => {
      if (retryFrame !== undefined) cancelAnimationFrame(retryFrame);
      endDrag?.();
      beginDrag.current = undefined;
      observer.disconnect();
      content.disconnect();
      stopWindowEvents();
      portalTriggers.delete(popup);
      stopOutsideClick();
      stopTrackingFocus();
      restoreFocus.current =
        surfaceActiveRef.current && focusInside && !anchorLost;
    };
  }, [
    open,
    surfaceActive,
    docSession,
    triggerRef,
    popoverRef,
    preferredSide,
    gap,
    padding,
    draggable,
    dismissHidden,
  ]);

  return {
    onDragPointerDown: (event: ReactPointerEvent<HTMLElement>) =>
      beginDrag.current?.(event),
  };
}

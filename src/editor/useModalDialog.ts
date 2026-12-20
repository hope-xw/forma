import { listen } from "./events";
import { topActiveModal } from "./modal-stack";
import { useContext, useLayoutEffect, useRef } from "react";
import {
  PopoverSurfaceContext,
  anchoredFocusOwners,
  canRestoreFocus,
} from "./useAnchoredPopover";
/** Isolates modal keyboard input from canvas commands and returns focus on close. */
export function useModalDialog(
  open: boolean,
  close: () => void,
  modal = true,
  { restoreFocus = true }: { restoreFocus?: boolean } = {},
) {
  const active = useContext(PopoverSurfaceContext);
  const ref = useRef<HTMLDivElement>(null),
    closeRef = useRef(close);
  closeRef.current = close;
  useLayoutEffect(() => {
    if (!active || !open || !ref.current) return;
    const previous = document.activeElement as HTMLElement | null,
      dialog = ref.current;
    const focusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
        ),
      ).filter((n) => n.getClientRects().length);
    (focusable()[0] ?? dialog).focus();
    const key = (event: KeyboardEvent) => {
      const topModal = topActiveModal(dialog.ownerDocument);
      if (
        modal
          ? topModal !== dialog
          : topModal || !dialog.contains(event.target as Node)
      )
        return;
      if (event.isComposing || event.keyCode === 229) return;
      if (
        event.key === "Escape" &&
        !(event.target as HTMLElement)?.closest?.("[data-escape-local]")
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeRef.current();
      }
      if (modal && event.key === "Tab") {
        const nodes = focusable(),
          first = nodes[0],
          last = nodes.at(-1);
        if (!first) {
          event.preventDefault();
          dialog.focus();
          return;
        }
        if (!dialog.contains(document.activeElement)) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    const stopKeyDown = listen(document, "keydown", key, true);
    return () => {
      stopKeyDown();
      if (
        restoreFocus &&
        !anchoredFocusOwners.has(dialog) &&
        canRestoreFocus(previous) &&
        document.activeElement !== previous
      )
        previous.focus();
    };
  }, [active, open, modal, restoreFocus]);
  return ref;
}

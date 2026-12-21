import { useLayoutEffect, useRef } from "react";
import { useModalDialog } from "./useModalDialog";
import { useAnchoredPopover } from "./useAnchoredPopover";

export function useInspectorPopup(open: boolean, close: () => void) {
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useModalDialog(open, close, false, { restoreFocus: false });
  const { onDragPointerDown } = useAnchoredPopover({
    open,
    triggerRef: trigger,
    popoverRef: popup,
    draggable: true,
    onClose: close,
  });
  useLayoutEffect(() => {
    if (open)
      trigger.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open]);
  return { trigger, popup, onDragPointerDown };
}

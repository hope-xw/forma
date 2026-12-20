import {
  useRef,
  useLayoutEffect,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { observePointer, type Unsubscribe } from "./events";

// Stop listening when a tab becomes inactive, a document is replaced or the
// initiating panel unmounts before receiving pointerup.
export function usePointerSession(active: boolean, documentSession: number) {
  const dispose = useRef<Unsubscribe | null>(null);
  useLayoutEffect(
    () => () => {
      dispose.current?.();
      dispose.current = null;
    },
    [active, documentSession],
  );
  return (
    event: ReactPointerEvent<HTMLElement>,
    move: (event: PointerEvent) => void,
  ) => {
    if (!active || event.button !== 0) return;
    dispose.current?.();
    dispose.current = observePointer(
      event.currentTarget.ownerDocument.defaultView ?? window,
      event.pointerId,
      move,
    );
  };
}

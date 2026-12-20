import { canvasShortcut } from "../application/editor-shortcuts";
import type { WheelDeltaInput } from "../application/canvas-camera";
import { listenAll } from "./events";

export type CanvasInput =
  | { kind: "wheel"; input: WheelDeltaInput }
  | { kind: "space" | "alt"; pressed: boolean }
  | { kind: "minimap" | "escape" | "reset" };

const editing =
  'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="dialog"],[role="menu"],[role="menuitem"],[role="menuitemcheckbox"]';
const spaceOwner =
  'button,summary,[role="button"],[role="slider"],[role="tab"]';

// React owns the surface lifetime. All native input for that surface is
// attached and detached together, including the non-passive wheel handler.
export function bindCanvasInput(
  surface: HTMLElement,
  host: Window,
  handlingDrag: () => boolean,
  send: (input: CanvasInput) => void,
) {
  return listenAll((on) => {
    on(
      surface,
      "wheel",
      (event) => {
        if (handlingDrag()) {
          event.preventDefault();
          return;
        }
        if (
          (event.target as Element | null)?.closest?.(
            'textarea,[contenteditable="true"]',
          )
        )
          return;
        event.preventDefault();
        const { deltaX, deltaY, deltaMode, ctrlKey, metaKey, shiftKey } = event;
        const rect = surface.getBoundingClientRect();
        send({
          kind: "wheel",
          input: {
            deltaX,
            deltaY,
            deltaMode,
            ctrlKey,
            metaKey,
            shiftKey,
            anchor: {
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
            },
          },
        });
      },
      { passive: false },
    );
    on(host, "keydown", (event) => {
      const target = event.target as Element | null;
      const doc = surface.ownerDocument;
      const action = canvasShortcut(event, {
        modal: !!doc.querySelector('[aria-modal="true"]'),
        menu: event.code === "KeyM" && !!doc.querySelector('[role="menu"]'),
        editingText: !!target?.closest?.(editing),
        spaceOwned: event.code === "Space" && !!target?.closest?.(spaceOwner),
      });
      if (action === "pan" || action === "minimap") event.preventDefault();
      if (action === "pan") send({ kind: "space", pressed: true });
      else if (action) send({ kind: action });
      send({ kind: "alt", pressed: event.altKey });
    });
    on(host, "keyup", (event) => {
      if (event.code === "Space") send({ kind: "space", pressed: false });
      send({ kind: "alt", pressed: event.altKey });
    });
    on(host, "blur", () => send({ kind: "reset" }));
  });
}

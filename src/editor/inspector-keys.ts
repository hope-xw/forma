import type { MouseEvent } from "react";

// A removed button loses focus to <body>. WebKit can also leave it there
// after clicking a button that still exists. A second Delete could then hit
// the canvas. Honor explicit focus transfers (popovers, canvas tools, etc.).
export function keepInspectorFocus(event: MouseEvent<HTMLElement>) {
  const panel = event.currentTarget;
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest<HTMLElement>(
    'button, summary, input[type="range"], [role="slider"]',
  );
  const popover = event.target.closest('[role="dialog"], [role="menu"]');
  if (!control || !(panel.contains(control) || popover)) return;
  const section = control.closest("section");
  const removing = control.hasAttribute("data-stack-remove");
  const row = control.closest(".effect-row, .paint-layer");
  const items = () =>
    Array.from(
      section?.querySelectorAll<HTMLButtonElement>(
        ".effect-name, .paint-settings",
      ) ?? [],
    );
  const index =
    removing && row ? items().findIndex((item) => row.contains(item)) : -1;
  // React processes the child action before this bubbling listener. Resolve
  // the destination after that commit: shadows are keyed by index, paints by ID.
  queueMicrotask(() => {
    const { activeElement, body } = panel.ownerDocument;
    if (!panel.isConnected || panel.closest("[hidden], [inert]")) return;
    if (
      activeElement !== body &&
      activeElement !== panel &&
      !(removing && activeElement === control)
    )
      return;
    if (popover && !popover.isConnected) return;
    const remaining = removing ? items() : [];
    const next = remaining[index] ?? remaining.at(-1);
    const target =
      next ??
      (!removing && control.isConnected && !control.matches(":disabled")
        ? control
        : null) ??
      section?.querySelector<HTMLElement>("[data-stack-add]:enabled") ??
      panel.querySelector<HTMLElement>('.inspector-tabs [aria-pressed="true"]');
    target?.focus({ preventScroll: true });
  });
}

// Canvas and vector editing both listen on the window. A key from a
// focused inspector control must not reach either editing surface.
export function isInspectorEditKey(event: KeyboardEvent) {
  const target = event.target as Element | null;
  // Menus and popovers are portalled to the document body.
  if (
    !target?.closest?.(
      '.right-panel, [role="dialog"], [role="menu"], [data-popover-surface]',
    )
  )
    return false;
  return (
    event.key === "Backspace" ||
    event.key === "Delete" ||
    event.key.startsWith("Arrow") ||
    event.key === "[" ||
    event.key === "]"
  );
}

// WebKit navigates back on Backspace even after both canvas listeners
// have ignored it. Let text editors keep their native deletion behavior.
export function keepsNativeBackspace(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.matches("textarea:read-write, input:read-write"))
  );
}

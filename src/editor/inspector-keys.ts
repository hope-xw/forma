// Canvas and vector editing both listen on the window. A key from a
// focused inspector control must not reach either editing surface.
export function isInspectorEditKey(event: KeyboardEvent) {
  const target = event.target as Element | null;
  if (!target?.closest?.(".right-panel")) return false;
  return (
    event.key === "Backspace" ||
    event.key === "Delete" ||
    event.key.startsWith("Arrow") ||
    event.key === "[" ||
    event.key === "]"
  );
}

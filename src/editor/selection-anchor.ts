import { createSignal } from "../application/signal";

/** Vertical extent in the owning canvas, in CSS pixels after zoom. */
export type SelectionAnchor = Readonly<{
  top: number;
  bottom: number;
  height: number;
}>;

export type WatchSelectionAnchor = (
  onChange: (anchor?: SelectionAnchor) => void,
) => () => void;

/** The composer may open after a selection has been made. Keep the latest
 * extent per document, never a ref to the canvas or a sibling React tree. */
export function createSelectionAnchor() {
  let current: SelectionAnchor | undefined;
  const changes = createSignal<SelectionAnchor | undefined>();
  const watch: WatchSelectionAnchor = (onChange) => {
    onChange(current);
    return changes.subscribe(onChange);
  };
  return {
    watch,
    publish(next?: SelectionAnchor) {
      if (
        next?.top === current?.top &&
        next?.bottom === current?.bottom &&
        next?.height === current?.height
      )
        return;
      current = next;
      changes.emit(current);
    },
  };
}

export function composerDock(
  anchor: SelectionAnchor | undefined,
  contentHeight: number,
) {
  if (!anchor || anchor.bottom < 0 || anchor.top > anchor.height) return;
  // Match the two dock insets in agent-canvas-experience.css. Keep the
  // heading reachable when a fitted board fills the short viewport.
  const below = anchor.height - anchor.bottom - 72;
  const above = anchor.top - 44;
  if (below >= contentHeight + 8) return "bottom";
  if (above >= contentHeight + 8) return "top";
  if (anchor.bottom - anchor.top >= anchor.height / 2) return "bottom";
  return above > below ? "top" : "bottom";
}

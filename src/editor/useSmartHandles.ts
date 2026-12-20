import { listen } from "./events";
import { useCallback, useLayoutEffect, useRef, type PointerEvent } from "react";
import type { DesignDocument } from "../domain/document";
import {
  arrangeGrid,
  gridPlacement,
  type SmartGrid,
} from "../domain/smart-selection";
import type { EditorController } from "./useEditor";
import type { Point, Viewport } from "../domain/geometry";
import { vector, inverse, type Matrix } from "../domain/transforms";
import { previewGeometry } from "../application/geometry-preview";
import type { Operation } from "../domain/commands";

export type SmartHandlesProps = {
  active?: boolean;
  editor: EditorController;
  grid: SmartGrid;
  viewport: Viewport;
  matrix: Matrix;
};
export function useSmartHandles({
  active = true,
  editor: e,
  grid,
  viewport,
  matrix,
}: SmartHandlesProps) {
  const gesture = useRef<{
    type: "gapX" | "gapY" | "item";
    index: number;
    start: Point;
    ops: Operation[];
    revision: number;
    pointerId: number;
    target: HTMLButtonElement;
  } | null>(null);
  const ownedPreviewRef = useRef<DesignDocument | null>(null);
  const activeRef = useRef(active);
  const { setLocalPreview, setPreview, previewRef, hasExternalPreview } = e;
  const publish = useCallback(
    (next: DesignDocument | null) => {
      const owned = ownedPreviewRef.current;
      if (hasExternalPreview || (previewRef && previewRef.current !== owned))
        return false;
      if (owned !== next) {
        if (setLocalPreview) {
          if (!setLocalPreview(owned, next)) return false;
        } else {
          setPreview(next);
        }
        ownedPreviewRef.current = next;
      }
      return true;
    },
    [hasExternalPreview, previewRef, setLocalPreview, setPreview],
  );
  const places = gridPlacement(grid);
  const cancel = useCallback(() => {
    const state = gesture.current;
    gesture.current = null;
    if (state?.target.hasPointerCapture(state.pointerId))
      state.target.releasePointerCapture(state.pointerId);
    const released = publish(null);
    ownedPreviewRef.current = null;
    return released;
  }, [publish]);
  useLayoutEffect(() => {
    activeRef.current = active;
    if (!active) {
      cancel();
      return;
    }
    const stopBlur = listen(window, "blur", cancel);
    return () => {
      activeRef.current = false;
      stopBlur();
      cancel();
    };
  }, [active, cancel, e.tool, e.selection, e.committed]);
  if (
    !gesture.current &&
    places.some(
      (p) => Math.abs(p.x - p.box.x) > 0.6 || Math.abs(p.y - p.box.y) > 0.6,
    )
  )
    return null;
  function begin(
    ev: PointerEvent<HTMLButtonElement>,
    type: "gapX" | "gapY" | "item",
    index: number,
  ) {
    if (
      !activeRef.current ||
      ev.button !== 0 ||
      gesture.current ||
      hasExternalPreview ||
      previewRef?.current
    )
      return;
    ev.stopPropagation();
    ev.currentTarget.focus({ preventScroll: true });
    ev.currentTarget.setPointerCapture(ev.pointerId);
    gesture.current = {
      type,
      index,
      start: { x: ev.clientX, y: ev.clientY },
      ops: [],
      revision: e.committed.revision,
      pointerId: ev.pointerId,
      target: ev.currentTarget,
    };
  }
  function move(ev: PointerEvent<HTMLButtonElement>) {
    const state = gesture.current;
    if (!activeRef.current || !state || state.pointerId !== ev.pointerId)
      return;
    if (e.committed.revision !== state.revision) {
      cancel();
      return;
    }
    const delta = vector(inverse(matrix), {
      x: (ev.clientX - state.start.x) / viewport.zoom,
      y: (ev.clientY - state.start.y) / viewport.zoom,
    });
    if (state.type === "item") {
      const p = places[state.index],
        x = p.x + p.box.width / 2 + delta.x,
        y = p.y + p.box.height / 2 + delta.y;
      const nearest = places.reduce(
        (best, next, i) => {
          const d = Math.hypot(
            x - next.x - next.box.width / 2,
            y - next.y - next.box.height / 2,
          );
          return d < best.distance ? { distance: d, index: i } : best;
        },
        { index: state.index, distance: Infinity },
      ).index;
      const items = grid.items.slice();
      items.splice(nearest, 0, items.splice(state.index, 1)[0]);
      state.ops = arrangeGrid(grid, items);
    } else {
      const gap = Math.round(
        grid[state.type] + (state.type === "gapX" ? delta.x : delta.y),
      );
      state.ops = arrangeGrid({ ...grid, [state.type]: Math.max(0, gap) });
    }
    if (
      !publish(
        state.ops.length ? previewGeometry(e.committed, state.ops) : null,
      )
    )
      cancel();
  }
  function end(ev: PointerEvent<HTMLButtonElement>) {
    const state = gesture.current;
    if (!activeRef.current || !state || state.pointerId !== ev.pointerId)
      return;
    ev.stopPropagation();
    if (cancel() && state.ops.length)
      e.attempt(() => e.apply(state.ops, state.revision));
  }
  function cancelPointer(ev: PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.pointerId === ev.pointerId) cancel();
  }
  const startSpacingDrag = (
    type: "gapX" | "gapY" | "item",
    index: number,
    ev: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    if (!activeRef.current) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      cancel();
      return;
    }
    if (hasExternalPreview || previewRef?.current) return;
    if (
      type !== "item" &&
      ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(ev.key)
    ) {
      ev.preventDefault();
      ev.stopPropagation();
      const delta =
        (ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 1) *
        (ev.shiftKey ? 10 : 1);
      const ops = arrangeGrid({
        ...grid,
        [type]: Math.max(0, grid[type] + delta),
      });
      if (ops.length) e.attempt(() => e.apply(ops));
      return;
    }
    if (
      type !== "item" ||
      ![
        "Backspace",
        "Delete",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
      ].includes(ev.key)
    )
      return;
    ev.stopPropagation();
    ev.preventDefault();
    const items = grid.items.slice();
    const [chosen] = items.splice(index, 1);
    if (ev.key === "Backspace" || ev.key === "Delete") {
      e.attempt(() => {
        e.apply([
          { type: "remove", id: chosen.node.id },
          ...arrangeGrid(grid, items),
        ]);
        e.setSelection(items.map((i) => i.node.id));
      });
    } else {
      const offset =
        ev.key === "ArrowLeft"
          ? -1
          : ev.key === "ArrowRight"
            ? 1
            : ev.key === "ArrowUp"
              ? -grid.columns
              : grid.columns;
      const at = Math.min(items.length, Math.max(0, index + offset));
      items.splice(at, 0, chosen);
      const ops = arrangeGrid(grid, items);
      if (ops.length) e.attempt(() => e.apply(ops));
    }
  };
  return {
    grid,
    viewport,
    matrix,
    places,
    begin,
    move,
    end,
    cancelPointer,
    startSpacingDrag,
  };
}

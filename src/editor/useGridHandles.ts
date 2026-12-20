import { listenAll } from "./events";
import { layoutRuleAt, responsiveSpacing } from "../domain/layout-breakpoints";
import { useEffect, useRef, type PointerEvent } from "react";
import { previewGeometry } from "../application/geometry-preview";
import type { Operation } from "../domain/commands";
import type { DesignDocument, DesignNode } from "../domain/document";
import type { Rect } from "../domain/geometry";
import { gridSceneMetrics } from "../domain/grid-drop";
import { parseTracks } from "../domain/grid-tracks";
import { flowInsets } from "../domain/sizing";
import { inverse, vector, type Matrix } from "../domain/transforms";
import type { EditorController } from "./useEditor";

export type Axis = "column" | "row";

export type GridHandlesProps = {
  editor: EditorController;
  node: DesignNode;
  boxes: Map<string, Rect>;
  zoom: number;
  matrix: Matrix;
};
export function useGridHandles({
  editor: e,
  node,
  boxes,
  zoom,
  matrix,
}: GridHandlesProps) {
  const gesture = useRef<{
    axis: Axis;
    index: number;
    size: number;
    tracks: string[];
    base: DesignDocument;
    preview: DesignDocument | null;
    x: number;
    y: number;
    op?: Operation;
  } | null>(null);
  function clearOwnedPreview(owned: DesignDocument | null) {
    if (owned && e.previewRef.current === owned)
      e.setPreview((current) => (current === owned ? null : current));
  }
  function cancel() {
    const g = gesture.current;
    if (!g) return;
    gesture.current = null;
    clearOwnedPreview(g.preview);
  }
  function canStartEdit() {
    return (
      !gesture.current &&
      e.previewRef.current === null &&
      e.doc === e.committed &&
      e.historyRef.current.present === e.committed
    );
  }
  useEffect(() => {
    const escape = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && gesture.current) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        cancel();
      }
    };
    const stopWindowEvents = listenAll((on) => {
      on(window, "keydown", escape, true);
      on(window, "blur", cancel);
    });
    return () => {
      stopWindowEvents();
      cancel();
    };
  }, [e.setPreview]);
  const grid = gridSceneMetrics(e.doc, node, boxes);
  const box = boxes.get(node.id)!;
  const inset = flowInsets({
    ...node,
    style: { ...node.style, ...responsiveSpacing(node.style, box.width) },
  });
  const narrow = layoutRuleAt(node.style, box.width)?.columns !== undefined;
  const specs = (axis: Axis, index: number) => {
    const raw =
      axis === "column" ? node.style.gridTracks : node.style.gridRowTracks;
    const tracks = raw
      ? parseTracks(raw).map((t) =>
          t.unit === "auto" ? "auto" : t.value + t.unit,
        )
      : [];
    const count = axis === "column" ? grid.count : index + 1;
    while (tracks.length < count)
      tracks.push(
        axis === "column"
          ? "1fr"
          : node.style.gridRowHeight
            ? node.style.gridRowHeight + "px"
            : "auto",
      );
    return tracks;
  };
  const operation = (
    axis: Axis,
    index: number,
    tracks: string[],
    value: number,
  ): Operation => {
    const next = tracks.slice();
    next[index] = Math.max(1, Math.min(10000, Math.round(value))) + "px";
    return {
      type: "update",
      id: node.id,
      patch: {},
      style: {
        [axis === "column" ? "gridTracks" : "gridRowTracks"]: next.join(" "),
      },
    };
  };
  function move(ev: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g) return;
    if (
      e.historyRef.current.present !== g.base ||
      e.previewRef.current !== g.preview
    ) {
      cancel();
      return;
    }
    const d = vector(inverse(matrix), {
      x: (ev.clientX - g.x) / zoom,
      y: (ev.clientY - g.y) / zoom,
    });
    const delta = g.axis === "column" ? d.x : d.y;
    if (Math.abs(delta) < 0.5) {
      g.op = undefined;
      clearOwnedPreview(g.preview);
      g.preview = null;
      return;
    }
    g.op = operation(g.axis, g.index, g.tracks, g.size + delta);
    g.preview = previewGeometry(g.base, [g.op]);
    e.setPreview(g.preview);
  }
  const rowGap = responsiveSpacing(node.style, box.width).rowGap ?? grid.gap;

  const finishGridDrag = (ev: React.PointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g) return;
    ev.stopPropagation();
    if (
      e.historyRef.current.present !== g.base ||
      e.previewRef.current !== g.preview
    ) {
      cancel();
      return;
    }
    const { op, base } = g;
    cancel();
    if (op) e.attempt(() => e.apply([op], base.revision));
  };
  const startGridDrag = (
    col: boolean,
    axis: Axis,
    index: number,
    size: number,
    ev: React.KeyboardEvent<HTMLButtonElement>,
  ) => {
    const keys = col ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    const k = keys.indexOf(ev.key);
    if (k < 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (!canStartEdit()) return;
    e.attempt(() =>
      e.apply([
        operation(
          axis,
          index,
          specs(axis, index),
          size + (k ? 1 : -1) * (ev.shiftKey ? 10 : 1),
        ),
      ]),
    );
  };
  const startTrackResize = (
    axis: Axis,
    index: number,
    size: number,
    ev: React.PointerEvent<HTMLButtonElement>,
  ) => {
    if (ev.button !== 0 || !canStartEdit()) return;
    ev.preventDefault();
    ev.stopPropagation();
    ev.currentTarget.focus({ preventScroll: true });
    ev.currentTarget.setPointerCapture(ev.pointerId);
    gesture.current = {
      axis,
      index,
      size,
      tracks: specs(axis, index),
      x: ev.clientX,
      y: ev.clientY,
      base: e.committed,
      preview: null,
    };
  };

  return {
    startTrackResize,
    zoom,
    gesture,
    cancel,
    grid,
    box,
    inset,
    narrow,
    move,
    rowGap,
    finishGridDrag,
    startGridDrag,
  };
}

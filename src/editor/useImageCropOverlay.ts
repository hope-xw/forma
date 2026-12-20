import { listen } from "./events";
import {
  useEffect,
  useRef,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { imageViewport, type ImageFill } from "../domain/images";
import type { DesignDocument, DesignNode } from "../domain/document";
import type { Rect } from "../domain/geometry";
import { inverse, vector, type Matrix } from "../domain/transforms";
import { previewGeometry } from "../application/geometry-preview";
import type { EditorController } from "./useEditor";
import {
  cropLimit as limit,
  dragImageCrop,
  type CropHandle,
} from "./image-crop";

export type ImageCropOverlayProps = {
  editor: EditorController;
  node: DesignNode;
  box: Rect;
  matrix: Matrix;
  zoom: number;
  style: CSSProperties;
};
export function useImageCropOverlay({
  editor: e,
  node,
  box,
  matrix,
  zoom,
  style,
}: ImageCropOverlayProps) {
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    base: DesignDocument;
    x: number;
    y: number;
    handle: CropHandle;
    original: ImageFill;
    last: ImageFill;
  } | null>(null);
  const fill = node.image!;
  const asset = e.committed.images?.[fill.assetId];
  const area = imageViewport(node.style, box.width, box.height);
  const { setPreview, setCropping } = e;
  useEffect(() => {
    surface.current?.focus({ preventScroll: true });
    const cancel = () => {
      if (drag.current) {
        drag.current = null;
        setPreview(null);
      }
    };
    const stopBlur = listen(window, "blur", cancel);
    return () => {
      stopBlur();
      cancel();
    };
  }, [setPreview]);
  const finish = () => {
    if (drag.current) {
      drag.current = null;
      setPreview(null);
    }
    setCropping(null);
    surface.current
      ?.closest<HTMLElement>(".editor-canvas")
      ?.focus({ preventScroll: true });
  };
  const change = (ev: PointerEvent<HTMLDivElement>) => {
    const g = drag.current;
    if (!g || g.id !== ev.pointerId || !asset) return;
    if (e.historyRef.current.present !== g.base) {
      drag.current = null;
      setPreview(null);
      return;
    }
    const delta = vector(inverse(matrix), {
      x: (ev.clientX - g.x) / zoom,
      y: (ev.clientY - g.y) / zoom,
    });
    const next = dragImageCrop(
      g.original,
      asset,
      area,
      g.handle,
      delta,
      ev.altKey,
    );
    if (next.x === g.last.x && next.y === g.last.y && next.zoom === g.last.zoom)
      return;
    g.last = next;
    setPreview(
      previewGeometry(e.committed, [
        { type: "update", id: node.id, patch: { image: next } },
      ]),
    );
  };
  const finishCrop = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (ev.pointerId !== drag.current?.id) return;
    ev.stopPropagation();
    change(ev);
    const g = drag.current;
    drag.current = null;
    setPreview(null);
    if (
      g &&
      (g.last.x !== g.original.x ||
        g.last.y !== g.original.y ||
        g.last.zoom !== g.original.zoom)
    )
      e.attempt(() =>
        e.apply(
          [{ type: "update", id: node.id, patch: { image: g.last } }],
          g.base.revision,
        ),
      );
  };
  const editCrop = (ev: React.KeyboardEvent<HTMLDivElement>) => {
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === "Escape" || ev.key === "Enter") {
      ev.preventDefault();
      ev.stopPropagation();
      finish();
      return;
    }
    if (
      drag.current ||
      ![
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "+",
        "=",
        "-",
      ].includes(ev.key)
    )
      return;
    ev.preventDefault();
    ev.stopPropagation();
    const step = ev.shiftKey ? 10 : 1;
    const next = { ...fill };
    if (ev.key === "ArrowLeft" || ev.key === "ArrowRight")
      next.x = limit(fill.x + (ev.key === "ArrowRight" ? step : -step), 0, 100);
    else if (ev.key === "ArrowDown" || ev.key === "ArrowUp")
      next.y = limit(fill.y + (ev.key === "ArrowDown" ? step : -step), 0, 100);
    else
      next.zoom = limit(fill.zoom + (ev.key === "-" ? -0.1 : 0.1) * step, 1, 8);
    if (next.x !== fill.x || next.y !== fill.y || next.zoom !== fill.zoom)
      e.update({ image: next });
  };
  const beginCrop = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (
      ev.button !== 0 ||
      !ev.isPrimary ||
      drag.current ||
      e.previewRef.current !== null ||
      e.historyRef.current.present !== e.committed
    )
      return;
    ev.stopPropagation();
    ev.preventDefault();
    ev.currentTarget.focus({ preventScroll: true });
    ev.currentTarget.setPointerCapture(ev.pointerId);
    const handleEl = (ev.target as HTMLElement).closest<HTMLElement>(
      "[data-crop-handle]",
    );
    const handle = (handleEl?.dataset.cropHandle as CropHandle) ?? "pan";
    drag.current = {
      id: ev.pointerId,
      base: e.committed,
      x: ev.clientX,
      y: ev.clientY,
      handle,
      original: fill,
      last: fill,
    };
  };

  function cancelLostCrop() {
    if (drag.current) {
      drag.current = null;
      setPreview(null);
    }
  }
  return {
    cancelLostCrop,
    beginCrop,
    style,
    surface,
    finish,
    change,
    finishCrop,
    editCrop,
  };
}

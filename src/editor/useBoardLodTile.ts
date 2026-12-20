import { useLayoutEffect, useRef } from "react";
import { computeTileResolution } from "../application/board-lod";
import { resolveNode } from "../domain/design-system";
import type { DesignDocument, DesignNode } from "../domain/document";
import type { Rect } from "../domain/geometry";
import { symbolPaintForView } from "../domain/symbol-background";
import { boardTileCache, summaryFill } from "./board-tile-cache";

export interface Props {
  document: DesignDocument;
  node: DesignNode;
  rect: Rect;
  bounds: Map<string, Rect>;
  zoom: number;
  dpr?: number;
  showLayoutGuides?: boolean;
}

export function useTileDisplay({
  document: doc,
  node,
  rect,
  bounds,
  zoom,
  dpr = globalThis.devicePixelRatio || 1,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorSpace = doc.colorProfile ?? "srgb";
  const displayedKey = useRef<string>(undefined);
  const resolved = symbolPaintForView(resolveNode(doc, node), "canvas");
  const s = resolved.style;
  const placeholder = useRef(summaryFill(doc, resolved));
  const { width, height } = computeTileResolution(
    rect.width,
    rect.height,
    zoom,
    dpr,
  );

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
      }
    };
  }, [colorSpace]);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;
    return boardTileCache.request(
      doc,
      node.id,
      bounds,
      width,
      height,
      (tile, key) => {
        if (displayedKey.current === key && canvas.width) return;
        const ctx = canvas.getContext("2d", {
          colorSpace,
        });
        if (!ctx) return;
        canvas.width = tile.width;
        canvas.height = tile.height;
        ctx.drawImage(tile.canvas, 0, 0);
        displayedKey.current = key;
        host.style.background = "transparent";
      },
    );
  }, [doc, node.id, bounds, width, height, colorSpace]);
  return { doc, node, rect, canvasRef, s, placeholder };
}

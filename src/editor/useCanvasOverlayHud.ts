import { listen } from "./events";
import { useLayoutEffect, useRef } from "react";
import type { Rect, Viewport } from "../domain/geometry";

export interface CameraChannelLike {
  get(): Viewport;
  subscribeLive(
    listener: (state: { viewport: Viewport; interacting: boolean }) => void,
  ): () => void;
}

export type Size = Pick<Rect, "width" | "height">;

function canvasColors(canvas: HTMLCanvasElement) {
  const style = getComputedStyle(canvas);
  const color = (token: string, fallback: string) =>
    style.getPropertyValue(token).trim() || fallback;
  return {
    grid: color("--hud-grid", "rgba(162, 168, 180, 0.28)"),
    red: color("--figma-red", "#f24822"),
    blue: color("--forma-selection", "#2a3ffa"),
    purple: color("--figma-purple", "#9747ff"),
    frame: color("--minimap-frame", "#626873"),
    outline: color("--minimap-outline", "#949ba5"),
  };
}

export interface CanvasFrame extends Size {
  ctx: CanvasRenderingContext2D;
  viewport: Viewport;
  dpr: number;
  colors: ReturnType<typeof canvasColors>;
}

/** Share the same physical-pixel sizing and live-camera cadence on both surfaces. */
export function useCameraCanvas(
  camera: CameraChannelLike,
  draw: (frame: CanvasFrame) => void,
  sizeHint?: Size,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const painter = useRef(draw);
  const invalidate = useRef<(() => void) | null>(null);
  const hintWidth = sizeHint?.width ?? 0,
    hintHeight = sizeHint?.height ?? 0;
  useLayoutEffect(() => {
    painter.current = draw;
    invalidate.current?.();
  }, [draw]);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let viewport = camera.get();
    let width = canvas.clientWidth || hintWidth,
      height = canvas.clientHeight || hintHeight;
    let colors = canvasColors(canvas);
    let raf: number | null = null;

    function paint() {
      raf = null;
      if (!canvas || !ctx || width <= 0 || height <= 0) return;
      const ratio = window.devicePixelRatio;
      const dpr = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
      const pixelsX = Math.max(1, Math.round(width * dpr)),
        pixelsY = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== pixelsX) canvas.width = pixelsX;
      if (canvas.height !== pixelsY) canvas.height = pixelsY;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, pixelsX / dpr, pixelsY / dpr);
      painter.current({ ctx, width, height, dpr, viewport, colors });
    }
    function schedule() {
      if (raf === null) raf = requestAnimationFrame(paint);
    }
    invalidate.current = schedule;
    const unsubscribe = camera.subscribeLive((state) => {
      viewport = state.viewport;
      schedule();
    });
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(([entry]) => {
            width = entry.contentRect.width;
            height = entry.contentRect.height;
            schedule();
          });
    const resizeWindow = () => {
      width = canvas.clientWidth || hintWidth;
      height = canvas.clientHeight || hintHeight;
      schedule();
    };
    resize?.observe(canvas);
    const stopResize = resize
      ? undefined
      : listen(window, "resize", resizeWindow);
    const theme = new MutationObserver(() => {
      colors = canvasColors(canvas);
      schedule();
    });
    const themeRoot =
      canvas.closest("[data-theme]") ?? document.documentElement;
    theme.observe(themeRoot, { attributeFilter: ["data-theme"] });
    if (themeRoot !== document.documentElement)
      theme.observe(document.documentElement, {
        attributeFilter: ["data-theme"],
      });
    // Moving a window between displays can change DPR without changing its CSS size.
    let resolution = window.matchMedia(
      `(resolution: ${window.devicePixelRatio}dppx)`,
    );
    function updateResolution() {
      stopResolution();
      resolution = window.matchMedia(
        `(resolution: ${window.devicePixelRatio}dppx)`,
      );
      stopResolution = listen(resolution, "change", updateResolution);
      schedule();
    }
    let stopResolution = listen(resolution, "change", updateResolution);
    paint();
    return () => {
      invalidate.current = null;
      unsubscribe();
      resize?.disconnect();
      stopResize?.();
      theme.disconnect();
      stopResolution();
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, [camera, hintWidth, hintHeight]);
  return { canvasRef, invalidate };
}

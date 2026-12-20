import { useId, useLayoutEffect, useRef, useState } from "react";
import { watchGlassArtwork } from "./glass-artwork";
import { lensFor, type LensTextures, type LiquidPaint } from "./glass-lens";
import { listenRuntime } from "./runtime-host";
import { viewportSelector } from "./runtime-layout";

// A clipped paint-only face is transparent to input. The interactive layer
// also marks the end of the backdrop stack when projecting nearby artwork.
function glassOwner(layer: HTMLElement | null) {
  const face = layer?.parentElement;
  return face?.hasAttribute("data-corner-face") ? face.parentElement : face;
}

export function useLiquidGlass(paint: LiquidPaint) {
  const id = "forma-lens-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const surface = useRef<HTMLSpanElement>(null);
  const artwork = useRef<HTMLSpanElement>(null);
  const [maps, setMaps] = useState<LensTextures>();
  const {
    sample,
    refraction,
    blur,
    colors,
    highlight,
    shape,
    corner,
    corners: curves,
    clipped,
  } = paint;
  const curveKey = corner?.join("/") ?? curves?.join("|");
  // WebKit accepts url() in some CSS probes without sampling a backdrop.
  // Keep the native, prefixed blur intact on those engines.
  const canProbe =
    typeof CSS !== "undefined" && typeof CSS.supports === "function";
  const supportsLens =
    canProbe &&
    !CSS.supports("-webkit-backdrop-filter", "blur(1px)") &&
    typeof navigator !== "undefined" &&
    /(?:Chrome|Chromium)\//.test(navigator.userAgent) &&
    CSS.supports("backdrop-filter", "url(#" + id + ")");
  // Chromium clips feImage to the physical backdrop at zoom < 1. Give
  // only the sampling plane a smaller local coordinate space and scale it
  // back to the exact border box. Keep the texture, text and mask full size.
  // Use powers of two so a pan or a small zoom step costs no remeasurement.
  const [unit, setUnit] = useState(1);
  useLayoutEffect(() => {
    const camera = surface.current?.closest<HTMLElement>(viewportSelector);
    if (!camera || !sample || !supportsLens) return;
    const sync = () => {
      const zoom =
        Number(camera.style.transform.match(/scale\(([\d.]+)\)/)?.[1]) || 1;
      setUnit(2 ** Math.max(0, Math.min(6, Math.ceil(-Math.log2(zoom)))));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(camera, { attributes: true, attributeFilter: ["style"] });
    return () => observer.disconnect();
  }, [sample, supportsLens]);
  // A clip-path makes the owner a backdrop root. A filter on a child
  // would sample an empty buffer. At native size filter the owner itself.
  // Smaller zooms require a scaled plane, so project the artwork there.
  const useBackdrop = supportsLens && !(clipped && unit > 1);
  const project =
    !useBackdrop &&
    canProbe &&
    typeof SVGFEDisplacementMapElement !== "undefined" &&
    CSS.supports("filter", "url(#" + id + ")");
  // Projected artwork and its filter already share local coordinates.
  const sampleUnit = useBackdrop ? unit : 1;
  // Use whole local pixels. Rounding a fractional feImage extent clips
  // the opposing edge before it is magnified back into place.
  const width = Math.max(1, Math.floor((maps?.width ?? 1) / sampleUnit));
  const height = Math.max(1, Math.floor((maps?.height ?? 1) / sampleUnit));
  const sx = (maps?.width ?? 1) / width,
    sy = (maps?.height ?? 1) / height;
  const pixel = Math.sqrt(sx * sy);
  useLayoutEffect(() => {
    const layer = surface.current;
    const el = layer?.parentElement;
    if (!el || !layer || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const style = getComputedStyle(el);
      // Include the authored hairline in the rounded surface. Leaving a
      // transparent gap outside the tint produces a second bright outline.
      const hairline = [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ].map((value) => {
        const size = parseFloat(value);
        return size > 0 && size <= 1 ? size : 0;
      });
      const inset = hairline.map((n) => -n + "px").join(" ");
      if (layer.style.getPropertyValue("--lens-inset") !== inset)
        layer.style.setProperty("--lens-inset", inset);
      const w = layer.clientWidth,
        h = layer.clientHeight;
      if (!w || !h) return;
      const clamp = (s: string) =>
        Math.max(
          0,
          Math.min(
            w / 2,
            h / 2,
            (parseFloat(s) || 0) * (s.endsWith("%") ? Math.min(w, h) / 100 : 1),
          ),
        );
      const corners = [
        style.borderTopLeftRadius,
        style.borderTopRightRadius,
        style.borderBottomRightRadius,
        style.borderBottomLeftRadius,
      ].map(clamp);
      setMaps(
        lensFor(
          w,
          h,
          corners,
          window.devicePixelRatio || 1,
          shape === "50%",
          undefined,
          corner,
          curves,
        ),
      );
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    return () => resize.disconnect();
  }, [shape, curveKey]);
  const [opaque, setOpaque] = useState(false);
  const [painted, setPainted] = useState(false);
  const layered = !!(maps && sample && !opaque);
  const direct = layered && useBackdrop;
  const onOwner = direct && clipped;
  const projected = layered && project;
  useLayoutEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const preference = window.matchMedia(
      "(prefers-reduced-transparency: reduce), (forced-colors: active)",
    );
    const update = () => setOpaque(preference.matches);
    update();
    return listenRuntime(preference, "change", update);
  }, []);
  const edge =
    [
      colors,
      blur > 0 &&
        "blur(" +
          (onOwner && !refraction ? blur : Math.min(blur, 1.05)) / pixel +
          "px)",
      refraction && "url(#" + id + ")",
    ]
      .filter(Boolean)
      .join(" ") || "none";
  useLayoutEffect(() => {
    const owner = surface.current?.parentElement;
    if (!owner) return;
    // Keep the native blur on the owner in WebKit. Applying it to nested
    // spans can cause WebKit to blur the tint and even later foreground ink
    // back into the surface. In both paths, tint the whole plate only once.
    const filterOwner =
      owner.hasAttribute("data-corner-face") &&
      !owner.style.backdropFilter &&
      !owner.style.getPropertyValue("-webkit-backdrop-filter")
        ? (glassOwner(surface.current) ?? owner)
        : owner;
    filterOwner.style.setProperty(
      "--forma-lens-filter",
      onOwner ? edge : direct || opaque ? "none" : "initial",
    );
    owner.style.setProperty(
      "--forma-lens-tint",
      layered || opaque ? "transparent" : "initial",
    );
    return () => {
      filterOwner.style.removeProperty("--forma-lens-filter");
      owner.style.removeProperty("--forma-lens-tint");
    };
  }, [direct, layered, opaque, edge, onOwner]);
  useLayoutEffect(() => {
    const owner = glassOwner(surface.current);
    const plane = artwork.current;
    if (!projected || !owner || !plane) return;
    return watchGlassArtwork(owner, plane, setPainted);
  }, [projected, maps]);
  useLayoutEffect(() => {
    const layer = surface.current;
    const el = glassOwner(layer);
    if (
      !el ||
      !layer ||
      !highlight ||
      opaque ||
      typeof window.matchMedia !== "function"
    )
      return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const move = (e: PointerEvent) => {
      if (motion.matches) return;
      const rect = el.getBoundingClientRect();
      layer.style.setProperty(
        "--glint-position",
        ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100 +
          "% " +
          ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100 +
          "%",
      );
    };
    const clear = () => layer.style.removeProperty("--glint-position");
    const release = (e: PointerEvent) => {
      if (e.pointerType === "touch") clear();
    };
    const releaseListeners = [
      listenRuntime(motion, "change", clear),
      listenRuntime(el, "pointerdown", move),
      listenRuntime(el, "pointermove", move),
      listenRuntime(el, "pointerup", release),
      listenRuntime(el, "pointercancel", clear),
      listenRuntime(el, "pointerleave", clear),
    ];
    return () => {
      for (const release of releaseListeners) release();
      clear();
    };
  }, [highlight, opaque]);
  const sampler = direct
    ? "backdrop"
    : projected && painted
      ? "artwork"
      : "none";
  return {
    id,
    surface,
    artwork,
    maps,
    sampler,
    opaque,
    layered,
    project,
    projected,
    direct,
    onOwner,
    width,
    height,
    pixel,
    unit,
    sx,
    sy,
    edge,
  };
}

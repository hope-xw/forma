import type { CornerPaint, CornerSize } from "./corner-surface";
import {
  useRef,
  useState,
  useLayoutEffect,
  useContext,
  useId,
  type CSSProperties,
} from "react";
import type { RuntimeNode, GlassSample } from "./runtime-model";
import { RuntimeHostContext } from "./runtime-host";

// The embedding surface owns this marker. Keep the inline-scale fallback for
// apps embedding an earlier generated player or their own zoom wrapper.
export const viewportSelector =
  '[data-forma-viewport],[style*="transform: scale("]';
function observeScale(element: Element, measure: () => void) {
  const surface = element.closest(viewportSelector);
  if (!surface) return;
  const observer = new MutationObserver(measure);
  observer.observe(surface, { attributes: true, attributeFilter: ["style"] });
  return observer;
}

// Layout reads, observer lifetimes and raster coverage caches stay local to
// the standalone renderer. These hooks have no dependency on editor services.
// The browser snaps an absolutely positioned SVG viewport to the device-pixel grid.
// Glyph positions are measured in design space, so restore that viewport's fractional origin.
function svgTextPhase(box: HTMLElement) {
  const rect = box.getBoundingClientRect(),
    dpr = window.devicePixelRatio || 1;
  const sx = rect.width / (box.offsetWidth || rect.width),
    sy = rect.height / (box.offsetHeight || rect.height);
  const phase = (at: number, scale: number) =>
    scale ? (at - Math.round(at * dpr) / dpr) / scale : 0;
  return { x: phase(rect.left, sx), y: phase(rect.top, sy) };
}

// Native Figma exports use sixteen levels of glyph coverage. Sample the editable
// source outline in small strips at native 1×. Zoomed and HiDPI views keep SVG.
const outlineCoverageCache = new Map<string, string>();
let outlineCoverageBytes = 0;
function outlineCoverage(
  d: string,
  width: number,
  height: number,
  phaseX: number,
  phaseY: number,
  offsets?: { start: number; shiftY: number }[],
  fillRule: CanvasFillRule = "nonzero",
) {
  const w = Math.ceil(width),
    h = Math.ceil(height);
  if (w > 512 || w * h > 96_000) return undefined;
  const key =
    [w, h, phaseX, phaseY, fillRule, JSON.stringify(offsets)].join(",") +
    ":" +
    d;
  const cached = outlineCoverageCache.get(key);
  if (cached) return cached;
  const image = document.createElement("canvas");
  image.width = w;
  image.height = h;
  const output = image.getContext("2d");
  if (!output) return undefined;
  const scale = 16,
    samples = scale * scale;
  const strip = document.createElement("canvas");
  strip.width = w * scale;
  const stripRows = Math.min(
    h,
    Math.max(1, Math.floor(524288 / (w * samples))),
  );
  strip.height = stripRows * scale;
  const input = strip.getContext("2d", { willReadFrequently: true });
  if (!input) return undefined;
  const path = new Path2D(offsets?.length ? undefined : d);
  if (offsets?.length) {
    let start = 0,
      shiftY = 0;
    for (const stop of [...offsets, { start: d.length, shiftY: 0 }]) {
      if (stop.start > start)
        path.addPath(
          new Path2D(d.slice(start, stop.start)),
          new DOMMatrix().translate(0, shiftY),
        );
      start = stop.start;
      shiftY = stop.shiftY;
    }
  }
  const result = output.createImageData(w, h);
  for (let top = 0; top < h; top += stripRows) {
    const rows = Math.min(stripRows, h - top);
    input.resetTransform();
    input.clearRect(0, 0, strip.width, strip.height);
    input.setTransform(
      scale,
      0,
      0,
      scale,
      phaseX * scale,
      (phaseY - top) * scale,
    );
    input.fill(path, fillRule);
    const data = input.getImageData(0, 0, strip.width, rows * scale).data;
    for (let y = 0; y < rows; y++) {
      const totals = new Uint32Array(w);
      for (let j = 0; j < scale; j++) {
        let pixel = 4 * (y * scale + j) * strip.width + 3;
        for (let x = 0; x < w; x++) {
          let sum = 0;
          for (let i = 0; i < scale; i++, pixel += 4) sum += data[pixel];
          totals[x] += sum;
        }
      }
      for (let x = 0; x < w; x++) {
        const alpha = Math.round((16 * totals[x]) / (255 * samples));
        const at = 4 * ((top + y) * w + x);
        result.data[at] = result.data[at + 1] = result.data[at + 2] = 255;
        result.data[at + 3] = Math.round((255 * alpha) / 16);
      }
    }
  }
  output.putImageData(result, 0, 0);
  const uri = image.toDataURL("image/png");
  outlineCoverageCache.set(key, uri);
  outlineCoverageBytes += key.length + uri.length;
  for (const [oldKey, oldUri] of outlineCoverageCache) {
    if (outlineCoverageBytes <= 4 * 1024 * 1024) break;
    outlineCoverageCache.delete(oldKey);
    outlineCoverageBytes -= oldKey.length + oldUri.length;
  }
  return uri;
}

export function useSourceGlyphs(
  shape: NonNullable<
    RuntimeNode["sourceTextShape"] | RuntimeNode["sourceTextLayout"]
  >,
) {
  const ref = useRef<HTMLSpanElement>(null);
  const [matches, setMatches] = useState(true);
  const [coverage, setCoverage] = useState<string>();
  const maskId = useId();
  const vectorRef = useRef<SVGPathElement>(null);
  const [phase, setPhase] = useState({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const check = () => {
      if ("lines" in shape) setPhase(svgTextPhase(parent));
      else {
        const box = parent.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const transform = vectorRef.current?.getScreenCTM();
        const native =
          transform &&
          Math.abs(transform.b) + Math.abs(transform.c) < 0.0001 &&
          Math.abs(box.width * dpr - shape.width) < 0.05 &&
          Math.abs(box.height * dpr - shape.height) < 0.05;
        const phase = svgTextPhase(parent);
        const ink = vectorRef.current?.getBBox();
        const contained =
          ink &&
          ink.x >= 0 &&
          ink.y >= 0 &&
          ink.x + ink.width <= shape.width &&
          ink.y + ink.height <= shape.height;
        let image;
        if (native && contained) {
          try {
            image = outlineCoverage(
              shape.d,
              shape.width,
              shape.height,
              phase.x * Math.sign(transform.a),
              phase.y * Math.sign(transform.d) - 1 / 16,
              shape.coverageOffsets,
            );
          } catch {
            // Privacy controls or hardware limits can deny a raster read. Keep the original vector.
          }
        }
        setCoverage(image);
      }
      setMatches(
        Math.abs(parent.clientWidth - shape.width) <= 1 &&
          Math.abs(parent.clientHeight - shape.height) <= 1,
      );
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(parent);
    const zoom = observeScale(parent, check);
    return () => {
      observer.disconnect();
      zoom?.disconnect();
    };
  }, [shape.width, shape.height, "d" in shape ? shape.d : undefined]);
  return { ref, matches, coverage, maskId, vectorRef, phase };
}
export function usePaintedTextLayout(
  text: string,
  parts: RuntimeNode["parts"],
  sourceTextLayout: RuntimeNode["sourceTextLayout"],
  sourceTextShape: RuntimeNode["sourceTextShape"],
  style?: CSSProperties,
) {
  const ref = useRef<HTMLSpanElement>(null),
    clip = useId();
  const [usesLayout, setUsesLayout] = useState(false);
  const [phase, setPhase] = useState({ x: 0, y: 0 });
  const [lines, setLines] = useState<
    {
      x: number;
      y: number;
      width: number;
      text: string;
      style: CSSProperties;
    }[]
  >([]);
  const runtimeHost = useContext(RuntimeHostContext);
  useLayoutEffect(() => {
    const span = ref.current,
      box = span?.parentElement;
    if (!span || !box) return;
    let alive = true;
    const measure = () => {
      if (!alive || !box.offsetWidth || !box.offsetHeight) return;
      if (sourceTextLayout) setPhase(svgTextPhase(box));
      const source = sourceTextLayout ?? sourceTextShape;
      setUsesLayout(
        !!source &&
          Math.abs(box.clientWidth - source.width) <= 1 &&
          Math.abs(box.clientHeight - source.height) <= 1,
      );
      const bounds = box.getBoundingClientRect(),
        sx = bounds.width / box.offsetWidth,
        sy = bounds.height / box.offsetHeight;
      if (!sx || !sy) return;
      const context = document.createElement("canvas").getContext("2d");
      if (!context) return;
      const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
      const result: typeof lines = [];
      for (let leaf = walker.nextNode(); leaf; leaf = walker.nextNode()) {
        const str = leaf.textContent || "",
          css = getComputedStyle(leaf.parentElement!);
        context.font =
          css.fontStyle +
          " " +
          css.fontWeight +
          " " +
          css.fontSize +
          " " +
          css.fontFamily;
        const metrics = context.measureText("Hg");
        const range = document.createRange();
        function add(start: number, end: number) {
          if (end <= start) return;
          range.setStart(leaf!, start);
          range.setEnd(leaf!, end);
          const r = range.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const naturalHeight =
            metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent;
          result.push({
            text: str.slice(start, end),
            width: r.width / sx,
            x: (r.left - bounds.left) / sx,
            y:
              (r.top - bounds.top) / sy +
              (r.height / sy - naturalHeight) / 2 +
              metrics.fontBoundingBoxAscent,
            style: {
              fontFamily: css.fontFamily,
              fontSize: css.fontSize,
              fontWeight: css.fontWeight,
              fontStyle: css.fontStyle,
              fontVariationSettings: css.fontVariationSettings,
              fontFeatureSettings: css.fontFeatureSettings,
              letterSpacing: css.letterSpacing,
              whiteSpace: "pre",
            },
          });
        }
        range.selectNodeContents(leaf);
        if (range.getClientRects().length <= 1) {
          add(0, str.length);
          continue;
        }
        // Find each browser-wrapped line by bisection, preserving ligatures inside a line.
        for (let start = 0; start < str.length;) {
          if (str[start] === "\n") {
            start++;
            continue;
          }
          const newline = str.indexOf("\n", start);
          let lo = start + 1,
            hi = newline < 0 ? str.length : newline;
          while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            range.setStart(leaf, start);
            range.setEnd(leaf, mid);
            if (range.getClientRects().length <= 1) lo = mid;
            else hi = mid - 1;
          }
          add(start, lo);
          start = lo;
        }
      }
      setLines(result);
    };
    measure();
    const stopFonts = runtimeHost.watchFonts(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => {
      alive = false;
      observer.disconnect();
      stopFonts();
    };
  }, [
    text,
    parts,
    sourceTextLayout,
    sourceTextShape,
    style?.textBoxTrim,
    runtimeHost,
  ]);
  return { ref, clip, usesLayout, phase, lines };
}
// CSS blur of a subpixel plate differs across WebKit, Gecko and Chromium.
// Integrate the live rounded plate's coverage then apply the source Gaussian
// separately in each axis. Large or stretched scenes keep the scalable CSS path.
const glassMaskCache = new Map<string, string>();
let glassMaskCacheBytes = 0;
function sampledPlateMask(
  lensWidth: number,
  lensHeight: number,
  left: number,
  top: number,
  width: number,
  height: number,
  radius: number,
  sigma: number,
  density: number,
) {
  const outWidth = Math.ceil(lensWidth * density),
    outHeight = Math.ceil(lensHeight * density);
  const extent = Math.ceil(3.5 * sigma * density),
    w = outWidth + extent * 2,
    h = outHeight + extent * 2;
  if (!(
    outWidth > 0 &&
    outHeight > 0 &&
    extent > 0 &&
    w * h <= 200000 &&
    extent <= 80 &&
    extent * w * h <= 7e6
  ))
    return;
  const key = [
    outWidth,
    outHeight,
    left,
    top,
    width,
    height,
    radius,
    sigma,
    density,
  ].join(",");
  const existing = glassMaskCache.get(key);
  if (existing) return existing;
  left *= density;
  top *= density;
  width *= density;
  height *= density;
  const r = Math.min(radius * density, width / 2, height / 2);
  const distance = (x: number, y: number) => {
    const dx = Math.max(left + r - x, x - (left + width - r));
    const dy = Math.max(top + r - y, y - (top + height - r));
    return (
      Math.hypot(Math.max(0, dx), Math.max(0, dy)) +
      Math.min(Math.max(dx, dy), 0) -
      r
    );
  };
  const coverage = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = i - extent + 0.5,
        y = j - extent + 0.5,
        d = distance(x, y);
      if (d <= -Math.SQRT1_2) coverage[j * w + i] = 1;
      else if (d < Math.SQRT1_2) {
        let count = 0;
        for (let sy = 0; sy < 8; sy++)
          for (let sx = 0; sx < 8; sx++)
            if (
              distance(x + (sx + 0.5) / 8 - 0.5, y + (sy + 0.5) / 8 - 0.5) <= 0
            )
              count++;
        coverage[j * w + i] = count / 64;
      }
    }
  const kernel = Array.from({ length: extent * 2 + 1 }, (_, i) =>
    Math.exp(-0.5 * ((i - extent) / (sigma * density)) ** 2),
  );
  const sum = kernel.reduce((a, b) => a + b, 0);
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;
  const horizontal = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = extent; i < w - extent; i++) {
      let alpha = 0;
      for (let k = -extent; k <= extent; k++)
        alpha += coverage[j * w + i + k] * kernel[k + extent];
      horizontal[j * w + i] = alpha;
    }
  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const pixels = ctx.createImageData(outWidth, outHeight);
  for (let j = 0; j < outHeight; j++)
    for (let i = 0; i < outWidth; i++) {
      let alpha = 0;
      for (let k = -extent; k <= extent; k++)
        alpha +=
          horizontal[(j + extent + k) * w + i + extent] * kernel[k + extent];
      pixels.data[4 * (j * outWidth + i) + 3] = Math.round(alpha * 255);
    }
  ctx.putImageData(pixels, 0, 0);
  const uri = canvas.toDataURL("image/png");
  glassMaskCache.set(key, uri);
  glassMaskCacheBytes += uri.length;
  for (const [old, entry] of glassMaskCache) {
    if (glassMaskCacheBytes <= 2 * 1024 * 1024 && glassMaskCache.size <= 256)
      break;
    glassMaskCache.delete(old);
    glassMaskCacheBytes -= entry.length;
  }
  return uri;
}

export function useGlassLayer(sample: GlassSample) {
  const layer = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const lens = layer.current?.parentElement,
      ink = layer.current?.firstElementChild as HTMLElement | undefined;
    if (!lens || !ink) return;
    let source = lens.parentElement;
    while (
      source &&
      source.dataset.designId !== sample.ancestor &&
      source.dataset.nodeId !== sample.ancestor
    )
      source = source.parentElement;
    if (!source) return;
    const surface = source;
    // Figma can sample a Section's fill through a clear part of the face,
    // including when the designer exports the control in isolation.
    let alreadyPainted = false;
    for (let p = surface.parentElement; p; p = p.parentElement) {
      if (
        p.dataset.designId !== sample.paintedAncestor &&
        p.dataset.nodeId !== sample.paintedAncestor
      )
        continue;
      if (sample.paintedAncestor)
        alreadyPainted = !["transparent", "rgba(0, 0, 0, 0)"].includes(
          getComputedStyle(p).backgroundColor,
        );
      break;
    }
    const environment =
      (sample.capturedEnvironment || sample.environment !== "#ffffff") &&
      !alreadyPainted
        ? document.createElement("span")
        : undefined;
    if (environment) {
      environment.setAttribute("aria-hidden", "true");
      environment.dataset.figmaGlass = "environment";
      Object.assign(environment.style, {
        position: "absolute",
        pointerEvents: "none",
        background: sample.environment,
        margin: 0,
        padding: 0,
      });
      surface.before(environment);
    }
    const update = () => {
      const a = lens.getBoundingClientRect(),
        b = surface.getBoundingClientRect();
      if (!a.width || !a.height) return;
      const sx = lens.offsetWidth / a.width,
        sy = lens.offsetHeight / a.height;
      if (environment) {
        Object.assign(environment.style, {
          left: "0px",
          top: "0px",
          width: lens.offsetWidth + "px",
          height: lens.offsetHeight + "px",
          borderRadius: getComputedStyle(lens).borderRadius,
        });
        const reference = environment.getBoundingClientRect();
        if (reference.width && reference.height) {
          environment.style.left =
            ((a.left - reference.left) * lens.offsetWidth) / reference.width +
            "px";
          environment.style.top =
            ((a.top - reference.top) * lens.offsetHeight) / reference.height +
            "px";
        }
      }
      if (sample.floorOnly) return;
      const left = (b.left - a.left) * sx,
        top = (b.top - a.top) * sy;
      const width = b.width * sx,
        height = b.height * sy;
      const radius = getComputedStyle(surface).borderRadius;
      const density = window.devicePixelRatio / sx;
      let mask: string | undefined;
      if (
        sample.blurSigma &&
        sx > 0 &&
        Math.abs(sx - sy) < 0.001 &&
        /^[-.\d]+px$/.test(radius)
      ) {
        mask = sampledPlateMask(
          lens.offsetWidth,
          lens.offsetHeight,
          left,
          top,
          width,
          height,
          parseFloat(radius),
          sample.blurSigma,
          density,
        );
      }
      Object.assign(
        ink.style,
        mask
          ? {
              left: "0px",
              top: "0px",
              width: "100%",
              height: "100%",
              borderRadius: "0px",
              filter: "none",
              maskImage: 'url("' + mask + '")',
              maskSize: "100% 100%",
              maskRepeat: "no-repeat",
            }
          : {
              left: left + "px",
              top: top + "px",
              width: width + "px",
              height: height + "px",
              borderRadius: radius,
              filter: sample.source.filter ?? "",
              maskImage: "none",
            },
      );
    };
    update();
    const resize = new ResizeObserver(update);
    const move = new MutationObserver(update);
    for (
      let ancestor: HTMLElement | null = lens;
      ancestor;
      ancestor = ancestor.parentElement
    ) {
      resize.observe(ancestor);
      move.observe(ancestor, {
        attributes: true,
        attributeFilter: ["style", "class"],
      });
      if (ancestor === surface) break;
    }
    return () => {
      move.disconnect();
      resize.disconnect();
      environment?.remove();
    };
  }, [sample]);
  return layer;
}
export function useVectorCoverage(vector: NonNullable<RuntimeNode["vector"]>) {
  const ref = useRef<HTMLSpanElement>(null);
  const axes = useRef<SVGSVGElement>(null);
  const [coverage, setCoverage] = useState<string>();
  const paths = vector.paths.filter((p) => p.fill && !p.fillColor);
  const path = paths.length === 1 ? paths[0] : undefined;
  const w = vector.width,
    h = vector.height;
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const check = () => {
      let image;
      const b = element.getBoundingClientRect();
      const ctm =
        axes.current?.getScreenCTM() ??
        element.parentElement
          ?.querySelector<SVGSVGElement>(":scope > svg")
          ?.getScreenCTM();
      const dpr = window.devicePixelRatio || 1;
      if (
        path &&
        w > 0 &&
        h > 0 &&
        w * h <= 8192 &&
        !((path.opacity ?? 1) < 1 || (path.fillOpacity ?? 1) < 1) &&
        ctm &&
        ctm.a > 0 &&
        ctm.d > 0 &&
        Math.abs(ctm.b) + Math.abs(ctm.c) < 0.0001 &&
        Math.abs(b.width * dpr - w) < 0.01 &&
        Math.abs(b.height * dpr - h) < 0.01 &&
        Math.abs(b.x * dpr - Math.round(b.x * dpr)) < 0.01 &&
        Math.abs(b.y * dpr - Math.round(b.y * dpr)) < 0.01
      ) {
        try {
          image = outlineCoverage(path.d, w, h, 0, 0, undefined, path.fillRule);
        } catch {
          /* Keep the scalable SVG when raster readback is unavailable. */
        }
      }
      setCoverage(image);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    const zoom = observeScale(element, check);
    return () => {
      observer.disconnect();
      zoom?.disconnect();
    };
  }, [path?.d, path?.fillRule, path?.opacity, path?.fillOpacity, w, h]);
  return { ref, axes, coverage };
}
export function useContainerLayout(
  rule: RuntimeNode["gridBreakpoint"],
  corners?: CornerPaint,
) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<CornerSize>();
  const width = size?.width;
  const enabled = !!rule || !!corners?.dynamic;
  const bound = !!corners?.dynamic?.sizes;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const probes = bound
      ? Array.from(
          el.querySelectorAll<HTMLElement>(
            ":scope > span > [data-corner-measure]",
          ),
        )
      : [];
    const update = (entries?: ResizeObserverEntry[]) => {
      const box = entries?.find((e) => e.target === el)?.borderBoxSize?.[0];
      const radii = probes.length
        ? probes.map(
            (probe) => Number.parseFloat(getComputedStyle(probe).width) || 0,
          )
        : undefined;
      setSize((prev) => {
        const w = box?.inlineSize ?? prev?.width ?? el.offsetWidth;
        const h = box?.blockSize ?? prev?.height ?? el.offsetHeight;
        return prev?.width === w &&
          prev?.height === h &&
          prev?.radii?.join() === radii?.join()
          ? prev
          : { width: w, height: h, radii };
      });
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(el, { box: "border-box" });
    for (const probe of probes) observer.observe(probe);
    return () => observer.disconnect();
  }, [enabled, bound]);
  const active =
    width === undefined
      ? undefined
      : rule?.rules.find((r) => width <= r.maxWidth);
  const style: RuntimeNode["style"] = {};
  if (rule && active) {
    const { columns, padding, gap, rowGap } = active;
    if (columns !== undefined) {
      style[rule.variable as `--${string}`] = String(columns);
      style[(rule.variable + "-tracks") as `--${string}`] =
        "repeat(" + columns + ",minmax(0,1fr))";
    }
    if (active.radius !== undefined) style.borderRadius = active.radius;
    if (active.opacity !== undefined) style.opacity = active.opacity;
    if (active.fill !== undefined) style.background = active.fill;
    if (padding !== undefined) style.padding = padding;
    if (gap !== undefined) {
      style.columnGap = gap;
      if (!rule.hasExplicitRowGap) style.rowGap = gap;
    }
    if (rowGap !== undefined) style.rowGap = rowGap;
  }
  function apply<T extends CSSProperties>(base: T): CSSProperties {
    if (!rule && base.gap === undefined) return base;
    // React cannot restore a shorthand after it has cleared an overlapping longhand.
    const { gap, ...rest } = base;
    return {
      ...rest,
      columnGap: base.columnGap ?? gap,
      rowGap: base.rowGap ?? gap,
      ...style,
    };
  }
  return {
    ref,
    apply,
    size,
    radius: active?.radius,
    probeSizes: corners?.dynamic?.sizes,
  };
}

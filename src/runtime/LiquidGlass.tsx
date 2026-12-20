import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { watchGlassArtwork } from "./glass-artwork";

type Curve = readonly (readonly [number, number])[];
export interface LiquidPaint {
  base: string;
  solid: string;
  sample: boolean;
  blur: number;
  colors: string;
  shape: string;
  clipped?: boolean;
  corner?: Curve;
  corners?: readonly Curve[];
  refraction: number;
  highlight: number;
}

// Bounded local textures encode normals, diffusion and specular light.
// The cache contains only geometry, never pixels from the design.
type LensTextures = {
  width: number;
  height: number;
  rounded: string;
  field: string;
  sheen: string;
  body: string;
  depth: number;
};
const lensTextures = new Map<string, LensTextures>();
let lensBytes = 0;
function canvasEncoder(w: number, h: number) {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const frame = ctx.createImageData(w, h);
  return (pixels: Uint8ClampedArray) => {
    frame.data.set(pixels);
    ctx.putImageData(frame, 0, 0);
    return canvas.toDataURL();
  };
}
// A convex continuous corner is bounded by the tangent planes of its
// cubic segments. Evaluate those once per shape, only inside the corner
// square. The resulting distances and normals drive all three textures.
function cornerPlanes(curve: Curve) {
  const planes: [number, number, number][] = [];
  let [x, y] = curve[0];
  for (let i = 1; i + 2 < curve.length; i += 3) {
    const [a, b] = curve[i],
      [c, d] = curve[i + 1],
      [e, f] = curve[i + 2];
    for (let j = 1; j <= 12; j++) {
      const t = j / 12,
        u = 1 - t;
      const X =
        u ** 3 * curve[i - 1][0] +
        3 * u * u * t * a +
        3 * u * t * t * c +
        t ** 3 * e;
      const Y =
        u ** 3 * curve[i - 1][1] +
        3 * u * u * t * b +
        3 * u * t * t * d +
        t ** 3 * f;
      const length = Math.hypot(y - Y, X - x);
      if (length > 0) {
        const nx = (y - Y) / length,
          ny = (X - x) / length;
        planes.push([nx, ny, nx * x + ny * y]);
      }
      x = X;
      y = Y;
    }
  }
  return { planes, x: curve[curve.length - 1][0], y: curve[0][1] };
}

export function lensFor(
  width: number,
  height: number,
  radii: number[],
  dpr: number,
  ellipse: boolean,
  png?: (pixels: Uint8ClampedArray, w: number, h: number) => string,
  corner?: LiquidPaint["corner"],
  corners?: LiquidPaint["corners"],
): LensTextures | undefined {
  if (!(width > 1 && height > 1)) return;
  const scale = Math.min(
    Math.max(dpr, 1.5),
    3,
    2048 / Math.max(width, height),
    Math.sqrt(310000 / (width * height)),
  );
  if (scale < 0.15) return;
  const w = Math.ceil(width * scale),
    h = Math.ceil(height * scale);
  const key = [
    width,
    height,
    w,
    h,
    ellipse,
    !!png,
    ...radii,
    corner,
    corners?.join("|"),
  ].join("/");
  const previous = lensTextures.get(key);
  if (previous) return previous;
  const encode = png ?? canvasEncoder(w, h);
  if (!encode) return;
  const channel = () => new Uint8ClampedArray(w * h * 4);
  const field = channel(),
    shine = channel(),
    body = channel();
  const shared = corner?.length ? cornerPlanes(corner) : undefined;
  const profiles = corners?.map(cornerPlanes);
  const depth = Math.max(1, Math.min(18, Math.min(width, height) * 0.2));
  // Rounded-rectangle signed distance and outward normal. A circular bevel
  // flattens towards the centre. Snell's law gives the sampling offset of a
  // ray crossing its air/glass boundary at normal incidence to the screen.
  for (let y = 0; y < h; y++) {
    const dy = ((y + 0.5) * height) / h - height / 2;
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4;
      field[k] = 128;
      field[k + 1] = 128;
      field[k + 3] = 255;
      body[k + 3] = 255;
      const dx = ((x + 0.5) * width) / w - width / 2;
      let d: number, nx: number, ny: number;
      if (ellipse) {
        // Distance along the gradient of the ellipse. A wide ellipse has
        // continuously varying normals and does not behave like a capsule.
        const u = (2 * dx) / width,
          v = (2 * dy) / height;
        const k = Math.sqrt(u * u + v * v);
        const gx = (2 * u) / width,
          gy = (2 * v) / height;
        const normal = Math.sqrt(gx * gx + gy * gy);
        if (!normal) continue;
        d = ((1 - k) * k) / normal;
        if (d > depth) continue;
        nx = gx / normal;
        ny = gy / normal;
      } else if (shared || profiles) {
        const cx = width / 2 - Math.abs(dx),
          cy = height / 2 - Math.abs(dy);
        d = Math.min(cx, cy);
        nx = cx < cy ? Math.sign(dx) : 0;
        ny = cy <= cx ? Math.sign(dy) : 0;
        // A large independent corner may reach beyond the centre line.
        // Test its own support, not the quadrant containing this pixel.
        for (let i = 0; i < (shared ? 1 : 4); i++) {
          const curve = shared ?? profiles![i];
          const sx = shared ? Math.sign(dx) : i === 1 || i === 2 ? 1 : -1;
          const sy = shared ? Math.sign(dy) : i > 1 ? 1 : -1;
          const lx = width / 2 - dx * sx,
            ly = height / 2 - dy * sy;
          if (lx >= curve.x || ly >= curve.y) continue;
          for (const [a, b, c] of curve.planes) {
            const distance = a * lx + b * ly - c;
            if (distance < d) {
              d = distance;
              nx = a * sx;
              ny = b * sy;
            }
          }
        }
        if (d > depth) continue;
      } else {
        const r = radii[dy < 0 ? (dx < 0 ? 0 : 1) : dx < 0 ? 3 : 2];
        const px = Math.abs(dx) - width / 2 + r,
          py = Math.abs(dy) - height / 2 + r;
        const a = Math.max(0, px),
          b = Math.max(0, py);
        const len = Math.sqrt(a * a + b * b);
        d = r - len - Math.min(Math.max(px, py), 0);
        if (d > depth) continue;
        nx = (len ? a / len : px > py ? 1 : 0) * Math.sign(dx);
        ny = (len ? b / len : py >= px ? 1 : 0) * Math.sign(dy);
      }
      const t = Math.max(d / depth, 0);
      const weight = t * t * (3 - 2 * t);
      // The interior mask keeps a softer backdrop behind foreground copy.
      body[k + 3] = Math.round(255 * weight);
      // Ease the surface normal, not the final displacement. Rays cross
      // on the outer lip, then merge smoothly into the undistorted middle.
      // A linear slope collapses most of the bevel onto a single scanline.
      const u = t * (1.48 - 0.48 * t);
      const angle = (Math.PI / 2) * (1 - u * u * (3 - 2 * u));
      const bend = Math.tan(angle - Math.asin(Math.sin(angle) / 1.47));
      const offset = Math.min(1, 0.925 * bend);
      field[k] = 128 - Math.round(127 * nx * offset);
      field[k + 1] = 128 - Math.round(127 * ny * offset);

      // A grazing ray loses part of its incident light at the silhouette.
      // Place this neutral hairline outside the reflection, never as a wide
      // inset shadow. Both can coexist at one pixel: white backgrounds show
      // the occlusion, coloured ones also show the directional reflection.
      const l = -0.52 * nx - 0.854 * ny;
      const sweep = 0.94 - Math.sign(l) * 0.56 * (dx / width + dy / height);
      const glint = Math.min(
        0.94,
        (0.105 + sweep * (l > 0 ? 0.84 : 0.75) * l ** 4) *
          Math.exp(-((d - 0.57) ** 2) / 0.17),
      );
      const edge =
        (0.16 + 0.15 * nx * nx - 0.065 * l ** 4) *
          Math.exp(-((d - 0.28) ** 2) / 0.18) +
        (0.01 + 0.021 * (1 - l * l)) * Math.exp(-((d - 1.18) ** 2) / 0.65);
      const alpha = edge + glint * (1 - edge);
      if (alpha > 0.001) {
        const reflected = (glint * (1 - edge)) / alpha;
        shine[k] = 15 + 240 * reflected;
        shine[k + 1] = 18 + 237 * reflected;
        shine[k + 2] = 24 + 231 * reflected;
        shine[k + 3] = 255 * alpha;
      }
    }
  }
  const rounded = (size: number) =>
    radii.map((r) => (100 * r) / size + "%").join(" ");
  const optics = {
    width,
    height,
    rounded: ellipse ? "50%" : rounded(width) + " / " + rounded(height),
    field: encode(field, w, h),
    sheen: encode(shine, w, h),
    body: encode(body, w, h),
    depth,
  };
  lensTextures.set(key, optics);
  lensBytes += optics.field.length + optics.sheen.length + optics.body.length;
  for (const [id, entry] of lensTextures) {
    if (lensBytes <= 4 * 1024 * 1024 && lensTextures.size <= 72) break;
    lensTextures.delete(id);
    lensBytes -= entry.field.length + entry.sheen.length + entry.body.length;
  }
  return optics;
}

// A clipped paint-only face is transparent to input. The interactive layer
// also marks the end of the backdrop stack when projecting nearby artwork.
function glassOwner(layer: HTMLElement | null) {
  const face = layer?.parentElement;
  return face?.hasAttribute("data-corner-face") ? face.parentElement : face;
}

export function LiquidGlass({ paint }: { paint: LiquidPaint }) {
  const id = "forma-lens-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const surface = useRef<HTMLSpanElement>(null);
  const artwork = useRef<HTMLSpanElement>(null);
  const [maps, setMaps] = useState<LensTextures>();
  const {
    base,
    solid,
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
    const camera = surface.current?.closest<HTMLElement>(
      '.canvas-world,[style*="transform: scale("]',
    );
    if (!camera || !sample || !supportsLens) return;
    const sync = () => {
      const zoom =
        Number(camera.style.getPropertyValue("--canvas-zoom")) ||
        Number(camera.style.transform.match(/scale\(([\d.]+)\)/)?.[1]) ||
        1;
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
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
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
    motion.addEventListener("change", clear);
    el.addEventListener("pointerdown", move);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", clear);
    el.addEventListener("pointerleave", clear);
    return () => {
      clear();
      motion.removeEventListener("change", clear);
      el.removeEventListener("pointerdown", move);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", release);
      el.removeEventListener("pointercancel", clear);
      el.removeEventListener("pointerleave", clear);
    };
  }, [highlight, opaque]);
  const sampler = direct
    ? "backdrop"
    : projected && painted
      ? "artwork"
      : "none";
  const plate: CSSProperties = {
    position: "absolute",
    inset: 0,
    borderRadius: "inherit",
  };
  return (
    <span
      aria-hidden="true"
      data-liquid-glass=""
      data-refraction={
        opaque
          ? "opaque"
          : sampler === "none"
            ? "fallback"
            : refraction
              ? "live"
              : "flat"
      }
      data-sampler={sampler}
      ref={surface}
      style={{
        position: "absolute",
        background: opaque ? solid : undefined,
        inset: "var(--lens-inset, 0)",
        overflow: "hidden",
        borderRadius: "inherit",
        pointerEvents: "none",
      }}
    >
      {maps && layered && (refraction > 0 || project) && (
        <svg
          width={0}
          height={0}
          focusable="false"
          style={{ position: "absolute" }}
        >
          <defs>
            <filter
              id={id}
              x="0%"
              y="0%"
              width="100%"
              height="100%"
              colorInterpolationFilters="sRGB"
            >
              {/* Percentage primitive sizes can resolve against the outer viewport
                  in CSS backdrop filters. Use the measured local CSS pixels. */}
              <feImage
                href={maps.field}
                x={0}
                y={0}
                width={width}
                height={height}
                preserveAspectRatio="none"
                result="lens"
              />
              {project && blur > 0 && (
                <feGaussianBlur
                  in="SourceGraphic"
                  stdDeviation={Math.min(blur, 1.05)}
                  edgeMode="duplicate"
                  result="soft"
                />
              )}
              <feDisplacementMap
                in={project && blur > 0 ? "soft" : "SourceGraphic"}
                in2="lens"
                xChannelSelector="R"
                yChannelSelector="G"
                scale={(maps.depth * refraction * 0.049) / pixel}
                result="bent"
              />
              {(project || (onOwner && blur > 0)) && (
                <>
                  <feImage
                    href={maps.body}
                    x={0}
                    y={0}
                    width={width}
                    height={height}
                    preserveAspectRatio="none"
                    result="diffusion"
                  />
                  {project ? (
                    <feComposite in="bent" in2="diffusion" operator="out" />
                  ) : (
                    <>
                      <feGaussianBlur
                        in="bent"
                        stdDeviation={blur}
                        edgeMode="duplicate"
                        result="frosted"
                      />
                      <feComposite
                        in="frosted"
                        in2="diffusion"
                        operator="in"
                        result="diffused"
                      />
                      <feComposite in="diffused" in2="bent" operator="over" />
                    </>
                  )}
                </>
              )}
            </filter>
          </defs>
        </svg>
      )}
      {projected && (
        <span style={{ ...plate, filter: colors || undefined }}>
          <span
            data-refracted=""
            ref={artwork}
            style={{
              ...plate,
              borderRadius: 0,
              overflow: "hidden",
              filter: "url(#" + id + ")",
            }}
          />
        </span>
      )}
      {maps && direct && !onOwner && (
        <span
          style={{
            ...plate,
            ...(unit > 1 && {
              right: "auto",
              bottom: "auto",
              width,
              height,
              // The filter itself must be rounded. Clipping its parent
              // alone can still composite square corners in Chromium.
              borderRadius: maps.rounded,
              transformOrigin: "0 0",
              transform: "scale(" + sx + "," + sy + ")",
            }),
            backdropFilter: edge,
            WebkitBackdropFilter: edge,
          }}
        />
      )}
      {maps && direct && !onOwner && blur > 0 && (
        <span
          style={{
            ...plate,
            backdropFilter: "blur(" + blur + "px)",
            WebkitBackdropFilter: "blur(" + blur + "px)",
            maskImage: "url(" + maps.body + ")",
            maskSize: "100% 100%",
            WebkitMaskImage: "url(" + maps.body + ")",
            WebkitMaskSize: "100% 100%",
          }}
        />
      )}
      {layered && <span style={{ ...plate, background: base }} />}
      {!opaque && highlight > 0 && maps && (
        <span
          style={{
            ...plate,
            opacity: highlight / 100,
            backgroundImage: "url(" + maps.sheen + ")",
            backgroundSize: "100% 100%",
          }}
        >
          {/* A moving reflection stays on the lip, including during a touch
              gesture over a label. The centre never gets a white spotlight. */}
          <span
            style={{
              ...plate,
              backgroundImage:
                "radial-gradient(160px 115px at var(--glint-position,-300px -300px),rgba(255,255,255,.65),transparent)",
              maskImage: "url(" + maps.sheen + ")",
              maskSize: "100% 100%",
              WebkitMaskImage: "url(" + maps.sheen + ")",
              WebkitMaskSize: "100% 100%",
            }}
          />
        </span>
      )}
    </span>
  );
}

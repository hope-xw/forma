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
export type LensTextures = {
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

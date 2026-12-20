// This module also runs in the standalone React project.
export const cornerCurves = [
  "circular",
  "continuous",
  "squircle",
  "custom",
] as const;
export type CornerCurve = (typeof cornerCurves)[number];
export function supportsCornerCurve(node: {
  type: string;
  style: { clipPolygon?: string };
  booleanOperation?: string;
}) {
  return (
    (node.type === "frame" ||
      node.type === "rectangle" ||
      node.type === "button") &&
    !node.style.clipPolygon &&
    !node.booleanOperation
  );
}
export type CurveOptions = {
  cornerCurve?: CornerCurve;
  cornerSmoothing?: number;
  cornerSmoothingModel?: "figma";
};
export function cornerCurve(style: CurveOptions): CornerCurve {
  return style.cornerCurve ?? (style.cornerSmoothing ? "custom" : "circular");
}
export function customSmoothing(style: CurveOptions) {
  return style.cornerSmoothing ?? 0.6;
}
export type CornerProfile =
  "continuous" | "squircle" | { smoothing: number; symmetric: boolean };
export function cornerProfile(style: CurveOptions): CornerProfile | undefined {
  const curve = cornerCurve(style);
  if (curve === "continuous" || curve === "squircle") return curve;
  const smoothing = customSmoothing(style);
  if (curve === "custom" && smoothing)
    return { smoothing, symmetric: style.cornerSmoothingModel === "figma" };
}

export function circularFallback(
  width: number,
  height: number,
  radii: readonly number[],
  profile: CornerProfile,
) {
  if (!radii.some(Boolean)) return true;
  return (
    (profile === "continuous" ||
      (typeof profile === "object" && profile.symmetric)) &&
    radii.every((r) => r === radii[0]) &&
    radii[0] >= Math.min(width, height) / 2
  );
}

export type RadiusStyle = {
  radius: number;
  corners?: { tl: number; tr: number; br: number; bl: number };
};
export function cornerRadii(style: RadiusStyle, offset = 0) {
  const c = style.corners;
  return [c?.tl, c?.tr, c?.br, c?.bl].map((v) => {
    const r = v ?? style.radius;
    return r === 0 ? 0 : Math.max(0, r - offset);
  });
}

type Point = readonly [number, number];
type Command = { corner: number; op: "M" | "L" | "C"; points: Point[] };
const compact = (n: number) => Number(n.toFixed(4));

// Approximate the long shoulders of an iOS continuous corner. The first
// three control points lie on the edge (zero initial curvature). At the
// middle cubic, match both tangent and curvature, then reflect at 45°.
// As the available shoulder shrinks, the middle curve converges to the
// usual quarter-circle cubic without a jump to a different corner radius.
const shoulder = 0.52866483;
function continuousControls(t: number) {
  const p = 0.065 * t * t;
  const q = 1 - 0.332 * t;
  const k = 0.2 * t;
  const c = q + k;
  const n = 1 - (4 / 3) * Math.tan(Math.PI / 8) - 0.069 * t;
  // The central handle is lambda times the incoming tangent (p, -k).
  const lambda = (q - n) / k;
  const m = p * (1 + lambda);
  // Equal signed curvature on either side of (p, q) determines b.
  const b =
    c + ((k - p) * (q - p) - lambda * (k * k - p * p)) / (lambda * lambda * p);
  return { b, c, p, q, m, n };
}

export function smoothCorners(
  w: number,
  h: number,
  requested: readonly number[],
  profile: CornerProfile | number,
  inset = 0,
  symmetric = false,
) {
  // The original numeric API is also used by import and conversion tools.
  if (typeof profile === "number") profile = { smoothing: profile, symmetric };
  const width = Math.max(0, w - 2 * inset);
  const height = Math.max(0, h - 2 * inset);
  const side = [width, height, width, height];
  const radius = requested.map((r, i) => {
    const prev = (i + 3) % 4;
    const next = (i + 1) % 4;
    return Math.max(
      0,
      Math.min(
        r,
        Math.max(side[i] / 2, side[i] - requested[next]),
        Math.max(side[prev] / 2, side[prev] - requested[prev]),
      ),
    );
  });
  const commands: Command[] = [];
  for (let i = 0; i < 4; i++) {
    const r = radius[i],
      prev = (i + 3) % 4,
      next = (i + 1) % 4;
    let entry = r,
      exit = r;
    if (profile === "continuous") {
      // Divide the straight edge in proportion to the radii. A zero-radius
      // neighbour doesn't consume half the remaining shoulder.
      if (r)
        entry = exit =
          r *
          Math.max(
            1,
            Math.min(
              1 + shoulder,
              side[prev] / (r + radius[prev]),
              side[i] / (r + radius[next]),
            ),
          );
    } else if (profile !== "squircle") {
      const transition = r * profile.smoothing;
      entry += Math.max(
        0,
        Math.min(transition, (side[prev] - r - radius[prev]) / 2),
      );
      exit += Math.max(
        0,
        Math.min(transition, (side[i] - r - radius[next]) / 2),
      );
      // Figma shares a single budget. Sketch's two shoulders are independent.
      if (profile.symmetric) entry = exit = Math.min(entry, exit);
    }
    // Local corner is at (0,0), with the incoming edge along positive x
    // and the outgoing edge along positive y (the top-right orientation).
    const point = (x: number, y: number): Point => {
      const pairs: Point[] = [
        [y, -x],
        [width + x, y],
        [width - y, height + x],
        [-x, height - y],
      ];
      return [compact(pairs[i][0] + inset), compact(pairs[i][1] + inset)];
    };
    const add = (op: Command["op"], ...points: Point[]) =>
      commands.push({ corner: i, op, points });
    add(i ? "L" : "M", point(-entry, 0));
    if (!r) continue;
    if (profile === "squircle") {
      // Two mirrored cubics fit x^4 + y^4 = 1. The diagonal is exact
      // and the maximum radial error is under 0.08% of the radius.
      const d = (1 - 2 ** -0.25) * r;
      add("C", point(-0.5615 * r, 0), point(-2 * d, 0), point(-d, d));
      add("C", point(0, 2 * d), point(0, 0.5615 * r), point(0, r));
      continue;
    }
    if (profile === "continuous" && entry - r > 1e-8) {
      const { b, c, p, q, m, n } = continuousControls(
        (entry - r) / (r * shoulder),
      );
      add("C", point(-b * r, 0), point(-c * r, 0), point(-q * r, p * r));
      add(
        "C",
        point(-n * r, m * r),
        point(-m * r, n * r),
        point(-p * r, q * r),
      );
      add("C", point(0, c * r), point(0, b * r), point(0, entry));
      continue;
    }
    const a = ((entry / r - 1) * Math.PI) / 4,
      b = ((exit / r - 1) * Math.PI) / 4;
    const start: Point = [-r + r * Math.sin(a), r - r * Math.cos(a)];
    const end: Point = [-r + r * Math.cos(b), r - r * Math.sin(b)];
    const tangentIn = -r + r * Math.tan(a / 2);
    const tangentOut = r - r * Math.tan(b / 2);
    if (entry > r)
      add(
        "C",
        point((-entry + 2 * tangentIn) / 3, 0),
        point(tangentIn, 0),
        point(...start),
      );
    const control = (4 / 3) * r * Math.tan((Math.PI / 2 - a - b) / 4);
    if (control > 1e-9)
      add(
        "C",
        point(
          start[0] + control * Math.cos(a),
          start[1] + control * Math.sin(a),
        ),
        point(end[0] - control * Math.sin(b), end[1] - control * Math.cos(b)),
        point(...end),
      );
    if (exit > r)
      add(
        "C",
        point(0, tangentOut),
        point(0, (exit + 2 * tangentOut) / 3),
        point(0, exit),
      );
  }
  return commands;
}
export function svgCornerPath(commands: Command[]) {
  return (
    commands
      .map(({ op, points }) => op + points.map((p) => p.join(" ")).join(" "))
      .join("") + "Z"
  );
}

// Chromium can filter the entire rectangular backdrop before applying a
// CSS path clip. A matching alpha mask bounds the composited backdrop too.
export function cornerBackdropMask(
  width: number,
  height: number,
  contour: string,
) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><path d="${contour}"/></svg>`;
  return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
}

// Local lens space always runs from the vertical edge to the horizontal
// edge. A single symmetric profile can be mirrored into all four corners.
export function cornerLenses(
  commands: Command[],
  width: number,
  height: number,
  uniform: boolean,
) {
  const corners: Point[][] = [[], [], [], []];
  for (const { corner, points } of commands) {
    if (uniform && corner) break;
    for (const [x, y] of points)
      corners[corner].push([
        corner === 1 || corner === 2 ? compact(width - x) : x,
        corner > 1 ? compact(height - y) : y,
      ]);
  }
  if (uniform) return { corner: corners[0] };
  corners[1].reverse();
  corners[3].reverse();
  return { corners };
}

// Anchor control points to their corner so padding or additional space
// in a flex/grid frame leaves the shape of each corner intact.
export function cssCornerShape(
  commands: Command[],
  w: number,
  h: number,
  fluid: boolean,
) {
  if (!fluid) return "path('" + svgCornerPath(commands) + "') border-box";
  // Share an edge between its two corners. CSS recalculates the available
  // percentage on resize; a long straight side preserves the authored radius.
  const insetFromEdge = (n: number, size: number, end: boolean) =>
    compact(end ? size - n : n);
  const ends = [
    [false, false],
    [true, false],
    [true, true],
    [false, true],
  ];
  const size = [w, h];
  const extents = ends.map(() => [0, 0]);
  for (const { corner, points } of commands)
    for (const p of points)
      for (const axis of [0, 1])
        extents[corner][axis] = Math.max(
          extents[corner][axis],
          insetFromEdge(p[axis], size[axis], ends[corner][axis]),
        );
  const coordinate = (corner: number, axis: number, n: number) => {
    const end = ends[corner][axis];
    const distance = insetFromEdge(n, size[axis], end);
    if (!distance) return end ? "100%" : "0px";
    const neighbor = corner ^ (axis === 0 ? 1 : 3);
    const combined = extents[corner][axis] + extents[neighbor][axis];
    const offset =
      "min(" + distance + "px, " + compact((100 * distance) / combined) + "%)";
    return end ? "calc(100% - " + offset + ")" : offset;
  };
  const pair = (corner: number, p: Point) =>
    coordinate(corner, 0, p[0]) + " " + coordinate(corner, 1, p[1]);
  return (
    "shape(" +
    commands
      .map(({ corner, op, points }) =>
        op === "C"
          ? "curve to " +
            pair(corner, points[2]) +
            " with " +
            pair(corner, points[0]) +
            " / " +
            pair(corner, points[1])
          : (op === "M" ? "from " : "line to ") + pair(corner, points[0]),
      )
      .join(", ") +
    ", close) border-box"
  );
}

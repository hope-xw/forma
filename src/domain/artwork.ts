import type { DesignNode } from "./document";
import type { Rect } from "./geometry";
import { nodeInteractions } from "./prototype";

// CSS clip-path percentages are local to the layer, not the SVG viewport.
// Emit only numeric points. A malformed polygon should paint just as if the
// browser had dropped its invalid clip-path declaration.
export function polygonPoints(value: string, width: number, height: number) {
  if (!value.startsWith("polygon(") || !value.endsWith(")")) return;
  const pairs = value.slice(8, -1).split(",");
  if (pairs.length < 3) return;
  const points: { x: number; y: number }[] = [];
  for (const pair of pairs) {
    const axes = pair.trim().split(/\s+/);
    if (axes.length !== 2) return;
    const coordinates: number[] = [];
    for (const [i, token] of axes.entries()) {
      const match = /^([+-]?(?:\d+|\d*\.\d+))(px|%)?$/i.exec(token);
      if (!match) return;
      const n = Number(match[1]);
      if (!match[2] && n !== 0) return;
      const coordinate =
        match[2] === "%" ? (n * (i === 0 ? width : height)) / 100 : n;
      if (!Number.isFinite(coordinate)) return;
      coordinates.push(coordinate);
    }
    points.push({ x: coordinates[0], y: coordinates[1] });
  }
  return points;
}

// CSS polygons use the nonzero winding rule by default, including concave
// shapes such as the road and shoreline in the two-screen poster sample.
function covers(node: DesignNode, box: Rect, x: number, y: number) {
  x -= box.x;
  y -= box.y;
  if (x < 0 || y < 0 || x >= box.width || y >= box.height) return false;
  const radius = Math.min(node.style.radius, box.width / 2, box.height / 2);
  if (radius > 0) {
    const dx = Math.max(radius - x, 0, x - box.width + radius);
    const dy = Math.max(radius - y, 0, y - box.height + radius);
    if (dx * dx + dy * dy > radius * radius) return false;
  }
  const polygon = node.style.clipPolygon;
  if (!polygon) return true;
  const points = polygonPoints(polygon, box.width, box.height);
  if (!points) return true;
  let winding = 0,
    prev = points[points.length - 1];
  for (const p of points) {
    const cross = (p.x - prev.x) * (y - prev.y) - (x - prev.x) * (p.y - prev.y);
    if (prev.y <= y && p.y > y && cross > 0) winding++;
    if (prev.y > y && p.y <= y && cross < 0) winding--;
    prev = p;
  }
  return winding !== 0;
}

// The HTML importer represents a painted div as a frame, even when it is
// just a flat geometric shape. Do not treat content containers as paint.
function paintOnly(node: DesignNode) {
  return (
    (node.type === "frame" || node.type === "rectangle") &&
    node.style.absolutePosition &&
    !node.image &&
    !node.instance &&
    !node.text &&
    !node.control &&
    !nodeInteractions(node).length
  );
}

// Clipping a rotated square or a polygon into the edges of a poster is
// independent of sibling stacking order. Still require a visible footprint.
export function canBleedIntoMask(node: DesignNode, box: Rect) {
  if (!paintOnly(node)) return false;
  return (
    !!node.style.rotation ||
    (!!node.style.clipPolygon &&
      !!polygonPoints(node.style.clipPolygon, box.width, box.height))
  );
}

// Limit the special case to layered illustrations containing polygon clips.
// A paint-only shape can sit behind a label. Actions and ordinary UI layers
// must still be checked even when their bounding boxes match the artwork.
export function indexArtwork(nodes: readonly DesignNode[]) {
  const groups = new Map<string, DesignNode[]>();
  for (const n of nodes)
    if (
      n.parentId &&
      n.style.absolutePosition &&
      !n.hidden &&
      n.style.opacity !== 0 &&
      n.style.clipPolygon
    )
      groups.set(n.parentId, []);
  const shapes = new Set<string>();
  const order = new Map<string, number>();
  if (groups.size) {
    const parents = new Set<string>();
    for (const n of nodes) {
      if (n.style.firstChildOnTop) groups.delete(n.id);
      if (!n.parentId || n.hidden || n.style.opacity === 0) continue;
      parents.add(n.parentId);
      if (n.style.stackIndex !== undefined) groups.delete(n.parentId);
      else groups.get(n.parentId)?.push(n);
    }
    for (const layers of groups.values()) {
      for (const [index, n] of layers.entries()) {
        if (n.type === "text") {
          if (
            n.style.absolutePosition &&
            !n.control &&
            !nodeInteractions(n).length
          )
            order.set(n.id, index);
        } else if (
          paintOnly(n) &&
          !parents.has(n.id) &&
          !n.style.rotation &&
          !n.style.flipX &&
          !n.style.flipY
        ) {
          order.set(n.id, index);
          shapes.add(n.id);
        }
      }
    }
  }
  const behind = (a: string, b: string) =>
    shapes.has(a) && order.has(b) && order.get(a)! < order.get(b)!;
  return {
    intentionalOverlap: (a: string, b: string) => behind(a, b) || behind(b, a),
    backdrop(label: DesignNode, getBounds: () => ReadonlyMap<string, Rect>) {
      if (label.type !== "text" || !label.parentId) return;
      const index = order.get(label.id);
      if (index === undefined) return;
      const layers = groups.get(label.parentId)!;
      const boxes = getBounds(),
        text = boxes.get(label.id);
      if (!text) return;
      for (let i = index - 1; i >= 0; i--) {
        const shape = layers[i],
          box = boxes.get(shape.id);
        if (
          !box ||
          !covers(shape, box, text.x + text.width / 2, text.y + text.height / 2)
        )
          continue;
        const s = shape.style;
        if (
          !shapes.has(shape.id) ||
          s.gradient ||
          s.paints?.length ||
          (s.opacity ?? 1) !== 1 ||
          (s.fillOpacity ?? 1) !== 1
        )
          return;
        return shape;
      }
    },
  };
}

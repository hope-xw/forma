import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { liquidGlassPaint } from "../src/compiler/liquid-glass";
import { inspectNodeForDev } from "../src/compiler/dev-inspect";
import { exportReact, nodeCss } from "../src/compiler/react";
import { runtimeNodes } from "../src/compiler/runtime";
import { exportNodeToSvg } from "../src/compiler/svg-export";
import { mobileLibrary } from "../src/design-system/mobile";
import { transact } from "../src/domain/commands";
import { createNode, parseDocument } from "../src/domain/document";
import {
  installLibrary,
  instantiateComponent,
  switchInstance,
} from "../src/domain/library";
import { createStarter } from "../src/domain/seed";
import {
  cornerCurve,
  cornerCurves,
  cornerLenses,
  cornerProfile,
  cornerRadii,
  smoothCorners,
  svgCornerPath,
} from "../src/domain/smooth-corners";
import { roundedContour, strokeArtwork } from "../src/domain/stroke";
import {
  encodeFormaPackage,
  decodeFormaPackage,
} from "../src/infrastructure/forma-package";
import { DesignNodeView, lensFor } from "../src/runtime/FormaRuntime";
import { fitCorners, splitCornerSurface } from "../src/runtime/CornerSurface";

const rect = () => {
  const node = createNode("rectangle");
  Object.assign(node.style, {
    width: 120,
    height: 90,
    radius: 20,
    fill: "#436aff",
  });
  return node;
};
const doc = (node = rect()) => ({ ...createStarter(), nodes: [node] });

test("the four types serialize independently of stored per-corner radii and legacy smoothing", async () => {
  const n = rect();
  const s = n.style;
  assert.equal(cornerCurve(s), "circular");
  s.corners = { tl: 26, tr: 11, br: 0, bl: 13 };
  s.cornerSmoothing = 0.38;
  s.cornerSmoothingModel = "figma";
  const old = roundedContour(120, 90, s);
  assert.equal(cornerCurve(s), "custom");
  const paths = new Set<string>();
  for (const curve of cornerCurves) {
    s.cornerCurve = curve;
    const opened = await decodeFormaPackage(encodeFormaPackage(doc(n)));
    const saved = opened.nodes[0].style;
    assert.equal(saved.cornerCurve, curve);
    assert.deepEqual(cornerRadii(saved), [26, 11, 0, 13]);
    assert.equal(saved.cornerSmoothing, 0.38);
    assert.equal(saved.cornerSmoothingModel, "figma");
    const path = roundedContour(120, 90, saved);
    const css = nodeCss(n, doc(n));
    const handoff = inspectNodeForDev(opened, n.id);
    assert.equal(handoff.boxModel.corners?.curve, curve);
    assert.deepEqual(handoff.boxModel.corners?.radii, [26, 11, 0, 13]);
    if (curve === "circular") {
      assert.equal(css.clipPath, undefined);
      assert.equal(css.borderRadius, "26px 11px 0px 13px");
      assert.ok(path.includes("A26 26"));
    } else {
      assert.ok(String(css.clipPath).includes(path));
      assert.ok(handoff.snippets.css.includes(path));
      assert.ok(handoff.snippets.react.includes(path));
    }
    if (curve === "custom") assert.equal(path, old);
    assert.ok(exportNodeToSvg(opened, n.id).includes(path));
    paths.add(path);
  }
  assert.equal(paths.size, 4);
  s.cornerSmoothing = 0;
  assert.equal(cornerCurve(s), "custom");
  assert.equal(cornerProfile(s), undefined);
  assert.throws(() =>
    parseDocument({
      ...doc(n),
      nodes: [{ ...n, style: { ...s, cornerCurve: "bogus" } }],
    }),
  );
});

test("continuous corners join straight edges with zero curvature and match curvature across the two shoulders", () => {
  for (const w of [645, 602, 545, 470, 408]) {
    const shape = smoothCorners(w, 740, [200, 200, 200, 200], "continuous");
    const [a, b, c, d, e, f, g, h, i, j] = shape
      .filter((cmd) => cmd.corner === 0)
      .flatMap((cmd) => cmd.points);
    assert.equal(a[0], 0);
    assert.equal(b[0], 0);
    assert.equal(c[0], 0);
    assert.equal(h[1], 0);
    assert.equal(i[1], 0);
    assert.equal(j[1], 0);
    assert.deepEqual(
      [a, b, c, d, e],
      [j, i, h, g, f].map(([x, y]) => [y, x]),
    );
    assert.equal(a[1], Number(Math.min(305.732966, w / 2).toFixed(4)));
    const [ux, uy] = [d[0] - c[0], d[1] - c[1]];
    const [vx, vy] = [e[0] - d[0], e[1] - d[1]];
    const tangent =
      (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
    assert.ok(tangent > 0.9999999);
    const before =
      (ux * (b[1] - d[1]) - uy * (b[0] - d[0])) / Math.hypot(ux, uy) ** 3;
    const after =
      (vx * (f[1] - d[1]) - vy * (f[0] - d[0])) / Math.hypot(vx, vy) ** 3;
    assert.ok(Math.abs(before / after - 1) < 0.003);
  }
});

test("legacy numeric smoothing preserves the independent and symmetric shoulder budgets", () => {
  for (const symmetric of [false, true])
    for (const smoothing of [0, 0.38, 0.85, 1]) {
      const radii = [21, 5, 31, 0];
      assert.deepEqual(
        smoothCorners(141, 40, radii, smoothing, 1.5, symmetric),
        smoothCorners(141, 40, radii, { smoothing, symmetric }, 1.5),
      );
    }
});

test("a half-size squircle keeps a fourth-power profile across the diagonal", () => {
  const points = smoothCorners(200, 200, [100, 100, 100, 100], "squircle")
    .filter((c) => c.corner === 0)
    .flatMap((c) => c.points);
  assert.equal(points.length, 7);
  for (const offset of [0, 3]) {
    for (let tick = 0; tick <= 100; tick++) {
      const t = tick / 100,
        u = 1 - t;
      const values = [0, 1].map(
        (k) =>
          1 -
          (points[offset][k] * u * u * u +
            3 * points[offset + 1][k] * u * u * t +
            3 * points[offset + 2][k] * u * t * t +
            points[offset + 3][k] * t * t * t) /
            100,
      );
      assert.ok(
        Math.abs((values[0] ** 4 + values[1] ** 4) ** 0.25 - 1) < 0.0008,
      );
    }
  }
});

test("extreme radii, different neighbours and inset/outset strokes stay in bounds without doubling back", () => {
  for (const curve of ["continuous", "squircle"] as const)
    for (const [w, h] of [
      [360, 104],
      [61, 61],
      [15.25, 10],
      [17, 418],
      [1, 2],
      [0, 0],
    ])
      for (const inset of [0, -1.75, Math.min(w, h) / 3])
        for (const radii of [
          [0, 0, 0, 0],
          [15, 15, 15, 15],
          [80, 0, 0, 4],
          [10000, 3, 24, 0],
          [3, 57, 2, 90],
        ]) {
          const shape = smoothCorners(w, h, radii, curve, inset);
          assert.ok(!/NaN|Infinity/.test(svgCornerPath(shape)));
          const ends = shape
            .filter((c) => c.op !== "C")
            .map((c) => c.points[0]);
          const points = shape.flatMap((cmd) => cmd.points);
          for (const [x, y] of points) {
            assert.ok(x >= inset - 0.0001 && x <= w - inset + 0.0001);
            assert.ok(y >= inset - 0.0001 && y <= h - inset + 0.0001);
          }
          for (const [index, to] of ends.entries()) {
            const previous = (index + 3) % 4;
            const from = shape
              .filter((c) => c.corner === previous)
              .at(-1)!
              .points.at(-1)!;
            const distance = [
              from[1] - to[1],
              to[0] - from[0],
              to[1] - from[1],
              from[0] - to[0],
            ][index];
            assert.ok(distance >= -0.0001);
          }
        }
  const n = rect();
  n.style.radius = 999;
  n.style.cornerCurve = "continuous";
  assert.equal(nodeCss(n, doc(n)).clipPath, undefined);
  n.style.cornerCurve = "squircle";
  assert.ok(nodeCss(n, doc(n)).clipPath);
  n.style.strokeWidth = 3;
  n.style.strokeAlign = "outside";
  const outline = strokeArtwork(n.style, 120, 90, "#000");
  assert.ok(
    outline.body.includes(roundedContour(120, 90, n.style, false, -1.5)),
  );
  assert.deepEqual(outline.outset, [3, 3, 3, 3]);
});

test("glass normals follow the actual independent corners, even across the centre of the layer", () => {
  const n = rect();
  n.style.corners = { tl: 74, tr: 0, br: 13, bl: 0 };
  n.style.cornerCurve = "continuous";
  n.style.liquidGlass = {
    visible: true,
    transmission: 81,
    highlight: 90,
    refraction: 75,
  };
  const paint = liquidGlassPaint(n, doc(n), nodeCss(n, doc(n)))!;
  const curves = paint.corners!;
  assert.equal(curves.length, 4);
  assert.deepEqual(curves[1], [[0, 0]]);
  assert.deepEqual(curves[3], [[0, 0]]);
  assert.deepEqual(curves[0][0], [0, 90]);
  assert.equal(curves[2][0][0], 0);
  assert.equal(curves[2].at(-1)![1], 0);
  const maps: Uint8ClampedArray[] = [];
  lensFor(
    120,
    90,
    [0, 0, 0, 0],
    2,
    false,
    (p) => {
      maps.push(p);
      return "independent";
    },
    undefined,
    curves,
  );
  const [field, , body] = maps;
  const pixel = (x: number, y: number) => 4 * (240 * y + x);
  assert.ok(field[pixel(124, 1)] > 128);
  assert.ok(field[pixel(124, 1) + 1] > 128);
  assert.equal(field[pixel(220, 1)], 128);
  assert.equal(body[pixel(8, 8) + 3], 0);
  assert.equal(body[pixel(120, 90) + 3], 255);
  const custom = smoothCorners(120, 90, [36, 5, 21, 0], {
    smoothing: 0.72,
    symmetric: false,
  });
  const parts = cornerLenses(custom, 120, 90, false).corners!;
  for (const points of parts) {
    assert.equal(points[0][0], 0);
    assert.equal(points.at(-1)![1], 0);
  }
});

test("Safari fallback separates backdrop and stroke, keeps shadow and overflowing children, and includes clipped children when asked", () => {
  for (const clipContent of [false, true]) {
    const n = createNode("frame");
    Object.assign(n.style, {
      width: 220,
      height: 116,
      radius: 36,
      cornerCurve: "continuous",
      stroke: "#c90066",
      strokeWidth: 3,
      clipContent,
      shadows: [
        {
          x: 0,
          y: 4,
          blur: 12,
          spread: 0,
          color: "#112233",
          opacity: 0.25,
          inset: false,
        },
      ],
    });
    const child = rect();
    child.parentId = n.id;
    child.style.x = 190;
    const design = { ...doc(n), nodes: [n, child] };
    const [root] = runtimeNodes(design);
    const markup = renderToStaticMarkup(
      createElement(DesignNodeView, { node: root }),
    );
    const d = roundedContour(220, 116, n.style);
    assert.ok(markup.includes("data-corner-face"));
    assert.ok(markup.includes(d));
    assert.ok(markup.includes("data-corner-stroke"));
    assert.ok(markup.includes('data-corner-shadow="outer"'));
    assert.ok(
      markup.includes(encodeURIComponent('feGaussianBlur stdDeviation="6"')),
    );
    assert.ok(markup.includes(encodeURIComponent('d="' + d + '"')));
    assert.ok(!markup.includes("border-shape"));
    const contentAt = markup.indexOf('data-design-id="' + child.id + '"');
    assert.ok(contentAt > 0);
    assert.equal(contentAt < markup.indexOf("data-corner-stroke"), clipContent);
    assert.ok(exportReact(design).includes(d));
  }
});

test("mobile components use platform corners without converting circles or forking a legacy built-in library", () => {
  for (const id of [
    "ios-home-folder",
    "ios-app-icon",
    "ios-home-dock",
    "ipad-home-dock",
    "ipad-agenda-widget",
  ]) {
    const c = mobileLibrary.components.find((c) => c.id === id)!;
    for (const v of c.variants)
      assert.equal(v.nodes[0].style.cornerCurve, "continuous", id);
  }
  for (const c of mobileLibrary.components)
    for (const v of c.variants)
      for (const n of v.nodes)
        if (n.style.radius * 2 >= Math.min(n.style.width, n.style.height))
          assert.notEqual(n.style.cornerCurve, "continuous");
  const legacy = structuredClone(mobileLibrary);
  legacy.components = legacy.components.filter(
    (c) => c.id === "ios-home-folder",
  );
  for (const v of legacy.components[0].variants)
    for (const n of v.nodes) delete n.style.cornerCurve;
  const design = { ...doc(), libraries: { [legacy.id]: legacy } };
  const merged = installLibrary(design, mobileLibrary);
  assert.equal(merged.id, legacy.id);
  assert.equal(merged.components.length, mobileLibrary.components.length);
  const saved = legacy.components[0].variants[0].nodes[0].style;
  assert.equal(saved.cornerCurve, undefined);
  saved.cornerCurve = "circular";
  assert.notEqual(installLibrary(design, mobileLibrary).id, legacy.id);
});

test("changing the iPad Dock appearance preserves corner overrides and reset restores the platform style", async () => {
  const design = { ...createStarter(), nodes: [] };
  const component = "ipad-home-dock";
  const variants = mobileLibrary.components.find(
    (c) => c.id === component,
  )!.variants;
  const dark = variants.find((v) => v.id.startsWith("Dark"))!;
  const { operations, id } = instantiateComponent(
    design,
    mobileLibrary,
    component,
    variants[0].id,
    null,
    { x: 0, y: 0 },
  );
  const placed = transact(design, {
    baseRevision: design.revision,
    operations,
  });
  const edited = transact(placed, {
    baseRevision: placed.revision,
    operations: [
      {
        type: "update",
        id,
        patch: {},
        style: { cornerCurve: "squircle", radius: 39 },
      },
    ],
  });
  const opened = await decodeFormaPackage(encodeFormaPackage(edited));
  const swapped = transact(opened, {
    baseRevision: opened.revision,
    operations: switchInstance(opened, id, dark.id),
  });
  const changed = swapped.nodes.find((n) => n.id === id)!;
  assert.equal(changed.style.cornerCurve, "squircle");
  assert.equal(changed.style.radius, 39);
  const reset = transact(swapped, {
    baseRevision: swapped.revision,
    operations: switchInstance(swapped, id, dark.id, true),
  });
  const restored = reset.nodes.find((n) => n.id === id)!;
  assert.equal(restored.style.cornerCurve, "continuous");
  assert.equal(restored.style.radius, 31);
});

test("a responsive outline uses the same new corners as its face, including breakpoint overrides", () => {
  for (const cornerCurve of ["continuous", "squircle", "custom"] as const) {
    const node = rect();
    Object.assign(node.style, {
      cornerCurve,
      cornerSmoothing: 0.74,
      stroke: "#dd99ff",
      strokeWidth: 2,
      layoutBreakpoints: [{ maxWidth: 320, radius: 25 }],
    });
    const [rendered] = runtimeNodes(doc(node));
    const style = { ...rendered.style };
    const fitted = fitCorners(
      style,
      rendered.corners,
      { width: 280, height: 72, radii: [44, 11, 24, 4] },
      25,
    );
    const surface = splitCornerSurface(style, rendered.corners, fitted);
    const expected = { ...node.style, width: 280, height: 72, radius: 25 };
    assert.ok(
      String(surface?.face.clipPath).includes(
        roundedContour(280, 72, expected),
      ),
    );
    const svg = decodeURIComponent(String(surface?.stroke?.maskImage));
    assert.ok(svg.includes(roundedContour(280, 72, expected, false, 1)));
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { liquidGlassPaint } from "../src/compiler/liquid-glass";
import { nodeCss } from "../src/compiler/react";
import { svgAsset } from "../src/compiler/svg-export";
import { createMobileTemplate } from "../src/design-system/mobile-templates";
import { transact } from "../src/domain/commands";
import { resolveNode } from "../src/domain/design-system";
import { switchInstance } from "../src/domain/library";
import { createStarter } from "../src/domain/seed";
import {
  encodeFormaPackage,
  decodeFormaPackage,
} from "../src/infrastructure/forma-package";
import { lensFor } from "../src/runtime/FormaRuntime";

function scene(id: string) {
  const doc = { ...createStarter(), nodes: [] };
  const template = createMobileTemplate(doc, id, "Light", { x: -137, y: 221 });
  return transact(doc, {
    baseRevision: doc.revision,
    operations: template.operations,
  });
}

test("the five calendar controls float independently over editable date and event layers", () => {
  const doc = scene("ios-month");
  const lenses = doc.nodes.filter((n) => n.style.liquidGlass?.visible);
  assert.deepEqual(
    lenses.map((n) => [n.style.width, n.style.height, n.style.radius]),
    [
      [40, 40, 20],
      [40, 40, 20],
      [44, 44, 22],
      [149, 44, 22],
      [44, 44, 22],
    ],
  );
  const tools = lenses[3];
  assert.equal(tools.instance?.componentId, "ios-month-tools");
  assert.equal(tools.style.y, 784);
  assert.ok(
    doc.nodes.some((n) => n.text === "2027" && n.variableBindings?.color),
  );
  assert.ok(doc.nodes.some((n) => n.text === "腊月"));
  const title = doc.nodes.find((n) => n.text === "冬日旅行")!;
  assert.ok(title && !title.instance);
  const edited = transact(doc, {
    baseRevision: doc.revision,
    operations: [{ type: "update", id: title.id, patch: { text: "雪地徒步" } }],
  });
  assert.equal(edited.nodes.find((n) => n.id === title.id)?.text, "雪地徒步");
  assert.equal(
    edited.nodes.filter((n) => n.style.liquidGlass?.visible).length,
    5,
  );
});

test("home screen badge overrides and continuous glass corners survive a file and appearance round trip", async () => {
  const doc = scene("ios-home");
  const instances = (key: string) =>
    doc.nodes.filter((n) => n.instance?.componentId === key);
  assert.equal(instances("ios-home-folder").length, 16);
  assert.equal(instances("ios-app-icon").length, 8);
  assert.equal(instances("ios-home-search").length, 1);
  const badge = instances("ios-app-badge")[0];
  const count = doc.nodes.find(
    (n) => n.parentId === badge.id && n.templateKey === "count",
  )!;
  const edited = transact(doc, {
    baseRevision: doc.revision,
    operations: [{ type: "update", id: count.id, patch: { text: "9" } }],
  });
  const opened = await decodeFormaPackage(encodeFormaPackage(edited));
  const changed = transact(opened, {
    baseRevision: opened.revision,
    operations: switchInstance(opened, badge.id, "Dark-1"),
  });
  assert.equal(changed.nodes.find((n) => n.id === count.id)?.text, "9");
  const dock = resolveNode(
    changed,
    changed.nodes.find((n) => n.instance?.componentId === "ios-home-dock")!,
  );
  const paint = liquidGlassPaint(dock, changed, nodeCss(dock, changed))!;
  assert.ok(paint.clipped && paint.corner);
  assert.deepEqual(paint.corner[0], [0, 52]);
  assert.equal(paint.corner.length, 10);
  assert.deepEqual(paint.corner[9], [52, 0]);
  assert.equal(paint.refraction, 96);
  assert.ok(doc.nodes.every((n) => !n.image));
});

test("high-density glass uses the clipped curve, a neutral edge and an unlit centre", () => {
  const doc = scene("ios-home");
  const folder = resolveNode(
    doc,
    doc.nodes.find((n) => n.instance?.componentId === "ios-home-folder")!,
  );
  const paint = liquidGlassPaint(folder, doc, nodeCss(folder, doc))!;
  const textures: Uint8ClampedArray[] = [];
  assert.ok(paint.corner);
  const maps = lensFor(
    61,
    61,
    [15, 15, 15, 15],
    3,
    false,
    (data, w, h) => {
      assert.deepEqual([w, h], [183, 183]);
      textures.push(data);
      return "probe";
    },
    paint.corner,
  );
  assert.ok(maps);
  const [field, sheen, body] = textures;
  const at = (x: number, y: number) => 4 * (y * 183 + x);
  const midpoint = at(91, 91);
  assert.deepEqual(Array.from(field.slice(midpoint, midpoint + 2)), [128, 128]);
  assert.equal(body[midpoint + 3], 255);
  // Evaluate the first cubic join. Both normal components must point inward,
  // and the opposite corner must mirror them.
  const [x, y] = paint.corner[3].map((v) => Math.round(3 * v));
  const a = at(x, y),
    b = at(182 - x, 182 - y);
  assert.ok(sheen[a + 3] > 0 && body[a + 3] < 20);
  assert.ok(field[a] > field[a + 1] && field[a + 1] > 128);
  assert.equal(field[a] + field[b], 256);
  assert.equal(field[a + 1] + field[b + 1], 256);
  for (let y = 9; y < 174; y++) assert.equal(sheen[at(91, y) + 3], 0);
  assert.ok(sheen[at(0, 91)] < 100 && sheen[at(0, 91) + 3] > 0);
});

// Count the work a renderer needs after expanding <use>, not only the XML
// bytes. Referring to adjacent folder labels used to grow this tree to >340k.
test("nested home folders only reference artwork inside their sampling windows", () => {
  const doc = scene("ios-home");
  const board = doc.nodes.find((n) => n.parentId === null)!;
  const { svg, width, height } = svgAsset(doc, board.id);
  assert.deepEqual([width, height], [393, 852]);
  const image = new DOMParser().parseFromString(svg, "image/svg+xml");
  assert.equal(image.getElementsByTagName("feDisplacementMap").length, 18);
  const sizes = new Map<Element, number>();
  function size(el: Element): number {
    if (el.tagName === "defs") return 0;
    const cached = sizes.get(el);
    if (cached !== undefined) return cached;
    let count = 1;
    if (el.tagName === "use") {
      const target = image.getElementById(el.getAttribute("href")!.slice(1));
      assert.ok(target);
      count += size(target);
    }
    for (let c = el.firstChild; c; c = c.nextSibling)
      if (c.nodeType === 1) count += size(c as Element);
    sizes.set(el, count);
    return count;
  }
  assert.ok(size(image.documentElement!) < 6000);
});

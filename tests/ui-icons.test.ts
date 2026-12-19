import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as glyphs from "../src/editor/icons";
import { layerIcon } from "../src/editor/layer-icon";
import { createNode } from "../src/domain/document";
import type { DesignNode } from "../src/domain/document";
test("product icons have one renderer and never borrow the document artwork library", () => {
  for (const name of readdirSync("src", {
    recursive: true,
    encoding: "utf8",
  })) {
    if (!/\.tsx?$/.test(name) || name === "editor/icons.tsx") continue;
    const file = readFileSync("src/" + name, "utf8");
    assert.doesNotMatch(file, /\bfrom\s*["']lucide-react["']/, name);
  }
});
test("glyphs inherit ink, preserve assistive names and have distinct paths for distinct roles", () => {
  const seen = new Map<string, string>();
  for (const [key, Icon] of Object.entries(glyphs)) {
    if (typeof Icon === "function") continue;
    const render = (size: number) =>
      renderToStaticMarkup(createElement(Icon, { size }));
    const svg = render(16);
    assert.ok(
      svg.includes('data-ui-icon="' + key + '"') &&
        svg.includes('aria-hidden="true"'),
      key,
    );
    assert.match(svg, /currentColor/, key);
    assert.doesNotMatch(svg, /\b(?:fill|stroke)="#/, key);
    assert.ok(
      !seen.has(svg.slice(svg.indexOf(">"))),
      key + " duplicates " + seen.get(svg.slice(svg.indexOf(">"))),
    );
    seen.set(svg.slice(svg.indexOf(">")), key);
    assert.ok(
      render(11).includes('width="12"') &&
        render(15).includes('width="16"') &&
        render(18).includes('width="20"'),
      key,
    );
  }
  assert.ok(seen.size >= 200);
  assert.match(
    renderToStaticMarkup(createElement(glyphs.Plus, { size: 12 })),
    /viewBox="0 0 12 12"/,
  );
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(glyphs.Angle, { "aria-label": "角度" })),
    /aria-hidden="true"/,
  );
});
test("layer tree and inspector distinguish all native control kinds from the underlying rectangle", () => {
  const rect = createNode("rectangle", "layer");
  const kinds: NonNullable<DesignNode["control"]>["kind"][] = [
    "button",
    "switch",
    "checkbox",
    "textfield",
    "slider",
    "stepper",
    "segmented",
    "progress",
  ];
  const symbols = new Set(
    kinds.map((kind) =>
      layerIcon({ ...rect, control: { kind, label: "测试", value: 0 } }, false),
    ),
  );
  assert.equal(symbols.size, 8);
  assert.equal(symbols.has(layerIcon(rect, false)), false);
  assert.equal(layerIcon(rect, true), glyphs.Component);
});

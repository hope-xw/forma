// FORMA_IMPORT_FIXTURES=/path/to/fixtures node --import tsx scripts/check-figma-motion.mjs
// Several source instances are nested in private variants, never placed on a
// public page. Exercise them in isolation with the actual production renderer.
// check-design-import.mjs sds separately covers insertion, reload and the ZIP.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import path from "node:path";
import { build } from "esbuild";
import { launchQaBrowser } from "./qa-browser.mjs";
import { importFigma } from "../src/infrastructure/design-import/figma.ts";
import { openDesignArchive } from "../src/infrastructure/design-import/archive.ts";
import { readFigmaCanvas } from "../src/infrastructure/design-import/figma-kiwi.ts";
import { guid } from "../src/infrastructure/design-import/figma-layer.ts";
import { parseDocument } from "../src/domain/document.ts";
import { runtimeNodes } from "../src/compiler/runtime.ts";

const file = "figma-simple-design-system.fig";
const bytes = await readFile(
  path.join(process.env.FORMA_IMPORT_FIXTURES, file),
);
const sha256 = createHash("sha256").update(bytes).digest("hex");
assert.equal(
  sha256,
  "baf0a1b1154a8e4ad98b2143482fddbcbeee13415f7fd672af71d973a67e1c2b",
);
const raw = readFigmaCanvas(openDesignArchive(bytes).read("canvas.fig")).message
  .nodeChanges;
const targets = new Map(
  raw.flatMap((n) => {
    const action = n.prototypeInteractions?.[0]?.actions?.[0];
    return action?.transitionType === "SMART_ANIMATE"
      ? [[guid(n.guid), guid(action.transitionNodeID)]]
      : [];
  }),
);
const doc = parseDocument((await importFigma(bytes, file)).document);
const found = new Map();
for (const library of Object.values(doc.libraries)) {
  for (const variant of library.components.flatMap((c) => c.variants)) {
    if (!variant.nodes.some((n) => targets.has(n.id))) continue;
    const roots = runtimeNodes({
      ...doc,
      pages: undefined,
      activePage: undefined,
      nodes: variant.nodes,
    });
    const visit = (n) => {
      if (targets.has(n.id)) found.set(n.id, n);
      n.children.forEach(visit);
    };
    roots.forEach(visit);
  }
}
assert.equal(targets.size, 11);
assert.equal(found.size, targets.size);
const script = await build({
  stdin: {
    loader: "tsx",
    resolveDir: process.cwd(),
    contents: `
    import {createRoot} from "react-dom/client";
    import {DesignNodeView} from "./src/runtime/FormaRuntime";
    const examples=${JSON.stringify([...found.values()])};
    createRoot(document.querySelector("#mount")).render(
      examples.map(n=><section key={n.id} style={{height:48,width:90,display:"grid",placeItems:"center"}}>
        <DesignNodeView node={{...n,style:{...n.style,position:"relative",left:0,top:0}}}/>
      </section>)
    );
  `,
  },
  jsx: "automatic",
  bundle: true,
  format: "iife",
  platform: "browser",
  write: false,
  define: { "process.env.NODE_ENV": '"production"' },
});
const engine = process.env.BROWSER_ENGINE || "chromium";
const dir = path.resolve("output/playwright/design-import", engine);
await mkdir(dir, { recursive: true });
const browser = await launchQaBrowser(engine);
try {
  const page = await browser.newPage({
    viewport: { width: 800, height: 760 },
    reducedMotion: "no-preference",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", (r) => r.abort());
  await page.setContent('<!doctype html><div id="mount"></div>');
  await page.addScriptTag({ content: script.outputFiles[0].text });
  const samples = [];
  for (const [id, to] of targets) {
    const el = page.locator('[data-design-id="' + id + '"]').first();
    await el.waitFor();
    const first = await el.evaluate((el) => ({
      state: el.dataset.formaVariant,
      fill: getComputedStyle(el).backgroundColor,
    }));
    await el.click();
    const frames = await el.evaluate(async (el) => {
      const sequence = [];
      for (let i = 0; i < 80; i++) {
        const animations = el.getAnimations({ subtree: true });
        sequence.push({
          fill: getComputedStyle(el).backgroundColor,
          state: el.dataset.formaVariant,
          active: animations.length,
          duration: animations[0]?.effect.getTiming().duration,
        });
        if (!animations.length) break;
        await new Promise((r) => requestAnimationFrame(r));
      }
      return sequence;
    });
    assert.equal(frames.at(-1).state, to);
    assert.equal(frames.at(-1).active, 0);
    assert.ok(
      frames.some((f) => Math.abs(f.duration - 124.04) < 0.1),
      id,
    );
    assert.ok(
      frames.some(
        (f) => f.fill !== first.fill && f.fill !== frames.at(-1).fill,
      ),
      id,
    );
    samples.push({ id, to, first, frames });
  }
  // Reverse a live transition with keyboard activation before the previous
  // spring finishes, then confirm a stable endpoint with no retained effects.
  const toggle = page.locator('[data-design-id="fig-9762-1702"]').first();
  await page.mouse.move(1, 1);
  const initial = await toggle.getAttribute("data-forma-variant");
  await toggle.press("Enter");
  const active = await toggle.evaluate(
    (n) => n.getAnimations({ subtree: true }).length,
  );
  assert.ok(active);
  await toggle.press("Space");
  await toggle.evaluate((n) =>
    Promise.allSettled(
      n.getAnimations({ subtree: true }).map((a) => a.finished),
    ),
  );
  assert.equal(await toggle.getAttribute("data-forma-variant"), initial);
  assert.equal(
    await toggle.evaluate((n) => n.getAnimations({ subtree: true }).length),
    0,
  );
  assert.deepEqual(errors, []);
  const report = {
    sha256,
    engine,
    browser: browser.version(),
    scope:
      "11 source layers in isolated renderer, pointer activation and keyboard interruption",
    samples,
    keyboardInterruption: true,
    errors,
  };
  await writeFile(
    path.join(dir, "motion.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    "Source springs with intermediate painted colors",
    samples.length,
    "rapid reversal",
    initial,
  );
} finally {
  await browser.close();
}

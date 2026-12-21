import { observeUiIcons } from "./observe-ui-icons.mjs";
import { launchQaBrowser } from "./qa-browser.mjs";
import { readFile, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { constants, runInThisContext } from "node:vm";

const dir = path.dirname(fileURLToPath(import.meta.url));
const chosen = process.argv.slice(2);
const names = chosen.length
  ? chosen
  : [
      "workspace-home",
      "workspace-layout",
      "multi-tab",
      "editor-input",
      "canvas-pro-feel",
      "canvas-phase2",
      "mcp-agent-runtime",
      "local-codex",
      "color-profile",
      "professional-editor",
      "container-rules",
      "mixed-materials",
      "effect-inspector",
      "paint-inspector",
      "mixed-instances",
      "keyboard-authoring",
      "designer-delivery",
      "aura",
      "editing-workflow",
      "atlas",
      "menu-commands",
      "local-plugins",
      "cross-page",
      "responsive-player",
      "shapes",
      "smart-selection",
      "wires",
      "optional-gateway",
      "library-tokens",
      "token-apply",
      "assets-libraries",
      "mobile-pages",
      "mobile-glass",
      "mobile-reference",
      "corner-styles",
      "corner-layout",
      "mobile-ink",
      "mobile-sample",
      "library-subscription",
      "library-publish",
      "component-properties",
      "variant-authoring",
      "canvas-component-set",
      "nested-instances",
      "size-limits",
      "strokes",
      "stroke-paints",
      "figma-capsule",
      "files",
      "storage",
      "studio",
      "editor-panels",
      "inspector-controls",
      "inspector-focus",
      "inspector-layout",
      "inspector-ux",
      "panel-dialogs",
      "release-notes",
      "panel-parity",
      "panel-gestures",
      "panel-data-safety",
      "sizing",
      "wrap",
      "responsive",
      "prototype",
      "prototype-input",
      "images",
      "image-paint",
      "group-tint",
      "source-layout",
      "vector",
      "vector-network",
      "booleans",
      "rich-text",
      "text-position",
      "mask",
      "guides",
      "asset-import",
      "figma-new-panels",
      "agent-workspace",
      "agent-selection",
      "agent-messages",
      "agent-canvas-chat",
      "dev-readonly",
      "agent-scope",
      "agent-wave-ab",
      "agent-harness",
      "agent-live-stream",
      "agent-incomplete",
      "agent-pair",
      "agent-delivery",
      "agent-reload",
    ];
const engine = process.env.BROWSER_ENGINE || "chromium";
const browser = await launchQaBrowser(engine);
process.env.FORMA_REPO_ROOT = path.resolve(dir, "..");
if (engine !== "chromium") {
  const output = path.resolve("output/playwright", engine);
  await mkdir(output, { recursive: true });
  process.chdir(output);
}
await mkdir("output/playwright", { recursive: true });
// Keep one receipt for a *completed* default run. A stale ZIP cannot satisfy the next run.
const receipt = "output/playwright/export-fixtures.json";
async function fixtures() {
  const dir = "output/playwright";
  const files = (await readdir(dir)).filter((name) =>
    name.endsWith("-check.zip"),
  );
  return new Map(
    await Promise.all(
      files.map(async (name) => {
        const info = await stat(path.join(dir, name), { bigint: true });
        return [
          name.slice(0, -"-check.zip".length),
          String(info.mtimeNs) + "/" + String(info.size),
        ];
      }),
    ),
  );
}
const frontend = process.env.FORMA_URL || "http://127.0.0.1:5173/";
try {
  const before = chosen.length ? null : await fixtures();
  if (before) await writeFile(receipt, "null");
  for (const name of names) {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error("Invalid check name");
    const file =
      name === "agent-delivery" ||
      name === "agent-reload" ||
      name === "agent-pair"
        ? "check-agent-incomplete.browser.js"
        : name === "layer-tree" || name === "complex"
          ? "bench-" + name + ".browser.js"
          : name === "assets-libraries"
            ? "check-assets-and-libraries.browser.js"
            : "check-" + name + ".browser.js";
    const source = await readFile(path.join(dir, file), "utf8");
    const run = runInThisContext(source, {
      filename: path.join(dir, file),
      importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
    });
    const context = await browser.newContext({
      viewport: { width: 1460, height: 960 },
      hasTouch: name === "prototype-input",
    });
    const saveIcons = await observeUiIcons(context, name);
    let agentHost;
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      if (name === "complex" && process.env.FORMA_BENCHMARK_DOCUMENT) {
        const body = await readFile(
          path.resolve(dir, "..", process.env.FORMA_BENCHMARK_DOCUMENT),
        );
        await page.route("**/examples/mobile-studio.forma.json", (route) =>
          route.fulfill({ contentType: "application/json", body }),
        );
      }
      if (name.startsWith("agent-")) {
        const { isolatedAgentHost } = await import("./qa-agent-worker.mjs");
        agentHost = await isolatedAgentHost(frontend);
      }
      const baseUrl = agentHost?.url ?? frontend;
      const homeBoot =
        name === "workspace-home" ||
        name === "multi-tab" ||
        name === "mobile-sample";
      const targetUrl =
        homeBoot || baseUrl.includes("?") ? baseUrl : baseUrl + "?editor=1";
      await page.goto(targetUrl);
      await page
        .locator(
          homeBoot ? ".workspace-home" : ".editor-canvas, [data-design-id]",
        )
        .first()
        .waitFor({ state: "attached" });
      console.log(
        JSON.stringify({
          check: name,
          result:
            name === "prototype-input"
              ? await run(page, { touch: true })
              : await run(page, {
                  delivery: name === "agent-delivery",
                  pair: name === "agent-pair",
                  reload: name === "agent-reload",
                }),
        }),
      );
    } finally {
      try {
        await context.close();
      } finally {
        await agentHost?.close();
        saveIcons();
      }
    }
  }
  if (before) {
    const after = await fixtures();
    const produced = Array.from(after.entries())
      .filter(([name, key]) => before.get(name) !== key)
      .map(([name]) => name)
      .sort();
    await writeFile(receipt, JSON.stringify(produced, null, 2) + "\n");
  }
} finally {
  await browser.close();
}

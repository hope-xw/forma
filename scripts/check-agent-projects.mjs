// Node and Electron serve the same React sources. Check default, component, and scoped projects in isolated directories.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { preview } from "vite";
import { tsImport } from "tsx/esm/api";
import { launchQaBrowser } from "./qa-browser.mjs";

const { exportReactCode } = await tsImport(
  "../server/runtime-capabilities.ts",
  import.meta.url,
);
const { readNativeDocument } = await tsImport(
  "../src/infrastructure/native-document.ts",
  import.meta.url,
);
const { createStarter } = await tsImport(
  "../src/domain/seed.ts",
  import.meta.url,
);
const read = async (file) =>
  readNativeDocument(new Blob([await readFile(file)]));
const browser = await launchQaBrowser("chromium");
async function verify(name, doc, selection = null) {
  const { delivery, files, fileCount, targetId } = exportReactCode(
    doc,
    selection,
    null,
    {},
  );
  assert.equal(delivery.kind, "project");
  assert.deepEqual(delivery.requiredFiles, []);
  const dir = await mkdtemp(path.join(tmpdir(), "forma-agent-project-"));
  try {
    for (const [file, content] of Object.entries(files)) {
      const target = path.resolve(dir, file);
      assert.ok(target.startsWith(dir + path.sep));
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, content);
    }
    for (const args of [
      [
        "install",
        "--offline",
        "--include=dev",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
      ],
      ["run", "build"],
    ]) {
      try {
        execFileSync("npm", args, { cwd: dir, stdio: "pipe", timeout: 120000 });
      } catch (error) {
        throw Error(
          name + " " + String(error.stdout) + " " + String(error.stderr),
        );
      }
    }
    const server = await preview({
      root: dir,
      configFile: false,
      logLevel: "silent",
      preview: { host: "127.0.0.1", port: 0 },
    });
    const page = await browser.newPage();
    try {
      const problems = [];
      page.on("pageerror", (error) => problems.push(error.message));
      page.on("response", (response) => {
        if (response.status() >= 400) problems.push(response.url());
      });
      await page.goto(
        "http://127.0.0.1:" + server.httpServer.address().port + "/",
      );
      await page
        .locator("[data-design-id]")
        .first()
        .waitFor({ timeout: 10000 });
      const visible = await page
        .locator("[data-design-id]")
        .evaluateAll((rows) => rows.map((r) => r.dataset.designId));
      assert.ok(
        visible.includes(
          selection ??
            doc.nodes.find(
              (n) => !n.parentId && n.type !== "section" && n.type !== "slice",
            ).id,
        ),
        name,
      );
      if (selection) assert.deepEqual(visible, [selection]);
      assert.deepEqual(problems, []);
      return {
        name,
        targetId,
        fileCount,
        rendered: visible.length,
        components: Object.keys(files).filter((f) =>
          f.startsWith("src/components/"),
        ).length,
      };
    } finally {
      await page.close();
      await server.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
try {
  const starter = createStarter();
  const results = [];
  for (const [name, doc, selection] of [
    ["starter", starter],
    ["selection", starter, starter.nodes[1].id],
    ["aura", await read("public/examples/aura-showcase.forma.json")],
    [
      "tea",
      await read("docs/evidence/2026-12-11/teahouse-reopen/teahouse.forma"),
    ],
    ["mobile", await read("public/examples/mobile-studio.forma.json")],
  ])
    results.push(await verify(name, doc, selection));
  console.log(JSON.stringify({ browser: browser.version(), results }, null, 2));
} finally {
  await browser.close();
}

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strToU8, strFromU8, zipSync } from "fflate";
import { readReactSources } from "../server/react-sources";
import {
  runtimeFiles,
  runtimeModules,
  playerModules,
  sourcePath,
} from "../src/compiler/runtime-sources";
import {
  inspectProjectRevision,
  mergeProjectRevision,
  readSourceProject,
  withProjectManifest,
} from "../src/infrastructure/project-revision";

const identity = {
  scope: "file" as const,
  documentId: "first",
  pageId: "one",
  selection: [],
};
const oldFiles = {
  "src/FormaRuntime.tsx": strToU8("old renderer"),
  "src/PrototypePlayer.tsx": strToU8("old player"),
  "src/prototype-machine.ts": strToU8("old machine"),
  "src/business.ts": strToU8("export const owner = 'developer';"),
};
function generated() {
  const { player, runtime } = readReactSources();
  return { ...runtimeFiles(runtime), ...player };
}
test("the embedded runtime source set matches the standalone renderer, with optional player files", () => {
  const { player, runtime } = readReactSources();
  assert.deepEqual(Object.keys(runtime), [...runtimeModules]);
  assert.deepEqual(Object.keys(player), [...playerModules]);
  const rawImports = Array.from(
    readFileSync("src/infrastructure/export-project.ts", "utf8").matchAll(
      /from ["'](\.\.\/[^"']+)\?raw["']/g,
    ),
    (m) => m[1].replace(/^\.\.\//, "src/"),
  );
  // Browser exports can add a file-level router alongside the page renderer.
  assert.deepEqual(
    rawImports.sort(),
    [
      ...[...runtimeModules, ...playerModules].map(sourcePath),
      "src/runtime/FileRouter.tsx",
    ].sort(),
  );
  const files = generated();
  assert.equal(Object.keys(files).length, 16);
  for (const [path, body] of Object.entries(files)) {
    assert.equal(
      body,
      readFileSync(
        path.startsWith("domain/")
          ? "src/" + path
          : path.replace("src/", "src/runtime/"),
        "utf8",
      ),
    );
  }
  assert.deepEqual(runtimeFiles("own renderer"), {
    "src/FormaRuntime.tsx": "own renderer",
  });
});
test("upgrading a pre-split project adds the renderer companions and retains developer modules", async () => {
  const archive = zipSync(await withProjectManifest(oldFiles, identity));
  const next = generated();
  const preview = await inspectProjectRevision(archive, next);
  assert.deepEqual(preview.added, [
    "domain/smooth-corners.ts",
    "domain/stroke-geometry.ts",
    "src/CornerSurface.tsx",
    "src/LiquidGlass.tsx",
    "src/corner-surface.ts",
    "src/glass-artwork.ts",
    "src/glass-lens.ts",
    "src/runtime-controls.ts",
    "src/runtime-host.ts",
    "src/runtime-layout.ts",
    "src/runtime-model.ts",
    "src/useLiquidGlass.ts",
    "src/usePrototypePlayer.ts",
  ]);
  assert.deepEqual(preview.preserved, ["src/business.ts"]);
  assert.deepEqual(preview.conflicts, []);
  const updated = await mergeProjectRevision(archive, next);
  assert.equal(
    strFromU8(updated["src/business.ts"]),
    strFromU8(oldFiles["src/business.ts"]),
  );
  for (const [path, source] of Object.entries(next))
    assert.equal(strFromU8(updated[path]), source);
  const reopened = readSourceProject(zipSync(updated));
  assert.deepEqual(
    Object.keys(reopened.manifest.generated).sort(),
    Object.keys(next).sort(),
  );
  const again = await inspectProjectRevision(zipSync(updated), next);
  assert.deepEqual(
    [...again.added, ...again.modified, ...again.removed, ...again.conflicts],
    [],
  );
});
test("an existing local module cannot be silently overwritten or recorded through a wildcard", async () => {
  const name = "src/runtime-host.ts";
  const local = "export const localHost=true;";
  const archive = zipSync({
    ...(await withProjectManifest(oldFiles, identity)),
    [name]: strToU8(local),
  });
  const next = generated();
  const { conflicts } = await inspectProjectRevision(archive, next);
  assert.deepEqual(
    conflicts.map((c) => c.path),
    [name],
  );
  await assert.rejects(mergeProjectRevision(archive, next), /本地改动/);
  const kept = await mergeProjectRevision(archive, next, { [name]: "local" });
  assert.equal(strFromU8(kept[name]), local);
  const incoming = await mergeProjectRevision(archive, next, {
    [name]: "incoming",
  });
  assert.notEqual(strFromU8(incoming[name]), local);
  await assert.rejects(
    withProjectManifest(
      { "src/runtime-developer.ts": strToU8(local) },
      identity,
    ),
    /未登记/,
  );
});

test("0.35 custom runtime map keeps its six paths and upgrades without relabeling business code", async () => {
  const legacy = {
    "src/FormaRuntime.tsx": "old renderer",
    "src/LiquidGlass.tsx": "old glass",
    "src/CornerSurface.tsx": "old corners",
    "src/glass-artwork.ts": "old artwork",
    "domain/smooth-corners.ts": "old geometry",
    "domain/stroke-geometry.ts": "old strokes",
  };
  assert.deepEqual(runtimeFiles(legacy), legacy);
  const files = {
    ...oldFiles,
    ...Object.fromEntries(
      Object.entries(legacy).map(([name, body]) => [name, strToU8(body)]),
    ),
  };
  const archive = zipSync(await withProjectManifest(files, identity));
  const next = generated();
  const preview = await inspectProjectRevision(archive, next);
  assert.deepEqual(preview.added, [
    "src/corner-surface.ts",
    "src/glass-lens.ts",
    "src/runtime-controls.ts",
    "src/runtime-host.ts",
    "src/runtime-layout.ts",
    "src/runtime-model.ts",
    "src/useLiquidGlass.ts",
    "src/usePrototypePlayer.ts",
  ]);
  assert.deepEqual(preview.preserved, ["src/business.ts"]);
  assert.deepEqual(preview.conflicts, []);
  assert.deepEqual(preview.removed, []);
  const reopened = readSourceProject(
    zipSync(await mergeProjectRevision(archive, next)),
  );
  assert.deepEqual(
    Object.keys(reopened.manifest.generated).sort(),
    Object.keys(next).sort(),
  );
});

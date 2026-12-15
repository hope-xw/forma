import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { exportNodeToSvg } from "../src/compiler/svg-export";
import {
  BUILTIN_LIBRARIES,
  BUILTIN_LIBRARY_IDS,
} from "../src/design-system/catalog";
import { createNode, type DesignDocument } from "../src/domain/document";
import { OFFICIAL_BUILTIN_LIBRARY_IDS } from "../src/domain/library-schema";

const checker = new URL("../scripts/check-architecture.mjs", import.meta.url);
interface Violation {
  file: string;
  line: number;
  rule: string;
  message: string;
}
const {
  checkArchitecture,
  MAX_CSS_IMPORTANT,
}: {
  checkArchitecture(
    root: string,
    options?: { checkCss?: boolean },
  ): {
    ok: boolean;
    violations: Violation[];
    asAnyCount: number;
    importantCount: number;
  };
  MAX_CSS_IMPORTANT: number;
} = await import(checker.href);

function fixture(t: TestContext, files: Record<string, string>) {
  const root = mkdtempSync(path.join(tmpdir(), "forma-architecture-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return root;
}

test("workspace meets layer, type and editor CSS budgets", () => {
  const report = checkArchitecture(process.cwd(), { checkCss: true });
  assert.ok(
    report.ok,
    report.violations
      .slice(0, 5)
      .map(({ file, line, message }) => `${file}:${line} ${message}`)
      .join("\n") +
      `\n${report.violations.length} violations, ${report.importantCount}/${MAX_CSS_IMPORTANT} !important`,
  );
  assert.deepEqual(report.violations, []);
});

test("official read-only IDs cover exactly the four registered catalog kits", () => {
  assert.deepEqual(
    OFFICIAL_BUILTIN_LIBRARY_IDS,
    new Set([
      "forma-mobile-v1",
      "forma-material3-v1",
      "forma-antd5-v1",
      "forma-shadcn-v1",
    ]),
  );
  assert.deepEqual(BUILTIN_LIBRARY_IDS, OFFICIAL_BUILTIN_LIBRARY_IDS);
  assert.deepEqual(
    new Set(BUILTIN_LIBRARIES.map(({ id }) => id)),
    OFFICIAL_BUILTIN_LIBRARY_IDS,
  );
});

test("layer checks resolve imports from nested files and report the specifier's line", (t) => {
  const domainLayers = [
    "application",
    "infrastructure",
    "editor",
    "agent",
    "compiler",
    "runtime",
    "design-system",
    "server",
    "electron",
  ];
  const root = fixture(t, {
    "src/domain/nested/file.ts": [
      'import type { T } from "react";',
      'import "react-dom/client";',
      ...domainLayers.map((layer) => `export * from "../../${layer}/api";`),
      'import "../allowed";',
      'import "reactive";',
      'const example = /import "react"/;',
    ].join("\n"),
    "src/application/features/session.ts": [
      "export type { T } from",
      '"react/jsx-runtime";',
      'const load = () => import("../../infrastructure/store");',
      'export * from "../../../server/api";',
      'import "../../agent/allowed";',
    ].join("\n"),
    "src/compiler/export.ts":
      'type T = import("../editor/view").T;\nimport "../runtime/allowed";',
    "src/runtime/ui/view.tsx":
      'import "react";\nconst bridge = require("../../../electron/main");\nconst label = <p>import "../editor/view"</p>;',
  });
  const result = checkArchitecture(root);
  assert.deepEqual(
    result.violations.map(({ file, line, rule }) => [file, line, rule]),
    [
      ...[2, 3, 4].map((line) => [
        "src/application/features/session.ts",
        line,
        "layer",
      ]),
      ["src/compiler/export.ts", 1, "layer"],
      ...Array.from({ length: 2 + domainLayers.length }, (_, i) => [
        "src/domain/nested/file.ts",
        i + 1,
        "layer",
      ]),
      ["src/runtime/ui/view.tsx", 2, "layer"],
    ],
  );
});

test("layer rules cover all eight source extensions and Node builtins", (t) => {
  const extensions = ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"];
  const root = fixture(t, {
    ...Object.fromEntries(
      extensions.map((ext) => [
        `src/domain/nested/file.${ext}`,
        'export * from "../../editor/view?raw";',
      ]),
    ),
    "src/compiler/index.tsx": 'import fs from "node:fs";',
    "src/application/client.js": 'const os = require("os");',
    "src/runtime/preview.jsx": 'import React from "react";',
  });
  const { violations } = checkArchitecture(root);
  assert.deepEqual(
    violations.map(({ file }) => file),
    [
      "src/application/client.js",
      "src/compiler/index.tsx",
      ...extensions.map((ext) => `src/domain/nested/file.${ext}`).sort(),
    ],
  );
});

test("runtime adapters stay separate from tools and host-only code", (t) => {
  const root = fixture(t, {
    "src/editor/client.ts": [
      'type Status = import("../../server/search").Status;',
      'import { type Provider } from "../../server/providers";',
      'export type { Result } from "../../server/tools";',
      'import { type Result, run } from "../../server/tools";',
      'import("../../electron/main.mjs");',
    ].join("\n"),
    "src/agent/nested/request.ts": 'import "../../editor/App";',
    "src/domain/barrel.ts": 'export * from "../editor";',
    "src/editor/legacy.cts":
      'import type Search = require("../../server/search");',
    "src/main.tsx": 'import "/server/api";',
    "src/infrastructure/store.ts": 'import "../../scripts/build";',
    "server/generate.mts": [
      'import "node:fs";',
      'import "../src/compiler/runtime";',
      'import "../src/infrastructure/design-import/image";',
    ].join("\n"),
    "electron/main.mjs": [
      'import "electron";',
      'import("../out-electron/agent-service.mjs");',
      'import "../server/agent-service";',
    ].join("\n"),
  });
  assert.deepEqual(
    checkArchitecture(root).violations.map(({ file, line }) => [file, line]),
    [
      ["electron/main.mjs", 3],
      ["server/generate.mts", 3],
      ["src/agent/nested/request.ts", 1],
      ["src/domain/barrel.ts", 1],
      ["src/editor/client.ts", 4],
      ["src/editor/client.ts", 5],
      ["src/infrastructure/store.ts", 1],
      ["src/main.tsx", 1],
    ],
  );
});

test("inventory distinguishes static cycles from type, lazy and raw source edges", (t) => {
  const root = fixture(t, {
    "src/agent/a.ts": 'import "./b.js"; import("../editor/view");',
    "src/agent/b.ts": 'export { c } from "./c";',
    "src/agent/c.ts": 'require("./a");',
    "src/editor/view.tsx":
      'import "../agent/a"; import { type X } from "../domain/types";',
    "src/domain/types.ts": "export type X = string;",
    "scripts/build.mjs":
      'import "../src/editor/view.tsx?raw"; import "./missing";',
  });
  const report = new URL("./report-dependencies.mjs", checker);
  const cli = spawnSync(process.execPath, [fileURLToPath(report)], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(cli.status, 0, cli.stderr);
  const result = JSON.parse(cli.stdout);
  assert.equal(result.fileCount, 6);
  assert.deepEqual(result.cycles, [
    ["src/agent/a.ts", "src/agent/b.ts", "src/agent/c.ts"],
  ]);
  assert.deepEqual(result.imports["agent -> editor"], { dynamic: 1 });
  assert.deepEqual(result.imports["editor -> domain"], { type: 1 });
  assert.deepEqual(result.imports["scripts -> editor"], { raw: 1 });
  assert.deepEqual(result.unresolved, [
    { file: "scripts/build.mjs", specifier: "./missing" },
  ]);
});

test("session and service bundles exclude unrelated adapters even through re-exports", async () => {
  for (const [entry, forbidden] of [
    [
      "src/application/agent-session.ts",
      /^src\/(infrastructure|editor|compiler)\//,
    ],
    [
      "src/infrastructure/agent-session-store.ts",
      /^src\/(domain|editor|compiler)\//,
    ],
    ["server/agent-service.ts", /^src\/(infrastructure|editor)\//],
  ] as const) {
    const result = await build({
      entryPoints: [entry],
      platform: entry.startsWith("server/") ? "node" : "browser",
      format: "esm",
      bundle: true,
      packages: "external",
      write: false,
      metafile: true,
    });
    const inputs = Object.keys(result.metafile.inputs);
    assert.ok(inputs.includes(entry));
    assert.deepEqual(
      inputs.filter((file) => forbidden.test(file)),
      [],
      entry,
    );
  }
});

test("type budgets span renderer, server and Electron sources even with --skip-css", (t) => {
  const root = fixture(t, {
    "electron/main.mjs": "// @ts-expect-error intentional fixture",
    "electron/preload.cjs": "// @ts-ignore intentional fixture",
    "server/api.ts": "const a = input as any;",
    "src/editor/view.tsx": "const b: any = input;\nconst c = input as any;",
  });
  const result = checkArchitecture(root, { checkCss: false });
  assert.equal(result.asAnyCount, 2);
  assert.deepEqual(
    result.violations.map(({ file, line, rule }) => [file, line, rule]),
    [
      ["electron/main.mjs", 1, "type"],
      ["electron/preload.cjs", 1, "type"],
      ["server/api.ts", 1, "type"],
      ["src/editor/view.tsx", 1, "type"],
      ["src/editor/view.tsx", 2, "type"],
    ],
  );
  const cli = spawnSync(
    process.execPath,
    [fileURLToPath(checker), "--skip-css"],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /src\/editor\/view\.tsx:2 \[type\]/);
});

test("CSS budget accepts 25 across stylesheets, rejects 26, and is optional only on request", (t) => {
  assert.equal(MAX_CSS_IMPORTANT, 25);
  const declaration = ".example { color: red !important }\n";
  const root = fixture(t, {
    "src/editor/a.css": declaration.repeat(24),
    "src/editor/b.css": declaration,
    "src/editor/nested/other.css": declaration,
    "src/other.css": declaration,
    "src/example.ts": "const a: unknown = input;",
  });
  assert.equal(checkArchitecture(root).ok, true);
  writeFileSync(path.join(root, "src/editor/b.css"), declaration.repeat(2));
  const report = checkArchitecture(root);
  assert.equal(report.importantCount, 26);
  assert.deepEqual(
    report.violations.map(({ file, line, rule }) => [file, line, rule]),
    [["src/editor/b.css", 2, "css"]],
  );
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [fileURLToPath(checker), ...args], {
      cwd: root,
      encoding: "utf8",
    });
  const defaultCli = run();
  assert.equal(defaultCli.status, 1);
  assert.match(defaultCli.stderr, /src\/editor\/b\.css:2 \[css\]/);
  const skipped = run("--skip-css");
  assert.equal(skipped.status, 0);
  assert.match(skipped.stdout, /PASS/);
});

test("SVG text wraps consistently without accessing the browser document", (t) => {
  const label = createNode("text");
  label.text = "中文abc";
  Object.assign(label.style, { width: 15, height: 80, fontSize: 10 });
  const doc: DesignDocument = {
    schemaVersion: 1,
    id: "test",
    name: "test",
    revision: 0,
    tokens: {},
    nodes: [label],
  };
  const svg = exportNodeToSvg(doc, label.id);
  assert.deepEqual(
    [...svg.matchAll(/<tspan[^>]*>([^<>]+)<\/tspan>/g)].map((m) => m[1]),
    ["中", "文", "ab", "c"],
  );
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    get() {
      throw Error("SVG compiler accessed the browser document");
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  });
  assert.equal(exportNodeToSvg(doc, label.id), svg);
});

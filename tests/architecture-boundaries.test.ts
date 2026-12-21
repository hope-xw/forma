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
      'import "../../contracts/allowed";',
    ].join("\n"),
    "src/compiler/export.ts":
      'type T = import("../editor/view").T;\nimport "../runtime/allowed";',
    "src/domain/allowed.ts": "export {};",
    "src/contracts/allowed.ts": "export {};",
    "src/runtime/allowed.ts": "export {};",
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
    "src/compiler/runtime.ts": "export {};",
    "server/agent-service.ts": "export {};",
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
      ["src/editor/client.ts", 1],
      ["src/editor/client.ts", 2],
      ["src/editor/client.ts", 3],
      ["src/editor/client.ts", 4],
      ["src/editor/client.ts", 5],
      ["src/editor/legacy.cts", 1],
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

test("editor imports cannot bypass the service port through types, aliases, workers or lazy paths", (t) => {
  const root = fixture(t, {
    "src/editor/nested/useFile.ts": [
      'import type { File } from "../../infrastructure/storage";',
      'export * from "/src/infrastructure/other";',
      'import("@/infrastructure/client?raw");',
      'const editor = require("../../infrastructure");',
      'import("../../" + "infrastructure/split");',
      'new URL("../../infrastructure/worker.ts", import.meta.url);',
      "import(variableModule);",
      'import type { Props } from "../File.js";',
      'import("../nested-view");',
      'import "../../main";',
      'import type { FilePort } from "../../application/ports/files";',
    ].join("\n"),
    "src/editor/File.tsx": "export const File=()=> <div/>",
    "src/application/ports/files.ts": "export interface FilePort {}",
    "src/editor/nested-view/index.tsx": "export const View=()=> <section/>",
    "src/agent/session.ts": 'import "../infrastructure/storage";',
    "src/runtime/playback.ts": 'import "../application/store";',
    "src/compiler/render.ts":
      'import type { Node } from "../runtime/Renderer";',
    "src/runtime/Renderer.tsx": "export const Renderer=()=> <div/>",
  });
  const violations = checkArchitecture(root).violations;
  const lines = (name: string) =>
    violations
      .filter((v) => v.file === name)
      .map((v) => v.line)
      .sort((a, b) => a - b);
  assert.deepEqual(
    lines("src/editor/nested/useFile.ts"),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  for (const name of [
    "src/agent/session.ts",
    "src/runtime/playback.ts",
    "src/compiler/render.ts",
  ])
    assert.deepEqual(lines(name), [1]);
});

test("renderer capability checks include aliases, computed members, subscriptions and operation construction", (t) => {
  const forbidden = [
    'fetch("/api");',
    'const load = globalThis["fet" + "ch"];',
    'const host = window; host["localStorage"].setItem("x","1");',
    "const { clipboard: copy } = navigator;",
    'sessionStorage.removeItem("x");',
    'new Worker("./file");',
    "new FileReader();",
    "URL.createObjectURL(blob);",
    "window.formaDesktop?.closeCurrentWindow();",
    'document.addEventListener("keydown", key);',
    'signal?.["removeEventListener"]("change", fn);',
    "window.dispatchEvent(event);",
    "window.onkeydown=fn;",
    "const off=source.subscribe(update);",
    "makeSource().subscribe(update);",
    "const { subscribe: start } = createSubscription();",
    'useEditorPort("files");',
    "new ResizeObserver(redraw);",
    "editor.apply(operations);",
    'e["attempt"](() => null);',
    'const ops = [{type:"update" as const,id}];',
    'const op = {"type":"setInstanceSlot",id};',
    "const {mutate} = actions;",
    "const button = <button onClick={async()=>await save()} />;",
    "const { undo } = editor;",
    "requestAnimationFrame(repaint);",
    "window.setTimeout(commit, 10);",
    "++pointer.current;",
    "pending.current = next;",
    "function View(){useEffect(fn);return null}",
    "const request = new XMLHttpRequest();",
    "const { indexedDB: db } = globalThis;",
    'import { homeUrl } from "../application/ports/files";',
    'import { transact as applyCommand } from "../domain/commands";',
  ];
  const root = fixture(t, {
    "src/editor/View.tsx": forbidden.join("\n"),
    "src/editor/controls.ts":
      'window.addEventListener("click", fn);\nwindow.fetch("/tasks");',
    "src/runtime/Player.tsx":
      "window.open(address);\nconst online = navigator.onLine;\nnew ResizeObserver(draw);\nuseLayoutEffect(update);",
    "src/application/tool.ts": 'sessionStorage.getItem("file");',
    "src/editor/events.ts":
      'window.addEventListener("click", fn);\nfetch("/api");',
  });
  const { violations } = checkArchitecture(root);
  const lines = (file: string) =>
    [
      ...new Set(violations.filter((v) => v.file === file).map((v) => v.line)),
    ].sort((a, b) => a - b);
  assert.deepEqual(
    lines("src/editor/View.tsx"),
    forbidden.map((_, i) => i + 1),
  );
  assert.deepEqual(lines("src/editor/controls.ts"), [1, 2]);
  assert.deepEqual(lines("src/runtime/Player.tsx"), [1, 2, 3, 4]);
  assert.deepEqual(lines("src/application/tool.ts"), [1]);
  assert.deepEqual(lines("src/editor/events.ts"), [2]);
});

test("document lookups cannot select another mounted editor or player", (t) => {
  const root = fixture(t, {
    "src/editor/shortcuts.ts": [
      'window.document.querySelector(".editor-canvas")?.focus()',
      "const root = globalThis.document;",
      'root["getElementById"]("cmd-" + id)?.scrollIntoView();',
      "surface.current?.focus();",
      'panel.current?.querySelector("#cmd-" + id)?.scrollIntoView();',
    ].join("\n"),
    "src/runtime/controls.ts": [
      'document.querySelectorAll("[role=button]");',
      'wrapper.current.querySelectorAll("[role=button]");',
    ].join("\n"),
  });
  const violations = checkArchitecture(root).violations;
  assert.deepEqual(
    violations.map((v) => [v.file, v.line, v.rule]),
    [
      ["src/editor/shortcuts.ts", 1, "dom-owner"],
      ["src/editor/shortcuts.ts", 3, "dom-owner"],
      ["src/runtime/controls.ts", 1, "dom-owner"],
    ],
  );
});

test("presentation bindings, DOM measurement, type-only DTOs and injected actions remain valid", (t) => {
  const root = fixture(t, {
    "src/editor/View.tsx": [
      'import type { FileSummary } from "../application/ports/files";',
      'import {useView} from "./useView";',
      'const label="window.fetch is not code";',
      'const icon=new URL("./icon.svg",import.meta.url);',
      "const {save,subscribe}=useView();",
      "const rect=element.getBoundingClientRect();",
      "const style=layout.apply(base);",
      "const btn=<button onClick={()=>subscribe()} onKeyDown={save}>localStorage</button>;",
    ].join("\n"),
    "src/editor/useView.ts":
      'import {useEditorPort} from "./useEditorPort";\nconst files=useEditorPort("files");\nconst save=()=>files.save(doc);',
    "src/editor/icon.svg": "<svg/>",
    "src/application/ports/files.ts": "export interface FileSummary {}",
    "src/editor/useEditorPort.ts": "export function useEditorPort(){}",
    "src/runtime/runtime-host.ts":
      'window.addEventListener("hashchange", update);',
    "src/infrastructure/browser-host.ts":
      "async function save(){await fetch(url)}",
    "src/main.tsx": 'import "./infrastructure/browser-host";',
  });
  assert.deepEqual(checkArchitecture(root).violations, []);
});

test("all editor, compiler and standalone runtime entries bundle without host implementations", async () => {
  const { checkRendererBundles } = await import(
    new URL("../scripts/check-renderer-isolation.mjs", import.meta.url).href
  );
  const bundles: Record<
    string,
    { entries: number; inputs: number; forbidden: string[] }
  > = await checkRendererBundles();
  for (const layer of ["editor", "runtime", "compiler"]) {
    assert.ok(bundles[layer].entries > 0);
    assert.ok(bundles[layer].inputs >= bundles[layer].entries);
    assert.deepEqual(bundles[layer].forbidden, [], layer);
  }
});

test("renderer bundles include every source extension, exclude declarations and follow indirect host imports", async (t) => {
  const { checkRendererBundles } = await import(
    new URL("../scripts/check-renderer-isolation.mjs", import.meta.url).href
  );
  const root = fixture(t, {
    "src/editor/plain.ts": "export const a = 1;",
    "src/editor/view.tsx": "export const b = 2;",
    "src/editor/plain-js.js": "export const c = 3;",
    "src/editor/view-js.jsx": "export const d = 4;",
    "src/editor/esm.mts": "export const e = 5;",
    "src/editor/common.cts": "module.exports = 6;",
    "src/editor/common-js.cjs": "module.exports = 7;",
    "src/editor/lazy.mjs":
      'export const load = () => import("../application/index.mjs");',
    "src/editor/props.d.mts": "export declare const key: string;",
    "src/editor/config.d.cts": "export declare const enabled: boolean;",
    "src/editor/options.d.ts": "export declare const width: number;",
    "src/application/index.mjs":
      'export * from "../infrastructure/adapter.mjs";',
    "src/infrastructure/adapter.mjs": "export const read = () => 1;",
    "src/runtime/model.mts": "export const value = 1;",
    "src/compiler/render.cts": "module.exports = 2;",
  });
  const isolated = await checkRendererBundles(root);
  assert.equal(isolated.editor.entries, 8);
  assert.deepEqual(isolated.editor.forbidden, [
    "src/infrastructure/adapter.mjs",
  ]);
  assert.equal(isolated.runtime.entries, 1);
  assert.equal(isolated.compiler.entries, 1);
});

test("view access follows a renamed editor, computed actions and a port passed as ordinary props", (t) => {
  const root = fixture(t, {
    "src/editor/useEditor.ts":
      'export function useEditor(){return {doc:"ok",align:()=>true}}',
    "src/application/ports/files.ts":
      "export interface FilePort{ save(key:string):void }",
    "src/editor/View.tsx": [
      'import type {useEditor} from "./useEditor";',
      'import type {FilePort} from "../application/ports/files";',
      "type Local = ReturnType<typeof useEditor>;",
      "export function View(props:{source:Local,host:FilePort,open():void}) {",
      "const renamed=props.source;",
      "renamed.align();",
      'const key="align"; const action=renamed[key];',
      "const {align:wrapped}=renamed;",
      "const {save:persist}=props.host;",
      "props.host.save(renamed.doc);",
      'function cancel(event:KeyboardEvent){if(event.key==="Escape")return true}',
      "return <button onClick={props.open}>{renamed.doc}</button>;",
      "}",
    ].join("\n"),
  });
  assert.deepEqual(
    checkArchitecture(root).violations.map((v) => [v.line, v.rule]),
    [
      ...[6, 7, 8, 9, 10].map((line) => [line, "view-access"]),
      [11, "view-input"],
    ],
  );
});

test("JSX delegates propagation, pointer capture, focus and multi-step handlers in either renderer", (t) => {
  const bad = [
    "const stop = ev => ev.stopPropagation();",
    "const hold = ev => ev.currentTarget.setPointerCapture(id);",
    "const run = () => ref.current?.focus();",
    "const id = crypto.randomUUID();",
    "const add = <div onClick={() => { clear(); submit(); }} />;",
    "const key = <input onKeyDown={function(event) { save(); }} />;",
    "const wrap = <button onClick={guard(() => { clear(); submit(); })} />;",
    "const late = <input onChange={ready && ((v)=>{ sync(v); change(v); })} />;",
    "const signal = <button onClick={()=>check(life.current.signal)} />;",
    "const alias = <button onClick={()=>isActive(ref['current'])} />;",
    "const pair = <button onClick={()=>(first(),second())} />;",
  ];
  const valid = [
    "const select = <button onClick={onBackdrop(close)} />;",
    "const text = <input onChange={(e)=>setText(e.target.value)} />;",
    "const hint = <button onClick={() => choose(item.id)} />;",
  ];
  const root = fixture(t, {
    "src/editor/Field.tsx": [...bad, ...valid].join("\n"),
    "src/runtime/Widget.tsx": [...bad, ...valid].join("\n"),
    "src/editor/inputs.ts":
      "const accept = e => {e.preventDefault();submit();};",
  });
  const { violations } = checkArchitecture(root);
  for (const file of ["src/editor/Field.tsx", "src/runtime/Widget.tsx"])
    assert.deepEqual(
      violations.filter((v) => v.file === file).map((v) => [v.line, v.rule]),
      bad.map((_, i) => [i + 1, "view-handler"]),
    );
  assert.equal(violations.length, bad.length * 2);
});

test("the graph separates eager, worker, lazy and type cycles, including aliases and self references", (t) => {
  const root = fixture(t, {
    "tsconfig.json": JSON.stringify({
      compilerOptions: { paths: { "#domain/*": ["./src/domain/*"] } },
    }),
    "src/domain/one.ts": 'export * from "#domain/two";',
    "src/domain/two/index.ts": 'import "../one.js";',
    "src/editor/useLazy.ts": 'export const load = ()=>import("./" + "lazy");',
    "src/editor/lazy.ts": 'export * from "./useLazy";',
    "src/infrastructure/start.ts":
      'new Worker(new URL("./worker.ts", import.meta.url));',
    "src/infrastructure/worker.ts": 'import "./start";',
    "src/contracts/message.d.ts": 'type T=import("./other").T;',
    "src/contracts/other.ts": 'export type {T} from "./message";',
    "src/domain/self.ts": 'import type X = require("./self");',
    "src/domain/embedded.ts": 'import body from "./embedded.ts?raw";',
    "shared/format.d.mts": "export declare const format:string;",
    "shared/format.mjs": 'export { format } from "./format.mjs";',
  });
  const cli = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./report-dependencies.mjs", checker))],
    { cwd: root, encoding: "utf8" },
  );
  assert.equal(cli.status, 0, cli.stderr);
  const report = JSON.parse(cli.stdout);
  const eager = [
    ["shared/format.mjs"],
    ["src/domain/one.ts", "src/domain/two/index.ts"],
  ];
  const runtime = [
    ...eager,
    ["src/editor/lazy.ts", "src/editor/useLazy.ts"],
    ["src/infrastructure/start.ts", "src/infrastructure/worker.ts"],
  ];
  assert.deepEqual(report.cycles, eager);
  assert.deepEqual(report.runtimeCycles, runtime);
  assert.deepEqual(
    report.allCycles,
    [
      ...runtime,
      ["src/domain/self.ts"],
      ["src/contracts/message.d.ts", "src/contracts/other.ts"],
    ].sort(),
  );
  assert.deepEqual(report.unresolved, []);
  assert.deepEqual(report.opaque, []);
  assert.equal(report.imports["domain -> domain"].raw, 1);
  assert.equal(report.imports["infrastructure -> infrastructure"].worker, 1);
  const violations = checkArchitecture(root).violations;
  assert.deepEqual(
    violations.map((v) => v.rule),
    Array(6).fill("cycle"),
  );
});

test("host loaders, declaration references and worker scripts cannot bypass layers", (t) => {
  const root = fixture(t, {
    "src/domain/io.ts": 'process.getBuiltinModule("node:fs");',
    "src/editor/legacy.d.ts":
      '/// <reference path="../infrastructure/storage.ts" />',
    "src/infrastructure/storage.ts": "export const id = 1;",
    "src/editor/start.ts":
      'new window.Worker(new URL("./worker.ts",import.meta.url));',
    "src/editor/worker.ts":
      'self.importScripts("start.ts", "../infrastructure/storage.ts");',
    "src/editor/other.ts": "new globalThis.SharedWorker(name);",
  });
  const { violations } = checkArchitecture(root);
  assert.deepEqual(
    violations
      .filter((v) => v.rule === "layer")
      .map((v) => v.file)
      .sort(),
    ["src/domain/io.ts", "src/editor/legacy.d.ts", "src/editor/worker.ts"],
  );
  assert.ok(
    violations.some(
      (v) =>
        v.rule === "cycle" &&
        v.message.includes("start.ts") &&
        v.message.includes("worker.ts"),
    ),
  );
  assert.ok(
    violations.some(
      (v) => v.rule === "dynamic-path" && v.file === "src/editor/other.ts",
    ),
  );
});

test("mutually dependent layers fail even when no individual file can reach itself", (t) => {
  const root = fixture(t, {
    "src/kit/loader.ts": 'import type {T} from "../plugin/model";',
    "src/kit/model.ts": "export type U = string;",
    "src/plugin/loader.ts": 'export {U} from "../kit/model";',
    "src/plugin/model.ts": "export type T = number;",
  });
  const result = checkArchitecture(root);
  assert.equal(result.violations.length, 1);
  assert.equal(result.violations[0].rule, "layer-cycle");
  assert.match(result.violations[0].message, /kit, plugin/);
});

test("indirect layer witnesses cover type-only, aliased, deferred and host dependencies", (t) => {
  const root = fixture(t, {
    "tsconfig.json": JSON.stringify({
      compilerOptions: { paths: { "#bridge": ["./src/bridge/index"] } },
    }),
    "src/editor/Input.tsx": 'import type {Data} from "#bridge";',
    "src/bridge/index.ts": 'export type * from "./nested";',
    "src/bridge/nested.ts": 'import("../infrastructure/adapter");',
    "src/infrastructure/adapter.ts": "export type Data=string;",
    "src/editor/View.tsx": 'import {listen} from "./barrel";',
    "src/editor/barrel.ts": 'export * from "./events";',
    "src/editor/events.ts": "export function listen(){}",
    "src/contracts/sample.ts": 'export * from "../bridge/server";',
    "src/bridge/server.ts": 'import fs from "node:fs";',
    "src/application/port.ts": 'import type {Result} from "../agent/service";',
    "src/agent/service.ts": "export type Result=string;",
  });
  const { violations } = checkArchitecture(root);
  const witness = (file: string, rule: string) =>
    violations.find((v) => v.file === file && v.rule === rule)?.message ?? "";
  assert.match(
    witness("src/editor/Input.tsx", "indirect-layer"),
    /bridge\/index\.ts -> src\/bridge\/nested\.ts -> src\/infrastructure\/adapter\.ts/,
  );
  assert.match(witness("src/editor/View.tsx", "view-proxy"), /events\.ts/);
  assert.match(witness("src/contracts/sample.ts", "indirect-layer"), /node:fs/);
  assert.match(witness("src/application/port.ts", "layer"), /agent\/service/);
});

test("unknown module paths, absent resources and unbuilt desktop inputs fail closed", (t) => {
  const root = fixture(t, {
    "src/domain/entry.ts": [
      "import(name);",
      "require(variable);",
      'import.meta.glob("./*.ts");',
      'import("./missing");',
      'import data from "./not-found.txt?raw";',
    ].join("\n"),
    "src/infrastructure/loader.ts":
      "new Worker(new URL(scriptName,import.meta.url));",
    "electron/main.mjs":
      'import("../out-electron/agent-service.mjs");\nimport("../out-electron/library-service.mjs");\nimport("../out-electron/other.mjs");',
    "server/library-service.ts": "export const name='library';",
  });
  assert.deepEqual(
    checkArchitecture(root).violations.map(({ file, line, rule }) => [
      file,
      line,
      rule,
    ]),
    [
      ["electron/main.mjs", 1, "unresolved"],
      ["electron/main.mjs", 3, "unresolved"],
      ...[1, 2, 3].map((line) => ["src/domain/entry.ts", line, "dynamic-path"]),
      ...[4, 5].map((line) => ["src/domain/entry.ts", line, "unresolved"]),
      ["src/infrastructure/loader.ts", 1, "dynamic-path"],
    ],
  );
});

test("view aliases cannot forward event or port primitives while legitimate actions stay local", (t) => {
  const root = fixture(t, {
    "tsconfig.json": JSON.stringify({
      compilerOptions: { paths: { "#panel": ["./src/editor/intermediate"] } },
    }),
    "src/editor/events.ts": "export function listen(){}",
    "src/editor/useEditorPort.ts": "export function useEditorPort(){}",
    "src/application/ports/files.ts":
      "export interface FileSummary {name:string}",
    "src/editor/intermediate.ts": [
      'import {listen as connect} from "./events";',
      'import {useEditorPort as read} from "./useEditorPort";',
      'import type {FileSummary} from "../application/ports/files";',
      "export type {FileSummary};",
      "export {connect as watch};",
      "export const source=read;",
      "export function useItems() {connect();return {items:[]}}",
    ].join("\n"),
    "src/editor/View.tsx": [
      'import {watch as init} from "#panel";',
      'import {source} from "#panel";',
      'import * as controls from "#panel";',
      'import {useItems,type FileSummary} from "#panel";',
      "const leaked=controls.watch;",
      "const {items}=useItems();",
    ].join("\n"),
  });
  const violations = checkArchitecture(root).violations;
  assert.deepEqual(
    violations.map((v) => [v.line, v.rule]),
    [
      [1, "view-proxy"],
      [2, "view-proxy"],
      [5, "view-proxy"],
    ],
  );
  assert.match(violations[0].message, /events\.ts/);
  assert.match(violations[1].message, /useEditorPort\.ts/);
});

test("durable checks and data repositories cannot pull in workspace entry points or renderers", async () => {
  for (const name of [
    "file-ledger",
    "workspace-fences",
    "file-recovery",
    "project-memory-repository",
    "library-catalog-store",
  ]) {
    const entry = "src/infrastructure/" + name + ".ts";
    const { metafile } = await build({
      entryPoints: [entry],
      platform: "browser",
      format: "esm",
      bundle: true,
      packages: "external",
      write: false,
      metafile: true,
    });
    const inputs = Object.keys(metafile.inputs);
    assert.ok(inputs.includes(entry));
    if (name === "file-ledger") {
      assert.deepEqual(
        inputs.sort(),
        ["fence-claims", "file-ledger", "indexed-db", "storage-records"].map(
          (k) => "src/infrastructure/" + k + ".ts",
        ),
      );
    }
    const upper = [
      "storage",
      "project-memory-store",
      "storage-parts",
      "local-trash",
      "document-parts",
    ];
    if (name !== "library-catalog-store")
      upper.push("workspace-persistence", "library-catalog-store");
    if (name !== "library-catalog-store" && name !== "file-recovery")
      upper.push("file-recovery");
    const blocked = upper.map((k) => "src/infrastructure/" + k + ".ts");
    assert.deepEqual(
      inputs.filter(
        (f) =>
          blocked.includes(f) ||
          /^src\/(?:agent|compiler|editor|runtime)\//.test(f),
      ),
      [],
      entry,
    );
  }
});

test("production chunks reject cycles through lazy helpers, workers and missing output", (t) => {
  const gate = fileURLToPath(
    new URL("./check-built-dependencies.mjs", checker),
  );
  const root = fixture(t, {
    "assets/a.js":
      'import "./shared.js";import("./lazy.js");new Worker(new URL("/assets/worker.js",import.meta.url));',
    "assets/shared.js": "export const n=1;",
    "assets/worker.js": 'import "./shared.js";',
    "assets/lazy.js":
      'import "./shared.js";new URL("./image.wasm",import.meta.url);',
    "assets/image.wasm": "",
  });
  const run = () =>
    spawnSync(process.execPath, [gate, root], { encoding: "utf8" });
  const clean = run();
  assert.equal(clean.status, 0, clean.stderr);
  assert.deepEqual(JSON.parse(clean.stdout).imports, {
    static: 3,
    dynamic: 1,
    worker: 1,
    url: 0,
  });
  writeFileSync(
    path.join(root, "assets/lazy.js"),
    'export * from "./a.js";import(deferred);',
  );
  writeFileSync(
    path.join(root, "assets/worker.js"),
    'import "./a.js";import "./gone.js";',
  );
  const fail = run();
  assert.equal(fail.status, 1);
  const result = JSON.parse(fail.stdout);
  assert.deepEqual(result.allCycles, [
    ["assets/a.js", "assets/lazy.js", "assets/worker.js"],
  ]);
  assert.deepEqual(result.staticCycles, []);
  assert.equal(result.opaque[0].file, "assets/lazy.js");
  assert.equal(result.missing[0].specifier, "./gone.js");
});

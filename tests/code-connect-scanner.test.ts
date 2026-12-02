import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { homedir, tmpdir } from "node:os";
import { scanLocalCodebase } from "../server/code-connect";
import {
  scanReactCodebaseToLibrary,
  type ScannedSourceFile,
} from "../src/agent/code-connect-scanner";
import {
  CUSTOM_NOTES_START,
  CUSTOM_NOTES_END,
} from "../src/agent/library-intelligence";
import {
  parseLibrary,
  type ComponentLibrary,
} from "../src/domain/library-schema";
import { componentProjectFiles } from "../src/compiler/component-project";
import { runtimeNodes } from "../src/compiler/runtime";
import { instantiateComponent } from "../src/domain/library";
import { transact } from "../src/domain/commands";
import type { DesignDocument } from "../src/domain/document";
import { stableHash } from "../src/domain/stable-hash";

const files: ScannedSourceFile[] = [
  {
    path: "theme.css",
    content:
      ":root { --surface: #fff; } @theme { --color-primary: #123abc; --radius-md: 9px; }",
  },
  {
    path: "tailwind.config.ts",
    content:
      "export default {theme:{extend:{colors:{secondary:'#456def',danger:{DEFAULT:'#cc0033'}},spacing:{sm:'0.5rem',md:'16px'},borderRadius:{lg:'1rem'}}}}",
  },
  {
    path: "design.tokens.json",
    content: JSON.stringify({
      size: { base: { $type: "dimension", $value: { value: 1, unit: "rem" } } },
      ink: "#333",
    }),
  },
  {
    path: "src/ButtonProps.ts",
    content:
      "export interface ButtonProps { variant?: 'primary' | 'secondary' | 'outline'; size?: 'sm' | 'md'; disabled?: boolean; label?: string; icon?: React.ReactNode }",
  },
  {
    path: "src/Button.tsx",
    content:
      "import type {ButtonProps} from './ButtonProps'; const fills={primary:'bg-primary',secondary:'bg-secondary',outline:'bg-white border'}; const sizes={sm:'px-sm',md:'px-md'}; export function Button({variant='primary', size='sm', disabled=false,label='Submit',icon}:ButtonProps){return <button disabled={disabled} className={clsx('flex gap-2 rounded-md text-white py-2',fills[variant],sizes[size])}>{icon}{label}</button>}",
  },
  {
    path: "src/Button.stories.tsx",
    content:
      "import {Button} from './Button'; const meta:Meta<typeof Button>={title:'Controls/Button',component:Button,args:{label:'Click'}}; export default meta; export const Danger: Story = {args:{variant:'outline',label:'Delete',disabled:true}}",
  },
  {
    path: "src/Card.jsx",
    content:
      "export const Card = ({title='Card'}) => <article style={{backgroundColor:'#123abc',borderRadius:12,flexDirection:'column'}}>{title}</article>",
  },
  {
    path: "src/Badge.tsx",
    content:
      "type BadgeProps = {children?: React.ReactNode}; export default function Badge({children}:BadgeProps){return <span>{children}</span>}",
  },
  {
    path: "src/Button.test.tsx",
    content: "export function Fake(){return <div/>}",
  },
];
const options = {
  libraryId: "test-ui",
  libraryName: "Test UI",
  importPrefix: "@ui",
};
function scan() {
  return scanReactCodebaseToLibrary(files, options);
}
test("React props, Tailwind classes, token formats and Storybook presets form a portable editable library", () => {
  const { library, report } = scan();
  assert.deepEqual(parseLibrary(JSON.parse(JSON.stringify(library))), library);
  assert.equal(report.scannedFiles, files.length);
  assert.equal(report.componentsExtracted, 3);
  assert.equal(report.storiesMatched, 1);
  assert.equal(report.variantsExtracted, 9);
  assert.deepEqual(report.warnings, []);
  const variables = Object.values(library.designSystem!.variables);
  const token = (name: string) => variables.find((v) => v.name === name)!;
  for (const [name, value] of Object.entries({
    "--surface": "#ffffff",
    "--color-primary": "#123abc",
    "--radius-md": 9,
    "--spacing-sm": 8,
    "--color-danger": "#cc0033",
    "--radius-lg": 16,
    "--size-base": 16,
    "--ink": "#333333",
  }))
    assert.equal(token(name).values.default, value);
  assert.equal(report.tokensExtracted, variables.length);
  const b = library.components.find((c) => c.name === "Button")!,
    cc = b.codeConnect!;
  assert.deepEqual(
    b.variants.slice(0, 6).map((v) => v.properties),
    ["primary", "secondary", "outline"].flatMap((variant) =>
      ["sm", "md"].map((size) => ({ variant, size })),
    ),
  );
  assert.equal(cc.sourcePath, "src/Button.tsx");
  assert.equal(cc.importPath, "@ui/Button");
  assert.equal(cc.exportName, "Button");
  assert.equal(cc.storyTitle, "Controls/Button");
  assert.equal(cc.propsMap.disabled.defaultValue, false);
  assert.equal(cc.propsMap.label.kind, "text");
  assert.equal(cc.propsMap.icon.kind, "slot");
  assert.match(cc.snippetTemplate!, /<Button .*variant=\{variant\}/);
  assert.ok(cc.sourceHash);
  assert.ok(Date.parse(cc.syncedAt!));
  assert.equal(b.exposed!.find((p) => p.name === "label")!.kind, "text");
  const danger = b.variants.find((v) => v.name === "Danger")!;
  assert.equal(cc.variantBindings![danger.id].disabled, true);
  assert.equal(
    danger.nodes.find((n) => n.templateKey === "prop-label")!.text,
    "Delete",
  );
  for (const v of b.variants) {
    const root = v.nodes[0];
    assert.equal(root.variableBindings!.radius, token("--radius-md").id);
    assert.equal(root.style.insets!.left, v.properties.size === "md" ? 16 : 8);
    assert.equal(root.style.insets!.top, 8);
    assert.equal(root.style.gap, 8);
    assert.equal(
      root.style.fill,
      v.properties.variant === "primary"
        ? "#123abc"
        : v.properties.variant === "secondary"
          ? "#456def"
          : "#ffffff",
    );
    assert.ok(v.nodes.every((n) => n.style.width > 0 && n.style.height > 0));
  }
  const card = library.components.find((c) => c.name === "Card")!.variants[0]
    .nodes[0];
  assert.equal(card.style.layout, "column");
  assert.equal(card.style.radius, 12);
  assert.equal(card.variableBindings!.fill, token("--color-primary").id);
  const badge = library.components.find((c) => c.name === "Badge")!;
  assert.match(badge.codeConnect!.snippetTemplate!, /^import Badge from/);
  assert.match(library.aiGuide!.playbookMarkdown!, /Button/);
});

test("a rescan updates changed code, keeps installed identities, custom components and verbatim team notes", () => {
  for (const notes of [
    CUSTOM_NOTES_START + "\n  keep *formatting*  \n" + CUSTOM_NOTES_END,
    "<!-- forma:custom-notes -->\n  keep *formatting*  \n",
  ]) {
    const existing = scan().library;
    const b = existing.components.find((c) => c.name === "Button")!;
    b.id = "installed-id";
    existing.components.push({
      ...b,
      id: "manual",
      name: "Handmade",
      codeConnect: undefined,
    });
    existing.aiGuide!.playbookMarkdown = "Generated previously\n" + notes;
    const updated = scanReactCodebaseToLibrary(
      files.map((f) => ({
        ...f,
        content: f.content.replace("'Submit'", "'Continue'"),
      })),
      { ...options, existingLibrary: existing },
    ).library;
    assert.equal(updated.revision, existing.revision + 1);
    assert.equal(updated.id, existing.id);
    assert.ok(updated.aiGuide!.playbookMarkdown!.includes(notes));
    assert.deepEqual(
      updated.components.find((c) => c.id === "manual")!.variants,
      b.variants,
    );
    const next = updated.components.find((c) => c.id === b.id)!;
    assert.equal(next.codeConnect!.propsMap.label.defaultValue, "Continue");
    assert.notEqual(next.codeConnect!.sourceHash, b.codeConnect!.sourceHash);
    assert.deepEqual(
      next.variants.map((v) => v.id),
      b.variants.map((v) => v.id),
    );
  }
});

test("partial rescans update supplied sources and preserve omitted components unless pruned", () => {
  const button = files.find((f) => f.path === "src/Button.tsx")!;
  const card = files.find((f) => f.path === "src/Card.jsx")!;
  const existingLibrary = scanReactCodebaseToLibrary(
    [button, card],
    options,
  ).library;
  const changed = {
    ...button,
    path: "./src\\Button.tsx",
    content: button.content.replace("Submit", "Continue"),
  };
  const rescan = (pruneMissing?: boolean) =>
    scanReactCodebaseToLibrary([changed], {
      ...options,
      existingLibrary,
      pruneMissing,
    }).library.components;
  const updated = rescan();
  assert.equal(updated.length, 2);
  assert.deepEqual(
    updated.find((c) => c.name === "Card"),
    existingLibrary.components.find((c) => c.name === "Card"),
  );
  assert.equal(
    updated.find((c) => c.name === "Button")!.codeConnect!.propsMap.label
      .defaultValue,
    "Continue",
  );
  assert.deepEqual(
    rescan(true).map((c) => c.name),
    ["Button"],
  );
});

test("local reader enforces scope, depth, ignored directories and byte limits", async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "forma-code-connect-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "repo");
  mkdirSync(repo);
  for (const f of files) {
    const full = path.join(repo, f.path);
    mkdirSync(path.dirname(full), { recursive: true });
    writeFileSync(full, f.content);
  }
  for (const dir of [
    "node_modules",
    "DIST",
    ".SSH",
    ".git",
    "a/b/c/d/e/f/g/h/i",
  ]) {
    mkdirSync(path.join(repo, dir), { recursive: true });
    writeFileSync(
      path.join(repo, dir, "Hidden.tsx"),
      "export function Hidden(){return <div/>}",
    );
  }
  const local = await scanLocalCodebase({ repoPath: repo, ...options });
  assert.deepEqual(
    local.report,
    (await scanLocalCodebase({ files, ...options })).report,
  );
  for (const repoPath of [
    "relative",
    repo + "/../repo",
    path.join(repo, "theme.css"),
  ])
    await assert.rejects(scanLocalCodebase({ repoPath }));
  for (const repoPath of [
    "/",
    "/etc",
    ...(process.platform === "darwin" || process.platform === "win32"
      ? ["/ETC"]
      : []),
    path.join(repo, ".SSH", "nested"),
    "/System",
    "/usr",
    "/bin",
    "/sbin",
    "/var",
    "/private/etc",
    "/Library",
    ...[".ssh", ".gnupg", ".aws", ".forma"].map((name) =>
      path.join(homedir(), name),
    ),
  ])
    await assert.rejects(scanLocalCodebase({ repoPath }), {
      message: "Restricted repository path",
    });
  const oversized = path.join(repo, "oversized.tsx");
  writeFileSync(oversized, Buffer.alloc(512 * 1024 + 1));
  await assert.rejects(scanLocalCodebase({ repoPath: repo }), /byte limit/);
  rmSync(oversized);
  const external = path.join(root, "external.tsx");
  writeFileSync(external, "export function Outside(){return <div/>}");
  symlinkSync(external, path.join(repo, "link.tsx"));
  await assert.rejects(
    scanLocalCodebase({ repoPath: repo }),
    /escapes repository/,
  );
  for (const sourcePath of [
    "../outside.tsx",
    "/outside.tsx",
    "a\\..\\outside.tsx",
  ])
    await assert.rejects(
      scanLocalCodebase({ files: [{ path: sourcePath, content: "" }] }),
      /relative/,
    );
  await assert.rejects(
    scanLocalCodebase({ files: Array(501).fill(files[0]) }),
    /count/,
  );
  const big = { path: "x.tsx", content: "é".repeat(256 * 1024) };
  await assert.rejects(
    scanLocalCodebase({ files: [{ ...big, content: big.content + "a" }] }),
    /byte limit/,
  );
  await assert.rejects(
    scanLocalCodebase({ files: Array(25).fill(big) }),
    /byte limit/,
  );
});

test("local reader counts non-source entries across directories toward the traversal limit", async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), "forma-scan-limit-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const nested = path.join(root, "nested");
  mkdirSync(nested);
  writeFileSync(
    path.join(root, "Card.tsx"),
    "export function Card(){return <div/>}",
  );
  for (let i = 0; i < 14_998; i++)
    writeFileSync(path.join(nested, String(i)), "");
  assert.equal(
    (await scanLocalCodebase({ repoPath: root })).report.componentsExtracted,
    1,
  );
  mkdirSync(path.join(nested, ".SSH"));
  await assert.rejects(scanLocalCodebase({ repoPath: root }), {
    message: "仓库目录规模过大，请缩小扫描子目录范围",
  });
});

function project(library: ComponentLibrary, name = "Button") {
  const c = library.components.find((c) => c.name === name)!;
  const doc: DesignDocument = {
    id: "sample",
    name: "Sample",
    schemaVersion: 1,
    revision: 0,
    nodes: [],
    tokens: {},
  };
  const { operations } = instantiateComponent(
    doc,
    library,
    c.id,
    c.variants[0].id,
    null,
    { x: 0, y: 0 },
  );
  return componentProjectFiles(
    transact(doc, { baseRevision: 0, operations }),
    runtimeNodes,
  );
}
test("component project adds the used mapping and preserves legacy module output byte for byte", async () => {
  const lib = scan().library;
  const b = lib.components.find((c) => c.name === "Button")!;
  const key = JSON.stringify([lib.id, b.id]);
  const module = "src/components/" + b.id + "-" + stableHash(key) + ".tsx";
  const connected = project(lib);
  const badgeFiles = project(lib, "Badge");
  assert.ok(
    Object.values(badgeFiles).some((content) =>
      content.startsWith(
        '// Code Connect: import Badge from "@ui/Badge" (src/Badge.tsx)\n',
      ),
    ),
  );
  const legacy = project(
    parseLibrary({
      ...lib,
      components: lib.components.map(({ codeConnect, ...c }) => c),
    }),
  );
  assert.deepEqual(Object.keys(legacy), [module]);
  assert.deepEqual(
    Object.keys(connected).sort(),
    [module, "src/code-connect.json"].sort(),
  );
  const cc = b.codeConnect!;
  assert.deepEqual(JSON.parse(connected["src/code-connect.json"]), {
    [key]: {
      componentName: "Button",
      importPath: cc.importPath,
      exportName: "Button",
      sourcePath: cc.sourcePath,
      propsMap: cc.propsMap,
      snippetTemplate: cc.snippetTemplate,
    },
  });
  assert.equal(
    connected[module],
    '// Code Connect: import { Button } from "@ui/Button" (src/Button.tsx)\n' +
      legacy[module],
  );
  const { withProjectManifest } =
    await import("../src/infrastructure/project-revision");
  const { strToU8 } = await import("fflate");
  const manifested = await withProjectManifest(
    Object.fromEntries(
      Object.entries(connected).map(([k, v]) => [k, strToU8(v)]),
    ),
    {
      documentId: "doc-cc",
      pageId: "first",
      scope: "file",
      selection: [],
    },
  );
  assert.ok(manifested["forma-project.json"]);
  assert.ok(manifested["src/code-connect.json"]);
});

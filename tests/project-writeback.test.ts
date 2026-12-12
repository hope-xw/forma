import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { reactFileProject } from "../src/compiler/file-project";
import { runtimeNodes, unwrapSectionsAndSlices } from "../src/compiler/runtime";
import {
  createNode,
  parseDocument,
  type DesignDocument,
} from "../src/domain/document";
import { openPage } from "../src/domain/pages";
import { linkedPrototypeScene, prototypeIssues } from "../src/domain/prototype";
import { withProjectManifest } from "../src/infrastructure/project-revision";
import { reviewProjectWriteback } from "../src/infrastructure/project-writeback";
import type { RuntimeNode } from "../src/runtime/FormaRuntime";
import type { Program } from "../src/runtime/prototype-machine";

const aura = () =>
  parseDocument(
    JSON.parse(
      readFileSync("public/examples/aura-showcase.forma.json", "utf8"),
    ),
  );
const board = "mkt-desktop";
const get = (doc: DesignDocument, id = board) =>
  doc.nodes.find((n) => n.id === id)!;
const compile = (doc: DesignDocument) => reactFileProject(doc, [], "", {}, "");

async function archive(
  doc: DesignDocument,
  change: (files: Record<string, string>) => void,
) {
  const files = compile(doc);
  const toBytes = () =>
    Object.fromEntries(
      Object.entries(files).map(([key, value]) => [key, strToU8(value)]),
    );
  const baseline = await withProjectManifest(toBytes(), {
    documentId: doc.id,
    pageId: doc.activePage!,
    scope: "file",
    selection: [],
  });
  change(files);
  return zipSync({ ...baseline, ...toBytes() }, { level: 0 });
}

function changeNodes(
  files: Record<string, string>,
  page: number,
  edit: (n: RuntimeNode) => void,
) {
  const path = "src/Page" + page + ".nodes.json";
  const nodes: RuntimeNode[] = JSON.parse(files[path]);
  function walk(records: RuntimeNode[]) {
    for (const n of records) {
      edit(n);
      walk(n.children);
    }
  }
  walk(nodes);
  files[path] = JSON.stringify(nodes);
}

function changeProgram(
  files: Record<string, string>,
  page: number,
  edit: (p: Program) => void,
) {
  const path = "src/Page" + page + ".tsx";
  const block = files[path].match(/const program: Program = ([\s\S]+?\n\});/);
  assert.ok(block);
  const program: Program = JSON.parse(block[1]);
  edit(program);
  files[path] = files[path].replace(block[1], JSON.stringify(program));
}

test("ZIP background shorthand clears gradients, converts relative line heights once and preserves explicit px", async () => {
  const base = aura();
  const bytes = await archive(base, (files) =>
    changeNodes(files, 1, (n) => {
      if (["mkt-logo-badge", "mkt-nav-cta"].includes(n.id))
        n.style.background = "#ff0000";
      if (n.id === "mkt-brand-name") n.style.lineHeight = 1.5;
      if (n.id === "mkt-nav-link-0") n.style.lineHeight = "22px";
      if (n.id === "mkt-nav-link-1")
        Object.assign(n.style, { lineHeight: "1.25", fontSize: 18 });
    }),
  );
  const result = await reviewProjectWriteback(base, bytes);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.warnings, []);
  assert.match(result.changes.join(" "), /24 px.*不随字号/);
  const expected: Record<string, Partial<RuntimeNode["style"]>> = {
    "mkt-logo-badge": { background: "#ff0000" },
    "mkt-nav-cta": { background: "#ff0000" },
    "mkt-brand-name": { lineHeight: "24px" },
    "mkt-nav-link-0": { lineHeight: "22px" },
    "mkt-nav-link-1": { lineHeight: "22.5px", fontSize: 18 },
  };
  const reopened = parseDocument(JSON.parse(JSON.stringify(result.next)));
  const files = compile(reopened);
  for (const page of [1, 2]) {
    const seen = new Set<string>();
    changeNodes(files, page, (n) => {
      if (!expected[n.id]) return;
      seen.add(n.id);
      assert.partialDeepStrictEqual(n.style, expected[n.id]);
    });
    assert.equal(seen.size, 5);
  }
  assert.ok(get(base, "mkt-logo-badge").style.gradient);
  const repeat = await reviewProjectWriteback(reopened, bytes);
  assert.deepEqual(repeat.changes, []);
  assert.deepEqual(repeat.conflicts, []);
});

test("unsupported paint combinations and relative line heights are reported, contradictory page edits are atomic", async () => {
  const base = aura();
  get(base, "mkt-logo-badge").style.fillBlendMode = "multiply";
  const ambiguous = await archive(base, (files) =>
    changeNodes(files, 1, (n) => {
      if (n.id === "mkt-logo-badge") n.style.background = "#ff0000";
      if (n.id === "mkt-brand-name") n.style.lineHeight = "calc(1em + 3px)";
    }),
  );
  const result = await reviewProjectWriteback(base, ambiguous);
  assert.equal(result.warnings.length, 2);
  assert.equal(result.next, base);
  const conflict = await archive(base, (files) => {
    for (const p of [1, 2])
      changeNodes(files, p, (n) => {
        if (n.id === "mkt-nav-cta")
          n.style.background = p === 1 ? "#ff0000" : "#00ff00";
      });
  });
  const blocked = await reviewProjectWriteback(base, conflict);
  assert.ok(
    blocked.conflicts.some((c) => c.includes("Page1") && c.includes("Page2")),
  );
  assert.equal(blocked.next, base);
});

test("changing a target preserves flow, scroll, branches, other actions and concurrent edits", async () => {
  const base = aura();
  get(base).interaction = {
    flow: "入口",
    scroll: "vertical",
    variantChange: {
      trigger: "hover",
      from: { libraryId: "local", componentId: "button", variantId: "normal" },
      to: { libraryId: "local", componentId: "button", variantId: "active" },
    },
    requiresOnline: true,
    actions: [{ kind: "navigate", target: "ws-desktop" }, { kind: "close" }],
    otherwise: [{ kind: "back" }],
  };
  const bytes = await archive(base, (files) => {
    for (const page of [1, 2])
      changeProgram(files, page, (p) => {
        p.rules[board].actions![0] = { kind: "navigate", target: "mkt-mobile" };
      });
  });
  const current = structuredClone(base);
  get(current).interaction!.flow = "手动改名";
  const result = await reviewProjectWriteback(current, bytes);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(get(result.next).interaction, {
    ...get(current).interaction,
    actions: [{ kind: "navigate", target: "mkt-mobile" }, { kind: "close" }],
  });
  assert.equal(
    runtimeNodes(result.next).find((n) => n.id === board)!.style.overflowY,
    "auto",
  );
  const repeat = await reviewProjectWriteback(result.next, bytes);
  assert.deepEqual(repeat.changes, []);
  assert.deepEqual(repeat.conflicts, []);
  get(current).interaction!.actions![0] = {
    kind: "navigate",
    target: "ws-deploy-modal",
  };
  const blocked = await reviewProjectWriteback(current, bytes);
  assert.ok(blocked.conflicts.length);
  assert.equal(blocked.next, current);
});

test("multi-trigger writeback keeps passive rules in place and blocks different targets from linked copies", async () => {
  const base = aura();
  get(base).interaction = {
    flow: "入口",
    actions: [{ kind: "navigate", target: "ws-desktop" }],
  };
  get(base).interactions = [
    { scroll: "horizontal" },
    { trigger: "hover", actions: [{ kind: "navigate", target: "ws-desktop" }] },
  ];
  for (const diverge of [false, true]) {
    const bytes = await archive(base, (files) => {
      for (const page of [1, 2])
        changeProgram(files, page, (p) => {
          p.multiRules![board][1].actions![0] = {
            kind: "navigate",
            target: diverge && page === 2 ? "ws-deploy-modal" : "mkt-mobile",
          };
        });
    });
    const result = await reviewProjectWriteback(base, bytes);
    if (diverge) {
      assert.ok(result.conflicts.length);
      assert.equal(result.next, base);
    } else {
      assert.deepEqual(result.conflicts, []);
      assert.deepEqual(get(result.next).interaction, get(base).interaction);
      assert.deepEqual(get(result.next).interactions, [
        { scroll: "horizontal" },
        {
          trigger: "hover",
          actions: [{ kind: "navigate", target: "mkt-mobile" }],
        },
      ]);
    }
  }
});

test("cross-page navigation resolves nested sections once, without importing unlinked siblings", () => {
  const doc = aura(),
    outer = createNode("section"),
    inner = createNode("section", outer.id);
  outer.variableModes = { theme: "dark" };
  inner.variableModes = { theme: "light" };
  outer.style.x = 100;
  inner.style.x = 30;
  const sibling = createNode("frame", inner.id);
  get(doc).parentId = inner.id;
  doc.nodes.unshift(outer, inner, sibling);
  const compiled = compile(doc);
  for (const page of [1, 2]) {
    const scene = linkedPrototypeScene(
      openPage(doc, page === 1 ? "marketing" : "workspace"),
    );
    assert.deepEqual(prototypeIssues(scene), []);
    assert.equal(scene.nodes.filter((n) => n.id === inner.id).length, 1);
    if (page === 2) assert.ok(!scene.nodes.some((n) => n.id === sibling.id));
    const frame = get(unwrapSectionsAndSlices(scene));
    assert.equal(frame.style.x, 130);
    assert.equal(frame.variableModes?.theme, "light");
    const output: RuntimeNode[] = JSON.parse(
      compiled["src/Page" + page + ".nodes.json"],
    );
    assert.equal(
      Reflect.get(
        output.find((n) => n.id === board)!.style,
        "--aura-bg-canvas",
      ),
      "#f7f8fc",
    );
  }
  assert.equal(get(doc).parentId, inner.id);
  outer.hidden = true;
  const linked = linkedPrototypeScene(openPage(doc, "workspace"));
  assert.ok(get(unwrapSectionsAndSlices(linked)).hidden);
  assert.ok(
    prototypeIssues(linked).some((message) =>
      message.includes("可见的顶层画板"),
    ),
  );
});

test("a generated px line-height expression binds its number token without treating the raw number as a length", async () => {
  const doc = aura();
  assert.ok(doc.designSystem);
  doc.designSystem.variables.leading = {
    id: "leading",
    name: "Type/Leading",
    collectionId: "theme",
    type: "number",
    description: "",
    scopes: ["lineHeight"],
    codeSyntax: "--leading",
    values: { dark: 23, light: 25 },
  };
  const bytes = await archive(doc, (files) =>
    changeNodes(files, 1, (n) => {
      if (n.id === "mkt-brand-name")
        n.style.lineHeight = "calc(var(--leading) * 1px)";
      if (n.id === "mkt-nav-link-0") n.style.lineHeight = "var(--leading)";
    }),
  );
  const result = await reviewProjectWriteback(doc, bytes);
  assert.deepEqual(result.conflicts, []);
  assert.equal(
    get(result.next, "mkt-brand-name").variableBindings?.lineHeight,
    "leading",
  );
  assert.ok(result.warnings.some((w) => w.includes("var(--leading)")));
  assert.equal(
    get(result.next, "mkt-nav-link-0").variableBindings?.lineHeight,
    undefined,
  );
  assert.deepEqual(
    (await reviewProjectWriteback(result.next, bytes)).changes,
    [],
  );
});

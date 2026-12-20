import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import {
  parseLocationToTab,
  tabToUrl,
} from "../src/application/workspace-tabs";
import { decodeFormaPackage } from "../src/infrastructure/forma-package";
import { fileUrl } from "../src/infrastructure/storage";
import {
  BUILTIN_TEMPLATES,
  createBuiltinTemplate,
  findBuiltinEntry,
} from "../src/design-system/catalog";
import {
  mobileLibrary,
  MOBILE_LIBRARY_ID,
  mobileComponentLibrary,
} from "../src/design-system/mobile";
import { mobileThemes } from "../src/design-system/mobile-foundations";
import { transact, type Operation } from "../src/domain/commands";
import { resolveNode } from "../src/domain/design-system";
import {
  parseDocument,
  type DesignDocument,
  type DesignNode,
} from "../src/domain/document";
import {
  installLibrary,
  instantiateComponent,
  switchInstance,
  validateInstanceStructure,
} from "../src/domain/library";
import { prototypeIssues } from "../src/domain/prototype";
import { createStarter } from "../src/domain/seed";
import { variantLabel } from "../src/editor/variant-labels";

const empty = () => ({ ...createStarter(), nodes: [] }) as DesignDocument;
function apply(doc: DesignDocument, operations: Operation[]) {
  return transact(doc, { baseRevision: doc.revision, operations });
}
function checkBounds(nodes: DesignNode[], context: string) {
  const index = new Map(nodes.map((n) => [n.id, n]));
  assert.equal(index.size, nodes.length);
  for (const n of nodes) {
    if (!n.parentId) continue;
    const { width, height, clipContent } = index.get(n.parentId)!.style;
    const s = n.style;
    // The original music illustrations deliberately bleed past their masks.
    if (
      context.startsWith("music ") &&
      /^(landscape|(landscape|artwork|cover)-ridge-[0-4])$/.test(
        n.templateKey ?? "",
      )
    ) {
      assert.ok(
        clipContent &&
          s.x < width &&
          s.y < height &&
          s.x + s.width > 0 &&
          s.y + s.height > 0,
        context + " / " + n.name,
      );
      continue;
    }
    assert.ok(
      s.x >= 0 &&
        s.y >= 0 &&
        s.x + s.width <= width &&
        s.y + s.height <= height,
      context + " / " + n.name + " outside " + index.get(n.parentId)!.name,
    );
  }
}
const pages = BUILTIN_TEMPLATES.filter(
  (t) => t.libraryId === MOBILE_LIBRARY_ID,
);
const newAsset = (id: string) => /^(ios|ipad)-/.test(id);

test("mobile catalog distinguishes phone, landscape tablet and portrait tablet while retaining the original IDs", () => {
  const entry = findBuiltinEntry(MOBILE_LIBRARY_ID)!;
  assert.ok(entry.defaultEnabled);
  assert.equal(
    new Set(BUILTIN_TEMPLATES.map((t) => t.id)).size,
    BUILTIN_TEMPLATES.length,
  );
  assert.ok(pages.filter((t) => t.device === "iOS").length >= 14);
  assert.ok(pages.filter((t) => t.device === "iPadOS").length >= 9);
  assert.ok(pages.some((t) => t.device === "iPadOS" && t.height > t.width));
  for (const t of pages)
    assert.equal(t.device, [390, 393].includes(t.width) ? "iOS" : "iPadOS");
  for (const id of [
    "settings",
    "explore",
    "tablet",
    "music",
    "ios-login",
    "ios-home",
    "ios-month",
    "ipad-home",
    "ios-calendar",
    "ipad-mail",
    "ipad-files",
    "ipad-settings",
  ])
    assert.ok(
      pages.some((t) => t.id === id),
      id,
    );
  assert.ok(entry.library.components.length >= 112);
  assert.ok(entry.library.components.flatMap((c) => c.variants).length >= 764);
});

test("all new variants have paired appearances, bounded editable layers and valid exposed text", () => {
  for (const c of mobileLibrary.components.filter((c) => newAsset(c.id))) {
    const shapes = new Map<string, string[]>();
    for (const p of c.exposed ?? [])
      assert.ok(
        c.variants.some((v) => v.nodes.some((n) => n.templateKey === p.target)),
        c.id + " " + p.name,
      );
    for (const v of c.variants) {
      for (const [axis, value] of Object.entries(v.properties)) {
        assert.match(
          variantLabel(MOBILE_LIBRARY_ID, c, axis),
          /\p{Script=Han}/u,
        );
        if (!/^\d+$/.test(value))
          assert.match(
            variantLabel(MOBILE_LIBRARY_ID, c, axis, value),
            /\p{Script=Han}/u,
          );
      }
      const mode = v.properties.Appearance;
      assert.equal(
        v.nodes[0].variableModes?.["mobile-appearance"],
        mode.toLowerCase(),
      );
      checkBounds(v.nodes, c.id + " " + v.id);
      assert.ok(
        v.nodes.every((n) => !n.image),
        c.id,
      );
      assert.ok(
        v.nodes.some((n) => n.variableBindings),
        v.id,
      );
      const pair = v.id.replace(/^(Light|Dark)/, "");
      const keys = v.nodes.map((n) => n.templateKey!);
      if (mode === "Light") shapes.set(pair, keys);
      else assert.deepEqual(keys, shapes.get(pair));
      for (const p of c.exposed ?? []) {
        const node = v.nodes.find((n) => n.templateKey === p.target);
        if (node)
          assert.ok(
            ["text", "button"].includes(node.type),
            c.id + " " + p.name,
          );
      }
    }
    assert.equal(shapes.size * 2, c.variants.length);
  }
});
for (const t of pages) {
  test(
    t.id +
      " keeps its component sources, board dimensions and theme at non-zero origins",
    () => {
      for (const mode of ["Light", "Dark"] as const) {
        const doc = empty(),
          origin = { x: -412, y: 145 };
        const result = createBuiltinTemplate(doc, t.id, mode, origin);
        const next = apply(doc, result.operations);
        const board = next.nodes.find((n) => n.id === result.id)!;
        const { x, y, width, height } = board.style;
        assert.deepEqual(
          { x, y, width, height },
          { ...origin, width: t.width, height: t.height },
        );
        assert.equal(
          board.variableModes?.["mobile-appearance"],
          mode.toLowerCase(),
        );
        assert.equal(resolveNode(next, board).style.fill, board.style.fill);
        checkBounds(next.nodes, t.id + " " + mode);
        assert.equal(
          t.glassOrder !== undefined,
          next.nodes.some((n) => n.style.liquidGlass?.visible),
          t.id + " " + mode + " glass category",
        );
        assert.ok(
          next.nodes.every((n) => !n.interaction && !n.interactions?.length),
        );
        const instances = next.nodes.filter((n) => n.instance);
        assert.ok(instances.length >= 4);
        for (const root of instances) {
          assert.equal(root.instance!.libraryId, MOBILE_LIBRARY_ID);
          assert.ok(root.instance!.variantId.startsWith(mode));
          validateInstanceStructure(next, root);
        }
        assert.deepEqual(
          new Set(
            next.libraries![MOBILE_LIBRARY_ID].components.map((c) => c.id),
          ),
          new Set(instances.map((n) => n.instance!.componentId)),
        );
      }
    },
  );
}

test("a board-only canvas variable survives a local theme collision, persistence and repeat placement", () => {
  const doc = empty();
  doc.designSystem = structuredClone(mobileLibrary.designSystem!);
  doc.designSystem.variables["mobile-color-canvas"].values.dark = "#123456";
  const first = createBuiltinTemplate(doc, "ios-calendar", "Dark", {
    x: 0,
    y: 0,
  });
  const next = parseDocument(
    JSON.parse(JSON.stringify(apply(doc, first.operations))),
  );
  assert.equal(
    next.designSystem!.variables["mobile-color-canvas"].values.dark,
    "#123456",
  );
  const root = next.nodes.find((n) => n.id === first.id)!;
  assert.notEqual(root.variableBindings?.fill, "mobile-color-canvas");
  assert.equal(resolveNode(next, root).style.fill, mobileThemes.Dark.canvas);
  const second = createBuiltinTemplate(next, "ios-calendar", "Light", {
    x: 432,
    y: 0,
  });
  assert.ok(!second.operations.some((op) => op.type === "putLibrary"));
  assert.equal(
    Object.keys(apply(next, second.operations).libraries!).length,
    1,
  );
});

test("reusing the page keeps a customized color even if its CSS name has changed", () => {
  const doc = empty();
  const first = createBuiltinTemplate(doc, "ios-calendar", "Dark", {
    x: 0,
    y: 0,
  });
  const edited = structuredClone(apply(doc, first.operations));
  const canvas = edited.designSystem!.variables["mobile-color-canvas"];
  canvas.codeSyntax = "--app-background";
  canvas.values.dark = "#264155";
  const second = createBuiltinTemplate(edited, "ipad-mail", "Dark", {
    x: 460,
    y: 0,
  });
  const result = apply(edited, second.operations);
  const board = result.nodes.find((n) => n.id === second.id)!;
  assert.equal(board.variableBindings?.fill, canvas.id);
  assert.equal(resolveNode(result, board).style.fill, "#264155");
  assert.equal(
    result.designSystem!.variables[canvas.id].codeSyntax,
    "--app-background",
  );
  assert.equal(Object.keys(result.libraries!).length, 1);
});

test("the same revision grows from a partial legacy snapshot and a mail subject override follows state changes", () => {
  const original = empty();
  const legacy = structuredClone(mobileComponentLibrary("toggle"));
  for (const role of [
    "orange",
    "indigo",
    "teal",
    "island",
    "onAccent",
    "secondaryLabel",
  ])
    delete legacy.designSystem!.variables["mobile-color-" + role];
  const first = instantiateComponent(
    original,
    legacy,
    "toggle",
    "Light-Off-Default",
    null,
    { x: 0, y: 0 },
  );
  const doc = apply(original, first.operations);
  const placed = createBuiltinTemplate(doc, "ipad-mail", "Light", {
    x: 150,
    y: 0,
  });
  const next = apply(doc, placed.operations);
  assert.equal(Object.keys(next.libraries!).length, 1);
  const row = next.nodes.find(
    (n) => n.instance?.componentId === "ios-mail-row",
  )!;
  const subject = next.nodes.find(
    (n) => n.parentId === row.id && n.templateKey === "subject",
  )!;
  const edited = apply(next, [
    { type: "update", id: subject.id, patch: { text: "新主题" } },
  ]);
  const switched = apply(
    edited,
    switchInstance(edited, row.id, "Dark-Flagged"),
  );
  assert.equal(switched.nodes.find((n) => n.id === subject.id)?.text, "新主题");
  assert.ok(
    switched.nodes.some(
      (n) => n.parentId === row.id && n.templateKey === "flag",
    ),
  );
  validateInstanceStructure(
    switched,
    switched.nodes.find((n) => n.id === first.id)!,
  );
});

test("the built-in sample opens in its own workspace tab and includes both appearances of every component", async () => {
  const url = fileUrl("forma.example.forma-mobile.v1");
  assert.equal(url, "?example=forma-mobile");
  const tab = parseLocationToTab(url);
  assert.ok(tab);
  assert.equal(tab.kind, "example");
  assert.equal(tab.title, "iOS 与 iPadOS 设计系统");
  assert.equal(tabToUrl(tab), url);
  const doc = await decodeFormaPackage(
    await readFile(
      new URL("../public/examples/Forma-Mobile.forma", import.meta.url),
    ),
  );
  const library = doc.libraries![MOBILE_LIBRARY_ID];
  assert.deepEqual(
    library.components.map((c) => [c.id, c.variants.map((v) => v.id)]),
    mobileLibrary.components.map((c) => [c.id, c.variants.map((v) => v.id)]),
  );
  const templates = doc.pages!.filter((p) => p.id.startsWith("gallery-"));
  const sheets = doc.pages!.filter((p) => p.id.startsWith("guide-"));
  const screens = templates.flatMap((p) => p.nodes ?? doc.nodes);
  assert.equal(screens.filter((n) => n.interaction?.flow).length, 10);
  assert.equal(
    screens.filter((n) => n.interaction?.actions?.length).length,
    22,
  );
  for (const page of templates) {
    const nodes = page.nodes ?? doc.nodes;
    assert.deepEqual(prototypeIssues({ ...doc, nodes }), [], page.name);
  }
  assert.equal(
    templates.flatMap((p) => p.nodes ?? doc.nodes).filter((n) => !n.parentId)
      .length,
    pages.length * 2,
  );
  const instances = sheets
    .flatMap((p) => p.nodes ?? doc.nodes)
    .filter((n) => n.instance);
  for (const { id } of mobileLibrary.components)
    assert.deepEqual(
      instances
        .filter((n) => n.instance!.componentId === id)
        .map((n) => n.instance!.variantId.split("-")[0])
        .sort(),
      ["Dark", "Light"],
      id,
    );
});

test("adding the music template to the older studio reuses its snapshot and keeps nested frames local", async () => {
  const original = parseDocument(
    JSON.parse(
      await readFile(
        new URL("../public/examples/mobile-studio.forma.json", import.meta.url),
        "utf8",
      ),
    ),
  );
  const source = original.libraries![MOBILE_LIBRARY_ID];
  const focus = source.components.find((c) => c.id === "media-focus")!;
  let doc = original;
  for (const mode of ["Light", "Dark"] as const) {
    const result = createBuiltinTemplate(doc, "music", mode, {
      x: -740,
      y: 351,
    });
    doc = apply(doc, result.operations);
    assert.deepEqual(
      Object.keys(doc.libraries!).sort(),
      Object.keys(original.libraries!).sort(),
    );
    assert.deepEqual(
      doc.libraries![MOBILE_LIBRARY_ID].components.find(
        (c) => c.id === focus.id,
      ),
      focus,
    );
    const albums = doc.nodes.find(
      (n) => n.parentId === result.id && n.name === "推荐 / 专辑与歌单",
    )!;
    assert.deepEqual(
      doc.nodes
        .filter((n) => n.parentId === albums.id)
        .map((n) => [n.instance?.componentId, n.style.x, n.style.y]),
      [0, 234, 468, 702, 936].map((x) => ["media-album", x, 0]),
    );
    const track = doc.nodes.find(
      (n) => n.parentId === result.id && n.name === "最近播放 / 曲目列表",
    )!;
    assert.equal(
      doc.nodes.filter(
        (n) =>
          n.parentId === track.id && n.instance?.componentId === "media-track",
      ).length,
      2,
    );
  }
});

test("only rounding noise in interior opacity is ignored when merging a component snapshot", () => {
  const snapshot = structuredClone(mobileComponentLibrary("media-focus"));
  const doc = { ...empty(), libraries: { [snapshot.id]: snapshot } };
  const original = snapshot.components[0].variants[0].nodes.find(
    (n) => n.templateKey === "wave-12",
  )!;
  assert.ok(original.style.opacity !== undefined);
  const changed = structuredClone(snapshot);
  const wave = changed.components[0].variants[0].nodes.find(
    (n) => n.templateKey === "wave-12",
  )!;
  wave.style.opacity = original.style.opacity - Number.EPSILON;
  const merged = installLibrary(doc, changed);
  assert.equal(merged.id, snapshot.id);
  assert.deepEqual(merged.components, snapshot.components);
  assert.notEqual(wave.style.opacity, original.style.opacity);
  wave.style.opacity = original.style.opacity - 0.000001;
  assert.notEqual(installLibrary(doc, changed).id, snapshot.id);
  wave.style.opacity = original.style.opacity + Number.EPSILON;
  wave.name = "设计师修改";
  assert.notEqual(installLibrary(doc, changed).id, snapshot.id);
});

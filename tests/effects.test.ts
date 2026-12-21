import test from "node:test";
import assert from "node:assert/strict";
import { createStarter } from "../src/domain/seed";
import {
  createNode,
  maxShadows,
  type DesignNode,
  type NodeStyle,
} from "../src/domain/node";
import { transact } from "../src/domain/commands";
import {
  effectRows,
  effectAt,
  effectKinds,
  effectDisabledReason,
  effectDestination,
  moveShadow,
  putEffect,
  showEffect,
  removeEffect,
  setBlur,
  type Shadow,
  type EffectKind,
  type EffectSlot,
} from "../src/domain/effects";
import {
  captureStyle,
  applyReusableStyle,
  detachReusableStyle,
} from "../src/domain/design-system-actions";
import { resolveNode } from "../src/domain/design-system";
import { glassPresets } from "../src/domain/liquid-glass";
import { effectEditor } from "../src/editor/inspector-effects";
import { emptyDesignSystem } from "../src/domain/design-system-schema";
const doc = {
  ...createStarter(),
  nodes: [],
  designSystem: emptyDesignSystem(),
};
const shadow = (x: number): Shadow => ({
  x,
  y: 8,
  blur: 16,
  spread: -4,
  inset: false,
  visible: true,
  color: "#112233",
  opacity: 0.42,
});
function node(style: Partial<NodeStyle> = {}) {
  const n = createNode("rectangle");
  Object.assign(n.style, style);
  return n;
}
function apply(n: DesignNode, patch?: Partial<NodeStyle>) {
  assert.ok(patch);
  return { ...n, style: { ...n.style, ...patch } };
}
function choose(n: DesignNode, kind: EffectKind, slot?: EffectSlot) {
  return apply(
    n,
    putEffect(n, doc, kind, effectDestination([n], kind, slot), slot),
  );
}
test("the five supported effect types replace each other in one patch and remove cleanly", () => {
  for (const kind of effectKinds) {
    const original = choose(node(), kind);
    const first = effectRows([original], doc)[0];
    assert.equal(first.kind, kind);
    for (const dest of effectKinds) {
      const next =
        kind === dest ? original : choose(original, dest, first.slot);
      const entries = effectRows([next], doc);
      assert.equal(entries.length, 1);
      assert.equal(entries[0].kind, dest);
      const hidden = apply(next, showEffect(next, doc, entries[0].slot, false));
      assert.equal(effectAt(hidden, doc, entries[0].slot)?.visible, false);
      const restored = apply(
        hidden,
        showEffect(hidden, doc, entries[0].slot, true),
      );
      assert.deepEqual(restored.style, next.style);
      const cleared = apply(hidden, removeEffect(hidden, doc, entries[0].slot));
      assert.deepEqual(effectRows([cleared], doc), []);
    }
  }
});
test("switching a shadow preserves imported parameters, opacity and visibility; blur conversions preserve and bound radius", () => {
  const custom = {
    ...shadow(42),
    visible: false,
    blendMode: "multiply" as const,
  };
  const n = node({ shadows: [shadow(0), custom] });
  const next = choose(n, "innerShadow", 1);
  assert.deepEqual(next.style.shadows, [shadow(0), { ...custom, inset: true }]);
  assert.deepEqual(choose(next, "dropShadow", 1).style, n.style);
  const bg = node({ backdropBlur: 410, backdropBlurVisible: false });
  const layer = choose(bg, "blur", "backdropBlur");
  assert.equal(layer.style.blur, 100);
  assert.equal(layer.style.blurVisible, false);
  assert.equal(layer.style.backdropBlur, undefined);
  assert.equal(
    choose(node({ blur: 12.5 }), "backdropBlur", "blur").style.backdropBlur,
    12.5,
  );
  const zero = apply(layer, setBlur(layer, doc, "blur", -10));
  assert.equal(zero.style.blur, 0);
  assert.equal(effectRows([zero], doc).length, 1);
  assert.equal(effectRows([node({ blur: 0, backdropBlur: 0 })], doc).length, 0);
  assert.equal(setBlur(node(), doc, "backdropBlur", 801).backdropBlur, 512);
});
test("shadow capacity never blocks singleton effects, and inactive singletons cannot be accidentally overwritten", () => {
  const n = node({
    shadows: Array.from({ length: maxShadows }, (_, i) => shadow(i)),
  });
  assert.equal(maxShadows, 32);
  for (const kind of ["dropShadow", "innerShadow"] as const) {
    assert.match(effectDisabledReason([n], doc, kind)!, /32/);
    assert.equal(effectDisabledReason([n], doc, kind, 0), undefined);
    assert.equal(putEffect(n, doc, kind, maxShadows), undefined);
  }
  for (const kind of ["blur", "backdropBlur", "liquidGlass"] as const) {
    assert.equal(effectDisabledReason([n], doc, kind), undefined);
    const added = choose(n, kind);
    const hidden = apply(added, showEffect(added, doc, kind, false));
    assert.ok(effectDisabledReason([hidden], doc, kind));
    assert.equal(putEffect(hidden, doc, kind, kind, 1), undefined);
  }
  assert.ok(effectDisabledReason([createNode("text")], doc, "liquidGlass"));
  assert.equal(
    putEffect(createNode("text"), doc, "liquidGlass", "liquidGlass"),
    undefined,
  );
});
test("unequal selections edit only the corresponding members and keep new and reordered shadows aligned", () => {
  const items = [
    node({ shadows: [shadow(0), shadow(9)], blur: 8 }),
    node({ shadows: [shadow(1)] }),
  ];
  const patch: (Partial<NodeStyle> | undefined)[] = [];
  const model = effectEditor(
    items,
    doc,
    false,
    { cancel() {}, owns: () => false },
    (get) => {
      patch.splice(0, patch.length, ...items.map(get));
    },
    () => [],
  );
  assert.equal(model.rows[1].partial, true);
  assert.equal(model.rows[1].reorder, false);
  assert.ok(model.types(model.rows[1]).find((t) => t.kind === "blur")?.reason);
  model.rows[2].remove();
  assert.equal(patch[1], undefined);
  assert.equal(model.choose("innerShadow"), 1);
  assert.deepEqual(
    patch.map((p) => p!.shadows?.map((s) => (s.inset ? "new" : s.x))),
    [
      [0, "new", 9],
      [1, "new"],
    ],
  );
  const settings = model.settings(model.rows[1]);
  assert.equal(settings.type, "shadow");
  settings.fields[0].onCommit("14");
  assert.equal(patch[0]!.shadows![1].x, 14);
  assert.equal(patch[1], undefined);
  const n = node({ shadows: [shadow(0), shadow(1), shadow(2)] });
  assert.deepEqual(
    moveShadow(n, 0, 2)!.shadows.map((s) => s.x),
    [1, 2, 0],
  );
  assert.deepEqual(
    n.style.shadows?.map((s) => s.x),
    [0, 1, 2],
  );
  assert.equal(moveShadow(n, 1, 3), undefined);
});
test("effect styles retain hidden states and isolate individual changes and detachment", () => {
  const origin = node({
    blur: 5,
    blurVisible: false,
    liquidGlass: { ...glassPresets.clear },
  });
  const style = captureStyle(doc, origin, "effect", "Fog");
  const target = node({ blur: 3, shadows: [shadow(4)] });
  const base = {
    ...doc,
    nodes: [target],
    designSystem: { ...doc.designSystem, styles: { [style.id]: style } },
  };
  const bound = transact(base, {
    baseRevision: base.revision,
    operations: [applyReusableStyle(target, style)],
  });
  const resolved = resolveNode(bound, bound.nodes[0]);
  assert.equal(resolved.style.blurVisible, false);
  assert.equal(resolved.style.shadows, undefined);
  const changed = transact(bound, {
    baseRevision: bound.revision,
    operations: [
      {
        type: "update",
        id: target.id,
        patch: {},
        style: removeEffect(resolved, bound, "liquidGlass"),
      },
    ],
  });
  assert.equal(
    resolveNode(changed, changed.nodes[0]).style.liquidGlass,
    undefined,
  );
  assert.deepEqual(
    changed.designSystem?.styles[style.id].properties.liquidGlass,
    glassPresets.clear,
  );
  const detached = transact(changed, {
    baseRevision: changed.revision,
    operations: [detachReusableStyle(changed, changed.nodes[0], "effect")],
  });
  assert.equal(detached.nodes[0].style.liquidGlass, undefined);
  assert.equal(detached.nodes[0].style.blurVisible, false);
});
test("applying a legacy effect style must not inherit a target's hidden blur switches", () => {
  const origin = node({ blur: 7, backdropBlur: 14 });
  const style = captureStyle(doc, origin, "effect", "Legacy");
  const target = node({
    blur: 2,
    blurVisible: false,
    backdropBlur: 4,
    backdropBlurVisible: false,
  });
  const base = {
    ...doc,
    nodes: [target],
    designSystem: { ...doc.designSystem, styles: { [style.id]: style } },
  };
  const bound = transact(base, {
    baseRevision: base.revision,
    operations: [applyReusableStyle(target, style)],
  });
  const resolved = resolveNode(bound, bound.nodes[0]);
  assert.deepEqual(
    effectRows([resolved], bound).map((row) => [row.kind, row.visible]),
    [
      ["blur", true],
      ["backdropBlur", true],
    ],
  );
});
test("an ordinary component's background blur does not acquire mobile migration flags", () => {
  const n = { ...node(), templateKey: "unrelated" };
  const next = choose(n, "backdropBlur");
  assert.equal(next.style.suppressLegacyGlass, undefined);
  assert.equal(
    choose(choose(n, "liquidGlass"), "blur", "liquidGlass").style
      .suppressLegacyGlass,
    undefined,
  );
});

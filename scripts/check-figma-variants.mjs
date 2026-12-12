// Invoked by check-design-import.mjs sds after verifying the pinned source digest.
import assert from "node:assert/strict";
import { tsImport } from "tsx/esm/api";

const submit = "fig-197-19730",
  newsletter = "fig-197-19743";
const button = (page, name) =>
  page
    .getByRole("button", { name, exact: true })
    .filter({ visible: true })
    .last();
const field = (page, name) =>
  page.getByLabel(name, { exact: true }).filter({ visible: true }).last();
const layer = (page, id) =>
  page.locator('[data-design-id="' + id + '"]').first();
const sourceId = ({ sessionID, localID }) => "fig-" + sessionID + "-" + localID;

export async function checkFigmaVariantImport(bytes, doc) {
  const { readFigmaCanvas } = await tsImport(
    "../src/infrastructure/design-import/figma-kiwi.ts",
    import.meta.url,
  );
  const { openDesignArchive } = await tsImport(
    "../src/infrastructure/design-import/archive.ts",
    import.meta.url,
  );
  const source = readFigmaCanvas(openDesignArchive(bytes).read("canvas.fig"))
    .message.nodeChanges;
  const interactions = source.filter((n) => n.prototypeInteractions?.length);
  const all = doc.pages.flatMap((p) => p.nodes ?? doc.nodes);
  const templates = Object.values(doc.libraries).flatMap((l) =>
    l.components.flatMap((c) => c.variants.flatMap((v) => v.nodes)),
  );
  const lookup = new Map([...templates, ...all].map((n) => [n.id, n]));
  const counts = {
    source: interactions.length,
    hover: 0,
    click: 0,
    symbols: 0,
    instances: 0,
    targetMatches: 0,
  };
  for (const n of interactions) {
    assert.equal(n.prototypeInteractions.length, 1);
    const [rule] = n.prototypeInteractions;
    assert.equal(rule.actions.length, 1);
    const [action] = rule.actions;
    assert.equal(action.navigationType, "SWAP_STATE");
    const change = lookup.get(sourceId(n.guid)).interaction.variantChange;
    assert.equal(
      change.trigger,
      { ON_HOVER: "hover", ON_CLICK: "click" }[rule.event.interactionType],
    );
    assert.equal(
      change.from.variantId,
      sourceId(n.symbolData?.symbolID ?? n.guid),
    );
    assert.equal(change.to.variantId, sourceId(action.transitionNodeID));
    counts[change.trigger]++;
    counts[n.type === "INSTANCE" ? "instances" : "symbols"]++;
    counts.targetMatches++;
  }
  assert.deepEqual(counts, {
    source: 227,
    hover: 216,
    click: 11,
    symbols: 119,
    instances: 108,
    targetMatches: 227,
  });
  const occurrences = all.filter((n) => n.interaction?.variantChange);
  for (const node of [...occurrences, ...templates]) {
    const change = node.interaction?.variantChange;
    if (!change) continue;
    for (const ref of [change.from, change.to])
      assert.ok(
        doc.libraries[ref.libraryId]?.components
          .find((c) => c.id === ref.componentId)
          ?.variants.some((v) => v.id === ref.variantId),
        node.id,
      );
  }
  const animated = doc.importReport.issues.filter((i) =>
    i.detail.includes("动效按即时切换显示"),
  );
  assert.equal(animated.length, 11);
  assert.equal(
    doc.importReport.issues.filter((i) => i.detail.includes("原型交互未迁移"))
      .length,
    0,
  );
  const affectedPages = doc.pages.filter((p) =>
    (p.nodes ?? doc.nodes).some((n) => n.interaction?.variantChange),
  ).length;
  assert.deepEqual([occurrences.length, affectedPages], [499, 13]);
  return {
    ...counts,
    affectedPages,
    pageOccurrences: occurrences.length,
    animationFallbacks: animated.length,
  };
}
async function readState(loc, expected) {
  await loc.waitFor();
  const state = await loc.evaluate((n) => {
    const style = getComputedStyle(n);
    const c = document.createElement("canvas").getContext("2d");
    c.fillStyle = style.backgroundColor;
    c.fillRect(0, 0, 1, 1);
    return {
      variant: n.dataset.formaVariant,
      fill: [...c.getImageData(0, 0, 1, 1).data],
      width: n.offsetWidth,
      height: n.offsetHeight,
      text: n.innerText,
      childX: n.firstElementChild?.offsetLeft,
    };
  });
  assert.equal(state.variant, expected);
  return state;
}
async function hoverSubmit(page) {
  const el = layer(page, submit);
  await page.mouse.move(1, 1);
  const start = await readState(el, "fig-9762-427");
  await el.hover();
  const hover = await readState(el, "fig-9762-431");
  assert.deepEqual(start.fill, [44, 44, 44, 255]);
  assert.deepEqual(hover.fill, [30, 30, 30, 255]);
  assert.deepEqual(
    [hover.width, hover.height, hover.text],
    [77, 40, start.text],
  );
  await page.mouse.move(1, 1);
  const leave = await readState(el, start.variant);
  assert.deepEqual(leave, start);
  return { start, hover, leave };
}
async function toggleSwitch(page, id) {
  const el = layer(page, id);
  await page.mouse.move(1, 1);
  const checked = await readState(el, "fig-9762-1702");
  await el.click();
  const unchecked = await readState(el, "fig-9762-1742");
  assert.notDeepEqual(checked.fill, unchecked.fill);
  await page.mouse.move(1, 1);
  await el.hover();
  const hovered = await readState(el, "fig-9762-1746");
  await el.click();
  const restored = await readState(el, checked.variant);
  assert.deepEqual(restored, checked);
  assert.deepEqual(
    [checked.childX, unchecked.childX, hovered.childX, restored.childX],
    [16, 4, 3, 16],
  );
  return { checked, unchecked, hovered, restored };
}
export async function exerciseFigmaStates(page, row, documentFile) {
  await button(page, "Forms").click();
  const search = field(page, "搜索图层");
  await search.fill("Button");
  await page.locator('[data-layer-id="' + submit + '"] .layer-main').click();
  await button(page, "原型").click();
  const trigger = field(page, "组件状态触发方式");
  assert.equal(await trigger.inputValue(), "hover");
  const destination = field(page, "目标组件状态");
  assert.equal(await destination.inputValue(), "fig-9762-431");
  await destination.selectOption("fig-9762-435");
  assert.equal(await destination.inputValue(), "fig-9762-435");
  await button(page, "撤销").click();
  assert.equal(await destination.inputValue(), "fig-9762-431");
  row.phases.push("edit-state-target-and-undo");
  await trigger.selectOption("click");
  assert.equal(await trigger.inputValue(), "click");
  await button(page, "预览").click();
  const item = layer(page, submit);
  await item.hover();
  await readState(item, "fig-9762-427");
  await item.click();
  await readState(item, "fig-9762-431");
  await button(page, "关闭预览").click();
  await button(page, "撤销").click();
  assert.equal(await trigger.inputValue(), "hover");
  row.phases.push("edit-state-trigger-click-and-undo");
  await button(page, "预览").click();
  row.submitPreview = await hoverSubmit(page);
  await button(page, "关闭预览").click();
  row.phases.push("hover-and-leave");
  await search.fill("");
  // Use one of the source's empty separator pages so adding the internal
  // switch does not change the dimensions of an existing auto-layout form.
  await button(page, "---").click();
  await button(page, "资源").click();
  await field(page, "搜索组件").fill("Switch/Checked/dark");
  await button(page, "查看 Switch/Checked/dark").click();
  await button(page, "插入组件").click();
  await button(page, "图层").click();
  const edited = await documentFile(page);
  const inserted = edited.nodes.find(
    (n) => n.instance?.variantId === "fig-9762-1702",
  );
  assert.ok(inserted, "inserted switch");
  assert.equal(inserted.parentId, null);
  row.switchId = inserted.id;
  assert.equal(inserted.interaction.variantChange.trigger, "click");
  assert.equal(
    edited.pages
      .flatMap((p) => p.nodes ?? edited.nodes)
      .find((n) => n.id === submit).interaction.variantChange.trigger,
    "hover",
  );
  // Exporting JSON does not wait for the independent workspace autosave.
  // Playwright's reload can bypass the browser's unsaved changes prompt.
  const saving = await page
    .locator('.save-state:visible [aria-label="保存中"]')
    .count();
  await page
    .locator(".save-state:visible svg")
    .first()
    .waitFor({ timeout: 60000 });
  row.saveBeforeReload = {
    revision: edited.revision,
    wasPending: Boolean(saving),
  };
  await page.reload();
  assert.deepEqual(await documentFile(page), edited);
  await field(page, "搜索图层").fill("Switch/Checked/dark");
  await page
    .locator('[data-layer-id="' + inserted.id + '"] .layer-main')
    .click();
  await button(page, "预览").click();
  row.switchPreview = await toggleSwitch(page, inserted.id);
  await button(page, "关闭预览").click();
  row.phases.push("insert-switch-reload-click-hover-click");
  return edited;
}
export function verifyFigmaStateFiles(files, doc, row) {
  const matches = [];
  const read = (name) => new TextDecoder().decode(files[name]);
  for (const [index, page] of doc.pages.entries()) {
    const prefix = "src/Page" + (index + 1);
    const serialized = files[prefix + ".nodes.json"]
      ? read(prefix + ".nodes.json")
      : read(prefix + ".tsx").match(
          /const nodes: RuntimeNode\[\] = ([\s\S]+?);\nconst pageStyle = /,
        )?.[1];
    const nodes = new Map();
    const visit = (n) => {
      nodes.set(n.id, n);
      n.children.forEach(visit);
    };
    JSON.parse(serialized).forEach(visit);
    for (const n of page.nodes ?? doc.nodes) {
      const edge = n.interaction?.variantChange;
      if (!edge) continue;
      const states = nodes.get(n.id)?.variantStates;
      assert.ok(states?.length, n.id);
      const first = states[0];
      assert.equal(first.id, edge.from.variantId);
      assert.equal(first.trigger, edge.trigger);
      assert.equal(states[first.next].id, edge.to.variantId);
      matches.push(states[first.next].patch);
    }
  }
  assert.equal(matches.length, row.variantChanges.pageOccurrences + 1);
  row.variantChanges.projectMatches = matches.length;
  row.variantChanges.visualPatches = matches.filter(
    (p) => Object.keys(p).length,
  ).length;
}

export async function verifyFigmaStateProject(page, row) {
  const show = (id) => page.goto(new URL("#screen=" + id, page.url()).href);
  await show(newsletter);
  row.submitProject = await hoverSubmit(page);
  assert.deepEqual(row.submitProject, row.submitPreview);
  await show(row.switchId);
  row.switchProject = await toggleSwitch(page, row.switchId);
  assert.deepEqual(row.switchProject, row.switchPreview);
  row.phases.push("react-variant-states-match-preview");
}

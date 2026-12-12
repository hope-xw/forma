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
  const outlined = source.filter((n) =>
    [
      "fig-565-15434",
      "fig-622-21313",
      "fig-9762-1147",
      "fig-9762-1159",
    ].includes(sourceId(n.guid)),
  );
  assert.equal(outlined.length, 4);
  for (const n of outlined) {
    assert.equal(
      lookup.get(sourceId(n.guid)).variableBindings?.color,
      sourceId(n.strokePaints[0].colorVar.value.alias.guid),
    );
  }
  const crossAxis = new Map();
  for (const n of source) {
    const e = n.variableConsumptionMap?.entries?.find(
      (v) => v.variableField === "STACK_COUNTER_SPACING",
    );
    if (e)
      crossAxis.set(
        sourceId(n.guid),
        sourceId(e.variableData.value.alias.guid),
      );
  }
  assert.equal(crossAxis.size, 13);
  for (const [id, variable] of crossAxis) {
    const matches = [...templates, ...all].filter((n) => n.id === id);
    assert.ok(matches.length, id);
    for (const node of matches)
      assert.equal(node.variableBindings?.rowGap, variable, id);
  }
  const counts = {
    source: interactions.length,
    hover: 0,
    click: 0,
    symbols: 0,
    instances: 0,
    targetMatches: 0,
    springs: 0,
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
    if (action.transitionType === "SMART_ANIMATE") {
      assert.equal(action.easingType, "SPRING_PRESET_ONE");
      assert.deepEqual([...action.easingFunction], [1, 10800, 120, 0]);
      assert.deepEqual(change.motion, {
        easing: "spring-preset-one",
        durationMs: action.transitionDuration * 1000,
      });
      counts.springs++;
    } else assert.equal(change.motion, undefined);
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
    springs: 11,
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
  assert.equal(animated.length, 0);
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
    wrappedSpacingBindings: crossAxis.size,
    strokeInkBindings: outlined.length,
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
async function sampleMotion(el, action) {
  await el.evaluate((n) => {
    window.motionSamples = [];
    n.addEventListener(
      "click",
      () => {
        const start = performance.now();
        const measure = () => {
          const r = n.getBoundingClientRect(),
            thumb = n.firstElementChild.getBoundingClientRect();
          const active = n.getAnimations({ subtree: true });
          const elapsed = performance.now() - start;
          window.motionSamples.push({
            ms: Math.round(elapsed),
            variant: n.dataset.formaVariant,
            x:
              Math.round(
                (100 * (thumb.left - r.left) * n.offsetWidth) / r.width,
              ) / 100,
            fill: getComputedStyle(n).backgroundColor,
            animations: active.length,
            duration: active[0]?.effect.getTiming().duration,
          });
          if (elapsed < 195) requestAnimationFrame(measure);
        };
        measure();
      },
      { capture: true, once: true },
    );
  });
  await action();
  return el.evaluate(async () => {
    for (let i = 0; i < 90 && (window.motionSamples.at(-1)?.ms ?? 0) < 195; i++)
      await new Promise((r) => requestAnimationFrame(r));
    return window.motionSamples;
  });
}
async function toggleSwitch(page, id, evidence) {
  const el = layer(page, id);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.mouse.move(1, 1);
  const checked = await readState(el, "fig-9762-1702");
  const frames = await sampleMotion(el, () => el.click());
  evidence.frames = frames;
  const middle = frames.filter((r) => r.animations > 0);
  assert.ok(middle.length > 0, JSON.stringify(frames));
  assert.ok(middle.some((f) => Math.abs(f.duration - 124.04) < 0.1));
  assert.equal(frames.at(-1).animations, 0);
  assert.ok(
    middle.some(
      (f) =>
        Math.abs(f.x - frames[0].x) > 0.05 &&
        Math.abs(f.x - frames.at(-1).x) > 0.05,
    ),
    JSON.stringify(frames),
  );
  const unchecked = await readState(el, "fig-9762-1742");
  assert.notDeepEqual(checked.fill, unchecked.fill);
  await page.mouse.move(1, 1);
  await el.hover();
  const hovered = await readState(el, "fig-9762-1746");
  evidence.reverse = await sampleMotion(el, () => el.click());
  assert.ok(evidence.reverse.some((f) => f.animations));
  const restored = await readState(el, checked.variant);
  assert.deepEqual(restored, checked);
  assert.deepEqual(
    [checked.childX, unchecked.childX, hovered.childX, restored.childX],
    [16, 4, 3, 16],
  );
  await page.mouse.move(1, 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await el.press("Enter");
  assert.deepEqual(await readState(el, unchecked.variant), unchecked);
  assert.equal(
    await el.evaluate((n) => n.getAnimations({ subtree: true }).length),
    0,
  );
  await el.press("Space");
  assert.deepEqual(await readState(el, checked.variant), checked);
  evidence.keyboardReduced = true;
  await page.emulateMedia({ reducedMotion: "no-preference" });
  return { checked, unchecked, hovered, restored };
}

const wrappedCards = "fig-280-17899";
const spacingVariable = "fig-107-11150";
const resizeGrip = "fig-565-15434";
async function gripColor(node, expected) {
  const value = await node
    .locator("svg path")
    .first()
    .evaluate((el) => {
      // The runtime can serialize the same color as rgba() or color(srgb ...).
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.fillStyle = getComputedStyle(el).fill;
      ctx.fillRect(0, 0, 1, 1);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    });
  assert.deepEqual(value, expected);
  return value;
}
async function exerciseGrip(page, row) {
  await button(page, "Inputs").click();
  const search = field(page, "搜索图层");
  await search.fill("Drag");
  await page
    .locator('[data-layer-id="' + resizeGrip + '"] .layer-main')
    .click();
  await page.locator(".editor-canvas").focus();
  await page.keyboard.press("Shift+2");
  const grip = page.locator('[data-node-id="' + resizeGrip + '"]').first();
  const result = (row.grip = {
    before: await gripColor(grip, [179, 179, 179, 255]),
  });
  await page
    .locator('select[aria-label="模式 Color"]')
    .filter({ has: page.locator('option[value="fig-3919-22"]') })
    .selectOption({ label: "SDS Dark" });
  // Icon/Default/Tertiary resolves to White/400 in SDS Dark.
  result.edited = await gripColor(grip, [255, 255, 255, 102]);
  await button(page, "预览").click();
  result.preview = await gripColor(layer(page, resizeGrip), result.edited);
  await button(page, "关闭预览").click();
  await search.fill("");
  row.phases.push("vector-stroke-mode");
}
async function measureGaps(cards, expected) {
  const result = await cards.evaluate((el) => {
    const style = getComputedStyle(el);
    const [a, b, , d] = el.children;
    return {
      horizontal: b.offsetLeft - a.offsetLeft - a.offsetWidth,
      vertical: d.offsetTop - a.offsetTop - a.offsetHeight,
      columnGap: style.columnGap,
      rowGap: style.rowGap,
    };
  });
  assert.deepEqual(result, {
    horizontal: expected,
    vertical: expected,
    columnGap: expected + "px",
    rowGap: expected + "px",
  });
  return result;
}

async function exerciseWrapSpacing(page, row) {
  await button(page, "Composition guide").click();
  const search = field(page, "搜索图层");
  await search.fill("Cards");
  await page
    .locator('[data-layer-id="' + wrappedCards + '"] .layer-main')
    .click();
  await page.locator(".editor-canvas").focus();
  await page.keyboard.press("Shift+2");
  const cards = page.locator('[data-node-id="' + wrappedCards + '"]').first();
  const result = (row.wrapSpacing = { before: await measureGaps(cards, 64) });
  for (const prop of ["gap", "rowGap"]) {
    const binding = field(page, "绑定变量 " + prop);
    assert.ok(
      (await binding.getAttribute("data-tip"))?.startsWith("Space/1600 ·"),
    );
  }
  await button(page, "变量与样式").click();
  const dialog = page.getByRole("dialog", { name: "变量与样式", exact: true });
  // The source contains a second collection named Size with only one variable.
  await dialog.getByRole("button", { name: "Size 51", exact: true }).click();
  await dialog.getByLabel("搜索变量或样式").fill("Space/1600");
  const spacing = dialog.locator(
    'input[type="number"][aria-label^="Space/1600 "]',
  );
  assert.equal(await spacing.inputValue(), "64");
  await spacing.fill("48");
  await spacing.press("Enter");
  await button(page, "关闭变量与样式").click();
  result.edited = await measureGaps(cards, 48);
  await button(page, "预览").click();
  result.preview = await measureGaps(layer(page, wrappedCards), 48);
  await button(page, "关闭预览").click();
  await search.fill("");
  row.phases.push("variable-driven-wrap-spacing");
}

export async function exerciseFigmaStates(page, row, documentFile) {
  await exerciseWrapSpacing(page, row);
  await exerciseGrip(page, row);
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
  assert.deepEqual(
    Object.values(edited.designSystem.variables[spacingVariable].values),
    [48],
  );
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
  row.switchPreview = await toggleSwitch(
    page,
    inserted.id,
    (row.previewMotion = {}),
  );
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
    const visit = (n, screen) => {
      nodes.set(n.id, n);
      if (n.id === wrappedCards) row.wrapSpacing.screen = screen;
      if (n.id === resizeGrip) row.grip.screen = screen;
      n.children.forEach((child) => visit(child, screen));
    };
    JSON.parse(serialized).forEach((root) => visit(root, root.id));
    for (const n of page.nodes ?? doc.nodes) {
      const edge = n.interaction?.variantChange;
      if (!edge) continue;
      const states = nodes.get(n.id)?.variantStates;
      assert.ok(states?.length, n.id);
      const first = states[0];
      assert.equal(first.id, edge.from.variantId);
      assert.equal(first.trigger, edge.trigger);
      assert.deepEqual(first.motion, edge.motion);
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
  assert.ok(row.grip.screen && row.wrapSpacing.screen);
  await show(row.grip.screen);
  row.grip.project = await gripColor(layer(page, resizeGrip), row.grip.edited);
  await show(row.wrapSpacing.screen);
  const cards = layer(page, wrappedCards);
  row.wrapSpacing.project = await measureGaps(cards, 48);
  await cards.evaluate((el) => {
    el.style.setProperty("--sds-size-space-1600", "40");
  });
  row.wrapSpacing.projectVariableOverride = await measureGaps(cards, 40);
  await show(newsletter);
  row.submitProject = await hoverSubmit(page);
  assert.deepEqual(row.submitProject, row.submitPreview);
  await show(row.switchId);
  row.switchProject = await toggleSwitch(
    page,
    row.switchId,
    (row.projectMotion = {}),
  );
  assert.deepEqual(row.switchProject, row.switchPreview);
  row.phases.push("react-variant-states-match-preview");
}

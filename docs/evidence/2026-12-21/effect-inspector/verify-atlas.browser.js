// Replay with the standard Forma browser or packaged Mac workflow runner.
// Use a fresh test profile. Only the bundled Field Atlas example is edited.
async (page, { downloadDesignCopy } = {}) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const { unzipSync, strFromU8 } = await import("fflate");
  const { createHash } = await import("node:crypto");
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(22000);
  await page.setViewportSize({ width: 1438, height: 920 });
  const home = page.getByRole("tab", { name: "返回工作台", exact: true });
  await home.click();
  await page
    .locator(".wh-samples")
    .getByRole("link", { name: /移动设计研究室/ })
    .click();
  const app = page.locator(".app:visible");
  const button = (name, parent = app) =>
    parent.getByRole("button", { name, exact: true });
  const click = async (name, parent) => button(name, parent).click();
  const panel = app.locator(".right-panel");
  const section = panel.locator(".effect-inspector");
  const row = section.locator(".effect-name");
  const popup = page.locator(".effect-popup:visible");
  const close = async () => {
    await click("关闭效果设置", popup);
    await popup.waitFor({ state: "hidden" });
  };
  const field = (name) => popup.getByLabel(name, { exact: true });
  const id = "atlas-tablet-root";
  const root = app.locator('.selected[data-node-id="atlas-tablet-root"]');
  const plate = root.locator("[data-liquid-glass]").first();
  const waitSaved = () =>
    app
      .getByTitle(/^已保存到(此浏览器|本机)$/)
      .first()
      .waitFor({ state: "attached" });
  await root.waitFor();
  if ((await app.getAttribute("data-theme")) !== "light")
    await click("切换浅色主题");
  await page.evaluate(() => document.fonts.ready);
  const tabs = page.locator('.workspace-tabbar [role="tab"]');
  const tabBefore = await tabs.count();
  assert.equal(await app.locator(".file-page").count(), 4);
  assert.match(
    await app.locator(".file-page.current").innerText(),
    /04 Field Atlas/,
  );
  assert.equal(await row.count(), 0);
  const heights = [(await section.boundingBox()).height];
  await click("添加效果", section);
  const items = page
    .getByRole("menu", { name: "效果类型" })
    .getByRole("menuitem");
  const types = await items.allTextContents();
  assert.deepEqual(types, [
    "内阴影",
    "投影",
    "图层模糊",
    "背景模糊",
    "液态玻璃",
  ]);
  await page.getByRole("menuitem", { name: "液态玻璃", exact: true }).click();
  await popup.waitFor();
  assert.deepEqual(await row.allTextContents(), ["液态玻璃"]);
  await plate.waitFor({ state: "attached" });
  await click("清透", popup);
  const target = field("液态玻璃折射");
  await target.fill("56");
  await target.press("Enter");
  assert.equal(await target.inputValue(), "56");
  heights.push((await section.boundingBox()).height);
  await close();
  await click("隐藏液态玻璃", section);
  await plate.waitFor({ state: "detached" });
  await click("显示液态玻璃", section);
  await click("编辑液态玻璃", section);
  assert.equal(await target.inputValue(), "56");
  await click("切换效果类型", popup);
  await page
    .getByRole("menuitemradio", { name: "背景模糊", exact: true })
    .click();
  await field("背景模糊").waitFor();
  assert.deepEqual(await row.allTextContents(), ["背景模糊"]);
  await close();
  await click("撤销");
  await button("编辑液态玻璃", section).waitFor();
  assert.deepEqual(await row.allTextContents(), ["液态玻璃"]);
  await click("编辑液态玻璃", section);
  assert.equal(await target.inputValue(), "56");
  await close();
  heights.push((await section.boundingBox()).height);
  await waitSaved();
  const [saved] = await Promise.all([
    page.waitForEvent("download"),
    downloadDesignCopy ? downloadDesignCopy() : click("设计文件"),
  ]);
  const data = await readFile(await saved.path());
  const readJSON = (zip, file) => JSON.parse(strFromU8(unzipSync(zip)[file]));
  const doc = readJSON(data, "document.json");
  const nodes = (d) =>
    d.format === "forma/design-parts"
      ? d.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
      : [...(d.nodes ?? []), ...(d.pages ?? []).flatMap((p) => p.nodes ?? [])];
  const sample = (d) => nodes(d).find((n) => n.id === id);
  const layer = sample(doc);
  assert.equal(layer.name, "iPad · 雾岭路线规划");
  const style = layer.style;
  const glass = {
    visible: true,
    transmission: 83,
    refraction: 56,
    highlight: 84,
  };
  assert.deepEqual(style.liquidGlass, glass);
  assert.deepEqual([style.width, style.height, style.radius], [1180, 820, 24]);
  assert.equal(layer.variableBindings.fill, "atlas-paper");
  await saved.saveAs("output/playwright/field-atlas-glass.forma");
  await click("移除液态玻璃", section);
  await button("编辑液态玻璃", section).waitFor({ state: "hidden" });
  assert.equal(await row.count(), 0);
  await waitSaved();
  await app.getByLabel("文件菜单", { exact: true }).click();
  const [open] = await Promise.all([
    page.waitForEvent("filechooser"),
    click("打开设计文件…"),
  ]);
  await open.setFiles({
    name: "Atlas-effects.forma",
    mimeType: "application/vnd.forma.design+zip",
    buffer: data,
  });
  await tabs.nth(tabBefore).waitFor({ state: "attached" });
  await app
    .getByRole("button", { name: /04 Field Atlas/ })
    .first()
    .click();
  await click("选择图层 iPad · 雾岭路线规划");
  await root.waitFor();
  await click("编辑液态玻璃", section);
  assert.equal(await target.inputValue(), "56");
  assert.equal(await field("液态玻璃透光").inputValue(), "83");
  await close();
  const tabAfter = await tabs.count();
  assert.equal(tabAfter, tabBefore + 1);
  await waitSaved();
  await click("预览");
  const preview = page.locator('[data-design-id="atlas-tablet-root"]');
  await preview
    .locator("[data-liquid-glass]")
    .first()
    .waitFor({ state: "attached" });
  await page.locator('[data-design-id="atlas-tablet-open"]').click();
  await page.locator('[data-design-id="atlas-note-back"]').click();
  await preview.waitFor();
  await click("关闭预览", page);
  const [exported] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    click("导出 React 项目"),
  ]);
  const project = await readFile(await exported.path());
  const layerOut = sample(readJSON(project, "design.forma.json"));
  assert.deepEqual(layerOut.style.liquidGlass, glass);
  assert.equal(layerOut.style.radius, 24);
  assert.equal(layerOut.variableBindings.fill, "atlas-paper");
  await exported.saveAs("output/playwright/atlas-check.zip");
  assert.deepEqual(errors, []);
  return {
    layer: layer.name,
    designSha256: createHash("sha256").update(data).digest("hex"),
    page: 4,
    types,
    heights,
    restoredAfterUndo: true,
    tabBefore,
    tabAfter,
    originalRemoved: true,
    reopenedCopy: true,
    previewHasMaterial: true,
    previewRoundtrip: true,
    glass,
    radius: style.radius,
    projectPreservesMaterial: true,
    projectSha256: createHash("sha256").update(project).digest("hex"),
    errors,
  };
};

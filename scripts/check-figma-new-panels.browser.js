async (page) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const { createRequire } = await import("node:module");
  const { resolve } = await import("node:path");
  const { unzipSync } = createRequire(
    resolve(process.env.FORMA_REPO_ROOT ?? process.cwd(), "package.json"),
  )("fflate");
  const label = (name) => page.getByLabel(name, { exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const canvas = page.locator(".editor-canvas");
  const saved = () => page.getByTitle(/^已保存到(此浏览器|本机)$/).waitFor();

  await saved();

  // 1. 04.01 Collapsible Frame Presets (手机 open, 智能手表/打印纸张/社交媒体 present)
  await canvas.focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("f");
  await page.getByText("画板预设", { exact: true }).waitFor();
  const presetSummaries = await page
    .locator(".preset-category > summary")
    .allInnerTexts();
  assert.ok(presetSummaries.some((s) => s.includes("手机")));
  assert.ok(presetSummaries.some((s) => s.includes("智能手表")));
  assert.ok(presetSummaries.some((s) => s.includes("打印纸张")));
  assert.ok(presetSummaries.some((s) => s.includes("社交媒体")));
  await page.keyboard.press("v");

  // 2. 03.08 Canvas Section (Shift+S -> Enter) + Ready for dev badge
  await canvas.focus();
  await page.keyboard.press("Shift+S");
  await page.keyboard.press("Enter");
  const sectionNode = page
    .locator('.design-node[data-node-type="section"]')
    .first();
  await sectionNode.waitFor();
  const sectionId = await sectionNode.getAttribute("data-node-id");
  await page
    .locator(`.section-title-pill[data-section-label-id="${sectionId}"]`)
    .waitFor();

  await canvas.focus();
  await page.keyboard.press("Shift+D");
  await button("Ready for dev").click();
  await button("添加开发标注").click();
  await label("标注内容").fill("检查分区间距");
  await button("保存标注").click();
  await page
    .locator(".fp-annotation-text")
    .filter({ hasText: "检查分区间距" })
    .waitFor();
  await button("退出开发模式").click();
  await page
    .locator(".section-title-pill")
    .getByText("Ready for dev")
    .waitFor();

  // 3. 03.10 Slice (S -> Enter) + 04.21 Batch Export (Shift+Meta/Ctrl+E)
  await canvas.focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("s");
  await page.keyboard.press("Enter");
  const sliceNode = page
    .locator('.design-node[data-node-type="slice"]')
    .first();
  await sliceNode.waitFor();
  await sliceNode.locator(".slice-badge-pill").waitFor();
  await label("导出格式").selectOption("svg");
  await button("添加导出配置").click();
  await label("导出格式 2").selectOption("png");
  await label("导出倍率 2").selectOption("2");
  await label("导出后缀 2").fill("-retina");
  await label("导出后缀 2").press("Enter");
  await button("切换导出预览").click();
  await page.locator(".fp-export-preview-stage img").waitFor();
  await canvas.focus();
  await page.keyboard.press(
    process.platform === "darwin" ? "Shift+Meta+e" : "Shift+Control+e",
  );
  const batchDialog = page.getByRole("dialog", { name: /批量导出/ });
  await batchDialog.waitFor();
  assert.ok((await batchDialog.innerText()).includes("切片"));
  const [batch] = await Promise.all([
    page.waitForEvent("download"),
    batchDialog.getByRole("button", { name: /导出 ZIP/ }).click(),
  ]);
  await batchDialog.waitFor({ state: "hidden" });
  const files = unzipSync(await readFile(await batch.path()));
  const names = Object.keys(files);
  assert.ok(
    names.some((name) => name.endsWith(".svg") && files[name].length > 0),
    names.join(", "),
  );
  assert.ok(
    names.some(
      (name) => name.endsWith("-retina.png") && files[name].length > 0,
    ),
    names.join(", "),
  );

  // 4. Select first frame -> 04.20 Layout Guides + 03.09 Scale Tool K + 04.09 Contrast Checker
  const frame = page.locator('.design-node[data-node-type="frame"]').first();
  const frameId = await frame.getAttribute("data-node-id");
  await page.locator(`[data-layer-id="${frameId}"] .layer-main`).click();
  const boxBefore = await frame.boundingBox();
  assert.ok(boxBefore && boxBefore.width > 10);

  // Add Layout Guide
  await page.getByRole("button", { name: "添加布局参考网格" }).click();
  const guides = frame.locator(".layout-guides-overlay");
  await guides.waitFor();
  for (const kind of ["rows", "grid", "columns"]) {
    await label("参考网格 1 类型").selectOption(kind);
    assert.equal(await label("参考网格 1 类型").inputValue(), kind);
    await guides.waitFor();
  }
  await label("列数").fill("7");
  await label("列数").press("Enter");
  await button("隐藏参考网格").click();
  await guides.waitFor({ state: "hidden" });
  await button("撤销").click();
  await guides.waitFor();
  assert.equal(await label("列数").inputValue(), "7");

  // 04.09 Color Picker WCAG contrast checker
  await button("编辑填充颜色").click();
  await page
    .getByText(/AA|AAA|未通过/)
    .first()
    .waitFor();
  await button("关闭颜色选择器").click();

  // 03.09 Scale Tool K (2x proportional scale -> undo restores)
  await canvas.focus();
  await page.keyboard.press("k");
  await page.getByRole("button", { name: "2×", exact: true }).click();
  await page.getByRole("button", { name: /应用等比缩放/ }).click();
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
  const boxAfterScale = await frame.boundingBox();
  assert.ok(
    boxAfterScale && Math.abs(boxAfterScale.width / boxBefore.width - 2) < 0.15,
    `Expected ~2x width, got ${boxBefore.width} -> ${boxAfterScale?.width}`,
  );
  await button("撤销").click();
  await page.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      ),
  );
  const boxAfterUndo = await frame.boundingBox();
  assert.ok(
    boxAfterUndo && Math.abs(boxAfterUndo.width - boxBefore.width) < 2,
    "Scale undo failed",
  );
  await page.keyboard.press("v");

  const box = await canvas.boundingBox();
  const pencils = page.locator('.design-node[data-node-type="vector"]');
  const count = await pencils.count();
  await canvas.focus();
  await page.keyboard.press("Shift+P");
  await page.mouse.move(box.x + 220, box.y + 180);
  await page.mouse.down();
  await page.mouse.move(box.x + 270, box.y + 224, { steps: 10 });
  await page.mouse.move(box.x + 330, box.y + 180, { steps: 10 });
  await page.mouse.up();
  await pencils.nth(count).waitFor({ state: "attached" });
  assert.equal(await pencils.count(), count + 1);
  await button("撤销").click();
  await pencils.nth(count).waitFor({ state: "detached" });
  assert.equal(await pencils.count(), count);
  await canvas.focus();
  await page.keyboard.press("v");
  await page.locator(`[data-layer-id="${frameId}"] .layer-main`).click();

  // 5. 03.11 View Options Menu (Outline Mode + Pixel Grid)
  await button("缩放与视图选项").click();
  await page.getByRole("menuitemcheckbox", { name: /轮廓线框视图/ }).click();
  await page.waitForFunction(() =>
    document
      .querySelector(".editor-canvas")
      ?.classList.contains("is-outline-mode"),
  );
  await page.getByRole("menuitemcheckbox", { name: /轮廓线框视图/ }).click();
  for (const name of [/像素网格/, /布局参考网格/, /显示画布评论/]) {
    const toggle = page.getByRole("menuitemcheckbox", { name });
    const checked = await toggle.getAttribute("aria-checked");
    await toggle.click();
    assert.notEqual(await toggle.getAttribute("aria-checked"), checked);
    await toggle.click();
    assert.equal(await toggle.getAttribute("aria-checked"), checked);
  }
  await page.keyboard.press("Escape");

  // 6. 04.22 Create a matching but intentionally unbound fill for lint.
  await canvas.focus();
  await page.keyboard.press("Escape");
  await page.keyboard.press("r");
  await page.keyboard.press("Enter");
  await button("资源").click();
  await button("规范").click();
  const accent = page
    .locator(".foundation-token-row")
    .filter({ has: page.getByText("accent", { exact: true }) });
  assert.equal(await accent.count(), 1, "expected exactly the accent token");
  await accent.click();
  await button("仅应用色值").click();
  await accent.click();
  await button("图层").click();
  await page
    .locator("header")
    .getByRole("button", { name: "设计规范校验", exact: true })
    .click();
  const lintDialog = page.getByRole("dialog", { name: /设计规范校验/ });
  await lintDialog.waitFor();
  const selection = lintDialog.getByRole("tab", { name: /当前选区/ });
  await selection.click();
  assert.equal(await selection.getAttribute("aria-selected"), "true");
  await lintDialog.getByRole("tab", { name: "当前页面" }).click();
  const issues = await lintDialog.locator(".fp-lint-item").count();
  assert.ok(issues > 0);
  await lintDialog
    .getByRole("button", { name: "一键修复", exact: true })
    .first()
    .click();
  assert.ok((await lintDialog.locator(".fp-lint-item").count()) < issues);
  await button("关闭设计规范校验").click();
  await lintDialog.waitFor({ state: "hidden" });

  // 7. 06.04 Canvas Comments (C tool -> click canvas -> pin appears)
  await canvas.focus();
  await page.keyboard.press("c");
  const stageBox = await canvas.boundingBox();
  assert.ok(stageBox);
  await page.mouse.click(stageBox.x + 220, stageBox.y + 180);
  const pin = page.locator(".fp-comment-pin").first();
  await pin.waitFor();
  await label("回复评论").fill("已经核对");
  await button("发送回复").click();
  await page.getByText("已经核对", { exact: true }).waitFor();
  await button("标记为已解决").click();
  await page.locator(".fp-comment-pin.is-resolved").waitFor();
  await button("关闭评论弹窗").click();
  await canvas.focus();
  await page.keyboard.press("v");

  // 8. 07.04 Dev Mode (Shift+D -> Box Model + CSS/Tailwind/React + Annotations)
  await page.locator(`[data-layer-id="${frameId}"] .layer-main`).click();
  await canvas.focus();
  await page.keyboard.press("Shift+D");
  await page.getByText("开发检查 (Dev Mode)", { exact: true }).waitFor();
  await page.getByRole("tab", { name: "Tailwind" }).click();
  await page.getByRole("tab", { name: "React TSX" }).click();
  await page.getByRole("button", { name: "rem", exact: true }).click();
  await button("退出开发模式").click();

  await saved();
  return {
    presetGroups: presetSummaries.length,
    section: true,
    sliceAndBatchExport: true,
    exportFiles: names,
    guideTypes: ["rows", "grid", "columns"],
    readyAndAnnotated: true,
    pencilUndo: true,
    commentResolved: true,
    pageIssues: issues,
    layoutGuides: true,
    wcagContrast: true,
    scaleTool2xUndo: true,
    outlineMode: true,
    designLint: true,
    comments: true,
    devMode: true,
  };
};

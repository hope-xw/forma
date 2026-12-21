async (page) => {
  const { strict: assert } = await import("node:assert");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const url = new URL(page.url());
  url.search =
    "?example=mobile-studio&edition=atlas&page=atlas&node=atlas-tablet-search";
  await page.setViewportSize({ width: 1265, height: 835 });
  await page.goto(url.href);
  await page
    .locator(".selected[data-node-id=atlas-tablet-search]")
    .first()
    .waitFor();
  const search = page.getByRole("combobox", { name: "搜索命令" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const item = (id) => page.locator('[id="cmd-' + id + '"]:visible');
  const shortcut = (process.platform === "darwin" ? "Meta" : "Control") + "+k";
  const start = async () => {
    await page.keyboard.press(shortcut);
    await search.waitFor();
  };
  const run = async (id, term = id) => {
    await start();
    await search.fill(term);
    await item(id).click();
  };
  const close = () => page.keyboard.press("Escape");
  const shot = (name) =>
    page.screenshot({ path: "output/playwright/menu-" + name + ".png" });
  await page.getByLabel("文件菜单", { exact: true }).click();
  await page.getByRole("button", { name: /^全部命令与工具/ }).click();
  await search.waitFor();
  const nav = page.locator(".command-sections");
  const sections = await nav.locator("button").allTextContents();
  assert.deepEqual(
    sections.filter((x) => x !== "窗口"),
    "全部 Forma 文件 编辑 视图 插入 图层 排列 资源 原型 交付 插件 帮助".split(
      " ",
    ),
  );
  const count = await page.locator("#command-results [role=option]").count();
  assert.ok(count > 150);
  await nav.getByText("文件", { exact: true }).click();
  assert.equal(await item("project.scene").count(), 1);
  await nav.getByText("交付", { exact: true }).click();
  assert.equal(await item("project.scene").count(), 1);
  for (const [query, ids] of Object.entries({
    回写: ["writeback"],
    预览: ["play", "playFlow"],
    插件: ["plugin.manage", "plugin.install"],
    组件库: ["libraries", "importLib"],
    React: ["project.scene", "project.all", "update", "writeback"],
  })) {
    await search.fill(query);
    for (const id of ids) await item(id).waitFor();
  }
  await shot("react");
  await close();
  await run("importLib", "组件库");
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("data-library-command") ===
      "importLib",
  );
  await button("关闭组件库管理").click();
  await run("annotation", "标注");
  await page.getByLabel("标注内容").waitFor();
  await page.getByLabel("标注内容").blur();
  await start();
  await search.fill("新建页面");
  assert.equal(await item("pageNew").isDisabled(), true);
  assert.match(await item("pageNew").innerText(), /开发检查/);
  await search.press("Enter");
  assert.equal(await search.isVisible(), true);
  await search.fill("开发检查");
  await item("inspect").click();
  await page.locator(".fp-dev-panel").waitFor({ state: "hidden" });
  await run("playFlow", "起点预览");
  await item("flow:atlas-tablet-root").click();
  await page.locator('[data-design-id="atlas-tablet-root"]').waitFor();
  await button("关闭预览").click();
  const pages = page.locator(".file-page");
  const before = await pages.count();
  await run("pageNew", "新建页面");
  await pages.nth(before).waitFor({ state: "attached" });
  await run("pageRename", "重命名页面");
  const name = page.getByLabel("页面名称", { exact: true });
  await name.fill("菜单回归页");
  await name.press("Enter");
  await pages.filter({ hasText: "菜单回归页" }).waitFor();
  await run("pageRemove", "删除页面");
  await pages.nth(before).waitFor({ state: "detached" });
  await run("undo", "撤销");
  await pages.filter({ hasText: "菜单回归页" }).waitFor();
  await page.setViewportSize({ width: 900, height: 490 });
  await start();
  await search.fill("复制样式");
  assert.equal(await item("copyStyle").isDisabled(), true);
  await search.press("Enter");
  assert.equal(await search.isVisible(), true);
  await search.fill("");
  await nav.getByText("插件", { exact: true }).click();
  await item("plugin.manage").scrollIntoViewIfNeeded();
  const box = await page.locator(".command-palette").boundingBox();
  assert.ok(
    box &&
      box.y >= 0 &&
      box.y + box.height <= 491 &&
      box.x >= 0 &&
      box.x + box.width <= 901,
  );
  await shot("plugins-short");
  await close();
  await page.getByLabel("文件菜单", { exact: true }).click();
  await button("插件…").click();
  await item("plugin.manage").click();
  await page.getByRole("dialog", { name: "管理插件" }).waitFor();
  await close();
  assert.deepEqual(errors, []);
  return { sections, count, before, errors };
};

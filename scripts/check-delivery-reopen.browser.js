// Replays an already-downloaded native deliverable. It does not invoke a model.
async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const { createRequire } = await import("node:module");
  const { unzipSync, strFromU8 } = createRequire(
    path.resolve(process.env.FORMA_REPO_ROOT, "package.json"),
  )("fflate");
  const src = path.resolve(
    process.env.FORMA_DELIVERY_DOCUMENT ||
      "output/playwright/agent-delivery-live/teahouse.forma",
  );
  const out = path.resolve(
    process.env.FORMA_DELIVERY_REOPEN_EVIDENCE ||
      "output/playwright/delivery-reopen",
  );
  await fs.mkdir(out, { recursive: true });
  const read = async (file) =>
    JSON.parse(strFromU8(unzipSync(await fs.readFile(file))["document.json"]));
  const original = await read(src);
  const roots = original.nodes.filter((n) => !n.parentId && n.type === "frame");
  const live = roots.some((n) => n.name.includes("茶单首页"));
  const titles = live
    ? ["茶单首页", "茶品详情", "确认订单", "下单成功"]
    : ["新春首页", "年货详情", "订单确认", "支付成功"];
  const boards = titles.map((t) => {
    const matches = roots.filter((n) => n.name.includes(t));
    assert.equal(matches.length, 1, t);
    return matches[0];
  });
  const [home] = boards;
  const edit = home.name + " · 人工复核";
  const button = (p, name) =>
    p
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  const menu = (p) => p.getByLabel("文件菜单", { exact: true }).last().click();
  async function open(p, file) {
    await menu(p);
    const [chooser] = await Promise.all([
      p.waitForEvent("filechooser"),
      button(p, "打开设计文件…").click(),
    ]);
    await chooser.setFiles(file);
    await p
      .locator('[data-layer-id="' + home.id + '"] .layer-main')
      .first()
      .waitFor({ state: "attached" });
  }
  async function save(p, file) {
    await menu(p);
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      button(p, "保存本地副本 (.forma)").click(),
    ]);
    if (file) await download.saveAs(file);
    return read(await download.path());
  }
  await open(page, src);
  const baseline = await save(page);
  await page
    .getByRole("textbox", { name: "搜索图层", exact: true })
    .fill(home.name);
  await page
    .locator('[data-layer-id="' + home.id + '"] .layer-main')
    .dblclick();
  const field = page.getByRole("textbox", { name: "重命名图层", exact: true });
  await field.fill(edit);
  await field.press("Enter");
  await button(page, "选择图层 " + edit).waitFor();
  const updatedPath = path.join(
    out,
    live ? "teahouse-edited.forma" : "holiday-edited.forma",
  );
  const expectedNodes = baseline.nodes.map((n) =>
    n.id === home.id ? { ...n, name: edit } : n,
  );
  const edited = await save(page, updatedPath);
  assert.deepEqual(
    edited.nodes,
    expectedNodes,
    "only the selected board name may change",
  );
  const context = await page
    .context()
    .browser()
    .newContext({ viewport: { width: 1460, height: 960 } });
  const reopened = await context.newPage();
  const errors = [];
  reopened.on("pageerror", (e) => errors.push(e.message));
  try {
    await reopened.goto(new URL("/?editor=1", page.url()).href);
    await reopened.locator(".editor-canvas").first().waitFor();
    await open(reopened, updatedPath);
    await button(reopened, "选择图层 " + edit).waitFor();
    const readback = await save(reopened);
    assert.deepEqual(
      readback.nodes,
      expectedNodes,
      "new browser context round-trips all stable IDs, interactions and editable layers",
    );
    const found = boards.map(
      (b) => readback.nodes.find((n) => n.id === b.id)?.name,
    );
    assert.deepEqual(found, [edit, ...boards.slice(1).map((b) => b.name)]);
    await button(reopened, "选择图层 " + edit).click();
    await button(reopened, "预览").click();
    const actions = ["查看茶品", "加入订单", "确认下单", "返回茶单"];
    const visited = [];
    for (const [i, b] of boards.entries()) {
      const screen = reopened.locator('[data-design-id="' + b.id + '"]').last();
      await screen.waitFor();
      visited.push(found[i]);
      if (live)
        await screen.getByText(actions[i], { exact: true }).last().click();
      else if (i < boards.length - 1)
        await screen.click({ position: { x: 12, y: 12 } });
    }
    if (live) {
      await reopened
        .locator('[data-design-id="' + home.id + '"]')
        .last()
        .waitFor();
      visited.push(edit);
    }
    await button(reopened, "关闭预览").click();
    await reopened.screenshot({ path: path.join(out, "reopened.png") });
    assert.deepEqual(errors, []);
    const result = {
      source: path.basename(src),
      sourceKind: live ? "teahouse" : "holiday",
      before: home.name,
      after: edit,
      boardIds: boards.map((b) => b.id),
      totalNodes: expectedNodes.length,
      updatedIds: [home.id],
      freshBrowserContext: true,
      verifiedNavigation: visited,
      pageErrors: errors,
    };
    await fs.writeFile(
      path.join(out, "result.json"),
      JSON.stringify(result, null, 2) + "\n",
    );
    return result;
  } finally {
    await context.close();
  }
};

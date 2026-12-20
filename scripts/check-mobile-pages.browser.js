async (page) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const { unzipSync, strFromU8 } = await import("fflate");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const canvas = page.locator(".editor-canvas");
  const selected = canvas.locator(".design-node.selected");
  const save = () =>
    page.getByTitle("已保存到此浏览器", { exact: true }).waitFor();
  const blank = async () => {
    const old = page.url();
    await page.getByTitle("新建空白文件", { exact: true }).click();
    await page.waitForURL((u) => u.href !== old && u.searchParams.has("file"));
    await canvas.waitFor();
    await button("资源").click();
    await button("页面").waitFor();
  };
  const download = async (name, path) => {
    await label("文件菜单").click();
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      button(name).click(),
    ]);
    await dl.saveAs("output/playwright/" + path);
    return unzipSync(await readFile(await dl.path()));
  };
  await page.setViewportSize({ width: 1280, height: 650 });
  await blank();
  await label("组件分类").selectOption("iPadOS 平板");
  await button("查看 平板状态栏 Status Bar").waitFor();
  assert.equal(await button("查看 数字键盘 Number Pad").count(), 0);
  await label("搜索组件").fill("iPad 检查器");
  assert.equal(await page.locator(".component-card").count(), 1);
  await label("组件分类").selectOption("iOS 手机");
  await label("搜索组件").fill("iOS 邮件摘要");
  await button("查看 邮件摘要 Mail Row").click();
  await label("预览 State").selectOption("Flagged");
  assert.equal(
    await label("预览 State").locator("option:checked").textContent(),
    "旗标",
  );
  await button("插入组件").click();
  const subject = label("实例属性 主题");
  await subject.fill("工作坊日程确认");
  await subject.press("Enter");
  await label("实例 Appearance").selectOption("Dark");
  await selected.getByText("工作坊日程确认", { exact: true }).waitFor();
  await save();
  await page.reload();
  await canvas.getByText("工作坊日程确认", { exact: true }).waitFor();
  await blank();
  await button("页面").click();
  const cards = page.locator(".template-card");
  const device = label("模板体系");
  await device.selectOption("iOS");
  assert.equal(await cards.count(), 14);
  const preview = page.getByRole("dialog", { name: "页面预览", exact: true });
  const openInbox = button("预览页面 手机 · 邮件收件箱");
  await openInbox.click();
  await preview.getByText("手机 · 邮件收件箱").waitFor();
  await page.keyboard.press("ArrowRight");
  await preview.getByText("手机 · 信息会话").waitFor();
  await preview.getByRole("button", { name: "深色" }).click();
  await preview.locator('[data-appearance="Dark"] .asset-preview').waitFor();
  await page.keyboard.press("Escape");
  await preview.waitFor({ state: "hidden" });
  assert.ok(await openInbox.evaluate((el) => document.activeElement === el));
  assert.equal(await canvas.locator("[data-node-id]").count(), 0);
  assert.equal(await label("资源外观").inputValue(), "Light");
  await label("搜索页面").fill("iPhone 390 新建日程");
  assert.equal(await cards.count(), 1);
  await cards.locator(".asset-preview").waitFor();
  await cards.click();
  await selected.getByText("新建日程", { exact: true }).waitFor();
  const phone = await selected.getAttribute("data-node-id");
  await save();
  const files = await download("保存本地副本 (.forma)", "ios-event.forma");
  const doc = JSON.parse(strFromU8(files["document.json"]));
  assert.equal(doc.nodes.find((n) => n.id === phone).style.width, 390);
  assert.equal(
    doc.nodes.filter((n) => n.control?.kind === "textfield").length,
    3,
  );
  await download("导出整个文件为 React 项目…", "mobile-phone-check.zip");
  await blank();
  await button("页面").click();
  await device.selectOption("iPadOS");
  assert.equal(await cards.count(), 9);
  await label("搜索页面").fill("iPad 竖屏");
  assert.equal(await cards.count(), 1);
  assert.equal(await cards.locator(".platform-pill").textContent(), "iPadOS");
  await label("搜索页面").fill("无匹配项");
  await page.getByText(/没有匹配的页面/).waitFor();
  await button("清空页面搜索").click();
  await label("资源外观").selectOption("Dark");
  await label("搜索页面").fill("显示与亮度");
  await cards.locator(".asset-preview").waitFor();
  await page.screenshot({ path: "output/playwright/mobile-pages-filter.png" });
  await button("预览页面 平板 · 显示与亮度").click();
  const stage = preview.locator(".template-preview-canvas");
  await preview.getByText("自动调节色温", { exact: true }).waitFor();
  assert.ok(
    await stage.evaluate(
      (el) =>
        el.scrollWidth === el.clientWidth &&
        el.scrollHeight === el.clientHeight,
    ),
  );
  await page.screenshot({ path: "output/playwright/mobile-pages-inspect.png" });
  await button("原始尺寸").click();
  assert.ok(
    await stage.evaluate(
      (el) => el.scrollWidth >= 1194 && el.scrollHeight >= 834,
    ),
  );
  await button("适应窗口").click();
  await button("插入页面").click();
  await preview.waitFor({ state: "hidden" });
  const tablet = await selected.getAttribute("data-node-id");
  const art = canvas.locator('[data-node-id="' + tablet + '"]');
  await art.getByText("自动调节色温", { exact: true }).waitFor();
  assert.deepEqual(
    await art.evaluate((el) => [el.offsetWidth, el.offsetHeight]),
    [1194, 834],
  );
  await save();
  await page.reload();
  await art.waitFor();
  const data = await download("保存本地副本 (.forma)", "ipad-settings.forma");
  const snapshot = JSON.parse(strFromU8(data["document.json"]));
  const instances = snapshot.nodes.filter((n) => n.instance);
  assert.ok(
    instances.some((n) => n.instance.componentId === "ipad-brightness"),
  );
  assert.ok(instances.every((n) => n.instance.variantId.startsWith("Dark")));
  await download("导出整个文件为 React 项目…", "mobile-pages-check.zip");
  return {
    phone,
    tablet,
    instances: instances.length,
    theme: "Dark",
    nodes: snapshot.nodes.length,
  };
};

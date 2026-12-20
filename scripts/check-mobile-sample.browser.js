async (page) => {
  const { strict: assert } = await import("node:assert");
  const errors = [];
  let requests = 0;
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (req) => {
    if (new URL(req.url()).pathname.endsWith("/examples/Forma-Mobile.forma"))
      requests++;
  });
  await page.setViewportSize({ width: 1280, height: 650 });
  page.setDefaultTimeout(20000);
  const title = "iOS 与 iPadOS 设计系统";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const tabs = page.locator('.workspace-tabbar [role="tab"]');
  const file = page.getByLabel("文件名", { exact: true });
  const gallery = () =>
    page.waitForURL(
      (url) => url.searchParams.get("example") === "forma-mobile",
    );
  const covers = page
    .locator(".editor-canvas:visible")
    .getByText("欢迎使用山野", { exact: true });
  const link = page
    .locator(".wh-samples")
    .getByRole("link", { name: /iOS 与 iPadOS/ });
  await link.waitFor();
  assert.equal(requests, 0);
  await link.click();
  await gallery();
  await covers.first().waitFor();
  assert.equal(await covers.count(), 2);
  assert.equal(requests, 1);
  await page.getByLabel("文件菜单", { exact: true }).click();
  const [allPages] = await Promise.all([
    page.waitForEvent("download", { timeout: 60000 }),
    button("导出整个文件为 React 项目…").click(),
  ]);
  await allPages.saveAs("output/playwright/mobile-gallery-check.zip");
  const copy = "旅程设计参考";
  await file.fill(copy);
  await file.press("Enter");
  await page
    .getByTitle(/^已保存到(此浏览器|本机)$/)
    .first()
    .waitFor();
  await page.reload();
  await covers.first().waitFor();
  assert.equal(await file.inputValue(), copy);
  assert.equal(requests, 1);
  const preview = page.getByRole("dialog", { name: "交互预览", exact: true });
  const tap = (name) => preview.getByRole("button", { name, exact: true });
  const flow = (label) =>
    preview.getByLabel("预览流程", { exact: true }).selectOption({ label });
  const pageNumber = (prefix) =>
    page
      .locator(".page-name")
      .filter({ hasText: new RegExp("^" + prefix) })
      .click();
  const closePreview = async () => {
    await button("关闭预览").click();
    await preview.waitFor({ state: "hidden" });
  };
  await button("预览").click();
  for (const theme of ["浅色", "深色"]) {
    await flow("引导与登录 · " + theme);
    await tap("开始记录").click();
    await preview.getByText("登录山野", { exact: true }).waitFor();
    await tap("返回引导").click();
    await tap("开始记录").waitFor();
    await flow("锁屏通知与会话 · " + theme);
    await tap("打开林小满的消息").click();
    await tap("返回锁屏").click();
    await tap("打开林小满的消息").waitFor();
  }
  await closePreview();
  await pageNumber("03");
  await button("预览").click();
  for (const theme of ["浅色", "深色"]) {
    await flow("新建日程 · " + theme);
    await tap("新建日程").click();
    const field = preview.getByRole("textbox", {
      name: "日程标题",
      exact: true,
    });
    await field.fill("实地拍摄");
    assert.equal(await field.inputValue(), "实地拍摄");
    await tap(theme === "浅色" ? "取消" : "添加").click();
    await field.waitFor({ state: "hidden" });
  }
  await closePreview();
  await pageNumber("06");
  await button("预览").click();
  await flow("切换平板外观 · 浅色");
  await tap("切换为深色").click();
  await tap("切换为浅色").waitFor();
  await tap("切换为深色").waitFor({ state: "hidden" });
  const radius = await preview
    .locator(".theater-frame-wrap")
    .evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius));
  assert.ok(radius > 0 && radius <= 28);
  const corner = await preview
    .locator(".theater-frame-wrap > [data-frame-backing]")
    .evaluate((el) => getComputedStyle(el).clipPath);
  assert.match(corner, /^path\(/);
  const start = Number(corner.match(/M\s*0\s+([\d.]+)/)?.[1]);
  assert.ok(Math.abs(start - radius * 1.52866483) < 0.01, corner);
  await page.screenshot({ path: "output/playwright/mobile-sample-flow.png" });
  await tap("切换为浅色").click();
  await tap("切换为深色").waitFor();
  await closePreview();
  await pageNumber("08");
  await button("预览").click();
  for (const theme of ["浅色", "深色"]) {
    await flow("主屏与月历 · " + theme);
    await tap("打开月历").click();
    await preview.getByText("January", { exact: true }).waitFor();
    await tap("从月历添加日程").click();
    const field = preview.getByRole("textbox", {
      name: "日程标题",
      exact: true,
    });
    await field.fill("月末聚会");
    await tap("取消").click();
    await field.waitFor({ state: "hidden" });
    await tap("返回主屏").click();
    await tap("打开月历").waitFor();
  }
  await closePreview();
  await pageNumber("01");
  await covers.first().waitFor();
  await button("选择图层 手机 · 首次引导 · Light").click();
  const [project] = await Promise.all([
    page.waitForEvent("download"),
    button("导出 React 项目").click(),
  ]);
  await project.saveAs("output/playwright/mobile-sample-check.zip");
  await button("新建设计标签页").click();
  await page.waitForURL((u) => u.searchParams.has("file"));
  const url = page.url();
  await button("资源").click();
  await button("页面").click();
  await page.locator(".template-card .asset-preview").first().waitFor();
  await page.screenshot({ path: "output/playwright/mobile-library-entry.png" });
  await button(title).click();
  await gallery();
  await covers.first().waitFor();
  assert.equal(await file.inputValue(), copy);
  assert.equal(requests, 1);
  assert.equal(await tabs.count(), 3);
  await tabs.filter({ hasText: "无标题设计" }).click();
  await page.waitForURL(url);
  assert.equal(
    await page.locator(".editor-canvas:visible [data-node-id]").count(),
    0,
  );
  assert.deepEqual(errors, []);
  return { requests, isolated: true, previewFlows: 10 };
};

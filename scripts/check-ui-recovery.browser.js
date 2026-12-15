async (page) => {
  const { strict: assert } = await import("node:assert");
  const { readFile, mkdir } = await import("node:fs/promises");
  const dir = "output/playwright/ui-recovery";
  await mkdir(dir, { recursive: true });
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const tab = (name) => page.getByRole("tab", { name, exact: true });
  const title = page.getByRole("textbox", { name: "文件名", exact: true });
  const menu = page.getByLabel("文件菜单", { exact: true });
  const saved = async (name) => {
    await title.waitFor();
    await page.waitForFunction(
      (n) =>
        Array.from(
          document.querySelectorAll('input[aria-label="文件名"]'),
        ).some((el) => el.offsetWidth && el.value === n),
      name,
    );
    await page.locator('[title="已保存到此浏览器"]:visible').first().waitFor();
    assert.equal(await title.inputValue(), name);
  };
  async function rename(name) {
    await title.fill(name);
    await title.press("Enter");
    await saved(name);
  }
  async function download(button) {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      button.click(),
    ]);
    return {
      name: file.suggestedFilename(),
      buffer: await readFile(await file.path()),
    };
  }
  async function backup() {
    await menu.click();
    const result = await download(btn("下载存储备份"));
    assert.equal(result.name, "forma-storage-backup.json");
    const data = JSON.parse(result.buffer.toString("utf8"));
    assert.ok(data.generation > 0);
    if (await btn("下载存储备份").isVisible())
      await page.keyboard.press("Escape");
    return data;
  }
  const picture = (name) =>
    page.screenshot({ path: dir + "/" + name + ".png" });
  const A = "测试稿 A 手机端",
    B = "测试稿 B 桌面端";
  const edited = B + " 修订";
  // Always start from Home, in the runner's isolated browser context.
  await page.goto(new URL("/", page.url()).href);
  await btn("新建桌面端设计").click();
  await page
    .locator(".design-node[data-node-type=frame]:visible")
    .first()
    .waitFor();
  await rename(B);
  const bUrl = page.url();
  const native = await download(btn("设计文件"));
  assert.ok(native.name.endsWith(".forma"));
  await tab("返回工作台").click();
  await btn("新建移动端设计").click();
  await page
    .locator(".design-node[data-node-type=frame]:visible")
    .first()
    .waitFor();
  await rename(A);
  const aUrl = page.url();
  const original = (await backup()).current;
  assert.equal(original.name, A);
  assert.equal(original.nodes[0].style.width, 393);
  const tabs = page.locator('.workspace-tabbar [role="tab"]');
  const total = await tabs.count();
  const dialogs = [];
  page.on("dialog", async (d) => {
    dialogs.push(d.type());
    await d.dismiss();
  });
  async function replace() {
    await page
      .locator(
        '[data-layer-id="' + original.nodes[0].id + '"]:visible .layer-main',
      )
      .click();
    await page.locator(".design-node.selected:visible").first().waitFor();
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      btn("导入设计文件").click(),
    ]);
    await chooser.setFiles({
      ...native,
      mimeType: "application/vnd.forma.design+zip",
    });
    await saved(B);
    assert.equal(page.url(), aUrl);
    assert.equal(await tabs.count(), total);
    assert.equal(
      await page.locator(".design-node.selected:visible").count(),
      0,
    );
    assert.deepEqual(dialogs, []);
    const data = await backup();
    assert.equal(data.current.name, B);
    assert.equal(data.current.nodes[0].style.width, 1440);
    assert.equal(data.previous.id, original.id);
    assert.equal(data.previous.name, A);
  }
  await picture("01-before");
  await replace();
  await picture("02-replaced");
  await btn("撤销").click();
  await saved(A);
  await btn("重做").click();
  await saved(B);
  await page.reload();
  await saved(B);
  assert.ok(await btn("撤销").isDisabled());
  await menu.click();
  await btn("恢复上次保存版本").click();
  await saved(A);
  assert.equal((await backup()).current.id, original.id);
  await picture("03-restored");
  await replace();
  await rename(edited);
  await page.reload();
  await saved(edited);
  const latest = await backup();
  assert.equal(latest.current.name, edited);
  assert.equal(latest.previous.name, B);
  assert.equal(latest.previous.id, latest.current.id);
  assert.notEqual(latest.previous.id, original.id);
  await menu.click();
  await btn("恢复上次保存版本").click();
  await saved(B);
  await picture("04-after-next-save");

  // Fail only the bundled demo request, leaving both saved test documents intact.
  const fixture = "**/examples/aura-showcase.forma.json";
  await page.route(fixture, (route) =>
    route.fulfill({ status: 503, body: "Test sample offline" }),
  );
  await menu.click();
  await page.getByRole("link", { name: /打开 SaaS 产品与营销样例/ }).click();
  const failed = page
    .getByRole("alert")
    .filter({ hasText: "文件加载失败：未能加载设计样例" });
  await failed.waitFor();
  await picture("05-offline");
  await failed.getByRole("button", { name: "返回工作台" }).click();
  await page.locator(".workspace-home").waitFor();
  await page.unroute(fixture);
  await tab(B).last().click();
  await saved(B);
  assert.equal(page.url(), aUrl);
  const preserved = (await backup()).current;
  assert.equal(preserved.id, latest.previous.id);
  assert.deepEqual(preserved.nodes, latest.previous.nodes);
  // A second browser tab deletes only this run's disposable copy. The still-open
  // editor must report that its storage record is gone, while its in-memory
  // design can be downloaded as a separate .forma package.
  const disposable = "UI 验收临时副本";
  await rename(disposable);
  const sibling = await page.context().newPage();
  sibling.setDefaultTimeout(8000);
  try {
    await sibling.goto(bUrl);
    const fileKey = new URL(aUrl).searchParams.get("file");
    assert.ok(/^forma\.file\.[a-f0-9-]{36}$/.test(fileKey));
    assert.notEqual(aUrl, bUrl);
    await sibling
      .getByRole("button", { name: "打开本机工作空间文件列表", exact: true })
      .click();
    const row = sibling.locator('[data-file-key="' + fileKey + '"]').filter({
      has: sibling.getByRole("button", {
        name: "删除 " + disposable,
        exact: true,
      }),
    });
    await row.waitFor();
    const browser = sibling.getByRole("dialog", {
      name: "本机文件",
      exact: true,
    });
    await browser.waitFor();
    const confirmations = [];
    sibling.on("dialog", async (dialog) => {
      confirmations.push(dialog.type());
      await dialog.dismiss();
    });
    await row
      .getByRole("button", { name: "删除 " + disposable, exact: true })
      .click();
    await row.waitFor({ state: "detached" });
    await browser.waitFor();
    assert.deepEqual(confirmations, []);
    await menu.click();
    await btn("下载存储备份").click();
    await page
      .getByRole("alert")
      .filter({ hasText: "本机还没有存储备份" })
      .waitFor();
    await picture("06-missing-record");
    const rescued = await download(btn("设计文件"));
    assert.ok(rescued.name.endsWith(".forma"));
    assert.ok(rescued.buffer.length > 0);
    await menu.click();
    const [openRescue] = await Promise.all([
      page.waitForEvent("filechooser"),
      btn("打开设计文件…").click(),
    ]);
    await openRescue.setFiles({
      ...rescued,
      mimeType: "application/vnd.forma.design+zip",
    });
    await page.waitForURL(
      (url) =>
        url.href !== aUrl &&
        url.href !== bUrl &&
        !!url.searchParams.get("file"),
    );
    await saved(disposable);
    const reopened = (await backup()).current;
    assert.equal(reopened.name, disposable);
    assert.deepEqual(reopened.nodes, preserved.nodes);
    await picture("07-rescued");
  } finally {
    await sibling.close();
  }
  return {
    deletedDisposableWithoutConfirmation: true,
    noRecordBackupAlert: true,
    downloadFromOpenTab: true,
    rescuedIntoNewFileWithSameLayers: true,
    storageBackup: true,
    sameSlot: true,
    preImportFrame: 393,
    postImportFrame: 1440,
    nativeDialogs: dialogs,
    undoBeforeReload: true,
    undoAfterReload: false,
    immediatelyRecovered: A,
    afterNextSave: [latest.current.name, latest.previous.name],
    restoredAfterNextSave: preserved.name,
    simulatedSampleFailure: 503,
    returnedHome: true,
    retainedOtherTab: true,
  };
};

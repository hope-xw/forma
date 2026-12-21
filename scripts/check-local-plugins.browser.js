async (page) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  const errors = [],
    requests = [];
  const editorUrl = page.url();
  const sample = new URL(editorUrl);
  sample.search =
    "?example=mobile-studio&edition=atlas&page=atlas&node=atlas-tablet-search";
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (
      url.pathname.startsWith("/api/agent/") ||
      (url.protocol.startsWith("http") && url.origin !== sample.origin)
    )
      requests.push(url.origin + url.pathname);
  });
  const button = (name, root = page) =>
    root.getByRole("button", { name, exact: true });
  const dialog = (name, root = page) =>
    root.getByRole("dialog", { name, exact: true });
  const command = async (id, text, root = page) => {
    await button("操作", root).click();
    await root.getByRole("combobox", { name: "搜索命令" }).fill(text);
    await root.locator('[id="cmd-plugin.' + id + '"]:visible').click();
  };
  const absent = async (id, text) => {
    await button("操作").click();
    const input = page.getByRole("combobox", { name: "搜索命令" });
    await input.fill(text);
    await page.getByText("无匹配操作", { exact: true }).waitFor();
    assert.equal(
      await page.locator('[id="cmd-plugin.' + id + '"]:visible').count(),
      0,
    );
    await input.press("Escape");
  };
  const layer = (s) =>
    page.locator(
      '[data-layer-id="atlas-tablet-' + s + '"]:visible .layer-main',
    );
  const ids = ["search", "north", "share"],
    names = ["地图搜索", "地图范围", "分享路线"];
  async function expand() {
    await layer("root").waitFor();
    const expander = page.locator(
      '[data-layer-id="atlas-tablet-root"]:visible .tree-toggle[aria-label^="展开"]',
    );
    if (await expander.count()) await expander.click();
    await layer("search").waitFor();
  }
  async function select() {
    await expand();
    for (const [i, id] of ids.entries())
      await layer(id).click({ modifiers: i ? [mod] : [] });
    assert.equal(await page.locator(".layer-row.active:visible").count(), 3);
  }
  async function expectPrefix(prefix) {
    for (const [i, id] of ids.entries())
      await layer(id)
        .getByText(prefix + names[i], { exact: true })
        .waitFor();
  }
  const pkg = "atlas.touch";
  const localSize = "local." + pkg + ":measure",
    localRename = "local." + pkg + ":tag";
  const team = (version, min, rename = false) => ({
    api: 1,
    id: pkg,
    name: "野径交付",
    author: "野径团队",
    version,
    commands: [
      {
        id: "measure",
        label: "地图尺寸检查",
        requires: ["selection.size.read"],
        rule: { kind: "minSize", width: min, height: min },
      },
      ...(rename
        ? [
            {
              id: "tag",
              label: "地图图层前缀",
              requires: ["selection.name.read", "selection.name.propose"],
              rule: { kind: "prefixName", defaultPrefix: "AT · " },
            },
          ]
        : []),
    ],
  });
  const picker = dialog("安装本机插件");
  async function choose(manifest) {
    await command("install", "安装规则");
    const [file] = await Promise.all([
      page.waitForEvent("filechooser"),
      button("选择规则文件…", picker).click(),
    ]);
    await file.setFiles({
      name: "atlas.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(manifest)),
    });
  }
  const row = (p = page) =>
    dialog("管理插件", p).locator('[data-plugin-id="' + pkg + '"]');
  async function install(manifest, grade = false) {
    await choose(manifest);
    await picker
      .getByText(/selection\.size\.read/)
      .first()
      .waitFor();
    if (grade) {
      await picker.getByText("变更后", { exact: true }).waitFor();
      await picker.getByText(/selection\.name\.propose/).waitFor();
    }
    await button(grade ? "授权并更新" : "授权并安装", picker).click();
    await row()
      .getByText("v" + manifest.version, { exact: true })
      .waitFor();
    await button("完成", dialog("管理插件")).click();
  }
  const preview = async () => {
    await command(localRename, "地图图层前缀");
    const panel = dialog("地图图层前缀");
    assert.equal(await panel.getByLabel("名称前缀").inputValue(), "AT · ");
    await button("预览更改", panel).click();
    for (const name of names)
      await panel.getByText("AT · " + name, { exact: true }).waitFor();
    return panel;
  };
  await page.setViewportSize({ width: 1265, height: 835 });
  await page.goto(sample.href);
  await select();
  await command("size", "检查控件尺寸");
  const builtIn = dialog("检查控件尺寸");
  for (const name of names) await button("定位 " + name, builtIn).waitFor();
  await page.screenshot({ path: "output/playwright/plugins-size.png" });
  await button("定位 地图范围", builtIn).click();
  assert.equal(await page.locator(".layer-row.active:visible").count(), 1);
  await select();
  await command("prefix", "批量添加名称前缀");
  const builtInRename = dialog("批量添加名称前缀");
  await builtInRename.getByLabel("名称前缀").fill("非法/");
  assert.ok(await button("预览更改", builtInRename).isDisabled());
  await builtInRename.getByLabel("名称前缀").fill("控件 · ");
  await button("预览更改", builtInRename).click();
  await button("确认改名", builtInRename).waitFor();
  await button("取消", builtInRename).click();
  await expectPrefix("");

  const invalid = team("1.0.0", 38);
  invalid.commands[0].requires.push("network");
  await choose(invalid);
  await picker
    .getByRole("alert")
    .filter({ hasText: "无效的插件清单" })
    .waitFor();
  assert.equal(await button("授权并安装", picker).count(), 0);
  await button("取消", picker).click();
  await install(team("1.0.0", 38));
  const upgraded = team("1.1.0", 40, true);
  await choose(upgraded);
  await button("授权并更新", picker).waitFor();
  await button("取消", picker).click();
  await page.reload();
  await select();
  await command(localSize, "地图尺寸检查");
  const result = dialog("地图尺寸检查");
  await result.getByText("所选图层均符合尺寸要求").waitFor();
  await button("完成", result).click();
  await install(upgraded, true);
  await command(localSize, "地图尺寸检查");
  await result.getByText("2 个图层未达标").waitFor();
  assert.equal(await result.getByRole("button", { name: /^定位 / }).count(), 2);
  await button("完成", result).click();

  // Revoking a grant and immediately re-enabling it cannot revive a proposal.
  await preview();
  const other = await page.context().newPage();
  try {
    await other.goto(editorUrl);
    await command("manage", "管理插件", other);
    await button("停用", row(other)).click();
    await button("启用", row(other)).click();
    await button("停用", row(other)).waitFor();
  } finally {
    await other.close();
  }
  await page.bringToFront();
  const expired = dialog("插件操作已取消");
  await expired.waitFor();
  assert.equal(await button("确认改名").count(), 0);
  await button("关闭", expired).click();
  await expectPrefix("");
  await page.setViewportSize({ width: 900, height: 490 });
  const panel = await preview();
  await page.screenshot({ path: "output/playwright/plugins-prefix-short.png" });
  await button("确认改名", panel).click();
  await page.setViewportSize({ width: 1265, height: 835 });
  await expectPrefix("AT · ");
  await button("撤销").click();
  await expectPrefix("");
  await button("重做").click();
  await expectPrefix("AT · ");
  await select();
  await command("last", "再次运行上一个插件");
  await button("预览更改", panel).click();
  assert.ok(await button("确认改名", panel).isDisabled());
  await button("取消", panel).click();
  await command("manage", "管理插件");
  await button("停用", row()).click();
  await button("启用", row()).waitFor();
  await button("完成", dialog("管理插件")).click();
  await absent(localRename, "地图图层前缀");
  await command("manage", "管理插件");
  await button("卸载", row()).click();
  await button("确认卸载", row()).click();
  await row().waitFor({ state: "detached" });
  await button("完成", dialog("管理插件")).click();
  await expectPrefix("AT · ");

  const [native] = await Promise.all([
    page.waitForEvent("download"),
    button("设计文件").click(),
  ]);
  assert.ok(native.suggestedFilename().endsWith(".forma"));
  const bytes = await readFile(await native.path());
  assert.equal(bytes.subarray(0, 2).toString(), "PK");
  await page.goto(editorUrl);
  await page.getByLabel("文件菜单", { exact: true }).click();
  const [open] = await Promise.all([
    page.waitForEvent("filechooser"),
    button("打开设计文件…").click(),
  ]);
  await open.setFiles({
    name: "atlas.forma",
    mimeType: "application/octet-stream",
    buffer: bytes,
  });
  await expand();
  await expectPrefix("AT · ");
  await absent(localRename, "地图图层前缀");
  await layer("search").dblclick();
  const edit = page.getByLabel("重命名图层", { exact: true });
  await edit.fill("AT · 路线搜索");
  await edit.press("Enter");
  await layer("search").getByText("AT · 路线搜索", { exact: true }).waitFor();
  await layer("root").click();
  await button("预览").click();
  await page.locator('[data-design-id="atlas-tablet-open"]').click();
  await page.locator('[data-design-id="atlas-note-root"]').waitFor();
  await button("关闭预览").click();
  const [zip] = await Promise.all([
    page.waitForEvent("download"),
    button("导出 React 项目").click(),
  ]);
  await zip.saveAs("output/playwright/local-plugins-check.zip");
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  return {
    selected: ids.length,
    thresholds: [44, 38, 40],
    deniedPermission: true,
    updateReauthorized: true,
    staleProposalRejected: true,
    undoRedo: true,
    reopenedBytes: bytes.length,
    editedAfterRemoval: true,
  };
};

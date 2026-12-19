// Exercise the real selection, composer, proposal and delivery paths. The CLI
// and clipboard are replaced locally so this cannot use a model or touch user data.
async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const { mkdir } = await import("node:fs/promises");
  const out = "output/playwright/agent-messages/panel";
  await mkdir(out, { recursive: true });
  const target = "mkt-tier-btn-starter";
  const prompt = "把选中按钮的文案改成「开始体验」，交付可编辑设计稿。";
  const reply = "推荐用 **开始体验**，更直接，也保留了行动意图。";
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    localStorage.setItem("forma.agent.configured-hint", "1");
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text) {
          if (window.failCopy) throw Error("clipboard denied");
          window.lastCopy = text;
        },
      },
    });
  });
  const profile = {
    id: "qa-vision",
    providerName: "离线测试",
    selectedModel: "qa-vision",
    models: [],
    capabilities: { supportsVision: true, maxContextTokens: 32000 },
  };
  await page.route("**/api/agent/status", (route) =>
    route.fulfill({
      json: {
        configured: true,
        activeProfileId: profile.id,
        activeProfile: profile,
        profiles: [profile],
      },
    }),
  );
  const gatewayCalls = [];
  await page.route("**/api/agent/chat", (route) => {
    gatewayCalls.push(route.request().url());
    return route.abort();
  });
  await page.route("**/api/agent/local-codex/chat", async (route) => {
    const data = route.request().postDataJSON();
    assert.equal(data.selection, target);
    await route.fulfill({
      json: {
        mode: "edit",
        reply,
        summary: "调整主按钮文案，保留原有样式和跳转。",
        modelUsed: "Codex CLI",
        providerName: "本机 Codex",
        providerId: "local-codex",
        stats: {
          created: 0,
          updated: 1,
          removed: 0,
          componentsInserted: 0,
          tokensBound: 0,
        },
        createdRootIds: [],
        transaction: {
          baseRevision: data.document.revision,
          operations: [
            {
              type: "update",
              id: "mkt-tier-btn-t-starter",
              patch: { text: "开始体验" },
            },
          ],
        },
      },
    });
  });
  await page.goto(new URL("?example=aura-showcase", page.url()).href);
  await page.locator(".editor-canvas").waitFor();
  const button = (name, root = page) =>
    root
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  await page
    .getByRole("textbox", { name: "搜索图层", exact: true })
    .fill("立即免费使用");
  await page.locator('[data-layer-id="' + target + '"] .layer-main').click();
  await page.keyboard.press("Shift+2");
  await button("AI 设计助手").click();
  const panel = page.locator(".agent-panel-root:visible");
  const composer = panel.getByLabel("设计需求", { exact: true });
  await composer.fill(prompt);
  await button("添加内容与工具", panel).click();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    button("上传参考图", panel).click(),
  ]);
  await chooser.setFiles({
    name: "按钮.png",
    mimeType: "image/png",
    buffer: await page.locator('[data-node-id="' + target + '"]').screenshot(),
  });
  const remove = button("移除参考图 按钮.png", panel);
  await remove.waitFor();
  await button("添加内容与工具", panel).click();
  await panel.getByLabel("设计助手来源").selectOption("codex");
  await panel.getByLabel("设计助手来源").filter({ visible: true }).waitFor();
  assert.equal(await remove.isVisible(), true);
  assert.equal(await button("生成设计", panel).isDisabled(), true);
  assert.equal(await composer.inputValue(), prompt);
  await remove.click();
  await remove.waitFor({ state: "hidden" });
  assert.equal(await button("生成设计", panel).isEnabled(), true);
  assert.equal(await composer.inputValue(), prompt);
  await button("生成设计", panel).click();
  const proposal = panel.getByRole("region", { name: "设计预览待确认" });
  await proposal.waitFor();
  await panel
    .locator(".agent-msg-text strong")
    .getByText("开始体验", { exact: true })
    .waitFor();
  const shot = async (name) => {
    await page.mouse.move(570, 16);
    await page.waitForTimeout(280);
    assert.deepEqual(
      await panel
        .locator(".agent-chat-thread,.agent-msg,.proposal,.agent-files")
        .evaluateAll((items) =>
          items
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.className),
        ),
      [],
    );
    await page.screenshot({ path: out + "/" + name + ".png" });
  };
  await shot("01-preview");
  await proposal.locator("summary").click();
  assert.equal(await proposal.locator(".agent-op-target").count(), 1);
  await page.getByRole("button", { name: /^切换[深浅]色主题$/ }).click();
  await page.setViewportSize({ width: 1200, height: 600 });
  await button("应用到画布", proposal).scrollIntoViewIfNeeded();
  await shot("02-short");
  await page.setViewportSize({ width: 1460, height: 960 });
  for (const [name, text] of [
    ["复制需求", prompt],
    ["复制回复", reply],
  ]) {
    const copy = button(name, panel);
    await copy.focus();
    await page.keyboard.press("Enter");
    await panel
      .locator('[data-result="done"]')
      .getByRole("button", { name })
      .waitFor();
    assert.equal(await page.evaluate(() => window.lastCopy), text);
  }
  await page.evaluate(() => {
    window.failCopy = true;
  });
  await button("复制回复", panel).click();
  await panel
    .locator('[data-result="failed"] [role="status"]')
    .getByText(/复制失败/)
    .waitFor();
  assert.equal(await page.evaluate(() => window.lastCopy), reply);
  await button("应用到画布", proposal).click();
  await proposal.waitFor({ state: "hidden" });
  const bundle = panel.getByRole("group", { name: "本轮交付物" });
  await button("下载可编辑设计稿", bundle).waitFor();
  assert.equal(
    await bundle.getByRole("button", { name: "下载 React 工程" }).count(),
    0,
  );
  await page
    .locator('.editor-canvas [data-node-id="mkt-tier-btn-t-starter"]')
    .getByText("开始体验")
    .first()
    .waitFor();
  await page.setViewportSize({ width: 1460, height: 960 });
  await panel.locator('[data-result="failed"]').waitFor({ state: "hidden" });
  await shot("03-accepted");
  await bundle.locator("xpath=following-sibling::details[1]/summary").click();
  await panel
    .locator(".agent-msg-text strong")
    .getByText("开始体验", { exact: true })
    .waitFor();
  assert.deepEqual(gatewayCalls, []);
  assert.deepEqual(errors, []);
  return {
    blockedLocalAttachment: true,
    displayedMarkup: true,
    copiedOriginals: 2,
    deniedCopy: true,
    accepted: true,
    files: 1,
    errors,
  };
};

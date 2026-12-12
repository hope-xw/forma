async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const { createRequire } = await import("node:module");
  const use = createRequire(
    path.resolve(
      process.env.FORMA_REPO_ROOT ?? process.env.INIT_CWD ?? process.cwd(),
      "package.json",
    ),
  );
  const { unzipSync, strFromU8 } = use("fflate");
  const real = process.env.FORMA_CODEX_LIVE === "1";
  const target = "mkt-tier-btn-starter",
    label = "mkt-tier-btn-t-starter",
    text = "体验移动 H5 →";
  const prompt =
    "把选中按钮的文案改为「体验移动 H5 →」，点击时跳转到移动 H5 官网画板。" +
    (real ? "" : "请交付可编辑设计稿。");
  const url = new URL("?example=aura-showcase", page.url()).href;
  const out = process.env.FORMA_CODEX_EVIDENCE;
  const button = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  const menu = () =>
    page.getByLabel("文件菜单", { exact: true }).last().click();
  const requests = [];
  const streaming = [];
  async function observeReply(inline) {
    if (!real) return;
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/agent/local-codex/chat") &&
        r.request().method() === "POST",
      { timeout: 185000 },
    );
    await page.evaluate((inline) => {
      const selector = inline
        ? ".canvas-agent-progress > span"
        : "[data-agent-live-reply] .agent-msg-text";
      const start = performance.now(),
        frames = [];
      const observer = new MutationObserver(() => {
        const text = document.querySelector(selector)?.textContent ?? "";
        if (text && frames.at(-1)?.chars !== text.length)
          frames.push({
            ms: Math.round(performance.now() - start),
            chars: text.length,
          });
      });
      observer.observe(document.querySelector(".app"), {
        subtree: true,
        childList: true,
        characterData: true,
      });
      window.takeCodexFrames = () => {
        observer.disconnect();
        return frames;
      };
    }, inline);
    return async () => {
      const body = await (await response).text();
      const deltas = (body.match(/^event: text_delta$/gm) ?? []).length;
      const frames = await page.evaluate(() => window.takeCodexFrames());
      streaming.push({ inline, deltas, frames });
    };
  }
  page.on("request", (r) => {
    if (r.url().endsWith("/api/agent/local-codex/chat"))
      requests.push(r.postDataJSON().executor);
  });
  let pause = false,
    release;
  if (!real) {
    await page.route("**/api/agent/local-codex/chat", async (route) => {
      const data = route.request().postDataJSON();
      assert.equal(data.executor, "local-codex");
      assert.equal(data.selection, target);
      if (pause)
        await new Promise((r) => {
          release = r;
        });
      const edits = [
        { type: "update", id: label, patch: { text } },
        {
          type: "update",
          id: target,
          patch: {
            interaction: {
              actions: [{ kind: "navigate", target: "mkt-mobile" }],
            },
          },
        },
      ];
      await route
        .fulfill({
          json: {
            mode: "edit",
            reply: "文案：立即免费使用 → " + text,
            summary: "修改按钮文案和点击跳转",
            modelUsed: "Codex CLI",
            providerName: "本机 Codex",
            providerId: "local-codex",
            stats: {
              created: 0,
              updated: 2,
              removed: 0,
              componentsInserted: 0,
              tokensBound: 0,
            },
            createdRootIds: [],
            transaction: {
              baseRevision: data.document.revision,
              operations: edits,
            },
          },
        })
        .catch(() => {});
    });
  }
  await page.goto(url);
  await page.locator(".editor-canvas").waitFor();
  const search = page.getByRole("textbox", { name: "搜索图层", exact: true });
  await search.fill("立即免费使用");
  await page.locator('[data-layer-id="' + target + '"] .layer-main').click();
  await button("AI 设计助手").click();
  const panel = page.locator(".agent-panel-root:visible");
  await panel.getByLabel("设计助手来源").selectOption("codex");
  const proposal = page.getByRole("region", { name: "AI 预览操作栏" });
  async function startPanel() {
    await panel.getByLabel("设计需求", { exact: true }).fill(prompt);
    await panel.getByRole("button", { name: "生成设计", exact: true }).click();
  }
  async function save() {
    await menu();
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      button("保存本地副本 (.forma)").click(),
    ]);
    const bytes = await fs.readFile(await dl.path());
    return {
      bytes,
      doc: JSON.parse(strFromU8(unzipSync(bytes)["document.json"])),
    };
  }
  const before = await save();
  const rows = (doc) =>
    new Map(
      [...doc.nodes, ...(doc.pages ?? []).flatMap((p) => p.nodes ?? [])].map(
        (n) => [n.id, n],
      ),
    );
  const original = rows(before.doc);
  assert.equal(original.get(label).text, "立即免费使用");
  assert.equal(original.get(target).interaction, undefined);
  if (!real) {
    pause = true;
    const received = page.waitForRequest((r) =>
      r.url().endsWith("/api/agent/local-codex/chat"),
    );
    await startPanel();
    await received;
    await panel.getByRole("button", { name: "停止生成" }).click();
    release?.();
    pause = false;
    await panel
      .getByText(/已取消生成/)
      .first()
      .waitFor();
    assert.deepEqual(rows((await save()).doc), original);

    // A pending result belongs to the selected layer, even if the user returns to it.
    await startPanel();
    await proposal.waitFor();
    await button("图层").click();
    await search.fill("立即免费使用");
    await page
      .locator('[data-layer-id="mkt-tier-starter"] .layer-main')
      .click();
    await proposal.waitFor({ state: "hidden" });
    await page.locator('[data-layer-id="' + target + '"] .layer-main').click();
    assert.equal(await proposal.count(), 0);

    await button("AI 设计助手").click();

    // Let a late response arrive after another file became active.
    pause = true;
    const inFlight = page.waitForRequest((r) =>
      r.url().endsWith("/api/agent/local-codex/chat"),
    );
    await startPanel();
    await inFlight;
    await button("新建设计标签页").click();
    const newTab = page.locator(
      '.workspace-tabbar .wtb-item[data-active="true"]',
    );
    await newTab.filter({ hasText: "无标题设计" }).waitFor();
    release?.();
    pause = false;
    await newTab.locator(".wtb-close").click();
    await page
      .getByRole("tab", {
        name: "Aura Studio · SaaS 产品与营销界面",
        exact: true,
      })
      .click();
    await button("AI 设计助手").click();
    await panel.waitFor();
    assert.equal(await proposal.count(), 0);
    assert.deepEqual(rows((await save()).doc), original);
    await button("图层").click();
    await search.fill("立即免费使用");
    await page.locator('[data-layer-id="' + target + '"] .layer-main').click();
    await button("AI 设计助手").click();
    await panel.getByLabel("设计助手来源").selectOption("codex");

    await startPanel();
    await proposal.waitFor();
    await button("图层").click();
    await button("02 产品工作台 · SaaS Analytics").click();
    await proposal.waitFor({ state: "hidden" });
    await button("01 营销官网 · Marketing Landing").click();
    await search.fill("立即免费使用");
    await page.locator('[data-layer-id="' + target + '"] .layer-main').click();
    await button("AI 设计助手").click();
    await panel.getByLabel("设计助手来源").selectOption("codex");
    assert.equal(await proposal.count(), 0);
  }
  const panelReply = await observeReply(false);
  await startPanel();
  await proposal.waitFor({ timeout: 185000 });
  await panelReply?.();
  assert.deepEqual(rows((await save()).doc), original);
  await proposal.getByRole("button", { name: /丢弃|放弃|取消/ }).click();
  await proposal.waitFor({ state: "hidden" });
  assert.equal(
    await page.getByRole("group", { name: "本轮交付物" }).count(),
    0,
  );
  assert.deepEqual(rows((await save()).doc), original);
  await button("用 AI 生成或编辑选中图层").click();
  const bar = page.getByRole("region", { name: "画布 AI 快捷对话栏" });
  assert.equal(await bar.getByLabel("设计助手来源").inputValue(), "codex");
  await bar.getByRole("button", { name: "将圆角设为 12" }).waitFor();
  assert.equal(await bar.getByText("新增功能亮点卡片区").count(), 0);
  await bar.getByLabel("画布 AI 指令").fill(prompt);
  const inlineReply = await observeReply(true);
  await bar.getByRole("button", { name: "发送 AI 指令" }).click();
  await proposal.waitFor({ timeout: 185000 });
  await inlineReply?.();
  await proposal.locator("summary").click();
  assert.match(await proposal.locator("details p").innerText(), /体验移动 H5/);
  if (out) {
    await fs.mkdir(out, { recursive: true });
    await page.screenshot({ path: path.join(out, "proposal.png") });
  }
  await proposal.getByRole("button", { name: /采纳到画布/ }).click();
  await proposal.waitFor({ state: "hidden" });
  if (!real) {
    if (!(await panel.isVisible())) await button("AI 设计助手").click();
    const [delivery] = await Promise.all([
      page.waitForEvent("download"),
      panel
        .getByRole("group", { name: "本轮交付物" })
        .getByRole("button", { name: "下载可编辑设计稿" })
        .click(),
    ]);
    const saved = unzipSync(await fs.readFile(await delivery.path()));
    assert.equal(
      rows(JSON.parse(strFromU8(saved["document.json"]))).get(label).text,
      text,
    );
  }
  const applied = await save(),
    after = rows(applied.doc);
  assert.equal(after.size, original.size);
  assert.deepEqual(
    [...original]
      .filter(([id, n]) => JSON.stringify(n) !== JSON.stringify(after.get(id)))
      .map(([id]) => id)
      .sort(),
    [target, label].sort(),
  );
  assert.equal(after.get(label).text, text);
  assert.equal(after.get(target).interaction.actions[0].target, "mkt-mobile");
  await button("撤销").click();
  assert.deepEqual(rows((await save()).doc), original);
  await button("重做").click();
  assert.deepEqual(rows((await save()).doc), after);
  await menu();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    button("打开设计文件…").click(),
  ]);
  await chooser.setFiles({
    name: "Codex-Aura.forma",
    mimeType: "application/octet-stream",
    buffer: applied.bytes,
  });
  await button("选择图层 Aura Studio · 营销官网 (Desktop)").click();
  await button("预览").click();
  const layer = (id) => page.locator('[data-design-id="' + id + '"]').last();
  await layer(target).click();
  await layer("mkt-mobile").waitFor();
  await layer("mkt-mob-cta").click();
  await layer("ws-desktop").waitFor();
  await button("关闭预览").click();
  await menu();
  const [project] = await Promise.all([
    page.waitForEvent("download"),
    button("导出整个文件为 React 项目…").click(),
  ]);
  const result = {
    realCodex: real,
    browser: await page.evaluate(() => navigator.userAgent),
    prompt,
    ...(real
      ? { streaming }
      : {
          cancellation: true,
          selectionChange: true,
          fileTabChange: true,
          designPageChange: true,
        }),
    requests,
    verifiedNodes: after.size,
    updated: [target, label],
    discard: true,
    undo: true,
    redo: true,
    savedAndReopened: true,
    clicked: ["mkt-desktop", "mkt-mobile", "ws-desktop"],
  };
  if (out) {
    await fs.writeFile(path.join(out, "Aura.forma"), applied.bytes);
    await project.saveAs(path.join(out, "Aura-React.zip"));
    await fs.writeFile(
      path.join(out, "browser.json"),
      JSON.stringify(result, null, 2) + "\n",
    );
  }
  return result;
};

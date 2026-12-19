async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const fs = await import("node:fs/promises");
  const before = process.env.FORMA_SELECTION_BASELINE === "1";
  const dir =
    "output/playwright/agent-selection/" + (before ? "before" : "after");
  await fs.mkdir(dir, { recursive: true });
  const shot = async (name) => {
    await page.screenshot({
      path: dir + "/" + name + ".png",
      animations: "disabled",
    });
  };
  const btn = (name, root = page) =>
    root.getByRole("button", { name, exact: true });
  const layer = (id) =>
    page.locator('[data-layer-id="' + id + '"] .layer-main');
  const target = "mkt-tier-btn-starter";
  const stage = page.locator(".editor-canvas");
  const action = btn("用 AI 优化选区", stage);
  const bar = page.getByRole("region", { name: "画布 AI 快捷对话栏" });
  const input = bar.getByLabel("画布 AI 指令");
  const scope = bar.locator(".canvas-agent-scope-pill");
  const panel = page.locator(".agent-panel-root:visible");
  const editor = panel.getByRole("textbox", { name: "设计需求", exact: true });
  const waitFocused = (label) =>
    page.waitForFunction(
      (label) => document.activeElement?.getAttribute("aria-label") === label,
      label,
    );
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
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
  const unexpectedCalls = [];
  await page.route(/\/api\/agent\/(?:local-codex\/)?chat$/, (route) => {
    unexpectedCalls.push(route.request().url());
    return route.abort();
  });
  await page.addInitScript(() =>
    localStorage.setItem("forma.agent.configured-hint", "1"),
  );
  await page.setViewportSize({ width: 1300, height: 780 });
  await page.goto(new URL("?example=aura-showcase", page.url()).href);
  await stage.waitFor();
  const search = page.getByRole("textbox", { name: "搜索图层", exact: true });
  await search.fill("立即免费使用");
  await layer(target).click();
  await page.keyboard.press("Shift+2");
  await page.waitForFunction(
    () =>
      document.querySelector(".selection-overlay")?.getBoundingClientRect()
        .width > 550 && !document.querySelector(".is-camera-moving"),
  );
  const checkAction = async () => {
    await action.waitFor();
    assert.ok(
      await action.evaluate((button) => {
        const r = button.getBoundingClientRect();
        return (
          button.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
          ) &&
          [
            ...button
              .closest(".editor-canvas")
              .querySelectorAll(
                ".selection-overlay,.selection-overlay button,.dimension-label",
              ),
          ].every((other) => {
            const o = other.getBoundingClientRect();
            return (
              r.bottom <= o.y ||
              o.bottom <= r.y ||
              r.right <= o.x ||
              o.right <= r.x
            );
          })
        );
      }),
      "AI action overlaps handles or selection",
    );
  };
  for (const theme of ["dark", "light"]) {
    if (
      (await page.locator(".app:visible").getAttribute("data-theme")) !== theme
    )
      await page.getByRole("button", { name: /^切换[深浅]色主题$/ }).click();
    if (!before) await checkAction();
    await shot(theme + "-selection");
    await (before ? btn("AI 画布对话") : action).click();
    await input.waitFor();
    await waitFocused("画布 AI 指令");
    assert.match(await scope.innerText(), /当前选区：按钮 · 立即免费使用/);
    await shot(theme + "-edit");
    await page.keyboard.press("Escape");
    await bar.waitFor({ state: "hidden" });
    if (!before) await waitFocused("用 AI 优化选区");
  }
  if (before) return { before, errors };
  const checkIsolation = async (control) => {
    const selected = stage.locator(".selection-overlay");
    const geometry = await selected.boundingBox();
    await control.focus();
    for (const key of ["Delete", "Backspace", "ArrowDown", "ArrowRight"])
      await control.press(key);
    assert.deepEqual(await selected.boundingBox(), geometry);
    const leaked = await control.evaluate((el) => {
      const events = [];
      const listener = (event) => events.push(event.type);
      for (const type of ["copy", "cut", "paste"]) {
        window.addEventListener(type, listener);
        el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
        window.removeEventListener(type, listener);
      }
      return events;
    });
    assert.deepEqual(leaked, []);
  };
  await checkIsolation(action);
  await action.press("Enter");
  await input.waitFor();
  await input.fill("测试");
  await input.press("End");
  await input.press("Backspace");
  assert.equal(await input.inputValue(), "测");
  await input.fill("");
  await checkIsolation(btn("展开完整 AI 对话面板", bar));
  await page.keyboard.press("Escape");
  await layer(target).click({ button: "right" });
  await page.getByRole("menuitem", { name: /用 AI 优化选区/ }).click();
  await input.waitFor();
  await input.fill("调整按钮对比度");
  await bar.getByLabel("模型路由策略").selectOption("fast");
  await btn("引用组件、变量、样式、画板或历史需求", bar).click();
  const picker = bar.getByRole("dialog", { name: "引用设计元素" });
  await picker.getByRole("tab", { name: "画板", exact: true }).click();
  await picker.getByRole("option").first().click();
  await bar.locator('input[type="file"]').setInputFiles({
    name: "参考图.png",
    mimeType: "image/png",
    buffer: await scope.screenshot(),
  });
  const image = btn("移除参考图 参考图.png", bar);
  await image.waitFor();
  await bar.getByLabel("设计助手来源").selectOption("codex");
  await bar.getByText(/本机 Codex 不支持参考图或引用/).waitFor();
  assert.ok(await btn("发送 AI 指令", bar).isDisabled());
  assert.ok(await btn("展开完整 AI 对话面板", bar).isDisabled());
  await input.press("Enter");
  assert.equal(await input.inputValue(), "调整按钮对比度");
  assert.ok(await bar.locator('[aria-label^="移除引用"]').isVisible());
  await shot("local-context");
  await image.click();
  assert.ok(await btn("发送 AI 指令", bar).isDisabled());
  await bar.getByLabel("设计助手来源").selectOption("provider");
  assert.ok(await btn("发送 AI 指令", bar).isEnabled());
  await btn("展开完整 AI 对话面板", bar).click();
  await editor.waitFor();
  await waitFocused("设计需求");
  assert.equal(await editor.inputValue(), "调整按钮对比度");
  assert.equal(await panel.locator('[aria-label^="移除引用"]').count(), 1);
  assert.equal(await panel.getByLabel("模型路由策略").inputValue(), "fast");
  await shot("transferred");
  await action.click();
  assert.equal(await input.inputValue(), "");
  await btn("展开完整 AI 对话面板", bar).click();
  await waitFocused("设计需求");
  assert.equal(await editor.inputValue(), "调整按钮对比度");
  await action.click();
  await input.fill("只改按钮配色");
  await btn("展开完整 AI 对话面板", bar).click();
  await bar.getByRole("alert").waitFor();
  assert.equal(await input.inputValue(), "只改按钮配色");
  assert.equal(await editor.inputValue(), "调整按钮对比度");
  await btn("关闭画布 AI 对话栏").click();
  await waitFocused("用 AI 优化选区");
  await btn("图层").click();
  await layer(target).click();
  await stage.focus();
  await page.keyboard.press("Shift+d");
  await page.locator(".editor-canvas.is-dev-mode").waitFor();
  assert.equal(await action.count(), 0);
  await page.keyboard.press("Shift+d");
  await checkAction();
  await page.setViewportSize({ width: 970, height: 455 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await stage.focus();
  await page.keyboard.press("Shift+2");
  await page.waitForFunction(
    () =>
      document.querySelector(".selection-overlay")?.getBoundingClientRect()
        .width < 400 && !document.querySelector(".is-camera-moving"),
  );
  await checkAction();
  await action.click();
  await input.fill("");
  await bar.getByLabel("设计助手来源").selectOption("codex");
  await btn("将圆角设为 12", bar).click();
  assert.equal(await input.inputValue(), "将圆角设为 12");
  await shot("short-local");
  const checkClearance = async () => {
    const targetBox = await stage.locator(".selection-overlay").boundingBox();
    const composer = await bar.boundingBox();
    assert.ok(
      composer.y + composer.height <= targetBox.y ||
        composer.y >= targetBox.y + targetBox.height,
      "Composer obscures the selected button",
    );
  };
  await checkClearance();
  assert.equal(
    await bar.evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  await page.setViewportSize({ width: 1300, height: 780 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await btn("AI 设计助手").click();
  // Replay the local Codex endpoint with actual SSE chunks. Block network access
  // to the CLI even if the browser fixture fails to intercept a request.
  await page.evaluate(() => {
    const fetch = window.fetch.bind(window);
    window.fetch = (url, options) => {
      if (url !== "/api/agent/local-codex/chat") return fetch(url, options);
      window.requestedNode = JSON.parse(options.body).selection;
      const body = new ReadableStream({
        start(controller) {
          window.sendPacket = (event, data) => {
            controller.enqueue(
              new TextEncoder().encode(
                "event: " + event + "\ndata: " + JSON.stringify(data) + "\n\n",
              ),
            );
            if (event === "result") controller.close();
          };
          options.signal.addEventListener("abort", () => {
            window.cancelled = true;
            window.sendPacket = undefined;
            controller.error(options.signal.reason);
          });
        },
      });
      return Promise.resolve(
        new Response(body, {
          headers: { "Content-Type": "text/event-stream" },
        }),
      );
    };
  });
  await btn("发送 AI 指令", bar).click();
  await page.waitForFunction(() => Boolean(window.sendPacket));
  assert.equal(await page.evaluate(() => window.requestedNode), target);
  const step = async (event, data, phase, label) => {
    await page.evaluate(
      ([event, data]) => window.sendPacket(event, data),
      [event, data],
    );
    for (const host of [bar, panel]) {
      await host
        .locator('[data-agent-activity="' + phase + '"]')
        .filter({ hasText: label })
        .waitFor();
    }
  };
  const reading = "Codex 正在读取选区并准备改稿…";
  const first = "选中的按钮将使用 12 像素圆角。";
  await step(
    "progress",
    { stage: "processing", message: reading },
    "working",
    reading,
  );
  await step("text_delta", { step: 1, delta: first }, "streaming", "正在回复");
  for (const host of [bar, panel]) {
    await host
      .locator('[data-agent-activity="paused"]')
      .filter({ hasText: "等待后续内容" })
      .waitFor();
    assert.ok((await host.innerText()).includes(first));
    assert.ok(!(await host.innerText()).includes(reading));
  }
  await shot("local-paused");
  await step(
    "text_delta",
    { step: 1, delta: "保持原有文字与跳转。" },
    "streaming",
    "正在回复",
  );
  await btn("停止生成", bar).click();
  await page.waitForFunction(
    () => window.cancelled && !document.querySelector("[data-agent-activity]"),
  );
  await input.waitFor();
  await waitFocused("画布 AI 指令");
  const completed = btn("在侧栏查看完整回复", bar);
  assert.equal(await completed.count(), 0);
  await btn("图层").click();
  await input.fill("这个按钮适合多大的圆角？");
  await btn("发送 AI 指令", bar).click();
  await page.waitForFunction(() => Boolean(window.sendPacket));
  const reply = "建议用 12 像素圆角，和卡片的弧度呼应。";
  await page.evaluate((reply) => {
    window.sendPacket("text_delta", { step: 1, delta: reply });
    window.sendPacket("result", {
      mode: "answer",
      reply,
      summary: reply,
      providerName: "本机 Codex",
      providerId: "local-codex",
      modelUsed: "Codex CLI",
      createdRootIds: [],
    });
  }, reply);
  await completed.filter({ hasText: reply }).waitFor();
  await checkClearance();
  await shot("local-completed");
  await completed.click();
  await panel.getByText(reply, { exact: true }).first().waitFor();
  await waitFocused("设计需求");
  await action.click();
  await input.waitFor();
  assert.equal(await completed.count(), 0);
  await btn("展开完整 AI 对话面板", bar).click();
  await waitFocused("设计需求");
  await page.keyboard.press("Backspace");
  await checkAction();
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpectedCalls, []);
  return {
    before,
    themes: ["dark", "light"],
    draftTransfer: true,
    routeTransfer: true,
    localContextBlocked: true,
    conflictRetained: true,
    readOnly: true,
    keyboardAndClipboardIsolation: true,
    focusRestored: true,
    reducedMotion: true,
    completion: true,
    localReplay: ["progress", "text_delta", "paused", "text_delta", "stopped"],
    errors,
  };
};

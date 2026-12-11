// Pause the actual HTTP model response at deterministic boundaries. The next
// bytes cannot arrive until the browser has inspected the current UI.
async (page, { scenarios } = {}) => {
  const assert = (await import("node:assert/strict")).default;
  const http = await import("node:http");
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const baseline = process.env.FORMA_STREAM_BASELINE === "1";
  const entry = new URL(page.url());
  const origin = entry.protocol === "forma:" ? "forma://app" : entry.origin;
  const dir = path.resolve(
    "output/playwright/agent-live-stream",
    baseline ? "before" : "after",
  );
  await fs.mkdir(dir, { recursive: true });
  const btn = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  const screen = {
    key: "s0",
    title: "春日茶单",
    width: 393,
    height: 852,
    role: "primary",
  };
  const intro = "先排好春茶标题，再加入茶品和价格。";
  const outro = "茶单已经绘制完成。";
  const menu = [
    '<main style="width:393px;height:630px;background:#f8f5ec;color:#213d34;font-family:sans-serif"><header style="padding:36px 25px;background:#24483a;color:#e7e9cf;height:202px"><p style="margin:0 0 36px;font-size:12px;letter-spacing:3px">SHAN CHA · 03</p><h1 style="margin:0;font-size:36px;font-weight:500">春日茶单</h1><p style="font-size:14px">春日限定　/　山茶茶室</p></header><section style="padding:28px 24px">桂花',
    '乌龙　　¥ 28<p style="color:#647669;font-size:13px">清甜花香　·　低温冷泡</p></section><section style="padding:28px 24px">白毫',
    '银针　　¥ 32<p style="color:#647669;font-size:13px">鲜爽回甘　·　福鼎白茶</p></section></main>',
  ];
  const phases = ["intro", "header", "tea", "outro"];
  let holds, index, board, profileId, current, closed;
  const errors = [];
  function reset() {
    index = 0;
    holds = Object.fromEntries(
      phases.map((name) => [
        name,
        { arrived: Promise.withResolvers(), next: Promise.withResolvers() },
      ]),
    );
  }
  function releaseAll() {
    for (const h of Object.values(holds ?? {})) h.next.resolve();
  }
  const provider = http.createServer(async (req, res) => {
    try {
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/v1/models")
        return res.end(
          JSON.stringify({
            object: "list",
            data: [
              {
                id: "deepseek-flash",
                object: "model",
                supported_parameters: ["tools"],
              },
            ],
          }),
        );
      assert.equal(req.url, "/v1/chat/completions");
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { messages, stream } = JSON.parse(Buffer.concat(chunks).toString());
      if (
        messages.some(
          (m) =>
            m.role === "system" &&
            String(m.content).includes("Principal Design Director"),
        )
      ) {
        const scores = {
          visualCopyAlignment: 9,
          typographyCleanliness: 9,
          hierarchyWhitespace: 9,
          domainAuthenticity: 9,
          flowCompleteness: 9,
        };
        return res.end(
          JSON.stringify({
            id: "critic",
            model: "deepseek-flash",
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: JSON.stringify({
                    scores,
                    summary: "页面可用",
                    defects: [],
                  }),
                },
                finish_reason: "stop",
              },
            ],
          }),
        );
      }
      assert.equal(stream, true);
      const at = index++;
      const last = messages.findLast((m) => m.role === "tool");
      const previous = last && JSON.parse(last.content);
      if (previous && at) assert.ok(previous.ok, JSON.stringify(previous));
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const send = (delta, finish_reason = null) =>
        res.write(
          "data: " +
            JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] }) +
            "\n\n",
        );
      const tool = (name, args) =>
        send({
          tool_calls: [
            {
              index: 0,
              id: "stream" + at,
              type: "function",
              function: {
                name,
                arguments:
                  typeof args === "string" ? args : JSON.stringify(args),
              },
            },
          ],
        });
      const more = (args) =>
        send({ tool_calls: [{ index: 0, function: { arguments: args } }] });
      const wait = async (name) => {
        current = name;
        const lock = holds[name];
        lock.arrived.resolve(performance.now());
        await lock.next.promise;
      };
      if (at === 0) {
        send({ content: intro });
        await wait("intro");
        tool("set_design_plan", {
          summary: "一页春季茶单",
          screens: [screen],
          flows: [],
        });
      } else if (at === 1) {
        tool("create_artboard", {
          refId: screen.key,
          name: screen.title,
          width: 393,
          height: 852,
        });
      } else if (at === 2) {
        board = previous.artboardId;
        assert.ok(board);
        const escaped = (s) => JSON.stringify(s).slice(1, -1);
        tool(
          "append_html_section",
          JSON.stringify({
            artboardId: board,
            sectionName: "春茶精选",
            html: menu[0],
          }).slice(0, -2),
        );
        res.once("close", () => closed?.resolve());
        await wait("header");
        if (res.destroyed) return;
        more(escaped(menu[1]));
        await wait("tea");
        if (res.destroyed) return;
        more(escaped(menu[2]) + '"}');
      } else if (at === 3) {
        tool("finish_artboard", { artboardId: board });
      } else if (at === 4) {
        send({ content: outro });
        await wait("outro");
        send({ content: "包含两款茶品，可直接编辑。" });
      } else throw Error("Unexpected request " + at);
      send({}, at < 4 ? "tool_calls" : "stop");
      res.end("data: [DONE]\n\n");
    } catch (e) {
      errors.push(String(e));
      if (!res.headersSent) res.writeHead(500);
      res.end(String(e));
    }
  });
  await new Promise((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const results = [];
  const shot = (name) =>
    page.screenshot({ path: path.join(dir, name + ".png") });
  const arrived = async (name, timeout = 15000) => {
    let timer;
    try {
      return await Promise.race([
        holds[name].arrived.promise,
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Error(
                  "Missing " + name + " after " + current + " " + errors.join(),
                ),
              ),
            timeout,
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    if (entry.protocol !== "forma:") await page.goto(origin);
    const canvas = page.locator(".editor-canvas:visible");
    const live = page.locator(
      ".agent-chat-thread:visible .agent-msg-assistant .agent-msg-text",
    );
    const preview = page.locator("iframe[data-section-preview-artboard]");
    const committed = canvas
      .locator(".design-node")
      .filter({ hasText: "白毫银针" })
      .first();
    for (const [i, theme] of (
      scenarios ?? (baseline ? ["light"] : ["light", "dark"])
    ).entries()) {
      if (i) await page.goto(origin);
      const compact = theme === "dark";
      await page.setViewportSize(
        compact ? { width: 1200, height: 600 } : { width: 1460, height: 960 },
      );
      await btn("新建移动端设计").click();
      await canvas.waitFor();
      if (
        (await page.locator(".app:visible").getAttribute("data-theme")) !==
        theme
      )
        await page
          .getByRole("button", { name: /^切换[浅深]色主题$/ })
          .filter({ visible: true })
          .click();
      const root = canvas
        .locator('.design-node[data-node-type="frame"]')
        .first();
      const id = await root.getAttribute("data-node-id");
      await btn("AI 设计助手").click();
      if (!profileId) {
        await btn("配置模型供应商").click();
        const modal = page.getByRole("dialog", { name: "配置 AI 模型服务" });
        await modal
          .getByRole("button", { name: "自定义兼容网关", exact: true })
          .click();
        await modal
          .getByLabel("自定义 Base URL")
          .fill("http://127.0.0.1:" + provider.address().port + "/v1");
        await modal
          .getByLabel("API Key", { exact: true })
          .fill("test-forma-stream");
        await modal.getByRole("button", { name: "连接并获取模型" }).click();
        await modal.getByLabel("选用模型").selectOption("deepseek-flash");
        const saved = page.waitForResponse(
          (r) =>
            r.request().method() === "POST" &&
            new URL(r.url()).pathname === "/api/agent/profiles",
        );
        await modal.getByRole("button", { name: "保存并启用" }).click();
        profileId = (await (await saved).json()).profile.id;
        await page.keyboard.press("Escape");
        await modal.waitFor({ state: "hidden" });
      }
      await btn("图层").click();
      await page.locator(`[data-layer-id="${id}"]:visible .layer-main`).click();
      await btn("AI 设计助手").click();
      reset();
      const measurements = [];
      const start = async () => {
        await page
          .getByRole("textbox", { name: "设计需求", exact: true })
          .fill("设计一页春季茶单，包含茶品和价格");
        await btn("生成设计").click();
      };
      await start();
      for (const name of phases) {
        const startTime = await arrived(name);
        const text = name === "intro" || name === "outro";
        const target = text
          ? live.filter({ hasText: name === "intro" ? intro : outro })
          : preview
              .contentFrame()
              .locator("#forma-html-root")
              .filter({ hasText: name === "header" ? "春日茶单" : "桂花乌龙" });
        const appeared = await target
          .waitFor({ state: "visible", timeout: baseline ? 950 : 5000 })
          .then(
            () => true,
            (e) => {
              if (!baseline || e.name !== "TimeoutError") throw e;
              return false;
            },
          );
        const ms = Math.round(performance.now() - startTime);
        assert.equal(appeared, !baseline, name);
        if (appeared) {
          if (text) {
            assert.ok(
              await target.evaluate((el) => {
                const s = el
                    .closest(".agent-workspace-scroll")
                    .getBoundingClientRect(),
                  r = el.getBoundingClientRect();
                return r.bottom <= s.bottom + 2 && r.bottom > s.top;
              }),
            );
            assert.doesNotMatch(
              await target.innerText(),
              /artboardId|sectionName|<main|\{"/,
            );
          } else {
            assert.equal(board, id);
            assert.equal(
              await preview.getAttribute("data-section-preview-artboard"),
              id,
            );
            assert.doesNotMatch(
              await target.innerText(),
              name === "header" ? /桂花/ : /白毫/,
            );
            assert.equal(await root.locator(".design-node").count(), 0);
          }
          if (name === "outro") {
            await committed.waitFor();
            assert.equal(await preview.count(), 0);
          }
        }
        await btn("停止生成").waitFor();
        assert.equal(
          await page.getByRole("group", { name: "本轮交付物" }).count(),
          0,
        );
        measurements.push({
          phase: name,
          visibleBeforeRelease: appeared,
          observedMs: ms,
        });
        await shot(theme + "-" + name);
        holds[name].next.resolve();
      }
      const undo = page
        .locator(".agent-undo-bar.harness-direct-bar:visible")
        .getByRole("button", { name: "撤回本轮", exact: true });
      await undo.waitFor();
      await committed.waitFor();
      assert.equal(await preview.count(), 0);
      assert.equal(await page.locator("[data-agent-live-reply]").count(), 0);
      assert.equal(
        await page
          .locator(".agent-chat-thread:visible")
          .getByText(/茶单已经绘制完成。包含两款茶品/)
          .count(),
        1,
      );
      await shot(theme + "-finished");
      await undo.click();
      await committed.waitFor({ state: "detached" });
      assert.equal(await root.locator(".design-node").count(), 0);
      if (!baseline) {
        reset();
        closed = Promise.withResolvers();
        // Drive cancellation via the second designer entry point.
        await canvas.focus();
        await page.keyboard.press(
          process.platform === "darwin" ? "Meta+Enter" : "Control+Enter",
        );
        const bar = page.getByRole("region", { name: "画布 AI 快捷对话栏" });
        await bar
          .getByLabel("画布 AI 指令")
          .fill("设计一页春季茶单，包含茶品和价格");
        await bar.getByRole("button", { name: "发送 AI 指令" }).click();
        await arrived("intro");
        await bar
          .locator(".canvas-agent-progress")
          .filter({ hasText: intro })
          .waitFor();
        holds.intro.next.resolve();
        await arrived("header");
        await preview.waitFor();
        await shot(theme + "-inline");
        await bar.getByRole("button", { name: "停止生成" }).click();
        await preview.waitFor({ state: "detached" });
        await btn("停止生成").waitFor({ state: "hidden" });
        await Promise.race([
          closed.promise,
          new Promise((_, reject) => {
            const t = setTimeout(
              () => reject(Error("Provider was not aborted")),
              5000,
            );
            t.unref();
          }),
        ]);
        closed = undefined;
        releaseAll();
        assert.equal(await root.locator(".design-node").count(), 0);
        assert.equal(await page.locator("[data-agent-live-reply]").count(), 0);
      }
      assert.deepEqual(errors, []);
      results.push({
        theme,
        viewport: page.viewportSize(),
        measurements,
        undoRestoredEmptyBoard: true,
        inlineStreamAndAbort: baseline ? null : true,
      });
      await fs.writeFile(
        path.join(dir, theme + ".json"),
        JSON.stringify(results.at(-1), null, 2) + "\n",
      );
    }
    return results;
  } catch (e) {
    console.error(
      "Browser phase",
      current,
      "provider",
      errors,
      (await page.locator(".agent-workspace-scroll:visible").allInnerTexts())
        .join()
        .slice(-540),
    );
    await shot("failure").catch(() => {});
    throw e;
  } finally {
    releaseAll();
    if (profileId)
      await page.evaluate(
        (id) =>
          fetch("/api/agent/profiles/" + encodeURIComponent(id), {
            method: "DELETE",
          }).then((r) => r.status),
        profileId,
      );
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  }
};

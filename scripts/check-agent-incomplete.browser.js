async (
  page,
  { delivery = false, reload = false, scenarios, captureDownload } = {},
) => {
  const assert = (await import("node:assert/strict")).default;
  const http = await import("node:http");
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  let draftHold;
  const streamDraft = process.env.FORMA_TEST_STREAM_DRAFT !== "0";
  let cancelDraft = false;
  const entry = new URL(page.url());
  const origin = entry.protocol === "forma:" ? "forma://app" : entry.origin;
  const evidenceDir = path.resolve(
    reload
      ? "output/playwright/agent-reload"
      : delivery
        ? "output/playwright/agent-delivery"
        : "output/playwright/agent-incomplete",
  );
  await fs.mkdir(evidenceDir, { recursive: true });
  const screens = ["新春首页", "年货详情", "订单确认", "支付成功"].map(
    (title, i) => ({
      title,
      key: "s" + i,
      width: 393,
      height: 852,
      role: i === 0 ? "primary" : "detail",
    }),
  );
  const plan = {
    summary: "春节四页",
    screens,
    flows: screens
      .slice(1)
      .map((s, i) => ({ from: screens[i].key, to: s.key, trigger: "点击" })),
  };
  const btn = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  let turnStep = 0,
    resuming = false,
    sawSteer = false;
  let boards = [];
  const activeWorkers = new Set();
  let drafts = [];
  let limit = 0,
    coordinatorCalls = 0,
    peak = 0,
    autoResumes = 0;
  const section = (title) =>
    '<section style="width:393px;height:440px;padding:24px;background:#fbe9d7;color:#492313"><h1>' +
    title +
    "</h1><p>新春年货礼遇</p></section>";
  const errors = [];
  let onHeld;
  let held;
  const provider = http.createServer(async (req, res) => {
    try {
      if (req.url === "/v1/models") {
        res.setHeader("Content-Type", "application/json");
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
      }
      assert.equal(req.url, "/v1/chat/completions");
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const { messages } = JSON.parse(Buffer.concat(chunks).toString());
      if (
        messages.some(
          (m) =>
            m.role === "system" &&
            String(m.content).includes("Principal Design Director"),
        )
      ) {
        res.setHeader("Content-Type", "application/json");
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
      if (
        messages.some((m) => String(m.content).includes("[FORMA_PAGE_DRAFT]"))
      ) {
        const input = JSON.parse(messages.at(-1).content);
        const key = input.assigned.key;
        assert.ok(screens.slice(1).some((s) => s.key === key));
        assert.ok(
          !drafts.includes(key),
          "A failed page must return to the coordinator.",
        );
        assert.equal(input.reference.title, screens[0].title);
        assert.ok(input.styleSamples.length);
        drafts.push(key);
        activeWorkers.add(res);
        res.once("close", () => activeWorkers.delete(res));
        peak = Math.max(peak, activeWorkers.size);
        let txt = JSON.stringify({
          sections: [
            { name: input.assigned.title, html: section(input.assigned.title) },
          ],
        });
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        // Hold the first wave until the UI can prove the in-flight count. A
        // replacement can start as soon as the first task is canceled.
        if (limit === 2 && key === "s3") await draftHold.promise;
        if (streamDraft) {
          const split = txt.indexOf("</h1>") + 5;
          assert.ok(split > 5);
          res.write(
            "data: " +
              JSON.stringify({
                choices: [
                  {
                    index: 0,
                    delta: { content: txt.slice(0, split) },
                    finish_reason: null,
                  },
                ],
              }) +
              "\n\n",
          );
          await draftHold.promise;
          txt = txt.slice(split);
        } else {
          await draftHold.promise;
        }
        activeWorkers.delete(res);
        if (res.destroyed) return;
        return res.end(
          "data: " +
            JSON.stringify({
              choices: [
                { index: 0, delta: { content: txt }, finish_reason: null },
              ],
            }) +
            "\n\ndata: " +
            JSON.stringify({
              choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
            }) +
            "\n\ndata: [DONE]\n\n",
        );
      }
      if (
        delivery &&
        !resuming &&
        messages.some((m) =>
          String(m.content).includes("[FORMA_DELIVERY_RESUME]"),
        )
      ) {
        resuming = true;
        turnStep = 0;
        autoResumes++;
      }
      const lastTool = messages.filter((m) => m.role === "tool").at(-1);
      const last = lastTool && JSON.parse(lastTool.content);
      if (last) assert.equal(last.ok, true, JSON.stringify(last));
      sawSteer ||= messages.some(
        (m) =>
          m.role === "user" && String(m.content).includes("已连续多轮未产生"),
      );
      coordinatorCalls++;
      const at = turnStep++;
      if (reload && !resuming && at === 4) {
        onHeld?.(res);
        return; // Refresh while this actual request is in flight.
      }
      let name, args;
      if (!resuming && at === 0) {
        name = "set_design_plan";
        args = plan;
      } else if (limit && at >= 4) {
        const receipt = messages
          .map((m) => String(m.content))
          .findLast((m) =>
            m.includes(limit === 2 ? "双路绘制结果" : "三路绘制结果"),
          );
        if (at === 4) {
          assert.ok(receipt, "Expected the page workers' QA receipt");
          for (const j of [1, 2, 3]) {
            const line = receipt
              .split("\n")
              .find((line) => line.startsWith(screens[j].title + " ("));
            assert.ok(line, receipt);
            boards[j] = line.split(" (")[1].split(")")[0];
            if (cancelDraft && j === 1) assert.match(line, /未完成/);
            else assert.match(line, /已写入 1 个区块，程序检查通过/);
          }
        }
        if (cancelDraft && at === 4) {
          name = "append_html_section";
          args = {
            artboardId: boards[1],
            sectionName: screens[1].title,
            html: section(screens[1].title),
          };
        } else if (cancelDraft && at === 5) {
          name = "finish_artboard";
          args = { artboardId: boards[1] };
        } else if (at === (cancelDraft ? 6 : 4)) {
          name = "wire_prototype";
          args = {
            links: boards.slice(1).map((id, i) => ({
              sourceNodeId: boards[i],
              targetArtboardId: id,
            })),
          };
        }
      } else if (!resuming && at >= 4) {
        name = "inspect_layout";
        args = { rootId: boards[0] };
      } else {
        const index = resuming ? 1 + Math.floor(at / 3) : 0;
        const phase = resuming ? at % 3 : at - 1;
        if (index < 4) {
          const s = screens[index];
          if (phase === 0) {
            name = "create_artboard";
            args = {
              refId: s.key,
              name: s.title,
              width: s.width,
              height: s.height,
            };
          }
          if (phase === 1) {
            boards[index] = last.artboardId;
            name = "append_html_section";
            args = {
              artboardId: boards[index],
              sectionName: s.title,
              html:
                '<section style="width:393px;height:440px;padding:24px;background:#fbe9d7;color:#492313"><h1>' +
                s.title +
                "</h1><p>新春年货礼遇</p></section>",
            };
          }
          if (phase === 2) {
            name = "finish_artboard";
            args = { artboardId: boards[index] };
          }
        } else if (at === 9) {
          name = "wire_prototype";
          args = {
            links: boards.slice(1).map((id, i) => ({
              sourceNodeId: boards[i],
              targetArtboardId: id,
            })),
          };
        }
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const delta = name
        ? {
            tool_calls: [
              {
                index: 0,
                id: "c" + at,
                type: "function",
                function: { name, arguments: JSON.stringify(args) },
              },
            ],
          }
        : { content: "春节四页已完成" };
      for (const [payload, finish_reason] of [
        [delta, null],
        [{}, name ? "tool_calls" : "stop"],
      ])
        res.write(
          "data: " +
            JSON.stringify({
              choices: [{ index: 0, delta: payload, finish_reason }],
            }) +
            "\n\n",
        );
      res.end("data: [DONE]\n\n");
    } catch (error) {
      errors.push(String(error));
      res.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve) => provider.listen(0, "127.0.0.1", resolve));
  let profileId;
  const results = [];
  try {
    await page.setViewportSize({ width: 1200, height: 600 });
    const cold = [];
    const observe = (req) => {
      if (new URL(req.url()).pathname.startsWith("/api/agent/"))
        cold.push(req.url());
    };
    page.on("request", observe);
    await page.goto(origin);
    await btn("新建移动端设计").waitFor();
    await btn("新建移动端设计").click();
    const canvas = page.locator(".editor-canvas:visible");
    await canvas.waitFor();
    assert.deepEqual(cold, []);
    page.off("request", observe);
    for (const [scenarioIndex, scenario] of (
      scenarios ??
      (reload
        ? ["light", "dark", "limited"]
        : delivery
          ? ["light", "dark", "three"]
          : ["light", "dark"])
    ).entries()) {
      const limited = scenario === "limited";
      const theme = limited || scenario === "three" ? "light" : scenario;
      if (scenarioIndex > 0) {
        await page.goto(origin);
        await btn("新建移动端设计").click();
        await canvas.waitFor();
      }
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
          .fill("test-forma-resume");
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
      const layer = page.locator(`[data-layer-id="${id}"]:visible .layer-main`);
      await layer.click();
      await page
        .getByRole("treeitem", { selected: true })
        .filter({ has: layer })
        .waitFor();
      await btn("AI 设计助手").click();
      limit = !delivery
        ? 0
        : scenario === "three"
          ? 3
          : theme === "dark"
            ? 2
            : 0;
      cancelDraft = limit === 2 && process.env.FORMA_TEST_CANCEL_DRAFT !== "0";
      drafts = [];
      draftHold = limit ? Promise.withResolvers() : undefined;
      assert.equal(activeWorkers.size, 0);
      autoResumes = 0;
      peak = 0;
      await btn("选择设计引擎").click();
      const eng = page.getByRole("dialog", { name: "设计引擎" });
      await eng
        .getByLabel("生成请求上限")
        .fill(!limited && (delivery || reload) ? "" : "12");
      await eng
        .getByRole("checkbox", { name: "多 Agent" })
        .setChecked(Boolean(limit));
      if (limit) await eng.getByLabel("并行上限").selectOption(String(limit));
      await page.keyboard.press("Escape");
      turnStep = 0;
      coordinatorCalls = 0;
      resuming = false;
      sawSteer = false;
      boards = [];
      const requests = [];
      const record = (req) => {
        if (new URL(req.url()).pathname === "/api/agent/chat")
          requests.push(req.postDataJSON());
      };
      page.on("request", record);
      await page
        .getByRole("textbox", { name: "设计需求", exact: true })
        .fill(
          delivery
            ? "绘制四页春节年货流程，交付可编辑设计稿和 React 工程"
            : "绘制四页春节年货流程",
        );
      if (reload)
        held = new Promise((r) => {
          onHeld = r;
        });
      await btn("生成设计").click();
      const bar = page.locator(".harness-incomplete-bar:visible");
      if (reload) {
        const waiting = AbortSignal.timeout(25000);
        const deadline = new Promise((_, reject) =>
          waiting.addEventListener(
            "abort",
            () => reject(new Error("等待模型请求进入断点或断开超时")),
            { once: true },
          ),
        );
        const heldResponse = await Promise.race([held, deadline]);
        const closed = new Promise((r) => heldResponse.once("close", r));
        await page
          .getByText("多页计划 1/4", { exact: true })
          .waitFor({ timeout: 25000 });
        const children = root.locator("[data-node-id]");
        const before = await children.evaluateAll((nodes) =>
          nodes.map((n) => n.dataset.nodeId),
        );
        assert.ok(before.length);
        if (theme === "dark") {
          await btn("停止生成").click();
          await bar.waitFor();
        }
        resuming = true;
        turnStep = 0;
        const autoRequest =
          scenario === "light"
            ? page.waitForRequest(
                (r) => new URL(r.url()).pathname === "/api/agent/chat",
                { timeout: 25000 },
              )
            : null;
        await page.reload();
        await Promise.race([closed, deadline]);
        await canvas.waitFor();
        if (autoRequest) await autoRequest;
        await btn("AI 设计助手").click();
        if (scenario === "light") {
          await page
            .getByText("多页计划 4/4", { exact: true })
            .waitFor({ timeout: 25000 });
          await page
            .getByText("春节四页已完成", { exact: true })
            .last()
            .waitFor({ timeout: 25000 });
          assert.equal(
            await page.locator(".agent-msg-user:visible").count(),
            1,
          );
          assert.equal(requests.length, 2);
          assert.equal(requests[1].sessionId, requests[0].sessionId);
          assert.equal(requests[1].prompt, requests[0].prompt);
          assert.equal(requests[1].resumeDesignPlan.screens[0].artboardId, id);
        } else {
          await bar.waitFor({ timeout: 8000 });
          assert.match(await bar.innerText(), /已完成 1\/4 页/);
          assert.equal(requests.length, 1);
          assert.equal(
            await bar.getByRole("button", { name: "继续完成剩余页面" }).count(),
            1,
          );
          if (limited) assert.equal(requests[0].maxModelRequests, 12);
        }
        assert.deepEqual(
          await canvas
            .locator('[data-node-id="' + id + '"] [data-node-id]')
            .evaluateAll((nodes) => nodes.map((n) => n.dataset.nodeId)),
          before,
        );
        await page.screenshot({
          path: path.join(evidenceDir, scenario + ".png"),
        });
        page.off("request", record);
        results.push({
          theme,
          finiteRequestCap: limited ? 12 : null,
          explicitStop: theme === "dark",
          interruptedModelRequestClosed: true,
          userSubmissions: 1,
          generationRequests: requests.length,
          finished: scenario === "light" ? 4 : 1,
          preservedFirstPageNodes: before.length,
          visibleUserTurns: await page
            .locator(".agent-msg-user:visible")
            .count(),
        });
        continue;
      }
      if (delivery) {
        if (limit) {
          await page
            .locator('[data-task-lane="' + limit + '"]')
            .waitFor({ timeout: 30000 });
          await page
            .getByRole("button", { name: "订单确认 · 正在起稿", exact: true })
            .click();
          await page
            .locator(
              '[data-working-artboard-id][data-lane="2"] .canvas-working-bar',
            )
            .waitFor();
          const partials = page.locator(
            "iframe[data-section-preview-artboard]",
          );
          if (streamDraft) {
            await partials.nth(limit - 1).waitFor({ state: "attached" });
            const names = new Set();
            const ids = new Set();
            for (const piece of await partials.all()) {
              const name = await piece
                .contentFrame()
                .locator("#forma-html-root h1")
                .innerText();
              names.add(name);
              ids.add(
                await piece.getAttribute("data-section-preview-artboard"),
              );
              assert.equal(
                await piece
                  .contentFrame()
                  .locator("#forma-html-root p")
                  .count(),
                0,
              );
            }
            assert.deepEqual(
              names,
              new Set(screens.slice(1, limit + 1).map((s) => s.title)),
            );
            assert.equal(ids.size, limit);
            console.error("in-flight worker previews", names);
          }
          await page.screenshot({
            path: path.join(
              evidenceDir,
              limit === 2 ? "parallel.png" : "parallel-3.png",
            ),
          });
          if (cancelDraft) {
            const response = page.waitForResponse((r) =>
              r.url().endsWith("/api/agent/harness/cancel-page-draft"),
            );
            await btn("停止年货详情的并行起稿").click();
            assert.equal((await response).status(), 200);
            if (streamDraft) {
              await partials.nth(1).waitFor({ state: "detached" });
              assert.equal(await partials.count(), 1);
              assert.equal(
                await partials
                  .contentFrame()
                  .locator("#forma-html-root h1")
                  .innerText(),
                "订单确认",
              );
              await page.screenshot({
                path: path.join(evidenceDir, "one-remaining.png"),
              });
              console.error("only 订单确认 remains after cancellation");
            }
          }
          draftHold?.resolve();
        }
        await page
          .getByText("多页计划 4/4", { exact: true })
          .waitFor({ timeout: 45000 });
        assert.deepEqual(errors, []);
        assert.equal(requests.length, 1);
        assert.equal(requests[0].parallelPages, Boolean(limit));
        if (limit) {
          assert.equal(requests[0].parallelPageLimit, limit);
          assert.deepEqual(drafts.slice().sort(), ["s1", "s2", "s3"]);
        }
        assert.equal(new Set(boards).size, 4);
        assert.ok(boards.every(Boolean));
        assert.equal(await bar.count(), 0);
        assert.equal(limit ? peak : autoResumes, limit || 1);
        await page.screenshot({
          path: path.join(evidenceDir, scenario + ".png"),
        });
        const bundle = page.getByRole("group", { name: "本轮交付物" });
        await bundle.waitFor();
        if (limit) assert.equal(turnStep, cancelDraft ? 8 : 6);
        const explanation = bundle.locator(
          "xpath=following-sibling::details[1]",
        );
        assert.equal(await explanation.evaluate((el) => el.open), false);
        await explanation.locator("summary").click();
        assert.equal(await explanation.evaluate((el) => el.open), true);
        await page
          .getByText("春节四页已完成", { exact: true })
          .last()
          .waitFor();
        await explanation.locator("summary").click();
        const save =
          captureDownload ??
          (async (button, target) => {
            const [file] = await Promise.all([
              page.waitForEvent("download"),
              button.click(),
            ]);
            await file.saveAs(target);
          });
        await save(
          bundle.getByRole("button", { name: "下载可编辑设计稿" }),
          path.join(evidenceDir, scenario + ".forma"),
        );
        await save(
          bundle.getByRole("button", { name: "下载 React 工程" }),
          path.resolve("output/playwright/agent-delivery-check.zip"),
        );
        await page
          .locator(".agent-undo-bar.harness-direct-bar:visible")
          .getByRole("button", { name: "撤回本轮", exact: true })
          .click();
        assert.equal(
          await canvas.locator('.design-node[data-node-type="frame"]').count(),
          1,
        );
        page.off("request", record);
        results.push({
          theme,
          dual: limit === 2,
          parallelPageLimit: limit,
          peak,
          draftPages: drafts,
          coordinatorCalls,
          autoResumes,
          canceledDetailDraft: cancelDraft,
          finished: 4,
          submitted: requests.length,
          undoFrames: 1,
        });
        continue;
      }
      await bar.waitFor({ timeout: 25000 });
      assert.deepEqual(errors, []);
      assert.equal(requests[0].selection, id);
      assert.equal(boards[0], id);
      assert.equal(turnStep, 12);
      assert.ok(sawSteer);
      const checkBar = async () => {
        assert.match(await bar.innerText(), /已完成 1\/4 页，剩余 3 页未画完/);
        assert.equal(
          await page
            .locator(".agent-undo-bar.harness-direct-bar:visible")
            .count(),
          0,
        );
        assert.equal(
          await page.locator('[data-incomplete="true"]:visible').innerText(),
          "部分完成",
        );
        return bar.getByRole("button", {
          name: "继续完成剩余页面",
          exact: true,
        });
      };
      let resume = await checkBar();
      assert.ok(
        await bar
          .getByRole("button", { name: "撤回本轮", exact: true })
          .isEnabled(),
      );
      if (theme === "dark") {
        await page.reload();
        await canvas.waitFor();
        await btn("AI 设计助手").click();
        await bar.waitFor();
        resume = await checkBar();
      }
      // Focus an existing completed board to exercise the stale selection at resume time.
      await page.getByRole("button", { name: "新春首页 · 已完成" }).click();
      await resume.scrollIntoViewIfNeeded();
      for (const el of [
        resume,
        bar.getByRole("button", { name: "撤回本轮", exact: true }),
      ]) {
        const box = await el.boundingBox();
        assert.ok(
          box &&
            box.x >= 0 &&
            box.y >= 0 &&
            box.x + box.width <= 1200 &&
            box.y + box.height <= 600,
        );
      }
      const fullyVisible = await bar.evaluate((el) =>
        [el, ...el.querySelectorAll("button")].every((item) => {
          const r = item.getBoundingClientRect();
          return [
            [r.left + 2, r.top + 2],
            [r.right - 3, r.bottom - 3],
          ].every(([x, y]) => item.contains(document.elementFromPoint(x, y)));
        }),
      );
      assert.ok(
        fullyVisible,
        "Both actions and the status must fit the visible panel",
      );
      const buttons = await bar
        .locator("button")
        .evaluateAll((nodes) =>
          nodes.map((n) => n.getBoundingClientRect().top),
        );
      assert.equal(
        buttons[0],
        buttons[1],
        "Resume and undo should share a row at 1200×600",
      );
      const colors = await bar.evaluate((el) => ({
        background: getComputedStyle(el).backgroundColor,
        foreground: getComputedStyle(el.querySelector(".harness-resume"))
          .backgroundColor,
      }));
      assert.equal(
        await page.locator(".app:visible").getAttribute("data-theme"),
        theme,
      );
      await page.screenshot({ path: path.join(evidenceDir, theme + ".png") });
      const children = root.locator("[data-node-id]");
      const before = await children.evaluateAll((nodes) =>
        nodes.map((n) => n.dataset.nodeId),
      );
      assert.ok(before.length > 0);
      resuming = true;
      turnStep = 0;
      await resume.click();
      await page
        .getByText("多页计划 4/4", { exact: true })
        .waitFor({ timeout: 25000 });
      await page.getByText("春节四页已完成", { exact: true }).last().waitFor();
      assert.deepEqual(errors, []);
      assert.equal(requests.length, 2);
      assert.equal(requests[1].selection, null);
      assert.equal(requests[1].selectionCount, 0);
      assert.equal(requests[1].resumeDesignPlan.screens[0].artboardId, id);
      assert.match(
        requests[1].prompt,
        /剩余未画完的画板（年货详情、订单确认、支付成功）/,
      );
      assert.deepEqual(
        await children.evaluateAll((nodes) =>
          nodes.map((n) => n.dataset.nodeId),
        ),
        before,
      );
      assert.equal(new Set(boards).size, 4);
      assert.equal(await bar.count(), 0);
      await page
        .locator(".agent-undo-bar.harness-direct-bar:visible")
        .waitFor();
      await page
        .locator(".agent-undo-bar.harness-direct-bar:visible")
        .getByRole("button", { name: "撤回本轮", exact: true })
        .click();
      await page.getByText("多页计划 1/4", { exact: true }).waitFor();
      await bar.waitFor();
      assert.deepEqual(
        await children.evaluateAll((nodes) =>
          nodes.map((n) => n.dataset.nodeId),
        ),
        before,
      );
      page.off("request", record);
      results.push({
        theme,
        viewport: [1200, 600],
        coldRequests: cold.length,
        stalledAfter: 8,
        steeredAfter: 5,
        remaining: 3,
        resumed: 4,
        afterUndo: 1,
        preservedNodes: before.length,
        colors,
      });
    }
    await fs.writeFile(
      path.join(evidenceDir, "result.json"),
      JSON.stringify(results, null, 2) + "\n",
    );
    return results;
  } finally {
    // Delete the temporary profile from the editor origin, including on failure.
    try {
      if (profileId) {
        const deleted = await page.evaluate(
          (id) =>
            fetch("/api/agent/profiles/" + encodeURIComponent(id), {
              method: "DELETE",
            }).then((response) => response.status),
          profileId,
        );
        assert.equal(deleted, 200, "Could not remove the QA model profile");
      }
    } finally {
      draftHold?.resolve();
      provider.closeAllConnections();
      await new Promise((resolve) => provider.close(resolve));
    }
  }
};

async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const http = await import("node:http");
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const origin = new URL(page.url()).origin;
  const evidenceDir = path.resolve("output/playwright/agent-incomplete");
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
  const errors = [];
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
      const lastTool = messages.filter((m) => m.role === "tool").at(-1);
      const last = lastTool && JSON.parse(lastTool.content);
      if (last) assert.equal(last.ok, true, JSON.stringify(last));
      sawSteer ||= messages.some(
        (m) =>
          m.role === "user" && String(m.content).includes("已连续多轮未产生"),
      );
      const at = turnStep++;
      let name, args;
      if (!resuming && at === 0) {
        name = "set_design_plan";
        args = plan;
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
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") {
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
      turnStep = 0;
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
        .fill("绘制四页春节年货流程");
      await btn("生成设计").click();
      const bar = page.locator(".harness-incomplete-bar:visible");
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
    if (profileId)
      await page.request.delete(origin + "/api/agent/profiles/" + profileId);
    provider.closeAllConnections();
    await new Promise((resolve) => provider.close(resolve));
  }
};

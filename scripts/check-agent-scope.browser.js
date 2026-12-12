async (page) => {
  // Use the project's test runner with a NEW isolated FORMA_AGENT_CONFIG_DIR.
  const http = await import("node:http");
  const assert = (await import("node:assert/strict")).default;
  const { createRequire } = await import("node:module");
  const { resolve } = await import("node:path");
  const fs = await import("node:fs/promises");
  const { unzipSync, strFromU8 } = createRequire(resolve("package.json"))(
    "fflate",
  );
  const appOrigin = new URL(page.url()).origin;
  assert.equal(new URL(appOrigin).hostname, "127.0.0.1");
  const button = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  const state = async () => {
    await page.getByLabel("文件菜单", { exact: true }).last().click();
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      button("保存本地副本 (.forma)").click(),
    ]);
    const doc = JSON.parse(
      strFromU8(unzipSync(await fs.readFile(await d.path()))["document.json"]),
    );
    return {
      revision: doc.revision,
      texts: Object.fromEntries(
        doc.nodes
          .filter((n) =>
            ["mkt-brand-name", "mkt-nav-link-0", "mkt-nav-link-1"].includes(
              n.id,
            ),
          )
          .map((n) => [n.id, n.text]),
      ),
    };
  };
  const beforeOrigin = await (
    await page.request.get(appOrigin + "/api/agent/status")
  ).json();
  assert.equal(
    beforeOrigin.configured,
    false,
    "Use a disposable profile directory",
  );
  let calls = 0;
  const trace = [];
  let injected = false;
  const sendJson = (res, status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  const callId = () => "call_" + Math.random().toString(36).slice(2, 10);

  function writeSseChunk(res, delta, finishReason = null) {
    res.write(
      `data: ${JSON.stringify({
        choices: [{ index: 0, delta, finish_reason: finishReason }],
      })}\n\n`,
    );
  }

  function sendStreamedTurn(res, { reasoning, toolCalls, content }) {
    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8" });
    if (reasoning) {
      writeSseChunk(res, { reasoning_content: reasoning });
    }
    if (toolCalls?.length) {
      toolCalls.forEach((tc, idx) => {
        writeSseChunk(res, {
          tool_calls: [
            {
              index: idx,
              id: tc.id,
              type: "function",
              function: {
                name: tc.name,
                arguments: JSON.stringify(tc.args),
              },
            },
          ],
        });
      });
      writeSseChunk(res, {}, "tool_calls");
    } else {
      if (content) writeSseChunk(res, { content });
      writeSseChunk(res, {}, "stop");
    }
    res.end("data: [DONE]\n\n");
  }
  const mockServer = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    if (req.method === "GET" && url.pathname === "/v1/models") {
      return sendJson(res, 200, {
        object: "list",
        data: [
          {
            id: "deepseek-flash",
            object: "model",
            context_window: 128000,
            max_output_tokens: 8192,
            supported_parameters: ["tools", "reasoning"],
          },
        ],
      });
    }
    if (req.method === "POST" && url.pathname === "/v1/chat/completions") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      const tools = (body.tools ?? []).map((t) => t.function.name);
      trace.push({
        mutate: tools.includes("mutate_nodes"),
        toolFeedback: body.messages
          ?.filter((m) => m.role === "tool")
          .map((m) => String(m.content).slice(0, 280)),
      });

      calls++;
      if (!injected && tools.includes("mutate_nodes") && (injected = true))
        return sendStreamedTurn(res, {
          toolCalls: [
            {
              id: callId(),
              name: "mutate_nodes",
              args: {
                summary: "模拟模型选错图层",
                edits: [
                  {
                    op: "update",
                    id: "mkt-brand-name",
                    patch: { text: "越界测试" },
                  },
                ],
              },
            },
          ],
        });
      return sendStreamedTurn(res, { content: "已结束测试。" });
    }
    return sendJson(res, 404, {});
  });
  await new Promise((r) => mockServer.listen(0, "127.0.0.1", r));
  const mockBaseUrl = "http://127.0.0.1:" + mockServer.address().port + "/v1";
  let savedProfileId;
  try {
    await page.goto(appOrigin + "/?example=aura-showcase");
    await button("AI 设计助手").click();
    await button("配置模型供应商").click();
    const modelModal = page.getByRole("dialog", { name: "配置 AI 模型服务" });
    await modelModal.waitFor();
    await modelModal
      .getByRole("button", { name: "自定义兼容网关", exact: true })
      .click();
    await modelModal.getByLabel("自定义 Base URL").fill(mockBaseUrl);
    await modelModal
      .getByLabel("API Key", { exact: true })
      .fill("sk-harness-e2e");
    await modelModal.getByRole("button", { name: "连接并获取模型" }).click();
    const detectCard = modelModal.locator(".agent-detect-card");
    await detectCard.getByLabel("选用模型").waitFor();
    await detectCard.getByLabel("选用模型").selectOption("deepseek-flash");
    const [createRes] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          new URL(r.url()).pathname === "/api/agent/profiles",
      ),
      modelModal.getByRole("button", { name: "保存并启用" }).click(),
    ]);
    savedProfileId = (await createRes.json()).profile.id;
    await page.keyboard.press("Escape");
    await modelModal.waitFor({ state: "hidden" });
    await button("图层").click();
    const search = page.getByLabel("搜索图层", { exact: true });
    await search.fill("导航 ·");
    const row = (k) =>
      page.locator('[data-layer-id="mkt-nav-link-' + k + '"] .layer-main');
    await row(0).click();
    await row(1).click({ modifiers: ["ControlOrMeta"] });
    const selected = await page
      .locator(".editor-canvas .design-node.selected")
      .evaluateAll((items) => items.map((n) => n.dataset.nodeId));
    assert.deepEqual(selected.sort(), ["mkt-nav-link-0", "mkt-nav-link-1"]);
    const before = await state();
    await button("AI 设计助手").click();
    const wire = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname === "/api/agent/chat") {
        const { selection, selectionCount, selectionIds } = r.postDataJSON();
        wire.push({ selection, selectionCount, selectionIds });
      }
    });
    await page
      .getByRole("textbox", { name: "设计需求", exact: true })
      .fill("只把已选的两个导航文字改为大写，不要修改其他图层。");
    const enabled = button("生成设计");
    await enabled.click();
    await page
      .getByText("已结束测试。", { exact: false })
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    await enabled.waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
    assert.ok(calls > 0, "mock not invoked");
    const after = await state();
    assert.ok(
      injected && calls >= 2,
      "Expected rejected tool call followed by a model response",
    );
    assert.deepEqual(wire[0].selectionIds.slice().sort(), selected);
    assert.equal(wire[0].selectionCount, 2);
    assert.deepEqual(
      after,
      before,
      "A rejected edit must not save a new revision",
    );
    assert.ok(
      trace.some((entry) =>
        entry.toolFeedback.some((text) => text.includes('"ok":false')),
      ),
      "Missing scope rejection",
    );
    return {
      selected,
      wire,
      calls,
      before,
      after,
      trace,
      context: (
        await page.locator(".agent-chat-thread:visible").allInnerTexts()
      )
        .join(" ")
        .slice(-310),
    };
  } finally {
    // Delete the temporary profile from the editor origin, including on failure.
    try {
      if (savedProfileId) {
        const deleted = await page.evaluate(
          (id) =>
            fetch("/api/agent/profiles/" + encodeURIComponent(id), {
              method: "DELETE",
            }).then((response) => response.status),
          savedProfileId,
        );
        assert.equal(deleted, 200, "Could not remove the QA model profile");
      }
    } finally {
      await new Promise((r) => mockServer.close(r));
    }
  }
};

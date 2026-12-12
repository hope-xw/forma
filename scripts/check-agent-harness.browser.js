async (launcherPage) => {
  const assert = (await import("node:assert/strict")).default;
  const fs = await import("node:fs/promises");
  const http = await import("node:http");
  const path = await import("node:path");
  const { setTimeout: delay } = await import("node:timers/promises");

  const repoRoot =
    process.env.FORMA_REPO_ROOT ?? process.env.INIT_CWD ?? process.cwd();
  const evidenceDir = path.join(repoRoot, "output/playwright/agent-harness");
  await fs.mkdir(evidenceDir, { recursive: true });

  const retinaCtx = await launcherPage
    .context()
    .browser()
    .newContext({
      viewport: { width: 1460, height: 960 },
      deviceScaleFactor: 2,
    });
  const page = await retinaCtx.newPage();
  page.setDefaultTimeout(10000);

  const appOrigin = new URL(launcherPage.url()).origin;
  const button = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();

  async function setTheme(mode) {
    const current = await page.locator(".app").getAttribute("data-theme");
    if (current !== mode) {
      await page.getByRole("button", { name: /^切换[浅深]色主题$/ }).click();
      await page.locator(`.app[data-theme="${mode}"]`).waitFor();
      await delay(220);
    }
  }

  const readJson = async (req) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    return raw ? JSON.parse(raw) : {};
  };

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

  // Gate so browser test can inspect live progressive UI + Working HUD between Section 1 and Section 2
  let section2Gate = Promise.withResolvers();
  let section1Committed = Promise.withResolvers();

  const serverState = {
    llmCalls: 0,
    createdArtboardId: null,
    promoSectionId: null,
    turn1SkillActivated: false,
    turn2SawLedger: false,
    turn2SawManualDiff: false,
  };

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
      serverState.llmCalls++;
      const body = await readJson(req);
      const messages = body.messages ?? [];
      const systemText = messages
        .filter((m) => m.role === "system")
        .map((m) => String(m.content ?? ""))
        .join("\n");
      const userMsgs = messages.filter((m) => m.role === "user");
      const lastUserText = String(userMsgs.at(-1)?.content ?? "");
      const toolMsgs = messages.filter((m) => m.role === "tool");

      // Parse tool results in the current turn
      const lastUserIdx = messages.findLastIndex((m) => m.role === "user");
      const turnToolMsgs = messages
        .slice(lastUserIdx + 1)
        .filter((m) => m.role === "tool");
      const parsedTurnTools = turnToolMsgs.map((m) => {
        try {
          return JSON.parse(String(m.content ?? "{}"));
        } catch {
          return {};
        }
      });

      // Turn 2: surgical edit preserving manual edits
      if (lastUserText.includes("12.12 狂欢补贴")) {
        if (systemText.includes("## Node Ledger")) {
          serverState.turn2SawLedger = true;
        }
        if (systemText.includes("## ManualEditDiff")) {
          serverState.turn2SawManualDiff = true;
        }
        if (turnToolMsgs.length === 0) {
          return sendStreamedTurn(res, {
            reasoning:
              "先查询当前画板中的补贴标题节点 ID，确保只更新补贴标题而不破坏设计师手动修改的图层。",
            toolCalls: [
              {
                id: callId(),
                name: "search_nodes",
                args: { query: "百亿补贴" },
              },
            ],
          });
        }
        if (turnToolMsgs.length === 1) {
          const found = parsedTurnTools[0]?.nodes ?? [];
          const target = found.find(
            (n) =>
              n.type === "text" && String(n.text ?? "").includes("官方直降"),
          ) ??
            found.find((n) => n.type === "text") ??
            found[0] ?? { id: serverState.promoSectionId };
          return sendStreamedTurn(res, {
            reasoning: `定位到目标节点 ${target.id}，执行 mutate_nodes 局部更新。`,
            toolCalls: [
              {
                id: callId(),
                name: "mutate_nodes",
                args: {
                  summary: "将补贴标题更新为「12.12 狂欢补贴」",
                  edits: [
                    {
                      op: "update",
                      id: target.id,
                      patch: { text: "12.12 狂欢补贴 · 官方直降" },
                    },
                  ],
                },
              },
            ],
          });
        }
        return sendStreamedTurn(res, {
          content:
            "已将百亿补贴横幅标题更新为「12.12 狂欢补贴 · 官方直降」，并保留了你的手动修改。",
        });
      }

      // Turn 1: Progressive multi-section Taobao mobile homepage on reused iPhone 16
      if (turnToolMsgs.length === 0) {
        return sendStreamedTurn(res, {
          reasoning:
            "用户希望在当前空白 iPhone 16 画板设计淘宝移动端首页。先按需激活内置设计系统技能，然后复用空白画板逐区块渐进绘制。",
          toolCalls: [
            {
              id: callId(),
              name: "activate_skill",
              args: { name: "forma-design-system-craft" },
            },
          ],
        });
      }
      if (turnToolMsgs.length === 1) {
        serverState.turn1SkillActivated = parsedTurnTools[0]?.ok === true;
        return sendStreamedTurn(res, {
          reasoning:
            "已载入设计规范技能。调用 create_artboard 自动复用当前居中的空白 iPhone 16（393×852）画板，规划 3 个核心楼层。",
          toolCalls: [
            {
              id: callId(),
              name: "create_artboard",
              args: {
                refId: "taobao-home",
                name: "淘宝移动端首页",
                width: 393,
                height: 852,
                fill: "#F5F5F7",
                layout: "column",
                gap: 12,
                padding: 0,
                estimatedSections: 3,
              },
            },
          ],
        });
      }
      if (turnToolMsgs.length === 2) {
        serverState.createdArtboardId = parsedTurnTools[1]?.artboardId;
        return sendStreamedTurn(res, {
          reasoning: "绘制第 1 个区块：淘宝顶部搜索栏与金刚快捷导航。",
          toolCalls: [
            {
              id: callId(),
              name: "append_html_section",
              args: {
                artboardId: serverState.createdArtboardId,
                sectionName: "顶部搜索与金刚导航",
                html: [
                  '<section style="display:flex;flex-direction:column;gap:14px;padding:18px 16px 16px;background:linear-gradient(135deg,#FF5000 0%,#FF7A1A 100%);width:393px;box-sizing:border-box">',
                  '  <div style="display:flex;align-items:center;justify-content:space-between">',
                  '    <span data-forma-name="品牌标题" style="font-size:20px;font-weight:800;color:#FFFFFF;letter-spacing:-0.02em">淘宝精选</span>',
                  '    <span style="font-size:12px;font-weight:600;color:#FFF4ED;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,0.2)">满300减50</span>',
                  "  </div>",
                  '  <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-radius:999px;background:#FFFFFF">',
                  '    <span style="font-size:13px;color:#6B7280">搜索好物 / 冬季保暖好物</span>',
                  '    <span style="font-size:12px;font-weight:700;color:#FFFFFF;background:#FF5000;padding:4px 12px;border-radius:999px">搜索</span>',
                  "  </div>",
                  '  <div style="display:flex;gap:8px;justify-content:space-between">',
                  '    <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:12px;background:rgba(255,255,255,0.16)"><span data-icon="shopping-bag" data-size="18" data-color="#FFFFFF"></span><span style="font-size:11px;font-weight:600;color:#FFFFFF">天猫超市</span></div>',
                  '    <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:12px;background:rgba(255,255,255,0.16)"><span data-icon="flame" data-size="18" data-color="#FFFFFF"></span><span style="font-size:11px;font-weight:600;color:#FFFFFF">聚划算</span></div>',
                  '    <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:12px;background:rgba(255,255,255,0.16)"><span data-icon="zap" data-size="18" data-color="#FFFFFF"></span><span style="font-size:11px;font-weight:600;color:#FFFFFF">百亿补贴</span></div>',
                  '    <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border-radius:12px;background:rgba(255,255,255,0.16)"><span data-icon="gift" data-size="18" data-color="#FFFFFF"></span><span style="font-size:11px;font-weight:600;color:#FFFFFF">领券中心</span></div>',
                  "  </div>",
                  "</section>",
                ].join(""),
                css: "",
              },
            },
          ],
        });
      }
      if (turnToolMsgs.length === 3) {
        // Section 1 is now committed on canvas; wait for browser test to verify mid-stream HUD & capture screenshot 01
        section1Committed.resolve();
        await Promise.race([section2Gate.promise, delay(7000)]);
        return sendStreamedTurn(res, {
          reasoning:
            "区块 1 高度测量完毕，继续追加第 2 个区块：百亿补贴与限时秒杀横幅。",
          toolCalls: [
            {
              id: callId(),
              name: "append_html_section",
              args: {
                artboardId: serverState.createdArtboardId,
                sectionName: "百亿补贴横幅",
                html: [
                  '<section style="display:flex;flex-direction:column;gap:10px;padding:0 14px;width:393px;box-sizing:border-box">',
                  '  <div style="display:flex;flex-direction:column;gap:8px;padding:16px;border-radius:16px;background:linear-gradient(135deg,#1E1B4B 0%,#4338CA 100%)">',
                  '    <div style="display:flex;align-items:center;justify-content:space-between">',
                  '      <strong data-forma-name="补贴主标题" style="font-size:17px;font-weight:700;color:#FFFFFF">百亿补贴 · 官方直降</strong>',
                  '      <span style="font-size:11px;font-weight:700;color:#FEF08A;padding:3px 8px;border-radius:8px;background:rgba(255,255,255,0.14)">限时 02:18:45</span>',
                  "    </div>",
                  '    <p style="font-size:12px;color:#E0E7FF;margin:0">大牌数码与美妆直降 30%，官方正品保障免息分期</p>',
                  "  </div>",
                  "</section>",
                ].join(""),
                css: "",
              },
            },
          ],
        });
      }
      if (turnToolMsgs.length === 4) {
        serverState.promoSectionId = parsedTurnTools[3]?.sectionNodeId ?? null;
        return sendStreamedTurn(res, {
          reasoning: "继续追加第 3 个区块：猜你喜欢双列商品精选卡片。",
          toolCalls: [
            {
              id: callId(),
              name: "append_html_section",
              args: {
                artboardId: serverState.createdArtboardId,
                sectionName: "猜你喜欢商品流",
                html: [
                  '<section style="display:flex;flex-direction:column;gap:10px;padding:0 14px 16px;width:393px;box-sizing:border-box">',
                  '  <div style="display:flex;align-items:center;justify-content:space-between">',
                  '    <strong style="font-size:15px;font-weight:700;color:#111827">猜你喜欢</strong>',
                  '    <span style="font-size:12px;color:#FF5000">每日好货推荐</span>',
                  "  </div>",
                  '  <div style="display:flex;gap:10px">',
                  '    <div style="flex:1;display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:14px;background:#FFFFFF">',
                  '      <div style="height:88px;border-radius:10px;background:linear-gradient(135deg,#FDE68A,#F59E0B)"></div>',
                  '      <strong style="font-size:13px;color:#111827">降噪蓝牙耳机 Pro</strong>',
                  '      <span style="font-size:15px;font-weight:800;color:#FF5000">¥ 329</span>',
                  "    </div>",
                  '    <div style="flex:1;display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:14px;background:#FFFFFF">',
                  '      <div style="height:88px;border-radius:10px;background:linear-gradient(135deg,#BFDBFE,#3B82F6)"></div>',
                  '      <strong style="font-size:13px;color:#111827">极简手冲咖啡壶</strong>',
                  '      <span style="font-size:15px;font-weight:800;color:#FF5000">¥ 189</span>',
                  "    </div>",
                  "  </div>",
                  "</section>",
                ].join(""),
                css: "",
              },
            },
          ],
        });
      }
      if (turnToolMsgs.length === 5) {
        return sendStreamedTurn(res, {
          reasoning: "全部 3 个楼层已落地画布，检查布局并收尾画板。",
          toolCalls: [
            {
              id: callId(),
              name: "inspect_layout",
              args: { rootId: serverState.createdArtboardId },
            },
            {
              id: callId(),
              name: "finish_artboard",
              args: {
                artboardId: serverState.createdArtboardId,
                summary: "已完成淘宝移动端首页 3 个核心楼层",
              },
            },
          ],
        });
      }
      return sendStreamedTurn(res, {
        content:
          "已在你的 iPhone 16 画板上直接完成「淘宝移动端首页」绘制，包含顶部搜索与金刚导航、百亿补贴横幅及猜你喜欢双列商品流，所有图层可直接点击编辑或一键 ⌘Z 撤回。",
      });
    }

    res.writeHead(404).end();
  });

  await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const { port: mockPort } = mockServer.address();
  const mockBaseUrl = `http://127.0.0.1:${mockPort}/v1`;
  let savedProfileId = null;

  const metrics = {
    coldAgentRequests: 0,
    reusedEmptyIphone16: false,
    midStreamProgressiveObserved: false,
    workingHudObserved: false,
    noLegacyAcceptGate: false,
    noPermanentSkillDrawer: false,
    singleStepUndoAndRedoVerified: false,
    turn2ManualDiffPreserved: false,
    reloadSessionPersisted: false,
    darkThemeOverflowFree: false,
    exportZipBytes: 0,
  };

  try {
    // STEP 0: Verify 0 cold-start /api/agent/* requests & start from centered blank iPhone 16
    const coldUrls = [];
    const onColdReq = (r) => {
      try {
        const u = new URL(r.url());
        if (u.origin === appOrigin && u.pathname.startsWith("/api/agent/")) {
          coldUrls.push(u.pathname);
        }
      } catch {
        /* ignore */
      }
    };
    await page.goto(appOrigin + "/");
    await page.evaluate(() => {
      localStorage.removeItem("forma.agent.configured-hint");
      localStorage.removeItem("forma.agent.local-codex");
    });
    page.on("request", onColdReq);
    await page.goto(appOrigin + "/");
    await page.locator(".workspace-home").waitFor();
    await delay(250);
    metrics.coldAgentRequests = coldUrls.length;
    assert.deepEqual(
      coldUrls,
      [],
      "Cold start must make 0 /api/agent/* requests",
    );
    page.off("request", onColdReq);

    // Click "新建移动端设计" (creates centered blank iPhone 16 393×852, matching user screenshot)
    await page.getByRole("button", { name: /新建移动端设计/ }).click();
    const canvas = page.locator(".editor-canvas");
    await canvas.waitFor();
    const initialBoard = canvas
      .locator('.design-node[data-node-type="frame"]')
      .first();
    await initialBoard.waitFor();
    const initialBoardId = await initialBoard.getAttribute("data-node-id");
    assert.ok(initialBoardId, "Expected centered blank iPhone 16 artboard");
    // Clear selection so canvas matches user's screenshot state
    await canvas.click({ position: { x: 20, y: 20 } });

    // STEP 1: Open AI panel & configure mock deepseek-flash provider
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

    // Verify permanent "本轮技能" drawer is removed
    metrics.noPermanentSkillDrawer =
      (await page.locator(".agent-turn-skills").count()) === 0;
    assert.equal(
      metrics.noPermanentSkillDrawer,
      true,
      "Legacy permanent .agent-turn-skills drawer must not be rendered",
    );

    // STEP 2: Send user's exact prompt & inspect LIVE progressive generation
    await setTheme("light");
    await page
      .getByRole("textbox", { name: "设计需求", exact: true })
      .fill("设计一个淘宝移动端首页");
    await button("生成设计").click();

    // Wait for Section 1 to land on the live canvas BEFORE Section 2 starts
    await section1Committed.promise;
    await canvas.getByText("淘宝精选", { exact: true }).first().waitFor();
    await canvas.getByText("天猫超市", { exact: true }).first().waitFor();
    const workingHud = page.getByTestId("canvas-working-hud");
    await workingHud.waitFor();
    await page.locator(".harness-timeline").first().waitFor();

    const section2PresentMidStream = await canvas
      .getByText("百亿补贴 · 官方直降", { exact: true })
      .count();
    const cannedLoopCount = await page
      .locator(".left-panel")
      .getByText("正在理解当前画布与设计规范…")
      .count();
    metrics.midStreamProgressiveObserved =
      section2PresentMidStream === 0 && cannedLoopCount === 0;
    metrics.workingHudObserved =
      (await workingHud.locator(".canvas-working-bar").count()) >= 1 &&
      (await workingHud.locator(".canvas-working-dots i").count()) === 6;

    assert.equal(
      metrics.midStreamProgressiveObserved,
      true,
      "Section 1 must appear live before Section 2 without canned progress loop",
    );
    assert.equal(
      metrics.workingHudObserved,
      true,
      "CanvasWorkingHud blue-dot bar must be visible during live drawing",
    );

    // Capture 2x Retina Light Screenshot 01: Live Progressive Generation + Working HUD
    await page.screenshot({
      path: path.join(evidenceDir, "01-harness-progressive-live-light.png"),
    });

    // Release Section 2 -> Section 3 -> Finish
    section2Gate.resolve();
    await canvas
      .getByText("降噪蓝牙耳机 Pro", { exact: true })
      .first()
      .waitFor({
        timeout: 12000,
      });
    await workingHud.waitFor({ state: "hidden", timeout: 10000 });
    await page.getByText("已写入画布", { exact: true }).first().waitFor();

    // STEP 3: Verify Direct-to-Canvas (no forced Accept HUD/modal) & reused empty iPhone 16
    assert.equal(
      serverState.createdArtboardId,
      initialBoardId,
      "Unique centered empty iPhone 16 artboard must be reused in place",
    );
    metrics.reusedEmptyIphone16 = true;
    const legacyProposalCount = await page
      .locator(".agent-panel-root .proposal, .canvas-agent-hud")
      .count();
    metrics.noLegacyAcceptGate = legacyProposalCount === 0;
    assert.equal(
      metrics.noLegacyAcceptGate,
      true,
      "Built-in AI must write Direct-to-Canvas without forced Accept HUD or modal",
    );
    assert.equal(
      serverState.turn1SkillActivated,
      true,
      "L2 skill activation must succeed on demand",
    );

    // Capture 2x Retina Light Screenshot 02: Direct-to-Canvas Completed + Turn Rollback
    await page.screenshot({
      path: path.join(evidenceDir, "02-harness-direct-completed-light.png"),
    });

    // STEP 4: Single-Step Undo (Cmd+Z) undoes ALL 3 sections in 1 step; Redo restores them
    await canvas.focus();
    await page.keyboard.press(
      process.platform === "darwin" ? "Meta+z" : "Control+z",
    );
    await canvas
      .getByText("淘宝精选", { exact: true })
      .first()
      .waitFor({ state: "detached" });
    assert.equal(await canvas.getByText("降噪蓝牙耳机 Pro").count(), 0);
    await page.keyboard.press(
      process.platform === "darwin" ? "Shift+Meta+z" : "Shift+Control+z",
    );
    await canvas.getByText("淘宝精选", { exact: true }).first().waitFor();
    await canvas
      .getByText("降噪蓝牙耳机 Pro", { exact: true })
      .first()
      .waitFor();
    metrics.singleStepUndoAndRedoVerified = true;

    // STEP 5: Manual Edit + Turn 2 (ManualEditDiff + Node Ledger) + Persistent Reload
    const brandNode = canvas
      .locator('.design-node[data-node-type="text"]', { hasText: "淘宝精选" })
      .first();
    await brandNode.dblclick();
    const inlineEditor = page.locator(".inline-text-editor").first();
    await inlineEditor.waitFor();
    await page.keyboard.press(
      process.platform === "darwin" ? "Meta+a" : "Control+a",
    );
    await page.keyboard.type("淘宝严选旗舰");
    await page.keyboard.press("Escape");
    await canvas.getByText("淘宝严选旗舰", { exact: true }).first().waitFor();
    await canvas.click({ position: { x: 20, y: 20 } });

    await page
      .getByRole("textbox", { name: "设计需求", exact: true })
      .fill("把百亿补贴横幅标题改成「12.12 狂欢补贴」并保持我的手动改动");
    await button("生成设计").click();
    await canvas
      .getByText("12.12 狂欢补贴 · 官方直降", { exact: true })
      .first()
      .waitFor({ timeout: 10000 });
    await canvas.getByText("淘宝严选旗舰", { exact: true }).first().waitFor();
    assert.equal(
      serverState.turn2SawLedger,
      true,
      "Turn 2 must send Node Ledger",
    );
    assert.equal(
      serverState.turn2SawManualDiff,
      true,
      "Turn 2 must send ManualEditDiff",
    );
    metrics.turn2ManualDiffPreserved = true;

    // Open SessionSwitcher and verify 2-turn record
    await button("切换对话会话").click();
    const switcher = page.getByRole("group", { name: "对话会话" });
    await switcher.waitFor();
    await switcher.getByText(/2 轮/).first().waitFor();
    await page.keyboard.press("Escape");
    await switcher.waitFor({ state: "hidden" });

    // Wait for persistence & reload page -> assert IndexedDB multi-turn session restored
    await delay(300);
    await page.reload();
    await canvas.waitFor();
    await button("AI 设计助手").click();
    await page.getByText("设计一个淘宝移动端首页", { exact: true }).waitFor();
    await page
      .getByText("把百亿补贴横幅标题改成「12.12 狂欢补贴」并保持我的手动改动", {
        exact: true,
      })
      .waitFor();
    metrics.reloadSessionPersisted = true;

    // STEP 6: Dark Theme 2x Retina visual verification & zero overflow
    await setTheme("dark");
    await page.locator(".agent-call-details summary").first().click();
    await delay(180);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(
      overflow,
      false,
      "Dark theme must have zero horizontal overflow",
    );
    metrics.darkThemeOverflowFree = true;
    await page.screenshot({
      path: path.join(evidenceDir, "03-harness-multiturn-dark.png"),
    });

    // STEP 7: Export React project ZIP from real UI for verify-exports.mjs
    await setTheme("light");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button("导出 React 项目").click(),
    ]);
    const exportPath = path.join(
      repoRoot,
      "output/playwright/agent-harness-check.zip",
    );
    await fs.mkdir(path.dirname(exportPath), { recursive: true });
    await download.saveAs(exportPath);
    const stat = await fs.stat(exportPath);
    assert.ok(stat.size > 1000, "Exported React ZIP must be non-empty");
    metrics.exportZipBytes = stat.size;

    return metrics;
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
      await new Promise((resolve) => mockServer.close(resolve));
      await retinaCtx.close();
    }
  }
};

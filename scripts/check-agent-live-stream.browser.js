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
  const continuation = "两款茶都用冷泡。";
  const outro = "茶单已经绘制完成。";
  const menu = [
    '<main style="width:393px;height:630px;background:#f8f5ec;color:#213d34;font-family:sans-serif"><header style="padding:36px 25px;background:#24483a;color:#e7e9cf;height:202px"><p style="margin:0 0 36px;font-size:12px;letter-spacing:3px">SHAN CHA · 03</p><h1 style="margin:0;font-size:36px;font-weight:500">春日茶单</h1><p style="font-size:14px">春日限定　/　山茶茶室</p></header><section style="padding:28px 24px">桂花',
    '乌龙　　¥ 28<p style="color:#647669;font-size:13px">清甜花香　·　低温冷泡</p></section><section style="padding:28px 24px">白毫',
    '银针　　¥ 32<p style="color:#647669;font-size:13px">鲜爽回甘　·　福鼎白茶</p></section></main>',
  ];
  const phases = [
    "intro",
    "header",
    "tea",
    ...(baseline ? [] : ["native"]),
    "outro",
  ];
  const lastStep = baseline ? 4 : 5;
  let holds, index, board, profileId, current, closed;
  const errors = [];
  function reset(extraPhases = []) {
    index = 0;
    holds = Object.fromEntries(
      [...phases, ...extraPhases].map((name) => [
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
        lock.wallTime = Date.now();
        lock.arrived.resolve(performance.now());
        await lock.next.promise;
      };
      if (at === 0) {
        if (holds.initial) await wait("initial");
        send({ content: intro });
        await wait("intro");
        if (holds.thought) {
          send({ reasoning_content: "分段测试思考事件" });
          await wait("thought");
          send({ content: continuation });
          await wait("continued");
        }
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
      } else if (!baseline && at === 3) {
        // A complete tool input with no incremental HTML, as with CLI tools.
        // Hold the next response until actual native layers have painted.
        current = "native";
        holds.native.wallTime = Date.now();
        holds.native.arrived.resolve(performance.now());
        tool("append_html_section", {
          artboardId: board,
          sectionName: "茶室地址",
          html: '<footer style="width:393px;height:98px;background:#e7e9cf;padding:12px 24px;color:#24483a"><p>山茶茶室 · 西湖店</p><p>每日十点开门</p></footer>',
        });
      } else if (at === lastStep - 1) {
        if (!baseline) await holds.native.next.promise;
        tool("finish_artboard", { artboardId: board });
      } else if (at === lastStep) {
        send({ content: outro });
        await wait("outro");
        send({ content: "包含两款茶品，可直接编辑。" });
      } else throw Error("Unexpected request " + at);
      send({}, at < lastStep ? "tool_calls" : "stop");
      res.end("data: [DONE]\n\n");
    } catch (e) {
      errors.push(String(e));
      if (!res.headersSent) res.writeHead(500);
      res.end(String(e));
    }
  });
  await new Promise((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const results = [];
  // The mock emits a whole sentence in one SSE packet and then blocks.
  // Sample animation frames in the renderer, independently of Node polling.
  const sampleFrames = async (inline = false) =>
    page.evaluate(
      ({ intro, outro, inline }) => {
        window.stopFrameSamples?.();
        let frame;
        const samples = (window.frameSamples = {
          intro: [],
          outro: [],
          header: [],
          tea: [],
          native: [],
          replacedHeader: false,
        });
        const record = (key, value) => {
          const rows = samples[key];
          if (rows.at(-1)?.value !== value)
            rows.push({ value, at: Date.now() });
        };
        let header, footer;
        const read = () => {
          const text =
            document.querySelector(
              inline
                ? ".canvas-agent-progress > span"
                : "[data-agent-live-reply] .agent-msg-text",
            )?.textContent ?? "";
          if (text && intro.startsWith(text)) record("intro", text.length);
          const tail = text.split("\n\n").at(-1);
          if (tail && outro.startsWith(tail)) record("outro", tail.length);
          const root = document
            .querySelector("iframe[data-section-preview-artboard]")
            ?.contentDocument?.getElementById("forma-html-root");
          const first = root?.querySelector("header");
          if (first) {
            header ??= first;
            samples.replacedHeader ||= first !== header;
            const second = root.querySelectorAll("section")[1];
            const el = second ?? first;
            const opacity = Number(
              el.ownerDocument.defaultView.getComputedStyle(el).opacity,
            );
            record(second ? "tea" : "header", Number(opacity.toFixed(3)));
          }
          if (samples.tea.length && !root && !footer) {
            const world = document.querySelector(
              ".editor-canvas .canvas-world",
            );
            footer = world
              ?.getAnimations({ subtree: true })
              .map((a) => a.effect?.target)
              .find((el) => el?.textContent.includes("西湖店"));
          }
          if (footer)
            record(
              "native",
              Number(Number(getComputedStyle(footer).opacity).toFixed(3)),
            );
          frame = requestAnimationFrame(read);
        };
        window.stopFrameSamples = () => cancelAnimationFrame(frame);
        frame = requestAnimationFrame(read);
      },
      { intro, outro, inline },
    );
  const getFrames = async (name) => {
    const text = name === "intro" || name === "outro";
    const goal =
      name === "intro" ? intro.length : name === "outro" ? outro.length : 1;
    await page.waitForFunction(
      ([key, goal]) => window.frameSamples[key].at(-1)?.value === goal,
      [name, goal],
    );
    if (!text) {
      // Keep sampling after the handoff to the layer's own style as well.
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          ),
      );
    }
    const { rows, replacedHeader } = await page.evaluate(
      (key) => ({
        rows: window.frameSamples[key],
        replacedHeader: window.frameSamples.replacedHeader,
      }),
      name,
    );
    const values = rows.map((row) => row.value);
    assert.equal(values.at(-1), goal, name + " lost its final frame");
    assert.ok(
      values.filter((value) => value > 0 && value < goal).length >= 2,
      name + " expected distinct intermediate frames: " + values,
    );
    assert.ok(
      values.every((value, index) => !index || value >= values[index - 1]),
      name + " replayed: " + values,
    );
    if (!text)
      assert.equal(
        replacedHeader,
        false,
        "A subsequent delta replaced the visible header",
      );
    return {
      firstFrameMs: Math.max(0, rows[0].at - holds[name].wallTime),
      firstToFullMs: rows.at(-1).at - rows[0].at,
      [text ? "visibleCharacters" : "opacity"]: values,
    };
  };
  const shot = (name) =>
    page.screenshot({ path: path.join(dir, name + ".png") });
  // Check the rendered line, not just an offscreen status element. Pausing
  // the provider keeps each turn open until its feedback can be inspected.
  const activityAt = async (host, phase) => {
    const line = host.locator(
      phase ? `[data-agent-activity="${phase}"]` : "[data-agent-activity]",
    );
    await line.waitFor({ state: "visible", timeout: 3500 });
    await line.evaluate((el) =>
      Promise.all(
        (el.closest(".agent-live-turn")?.getAnimations() ?? [])
          .filter((anim) => anim.effect.getTiming().iterations !== Infinity)
          .map((anim) => anim.finished),
      ),
    );
    assert.equal(await host.locator("[data-agent-activity]").count(), 1);
    const status = await line.evaluate((el) => {
      const label = el.querySelector('[role="status"]');
      const box = el.getBoundingClientRect();
      const visible = el
        .closest(".agent-workspace-scroll,.canvas-agent-stack")
        .getBoundingClientRect();
      return {
        phase: el.dataset.agentActivity,
        label: label?.textContent,
        clipped:
          box.top < Math.max(0, visible.top) - 2 ||
          box.bottom > Math.min(innerHeight, visible.bottom) + 2,
        animation: getComputedStyle(el.querySelector(".agent-activity-pulse i"))
          .animationName,
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
      };
    });
    assert.ok(status.label);
    assert.equal(status.clipped, false, JSON.stringify(status));
    assert.equal(status.animation === "none", status.reduced);
    return status;
  };
  // No real CLI login or gateway. Exercise the UI all the way to the posted
  // payload, then deliver one text delta AND its terminal result in one write.
  const checkManagedShortcut = async () => {
    let reply = "无网关的本机引擎，最后一包和结果同时到达。";
    const received = [];
    await page.route("**/api/agent/status", (route) =>
      route.fulfill({
        json: {
          configured: false,
          activeProfile: null,
          activeProfileId: null,
          profiles: [],
        },
      }),
    );
    await page.route("**/api/agent/cli/status", (route) =>
      route.fulfill({
        json: { clis: [{ id: "codex", installed: true, name: "Codex CLI" }] },
      }),
    );
    await page.route("**/api/agent/chat", (route) => {
      const {
        engineMode,
        managedCli,
        parallelPages,
        parallelPageLimit,
        profileId,
      } = route.request().postDataJSON();
      received.push({
        engineMode,
        managedCli,
        parallelPages,
        parallelPageLimit,
        profileId,
      });
      const result = {
        mode: "answer",
        reply,
        summary: reply,
        modelUsed: "test",
        providerId: "codex",
        providerName: "Codex CLI",
        stoppedReason: "completed",
        directApplied: false,
        createdRootIds: [],
        timeline: [],
      };
      return route.fulfill({
        contentType: "text/event-stream",
        body:
          "event: text_delta\ndata: " +
          JSON.stringify({ step: 1, delta: reply }) +
          "\n\nevent: result\ndata: " +
          JSON.stringify(result) +
          "\n\n",
      });
    });
    await page.setViewportSize({ width: 1200, height: 560 });
    await page.goto(origin);
    await btn("新建移动端设计").click();
    await btn("AI 设计助手").click();
    await btn("选择设计引擎").click();
    const menu = page.getByRole("dialog", { name: "设计引擎" });
    await menu.getByLabel("并行上限").selectOption("4");
    await menu.getByRole("button", { name: /Codex CLI/ }).click();
    await page
      .locator(".agent-composer:visible")
      .getByLabel("设计助手来源")
      .selectOption("codex");
    await btn("切换到 Codex CLI 多 Agent 直绘").click();
    const label = "多 Agent 并行绘制";
    const panel = page
      .locator(".agent-composer:visible")
      .getByRole("button", { name: label });
    await panel.waitFor();
    assert.equal(await panel.getAttribute("aria-pressed"), "true");
    if ((await panel.getAttribute("aria-pressed")) === "true")
      await panel.click();
    await page.locator(".editor-canvas:visible").focus();
    await page.keyboard.press(
      process.platform === "darwin" ? "Meta+Enter" : "Control+Enter",
    );
    const bar = page.getByRole("region", { name: "画布 AI 快捷对话栏" });
    const toggle = bar.getByRole("button", { name: label });
    await bar.getByText("本机 CLI · codex").waitFor();
    const input = bar.getByLabel("画布 AI 指令");
    await input.fill("简要评价当前页面");
    await toggle.click();
    assert.match(await toggle.innerText(), /×4/);
    assert.match(await panel.innerText(), /×4/);
    await panel.click();
    assert.equal(await toggle.getAttribute("aria-pressed"), "false");
    await toggle.click();
    assert.equal(await input.inputValue(), "简要评价当前页面");
    const clipped = await bar.evaluate((el) => {
      const blocked = [];
      for (const control of el.querySelectorAll("button,textarea,select")) {
        const r = control.getBoundingClientRect();
        if (!r.width) continue;
        if (
          r.x < 0 ||
          r.y < 0 ||
          r.right > innerWidth ||
          r.bottom > innerHeight ||
          !control.contains(
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
          )
        )
          blocked.push(control.getAttribute("aria-label") || control.innerText);
      }
      return blocked;
    });
    assert.deepEqual(clipped, []);
    await shot("managed-cli");
    const sampleDelivery = () =>
      page.evaluate((reply) => {
        const frames = (window.finalFrames = []);
        function sample() {
          const complete = [
            ...document.querySelectorAll(
              ".agent-msg-assistant:not([data-agent-live-reply]) .agent-msg-text",
            ),
          ].find((element) => element.textContent === reply);
          if (complete) {
            const tail = CSS.highlights
              ?.get("forma-agent-tail")
              ?.values()
              .next().value;
            const value = reply.length - (tail?.toString().length ?? 0);
            if (tail && !frames.length) {
              const el = tail.startContainer.parentElement;
              window.arrivalColors = [
                getComputedStyle(el).color,
                getComputedStyle(el, "::highlight(forma-agent-tail)").color,
              ];
            }
            if (frames.at(-1)?.value !== value)
              frames.push({ value, at: Date.now() });
            if (!tail) return;
          }
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      }, reply);
    await sampleDelivery();
    await bar.getByRole("button", { name: "发送 AI 指令" }).click();
    await page.waitForFunction(
      (goal) => window.finalFrames.at(-1)?.value === goal,
      reply.length,
    );
    assert.deepEqual(received, [
      {
        engineMode: "managed-cli",
        managedCli: "codex",
        parallelPages: true,
        parallelPageLimit: 4,
        profileId: undefined,
      },
    ]);
    const frames = await page.evaluate(() => window.finalFrames);
    const values = frames.map((f) => f.value);
    const arrivalColors = await page.evaluate(() => window.arrivalColors);
    if (await page.evaluate(() => Boolean(CSS.highlights))) {
      assert.ok(values.length >= 3, "the terminal packet jumped: " + values);
      assert.ok(values.every((v, i) => !i || v > values[i - 1]));
      assert.notEqual(arrivalColors[0], arrivalColors[1]);
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    const originalLength = reply.length;
    reply = "开启减少动态效果后，整句直接可读。";
    await input.fill("减少动效时继续评价");
    await sampleDelivery();
    await bar.getByRole("button", { name: "发送 AI 指令" }).click();
    await page.waitForFunction(
      (goal) => window.finalFrames.at(-1)?.value === goal,
      reply.length,
    );
    const reduced = await page.evaluate(() =>
      window.finalFrames.map((f) => f.value),
    );
    assert.deepEqual(reduced, [reply.length]);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const evidence = {
      viewport: page.viewportSize(),
      request: received[0],
      gatewayUsed: false,
      clipped,
      completeTextLength: originalLength,
      fullContrastCharacters: values,
      arrivalColors,
      reducedMotion: reduced,
      firstToFullMs: frames.at(-1).at - frames[0].at,
    };
    await fs.writeFile(
      path.join(dir, "managed-cli.json"),
      JSON.stringify(evidence, null, 2) + "\n",
    );
    return evidence;
  };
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
        // Saving closes the dialog after updating the editor. Forcing Escape
        // as soon as the network reply arrives can abort that update.
        await modal.waitFor({ state: "hidden" });
      }
      await btn("图层").click();
      await page.locator(`[data-layer-id="${id}"]:visible .layer-main`).click();
      await btn("AI 设计助手").click();
      reset(baseline ? [] : ["initial", "thought", "continued"]);
      const measurements = [];
      const activity = {};
      const thread = page.locator(".agent-chat-thread:visible");
      const start = async () => {
        await page
          .getByRole("textbox", { name: "设计需求", exact: true })
          .fill("设计一页春季茶单，包含茶品和价格");
        await btn("生成设计").click();
      };
      if (!baseline) await sampleFrames();
      await start();
      if (!baseline) {
        await arrived("initial");
        activity.beforeText = await activityAt(thread);
        assert.match(activity.beforeText.phase, /^(waiting|working)$/);
        assert.equal(
          await thread.locator("[data-agent-live-reply]").count(),
          0,
        );
        await shot(theme + "-waiting");
        holds.initial.next.resolve();
      }
      for (const name of phases) {
        const startTime = await arrived(name);
        const text = name === "intro" || name === "outro";
        const target = text
          ? live.filter({ hasText: name === "intro" ? intro : outro })
          : name === "native"
            ? root.getByText("山茶茶室 · 西湖店", { exact: true })
            : preview
                .contentFrame()
                .locator("#forma-html-root")
                .filter({
                  hasText: name === "header" ? "春日茶单" : "桂花乌龙",
                });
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
        const frames = appeared ? await getFrames(name) : undefined;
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
          } else if (name === "native") {
            assert.equal(await preview.count(), 0);
            await committed.waitFor();
          } else {
            assert.equal(board, id);
            assert.equal(
              await preview.getAttribute("data-section-preview-artboard"),
              id,
            );
            // Display the real text run before its closing tag, but never
            // invent the suffix, price or next product still held upstream.
            const received = await target.innerText();
            assert.match(received, name === "header" ? /桂花/ : /白毫/);
            assert.doesNotMatch(
              received,
              name === "header" ? /乌龙|¥ 28|白毫/ : /银针|¥ 32/,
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
          frames,
        });
        await shot(theme + "-" + name);
        if (appeared && name === "intro") {
          activity.gap = await activityAt(thread, "paused");
          assert.equal(activity.gap.label, "等待后续内容");
          assert.equal((await target.innerText()).trim(), intro);
          await shot(theme + "-paused");
          if (entry.protocol !== "forma:") {
            await page.emulateMedia({ reducedMotion: "reduce" });
            activity.reduced = await activityAt(thread, "paused");
            assert.equal(activity.reduced.reduced, true);
            await page.emulateMedia({ reducedMotion: "no-preference" });
          }
          holds.intro.next.resolve();
          await arrived("thought");
          activity.thought = await activityAt(thread, "thinking");
          assert.equal(activity.thought.label, "正在思考");
          assert.doesNotMatch(await thread.innerText(), /分段测试思考事件/);
          await shot(theme + "-thinking");
          holds.thought.next.resolve();
          await arrived("continued");
          activity.resumed = await activityAt(thread, "streaming");
          await target.filter({ hasText: intro + continuation }).waitFor();
          await shot(theme + "-resumed");
          holds.continued.next.resolve();
          continue;
        }
        if (appeared && name === "outro") {
          const disclosure = thread.locator(".harness-history > summary");
          const step = thread.locator(".harness-step").first();
          assert.ok((await thread.locator(".harness-step").count()) > 0);
          assert.equal(await step.isVisible(), false);
          await disclosure.click();
          await step.waitFor();
          await page.evaluate(
            () =>
              new Promise((done) =>
                requestAnimationFrame(() => requestAnimationFrame(done)),
              ),
          );
          assert.ok(
            await disclosure.evaluate((el) => {
              const view = el
                .closest(".agent-workspace-scroll")
                .getBoundingClientRect();
              const summary = el.getBoundingClientRect();
              return (
                summary.top >= view.top - 1 && summary.bottom <= view.bottom + 1
              );
            }),
            "the live history cannot push its own close control out of view",
          );
          await shot(theme + "-steps");
          await disclosure.click();
          await step.waitFor({ state: "hidden" });
        }
        holds[name].next.resolve();
      }
      const undo = page
        .locator(".agent-undo-bar.harness-direct-bar:visible")
        .getByRole("button", { name: "撤回本轮", exact: true });
      await undo.waitFor();
      await committed.waitFor();
      assert.equal(await preview.count(), 0);
      assert.equal(await page.locator("[data-agent-live-reply]").count(), 0);
      assert.equal(await page.locator("[data-agent-activity]").count(), 0);
      assert.equal(
        await page
          .locator(".agent-chat-thread:visible")
          .getByText(/茶单已经绘制完成。包含两款茶品/)
          .count(),
        1,
      );
      await page.waitForFunction(
        () => !CSS.highlights?.get("forma-agent-tail")?.size,
      );
      await shot(theme + "-finished");
      await undo.click();
      await committed.waitFor({ state: "detached" });
      assert.equal(await root.locator(".design-node").count(), 0);
      let inlineFrames;
      if (!baseline) {
        reset(["thought", "continued"]);
        await sampleFrames(true);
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
        await page.mouse.move(10, 8);
        await arrived("intro");
        await bar
          .locator(".canvas-agent-progress")
          .filter({ hasText: intro })
          .waitFor();
        inlineFrames = await getFrames("intro");
        activity.canvasGap = await activityAt(bar, "paused");
        assert.equal(activity.canvasGap.label, "等待后续内容");
        assert.ok(
          (await bar.locator(".canvas-agent-progress").innerText()).includes(
            intro,
          ),
        );
        await shot(theme + "-inline-paused");
        holds.intro.next.resolve();
        await arrived("thought");
        activity.canvasThought = await activityAt(bar, "thinking");
        assert.doesNotMatch(await bar.innerText(), /分段测试思考事件/);
        holds.thought.next.resolve();
        await arrived("continued");
        activity.canvasResume = await activityAt(bar, "streaming");
        await bar
          .locator(".canvas-agent-progress")
          .filter({ hasText: intro + continuation })
          .waitFor();
        holds.continued.next.resolve();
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
        assert.equal(await page.locator("[data-agent-activity]").count(), 0);
      }
      if (!baseline) await page.evaluate(() => window.stopFrameSamples());
      assert.deepEqual(errors, []);
      results.push({
        theme,
        viewport: page.viewportSize(),
        measurements,
        activity,
        undoRestoredEmptyBoard: true,
        inlineStreamAndAbort: baseline ? null : true,
        inlineFrames,
      });
      await fs.writeFile(
        path.join(dir, theme + ".json"),
        JSON.stringify(results.at(-1), null, 2) + "\n",
      );
    }
    if (!baseline && entry.protocol !== "forma:") await checkManagedShortcut();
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

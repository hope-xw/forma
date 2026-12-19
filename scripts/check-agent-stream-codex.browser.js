// Opt-in real model smoke test. Only a new, blank document and synthetic brief
// are sent. Keep counts and timing, never request bodies or session tokens.
async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const fs = await import("node:fs/promises");
  const dir = "output/playwright/agent-live-stream";
  await fs.mkdir(dir, { recursive: true });
  const btn = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  await page.goto(new URL(page.url()).origin);
  await btn("新建移动端设计").click();
  await btn("图层").click();
  await page.locator("[data-layer-id]:visible .layer-main").first().click();
  await btn("AI 设计助手").click();
  await btn("选择设计引擎").click();
  await page
    .getByRole("dialog", { name: "设计引擎" })
    .getByRole("button", { name: /Codex CLI/ })
    .click();
  await page
    .getByRole("textbox", { name: "设计需求", exact: true })
    .fill(
      "在选中的空白手机画板设计一页春季茶单。先简短介绍排版，随即开始绘制。顶部是茶室品牌和春日茶单标题，下方是龙井、白茶、乌龙的价格及风味列表。请先画完顶部，再单独绘制列表，使用松绿色和暖白色，保留可编辑文字。无需搜索和外部素材，完成后检查画板并简短说明。",
    );
  await page.evaluate(() => {
    const start = performance.now(),
      events = [];
    window.formaLiveMetrics = events;
    window.formaActivity = [];
    window.formaStreamStart = start;
    let prev = 0,
      prevCount = 1;
    const observer = new MutationObserver(() => {
      const phase = document.querySelector("[data-agent-activity]")?.dataset
        .agentActivity;
      if (phase && window.formaActivity.at(-1)?.phase !== phase)
        window.formaActivity.push({
          ms: Math.round(performance.now() - start),
          phase,
        });
      const text =
        document.querySelector("[data-agent-live-reply] .agent-msg-text")
          ?.innerText ?? "";
      const count = document.querySelectorAll(
        ".editor-canvas .design-node",
      ).length;
      if ((text.length && text.length !== prev) || count !== prevCount) {
        prev = text.length;
        prevCount = count;
        events.push({
          ms: Math.round(performance.now() - start),
          visibleCharacters: prev,
          layerCount: count,
        });
      }
    });
    observer.observe(document.querySelector(".app"), {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });
  const response = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/agent/chat") && r.request().method() === "POST",
    { timeout: 120000 },
  );
  await btn("生成设计").click();
  const body = await (await response).text();
  const rows = body
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => JSON.parse(line.slice(5)));
  const result = rows.findLast((r) => r && typeof r.stoppedReason === "string");
  await page.locator("[data-agent-live-reply]").waitFor({ state: "detached" });
  const output = {
    elapsedMs: await page.evaluate(() =>
      Math.round(performance.now() - window.formaStreamStart),
    ),
    model: result?.modelUsed,
    reason: result?.stoppedReason,
    textDeltas: rows.filter((r) => r?.type === "text_delta").length,
    events: await page.evaluate(() => window.formaLiveMetrics),
    activity: await page.evaluate(() => window.formaActivity),
  };
  await fs.writeFile(
    dir + "/codex.json",
    JSON.stringify(output, null, 2) + "\n",
  );
  await page.screenshot({ path: dir + "/codex.png" });
  if (!result)
    throw Error(
      "No completed CLI response: " + String(rows.at(-1)?.error).slice(0, 120),
    );
  assert.equal(result.stoppedReason, "completed");
  assert.ok(output.textDeltas > 1);
  assert.ok(output.events.filter((e) => e.visibleCharacters > 0).length > 1);
  assert.ok(output.events.some((e) => e.visibleCharacters && e.layerCount < 2));
  const sizes = new Set(
    output.events.filter((e) => e.layerCount > 1).map((e) => e.layerCount),
  );
  assert.ok(sizes.size > 1);
  return { ...output, events: output.events.length };
};

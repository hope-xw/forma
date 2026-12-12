// Opt-in real managed CLI acceptance. Uses a blank local document and a synthetic brief.
async (page) => {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const assert = (await import("node:assert/strict")).default;
  const dir = path.resolve("output/playwright/agent-delivery-live");
  await fs.mkdir(dir, { recursive: true });
  const btn = (name) =>
    page
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  await page.goto(new URL(page.url()).origin);
  await btn("新建移动端设计").click();
  await btn("AI 设计助手").click();
  await btn("选择设计引擎").click();
  await page
    .getByRole("dialog", { name: "设计引擎" })
    .getByRole("button", { name: /Codex CLI/ })
    .click();
  const lanes = Number(process.env.FORMA_LIVE_PAGE_LIMIT || 1);
  if (lanes > 1) {
    await btn("多 Agent 并行绘制").click();
    await btn("选择设计引擎").click();
    await page.getByLabel("并行上限").selectOption(String(lanes));
    await page.keyboard.press("Escape");
  }
  const prompt =
    "为山茶茶室设计可编辑的移动点单体验。做四张393×852页面，依次为茶单首页、茶品详情、确认订单、下单成功。主角是桂花乌龙冷泡茶，价格28元；首页强调茶单与类别，详情解释产区、原叶和冷泡口感，确认页说明自取时间与数量，结果页给取茶号。使用克制的茶绿与暖白、精致可辨的茶叶或玻璃杯插画。把查看茶品、加入订单、确认下单、返回茶单四个实际按钮分别连向下一页和首页，默认打开茶单首页。无需联网或调用生图。请交付可编辑设计稿和 React 工程，并能试玩。直接执行，无需我确认。";
  const output = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/agent/chat") && r.request().method() === "POST",
    { timeout: 1_800_000 },
  );
  await page
    .getByRole("textbox", { name: "设计需求", exact: true })
    .fill(prompt);
  await page.evaluate(() => {
    const start = performance.now();
    const count = () =>
      document.querySelectorAll(".editor-canvas .design-node").length;
    const initial = count();
    const timing = (window.formaRun = {
      firstText: null,
      firstChild: null,
      firstDraft: null,
      peak: 0,
      initial,
    });
    const observer = new MutationObserver(() => {
      const now = Math.round(performance.now() - start);
      if (document.querySelector("[data-agent-live-reply]")?.textContent)
        timing.firstText ??= now;
      if (document.querySelector(".editor-canvas .design-node .design-node"))
        timing.firstChild ??= now;
      const active = document.querySelectorAll(
        '[data-working-artboard-id][data-phase="preparing"]',
      ).length;
      if (active) timing.firstDraft ??= now;
      timing.peak = Math.max(timing.peak, active);
    });
    observer.observe(document.querySelector(".app"), {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["data-phase"],
    });
    window.finishRun = () => {
      observer.disconnect();
      return { ...timing, total: Math.round(performance.now() - start) };
    };
  });
  await btn("生成设计").click();
  const response = await output;
  const capture =
    lanes > 1
      ? page
          .waitForFunction(
            () =>
              document.querySelectorAll(
                '[data-working-artboard-id][data-phase="preparing"]',
              ).length >= 2,
            undefined,
            { timeout: 240_000 },
          )
          .then(() => page.screenshot({ path: path.join(dir, "parallel.png") }))
          .catch(() => null)
      : undefined;
  const body = await response.text().catch(async (error) => {
    await page.screenshot({ path: path.join(dir, "failed.png") });
    throw error;
  });
  const timing = await page.evaluate(() => window.finishRun());
  const rows = body
    .split("\n")
    .filter((s) => s.startsWith("data:"))
    .map((s) => {
      try {
        return JSON.parse(s.slice(5));
      } catch {
        return null;
      }
    });
  const result = rows.findLast((s) => s && typeof s.stoppedReason === "string");
  if (!result)
    throw Error(
      "No final CLI result. " + String(rows.at(-1)?.error ?? "").slice(0, 160),
    );
  const summary = {
    lanes,
    timing,
    peakTasks: Math.max(
      0,
      ...rows.map(
        (r) =>
          r?.state?.tasks?.filter((t) => t.phase === "preparing").length ?? 0,
      ),
    ),
    checkedDrafts: [
      ...new Set(
        rows.flatMap(
          (r) =>
            r?.state?.tasks
              ?.filter((t) => t.phase === "checking")
              .map((t) => t.title) ?? [],
        ),
      ),
    ],
    textDeltas: rows.filter((r) => r?.type === "text_delta").length,
    stoppedReason: result.stoppedReason,
    model: result.modelUsed,
    plan: result.designPlan,
    qa: result.qaReports?.l1?.map((s) => ({ pass: s.pass, p0: s.p0Count })),
    nodes: result.stats,
    modelReply: result.reply,
  };
  await fs.writeFile(
    path.join(dir, "result.json"),
    JSON.stringify(summary, null, 2),
  );
  const bundle = page.getByRole("group", { name: "本轮交付物" });
  await bundle.waitFor();
  const [design] = await Promise.all([
    page.waitForEvent("download"),
    bundle.getByRole("button", { name: "下载可编辑设计稿" }).click(),
  ]);
  await design.saveAs(path.join(dir, "teahouse.forma"));
  await page.screenshot({ path: path.join(dir, "overview.png") });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    bundle.getByRole("button", { name: "下载 React 工程" }).click(),
  ]);
  await download.saveAs(
    path.resolve("output/playwright/agent-delivery-live-check.zip"),
  );
  assert.equal(result.stoppedReason, "completed");
  if (lanes > 1) {
    assert.ok(summary.peakTasks >= 2 && summary.peakTasks <= lanes);
    await capture;
    assert.ok(
      summary.checkedDrafts.length > 0,
      "no worker draft reached document QA",
    );
  }
  assert.equal(
    result.designPlan?.screens.filter((s) => s.status === "done").length,
    4,
  );
  return summary;
};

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
  await page
    .getByRole("textbox", { name: "设计需求", exact: true })
    .fill(prompt);

  await btn("生成设计").click();
  const card = page.getByRole("group", { name: "本轮交付物" });
  const interrupted = page
    .getByText(/本轮中途停止|本轮未完成|kill EPERM|继续完成剩余页面/)
    .first();
  await Promise.race([
    card.waitFor({ timeout: 850000 }),
    interrupted.waitFor({ timeout: 850000 }),
  ]);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(dir, "final.png") });
  const bundle = await card.isVisible();
  const mode = bundle ? "card" : "manual";
  const save = async (locator, out) => {
    const [d] = await Promise.all([
      page.waitForEvent("download", { timeout: 45000 }),
      locator.click(),
    ]);
    await d.saveAs(out);
  };
  const frames = await page
    .locator(".editor-canvas [data-node-type=frame]")
    .count();
  const text = await page.locator("body").innerText();
  const result = {
    mode,
    frameLayerCountIncludingNested: frames,
    eperm: text.includes("kill EPERM"),
    visualUnreviewed: text.includes("视觉未复核"),
    four: text.includes("4/4"),
    interrupted: await interrupted.isVisible(),
  };
  await fs.writeFile(
    path.join(dir, "checks.json"),
    JSON.stringify(result, null, 2),
  );
  await save(
    bundle
      ? card.getByRole("button", { name: "下载可编辑设计稿" })
      : btn("设计文件"),
    path.join(dir, "teahouse.forma"),
  );
  if (!bundle) await btn("文件菜单").click();
  await save(
    bundle
      ? card.getByRole("button", { name: "下载 React 工程" })
      : btn("导出整个文件为 React 项目…"),
    path.resolve("output/playwright/agent-delivery-live-check.zip"),
  );
  assert.equal(
    result.mode,
    "card",
    "Manual recovery does not verify the chat card",
  );
  assert.ok(
    result.four && !result.eperm && !result.interrupted,
    "Incomplete live delivery",
  );
  return result;
};

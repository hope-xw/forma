// Opt-in observation run, separate from the release assertions. The project runner
// creates a new context. Only the duplicate created in this run can be removed.
async (page) => {
  const { mkdir, writeFile, readFile } = await import("node:fs/promises");
  const { strict: assert } = await import("node:assert");
  const root = new URL("/", page.url()).href;
  const dir = "output/playwright/ui-audit";
  await mkdir(dir, { recursive: true });
  const b = (name) =>
    page.getByRole("button", { name, exact: true }).filter({ visible: true });
  const field = (name) =>
    page.getByLabel(name, { exact: true }).filter({ visible: true });
  const canvas = page.locator(".editor-canvas:visible");
  const saved = () =>
    page
      .getByTitle(/^已保存到(此浏览器|本机)$/)
      .filter({ visible: true })
      .waitFor();
  const results = {
    browser: page.context().browser().version(),
    dialogs: [],
    errors: [],
    steps: [],
  };
  page.on("dialog", async (d) => {
    results.dialogs.push(d.type());
    await d.dismiss();
  });
  page.on("pageerror", (e) => results.errors.push(e.message));
  const stable = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    });
  async function shot(id, metrics = {}) {
    await stable();
    const image = id + ".png";
    await page.screenshot({ path: dir + "/" + image, animations: "disabled" });
    results.steps.push({ image, ...page.viewportSize(), ...metrics });
    await writeFile(
      dir + "/observations.json",
      JSON.stringify(results, null, 2) + "\n",
    );
  }
  const rename = async (name) => {
    await field("文件名").fill(name);
    await field("文件名").press("Enter");
    await saved();
  };
  const snapshot = async () => ({
    file: await field("文件名").inputValue(),
    tabs: await page
      .getByRole("tablist", { name: "工作台与设计文件" })
      .getByRole("tab")
      .allTextContents(),
    boards: await page
      .locator('.app:visible .design-node[data-node-type="frame"]')
      .count(),
    undo: await b("撤销").isEnabled(),
  });
  const visibleAtCenter = async (loc) =>
    loc.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      return { x, y, width, height, hit: !!hit && el.contains(hit) };
    });
  const size = (width, height) => page.setViewportSize({ width, height });
  await size(1280, 720);
  await page.goto(root);
  await b("新建移动端设计").waitFor();
  await shot("01-home");
  await b("新建移动端设计").click();
  await canvas.waitFor();
  await page.locator('.design-node[data-node-type="frame"]').first().waitFor();
  await rename("评审原稿 A");
  const key = new URL(page.url()).searchParams.get("file");
  assert.ok(key);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    b("设计文件").click(),
  ]);
  const sample = {
    name: "A.forma",
    mimeType: "application/octet-stream",
    buffer: await readFile(await download.path()),
  };
  await shot("02-mobile", await snapshot());
  const browse = async () => {
    await b("打开本机工作空间文件列表").click();
    await b("关闭本机文件").waitFor();
  };
  await browse();
  await b("复制 评审原稿 A").click();
  const copy = b("删除 评审原稿 A 副本");
  await copy.waitFor();
  assert.equal(await copy.count(), 1);
  await shot("03-delete-ready", { target: await visibleAtCenter(copy) });
  await copy.click();
  await copy.waitFor({ state: "hidden", timeout: 1800 }).catch(() => {});
  await shot("04-deleted", {
    remainingCopy: await copy.count(),
    confirm: await page.getByText("确认删除", { exact: true }).count(),
    dialogs: [...results.dialogs],
  });
  await b("关闭本机文件").click();
  await page.reload();
  await saved();
  await browse();
  results.copyAfterReload = await copy.count();
  await b("关闭本机文件").click();
  await rename("续作稿 B");
  await b("添加画板").click();
  await saved();
  await shot("05-before-import", {
    ...(await snapshot()),
    rects: await canvas
      .locator('.design-node[data-node-type="frame"]')
      .evaluateAll((els) =>
        els.map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return { x, y, width, height };
        }),
      ),
  });
  const choose = async (trigger) => {
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      trigger.click(),
    ]);
    await picker.setFiles(sample);
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('input[aria-label="文件名"]')).some(
        (el) => el.offsetWidth && el.value === "评审原稿 A",
      ),
    );
    await saved();
  };
  await choose(b("导入设计文件"));
  await shot("06-in-place", {
    ...(await snapshot()),
    sameKey: new URL(page.url()).searchParams.get("file") === key,
    dialogs: [...results.dialogs],
  });
  await b("撤销").click();
  await saved();
  results.undoImport = await snapshot();
  await field("文件菜单").click();
  await choose(b("打开设计文件…"));
  await shot("07-open", {
    ...(await snapshot()),
    sameKey: new URL(page.url()).searchParams.get("file") === key,
  });
  await b("操作").click();
  const cmd = page.getByRole("combobox", { name: "搜索命令" });
  const searches = {};
  for (const term of [
    "复制样式",
    "画布评论",
    "导出",
    "导出 React 项目",
    "预览",
    "变量与样式",
    "组件库",
    "设计规范校验",
    "快捷键",
    "文件颜色配置",
    "切换开发模式",
    "原型",
  ]) {
    await cmd.fill(term);
    await stable();
    searches[term] = await page
      .getByRole("option")
      .filter({ visible: true })
      .allTextContents();
    if (term === "导出 React 项目") await shot("08-find-export");
  }
  results.searches = searches;
  await cmd.press("Escape");
  await canvas.focus();
  await page.keyboard.press("c");
  const pin = page.locator(".app:visible .fp-comment-pin").first();
  const thread = page.locator(".app:visible .fp-comment-popover");
  await canvas.click({ position: { x: 175, y: 146 } });
  await pin.waitFor();
  await saved();
  await shot("09-first-comment", {
    first: await thread.innerText(),
    input: await field("回复评论").getAttribute("placeholder"),
    focus: await field("回复评论").evaluate(
      (el) => document.activeElement === el,
    ),
  });
  await field("回复评论").fill("请把主按钮上移 12 px");
  await b("发送回复").click();
  await saved();
  await b("关闭评论弹窗").click();
  await canvas.focus();
  await page.keyboard.press("v");
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 150, box.y + 100);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(box.x + box.width - 45, box.y + 100, { steps: 12 });
  await page.mouse.up({ button: "middle" });
  await stable();
  const before = await pin.boundingBox();
  await b("画布评审评论").click();
  await field("搜索评论").fill("主按钮");
  const card = page.locator(".fp-comment-card-main:visible").first();
  await card.waitFor();
  await shot("10-search", {
    card: await card.innerText(),
    before,
    canvas: box,
  });
  await card.click();
  await thread.waitFor();
  await stable();
  await shot("11-locate", {
    after: await pin.boundingBox(),
    reply: await visibleAtCenter(field("回复评论")),
  });
  await b("关闭评论面板").click();
  await canvas.focus();
  await page.keyboard.press("Escape");
  await size(1080, 540);
  await b("适应全部内容").click();
  await stable();
  await canvas.focus();
  await page.keyboard.press("c");
  const small = await canvas.boundingBox();
  await canvas.click({
    position: { x: small.width - 42, y: small.height - 95 },
  });
  await thread.waitFor();
  await saved();
  await shot("12-edge", {
    canvas: small,
    popover: await thread.boundingBox(),
    input: await visibleAtCenter(field("回复评论")),
    close: await visibleAtCenter(b("关闭评论弹窗")),
    send: await visibleAtCenter(b("发送回复")),
  });
  await page.keyboard.press("Escape");
  await page.reload();
  await saved();
  await b("画布评审评论").click();
  await page.locator(".fp-comment-card-main:visible").first().waitFor();
  await shot("13-reopen", {
    cards: await page
      .locator(".fp-comment-card-main:visible")
      .allTextContents(),
  });
  await page.goto(
    new URL("?example=aura-showcase&page=workspace&node=ws-deploy-modal", root)
      .href,
  );
  await page
    .locator('[data-node-id="ws-deploy-modal"]')
    .first()
    .waitFor({ state: "attached" });
  await size(1200, 600);
  await stable();
  await shot("14-aura", {
    panels: await page.locator(".right-panel:visible").innerText(),
  });
  await b("变量与样式").first().click();
  await page.getByRole("dialog").filter({ visible: true }).first().waitFor();
  await shot("15-variables");
  await page.keyboard.press("Escape");
  await b("预览").click();
  await page.getByRole("dialog").filter({ visible: true }).first().waitFor();
  await page.locator("[data-design-id]").first().waitFor({ state: "attached" });
  const data = await page
    .locator('[data-design-id="ws-modal-input"]')
    .evaluate((node) => {
      const input = node.querySelector("input");
      if (!input) return { found: false };
      const color = getComputedStyle(input).color,
        background = getComputedStyle(node).backgroundColor;
      const luminance = (rgb) =>
        rgb
          .match(/[0-9]+(?:\.[0-9]+)?/g)
          .slice(0, 3)
          .map(Number)
          .map((channel) =>
            rgb.startsWith("color(srgb ") ? channel : channel / 255,
          )
          .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
          .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
      const [low, high] = [luminance(color), luminance(background)].sort(
        (a, b) => a - b,
      );
      return {
        value: input.value,
        color,
        background,
        font: getComputedStyle(input).fontSize,
        contrast: (high + 0.05) / (low + 0.05),
      };
    });
  await shot("16-preview", data);
  await page.keyboard.press("Escape");
  await page.goto(root);
  await b("空白画布").click();
  await canvas.waitFor();
  const welcome = page.locator(".canvas-welcome-overlay:visible");
  await welcome.waitFor();
  await canvas.focus();
  await page.keyboard.press("Shift+D");
  await page.getByText("开发检查 (Dev Mode)", { exact: true }).waitFor();
  await page.locator(".fp-dev-panel:visible").waitFor();
  const mobile = welcome.getByRole("button", { name: /移动端画板/ });
  const add = b("添加画板");
  await shot("17-dev-empty", {
    welcome: await welcome.count(),
    canPress: (await mobile.isVisible()) && (await mobile.isEnabled()),
    addEnabled: (await add.isVisible()) && (await add.isEnabled()),
  });
  if ((await mobile.isVisible()) && (await mobile.isEnabled()))
    await mobile.click();
  await stable();
  await shot("18-dev-after", {
    welcome: await welcome.count(),
    layers: await canvas.locator("[data-node-id]").count(),
    devVisible: await page
      .getByText("开发检查 (Dev Mode)", { exact: true })
      .isVisible(),
  });
  await page.goto(root);
  await size(1080, 540);
  await b("用 Forma AI 起稿").click();
  await field("画布 AI 指令").waitFor();
  await shot("19-ai", {
    focused: await field("画布 AI 指令").evaluate(
      (el) => document.activeElement === el,
    ),
  });
  await field("画布 AI 指令").fill("设计一个活动报名页");
  await page.keyboard.press("Escape");
  await stable();
  results.afterEscape = await field("画布 AI 指令").count();
  if (!results.afterEscape) await b("AI 画布对话").click();
  await field("画布 AI 指令").waitFor();
  await shot("20-ai-draft", {
    retained: await field("画布 AI 指令").inputValue(),
  });
  await size(1280, 720);
  const home = page.getByRole("tab", { name: "返回工作台", exact: true });
  await home.click();
  const tile = page.getByRole("link", { name: "打开 续作稿 B", exact: true });
  await tile.click();
  await saved();
  await field("文件菜单").click();
  await b("最近打开").click();
  const recent = page.getByRole("menu", { name: "最近打开", exact: true });
  await recent.getByRole("menuitem", { name: /续作稿 B/ }).waitFor();
  await shot("21-menu-recent", {
    order: await recent.getByRole("menuitem").allTextContents(),
  });
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await home.click();
  await tile.waitFor();
  await stable();
  await shot("22-home-recent", {
    order: await page.locator(".wh-file:visible strong").allTextContents(),
  });
  await b("新建移动端设计").click();
  await canvas.waitFor();
  const more = page
    .locator(".right-panel:visible")
    .getByText("更多属性", { exact: true });
  await more.click();
  const remove = b("删除所选图层");
  await remove.scrollIntoViewIfNeeded();
  await page.mouse.move(110, 120);
  await stable();
  await remove.hover();
  const tip = page.locator(".forma-tooltip:visible");
  await tip.waitFor({ timeout: 1500 }).catch(() => {});
  await shot("23-tooltip", {
    enabled: await remove.isEnabled(),
    label:
      (await remove.getAttribute("title")) ??
      (await remove.getAttribute("data-stashed-title")),
    tips: await tip.allInnerTexts(),
  });
  await page.goto(
    new URL("?example=aura-showcase&page=workspace&node=ws-modal-input", root)
      .href,
  );
  await page
    .locator('[data-node-id="ws-modal-input"]')
    .first()
    .waitFor({ state: "attached" });
  await size(1200, 600);
  await b("设计规范校验").click();
  const lint = page.getByRole("dialog", { name: "设计规范校验", exact: true });
  await lint.getByRole("tab", { name: /当前选区/ }).click();
  await lint.getByRole("button", { name: /对比度告警/ }).click();
  await stable();
  await shot("24-lint", {
    issues: await lint.innerText(),
    selected: await page
      .locator(".right-panel:visible")
      .innerText()
      .then((s) => s.slice(0, 75)),
  });
  return { steps: results.steps.length, errors: results.errors };
};

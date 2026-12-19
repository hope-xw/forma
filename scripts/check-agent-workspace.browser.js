async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const fs = await import("node:fs/promises");
  const path = "output/playwright/agent-experience/panel";
  await fs.mkdir(path, { recursive: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const btn = (name, root = page) =>
    root
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .first();
  const panel = page.locator(".agent-panel-root:visible");
  const field = panel.getByRole("textbox", { name: "设计需求", exact: true });
  const tools = btn("添加内容与工具", panel);
  const menu = panel.getByRole("dialog", { name: "添加内容与工具" });
  const reference = btn("引用组件、变量、样式、画板或历史需求", panel);
  const shot = async (name) =>
    page.screenshot({
      path: path + "/" + name + ".png",
      animations: "disabled",
    });
  const checks = [];
  const measure = async (theme, width, height) => {
    const dims = await panel.evaluate((root) => {
      const box = (selector) =>
        root.querySelector(selector).getBoundingClientRect();
      const log = box(".agent-workspace-scroll"),
        footer = box(".agent-composer-footer");
      const blocked = [
        ...root.querySelectorAll(".agent-composer-actions :is(button, select)"),
      ]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          if (!r.width || el.closest("[hidden]")) return false;
          return !el.contains(
            document.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2,
            ),
          );
        })
        .map((el) => el.ariaLabel);
      return {
        scrollHeight: Math.round(log.height),
        composerHeight: box(".agent-composer").height,
        footerHeight: footer.height,
        overflow: root.scrollWidth - root.clientWidth,
        blocked,
      };
    });
    assert.equal(dims.overflow, 0);
    assert.deepEqual(dims.blocked, []);
    assert.ok(dims.footerHeight <= 42);
    checks.push({ theme, width, height, ...dims });
  };
  for (const [theme, width, height] of [
    ["dark", 1280, 720],
    ["light", 1200, 600],
    ["light", 1024, 480],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(new URL("?editor=1", page.url()).href);
    await page.locator(".editor-canvas").waitFor();
    if (
      (await page.locator(".app:visible").getAttribute("data-theme")) !== theme
    )
      await page.getByRole("button", { name: /^切换[浅深]色主题$/ }).click();
    if (!(await panel.isVisible())) await btn("AI 设计助手").click();
    await field.waitFor();
    await measure(theme, width, height);
    await shot("start-" + height);
    await tools.click();
    await menu.waitFor();
    assert.ok(await menu.getByLabel("目标组件库").isVisible());
    await menu.getByLabel("模型路由策略").selectOption("fast");
    await menu.getByLabel("模型路由策略").press("Escape");
    assert.equal(
      await tools.evaluate((el) => document.activeElement === el),
      true,
    );
    await tools.click();
    await menu.getByLabel("模型路由策略").selectOption("");
    await menu.getByLabel("模型路由策略").press("Escape");
    await reference.click();
    const picker = panel.getByRole("dialog", { name: "引用设计元素" });
    await picker.getByRole("combobox").press("Escape");
    await picker.waitFor({ state: "hidden" });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(new URL("?example=aura-showcase", page.url()).href);
  const id = "mkt-tier-btn-starter";
  await page
    .getByRole("textbox", { name: "搜索图层", exact: true })
    .fill("立即免费使用");
  await page.locator('[data-layer-id="' + id + '"] .layer-main').click();
  await btn("AI 设计助手").click();
  const node = page.locator('[data-node-id="' + id + '"]');
  const stable = async () =>
    node.evaluate((el) => [el.style.cssText, el.innerText]);
  const original = await stable();
  await field.fill("只优化这一个按钮");
  await btn("增强按钮对比度", panel).click();
  const text = await field.inputValue();
  assert.equal(text, "只优化这一个按钮\n增强按钮对比度");
  await field.press("Tab");
  assert.equal(
    await tools.evaluate((el) => document.activeElement === el),
    true,
  );
  const keys = ["Delete", "Backspace", "ArrowDown", "ArrowRight", "[", "]"];
  for (const target of [
    tools,
    reference,
    btn("选择设计引擎", panel),
    btn("切换对话会话", panel),
  ]) {
    for (const key of keys) await target.press(key);
    for (const event of ["copy", "cut", "paste"]) {
      const allowed = await target.evaluate(
        (el, type) =>
          el.dispatchEvent(
            new Event(type, { bubbles: true, cancelable: true }),
          ),
        event,
      );
      assert.equal(allowed, true, event);
    }
    assert.equal(await node.count(), 1);
    assert.deepEqual(await stable(), original);
    assert.equal(await field.inputValue(), text);
    assert.ok(
      await panel.getByText("按钮 · 立即免费使用", { exact: true }).isVisible(),
    );
  }
  const picker = panel.getByRole("dialog", { name: "引用设计元素" });
  await reference.click();
  await picker.waitFor();
  await tools.click();
  await picker.waitFor({ state: "hidden" });
  await menu.waitFor();
  await shot("tools");
  await page.keyboard.press("Escape");
  await reference.click();
  await picker.waitFor();
  await field.click();
  await picker.waitFor({ state: "hidden" });
  assert.ok(
    await panel.getByText("按钮 · 立即免费使用", { exact: true }).isVisible(),
  );
  await btn("选择设计引擎", panel).click();
  await page
    .getByRole("dialog", { name: "设计引擎" })
    .getByLabel("并行上限")
    .waitFor();
  await shot("engine");
  await page.keyboard.press("Escape");
  await btn("新建对话", panel).click();
  await btn("切换对话会话", panel).click();
  const sessions = panel.getByRole("group", { name: "对话会话" });
  await sessions.locator('[aria-current="false"]').first().click();
  await sessions.waitFor({ state: "hidden" });
  assert.equal(await field.inputValue(), text);
  assert.deepEqual(errors, []);
  const result = {
    browser: page.context().browser().version(),
    checks,
    keyboardChecks: 4 * (keys.length + 3),
    draft: text,
  };
  await fs.writeFile(
    path + "/checks.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  return result;
};

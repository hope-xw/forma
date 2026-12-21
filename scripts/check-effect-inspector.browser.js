async (page, { downloadDesignCopy } = {}) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const { unzipSync, strFromU8 } = await import("fflate");
  const button = (name, owner = page) =>
    owner.getByRole("button", { name, exact: true });
  const field = (name, owner = page) => owner.getByLabel(name, { exact: true });
  const click = (name, owner) => button(name, owner).click();
  const menu = (name) => page.getByRole("menuitem", { name, exact: true });
  const option = (name) =>
    page.getByRole("menuitemradio", { name, exact: true });
  const popup = page.locator(".effect-popup");
  const app = page.locator(".app:visible");
  const panel = app.locator(".right-panel");
  const section = panel.locator(".effect-inspector");
  const row = section.locator(".effect-name");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const style = {
    width: 200,
    height: 150,
    x: 0,
    y: 0,
    fill: "#cdd8ff",
    color: "#111111",
    fontSize: 16,
    layout: "free",
    gap: 0,
    padding: 0,
    radius: 24,
  };
  const nodes = ["Plate", "Peer", "Full", "Locked", "Text"].map((name, i) => ({
    id: name,
    name,
    parentId: null,
    hidden: false,
    locked: name === "Locked",
    type: name === "Text" ? "text" : "rectangle",
    text: name === "Text" ? name : "",
    style: {
      ...style,
      x: i * 220,
      ...(name === "Full" && {
        shadows: Array.from({ length: 32 }, (_, x) => ({
          x,
          y: 1,
          blur: 12,
          spread: 0,
          color: "#131415",
          opacity: 0.4,
          inset: false,
          visible: true,
        })),
      }),
    },
  }));
  const fixture = {
    id: "fx-inspector",
    schemaVersion: 1,
    name: "Effects",
    revision: 0,
    tokens: {},
    nodes,
    designSystem: {
      collections: {
        theme: {
          id: "theme",
          name: "Theme",
          modes: [{ id: "base", name: "Base" }],
          defaultModeId: "base",
        },
      },
      variables: {
        frost: {
          id: "frost",
          name: "Frost",
          collectionId: "theme",
          type: "number",
          values: { base: 13 },
          scopes: ["blur", "backdropBlur"],
        },
      },
      styles: {},
      activeModes: {},
    },
  };
  page.setDefaultTimeout(10000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('[data-testid="design-file-input"]').setInputFiles({
    name: "effects.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  const select = (name) => click("选择图层 " + name);
  const pause = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const bounds = async (el) => {
    await el.waitFor();
    await pause();
    const box = await el.boundingBox();
    const view = page.viewportSize();
    assert.ok(
      box.x >= 11 &&
        box.y >= 11 &&
        box.x + box.width <= view.width - 11 &&
        box.y + box.height <= view.height - 11,
      JSON.stringify({ box, view }),
    );
    const failures = await el.evaluate((popup) => {
      const root = popup.getBoundingClientRect();
      const issues =
        popup.scrollWidth > popup.clientWidth + 1 ? ["overflow"] : [];
      for (const c of popup.querySelectorAll("input,button,select")) {
        const r = c.getBoundingClientRect(),
          s = getComputedStyle(c);
        const name = c.getAttribute("aria-label") || c.innerText;
        if (!r.width || !r.height) continue;
        if (r.x < root.x || r.right > root.right || r.width < 16)
          issues.push(["bounds", name, r.width]);
        if (
          c.matches("select") &&
          s.backgroundImage === "none" &&
          s.appearance === "none"
        )
          issues.push(["arrow", name]);
        if (c.matches("button") && c.scrollWidth > c.clientWidth + 1)
          issues.push(["clip", name]);
      }
      return issues;
    });
    assert.deepEqual(failures, []);
    return box;
  };
  const edit = async (name, value) => {
    const input = field(name, popup);
    await input.fill(String(value));
    await input.press("Enter");
    assert.equal(await input.inputValue(), String(value));
  };
  const add = async (name) => {
    await click("添加效果", section);
    await menu(name).click();
    await popup.waitFor();
  };
  const change = async (name) => {
    await click("切换效果类型", popup);
    await option(name).click();
    await popup.waitFor();
  };
  const close = async () => {
    await click("关闭效果设置", popup);
    await popup.waitFor({ state: "hidden" });
  };
  const canvas = page.locator('[data-node-id="Plate"]');
  const glass = canvas.locator("[data-liquid-glass]");
  await select("Plate");
  const empty = (await section.boundingBox()).height;
  assert.equal(await row.count(), 0);
  assert.equal(empty, 37);
  await click("添加效果", section);
  const options = page.getByRole("menu", { name: "效果类型" });
  assert.deepEqual(await options.getByRole("menuitem").allTextContents(), [
    "内阴影",
    "投影",
    "图层模糊",
    "背景模糊",
    "液态玻璃",
  ]);
  assert.ok(await menu("投影").evaluate((el) => el === document.activeElement));
  for (const key of ["Delete", "Backspace", "[", "]"]) {
    await page.keyboard.press(key);
    assert.ok(await options.isVisible(), key);
    assert.equal(await canvas.count(), 1, key);
    assert.equal(await row.count(), 0, key);
  }
  await page.keyboard.press("Escape");
  assert.ok(
    await button("添加效果", section).evaluate(
      (el) => el === document.activeElement,
    ),
  );
  assert.equal(await row.count(), 0);
  await click("添加效果", section);
  // Mixing mouse and keyboard must never leave Enter targeting an item
  // different from the only highlighted row under a stationary pointer.
  const highlighted = () =>
    options
      .getByRole("menuitem")
      .evaluateAll((items) =>
        items
          .filter(
            (item) =>
              !["rgba(0, 0, 0, 0)", "transparent"].includes(
                getComputedStyle(item).backgroundColor,
              ),
          )
          .map((item) => [item.textContent, item === document.activeElement]),
      );
  await menu("内阴影").hover();
  assert.deepEqual(await highlighted(), [["内阴影", true]]);
  await page.keyboard.press("End");
  assert.deepEqual(await highlighted(), [["液态玻璃", true]]);
  await page.keyboard.press("Enter");
  await popup.waitFor();
  assert.deepEqual(await row.allTextContents(), ["液态玻璃"]);
  await glass.first().waitFor({ state: "attached" });
  await click("清透", popup);
  await edit("液态玻璃高光", 71);
  await close();
  await click("隐藏液态玻璃");
  assert.equal(await glass.count(), 0);
  await click("显示液态玻璃");
  await click("编辑液态玻璃");
  assert.equal(await field("液态玻璃高光").inputValue(), "71");
  await change("背景模糊");
  await edit("背景模糊", 18);
  const draft = field("背景模糊", popup);
  await draft.fill("3/0");
  await draft.press("Enter");
  assert.equal(await draft.getAttribute("aria-invalid"), "true");
  await draft.press("Escape");
  assert.ok(
    await popup.isVisible(),
    "Escape should clear the draft before closing settings",
  );
  assert.equal(await draft.inputValue(), "18");
  await click("切换效果类型", popup);
  const menuBox = await bounds(options),
    settingsBox = await bounds(popup);
  assert.ok(menuBox.y + menuBox.height <= settingsBox.y + 5);
  assert.equal(await option("背景模糊").getAttribute("aria-checked"), "true");
  await page.keyboard.press("Escape");
  await options.waitFor({ state: "hidden" });
  assert.ok(await popup.isVisible());
  await change("图层模糊");
  assert.equal(await field("图层模糊").inputValue(), "18");
  await click("绑定变量 blur", popup);
  const chooser = page.getByRole("dialog", { name: "选择变量 blur" });
  await bounds(chooser);
  await chooser.getByText("Frost", { exact: true }).click();
  assert.equal(await field("图层模糊").inputValue(), "13");
  await click("隐藏图层模糊");
  await click("显示图层模糊");
  await click("编辑图层模糊");
  await button("解除变量 blur", popup).waitFor();
  await click("解除变量 blur", popup);
  await edit("图层模糊", 0);
  await close();
  await click("移除图层模糊");
  assert.equal(await row.count(), 0);
  await click("撤销");
  await click("编辑图层模糊");
  assert.equal(await field("图层模糊").inputValue(), "0");
  await click("重做");
  assert.equal(await row.count(), 0);
  for (const x of [3, 6, 9]) {
    await add("投影");
    await edit("阴影 " + x / 3 + " X", x);
    await close();
  }
  const three = (await section.boundingBox()).height;
  assert.equal(three, 143);
  await click("编辑投影 1");
  assert.equal((await section.boundingBox()).height, three);
  await popup.locator(".paint-swatch").click();
  const picker = page.locator(".color-popover");
  const colorBox = await bounds(picker);
  assert.ok(colorBox.x + colorBox.width <= (await popup.boundingBox()).x);
  await page.keyboard.press("Escape");
  await picker.waitFor({ state: "hidden" });
  assert.ok(await popup.isVisible());
  await change("内阴影");
  assert.equal(await field("阴影 1 X").inputValue(), "3");
  await close();
  const drag = async (a, b, cancel = false) => {
    const start = await a.boundingBox(),
      end = await b.boundingBox();
    await page.mouse.move(
      start.x + start.width / 2,
      start.y + start.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
      steps: 8,
    });
    if (cancel) await page.keyboard.press("Escape");
    await page.mouse.up();
    await pause();
  };
  const grips = section.locator(".effect-grip");
  await drag(grips.first(), grips.last(), true);
  assert.deepEqual(await row.allTextContents(), ["内阴影", "投影", "投影"]);
  await drag(grips.first(), grips.last());
  assert.deepEqual(await row.allTextContents(), ["投影", "投影", "内阴影"]);
  assert.equal(await popup.count(), 0);
  await click("撤销");
  await row.first().press("Alt+ArrowDown");
  assert.deepEqual(await row.allTextContents(), ["投影", "内阴影", "投影"]);
  await click("撤销");
  await click("编辑内阴影 1");
  await select("Peer");
  assert.equal(await popup.count(), 0);
  assert.equal(await row.count(), 0);
  await select("Full");
  await click("添加效果", section);
  assert.equal(await menu("投影").getAttribute("aria-disabled"), "true");
  await menu("背景模糊").click();
  assert.equal(await row.count(), 33);
  await close();
  await select("Locked");
  assert.ok(await button("添加效果", section).isDisabled());
  await select("Text");
  await click("添加效果", section);
  assert.equal(await menu("液态玻璃").getAttribute("aria-disabled"), "true");
  await page.keyboard.press("Escape");
  await select("Peer");
  await add("液态玻璃");
  await click("清透", popup);
  await close();
  await select("Plate");
  await button("选择图层 Peer").click({ modifiers: ["Shift"] });
  assert.equal(await section.getByText("部分", { exact: true }).count(), 4);
  await click("编辑液态玻璃");
  await edit("液态玻璃折射", 39);
  await close();
  await select("Plate");
  assert.equal(await button("编辑液态玻璃").count(), 0);
  await select("Peer");
  await click("编辑液态玻璃");
  assert.equal(await field("液态玻璃折射").inputValue(), "39");
  await close();
  await click("移除液态玻璃");
  assert.equal(await row.count(), 0);
  await page
    .getByTitle(/^已保存到(此浏览器|本机)$/)
    .first()
    .waitFor({ state: "attached" });
  await page.reload();
  await select("Peer");
  assert.equal(await row.count(), 0);
  await select("Plate");
  assert.equal(await row.count(), 3);
  await page.getByRole("separator", { name: "属性栏宽度" }).press("Home");
  await page.setViewportSize({ width: 1024, height: 480 });
  const geometries = [];
  for (const theme of ["light", "dark"]) {
    if ((await app.getAttribute("data-theme")) !== theme)
      await click(theme === "light" ? "切换浅色主题" : "切换深色主题");
    await click("编辑内阴影 1");
    await bounds(popup);
    await click("切换效果类型");
    await bounds(options);
    await option("液态玻璃").click();
    await bounds(popup);
    await close();
    await click("撤销");
    await click("添加填充层");
    await click("添加填充层");
    await click("添加描边");
    await click("添加描边层");
    const paint = panel.locator(".stack-editor .paint-layer");
    const heights = await paint.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect().height),
    );
    assert.deepEqual(heights, [28, 28, 28, 28]);
    const input = field("填充层 1 HEX");
    await input.fill("11aaff");
    await input.press("Enter");
    await panel.locator(".paint-settings").first().press("Alt+ArrowDown");
    assert.equal(
      (await field("填充层 2 HEX").inputValue()).toUpperCase(),
      "11AAFF",
    );
    await click("填充层 2 设置");
    const picker = page.locator(".paint-popup");
    await field("填充类型", picker).selectOption("radial");
    await bounds(picker);
    await click("关闭色层设置", picker);
    await click("描边层 1 设置");
    await bounds(picker);
    await field("描边类型", picker).selectOption("linear");
    await bounds(picker);
    await click("关闭色层设置", picker);
    geometries.push({
      theme,
      heights,
      width: (await panel.boundingBox()).width,
    });
    for (let i = 0; i < 8; i++) await click("撤销");
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  // Style edits belong to the definition. Deleting an effect on just one of
  // two instances must remain a local override across a native file round trip.
  await select("Peer");
  const ds = page.locator(".ds-dialog");
  await click("变量与样式");
  await click("样式", ds);
  await field("新建样式类型", ds).selectOption("effect");
  await click("新建样式", ds);
  await click("添加效果", ds);
  await menu("液态玻璃").click();
  await bounds(popup);
  await click("清透", popup);
  await edit("液态玻璃透光", 53);
  await close();
  await click("应用样式", ds);
  await click("关闭变量与样式", ds);
  await button("解除效果样式", section).waitFor();
  assert.deepEqual(await row.allTextContents(), ["液态玻璃"]);
  await select("Plate");
  await click("应用或新建效果样式", section);
  await click("效果样式 1", page.locator(".style-picker-popover"));
  await click("编辑液态玻璃", section);
  assert.equal(await field("液态玻璃透光", popup).inputValue(), "53");
  await close();
  await click("移除液态玻璃", section);
  assert.equal(await row.count(), 0);
  await select("Peer");
  await click("编辑液态玻璃", section);
  assert.equal(await field("液态玻璃透光", popup).inputValue(), "53");
  await close();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    downloadDesignCopy ? downloadDesignCopy() : click("设计文件"),
  ]);
  const data = await readFile(await download.path());
  const saved = JSON.parse(strFromU8(unzipSync(data)["document.json"]));
  const plate = saved.nodes.find((n) => n.id === "Plate"),
    peer = saved.nodes.find((n) => n.id === "Peer");
  assert.equal(peer.styleBindings.effect, plate.styleBindings.effect);
  assert.ok(plate.styleOverrides.includes("liquidGlass"));
  assert.equal(
    saved.designSystem.styles[peer.styleBindings.effect].properties.liquidGlass
      .transmission,
    53,
  );
  await app.locator('[data-testid="design-file-input"]').setInputFiles({
    name: "effects-reopen.forma",
    mimeType: "application/vnd.forma.design+zip",
    buffer: data,
  });
  await select("Plate");
  assert.equal(await row.count(), 0);
  await select("Peer");
  await click("解除效果样式", section);
  await click("编辑液态玻璃", section);
  assert.equal(await field("液态玻璃透光", popup).inputValue(), "53");
  await close();
  assert.deepEqual(errors, []);
  return {
    empty,
    three,
    menuBox,
    settingsBox,
    geometries,
    shadowCapacity: 32,
    independentEdits: true,
    reopened: true,
    styleOverrideAndFile: true,
  };
};

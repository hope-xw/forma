async (page, { downloadDesignCopy } = {}) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const { unzipSync, strFromU8 } = await import("fflate");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name, root = page) =>
    root.getByRole("button", { name, exact: true });
  const field = (name, root = page) => root.getByLabel(name, { exact: true });
  const click = (name, root) => button(name, root).click();
  const select = (name) => click("选择图层 " + name);
  const app = page.locator(".app:visible");
  const panel = app.locator(".right-panel");
  const input = app.locator('[data-testid="design-file-input"]');
  const bg = (locator) =>
    locator.evaluate((el) => {
      const s = getComputedStyle(el);
      return { image: s.backgroundImage, color: s.backgroundColor };
    });
  const node = (name, attr = "data-node-id") =>
    page.locator("[" + attr + '="' + name + '"]').first();
  const edit = async (name, value) => {
    const target = field(name);
    await target.fill(String(value));
    await target.press("Enter");
    assert.equal(await target.inputValue(), String(value));
  };
  const add = async (name) => {
    await click("添加效果", panel);
    await page.getByRole("menuitem", { name, exact: true }).click();
    await page.locator(".effect-popup").waitFor();
  };
  const style = {
    fill: "#dddddd",
    color: "#111111",
    fontSize: 16,
    layout: "free",
    gap: 0,
    padding: 0,
    width: 140,
    height: 110,
    radius: 16,
  };
  const fixture = {
    id: "paint-inspector",
    name: "Paint",
    revision: 0,
    schemaVersion: 1,
    tokens: {},
    nodes: ["Board", "Surface", "Glass", "Frost"].map((id, i) => ({
      id,
      name: id,
      parentId: i ? "Board" : null,
      type: i ? "rectangle" : "frame",
      text: "",
      hidden: false,
      locked: false,
      style: {
        ...style,
        ...(i
          ? { x: 20 + (i - 1) * 165, y: 40 }
          : {
              x: 0,
              y: 0,
              width: 520,
              height: 198,
              fill: "#705aff",
              radius: 0,
            }),
      },
      ...(i === 1 && {
        variableBindings: { fill: "paper", fillOpacity: "strength" },
      }),
    })),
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
        paper: {
          id: "paper",
          name: "Color/Surface/Neutral 400 charcoal",
          collectionId: "theme",
          type: "color",
          values: { base: "#dddddd" },
          scopes: ["fill"],
        },
        strength: {
          id: "strength",
          name: "Strength",
          collectionId: "theme",
          type: "number",
          values: { base: 0.37 },
          scopes: ["fillOpacity"],
        },
      },
      styles: {},
      activeModes: {},
    },
  };
  page.setDefaultTimeout(10000);
  await page.setViewportSize({ width: 1100, height: 620 });
  await input.setInputFiles({
    name: "paints.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await select("Surface");
  const box = button("添加填充层", panel).locator("xpath=ancestor::section[1]");
  const layer = node("Surface");
  const initial = await bg(layer);
  assert.match(initial.color, /221, 221, 221, 0\.37/);
  const width = page.getByRole("separator", { name: "属性栏宽度" });
  const widths = [];
  // Home and End exercise the real divider below. Also measure each integer
  // width, including the gap and padding changes between the two extremes.
  const paintFit = await box.evaluate((section) => {
    const host = section.closest(".app");
    const prop = "--preferred-right";
    const prior = host.style.getPropertyValue(prop);
    const row = section.querySelector(".base-paint-row");
    const title = row.querySelector(".binding-trigger > span");
    const hex = row.querySelector("input");
    const failed = [];
    let checked = 0;
    try {
      for (let w = 256; w <= 400; ++w) {
        host.style.setProperty(prop, w + "px");
        const nameWidth = title.getBoundingClientRect().width;
        if (
          section.clientWidth !== w - 1 ||
          (w >= 290 && nameWidth < 39.5) ||
          (w === 256 && nameWidth !== 0) ||
          hex.scrollWidth > hex.clientWidth + 1 ||
          row.scrollWidth > row.clientWidth + 1
        )
          failed.push([
            w,
            nameWidth,
            hex.value,
            hex.clientWidth,
            hex.scrollWidth,
          ]);
        checked++;
      }
    } finally {
      if (prior) host.style.setProperty(prop, prior);
      else host.style.removeProperty(prop);
    }
    return { checked, failed };
  });
  assert.deepEqual(paintFit, { checked: 145, failed: [] });
  for (const key of ["Home", "End", "Home"]) {
    await width.press(key);
    const result = await box.evaluate((section) => {
      const bound = section.getBoundingClientRect();
      const row = section.querySelector(".base-paint-row");
      const bad = [...row.querySelectorAll("button,input")]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.width < 16 ||
            r.left < bound.left ||
            r.right > bound.right ||
            el.scrollWidth > el.clientWidth + 1
          );
        })
        .map((e) => [
          e.getAttribute("aria-label"),
          bound.width,
          e.clientWidth,
          e.scrollWidth,
        ]);
      return { width: bound.width, height: bound.height, bad };
    });
    assert.deepEqual(result.bad, []);
    widths.push(result);
  }
  await click("隐藏填充");
  assert.match((await bg(layer)).color, /^rgba?\(.*?, 0\)$/);
  await click("显示填充");
  assert.deepEqual(await bg(layer), initial);
  await click("添加填充层");
  await click("移除填充");
  assert.equal(await field("填充层 1 HEX").count(), 1);
  assert.equal(await field("填充 HEX").count(), 0);
  await click("撤销");
  assert.deepEqual(await field("填充不透明度").inputValue(), "37");
  await click("撤销");
  assert.deepEqual(await bg(layer), initial);
  await click("移除填充");
  const empty = (
    await button("添加填充").locator("xpath=ancestor::section[1]").boundingBox()
  ).height;
  assert.equal(empty, 37);
  await click("添加填充");
  assert.equal(await field("填充不透明度").inputValue(), "100");
  await click("撤销");
  await click("撤销");
  assert.deepEqual(await bg(layer), initial);
  await click("添加描边");
  const stroke = field("描边 HEX");
  const savedStroke = await stroke.inputValue();
  const checkActions = async () => {
    const rows = await panel
      .locator(".base-paint-row,.effect-row,.stack-editor .paint-layer")
      .evaluateAll((nodes) =>
        nodes.map((row) =>
          [...row.querySelectorAll(":scope > button.icon-btn")]
            .slice(-2)
            .map((b) => {
              const rect = b.getBoundingClientRect();
              return rect.x + rect.width / 2;
            }),
        ),
      );
    assert.ok(rows.length >= 2);
    for (const centers of rows) {
      assert.equal(centers.length, 2);
      assert.ok(
        Math.abs(centers[1] - centers[0] - 30) < 1,
        JSON.stringify(rows),
      );
      assert.ok(
        centers.every((x, i) => Math.abs(x - rows[0][i]) < 1),
        JSON.stringify(rows),
      );
    }
  };
  await checkActions();
  await click("隐藏描边");
  await click("显示描边");
  assert.equal(await stroke.inputValue(), savedStroke);
  await click("移除描边");
  assert.equal(await stroke.count(), 0);
  await click("撤销");
  assert.equal(await stroke.inputValue(), savedStroke);
  await field("填充类型", panel).selectOption("linear");
  const picker = page.getByRole("dialog", { name: "渐变设置" });
  await picker.waitFor();
  await edit("渐变角度", 64);
  await edit("色标 1 位置", 15);
  await click("编辑色标 2颜色", picker);
  await page.keyboard.press("Escape");
  await picker.waitFor();
  await page.keyboard.press("Escape");
  await picker.waitFor({ state: "hidden" });
  const compact = (await box.boundingBox()).height;
  assert.equal(compact, widths[2].height);
  assert.equal(await field("填充不透明度").inputValue(), "37");
  assert.match((await bg(layer)).image, /64deg/);
  await click("填充 线性渐变");
  await picker.waitFor();
  await select("Frost");
  await picker.waitFor({ state: "hidden" });
  await select("Surface");
  await click("隐藏填充");
  assert.equal((await bg(layer)).image, "none");
  await add("投影");
  await click("关闭效果设置");
  await checkActions();
  await select("Glass");
  await add("液态玻璃");
  await click("清透");
  await edit("液态玻璃折射", 52);
  await click("关闭效果设置");
  await select("Frost");
  await add("背景模糊");
  await edit("背景模糊", 17);
  await click("关闭效果设置");
  await click("移除填充");
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    downloadDesignCopy ? downloadDesignCopy() : click("设计文件"),
  ]);
  const bytes = await readFile(await file.path());
  const doc = JSON.parse(strFromU8(unzipSync(bytes)["document.json"]));
  const saved = doc.nodes.find((n) => n.id === "Surface");
  assert.deepEqual(saved.variableBindings, {
    fill: "paper",
    fillOpacity: "strength",
  });
  assert.equal(saved.style.fillState, "hidden");
  assert.equal(saved.style.gradient.angle, 64);
  assert.equal(saved.style.gradient.stops[0].offset, 0.15);
  assert.equal(doc.nodes.find((n) => n.id === "Frost").style.fillState, "none");
  await input.setInputFiles({
    name: "paints.forma",
    mimeType: "application/vnd.forma.design+zip",
    buffer: bytes,
  });
  await select("Surface");
  await click("显示填充");
  assert.match((await bg(layer)).image, /64deg/);
  await click("隐藏填充");
  await select("Frost");
  await button("添加填充").waitFor();
  await select("Board");
  await click("预览");
  const preview = page.getByRole("dialog", { name: "交互预览", exact: true });
  await preview.waitFor();
  const runtime = (name) =>
    preview.locator('[data-design-id="' + name + '"]').first();
  assert.equal((await bg(runtime("Surface"))).image, "none");
  await runtime("Glass")
    .locator("[data-liquid-glass]")
    .first()
    .waitFor({ state: "attached" });
  assert.match(
    await runtime("Frost").evaluate(
      (e) =>
        getComputedStyle(e).backdropFilter ||
        getComputedStyle(e).webkitBackdropFilter,
    ),
    /17px/,
  );
  await click("关闭预览");
  if (!downloadDesignCopy) {
    const [zip] = await Promise.all([
      page.waitForEvent("download"),
      click("导出 React 项目"),
    ]);
    await zip.saveAs("output/playwright/paint-inspector-check.zip");
  }
  assert.deepEqual(errors, []);
  return {
    empty,
    widths,
    paintFit,
    compact,
    opacityAndBindings: true,
    fileReopened: true,
    preview: true,
    errors,
  };
};

async (page) => {
  const { strict: assert } = await import("node:assert");
  const { mkdir, readFile, writeFile } = await import("node:fs/promises");
  const { createRequire } = await import("node:module");
  const fromProject = createRequire(
    process.env.FORMA_REPO_ROOT + "/package.json",
  );
  const { strFromU8, unzipSync } = fromProject("fflate");
  const out = "output/playwright/ui-systems/";
  await mkdir(out, { recursive: true });
  page.setDefaultTimeout(8000);
  const results = {
    status: "incomplete",
    browser: page.context().browser()?.version(),
    viewport: page.viewportSize(),
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const ds = page.locator(".ds-dialog");
  const open = async () => {
    await button("变量与样式").click();
    await ds.waitFor();
  };
  const close = async () => button("关闭变量与样式").click();
  const set = async (name, value, key = "Enter") => {
    const el = label(name);
    await el.fill(value);
    await el.press(key);
  };
  const download = async (name) => {
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      button(name).click(),
    ]);
    return readFile(await d.path());
  };
  const readSystem = async () =>
    JSON.parse((await download("导出设计系统")).toString()).system;
  const canvas = page.locator(".editor-canvas");
  const layer = (id) => canvas.locator('[data-node-id="' + id + '"]');
  const fill = async (id) =>
    layer(id).evaluate((el) => getComputedStyle(el).backgroundColor);
  const select = async (id) =>
    page.locator('[data-layer-id="' + id + '"] .layer-main').click();
  const saved = async () =>
    page.getByTitle(/^已保存到(此浏览器|本机)$/).waitFor({ state: "attached" });
  const snap = async (name) => page.screenshot({ path: out + name + ".png" });
  const theme = {
    id: "theme",
    name: "Palette",
    defaultModeId: "day",
    modes: [
      { id: "day", name: "Day" },
      { id: "night", name: "Night" },
    ],
  };
  const alias = {
    id: "aliases",
    name: "Roles",
    defaultModeId: "base",
    modes: [{ id: "base", name: "Base" }],
  };
  const system = {
    collections: { theme, aliases: alias },
    variables: {
      ink: {
        id: "ink",
        name: "Ink",
        type: "color",
        collectionId: "theme",
        values: { day: "#1A447A", night: "#DD7700" },
      },
      brand: {
        id: "brand",
        name: "Brand",
        type: "color",
        collectionId: "aliases",
        values: { base: "#334455" },
      },
      gap: {
        id: "gap",
        name: "Gap",
        type: "number",
        collectionId: "aliases",
        values: { base: 12 },
      },
    },
    styles: {},
    activeModes: {},
  };
  const node = (id, x) => ({
    id,
    name: id,
    parentId: null,
    type: "frame",
    hidden: false,
    locked: false,
    text: "",
    style: {
      x,
      y: 0,
      width: 260,
      height: 260,
      layout: "free",
      fill: "#667788",
      color: "#FFFFFF",
      radius: 0,
      padding: 0,
      gap: 0,
      fontSize: 16,
      stroke: "#111111",
      strokeWidth: 1,
    },
  });
  const load = async () => {
    const doc = {
      schemaVersion: 1,
      id: "systems-cases",
      name: "UI 系统验收",
      revision: 0,
      designSystem: system,
      tokens: { legacy: { name: "Old", value: "#556677" } },
      nodes: [
        { ...node("Primary", 0), variableBindings: { fill: "brand" } },
        node("Plain", 290),
        { ...node("Old", 580), fillToken: "legacy" },
      ],
    };
    await page.getByTestId("design-file-input").setInputFiles({
      name: "systems.forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    await layer("Primary").waitFor();
  };
  try {
    // Set a cross-collection alias, reject a cycle, undo and edit again.
    await load();
    await open();
    const coll = async (name) =>
      ds
        .getByRole("button", { name: new RegExp("^" + name) })
        .first()
        .click();
    await coll("Roles");
    const binding = label("引用 Brand Base");
    assert.equal(await binding.locator('option[value="gap"]').count(), 0);
    await binding.selectOption("ink");
    assert.equal(await fill("Primary"), "rgb(26, 68, 122)");
    await coll("Palette");
    await label("引用 Ink Day").selectOption("brand");
    const error = ds.getByRole("alert");
    await error.waitFor();
    const cycle = await error.innerText();
    assert.match(cycle, /循环/);
    assert.equal((await readSystem()).variables.ink.values.day, "#1A447A");
    await button("清除设计系统错误").click();
    await button("撤销设计系统修改").click();
    assert.equal((await readSystem()).variables.brand.values.base, "#334455");
    await coll("Roles");
    await binding.selectOption("ink");
    assert.equal(await fill("Primary"), "rgb(26, 68, 122)");
    await close();
    await canvas.focus();
    await page.keyboard.press("Escape");
    await label("模式 Palette").selectOption("night");
    assert.equal(await fill("Primary"), "rgb(221, 119, 0)");
    await open();
    await coll("Roles");
    await binding.selectOption("");
    const detached = (await readSystem()).variables.brand.values.base;
    assert.equal(detached.toLowerCase(), "#dd7700");
    results.alias = { cycle, detached };
    await label("变量名称 Brand").click();
    // Reopen and verify the platform strings in the read-only inspector.
    const syntax = {
      Web: "var(--ui-brand)",
      React: "tokens.brand",
      iOS: "Color.brand",
      Android: "R.color.brand",
    };
    const code = (p) => (p === "Web" ? "Web (CSS)" : p) + " 代码语法";
    await set("变量代码名称", "--brand-primary");
    for (const [p, value] of Object.entries(syntax)) await set(code(p), value);
    await set(code("React"), "", "Tab");
    assert.deepEqual((await readSystem()).variables.brand.platformCodeSyntax, {
      web: syntax.Web,
      ios: syntax.iOS,
      android: syntax.Android,
    });
    await set(code("React"), syntax.React);
    await set(code("Android"), "cancel", "Escape");
    if (!(await ds.isVisible())) {
      await open();
      await coll("Roles");
      await label("变量名称 Brand").click();
    }
    assert.deepEqual((await readSystem()).variables.brand.platformCodeSyntax, {
      web: syntax.Web,
      react: syntax.React,
      ios: syntax.iOS,
      android: syntax.Android,
    });
    const scope = ds
      .locator(".scope-list label")
      .filter({ hasText: /^(填充|填充颜色|fill)$/ })
      .first();
    await scope.locator("input").check();
    assert.deepEqual((await readSystem()).variables.brand.scopes, ["fill"]);
    await snap("01-syntax");
    await close();
    await select("Primary");
    const scopeProbe = async (prop, want) => {
      await button("绑定变量 " + prop).click();
      await label("搜索变量 " + prop).fill("Brand");
      const count = await page
        .locator(".binding-option")
        .filter({ hasText: "Brand" })
        .count();
      assert.equal(count, want, prop);
      await button("关闭变量列表").click();
      return count;
    };
    const restricted = [
      await scopeProbe("fill", 1),
      await scopeProbe("stroke", 0),
    ];
    await open();
    await coll("Roles");
    await label("变量名称 Brand").click();
    await button("重置变量作用域").click();
    await close();
    results.scopes = {
      restricted,
      unrestricted: [
        await scopeProbe("stroke", 1),
        await scopeProbe("width", 0),
      ],
    };
    await saved();
    await page.reload();
    await layer("Primary").waitFor();
    await select("Primary");
    await canvas.focus();
    await page.keyboard.press("Shift+D");
    const panel = label("绑定设计变量");
    for (const [p, value] of Object.entries(syntax)) {
      await panel.getByRole("tab", { name: p, exact: true }).click();
      assert.ok((await panel.innerText()).includes(value));
    }
    results.syntax = syntax;
    await button("退出开发模式").click();
    await open();
    await button("添加 Forma 基础体系").click();
    const added = await readSystem();
    const counts = {};
    for (const name of ["primitives", "semantic", "layout"])
      counts[name] = added.collections[name].modes.map((m) => m.name);
    assert.deepEqual(counts, {
      primitives: ["Base"],
      semantic: ["Light", "Dark"],
      layout: ["Comfortable", "Compact"],
    });
    await coll("Primitives");
    await set("集合名称", "Modified");
    await button("添加 Forma 基础体系").click();
    assert.equal((await readSystem()).collections.primitives.name, "Modified");
    assert.equal(await fill("Plain"), "rgb(102, 119, 136)");
    results.foundations = counts;
    await close();
    const stroke = async (id) =>
      layer(id).evaluate((el) => {
        const s = getComputedStyle(el);
        return [s.borderLeftWidth, s.borderTopWidth, s.borderTopColor];
      });
    await select("Primary");
    await open();
    await ds.getByRole("button", { name: "样式", exact: true }).click();
    await label("新建样式类型").selectOption("stroke");
    await button("新建样式").click();
    await set("样式名称", "Border/Action");
    await set("样式描边 HEX", "889922");
    await set("样式属性 strokeWidth", "4");
    await set("上边宽度", "7");
    await button("应用样式").click();
    await select("Plain");
    await button("应用样式").click();
    await label("样式描边可见").uncheck();
    const hidden = await stroke("Primary");
    await label("样式描边可见").check();
    await set("样式描边 HEX", "3366EE");
    const strokes = await Promise.all(["Primary", "Plain"].map(stroke));
    results.strokes = { hidden, strokes };
    assert.deepEqual(strokes, [
      ["4px", "7px", "rgb(51, 102, 238)"],
      ["4px", "7px", "rgb(51, 102, 238)"],
    ]);
    assert.equal(hidden[0], "0px");
    const edgeNames = ["上", "右", "下", "左"];
    // Capture the discrepancy separately so the remaining operations can still be checked.
    const readEdges = () =>
      Promise.all(
        edgeNames.map((name) =>
          label(name + "描边")
            .inputValue()
            .then(Number),
        ),
      );
    const actualEdges = async () =>
      layer("Plain").evaluate((el) => {
        const css = getComputedStyle(el);
        return [
          css.borderTopWidth,
          css.borderRightWidth,
          css.borderBottomWidth,
          css.borderLeftWidth,
        ].map(parseFloat);
      });
    const readback = await readEdges();
    const drawn = await actualEdges();
    assert.deepEqual(drawn, [7, 4, 4, 4]);
    results.strokeReadback = {
      order: edgeNames,
      readback,
      drawn,
      consistent: drawn.every((v, i) => v === readback[i]),
      blendControl: await label("样式属性 strokeBlendMode").getAttribute(
        "type",
      ),
    };
    await snap("02-stroke");
    if (results.strokeReadback.blendControl === "number") {
      const beforeInvalid = await readSystem();
      await set("样式属性 strokeBlendMode", "1");
      if (await error.isVisible()) {
        results.strokeReadback.blendError = await error.innerText();
        await snap("02c-blend");
        await button("清除设计系统错误").click();
      }
      assert.deepEqual(await readSystem(), beforeInvalid);
    }
    await close();
    await snap("02b-inspector");
    await select("Old");
    assert.equal(await fill("Old"), "rgb(85, 102, 119)");
    await open();
    await button("迁移旧颜色变量").click();
    const migrated = await readSystem();
    const old = Object.values(migrated.variables).find((v) => v.name === "Old");
    assert.ok(old);
    await button("撤销设计系统修改").click();
    assert.equal((await readSystem()).variables[old.id], undefined);
    assert.equal(await fill("Old"), "rgb(85, 102, 119)");
    await button("重做设计系统修改").click();
    await close();
    await saved();
    await page.reload();
    await layer("Old").waitFor();
    await select("Old");
    assert.ok((await button("绑定变量 fill").innerText()).includes("Old"));
    results.legacy = { migrated: old.values, reopened: await fill("Old") };
    assert.equal(results.legacy.reopened, "rgb(85, 102, 119)");
    await open();
    const originalSystem = await readSystem();
    // Invalid imports must be reversible and keep every existing definition.
    const errors = {};
    const invalid = structuredClone(system);
    invalid.variables.brand.values.base = { alias: "gone" };
    const invalidType = structuredClone(system);
    invalidType.variables.brand.values.base = { alias: "gap" };
    for (const [name, content] of Object.entries({
      tooLarge: Buffer.alloc(10000001),
      version: { format: "forma/design-system", version: 2, system },
      schema: { format: "forma/design-system", version: 1, system: {} },
      missing: { format: "forma/design-system", version: 1, system: invalid },
      type: { format: "forma/design-system", version: 1, system: invalidType },
    })) {
      await ds.locator("input[type=file]").setInputFiles({
        name: "invalid.json",
        mimeType: "application/json",
        buffer: Buffer.isBuffer(content)
          ? content
          : Buffer.from(JSON.stringify(content)),
      });
      await error.waitFor();
      errors[name] = await error.innerText();
      if (name === "schema" || name === "tooLarge") await snap("03-" + name);
      await button("清除设计系统错误").click();
      assert.deepEqual(await readSystem(), originalSystem);
    }
    results.rejections = errors;
    await close();
    await select("Primary");
    // Inspect only the files from this run. No install or build is assumed.
    const tokens = async () => {
      const entries = unzipSync(await download("导出 React 项目"));
      const text = (key) => strFromU8(entries[key]);
      const css = text("src/tokens.css");
      const json = JSON.parse(text("design-system.json")).system;
      const data = JSON.parse(
        text("src/tokens.ts")
          .split("export const tokens = ")[1]
          .split(" as const;")[0],
      );
      const names = Object.values(data).map((t) => t.cssName);
      assert.equal(new Set(names).size, names.length);
      for (const name of names) assert.ok(css.includes(name + ":"));
      return {
        brand: data.brand.cssName,
        ink: data.ink.cssName,
        gap: data.gap.cssName,
        brandName: json.variables.brand.codeSyntax,
      };
    };
    const first = await tokens();
    assert.equal(first.brand, "--brand-primary");
    assert.equal(first.brandName, first.brand);
    await open();
    await coll("Palette");
    await label("变量名称 Ink").click();
    await set("变量代码名称", "--brand-primary");
    await coll("Roles");
    await label("变量名称 Gap").click();
    await set("变量代码名称", "invalid name");
    await close();
    const second = await tokens();
    for (const v of [second.brand, second.ink, second.gap])
      assert.match(v, /^--forma-/);
    results.codeNames = { first, second };
    for (const [name, w, h] of [
      ["移动端画板", 393, 852],
      ["桌面端画板", 1440, 900],
      ["收起引导", 0, 0],
    ]) {
      await page.getByTitle("新建空白文件").click();
      const welcome = label("快速开始");
      await welcome.waitFor();
      await welcome.getByRole("button", { name: new RegExp(name) }).click();
      await welcome.waitFor({ state: "hidden" });
      const nodes = canvas.locator("[data-node-id]");
      assert.equal(await nodes.count(), w ? 1 : 0);
      if (w) {
        assert.deepEqual(
          await nodes.first().evaluate((e) => [e.offsetWidth, e.offsetHeight]),
          [w, h],
        );
      } else {
        await canvas.focus();
        await page.keyboard.press("t");
        await page.keyboard.press("Enter");
        await canvas.locator('[data-node-type="text"]').waitFor();
      }
      results[name] = [w, h];
    }
    const press = async (key) => {
      await canvas.focus();
      await page.keyboard.press(key);
    };
    const selected = canvas.locator(".design-node.selected");
    await press("Escape");
    await press("r");
    await press("Enter");
    await press("ControlOrMeta+d");
    const dup = await selected.getAttribute("data-node-id");
    const original = await canvas
      .locator('[data-node-type="rectangle"]')
      .first()
      .getAttribute("data-node-id");
    assert.notEqual(dup, original);
    const ids = [original, dup];
    const geometry = async () =>
      Promise.all(
        ids.map(async (id) => {
          const r = await layer(id).boundingBox();
          return [r.x, r.y, r.width, r.height].map(Math.round);
        }),
      );
    const before = await geometry();
    await page
      .locator('[data-layer-id="' + original + '"] .layer-main')
      .click({ modifiers: ["ControlOrMeta"] });
    assert.equal(await selected.count(), 2);
    const verifyGroup = async (type) => {
      assert.equal(await selected.getAttribute("data-node-type"), type);
      assert.deepEqual(
        await selected
          .locator("[data-node-id]")
          .evaluateAll((els) => els.map((e) => e.dataset.nodeId)),
        ids,
      );
      assert.deepEqual(await geometry(), before);
    };
    await press("ControlOrMeta+g");
    await verifyGroup("group");
    await press("ControlOrMeta+Shift+g");
    assert.equal(await canvas.locator('[data-node-type="group"]').count(), 0);
    assert.deepEqual(await geometry(), before);
    await press("Alt+ControlOrMeta+g");
    await verifyGroup("frame");
    results.group = { before, after: await geometry() };
    await select(original);
    assert.equal(await selected.getAttribute("data-node-id"), original);
    await set("填充 HEX", "2543E9");
    await press("Alt+ControlOrMeta+c");
    await select(dup);
    await set("宽度", "72");
    const metric = async () =>
      layer(dup).evaluate((e) => {
        const css = getComputedStyle(e);
        return [
          e.offsetLeft,
          e.offsetTop,
          e.offsetWidth,
          e.offsetHeight,
          css.display,
          css.gap,
          css.padding,
        ];
      });
    const initial = await metric();
    assert.notEqual(await fill(dup), await fill(original));
    await press("Alt+ControlOrMeta+v");
    const changed = await metric();
    assert.deepEqual(initial, changed);
    assert.equal(await fill(dup), "rgb(37, 67, 233)");
    results.stylePaste = { initial, changed, color: await fill(dup) };
    results.status = "completed";
    results.findings = {
      sideWidthMismatch: !results.strokeReadback.consistent,
      numericBlendControl: results.strokeReadback.blendControl === "number",
      rawValidationError: errors.schema.includes("invalid_type"),
      oversizedReasonMissing: !errors.tooLarge.includes("10 MB"),
    };
  } catch (e) {
    await snap("error");
    throw e;
  } finally {
    await writeFile(
      out + "results.json",
      JSON.stringify(results, null, 2) + "\n",
    );
  }
  return results;
};

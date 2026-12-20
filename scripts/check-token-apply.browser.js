async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const { readFile } = await import("node:fs/promises");
  const { createRequire } = await import("node:module");
  const { resolve } = await import("node:path");
  const fromProject = createRequire(
    resolve(process.env.FORMA_REPO_ROOT ?? process.cwd(), "package.json"),
  );
  const { strFromU8, unzipSync } = fromProject("fflate");
  const { transformSync } = fromProject("esbuild");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const canvas = page.locator(".editor-canvas");
  const node = canvas.locator('[data-node-id="cta"]');
  const padding = "4px 12px 2px 32px";
  const text = '增长 < 1% > {"目标"}';
  const save = async () => {
    await page.getByLabel("文件菜单", { exact: true }).last().click();
    const [d] = await Promise.all([
      page.waitForEvent("download"),
      button("保存本地副本 (.forma)").click(),
    ]);
    return JSON.parse(
      strFromU8(unzipSync(await readFile(await d.path()))["document.json"]),
    );
  };
  const fill = () =>
    node.evaluate((el) => getComputedStyle(el).backgroundColor);
  const doc = {
    schemaVersion: 1,
    id: "semantic-probe",
    name: "Semantic",
    revision: 0,
    tokens: {},
    designSystem: {
      collections: {
        layout: {
          id: "layout",
          name: "Layout",
          defaultModeId: "base",
          modes: [{ id: "base", name: "Base" }],
        },
      },
      variables: {
        indent: {
          id: "indent",
          name: "Indent",
          type: "number",
          codeSyntax: "--indent",
          collectionId: "layout",
          values: { base: 32 },
        },
      },
      styles: {},
      activeModes: {},
    },
    nodes: [
      {
        variableBindings: { "insets.left": "indent" },
        type: "button",
        name: "CTA",
        id: "cta",
        parentId: null,
        text,
        hidden: false,
        locked: false,
        style: {
          x: 0,
          y: 0,
          width: 300,
          height: 54,
          fill: "#333333",
          color: "#ffffff",
          radius: 6,
          fontSize: 16,
          padding: 0,
          gap: 0,
          layout: "free",
          insets: { top: 4, right: 12, bottom: 2, left: 32 },
        },
      },
    ],
  };
  await page.setViewportSize({ width: 1180, height: 610 });
  await page.getByTestId("design-file-input").setInputFiles({
    name: "semantic.forma.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  const select = () =>
    page.locator('[data-layer-id="cta"] .layer-main').click();
  await select();
  assert.equal(
    await node.evaluate((el) => getComputedStyle(el).padding),
    padding,
  );
  await button("资源").click();
  await button("规范").click();
  const group = page.getByRole("group", { name: "语义颜色应用方式" });
  const bind = group.getByRole("button", { name: "绑定变量", exact: true });
  const literal = group.getByRole("button", {
    name: "仅应用色值",
    exact: true,
  });
  assert.equal(await bind.getAttribute("aria-pressed"), "true");
  assert.ok(await group.evaluate((el) => el.scrollWidth <= el.clientWidth));
  const accent = page
    .locator(".foundation-token-row")
    .filter({ has: page.getByText("accent", { exact: true }) });
  assert.equal(await accent.count(), 1, "expected exactly the accent token");
  await accent.click();
  assert.equal(await fill(), "rgb(36, 107, 253)");
  const bound = await save();
  const variable = bound.nodes[0].variableBindings.fill;
  assert.equal(variable, "mobile-color-accent");
  assert.equal(Object.keys(bound.designSystem.variables).length, 2);
  const collection =
    bound.designSystem.collections[
      bound.designSystem.variables[variable].collectionId
    ];
  await page
    .getByLabel("模式 " + collection.name, { exact: true })
    .selectOption("dark");
  assert.equal(await fill(), "rgb(119, 163, 255)");
  await literal.click();
  await accent.click();
  assert.equal(await fill(), "rgb(36, 107, 253)");
  const flat = await save();
  assert.equal(flat.nodes[0].variableBindings?.fill, undefined);
  assert.equal(flat.nodes[0].style.fill.toLowerCase(), "#246bfd");
  await canvas.focus();
  await page.keyboard.press("Control+z");
  assert.equal(await fill(), "rgb(119, 163, 255)");
  await page.getByTitle(/^已保存到(此浏览器|本机)$/).waitFor();
  await page.reload();
  assert.equal(await fill(), "rgb(119, 163, 255)");
  await select();
  await canvas.focus();
  await page.keyboard.press("Shift+D");
  // Capture the app's clipboard payload without touching the user's clipboard.
  await page.evaluate(() => {
    let value = "";
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          value = text;
        },
        readText: async () => value,
      },
    });
  });
  const copy = async () => {
    await button("复制当前代码片段").click();
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const css = await copy();
  assert.ok(css.includes("padding: " + padding + ";"), css);
  assert.match(css, /var\(--mobile-color-accent\)/);
  assert.ok(css.includes("padding-left: calc(var(--indent) * 1px);"), css);
  // Apply the copied declaration under two unitless token values in isolation.
  const measured = await page.evaluate((css) => {
    const host = document.createElement("div");
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = css;
    const probe = document.createElement("button");
    probe.className = "cta";
    root.append(style, probe);
    document.body.append(host);
    try {
      return [32, 24].map((value) => {
        probe.style.setProperty("--indent", String(value));
        return getComputedStyle(probe).paddingLeft;
      });
    } finally {
      host.remove();
    }
  }, css);
  assert.deepEqual(measured, ["32px", "24px"]);
  await page.getByRole("tab", { name: "React TSX", exact: true }).click();
  const tsx = await copy();
  assert.ok(tsx.includes(JSON.stringify(text)), tsx);
  transformSync(tsx, { loader: "tsx" });
  return {
    variable,
    light: "#246bfd",
    dark: "#77a3ff",
    literal: true,
    undo: true,
    reloaded: true,
    padding,
    measured,
    tsxCompiled: true,
  };
};

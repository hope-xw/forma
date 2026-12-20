async (page, { downloadDesignCopy, selectionModifier } = {}) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const { strFromU8, unzipSync } = await import("fflate");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const apple = await page.evaluate(() =>
    /Mac|iPhone|iPad|iPod/.test(navigator.platform),
  );
  const command = apple ? "Meta" : "Control";
  const button = (name) => page.getByRole("button", { name, exact: true });
  const stage = page.locator(".app:visible .editor-canvas");
  const row = (id) =>
    page.locator('.app:visible [data-layer-id="' + id + '"] .layer-main');
  const layer = (id, x) => ({
    id,
    name: id,
    type: "rectangle",
    parentId: "A",
    hidden: false,
    locked: false,
    text: "",
    style: {
      x,
      y: 44,
      width: 64,
      height: 64,
      layout: "free",
      gap: 0,
      padding: 0,
      radius: 0,
      fill: "#657880",
      color: "#17191f",
      fontSize: 16,
    },
  });
  const doc = {
    schemaVersion: 1,
    id: "input-test",
    name: "Input test",
    revision: 0,
    tokens: {},
    nodes: [
      {
        ...layer("A", 0),
        type: "frame",
        parentId: null,
        style: {
          ...layer("A", 0).style,
          y: 0,
          width: 360,
          height: 260,
          fill: "#ffffff",
          layoutGuides: [{ id: "grid", kind: "grid" }],
        },
      },
      layer("B", 30),
      layer("C", 160),
    ],
  };
  await page
    .locator('.app:visible [data-testid="design-file-input"]')
    .setInputFiles({
      name: "input-test.forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
  const guides = stage.locator(".layout-guides-overlay");
  await guides.waitFor();
  const snapshot = async () => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      downloadDesignCopy ? downloadDesignCopy() : button("设计文件").click(),
    ]);
    const data = unzipSync(await readFile(await file.path()));
    return JSON.parse(strFromU8(data["document.json"]));
  };
  const multiSelect = async () => {
    if (!(await row("B").count())) await button("展开 A").click();
    await row("B").click();
    await row("C").click({ modifiers: [selectionModifier ?? command] });
    await stage.focus();
  };
  const original = await snapshot();
  await multiSelect();
  if (apple) {
    await page.keyboard.press("Control+g");
    await guides.waitFor({ state: "hidden" });
    const after = await snapshot();
    assert.deepEqual(
      after.nodes.map((n) => [n.id, n.parentId]),
      original.nodes.map((n) => [n.id, n.parentId]),
      "control+G must not group a selection",
    );
    assert.equal(after.revision, original.revision);
    await stage.focus();
    await page.keyboard.press("Control+g");
    await guides.waitFor();
  }
  await page.keyboard.press(command + "+g");
  const grouped = await snapshot();
  const group = grouped.nodes.find((n) => n.type === "group");
  assert.ok(group);
  assert.deepEqual(
    grouped.nodes
      .filter((n) => n.parentId === group.id)
      .map((n) => n.id)
      .sort(),
    ["B", "C"],
  );
  assert.equal(await guides.isVisible(), true);
  await stage.focus();
  await page.keyboard.press(command + "+z");
  const restored = await snapshot();
  assert.deepEqual(restored.nodes, original.nodes);
  const title = page.getByLabel("文件名", { exact: true });
  const map = page.getByTestId("canvas-minimap");
  const beforeMap = await map.isVisible();
  await title.focus();
  await title.press("Space");
  await title.press("Backspace");
  await title.press("Shift+M");
  assert.equal(
    await stage.evaluate((el) => el.classList.contains("panning-tool")),
    false,
  );
  assert.equal(await map.isVisible(), beforeMap);
  await title.press("Enter");
  await page
    .getByTitle(/^已保存到(此浏览器|本机)$/)
    .first()
    .waitFor();
  await button("新建设计标签页").waitFor();
  const stageA = await stage.elementHandle();
  const previous = page.url();
  await button("新建设计标签页").click();
  await page.waitForURL(
    (url) => url.href !== previous && url.searchParams.has("file"),
  );
  await stage.waitFor();
  const hidden = await stageA.evaluate((el) => {
    const event = new WheelEvent("wheel", {
      deltaY: 64,
      bubbles: true,
      cancelable: true,
    });
    const accepted = el.dispatchEvent(event);
    return {
      mounted: el.isConnected,
      background: !!el.closest("[inert]"),
      accepted,
    };
  });
  assert.equal(hidden.mounted && !hidden.background, false);
  assert.equal(hidden.accepted, true);
  const active = await stage.evaluate((el) =>
    el.dispatchEvent(
      new WheelEvent("wheel", { deltaY: 64, bubbles: true, cancelable: true }),
    ),
  );
  assert.equal(active, false);
  assert.deepEqual(errors, []);
  return {
    apple,
    guideKeptSelection: apple ? "passed" : "not-applicable",
    groupAndUndo: true,
    previousCanvas: hidden.mounted ? "inactive" : "unmounted",
    backgroundWheelReleased: true,
    activeWheelHandled: true,
  };
};

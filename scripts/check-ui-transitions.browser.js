async (page) => {
  const assert = (await import("node:assert/strict")).default;
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const layer = (
    id,
    parentId,
    x,
    y,
    width,
    height,
    opacity = 1,
    name = id,
  ) => ({
    id,
    parentId,
    name,
    type: !parentId ? "frame" : id === "Next" ? "button" : "rectangle",
    style: {
      x,
      y,
      width,
      height,
      opacity,
      layout: "free",
      gap: 0,
      padding: 0,
      radius: 0,
      fill: parentId ? "#165ac8" : "#ffffff",
      color: "#ffffff",
      fontSize: 16,
    },
    hidden: false,
    locked: false,
    text: id === "Next" ? "Next" : "",
  });
  const ref = (variantId) => ({
    libraryId: "controls",
    componentId: "Chip",
    variantId,
  });
  const variants = ["Idle", "Blue", "Green"].map((id, index) => {
    const node = layer("root", null, 0, 0, 88, 36);
    node.templateKey = "root";
    node.style.fill = ["#aaaaaa", "#165ac8", "#22bb66"][index];
    return { id, name: id, properties: { State: id }, nodes: [node] };
  });
  const chip = {
    ...variants[0].nodes[0],
    id: "ChipInstance",
    name: "ChipInstance",
    parentId: "Home",
    instance: ref("Idle"),
    style: { ...variants[0].nodes[0].style, x: 176, y: 164 },
    interaction: {
      variantChange: { trigger: "hover", from: ref("Idle"), to: ref("Blue") },
    },
  };
  const doc = {
    libraries: {
      controls: {
        format: "forma/library",
        version: 1,
        id: "controls",
        name: "Controls",
        description: "",
        revision: 1,
        source: { name: "Test", license: "Test" },
        components: [
          {
            id: "Chip",
            name: "Chip",
            category: "Controls",
            description: "",
            variants,
          },
        ],
      },
    },
    schemaVersion: 1,
    id: "ui-transitions",
    name: "转场验收",
    revision: 0,
    tokens: {},
    nodes: [
      { ...layer("Home", null, 0, 0, 320, 240), interaction: { flow: "Demo" } },
      chip,
      layer("Origin", "Home", 20, 20, 40, 20, 0.4, "Card"),
      {
        ...layer("Next", "Home", 20, 170, 100, 40),
        interaction: { actions: [{ kind: "navigate", target: "Detail" }] },
      },
      layer("Detail", null, 400, 0, 320, 240),
      layer("Destination", "Detail", 140, 80, 80, 60, 1, "Card"),
      layer("New", "Detail", 20, 140, 40, 20),
    ],
  };
  // Optional diagnostic for matching two siblings carrying the same name.
  // Only the first card moves. Capture the original frame and each arrival.
  const duplicate = process.env.FORMA_UI_DUPLICATE === "1";
  if (duplicate) {
    doc.nodes.splice(
      2,
      0,
      layer("SecondOrigin", "Home", 224, 20, 40, 20, 0.8, "Card"),
    );
    doc.nodes.push(
      layer("SecondDestination", "Detail", 224, 20, 40, 20, 0.8, "Card"),
    );
  }
  await page.locator('[data-testid="design-file-input"]').setInputFiles({
    name: "transitions.forma.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await button("选择图层 Next").click();
  await button("原型").click();
  const type = field("转场动画"),
    duration = field("转场时长毫秒"),
    direction = field("转场方向"),
    easing = field("缓动曲线");
  const setDuration = async (ms) => {
    await duration.fill(String(ms));
    await duration.press("Enter");
    assert.equal(Number(await duration.inputValue()), ms);
  };
  const detail = page.locator('[data-active-screen][data-screen="Detail"]');
  const play = async () => {
    await button("预览").click();
    await field("缩放模式").selectOption("100");
    await page.locator('[data-active-screen] [data-design-id="Next"]').click();
    await detail.waitFor({ state: "attached" });
  };
  const close = async () => {
    await button("关闭预览").click();
    await detail.waitFor({ state: "detached" });
  };
  const instant = async () => {
    await play();
    assert.equal(await detail.getAttribute("data-forma-motion"), null);
    await close();
  };
  assert.equal(await type.inputValue(), "instant");
  assert.equal(await duration.count(), 0);
  if (duplicate) {
    await type.selectOption("smart-animate");
    await easing.selectOption("linear");
    await setDuration(5000);
    await button("预览").click();
    await field("缩放模式").selectOption("100");
    const dir = "output/playwright/ui-transitions";
    const fs = await import("node:fs/promises");
    await fs.mkdir(dir, { recursive: true });
    const source = page.locator('[data-active-screen][data-screen="Home"]');
    const positions = (screen, ids) =>
      screen.evaluate((el, ids) => {
        const left = el.getBoundingClientRect().left;
        return ids.map((id) =>
          Math.round(
            el
              .querySelector('[data-design-id="' + id + '"]')
              .getBoundingClientRect().left - left,
          ),
        );
      }, ids);
    const before = await positions(source, ["Origin", "SecondOrigin"]);
    assert.deepEqual(before, [20, 224]);
    await page.screenshot({ path: dir + "/before.png" });
    await page.locator('[data-active-screen] [data-design-id="Next"]').click();
    await detail.waitFor({ state: "attached" });
    const samples = [];
    for (const ms of [0, 2500, 5000]) {
      await detail.evaluate((el, ms) => {
        for (const a of el.ownerDocument
          .getAnimations()
          .filter((a) => a.animationName?.startsWith("forma-"))) {
          a.pause();
          a.currentTime = ms;
        }
      }, ms);
      const x = await positions(detail, ["Destination", "SecondDestination"]);
      samples.push({ ms, x });
      await page.screenshot({ path: dir + "/frame-" + ms + ".png" });
    }
    assert.deepEqual(samples[2].x, [140, 224]);
    const actual = {
      before,
      samples,
      distinctOrigins: new Set(samples[0].x).size === 2,
    };
    await fs.writeFile(
      dir + "/duplicate.json",
      JSON.stringify(actual, null, 2) + "\n",
    );
    await close();
    return actual;
  }
  await instant();
  await type.selectOption("dissolve");
  assert.equal(Number(await duration.inputValue()), 300);
  assert.equal(await easing.inputValue(), "ease-out");
  await setDuration(0);
  await instant();
  await setDuration(5000);
  const samples = [];
  for (const [mode, dir, curve, dx, dy] of [
    ["dissolve", null, "ease-out", "0%", "0%"],
    ["move-in", "left", "linear", "100%", "0%"],
    ["push", "right", "ease-in-out", "-100%", "0%"],
    ["slide-in", "top", "ease-out", "0%", "100%"],
    ["move-in", "bottom", "linear", "0%", "-100%"],
  ]) {
    await type.selectOption(mode);
    if (dir) await direction.selectOption(dir);
    else assert.equal(await direction.count(), 0);
    await easing.selectOption(curve);
    await play();
    const data = await detail.evaluate((el) => {
      const s = getComputedStyle(el);
      return [
        s.animationName,
        s.animationDuration,
        s.animationTimingFunction,
        s.getPropertyValue("--forma-dx").trim(),
        s.getPropertyValue("--forma-dy").trim(),
        s.getPropertyValue("--forma-in-opacity").trim(),
      ];
    });
    assert.deepEqual(data, [
      "forma-enter",
      "5s",
      curve,
      dx,
      dy,
      mode === "dissolve" ? "0" : "1",
    ]);
    samples.push({ mode, dir, data });
    await close();
  }
  await type.selectOption("smart-animate");
  assert.equal(await direction.count(), 0);
  await easing.selectOption("linear");
  await play();
  // Seek browser-created CSS animations to deterministic instants without
  // replacing keyframes or touching the editor's document or clock.
  const frames = await detail.evaluate((el) => {
    const card = el.querySelector('[data-design-id="Destination"]'),
      added = el.querySelector('[data-design-id="New"]');
    const animations = [card, added].map((n) =>
      n.getAnimations().find((a) => a.animationName === "forma-smart-enter"),
    );
    const root = el
      .querySelector('[data-design-id="Detail"]')
      .getBoundingClientRect();
    return [0, 2500, 5000].map((ms) => {
      for (const a of animations) {
        a.pause();
        a.currentTime = ms;
      }
      const r = card.getBoundingClientRect();
      return [
        r.left - root.left,
        r.top - root.top,
        r.width,
        r.height,
        Number(getComputedStyle(card).opacity),
        Number(getComputedStyle(added).opacity),
      ].map((v) => Math.round(v * 100) / 100);
    });
  });
  assert.deepEqual(frames, [
    [20, 20, 40, 20, 0.4, 0],
    [80, 50, 60, 40, 0.7, 0.5],
    [140, 80, 80, 60, 1, 1],
  ]);
  await close();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await play();
  const reduced = await detail
    .locator('[data-design-id="Destination"]')
    .evaluate((el) => getComputedStyle(el).animationDuration);
  assert.equal(reduced, "0.001s");
  await close();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await field("动作类型").selectOption("overlay");
  await field("动作目标").selectOption("Detail");
  await type.selectOption("smart-animate");
  await setDuration(5000);
  await play();
  assert.equal(await detail.getAttribute("role"), "dialog");
  const overlay = await detail.evaluate((el) => [
    getComputedStyle(el).animationName,
    getComputedStyle(el.querySelector('[data-design-id="Destination"]'))
      .animationName,
  ]);
  assert.deepEqual(overlay, ["forma-enter", "none"]);
  await page.keyboard.press("Escape");
  await page.locator('[data-active-screen][data-screen="Home"]').waitFor();
  await close();
  await button("选择图层 ChipInstance").click();
  const trigger = field("组件状态触发方式"),
    target = field("目标组件状态");
  assert.equal(await trigger.inputValue(), "hover");
  assert.equal(await target.inputValue(), "Blue");
  await target.selectOption("Green");
  const liveChip = page.locator(
    '[data-active-screen] [data-design-id="ChipInstance"]',
  );
  const states = [];
  const checkChip = async (id, color) => {
    const actual = await liveChip.evaluate((el) => [
      el.getAttribute("data-forma-variant"),
      getComputedStyle(el).backgroundColor,
    ]);
    assert.deepEqual(actual, [id, color]);
    states.push(actual);
  };
  const idle = "rgb(170, 170, 170)",
    green = "rgb(34, 187, 102)";
  await button("预览").click();
  await page.mouse.move(1, 1);
  await checkChip("Idle", idle);
  await liveChip.hover();
  await checkChip("Green", green);
  await page.mouse.move(1, 1);
  await checkChip("Idle", idle);
  await close();
  await trigger.selectOption("click");
  await button("预览").click();
  await liveChip.hover();
  await checkChip("Idle", idle);
  await liveChip.click();
  await page.mouse.move(1, 1);
  await checkChip("Green", green);
  await close();
  await trigger.selectOption("none");
  assert.ok(await target.isDisabled());
  await page.getByTitle("已保存到此浏览器", { exact: true }).waitFor();
  await page.reload();
  await button("选择图层 ChipInstance").click();
  await button("原型").click();
  assert.equal(await trigger.inputValue(), "none");
  assert.ok(await target.isDisabled());
  assert.equal(await target.inputValue(), "Green");
  await button("预览").click();
  await liveChip.hover();
  await liveChip.click();
  await checkChip(null, idle);
  await close();
  return {
    instant: true,
    zero: true,
    defaultMs: 300,
    samples,
    frames,
    reduced,
    overlay,
    states,
    reopened: true,
  };
};

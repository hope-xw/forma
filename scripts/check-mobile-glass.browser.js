async (page) => {
  const { strict: assert } = await import("node:assert");
  const { readFile } = await import("node:fs/promises");
  const { unzipSync, strFromU8 } = await import("fflate");
  const button = (name, within = page) =>
    within.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const canvas = page.locator(".editor-canvas");
  const issues = [];
  page.on("pageerror", (error) => issues.push(error.message));
  page.setDefaultTimeout(20000);
  const save = async (name, destination) => {
    await field("文件菜单").click();
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      button(name).click(),
    ]);
    await file.saveAs("output/playwright/" + destination);
    return unzipSync(await readFile(await file.path()));
  };
  const original = page.url();
  await page.getByTitle("新建空白文件", { exact: true }).click();
  await page.waitForURL(
    (url) => url.href !== original && url.searchParams.has("file"),
  );
  await canvas.waitFor();
  await button("资源").click();
  await field("组件分类").selectOption("液态玻璃");
  assert.equal(await page.locator(".component-card").count(), 43);
  await button("查看 标签栏 Tab Bar").click();
  assert.equal(await field("预览 Material").inputValue(), "Glass");
  await button("关闭组件详情").click();
  await field("组件分类").selectOption("全部");
  await field("搜索组件").fill("iOS 标签栏 glass");
  await button("查看 标签栏 Tab Bar").click();
  const detail = page.locator(".library-stage");
  assert.equal(await field("预览 Material").inputValue(), "Glass");
  await detail
    .locator('[data-glass-stage="light"] [data-liquid-glass]')
    .waitFor();
  await field("预览 Appearance").selectOption("Dark");
  await detail
    .locator('[data-glass-stage="dark"] [data-liquid-glass]')
    .waitFor();
  await detail.screenshot({
    path: "output/playwright/mobile-glass-component.png",
  });
  await button("条纹", detail).click();
  const stage = detail.getByRole("slider", { name: "玻璃背景位置" });
  await stage.press("ArrowRight");
  assert.equal(await stage.getAttribute("aria-valuenow"), "10");
  const area = await stage.boundingBox();
  await page.mouse.move(area.x + 75, area.y + 65);
  await page.mouse.down();
  await page.mouse.move(area.x + 170, area.y + 65, { steps: 4 });
  await page.mouse.up();
  assert.ok(Number(await stage.getAttribute("aria-valuenow")) > 35);
  await detail.screenshot({
    path: "output/playwright/mobile-glass-stripes.png",
  });
  // Comparing is temporary, including when released outside the button.
  const compare = button("按住对比", detail);
  const baseline = detail.locator("[data-liquid-glass]");
  const originalOffset = await stage.getAttribute("aria-valuenow");
  await compare.focus();
  await page.keyboard.down("Space");
  await baseline.waitFor({ state: "detached" });
  assert.equal(await compare.getAttribute("aria-pressed"), "true");
  assert.equal(await field("预览 Material").inputValue(), "Glass");
  await detail.screenshot({
    path: "output/playwright/mobile-glass-compare.png",
  });
  await page.keyboard.up("Space");
  await baseline.waitFor();
  const key = await compare.boundingBox();
  await page.mouse.move(key.x + key.width / 2, key.y + key.height / 2);
  await page.mouse.down();
  await baseline.waitFor({ state: "detached" });
  await page.mouse.move(area.x + 20, area.y + 20);
  await page.mouse.up();
  await baseline.waitFor();
  assert.equal(await stage.getAttribute("aria-valuenow"), originalOffset);
  await button("纯色", detail).click();
  assert.equal(await stage.count(), 0);
  await field("预览 Material").selectOption("Solid");
  assert.equal(await detail.locator("[data-glass-stage]").count(), 0);
  await button("关闭组件详情").click();
  await button("页面").click();
  await field("模板体系").selectOption("液态玻璃");
  const cards = page.locator(".template-card");
  assert.equal(await cards.count(), 12);
  assert.match(await cards.first().innerText(), /锁屏与实时活动/);
  assert.match(await cards.nth(1).innerText(), /工作空间/);
  await page.screenshot({ path: "output/playwright/mobile-glass-filter.png" });
  await field("搜索页面").fill("iPad Liquid 笔记");
  assert.equal(await cards.count(), 1);
  await field("模板体系").selectOption("all");
  await field("搜索页面").fill("iOS 液态玻璃");
  assert.equal(await cards.count(), 7);
  await page.setViewportSize({ width: 1460, height: 1160 });
  await button("预览页面 手机 · 锁屏与实时活动").click();
  const preview = page.getByRole("dialog", { name: "页面预览", exact: true });
  await button("原始尺寸", preview).click();
  const board = preview.locator(".asset-preview [data-node-id]").first();
  const card = (stage) =>
    stage
      .locator(
        ".design-node:has(> [data-liquid-glass], > [data-corner-face] > [data-liquid-glass])",
      )
      .filter({ hasText: "北岸码头" });
  const surface = card(preview);
  const isChromium =
    page.context().browser().browserType().name() === "chromium";
  const sampler = isChromium ? "backdrop" : "artwork";
  const neutral = {};
  const { PNG } = (await import("playwright-core/lib/utilsBundle")).default;
  for (const [mode, key] of [
    ["深色", "dark"],
    ["浅色", "light"],
  ]) {
    await button(mode, preview).click();
    await board
      .locator("[data-liquid-glass][data-refraction]")
      .last()
      .waitFor();
    await page.mouse.move(2, 2);
    assert.equal(await board.locator("[data-liquid-glass]").count(), 6);
    assert.equal(
      await board
        .locator(`[data-refraction="live"][data-sampler="${sampler}"]`)
        .count(),
      6,
    );
    await board.screenshot({
      path: "output/playwright/mobile-glass-" + key + ".png",
    });
    assert.equal(
      await surface
        .locator(
          "[data-refracted] :is([data-node-id],[data-design-id],[id],button,input,[role])",
        )
        .count(),
      0,
    );
    // Read a flat field without ink. Leave the two-pixel specular glint
    // out of the band. The tint must not vary with the diffusion mask.
    await surface.evaluate((el) => {
      const target = document.createElement("div");
      target.id = "glass-gray";
      target.style.cssText = "position:absolute;inset:0;background:#8492a1";
      el.before(target);
    });
    const flat = PNG.sync.read(
      await surface.screenshot({
        scale: "css",
        style:
          "#glass-gray + [data-node-id] > [data-node-id]{visibility:hidden !important}",
      }),
    );
    const gray = (from, to) => {
      let total = 0,
        count = 0;
      for (let y = from; y < to; y++)
        for (let x = 44; x < flat.width - 44; x++) {
          const k = (y * flat.width + x) * 4;
          total +=
            0.2126 * flat.data[k] +
            0.7152 * flat.data[k + 1] +
            0.0722 * flat.data[k + 2];
          count++;
        }
      return Math.round((total / count) * 100) / 100;
    };
    const center = gray(54, flat.height - 54);
    const top = gray(3, 14),
      bottom = gray(flat.height - 14, flat.height - 3);
    neutral[key] = { top, bottom, center };
    assert.ok(
      Math.max(Math.abs(top - center), Math.abs(bottom - center)) < 3,
      JSON.stringify(neutral),
    );
    await page.locator("#glass-gray").evaluate((el) => el.remove());
  }
  // Exercise the actual preview layer, including the page's CSS and padding.
  // A slanted target makes a whole-image translation distinguishable from a
  // lens. Checking the computed CSS alone misses broken SVG reference boxes.
  let optics;
  {
    const originalScale = await surface
      .locator("feDisplacementMap")
      .getAttribute("scale");
    await surface.evaluate((el) => {
      const target = document.createElement("div");
      target.id = "glass-test-pattern";
      target.style.cssText =
        "position:absolute;inset:0;background:repeating-linear-gradient(55deg,#fec8a7 0 9px,#1043b4 9px 18px,#a0eaf5 18px 27px,#2456c2 27px 36px)";
      el.before(target);
    });
    const sample = async (scale, offset) => {
      await surface.evaluate(
        (el, { scale, offset }) => {
          el.querySelector("feDisplacementMap").setAttribute("scale", scale);
          document.getElementById(
            "glass-test-pattern",
          ).style.backgroundPositionX = offset + "px";
        },
        { scale, offset },
      );
      // Give the scene observer and native filter separate paint frames.
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          ),
      );
      return (await surface.screenshot()).toString("base64");
    };
    const check = async () => {
      const scale = await surface
        .locator("feDisplacementMap")
        .getAttribute("scale");
      const bent = await sample(scale, 0);
      const flat = await sample("0", 0);
      const moved = await sample(scale, 12);
      const result = await page.evaluate(
        async (sources) => {
          const c = document.createElement("canvas");
          const ctx = c.getContext("2d", { willReadFrequently: true });
          const [lens, plain, shifted] = await Promise.all(
            sources.map(async (source) => {
              const image = new Image();
              image.src = "data:image/png;base64," + source;
              await image.decode();
              c.width = image.width;
              c.height = image.height;
              ctx.drawImage(image, 0, 0);
              return ctx.getImageData(0, 0, c.width, c.height).data;
            }),
          );
          const pad = Math.round((32 * c.width) / 350);
          const strip = Math.round((16 * c.width) / 350);
          const difference = (a, b, inset, depth) => {
            let delta = 0,
              count = 0;
            for (let y = inset; y < inset + depth; y++)
              for (let x = pad; x < c.width - pad; x++) {
                const i = 4 * (x + y * c.width);
                for (let k = 0; k < 3; k++) {
                  delta += Math.abs(a[i + k] - b[i + k]);
                  count++;
                }
              }
            return Math.round((delta / count) * 100) / 100;
          };
          return {
            width: c.width,
            edge: difference(lens, plain, 0, strip),
            bottom: difference(lens, plain, c.height - strip, strip),
            center: difference(lens, plain, pad, c.height - 2 * pad),
            movement: difference(lens, shifted, 0, strip),
          };
        },
        [bent, flat, moved],
      );
      assert.ok(
        result.edge > 8 &&
          result.bottom > 6 &&
          result.center < 2 &&
          result.movement > 8,
        JSON.stringify(result),
      );
      return result;
    };
    const full = await check();
    const zoom = async (k) => {
      await board.evaluate((el, k) => {
        const camera = el.closest('[style*="transform: scale("]');
        camera.style.transform = "scale(" + k + ")";
      }, k);
      if (!isChromium) {
        assert.equal(
          await surface.locator("feDisplacementMap").getAttribute("scale"),
          originalScale,
        );
        return;
      }
      await page.waitForFunction(
        ({ originalScale, k }) => {
          const surface =
            document.getElementById("glass-test-pattern").nextElementSibling;
          const lens = surface.querySelector("[data-liquid-glass]");
          // Clipped plates project the artwork at reduced zoom, so their
          // displacement is measured in local pixels in both modes.
          return (
            lens.dataset.refraction === "live" &&
            lens.dataset.sampler === (k === 1 ? "backdrop" : "artwork") &&
            lens.querySelector("feDisplacementMap")?.getAttribute("scale") ===
              originalScale
          );
        },
        { originalScale, k },
      );
    };
    await zoom(0.62);
    const scaled = await check();
    assert.ok(Math.abs(scaled.width / full.width - 0.62) < 0.01);
    await zoom(1);
    await page.locator("#glass-test-pattern").evaluate((el) => el.remove());
    optics = { sampler, neutral, full, scaled };
  }
  // Interaction changes only the glint. A touch must not leave a permanent
  // reflection or carry a stale position into reduced-motion mode.
  const touch = (phase) =>
    surface.evaluate((el, phase) => {
      const rect = el.getBoundingClientRect();
      el.dispatchEvent(
        new PointerEvent(phase, {
          pointerType: "touch",
          clientX: rect.x + 20,
          clientY: rect.y + 5,
        }),
      );
      return el
        .querySelector("[data-liquid-glass]")
        .style.getPropertyValue("--glint-position");
    }, phase);
  for (const end of ["pointerup", "pointercancel", "pointerleave"]) {
    assert.ok(await touch("pointerdown"));
    assert.equal(await touch(end), "");
  }
  // WebKit publishes the preference change on the next rendering update.
  // Confirm that a live reflection clears and cannot restart in reduced motion.
  assert.ok(await touch("pointerdown"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  await surface
    .locator('[data-liquid-glass][style*="--glint-position"]')
    .waitFor({ state: "detached" });
  assert.equal(await touch("pointerdown"), "");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForFunction(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  if (isChromium) {
    await page.emulateMedia({ forcedColors: "active" });
    await surface.locator('[data-refraction="opaque"]').waitFor();
    assert.equal(await surface.locator("feDisplacementMap").count(), 0);
    await page.emulateMedia({ forcedColors: "none" });
    await surface.locator('[data-refraction="live"]').waitFor();
  }
  await button("插入页面", preview).click();
  const live = card(canvas);
  await live.waitFor();
  const zoomed = await live.evaluate(
    (el) => el.getBoundingClientRect().width < el.offsetWidth - 1,
  );
  await live
    .locator(
      `[data-refraction="live"][data-sampler="${zoomed ? "artwork" : sampler}"]`,
    )
    .waitFor();
  const nodeId = await live.getAttribute("data-node-id");
  const row = page
    .locator('[data-layer-id="' + nodeId + '"]')
    .getByRole("button", { name: /^选择图层 / });
  await button("图层").click();
  for (const format of ["svg", "png"]) {
    await field("导出格式").selectOption(format);
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 60000 }),
      button("导出所选图层").click(),
    ]);
    const data = await readFile(await download.path());
    if (format === "svg") {
      const svg = strFromU8(data);
      assert.equal(svg.split("<feDisplacementMap").length - 1, 6);
      assert.ok(svg.includes("北岸码头"));
    } else {
      const png = PNG.sync.read(data);
      assert.deepEqual([png.width, png.height], [390, 844]);
      const copy = PNG.sync.read(
        await readFile("output/playwright/mobile-glass-light.png"),
      );
      const pixel = (image, x, y) =>
        image.data.subarray(4 * (390 * y + x), 4 * (390 * y + x) + 3);
      // Compare opaque, unlettered pixels on both sides of the color fold.
      for (const [x, y] of [
        [79, 476],
        [293, 476],
        [251, 557],
        [129, 588],
      ]) {
        const raster = pixel(png, x, y),
          live = pixel(copy, x, y);
        assert.ok(
          raster.every((c, i) => Math.abs(c - live[i]) < 32),
          JSON.stringify({ x, y, raster: [...raster], live: [...live] }),
        );
      }
    }
    await download.saveAs("output/playwright/mobile-glass-export." + format);
  }
  await row.click();
  await page.setViewportSize({ width: 1280, height: 650 });
  const editGlass = () => button("编辑液态玻璃").click();
  await editGlass();
  const menu = page.getByRole("group", { name: "玻璃预设" });
  const bend = field("液态玻璃折射");
  const slider = field("液态玻璃折射滑块");
  assert.equal(await button("常规", menu).getAttribute("aria-pressed"), "true");
  await button("清透", menu).click();
  assert.equal(await bend.inputValue(), "80");
  await slider.scrollIntoViewIfNeeded();
  const bounds = await slider.boundingBox();
  const steady = async () => {
    const next = await slider.boundingBox();
    assert.ok(
      Math.abs(next.y - bounds.y) < 1 && Math.abs(next.x - bounds.x) < 1,
      JSON.stringify({ bounds, next }),
    );
  };
  const x = bounds.x + bounds.width * 0.8,
    y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.5, y, { steps: 4 });
  await steady();
  assert.ok(Number(await bend.inputValue()) < 65);
  await page.keyboard.press("Escape");
  await page.mouse.move(bounds.x + bounds.width * 0.2, y, { steps: 3 });
  await page.mouse.up();
  await steady();
  assert.equal(await bend.inputValue(), "80");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.3, y, { steps: 6 });
  await page.mouse.up();
  const edited = Number(await bend.inputValue());
  assert.ok(edited > 15 && edited < 45, "drag: " + edited);
  // An idle slider yields Escape to its settings panel.
  await slider.press("Escape");
  await menu.waitFor({ state: "hidden" });
  await button("撤销").click();
  await editGlass();
  assert.equal(await bend.inputValue(), "80");
  await button("重做").click();
  await editGlass();
  assert.equal(Number(await bend.inputValue()), edited);
  await bend.fill("56");
  await bend.press("Enter");
  await menu.getByText("自定义", { exact: true }).waitFor();
  assert.equal(await bend.inputValue(), "56");
  await button("隐藏液态玻璃").click();
  assert.equal(await canvas.locator("[data-liquid-glass]").count(), 5);
  await button("显示液态玻璃").click();
  await editGlass();
  assert.equal(await bend.inputValue(), "56");
  await page.locator(".liquid-controls").scrollIntoViewIfNeeded();
  assert.ok(
    await page
      .locator(".liquid-controls")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await page.keyboard.press("Shift+2");
  await live.waitFor();
  await page.screenshot({ path: "output/playwright/mobile-glass-editor.png" });
  await page.getByTitle("已保存到此浏览器", { exact: true }).waitFor();
  await page.reload();
  await live.waitFor();
  await row.click();
  await editGlass();
  assert.equal(await bend.inputValue(), "56");
  await button("预览").click();
  const player = page.getByRole("dialog", { name: "交互预览", exact: true });
  await player.locator("[data-liquid-glass]").last().waitFor();
  assert.equal(await player.locator("[data-liquid-glass]").count(), 6);
  await player
    .locator(`[data-refraction="live"][data-sampler="${sampler}"]`)
    .first()
    .waitFor();
  await button("关闭预览").click();
  const data = await save("保存本地副本 (.forma)", "mobile-glass.forma");
  const snapshot = JSON.parse(strFromU8(data["document.json"]));
  const material = snapshot.nodes.find((n) => n.id === nodeId).style
    .liquidGlass;
  assert.deepEqual(material, {
    visible: true,
    transmission: 83,
    refraction: 56,
    highlight: 84,
  });
  const project = await save(
    "导出整个文件为 React 项目…",
    "mobile-glass-check.zip",
  );
  for (const name of [
    "FormaRuntime.tsx",
    "LiquidGlass.tsx",
    "glass-artwork.ts",
  ])
    assert.ok(project["src/" + name]?.length > 0, name);
  assert.deepEqual(issues, []);
  return { nodeId, optics, edited, material };
};

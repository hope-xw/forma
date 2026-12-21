import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile, mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { runInThisContext, constants } from "node:vm";
import { devices } from "playwright";
import { launchQaBrowser } from "./qa-browser.mjs";
import { unzipSync } from "fflate";

const geometries = async (page, ids) =>
  page.evaluate(
    (ids) =>
      ids.map((id) => {
        const el = document.querySelector('[data-design-id="' + id + '"]');
        return [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight];
      }),
    ids,
  );
async function replay(name, page) {
  const file = new URL("./check-" + name + ".browser.js", import.meta.url);
  const source = await readFile(file, "utf8");
  await runInThisContext(source, {
    filename: fileURLToPath(file),
    importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
  })(page, name === "prototype-input" ? { touch: true } : undefined);
}
function deliveryNodes(doc) {
  return doc.format === "forma/design-parts"
    ? doc.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
    : [...doc.nodes, ...(doc.pages ?? []).flatMap((p) => p.nodes ?? [])];
}
const checks = {
  async "paint-inspector"(page, doc) {
    const layers = deliveryNodes(doc);
    const saved = (name) => layers.find((n) => n.id === name);
    const view = (name) =>
      page.locator('[data-design-id="' + name + '"]').first();
    assert.equal(saved("Surface").style.fillState, "hidden");
    assert.equal(saved("Surface").style.gradient.angle, 64);
    assert.equal(saved("Surface").style.gradient.stops[0].offset, 0.15);
    assert.deepEqual(saved("Surface").variableBindings, {
      fill: "paper",
      fillOpacity: "strength",
    });
    assert.equal(saved("Surface").style.shadows.length, 1);
    assert.equal(saved("Frost").style.fillState, "none");
    assert.equal(saved("Glass").style.liquidGlass.refraction, 52);
    const surface = await view("Surface").evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.backgroundImage, style.backgroundColor, style.boxShadow];
    });
    assert.equal(surface[0], "none");
    assert.match(surface[1], /^rgba?\(.*?, 0\)$/);
    assert.match(surface[2], /0px 4px 12px/);
    await view("Glass")
      .locator("[data-liquid-glass]")
      .first()
      .waitFor({ state: "attached" });
    assert.match(
      await view("Frost").evaluate(
        (el) =>
          getComputedStyle(el).backdropFilter ||
          getComputedStyle(el).webkitBackdropFilter,
      ),
      /17px/,
    );
  },
  async "corner-styles"(page, doc) {
    const nodes =
      doc.format === "forma/design-parts"
        ? doc.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
        : doc.nodes;
    const board = page.locator('[data-design-id="corners"]');
    await board.locator('[data-refraction="live"]').nth(1).waitFor();
    const radii = nodes.find((n) => n.id === "music").style.corners;
    assert.deepEqual(radii, { tl: 44, tr: 18, br: 44, bl: 14 });
    const paths = [];
    for (const id of ["circular", "continuous", "squircle", "custom"]) {
      const item = board.locator('[data-design-id="' + id + '"]');
      const [width, height, radius, clip] = await item.evaluate((e) => [
        e.offsetWidth,
        e.offsetHeight,
        getComputedStyle(e).borderRadius,
        getComputedStyle(e).clipPath,
      ]);
      assert.deepEqual([width, height], [168, 168]);
      if (id === "circular") assert.equal(radius, "52px");
      else assert.match(clip, /^path\(/);
      paths.push(clip);
    }
    assert.equal(new Set(paths).size, 4);
    const weather = board.locator('[data-design-id="weather"]');
    const glass = weather.locator("[data-liquid-glass]");
    assert.equal(await board.locator("[data-corner-stroke]").count(), 2);
    assert.equal(
      await weather
        .locator('[data-corner-face] [data-design-id="badge"]')
        .count(),
      0,
    );
    await weather.dispatchEvent("pointerdown", {
      pointerType: "touch",
      clientX: 210,
      clientY: 452,
    });
    assert.ok(
      await glass.evaluate((el) =>
        el.style.getPropertyValue("--glint-position"),
      ),
    );
    await weather.dispatchEvent("pointerup", { pointerType: "touch" });
    assert.equal(
      await glass.evaluate((el) =>
        el.style.getPropertyValue("--glint-position"),
      ),
      "",
    );
    await board.screenshot({
      path: "output/playwright/corner-styles-runtime.png",
      scale: "css",
    });
    const frame = () =>
      page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
          ),
      );
    const custom = board.locator('[data-design-id="custom"]');
    await custom.evaluate((e) => e.style.setProperty("--icon-radius", "24"));
    await frame();
    const customPath = await custom.evaluate(
      (e) => getComputedStyle(e).clipPath,
    );
    assert.match(customPath, /^path\(/);
    assert.notEqual(customPath, paths[3]);
    const music = board.locator('[data-design-id="music"]');
    const snapshot = () =>
      music.evaluate((e) => {
        const face = e.querySelector(":scope > [data-corner-face]");
        const stroke = e.querySelector(":scope > [data-corner-stroke]");
        return {
          path: getComputedStyle(face).clipPath,
          mask: decodeURIComponent(getComputedStyle(stroke).maskImage),
          radius: getComputedStyle(e).borderTopLeftRadius,
        };
      });
    const before = await snapshot();
    assert.equal(before.radius, "44px");
    await music.evaluate((e) => e.style.setProperty("--music-radius", "28"));
    await frame();
    const changed = await snapshot();
    assert.equal(changed.radius, "28px");
    assert.notEqual(changed.path, before.path);
    assert.notEqual(changed.mask, before.mask);
    await music.evaluate((e) => {
      e.style.width = "320px";
    });
    await frame();
    const resized = await snapshot();
    assert.notEqual(resized.path, changed.path);
    assert.notEqual(resized.mask, changed.mask);
    assert.ok(resized.mask.includes('width="320"'));
    assert.ok(resized.mask.includes('stroke-width="1"'));
  },
  async "assets-libraries"(page, doc) {
    const instances = deliveryNodes(doc).filter((node) => node.instance);
    assert.deepEqual(instances.map((n) => n.instance.componentId).sort(), [
      "antd-table",
      "m3-fab",
      "shadcn-command",
    ]);
    for (const { id, style } of instances) {
      await page.goto(
        new URL("#screen=" + encodeURIComponent(id), page.url()).href,
      );
      const node = page.locator('[data-design-id="' + id + '"]').first();
      await node.waitFor({ state: "visible" });
      const size = await node.evaluate((el) => [
        el.offsetWidth,
        el.offsetHeight,
      ]);
      assert.deepEqual(
        size,
        [Math.round(style.width), Math.round(style.height)],
        id,
      );
    }
  },
  async "mobile-sample"(page) {
    await page.setViewportSize({ width: 390, height: 844 });
    const start = page.getByRole("button", { name: "开始记录", exact: true });
    await start.click();
    await page.getByText("登录山野", { exact: true }).waitFor();
    const phone = page.getByRole("textbox", { name: "手机号码", exact: true });
    await phone.fill("13800000000");
    assert.equal(await phone.inputValue(), "13800000000");
    await page.getByRole("button", { name: "返回引导", exact: true }).click();
    await start.waitFor();
    await phone.waitFor({ state: "hidden" });
  },
  async "mobile-gallery"(page, doc, files) {
    // A large design is written in multiple records per page.
    const chunks =
      doc.format === "forma/design-parts"
        ? doc.records.filter((r) => r.kind === "page")
        : doc.pages;
    const nodes = chunks.flatMap((p) => p.nodes ?? doc.nodes);
    const roots = nodes.filter((n) => !n.parentId);
    assert.equal(roots.length, 68);
    const modules = Object.keys(files).filter((path) =>
      /^src\/components\/.*\.tsx$/.test(path),
    );
    assert.equal(modules.length, 112);
    await page.goto(new URL("#screens", page.url()).href);
    await page.getByRole("heading", { name: "画板目录" }).waitFor();
    assert.equal(await page.getByRole("heading", { level: 2 }).count(), 19);
    const links = await page
      .getByRole("link")
      .evaluateAll((els) => els.map((el) => el.href));
    assert.equal(links.length, roots.length);
    const visited = new Set();
    for (const href of links) {
      const id = new URLSearchParams(new URL(href).hash.slice(1)).get("screen");
      const root = roots.find((r) => r.id === id);
      assert.ok(root, href);
      await page.goto(href);
      const board = page.locator('[data-design-id="' + id + '"]');
      await board.waitFor();
      assert.deepEqual(
        await board.evaluate((el) => [el.offsetWidth, el.offsetHeight]),
        [root.style.width, root.style.height],
        root.name,
      );
      const samples = [
        ["锁屏与实时活动", 6],
        ["工作空间", 5],
        ["月历与浮动工具栏", 5],
        ["主屏幕与程序坞", 18],
        ["主屏与日程小组件", 19],
      ];
      const expected = samples.find(([label]) =>
        root.name.includes(label),
      )?.[1];
      if (expected) {
        await board
          .locator("[data-liquid-glass][data-refraction]")
          .last()
          .waitFor();
        assert.equal(
          await board.locator("[data-liquid-glass]").count(),
          expected,
          root.name,
        );
      }
      visited.add(id);
    }
    assert.equal(visited.size, roots.length);
    const tap = (name) => page.getByRole("button", { name, exact: true });
    const open = async (label) => {
      const start = roots.find((r) => r.interaction?.flow === label);
      assert.ok(start, label);
      await page.goto(new URL("#screen=" + start.id, page.url()).href);
      await page.locator('[data-design-id="' + start.id + '"]').waitFor();
    };
    for (const mode of ["浅色", "深色"]) {
      await open("引导与登录 · " + mode);
      await tap("开始记录").click();
      await tap("返回引导").click();
      await tap("开始记录").waitFor();
      await open("锁屏通知与会话 · " + mode);
      await tap("打开林小满的消息").click();
      await tap("返回锁屏").click();
      await tap("打开林小满的消息").waitFor();
      await open("新建日程 · " + mode);
      await tap("新建日程").click();
      const field = page.getByRole("textbox", { name: "日程标题" });
      await field.fill("出行准备");
      assert.equal(await field.inputValue(), "出行准备");
      await tap(mode === "浅色" ? "取消" : "添加").click();
      await field.waitFor({ state: "hidden" });
      await open("主屏与月历 · " + mode);
      await tap("打开月历").click();
      await tap("从月历添加日程").click();
      await field.fill("月末聚会");
      await tap("取消").click();
      await field.waitFor({ state: "hidden" });
      await tap("返回主屏").click();
      await tap("打开月历").waitFor();
      await open("切换平板外观 · " + mode);
      await tap(mode === "浅色" ? "切换为深色" : "切换为浅色").click();
      await tap("切换为" + mode).waitFor();
    }
  },
  async "mobile-reference"(page, doc) {
    const nodes =
      doc.format === "forma/design-parts"
        ? doc.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
        : doc.nodes;
    const roots = nodes.filter((n) => !n.parentId);
    assert.equal(roots.length, 3);
    const lenses = [18, 5, 19];
    for (const [i, root] of roots.entries()) {
      const { width, height } = root.style;
      await page.setViewportSize({ width, height });
      await page.goto(
        new URL("#screen=" + encodeURIComponent(root.id), page.url()).href,
      );
      const screen = page.locator('[data-design-id="' + root.id + '"]');
      await screen
        .locator('[data-refraction="live"]')
        .nth(lenses[i] - 1)
        .waitFor({ state: "attached" });
      assert.equal(
        await screen.locator("[data-liquid-glass]").count(),
        lenses[i],
      );
      assert.deepEqual(
        await screen.evaluate((e) => [e.offsetWidth, e.offsetHeight]),
        [width, height],
      );
      if (i === 0)
        await screen.getByText("2,048", { exact: true }).first().waitFor();
      if (i === 1)
        await screen.getByText("January", { exact: true }).first().waitFor();
      if (i !== 1) {
        const dock = screen.locator("[data-liquid-glass]").last();
        const filter = await dock.evaluate((el) => {
          const css = getComputedStyle(el.parentElement);
          return [
            css.clipPath.startsWith("path("),
            el.dataset.sampler === "artwork"
              ? !!el.querySelector("[data-refracted] span")
              : css.backdropFilter.includes("url("),
          ];
        });
        assert.deepEqual(filter, [true, true]);
      }
      await screen.screenshot({
        path: "output/playwright/mobile-reference-runtime-" + i + ".png",
      });
    }
  },
  async "mobile-glass"(page, doc) {
    await page.setViewportSize({ width: 390, height: 844 });
    const nodes =
      doc.format === "forma/design-parts"
        ? doc.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
        : doc.nodes;
    const layer = nodes.find((n) => n.instance?.componentId === "ios-live");
    assert.ok(layer);
    assert.equal(layer.style.liquidGlass.refraction, 56);
    const card = page.locator('[data-design-id="' + layer.id + '"]');
    const surface = card.locator(
      ":scope > [data-corner-face] > [data-liquid-glass]",
    );
    const chromium =
      page.context().browser().browserType().name() === "chromium";
    await card
      .locator(
        `[data-refraction="live"][data-sampler="${chromium ? "backdrop" : "artwork"}"]`,
      )
      .waitFor();
    assert.equal(await page.locator("[data-liquid-glass]").count(), 6);
    assert.equal(
      await page
        .locator(
          "[data-refracted] :is([id],[data-design-id],input,button,[role])",
        )
        .count(),
      0,
    );
    const dims = await surface.evaluate((el) => {
      const field = el.querySelector("feImage[result=lens]");
      return [
        Number(field?.getAttribute("width")),
        Number(field?.getAttribute("height")),
        el.clientWidth,
        el.clientHeight,
      ];
    });
    assert.deepEqual(dims.slice(0, 2), dims.slice(2));
    const displacement = Number(
      await surface.locator("feDisplacementMap").getAttribute("scale"),
    );
    assert.ok(Math.abs(displacement - 49.392) < 0.001);
    const glint = () =>
      surface.evaluate((el) => el.style.getPropertyValue("--glint-position"));
    for (const end of ["pointerup", "pointercancel"]) {
      await card.dispatchEvent("pointerdown", {
        pointerType: "touch",
        clientX: 160,
        clientY: 470,
      });
      assert.ok(await glint());
      await card.dispatchEvent(end, { pointerType: "touch" });
      assert.equal(await glint(), "");
    }
    await page.mouse.move(170, 476);
    assert.ok(await glint());
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.mouse.move(200, 460);
    await page.waitForFunction(
      () =>
        !document.querySelector(
          '[data-liquid-glass][style*="--glint-position"]',
        ),
    );
    if (chromium) {
      await page.emulateMedia({ forcedColors: "active" });
      await card.locator('[data-refraction="opaque"]').waitFor();
      await page.emulateMedia({
        forcedColors: "none",
        reducedMotion: "no-preference",
      });
      await card.locator('[data-refraction="live"]').waitFor();
    }
    await page.mouse.move(3, 3);
    await page.screenshot({
      path: "output/playwright/mobile-glass-runtime.png",
    });
  },
  async "mobile-phone"(page) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText("新建日程", { exact: true }).waitFor();
    const field = (name) => page.getByRole("textbox", { name, exact: true });
    assert.equal(await field("日程标题").inputValue(), "设计例会");
    await field("日程标题").fill("拍摄计划");
    await field("位置").fill("北岸码头");
    await field("备注").fill("携带三脚架");
    const allDay = page.getByRole("switch");
    assert.ok(!(await allDay.isChecked()));
    await allDay.click();
    assert.ok(await allDay.isChecked());
    assert.equal(await field("日程标题").inputValue(), "拍摄计划");
    assert.equal(await field("位置").inputValue(), "北岸码头");
    assert.equal(await field("备注").inputValue(), "携带三脚架");
  },
  async "mobile-pages"(page) {
    await page.getByText("自动调节色温", { exact: true }).waitFor();
    const switches = page.getByRole("switch");
    assert.equal(await switches.count(), 3);
    const tone = switches.nth(1);
    assert.ok(!(await tone.isChecked()));
    await tone.focus();
    await tone.press("Space");
    assert.ok(await tone.isChecked());
    const brightness = page.getByRole("slider");
    assert.equal(await brightness.inputValue(), "50");
    await brightness.press("ArrowRight");
    assert.equal(await brightness.inputValue(), "51");
  },
  async "canvas-phase2"(page, doc) {
    const nodes =
      doc.format === "forma/design-parts"
        ? doc.records
            .filter((record) => record.kind === "page")
            .flatMap((record) => record.nodes)
        : doc.nodes;
    const board = page.locator('[data-design-id="art"]');
    await board.waitFor();
    const children = nodes.filter((node) => node.parentId === "art");
    assert.deepEqual(
      children.map((node) => node.name),
      ["stroke", "letters（轮廓）"],
    );
    assert.equal(children[0].id, "stroke");
    assert.equal(children[1].id, "letters");
    const glyphs = board.locator(
      '[data-design-id="letters"] > svg path[stroke-width="0"]',
    );
    await glyphs.first().waitFor();
    const closedContours = await glyphs.evaluateAll((paths) =>
      paths.reduce(
        (count, path) =>
          count + (path.getAttribute("d").match(/z/gi) ?? []).length,
        0,
      ),
    );
    assert.ok(
      closedContours >= 2,
      "Rendered letters SVG retains both closed glyph contours",
    );
    for (const node of children) {
      assert.equal(node.type, "vector");
      assert.ok(node.vector.paths.length > 0);
      for (const path of node.vector.paths) {
        assert.ok(path.fill && path.strokeWidth === 0);
        assert.match(path.d, /Z\s*$/i);
      }
      const paths = board.locator(`[data-design-id="${node.id}"] > svg path`);
      await paths.first().waitFor();
      assert.deepEqual(
        await paths.evaluateAll((els) =>
          els.map((el) => [
            el.getAttribute("d"),
            el.getAttribute("fill"),
            el.getAttribute("stroke-width"),
          ]),
        ),
        node.vector.paths.map((path) => [path.d, path.fillColor, "0"]),
      );
    }
  },
  async "canvas-pro-feel"(page, doc) {
    const nodes =
      doc.format === "forma/design-parts"
        ? doc.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
        : doc.nodes;
    const spacing = nodes.find((n) => n.id === "Spacing");
    assert.ok(spacing, "Spacing node present in exported document");
    const expectedRadii = spacing.style.corners
      ? [
          spacing.style.corners.tl,
          spacing.style.corners.tr,
          spacing.style.corners.br,
          spacing.style.corners.bl,
        ]
      : Array(4).fill(spacing.style.radius);
    const el = page.locator('[data-design-id="Spacing"]');
    await el.waitFor();
    const rendered = await el.evaluate((node) => {
      const s = getComputedStyle(node);
      return {
        radii: [
          s.borderTopLeftRadius,
          s.borderTopRightRadius,
          s.borderBottomRightRadius,
          s.borderBottomLeftRadius,
        ].map(parseFloat),
        gap: parseFloat(s.columnGap),
      };
    });
    assert.deepEqual(rendered, {
      radii: expectedRadii,
      gap: spacing.style.gap,
    });
  },
  async "agent-canvas-chat"(page, doc, files) {
    const nodes =
      doc.format === "forma/design-parts"
        ? doc.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
        : doc.nodes;
    for (const id of ["tb-nav-search", "tb-empty-state"]) {
      assert.ok(
        Object.keys(files).some(
          (file) =>
            file.startsWith("src/components/" + id + "-") &&
            file.endsWith(".tsx"),
        ),
        id,
      );
    }
    assert.match(new TextDecoder().decode(files["src/tokens.css"]), /#ff5000/i);
    const artboard = (name) => {
      const matches = nodes.filter(
        (node) => node.parentId === null && node.name === name,
      );
      assert.equal(matches.length, 1, name);
      return matches[0].id;
    };
    const home = page.locator(`[data-design-id="${artboard("淘宝主会场")}"]`);
    for (const copy of ["搜索开门红好物", "满减专场"])
      await home.getByText(copy, { exact: true }).waitFor();
    const emptyId = artboard("淘宝搜索空态");
    await page.goto(
      new URL("#screen=" + encodeURIComponent(emptyId), page.url()).href,
    );
    await page
      .locator(`[data-design-id="${emptyId}"]`)
      .getByText("暂无相关商品", { exact: true })
      .waitFor();
    assert.equal(await home.count(), 0);
  },
  async "agent-wave-ab"(page, doc, files) {
    assert.ok(
      files["src/code-connect.json"],
      "Expected src/code-connect.json in exported React ZIP",
    );
    const codeConnect = JSON.parse(
      new TextDecoder().decode(files["src/code-connect.json"]),
    );
    const values = Object.values(codeConnect);
    assert.ok(
      values.some(
        (entry) =>
          entry.importPath === "@acme/ui" ||
          /Badge|ActionCard/.test(String(entry.componentName)),
      ),
      "Expected Code Connect mapping metadata in src/code-connect.json",
    );
    const nodes =
      doc.format === "forma/design-parts"
        ? doc.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
        : doc.nodes;
    const listBoard = nodes.find(
      (n) => n.parentId === null && n.name === "列表屏",
    );
    assert.ok(listBoard, "Expected 列表屏 root artboard in exported document");
    await page.goto(
      new URL("#screen=" + encodeURIComponent(listBoard.id), page.url()).href,
    );
    await page.getByText("精品咖啡豆精选", { exact: true }).waitFor();
    await page.getByText("查看详情", { exact: true }).click();
    await page.getByText("耶加雪菲详情页", { exact: true }).waitFor();
    await page.getByText("返回列表", { exact: true }).click();
    await page.getByText("精品咖啡豆精选", { exact: true }).waitFor();
  },
  async "agent-delivery"(page, doc) {
    const titles = ["新春首页", "年货详情", "订单确认", "支付成功"];
    for (const [i, title] of titles.entries()) {
      const board = deliveryNodes(doc).find(
        (n) => !n.parentId && n.name === title,
      );
      assert.ok(board, title);
      const root = page.locator('[data-design-id="' + board.id + '"]');
      await root.waitFor();
      if (i < 3) await root.click({ position: { x: 12, y: 12 } });
    }
  },
  async "agent-delivery-live"(page, doc) {
    const steps = [
      ["茶单首页", "查看茶品"],
      ["茶品详情", "加入订单"],
      ["确认订单", "确认下单"],
      ["下单成功", "返回茶单"],
    ];
    for (const [name, cta] of steps) {
      const board = deliveryNodes(doc).find(
        (n) => !n.parentId && n.name.includes(name),
      );
      assert.ok(board, name);
      const root = page.locator('[data-design-id="' + board.id + '"]');
      await root.waitFor();
      await root.screenshot({
        path: path.resolve(
          "output/playwright/agent-delivery-live",
          "screen-" + name + ".png",
        ),
      });
      await root.getByText(cta, { exact: true }).last().click();
    }
    await page.getByText("查看茶品", { exact: true }).last().waitFor();
  },
  async "agent-harness"(page, doc) {
    const nodes =
      doc.format === "forma/design-parts"
        ? doc.records.filter((r) => r.kind === "page").flatMap((r) => r.nodes)
        : doc.nodes;
    const homeBoard = nodes.find(
      (n) => n.parentId === null && n.name === "淘宝移动端首页",
    );
    assert.ok(homeBoard, "Expected 淘宝移动端首页 root artboard in export");
    await page.goto(
      new URL("#screen=" + encodeURIComponent(homeBoard.id), page.url()).href,
    );
    for (const copy of [
      "淘宝严选旗舰",
      "12.12 狂欢补贴 · 官方直降",
      "降噪蓝牙耳机 Pro",
      "极简手冲咖啡壶",
    ]) {
      await page.getByText(copy, { exact: true }).waitFor();
    }
  },
  async "color-profile"(page, doc) {
    assert.equal(doc.colorProfile, "display-p3");
    const el = page.locator(
      '[data-design-id="' + doc.nodes.find((n) => !n.parentId).id + '"]',
    );
    const color = await el.evaluate((n) => getComputedStyle(n).backgroundColor);
    assert.match(color, /^color\(display-p3 0\.9176\d* 0\.2 0\.1372\d*\)$/);
  },
  async "color-profile-srgb"(page, doc) {
    assert.equal(doc.colorProfile, "display-p3");
    assert.equal(doc.exportColorProfile, "srgb");
    const el = page.locator(
      '[data-design-id="' + doc.nodes.find((n) => !n.parentId).id + '"]',
    );
    const color = await el.evaluate((n) => getComputedStyle(n).backgroundColor);
    assert.match(color, /^rgb\(255, 0, 0\)$/);
  },
  async "vector-network"(page) {
    const paths = page.locator('[data-design-id="glyph"] > svg path');
    assert.deepEqual(
      await paths.evaluateAll((els) =>
        els.map((e) => e.getAttribute("fill").toLowerCase()),
      ),
      ["#1177cc", "#ffaa22", "none"],
    );
    assert.deepEqual(
      await paths.evaluateAll((els) =>
        els.map((e) => e.getAttribute("d").endsWith("Z")),
      ),
      [true, true, false],
    );
  },
  async "variant-authoring"(page, doc) {
    const root = doc.nodes.find((n) => n.instance);
    const lib = doc.libraries[root.instance.libraryId],
      component = lib.components.find(
        (c) => c.id === root.instance.componentId,
      );
    assert.equal(component.variants.length, 3);
    assert.deepEqual(
      component.variants.find((v) => v.id === root.instance.variantId)
        .properties,
      { State: "Busy", 尺寸: "宽版" },
    );
    const el = page.locator('[data-design-id="' + root.id + '"]');
    assert.equal(await el.innerText(), "待发送");
    assert.equal(await el.evaluate((n) => n.offsetWidth), 232);
    const warning = doc.nodes.find((n) => n.instance && n.id !== root.id);
    assert.ok(warning);
    const other = page.locator('[data-design-id="' + warning.id + '"]');
    assert.equal(await other.innerText(), "注意");
    assert.equal(await other.evaluate((n) => n.offsetWidth), 190);
  },
  async "forwarded-instances"(page) {
    await page.getByText("团队概览", { exact: true }).waitFor();
    await page.getByText("新版标识", { exact: true }).waitFor();
    assert.equal(await page.getByText("普通标识", { exact: true }).count(), 0);
  },
  async "nested-instances"(page) {
    await page.getByText("发布工具", { exact: true }).waitFor();
    await page.getByText("新版标识", { exact: true }).waitFor();
    assert.equal(await page.getByText("普通标识", { exact: true }).count(), 0);
  },
  async "component-properties"(page, doc) {
    const root = doc.nodes.find((n) => n.instance);
    assert.ok(root);
    const el = page.locator('[data-design-id="' + root.id + '"]');
    assert.equal(await el.innerText(), "设计师覆盖");
    assert.equal(
      await el.locator("[data-design-id]").last().isVisible(),
      false,
    );
  },
  "container-rules": (page) => replay("container-rules", page),
  "image-paint": (page) => replay("image-paint", page),
  "text-position": (page) => replay("text-position", page),
  "professional-editor": (page) => replay("professional-editor", page),
  "designer-delivery": (page) => replay("designer-delivery", page),
  async span(page) {
    assert.deepEqual(await geometries(page, ["card", "label", "tail"]), [
      [0, 0, 210, 40],
      [220, 0, 100, 40],
      [0, 50, 100, 40],
    ]);
  },
  async "local-plugins"(page, doc, files) {
    const nodes = deliveryNodes(doc);
    for (const [key, name] of [
      ["search", "路线搜索"],
      ["north", "地图范围"],
      ["share", "分享路线"],
    ]) {
      const layer = nodes.find((node) => node.id === "atlas-tablet-" + key);
      assert.equal(layer?.name, "AT · " + name);
    }
    assert.doesNotMatch(
      new TextDecoder().decode(files["package.json"]),
      /atlas\.touch|forma\.selection/,
    );
    assert.doesNotMatch(JSON.stringify(doc), /atlas\.touch|forma\.selection/);
    await checks.atlas(page);
  },
  async atlas(page) {
    const n = (id) => page.locator('[data-design-id="' + id + '"]');
    await n("atlas-tablet-open").click();
    await n("atlas-note-root").waitFor();
    await n("atlas-note-share").click();
    await page.getByRole("dialog", { name: "路线分享 · 浮层" }).waitFor();
    await n("atlas-sheet-close").click();
    await n("atlas-note-back").click();
    await n("atlas-tablet-root").waitFor();
  },
  async "studio-file"(page, doc) {
    const total = doc.pages.reduce(
      (sum, p) =>
        sum + (p.nodes ?? doc.nodes).filter((n) => !n.parentId).length,
      0,
    );
    assert.equal(total, 16);
    await page.goto(page.url().split("#")[0] + "#screens");
    assert.equal(await page.getByRole("link").count(), total);
    const links = await page
      .getByRole("link")
      .evaluateAll((els) => els.map((el) => el.href));
    for (const href of links) {
      await page.goto(href);
      const target = new URLSearchParams(new URL(href).hash.slice(1)).get(
        "screen",
      );
      await page.locator('[data-design-id="' + target + '"]').waitFor();
    }
  },
  async "renamed-library"(page) {
    assert.equal(
      await page.locator('[data-design-id="legacy-tag"]').innerText(),
      "业务旧名",
    );
  },
  async "route-upgrade"(page) {
    const start = page.locator('[data-design-id="Go"]');
    assert.equal(await start.evaluate((el) => el.offsetWidth), 148);
    await page.getByRole("link", { name: "查看订单 42" }).click();
    await page.getByRole("button", { name: "Share", exact: true }).waitFor();
    await page.reload();
    const share = page.locator('[data-design-id="Share"]');
    await share.press("Enter");
    const inspect = page.locator('[data-design-id="Inspect"]');
    await inspect.press("Enter");
    await page.getByRole("dialog", { name: "Confirm", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    assert.ok(await inspect.evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Escape");
    assert.ok(await share.evaluate((el) => el === document.activeElement));
    assert.equal(new URL(page.url()).hash, "#/orders/42");
    await page.goBack();
    await start.waitFor();
  },
  async file(page) {
    await checks.cross(page);
    await page.goto(page.url().split("#")[0] + "#screens");
    await page.getByRole("heading", { name: "Empty page" }).waitFor();
    await page.getByRole("link", { name: "Detail", exact: true }).click();
    await page.locator("[data-design-id=Detail]").waitFor();
    await page.reload();
    await page.locator("[data-design-id=Detail]").waitFor();
    await page.goBack();
    await page.getByRole("heading", { name: "画板目录" }).waitFor();
  },
  async shapes(page, doc) {
    for (const node of doc.nodes.filter((n) => n.vector)) {
      const svg = page.locator('[data-design-id="' + node.id + '"] > svg');
      assert.equal(await svg.getAttribute("preserveAspectRatio"), "none");
      assert.equal(
        await svg.locator("path").getAttribute("d"),
        node.vector.paths[0].d,
      );
    }
    assert.equal(
      doc.nodes.find((n) => n.vector?.radial?.kind === "star").vector.radial
        .points,
      7,
    );
  },
  async limits(page) {
    assert.deepEqual(
      (await geometries(page, ["A", "B", "C"])).map((v) => v[2]),
      [100, 320, 300],
    );
  },
  async sizing(page) {
    assert.deepEqual(
      (await geometries(page, ["board", "card", "leaf", "tile"])).map((v) =>
        v.slice(2),
      ),
      [
        [536, 70],
        [250, 46],
        [234, 30],
        [250, 12],
      ],
    );
  },
  async wrap(page) {
    const board = page.locator("[data-design-id=board]");
    assert.equal((await geometries(page, ["board"]))[0][3], 108);
    await board.evaluate((el) => (el.style.width = "228px"));
    assert.equal((await geometries(page, ["board"]))[0][3], 158);
  },
  async rich(page) {
    assert.deepEqual(
      await page
        .locator("[data-design-id=label] > span > span")
        .evaluateAll((els) =>
          els.map((el) => [
            el.textContent,
            getComputedStyle(el).fontSize,
            getComputedStyle(el).fontWeight,
            getComputedStyle(el).textDecorationLine,
          ]),
        ),
      [
        ["设计", "30px", "700", "underline"],
        ["工具 Studio", "18px", "400", "none"],
      ],
    );
  },
  async image(page) {
    const img = page.locator("[data-design-id] img").first();
    await img.evaluate((el) => el.decode());
    assert.deepEqual(
      await img.evaluate((el) => [
        el.naturalWidth,
        el.naturalHeight,
        getComputedStyle(el).objectPosition,
        getComputedStyle(el).transform,
      ]),
      [240, 120, "75% 50%", "matrix(1.6, 0, 0, 1.6, 0, 0)"],
    );
  },
  async "stroke-paints"(page) {
    const { PNG } = (await import("playwright-core/lib/utilsBundle")).default;
    const image = PNG.sync.read(
      await page.locator('[data-design-id="board"]').screenshot(),
    );
    const k =
      4 *
      (Math.floor((31 * image.height) / 60) * image.width +
        Math.floor((13 * image.width) / 100));
    const rgb = Array.from(image.data.subarray(k, k + 3));
    assert.ok(
      rgb.every((v, i) => Math.abs(v - [51, 51, 166][i]) <= 2),
      JSON.stringify(rgb),
    );
  },
  async stroke(page) {
    const board = page.locator("[data-design-id=Board]"),
      child = page.locator("[data-design-id=Child]");
    const box = await board.boundingBox(),
      cb = await child.boundingBox();
    assert.equal(Math.round(cb.x - box.x), 270);
    assert.equal(
      await board.evaluate((el) => getComputedStyle(el).outlineWidth),
      "12px",
    );
  },
  async mask(page) {
    const painted = page.locator("[data-design-id=Paint]");
    assert.deepEqual(
      await painted.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return [
          [0.5, 0.5],
          [0.12, 0.12],
        ].map(([x, y]) =>
          document
            .elementsFromPoint(r.x + x * r.width, r.y + y * r.height)
            .includes(el),
        );
      }),
      [true, false],
    );
    assert.equal(await page.locator("[data-design-id=Circle]").count(), 0);
  },
  async vector(page, doc) {
    const n = doc.nodes.find((n) => n.type === "vector"),
      glyph = page.locator('[data-design-id="' + n.id + '"]');
    assert.equal(
      await glyph.locator("path").getAttribute("d"),
      n.vector.paths[0].d,
    );
    const cornerError = await glyph.evaluate((el) => {
      const actual = new DOMMatrix(getComputedStyle(el).transform);
      const expected = new DOMMatrix().rotate(37).scale(-1, 1);
      return Math.max(
        ...[0, el.offsetWidth].flatMap((x) =>
          [0, el.offsetHeight].map((y) => {
            const a = actual.transformPoint({ x, y }),
              b = expected.transformPoint({ x, y });
            return Math.hypot(a.x - b.x, a.y - b.y);
          }),
        ),
      );
    });
    assert.ok(
      cornerError < 0.01,
      "Rotated vector corner displacement: " + cornerError + " CSS px",
    );
  },
  async boolean(page) {
    const layer = page.locator('[data-component="联集"] path');
    assert.ok((await layer.getAttribute("d")).includes("c"));
    assert.equal(await page.locator("[data-design-id=Top]").count(), 0);
  },
};
for (const name of [
  "responsive",
  "responsive-player",
  "prototype",
  "prototype-input",
  "cross",
  "aura",
])
  checks[name] = (page) => replay(name === "cross" ? "cross-page" : name, page);
async function serve(dir) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "POST" && url.pathname === "/api/feedback") {
      const parts = [];
      for await (const chunk of req) parts.push(chunk);
      const { email } = JSON.parse(Buffer.concat(parts).toString());
      res.writeHead(email === "designer@example.test" ? 201 : 422, {
        "Content-Type": "application/json",
      });
      res.end(JSON.stringify({ email }));
      return;
    }
    const file = path.resolve(
      dir,
      "." +
        decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (!file.startsWith(dir + path.sep)) {
      res.writeHead(404);
      res.end();
      return;
    }
    try {
      const bytes = await readFile(file);
      res.setHeader(
        "Content-Type",
        { ".js": "text/javascript", ".css": "text/css", ".html": "text/html" }[
          path.extname(file)
        ] ?? "application/octet-stream",
      );
      res.end(bytes);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    url: "http://127.0.0.1:" + server.address().port,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
const engine = process.env.BROWSER_ENGINE || "chromium";
const browser = await launchQaBrowser(engine);

try {
  const defaults = Object.keys(checks).filter(
    (k) => k !== "agent-delivery-live",
  );
  if (process.argv.length === 2) {
    const receipt = path.join(
      "output/playwright",
      ...(engine === "chromium" ? [] : [engine, "output/playwright"]),
      "export-fixtures.json",
    );
    assert.deepEqual(
      JSON.parse(await readFile(receipt, "utf8")),
      [...defaults].sort(),
      "Default UI exports must match the independent project checks. Rerun npm run test:browser in full.",
    );
  }
  for (const name of process.argv.length > 2
    ? process.argv.slice(2)
    : defaults) {
    if (!Object.hasOwn(checks, name))
      throw Error("Unknown export fixture " + name);
    const dir = await mkdtemp(path.join(tmpdir(), "forma-verify-"));
    try {
      const files = unzipSync(
        await readFile(
          path.join(
            "output/playwright",
            ...(engine === "chromium" ? [] : [engine, "output/playwright"]),
            name + "-check.zip",
          ),
        ),
      );
      for (const [file, bytes] of Object.entries(files)) {
        const target = path.resolve(dir, file);
        if (!target.startsWith(dir + path.sep))
          throw Error("Invalid project path");
        if (file.endsWith("/")) continue;
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, bytes);
      }
      const args = [
        "install",
        "--no-fund",
        "--no-audit",
        "--ignore-scripts",
        "--include=dev",
        ...(process.env.npm_config_offline === "true" ? ["--offline"] : []),
      ];
      execFileSync("npm", args, { cwd: dir, stdio: "pipe" });
      try {
        execFileSync("npm", ["run", "build"], { cwd: dir, stdio: "pipe" });
      } catch (err) {
        throw Error(
          name +
            " project failed to build\n" +
            String(err.stdout ?? "") +
            String(err.stderr ?? ""),
        );
      }
      const host = await serve(path.join(dir, "dist"));
      try {
        const page = await browser.newPage({
            viewport:
              name === "prototype-input"
                ? { width: 390, height: 844 }
                : { width: 1280, height: 900 },
            hasTouch: name === "prototype-input",
          }),
          errors = [];
        page.on("pageerror", (err) => errors.push(err.message));
        await page.goto(host.url);
        await page.locator("[data-design-id]").first().waitFor();
        await checks[name](
          page,
          JSON.parse(
            await readFile(path.join(dir, "design.forma.json"), "utf8"),
          ),
          files,
        );
        if (name === "color-profile" || name === "color-profile-srgb") {
          const img = page.locator("[data-design-id] img").first();
          const bytes = await img.evaluate(async (el) =>
            Array.from(
              new Uint8Array(await (await fetch(el.currentSrc)).arrayBuffer()),
            ),
          );
          const asset = Object.values(
            JSON.parse(new TextDecoder().decode(files["design.forma.json"]))
              .images,
          )[0];
          assert.equal(
            Buffer.from(bytes).toString("base64"),
            asset.data.split(",")[1],
          );
          assert.equal(await img.evaluate((el) => el.naturalWidth), 8);
        }
        if (name === "renamed-library") {
          const module = Object.keys(files).find((p) =>
            p.startsWith("src/components/"),
          );
          assert.ok(module);
          await writeFile(
            path.join(dir, "src/main.tsx"),
            'import {createRoot} from "react-dom/client";import Tag from ' +
              JSON.stringify("./" + module.slice(4, -4)) +
              ';createRoot(document.getElementById("root")!).render(<Tag instanceId="tag" values={{标签:"旧文案",业务标签:"现用文案"}}/>);',
          );
          execFileSync("npm", ["run", "build"], { cwd: dir, stdio: "pipe" });
          await page.reload();
          assert.equal(
            await page.locator('[data-design-id="tag"]').innerText(),
            "现用文案",
          );
        }
        if (name === "variant-authoring") {
          const entry = Object.entries(files).find(
            ([p, bytes]) =>
              p.startsWith("src/components/") &&
              new TextDecoder()
                .decode(bytes)
                .includes('export const componentName = "通知徽标";'),
          );
          assert.ok(entry);
          await writeFile(
            path.join(dir, "src/main.tsx"),
            'import {createRoot} from "react-dom/client";import Badge from ' +
              JSON.stringify("./" + entry[0].slice(4, -4)) +
              ';createRoot(document.getElementById("root")!).render(<Badge instanceId="named-variant" variantProperties={{State:"Busy",尺寸:"宽版"}} values={{文案:"开发接入"}}/>);',
          );
          execFileSync("npm", ["run", "build"], { cwd: dir, stdio: "pipe" });
          await page.reload();
          const element = page.locator('[data-design-id="named-variant"]');
          assert.equal(await element.innerText(), "开发接入");
          assert.equal(await element.evaluate((el) => el.offsetWidth), 232);
        }
        if (name === "component-properties") {
          const module = Object.keys(files).find((p) =>
            p.startsWith("src/components/"),
          );
          assert.ok(module);
          await writeFile(
            path.join(dir, "src/main.tsx"),
            'import {createRoot} from "react-dom/client";import Card from ' +
              JSON.stringify("./" + module.slice(4, -4)) +
              ';createRoot(document.getElementById("root")!).render(<Card instanceId="app-card" values={{标题:"开发者设置",图标:true}}/>);',
          );
          execFileSync("npm", ["run", "build"], { cwd: dir, stdio: "pipe" });
          await page.reload();
          assert.equal(
            await page.locator('[data-design-id="app-card"]').innerText(),
            "开发者设置",
          );
          assert.equal(
            await page
              .locator('[data-design-id="app-card"] [data-design-id]')
              .last()
              .isVisible(),
            true,
          );
        }
        if (name === "nested-instances" || name === "forwarded-instances") {
          const forwarded = name === "forwarded-instances";
          const component = (name) => {
            const entry = Object.entries(files).find(
              ([p, bytes]) =>
                p.startsWith("src/components/") &&
                new TextDecoder()
                  .decode(bytes)
                  .includes(
                    "export const componentName = " +
                      JSON.stringify(name) +
                      ";",
                  ),
            );
            assert.ok(entry, "compiled component " + name);
            return JSON.stringify("./" + entry[0].slice(4, -4));
          };
          await writeFile(
            path.join(dir, "src/main.tsx"),
            'import {createRoot} from "react-dom/client";import Toolbar from ' +
              component(forwarded ? "Header" : "Toolbar") +
              ";import Badge from " +
              component("Secondary") +
              ';createRoot(document.getElementById("root")!).render(<Toolbar instanceId="toolbar" values={{' +
              (forwarded ? "页头标题" : "标题") +
              ':"业务工具",' +
              (forwarded ? "页头标识" : "标识") +
              ':<Badge instanceId="nested-badge"/>}}/>);',
          );
          execFileSync("npm", ["run", "build"], { cwd: dir, stdio: "pipe" });
          await page.reload();
          const toolbar = page.locator('[data-design-id="toolbar"]');
          await toolbar.getByText("业务工具", { exact: true }).waitFor();
          assert.equal(
            await toolbar
              .locator('[data-design-id="nested-badge"]')
              .innerText(),
            "新版标识",
          );
          assert.equal(
            await toolbar.getByText("普通标识", { exact: true }).count(),
            0,
          );
        }
        if (name === "studio-file") {
          const phone = await browser.newContext({
            ...devices["iPhone 13"],
            isMobile: engine !== "firefox",
          });
          try {
            const tab = await phone.newPage();
            await tab.goto(host.url + "/#screen=atlas-phone-root");
            const layer = (id) => tab.locator('[data-design-id="' + id + '"]');
            await layer("atlas-phone-open").tap();
            await layer("atlas-note-root").waitFor();
            await layer("atlas-note-share").tap();
            await tab
              .getByRole("dialog", { name: "路线分享 · 浮层" })
              .waitFor();
            await layer("atlas-sheet-close").tap();
            await layer("atlas-note-back").tap();
            await layer("atlas-phone-root").waitFor();
          } finally {
            await phone.close();
          }
          const modulePath = Object.keys(files).find((p) =>
            /^src\/components\/toggle-.*\.tsx$/.test(p),
          );
          assert.ok(modulePath, "exported switch component");
          await writeFile(
            path.join(dir, "src/main.tsx"),
            [
              'import { createRoot } from "react-dom/client";',
              "import Toggle from " +
                JSON.stringify("./" + modulePath.slice(4, -4)) +
                ";",
              'createRoot(document.getElementById("root")!).render(<><Toggle instanceId="one" variant="Light-On-Default" onAction={(id,v) => document.body.dataset.action = id + "=" + v}/><Toggle instanceId="two" variant="Light-On-Default"/></>);',
            ].join("\n"),
          );
          execFileSync("npm", ["run", "build"], { cwd: dir, stdio: "pipe" });
          await page.goto(host.url);
          const switches = page.getByRole("switch");
          assert.equal(await switches.count(), 2);
          await switches.first().click();
          assert.equal(
            await switches.first().getAttribute("aria-checked"),
            "false",
          );
          assert.equal(
            await switches.nth(1).getAttribute("aria-checked"),
            "true",
          );
          assert.equal(
            await page.locator("body").getAttribute("data-action"),
            "one=false",
          );
        }
        assert.deepEqual(errors, []);
        await page.close();
        console.log(name + " · install, build and browser passed");
      } finally {
        await host.close();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
} finally {
  await browser.close();
}

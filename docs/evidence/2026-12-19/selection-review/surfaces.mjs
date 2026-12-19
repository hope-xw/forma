// Inspect the rendered colors and the editor's keyboard, disclosure and guide workflows.
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const dir = fileURLToPath(new URL("./", import.meta.url)),
  out = dir + "states/";
const url = new URL(process.env.FORMA_URL || "http://127.0.0.1:5353/");
assert.equal(url.hostname, "127.0.0.1");
mkdirSync(out, { recursive: true });
const browser = await launchQaBrowser("chromium"),
  report = [];
const write = () =>
  writeFileSync(
    out + "report.json",
    JSON.stringify({ browser: browser.version(), report }, null, 2) + "\n",
  );
try {
  for (const theme of ["light", "dark"]) {
    const p = await browser.newPage({
      viewport: { width: 1280, height: 734 },
      colorScheme: theme,
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(6500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", (r) => {
      const u = new URL(r.request().url());
      return (u.origin === url.origin && !u.pathname.startsWith("/api/")) ||
        ["data:", "blob:"].includes(u.protocol)
        ? r.continue()
        : r.abort();
    });
    const settle = () =>
      p.evaluate(
        () =>
          new Promise((ok) =>
            requestAnimationFrame(() => requestAnimationFrame(() => ok())),
          ),
      );
    const home = p.locator(".workspace-home:visible"),
      app = p.locator(".app:visible"),
      R = app.locator(".right-panel");
    const button = (n, r = R) =>
      r.getByRole("button", { name: n, exact: true }).first();
    const field = (n, r = R) => r.getByLabel(n, { exact: true }).first();
    const select = async (id) => {
      if (
        id.startsWith("nested-") &&
        !(await app.locator('[data-layer-id="' + id + '"] .layer-main').count())
      )
        await app
          .locator(
            '[data-layer-id="' +
              id.replace("nested", "instance") +
              '"] .tree-toggle',
          )
          .first()
          .click();
      await app
        .locator('[data-layer-id="' + id + '"] .layer-main')
        .first()
        .click();
      await settle();
      assert.equal(
        await app
          .locator(".layer-row.active")
          .first()
          .getAttribute("data-layer-id"),
        id,
      );
    };
    const shot = async (name, crop = false) => {
      const clip = crop
        ? {
            x: Math.max(0, 1280 - crop),
            y: 0,
            width: crop,
            height: p.viewportSize().height,
          }
        : undefined;
      await p.screenshot({
        path: out + theme + "-" + name + ".png",
        clip,
        animations: "disabled",
      });
    };
    const note = (id, control, result) => {
      report.push({ theme, id, control, result });
      write();
    };
    const contrast = async (id, control, el, source = "color") => {
      await el.scrollIntoViewIfNeeded();
      await p.mouse.move(4, 4);
      await p.waitForTimeout(150);
      const measured = await el.evaluate((e, source) => {
        const canvas = document
          .createElement("canvas")
          .getContext("2d", { willReadFrequently: true });
        const parse = (s) => {
          canvas.clearRect(0, 0, 1, 1);
          canvas.fillStyle = s;
          canvas.fillRect(0, 0, 1, 1);
          return [...canvas.getImageData(0, 0, 1, 1).data];
        };
        const over = (fg, bg) =>
          bg
            .slice(0, 3)
            .map((c, i) =>
              Math.round((fg[i] * fg[3] + c * (255 - fg[3])) / 255),
            );
        let ancestors = [],
          x = e;
        while (x) {
          ancestors.unshift(parse(getComputedStyle(x).backgroundColor));
          x = x.parentElement;
        }
        const bg = ancestors.reduce((a, v) => over(v, a), [255, 255, 255]);
        const fg =
          source === "check"
            ? [255, 255, 255]
            : over(parse(getComputedStyle(e)[source]), bg);
        const luminance = (c) =>
          c
            .map((t) => t / 255)
            .map((u) =>
              u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4,
            )
            .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
        const col = (c) =>
          "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
        const [a, b] = [luminance(bg), luminance(fg)].sort((a, b) => b - a);
        return {
          fg: col(fg),
          bg: col(bg),
          ratio: +((a + 0.05) / (b + 0.05)).toFixed(2),
        };
      }, source);
      note(id, control, measured);
      console.log(theme, control, measured);
    };
    const setTheme = async (root) => {
      await root.waitFor();
      if ((await root.getAttribute("data-theme")) !== theme)
        await button(
          theme === "light" ? "切换浅色主题" : "切换深色主题",
          root,
        ).click();
      await settle();
    };
    await p.goto(url.href, { timeout: 20000 });
    await setTheme(home);
    await contrast("home", "新建设计", home.locator(".wh-primary-cta"));
    await shot("home");
    await p.goto(new URL("/?editor=1", url).href, { timeout: 20000 });
    await p
      .locator("[data-testid=design-file-input]")
      .setInputFiles(dir + "../inspector/inspector.forma.json");
    await setTheme(app);
    if (theme === "dark")
      await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    await select("frame");
    await contrast(
      "frame",
      "裁剪内容勾选",
      R.locator("input[type=checkbox]:checked").first(),
      "check",
    );
    await contrast("frame", "自由定位", button("自由定位"));
    await contrast("frame", "选区标题", R.locator(".section-title").first());
    await R.locator("summary").filter({ hasText: "更多属性" }).click();
    await contrast("frame", "删除所选图层", R.locator(".danger").first());
    await field("宽度").focus();
    await shot("editor");
    await field("宽度").fill("1..5");
    await field("宽度").press("Enter");
    await settle();
    await shot("invalid", 340);
    await field("宽度").press("Escape");
    assert.equal(await field("宽度").inputValue(), "393");
    await select("text");
    await contrast("text", "字重输入", field("字重"));
    const font = R.locator("summary").filter({ hasText: "高级字体设置" });
    if (!(await font.evaluate((x) => x.parentElement.open))) await font.click();
    await contrast("text", "填入示例", R.locator(".font-example").first());
    for (const id of ["vector", "line", "star", "polygon"]) {
      await select(id);
      const icon = await R.locator(".inspector-layer-kind").getAttribute(
        "data-ui-icon",
      );
      assert.equal(
        icon,
        { vector: "PenTool", line: "Slash", star: "Star", polygon: "Pentagon" }[
          id
        ],
      );
      const start = button("编辑锚点");
      await start.click();
      await settle();
      assert.equal(await start.getAttribute("aria-pressed"), "true");
      const anchors = p.locator(".vector-anchor:visible");
      await anchors.first().click({ force: true });
      await settle();
      const points = () =>
        anchors.evaluateAll((nodes) =>
          nodes.map((n) => [
            n.getAttribute("cx"),
            n.getAttribute("cy"),
            n.getAttribute("data-selected"),
          ]),
        );
      const initial = await points();
      assert(
        initial.some((r) => r[2] === "true"),
        "No anchor selected " + id,
      );
      const summary = R.locator("summary").filter({ hasText: /^模糊$/ });
      if (await summary.evaluate((x) => x.parentElement.open))
        await summary.click();
      await summary.press("Enter");
      await settle();
      assert.equal(await summary.evaluate((x) => x.parentElement.open), true);
      assert.equal(await start.getAttribute("aria-pressed"), "true");
      for (const k of [
        "Backspace",
        "Delete",
        "ArrowRight",
        "Shift+ArrowDown",
        "[",
        "]",
      ]) {
        await summary.press(k);
        await settle();
        assert.deepEqual(await points(), initial, id + " " + k);
      }
      await start.click();
      note(id, "编辑锚点时回车展开模糊，删除与移动快捷键未改变路径", {
        icon,
        pathEditing: true,
        initial,
      });
    }
    for (const id of ["locked", "nested-normal", "nested-hover"]) {
      await select(id);
      const group = R.locator(".pin-hit");
      assert.equal(await group.count(), 6);
      for (const pin of await group.all()) {
        const value = await pin.getAttribute("aria-pressed");
        await pin.click({ force: true });
        assert.equal(await pin.getAttribute("aria-pressed"), value);
        assert.equal(
          await pin.evaluate((x) => x === document.activeElement),
          false,
        );
      }
      const more = R.locator("summary").filter({ hasText: "更多属性" });
      if (!(await more.evaluate((x) => x.parentElement.open)))
        await more.click();
      const parent = field("父容器");
      const label = await parent.evaluate(
        (x) => x.selectedOptions[0].textContent,
      );
      assert.ok(await parent.isDisabled());
      assert.equal(
        label,
        id === "locked" ? "iPhone 16" : id.replace("nested", "instance"),
      );
      note(id, "禁用六个约束点及父容器", { active: false, parent: label });
    }
    await p.setViewportSize({ width: 1280, height: 540 });
    await select("guides");
    for (let i = 1; i <= 3; i++) {
      const card = R.locator(".fp-guide-card").nth(i - 1);
      const label = "参考网格 " + i;
      await button("展开网格参数", card).click();
      const key = field(label + " 类型"),
        hex = field(label + " 色值"),
        opacity = field(label + " 不透明度");
      const original = await hex.inputValue();
      await hex.fill("#abc");
      await hex.press("Escape");
      assert.equal(await hex.inputValue(), original);
      await hex.fill("#22668880");
      await hex.press("Enter");
      await settle();
      assert.equal(await hex.inputValue(), "#226688");
      assert.equal(await opacity.inputValue(), "50");
      await button("撤销", app).click();
      assert.equal(await hex.inputValue(), original);
      const color = button("编辑" + label + "颜色");
      await color.click();
      const picker = p.getByRole("dialog", { name: "颜色 · " + label });
      await picker.waitFor();
      const models = field("颜色模型", picker);
      for (const k of ["HEX", "HSL", "HSB", "RGB", "CSS", "HEX"]) {
        await models.selectOption(k);
        assert.equal(await models.inputValue(), k);
      }
      const val = field("颜色值", picker);
      await val.fill("25A28E");
      await val.press("Enter");
      await settle();
      assert.equal(await hex.inputValue(), "#25A28E");
      if (i === 1) await shot("picker", 628);
      await p.keyboard.press("Escape");
      await settle();
      assert.equal(
        await color.evaluate((x) => x === document.activeElement),
        true,
      );
      const entries = [];
      for (const kind of ["grid", "rows", "columns"]) {
        await key.selectOption(kind);
        assert.equal(await key.inputValue(), kind);
        for (const alignment of kind === "grid"
          ? ["grid"]
          : ["stretch", "min", "center", "max"]) {
          if (kind !== "grid")
            await field("参考网格对齐方式").selectOption(alignment);
          const edits = {};
          for (const input of await card
            .locator(".fp-guide-grid input")
            .all()) {
            const n = await input.getAttribute("aria-label"),
              before = await input.inputValue(),
              target = before === "9" ? "10" : "9";
            await input.fill(target);
            await input.press("Escape");
            assert.equal(await input.inputValue(), before);
            await input.fill(target);
            await input.press("Enter");
            assert.equal(await input.inputValue(), target);
            edits[n] = target;
          }
          assert.ok(Object.keys(edits).length);
          entries.push({ kind, alignment, edits });
        }
      }
      note("guides", label + " 类型、对齐、尺寸、色值与焦点", entries);
    }
    await button("添加布局参考网格").click();
    await settle();
    assert.equal(await R.locator(".fp-guide-card").count(), 4);
    await button("移除参考网格 4").click();
    assert.equal(await R.locator(".fp-guide-card").count(), 3);
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
  write();
}

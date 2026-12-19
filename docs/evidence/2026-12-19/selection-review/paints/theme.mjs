// Accent and contrast checks on the actual rendered surfaces.
import { run, assert, file } from "./harness.mjs";
await run(
  async ({ p, app, R, D, btn, fld, select, key, tick, errors, version }) => {
    const samples = [];
    const report = {
      version,
      url: p.url(),
      viewport: p.viewportSize(),
      samples,
      errors,
    };
    const close = () => key("Escape");
    let theme;
    const measure = async (label, loc, property = "color", backdrop) => {
      const min =
        property === "stroke" ||
        label === "隐藏图层的图标" ||
        label === "显示图层"
          ? 3
          : 4.5;
      const sample = await loc.first().evaluate(
        (el, { property, backdrop }) => {
          const parse = (css) => {
            if (!css.startsWith("rgb"))
              throw Error("Unexpected color format: " + css);
            return css.match(/[.\d]+/g).map(Number);
          };
          const hex = (c) =>
            "#" +
            c
              .slice(0, 3)
              .map((v) => Math.round(v).toString(16).padStart(2, "0"))
              .join("");
          const over = (a, b, opacity = 1) =>
            a
              .slice(0, 3)
              .map(
                (v, i) =>
                  v * (a[3] ?? 1) * opacity +
                  b[i] * (1 - (a[3] ?? 1) * opacity),
              );
          const l = (c) =>
            c
              .map((v) => v / 255)
              .map((v) =>
                v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
              )
              .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
          const style = getComputedStyle(el),
            raw = parse(style[property]);
          const ancestor = [];
          for (let node = el; node; node = node.parentElement) {
            const cs = getComputedStyle(node);
            const bg = parse(cs.backgroundColor);
            ancestor.push({ opacity: Number(cs.opacity), bg });
            if (bg.length === 3 && Number(cs.opacity) === 1) break;
          }
          let bg = backdrop ? parse(backdrop) : [255, 255, 255],
            fg = raw;
          if (!backdrop) {
            let opacity = 1;
            for (const item of ancestor.reverse()) {
              bg = over(item.bg, bg);
              opacity *= item.opacity;
            }
            fg = over(raw, bg, opacity);
          }
          const a = l(fg),
            b = l(bg);
          return {
            raw: hex(raw),
            foreground: hex(fg),
            background: hex(bg),
            contrast: +(
              (Math.max(a, b) + 0.05) /
              (Math.min(a, b) + 0.05)
            ).toFixed(2),
          };
        },
        { property, backdrop },
      );
      samples.push({ theme, label, property, min, ...sample });
      console.log(
        theme,
        label,
        sample.foreground,
        sample.background,
        sample.contrast,
      );
      await file("theme", report);
      assert.ok(sample.contrast >= min, theme + " " + label);
      return sample;
    };
    for (theme of ["dark", "light"]) {
      if ((await app.getAttribute("data-theme")) !== theme)
        await btn(
          theme === "dark" ? "切换深色主题" : "切换浅色主题",
          app,
        ).click();
      await select("frame");
      await p.mouse.move(480, 130);
      await tick();
      const hidden = app.locator(".hidden-layer").first();
      await hidden.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await tick();
      await measure("隐藏图层的标题", hidden.locator(".truncate"));
      await measure("隐藏图层的图标", hidden.locator(".layer-main svg"));
      await measure("显示图层", hidden.locator('[aria-label="显示图层"] svg'));
      await btn("编辑填充颜色").click();
      await tick();
      const grade = D.locator(".color-contrast-bar [role=img]").locator("..");
      assert.equal(await grade.count(), 2);
      for (const candidate of ["000000", "FFFFFF"]) {
        const v = fld("颜色值", D);
        await v.fill(candidate);
        await v.press("Enter");
        await tick();
        for (let i = 0; i < 2; i++) {
          const el = grade.nth(i);
          const status = await el
            .locator("[role=img]")
            .getAttribute("aria-label");
          await measure((i ? "AAA" : "AA") + " " + status, el);
        }
      }
      await close();
      await select("frame");
      await btn("预览", app).click();
      const preview = p.locator(".theater-dialog");
      await preview.locator(".preview-header small").waitFor();
      await measure("预览页码", preview.locator(".preview-header small"));
      await preview.getByRole("button", { name: "记录步骤" }).click();
      await tick();
      const status = await measure(
        "流程记录状态",
        preview.locator(".flow-progress strong"),
      );
      assert.equal(status.raw, "#b8ceff");
      await preview.getByRole("button", { name: "取消", exact: true }).click();
      await btn("关闭预览", preview).click();
      await select("vector");
      await key("Shift+2");
      await btn("编辑锚点").click();
      await tick();
      const anchor = app.locator('.vector-surface circle[data-anchor="1"]');
      await anchor.click();
      await tick();
      const handles = app.locator(".vector-surface rect[data-handle]");
      if (!(await handles.count())) {
        await btn("平滑 / 尖角", app).click();
        await tick();
      }
      assert.equal(await handles.count(), 2);
      const color = theme === "dark" ? "#798bf5" : "#2a3ffa";
      for (const [label, el] of [
        ["锚点", anchor],
        ["入手柄", handles.nth(0)],
        ["出手柄", handles.nth(1)],
        ["控制线", handles.nth(0).locator("..").locator("line")],
      ]) {
        const sample = await measure(label, el, "stroke", "rgb(255,255,255)");
        assert.equal(sample.raw, color);
      }
      await close();
      await select("frame");
      await btn("画布评审评论", app).click();
      const tabs = p.locator(".fp-comments-controls .fp-segmented button");
      await tabs.first().waitFor();
      await p.mouse.move(430, 111);
      await p.waitForTimeout(250);
      for (const el of await tabs.all())
        await measure(
          "评论计数 " + (await el.innerText()).replace(/\s+/g, ""),
          el.locator("span"),
        );
      await btn("关闭评论面板", p).click();
      await btn("AI 画布对话", app).click();
      await btn("引用组件、变量、样式、画板或历史需求", p).click();
      await p.waitForTimeout(300);
      const mention = await measure(
        "画布助手引用标签",
        p.locator(".agent-mention-tabs button.active"),
      );
      assert.equal(mention.raw, theme === "dark" ? "#b8ceff" : "#2a3ffa");
      await close();
      await close();
    }
    assert.equal(samples.length, 34);
  },
  1360,
  790,
);

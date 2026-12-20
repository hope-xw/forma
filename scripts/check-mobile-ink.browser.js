async (page) => {
  const { strict: assert } = await import("node:assert");
  const { writeFile } = await import("node:fs/promises");
  const button = (name, within = page) =>
    within.getByRole("button", { name, exact: true });
  const results = [];
  await page.setViewportSize({ width: 1460, height: 1160 });
  await button("资源").click();
  await button("页面").click();
  await page.getByLabel("模板体系").selectOption("液态玻璃");
  const dialog = page.getByRole("dialog", { name: "页面预览" });
  const board = dialog.locator(".asset-preview [data-node-id]").first();
  for (const [name, count] of [
    ["手机 · 锁屏与实时活动", 11],
    ["平板 · 工作空间", 10],
    ["手机 · 内容发现", 3],
  ]) {
    await button("预览页面 " + name).click();
    for (const mode of ["浅色", "深色"]) {
      await button(mode, dialog).click();
      await board.locator("[data-refraction]").last().waitFor();
      await page.mouse.move(2, 2);
      await page.evaluate(() => document.fonts.ready);
      const labels = await board.evaluate((root) => {
        const frame = root.getBoundingClientRect();
        return Array.from(root.querySelectorAll("[data-node-id]"))
          .filter(
            (el) =>
              el.innerText?.trim() &&
              !el.querySelector("[data-node-id]") &&
              el.parentElement
                .closest("[data-node-id]")
                ?.querySelector(
                  ":scope > [data-liquid-glass], :scope > [data-corner-face] > [data-liquid-glass]",
                ),
          )
          .map((el) => {
            el.setAttribute("data-sample-label", "");
            const b = el.getBoundingClientRect();
            return {
              text: el.innerText,
              color: getComputedStyle(el).color,
              rect: [
                b.left - frame.left,
                b.top - frame.top,
                b.right - frame.left,
                b.bottom - frame.top,
              ].map(Math.round),
            };
          });
      });
      assert.equal(labels.length, count, name);
      // Black and white passes identify the glyphs with at least 50% coverage.
      // Hide the ink in a third pass to read the actual filtered pixels beneath
      // it. Background gradients and refraction vary within a single word.
      const shots = [];
      for (const style of ["color:white", "color:black", "visibility:hidden"]) {
        shots.push(
          (
            await board.screenshot({
              scale: "css",
              style:
                "[data-sample-label], [data-sample-label] span {" +
                style +
                " !important}",
            })
          ).toString("base64"),
        );
      }
      const checks = await page.evaluate(
        async ({ labels, shots }) => {
          const c = document.createElement("canvas");
          const ctx = c.getContext("2d", { willReadFrequently: true });
          const [white, black, backdrop] = await Promise.all(
            shots.map(async (src) => {
              const img = new Image();
              img.src = "data:image/png;base64," + src;
              await img.decode();
              c.width = img.width;
              c.height = img.height;
              ctx.drawImage(img, 0, 0);
              return ctx.getImageData(0, 0, c.width, c.height).data;
            }),
          );
          const linear = (channel) => {
            const v = channel / 255;
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          };
          const luma = (rgb, i) =>
            0.2126 * linear(rgb[i]) +
            0.7152 * linear(rgb[i + 1]) +
            0.0722 * linear(rgb[i + 2]);
          return labels.map(
            ({ text, color, rect: [left, top, right, bottom] }) => {
              const foreground = luma(color.match(/\d+/g).map(Number), 0);
              let min = Infinity,
                pixels = 0;
              for (let y = top; y < bottom; y++)
                for (let x = left; x < right; x++) {
                  const i = (y * c.width + x) * 4;
                  if (white[i] - black[i] < 128) continue;
                  const background = luma(backdrop, i);
                  const ratio =
                    (Math.max(foreground, background) + 0.05) /
                    (Math.min(foreground, background) + 0.05);
                  min = Math.min(min, ratio);
                  pixels++;
                }
              return { text, color, pixels, min: Math.floor(min * 100) / 100 };
            },
          );
        },
        { labels, shots },
      );
      for (const label of checks) {
        assert.ok(
          label.pixels > 0 && label.min >= 4.5,
          [name, mode, label.text, label.pixels, label.min].join(" "),
        );
        results.push({ name, mode, ...label });
      }
    }
    await button("关闭页面预览", dialog).click();
  }
  await writeFile(
    "output/playwright/mobile-glass-contrast.json",
    JSON.stringify(results, null, 2) + "\n",
  );
  return {
    labels: results.length,
    minimum: Math.min(...results.map((item) => item.min)),
  };
};

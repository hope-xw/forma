import assert from "node:assert/strict";
import path from "node:path";

const active = "[data-active-screen]";
const layer = (page, id) => page.locator(`${active} [data-design-id="${id}"]`);
const ref = "订单 A-1024";

async function measure(page, theme, width) {
  const orders = layer(page, "Orders");
  await orders.getByText(ref, { exact: true }).waitFor();
  const result = await orders
    .getByText("已付款", { exact: true })
    .evaluate(async (label) => {
      await document.fonts.ready;
      const byId = (id) =>
        document.querySelector(`[data-active-screen] [data-design-id="${id}"]`);
      const board = byId("Orders");
      const range = document.createRange();
      range.selectNodeContents(label);
      const lines = new Set(
        Array.from(range.getClientRects())
          .filter((r) => r.width && r.height)
          .map((r) => Math.round(r.y)),
      );
      // color-mix() serializes differently across engines.
      const ctx = document.createElement("canvas").getContext("2d");
      function hex(color) {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        return (
          "#" +
          Array.from(ctx.getImageData(0, 0, 1, 1).data, (c) =>
            c.toString(16).padStart(2, "0"),
          ).join("")
        );
      }
      return {
        viewport: [innerWidth, innerHeight],
        landscape: matchMedia("(orientation: landscape)").matches,
        dpr: devicePixelRatio,
        boardWidth: board.getBoundingClientRect().width,
        rootSize: getComputedStyle(document.documentElement).fontSize,
        labelSize: getComputedStyle(label).fontSize,
        label: label.textContent,
        lines: lines.size,
        canvas: hex(getComputedStyle(board).backgroundColor),
        state: hex(getComputedStyle(label).color),
        button: hex(getComputedStyle(byId("Open")).backgroundColor),
      };
    });
  assert.equal(result.viewport[0], width);
  assert.equal(result.boardWidth, width);
  assert.equal(result.lines, 1);
  const dark = theme === "dark";
  assert.equal(result.canvas, dark ? "#0b0d14ff" : "#f7f8fcff");
  assert.equal(result.state, dark ? "#7c5cffff" : "#6344f5ff");
  assert.equal(result.button, result.state);
  return result;
}

async function tap(page, id, label, next) {
  const target = layer(page, id);
  assert.equal(await target.innerText(), label);
  // Tap at the rendered centre without Playwright scrolling the button into view.
  const point = await target.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const x = Math.round(rect.x + rect.width / 2);
    const y = Math.round(rect.y + rect.height / 2);
    if (!el.contains(document.elementFromPoint(x, y)))
      throw Error("Hidden or obscured " + el.dataset.designId);
    return { x, y };
  });
  const trace = await page.evaluateHandle(() => {
    const inputs = [],
      screens = [];
    const log = (event) => {
      const id = event.target.closest("[data-design-id]")?.dataset.designId;
      inputs.push([event.type, id, event.isTrusted]);
    };
    const observer = new MutationObserver((mutations) => {
      for (const change of mutations)
        for (const added of change.addedNodes) {
          const screen = added.matches?.("[data-active-screen]")
            ? added
            : added.querySelector?.("[data-active-screen]");
          if (screen) screens.push(screen.dataset.screen);
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    for (const type of ["touchstart", "click"])
      document.addEventListener(type, log, true);
    return () => {
      observer.disconnect();
      for (const type of ["touchstart", "click"])
        document.removeEventListener(type, log, true);
      const focus = document.activeElement.dataset;
      return { inputs, screens, focus: focus.designId ?? focus.screen };
    };
  });
  await page.touchscreen.tap(point.x, point.y);
  await layer(page, next).waitFor();
  const actual = await trace.evaluate(async (finish) => {
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    return finish();
  });
  await trace.dispose();
  assert.deepEqual(actual.inputs, [
    ["touchstart", id, true],
    ["click", id, true],
  ]);
  assert.deepEqual(actual.screens, [next]);
  assert.equal(actual.focus, id === "Back" ? "Open" : next);
  return { ...point, ...actual };
}

export async function checkOrders(
  page,
  { baseURL, theme, landscape, outputDir },
) {
  const portrait = page.viewportSize();
  const sizes = [portrait];
  if (landscape)
    sizes.push({ width: portrait.height, height: portrait.width }, portrait);
  const results = [];
  await page.goto(baseURL + "#screen=Orders");
  for (const [index, size] of sizes.entries()) {
    if (index) await page.setViewportSize(size);
    const initial = await measure(page, theme, size.width);
    assert.equal(initial.landscape, size.width > size.height);
    if (outputDir)
      await page.screenshot({
        path: path.join(outputDir, `orders-${theme}-${index}.png`),
        scale: "css",
      });
    const open = await tap(page, "Open", "查看详情", "Detail");
    assert.equal(await layer(page, "DetailTitle").innerText(), ref + " 详情");
    const back = await tap(page, "Back", "上一步", "Orders");
    assert.deepEqual(await measure(page, theme, size.width), initial);

    // Start a new document on the detail flow, without any prototype history.
    await page.goto(baseURL + "?pilot=" + index + "#screen=Detail");
    assert.equal(await layer(page, "DetailTitle").innerText(), ref + " 详情");
    const home = await tap(page, "Home", "所有订单", "Orders");
    assert.deepEqual(await measure(page, theme, size.width), initial);
    results.push({ ...initial, order: ref, open, back, home });
  }
  return results;
}

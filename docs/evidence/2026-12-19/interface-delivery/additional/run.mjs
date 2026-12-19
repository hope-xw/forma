import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
const dir = path.dirname(fileURLToPath(import.meta.url)),
  origin = process.env.FORMA_URL ?? "http://127.0.0.1:5340";
assert.equal(new URL(origin).hostname, "127.0.0.1");
const source = JSON.parse(
  await readFile(
    path.join(dir, "../../interface-review/special/special.forma.json"),
  ),
);
const browser = await launchQaBrowser("chromium");
const rows = [];
async function run(id) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
    serviceWorkers: "block",
  });
  const save = await observeUiIcons(page.context(), "additional-" + id);
  let blocked = 0;
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (
      u.origin === origin &&
      !u.pathname.startsWith("/api/") &&
      route.request().method() === "GET"
    )
      return route.continue();
    blocked++;
    return route.abort();
  });
  if (id === "image")
    await page.addInitScript(() =>
      localStorage.setItem("forma.image.configured-hint", "1"),
    );
  page.setDefaultTimeout(9000);
  const app = page.locator(".app:visible"),
    b = (name) => page.getByRole("button", { name, exact: true }),
    wait = (ms = 120) => page.waitForTimeout(ms),
    node = app.locator('[data-node-id="' + id + '"]');
  const click = async (name, icon) => {
    const target = b(name);
    if (icon)
      assert.equal(
        await target.locator("svg").first().getAttribute("data-ui-icon"),
        icon,
      );
    await target.click();
    await wait();
  };
  const shot = async (name) => {
    await page.mouse.move(513, 68);
    await wait(180);
    await page.screenshot({
      path: path.join(dir, name + ".png"),
      animations: "disabled",
    });
    return name + ".png";
  };
  const note = async (icon, name, action, observed) => {
    const shotName = await shot(icon);
    rows.push({
      group: "补充入口",
      control: name,
      icon,
      action,
      observed,
      status: "通过",
      shot: shotName,
    });
    console.log(icon, observed);
  };
  try {
    const doc = {
      ...source,
      name: "图标交互练习",
      nodes: source.nodes.filter((n) => ["frame", id].includes(n.id)),
    };
    if (id === "rich-text") {
      const rich = doc.nodes.find((n) => n.id === id);
      rich.parentId = "frame";
      Object.assign(rich.style, { x: 124, y: 125 });
    }
    await page.goto(origin + "/?editor=1");
    await app
      .locator('[data-testid="design-file-input"]')
      .setInputFiles({
        name: "图标交互练习.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      });
    await app.locator('[data-layer-id="' + id + '"] .layer-main').click();
    await page.keyboard.press("Shift+2");
    await wait(450);
    if (id === "vector") {
      await click("编辑锚点");
      const surf = app.locator(".vector-surface"),
        pathD = () => surf.locator("g>path").first().getAttribute("d");
      const anchor = surf.locator(
        '.vector-anchor[data-path="0"][data-anchor="1"]',
      );
      await anchor.click();
      await wait();
      const original = await pathD();
      console.log("before", original);
      assert.match(original, /Z\s*$/i);
      const handles = surf.locator("rect[data-handle]");
      assert.equal(await handles.count(), 0);
      await click("平滑 / 尖角", "SmoothAnchor");
      const smooth = await pathD();
      console.log("after", smooth);
      assert.match(smooth, /C/);
      assert.equal(await handles.count(), 2);
      await note(
        "SmoothAnchor",
        "平滑 / 尖角",
        "进入矢量锚点编辑，选中首条路径的第二个尖角，点击平滑",
        "曲线出现，方向手柄由 0 变为 2，路径仍闭合",
      );
      await click("平滑 / 尖角", "SmoothAnchor");
      const sharp = await pathD();
      console.log("sharp", sharp, await handles.count());
      await shot("sharp");
      const extent = () =>
        surf
          .locator("g>g>line")
          .evaluateAll((items) =>
            items.map((el) =>
              Math.hypot(
                el.x2.baseVal.value - el.x1.baseVal.value,
                el.y2.baseVal.value - el.y1.baseVal.value,
              ),
            ),
          );
      const contracted = await extent();
      console.log("length", contracted);
      assert.ok(contracted.every((n) => n === 0));
      await click("平滑 / 尖角", "SmoothAnchor");
      const third = await pathD();
      const expanded = await extent();
      console.log("third", third, expanded);
      await shot("repeat");
      const repeats = expanded.length === 2 && expanded.every((n) => n > 0);
      rows.at(-1).observed +=
        "。第二次点击控制柄收回。第三次点击，两个方向手柄长度为 " +
        JSON.stringify(expanded) +
        "，" +
        (repeats ? "恢复平滑" : "未恢复平滑");
      assert.ok(repeats);
      await click("撤销");
      if (!(await surf.isVisible())) await click("编辑锚点");
      if (!(await anchor.getAttribute("data-selected"))) await anchor.click();
      await wait();
      const undo = await pathD();
      console.log("undo", undo, await extent());
      assert.equal(undo, sharp);
      assert.equal((await extent()).length, 0);
      await click("重做");
      if (!(await surf.isVisible())) await click("编辑锚点");
      if (!(await anchor.getAttribute("data-selected"))) await anchor.click();
      await wait();
      assert.equal(await pathD(), third);
      assert.deepEqual(await extent(), expanded);
      rows.at(-1).observed +=
        "。撤销恢复尖角，无可拖动手柄。重做恢复曲线和两侧手柄";
      await click("闭合 / 断开", "LinkEndpoints");
      const open = await pathD();
      console.log("opened", open);
      assert.doesNotMatch(open, /Z\s*$/i);
      await note(
        "LinkEndpoints",
        "闭合 / 断开",
        "相同锚点保持选中，点击闭合 / 断开",
        "首条路径末尾的闭合命令 Z 消失",
      );
      await click("闭合 / 断开", "LinkEndpoints");
      assert.match(await pathD(), /Z\s*$/i);
      rows.at(-1).observed += "，再次点击恢复闭合";
    } else if (id === "rich-text") {
      const spans = () =>
        node
          .locator(":scope > span > span")
          .evaluateAll((els) =>
            els.map((e) => [
              e.textContent,
              getComputedStyle(e).fontWeight,
              getComputedStyle(e).color,
            ]),
          );
      const before = await spans();
      console.log("spans before", before);
      assert.equal(before.length, 2);
      assert.equal(before[1][1], "700");
      await node.dblclick();
      const editor = page.getByRole("textbox", {
        name: "画布文本编辑",
        exact: true,
      });
      await editor.press("ControlOrMeta+a");
      await wait();
      await shot("rich-before");
      await click("清除局部格式", "RemoveFormatting");
      await click("提交文字");
      await editor.waitFor({ state: "hidden" });
      const after = await spans();
      console.log("spans after", after);
      assert.equal(await node.innerText(), "套餐 ¥99");
      assert.ok(after.length < 2);
      await note(
        "RemoveFormatting",
        "清除局部格式",
        "双击画布文字，全选，点击清除局部格式并提交",
        "价格的独立粗体与颜色移除，文字保留「套餐 ¥99」",
      );
      await click("撤销");
      assert.deepEqual(await spans(), before);
      rows.at(-1).observed += "，撤销后恢复原两段、字重和颜色";
    } else {
      const prompt = app.getByLabel("AI 生图或换背景提示词", { exact: true });
      const studio = app.locator(".wave-image-studio");
      await prompt.fill("   ");
      const start = blocked;
      await click("换背景", "Replace");
      await studio.getByRole("status").scrollIntoViewIfNeeded();
      const info = await studio.getByRole("status").innerText();
      assert.ok(info.includes("请输入期望的新背景描述"));
      assert.equal(
        await prompt.evaluate((el) => document.activeElement === el),
        true,
      );
      assert.equal(blocked, start);
      await note(
        "Replace",
        "换背景",
        "独立上下文仅设本地已配置提示位，选中带图片的矩形，输入空白后点击换背景",
        info + "。焦点返回描述框，点击未发出服务请求",
      );
    }
  } catch (e) {
    await shot(id + "-failure");
    throw e;
  } finally {
    save();
    await page.close();
  }
}
try {
  for (const id of ["vector", "image", "rich-text"]) await run(id);
  assert.equal(rows.length, 4);
  await writeFile(
    path.join(dir, "cases.json"),
    JSON.stringify(
      rows.sort((a, b) => a.icon.localeCompare(b.icon)),
      null,
      2,
    ) + "\n",
  );
  console.log(
    "recorded",
    rows.length,
    "issues",
    rows.filter((x) => x.status === "问题").length,
    browser.version(),
  );
} finally {
  await browser.close();
}

import { build } from "esbuild";
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import { observeUiIcons } from "../../../../scripts/observe-ui-icons.mjs";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const dir = fileURLToPath(new URL("./", import.meta.url)),
  base = process.env.FORMA_URL || "http://127.0.0.1:5346/";
const b = await launchQaBrowser("chromium");
const cases = [];
async function test(name, run, fixture = false) {
  const p = await b.newPage({
    viewport: { width: 1440, height: 960 },
    colorScheme: "light",
  });
  p.setDefaultTimeout(4000);
  const save = await observeUiIcons(p.context(), "commands-" + name);
  const icon = (k) =>
    p
      .locator("button:visible")
      .filter({ has: p.locator('svg[data-ui-icon="' + k + '"]') })
      .first();
  const btn = (k) => p.getByRole("button", { name: k, exact: true }).first();
  const wait = () => p.waitForTimeout(220);
  const press = async (target) => {
    await target.scrollIntoViewIfNeeded();
    await wait();
    await target.click();
    await wait();
  };
  const action = { name, fixture };
  try {
    await p.route("**/*", (r) => {
      const url = new URL(r.request().url());
      return url.origin === new URL(base).origin &&
        !url.pathname.startsWith("/api/")
        ? r.continue()
        : r.abort();
    });
    if (!fixture)
      await p.goto(new URL(name === "home" ? "/" : "/?editor=1", base).href);
    if (!fixture) await p.waitForTimeout(850);
    await run({ p, icon, btn, wait, press, action });
    action.passed = true;
  } catch (err) {
    action.error = err.message.split("\n")[0];
    console.log(name, err.message.slice(0, 200));
  } finally {
    cases.push(action);
    await p.close();
    save();
  }
}
try {
  await test("home", async ({ p, icon, press, action }) => {
    await press(icon("Layers2"));
    await p.getByRole("dialog").first().waitFor();
    action.opened = await p
      .getByRole("dialog")
      .first()
      .getAttribute("aria-label");
    await p.keyboard.press("Escape");
  });
  await test("composer", async ({ p, icon, btn, press, action }) => {
    await press(btn("AI 设计助手"));
    for (const glyph of ["Network", "Globe"]) {
      const t = icon(glyph),
        initial = await t.getAttribute("aria-pressed");
      await press(t);
      if (
        glyph === "Globe" &&
        (await t.getAttribute("aria-pressed")) === "false"
      ) {
        const notice = p.locator(".harness-search-note").last();
        await notice.waitFor();
        action.Globe = await notice.innerText();
        continue;
      }
      assert.notEqual(await t.getAttribute("aria-pressed"), initial);
      await press(t);
      assert.equal(await t.getAttribute("aria-pressed"), initial);
      action[glyph] = "切换后恢复";
    }
    await press(btn("引用组件、变量、样式、画板或历史需求"));
    const picker = p.getByRole("dialog", { name: "引用设计元素" });
    await press(picker.getByRole("tab", { name: "画板" }));
    await press(picker.getByRole("option").first());
    const chip = p.getByRole("button", { name: /^移除引用 / }).first();
    action.removed = await chip.getAttribute("aria-label");
    await press(chip);
    assert.equal(await chip.count(), 0);
  });
  await test("styles", async ({ p, icon, btn, press, action }) => {
    await press(btn("变量与样式"));
    await press(btn("样式"));
    const selector = p.getByLabel("新建样式类型", { exact: true });
    for (const kind of ["paint", "effect"]) {
      await selector.selectOption(kind);
      await press(btn("新建样式"));
    }
    for (const glyph of ["Paintbrush", "EffectStyle"]) {
      const t = p
        .locator(".ds-dialog button.collection-item")
        .filter({ has: p.locator("svg[data-ui-icon=" + glyph + "]") })
        .first();
      await press(t);
      assert.ok((await t.getAttribute("class")).includes("active"));
      action[glyph] = await t.innerText();
    }
    await press(btn("关闭变量与样式"));
  });
  await test("ratio", async ({ p, icon, press, action }) => {
    await p
      .locator("[data-testid=design-file-input]")
      .setInputFiles(dir + "../inspector/inspector.forma.json");
    await press(p.locator("[data-layer-id=frame] .layer-main").first());
    await press(icon("Unlink2"));
    await press(icon("Link2"));
    assert.equal(await icon("Unlink2").getAttribute("aria-pressed"), "false");
    action.ratio = "锁定后解除";
  });
  await test("assets", async ({ p, icon, btn, press, action }) => {
    await press(btn("资源"));
    const basic = p.locator("details.basic-assets").first();
    if (!(await basic.evaluate((el) => el.open)))
      await press(basic.locator("summary"));
    await press(basic.getByRole("button", { name: "按钮", exact: true }));
    action.shape = await p.locator(".design-node.selected").count();
    if (!(await icon("Bot").isVisible())) await press(btn("资源"));

    const t = icon("Bot");
    await press(t);
    action.control = await t.getAttribute("aria-label");
    action.after =
      (await p.locator("[role=dialog]:visible").count()) ||
      (await p
        .locator(".app:visible .left-panel")
        .innerText()
        .then((t) => t.slice(0, 60)));
  });
  // The transient server event is supplied locally. Render the real component and
  // exercise each focus action without waiting for a network model.
  await test(
    "progress",
    async ({ p, press, action }) => {
      const { outputFiles } = await build({
        stdin: {
          contents: `
 import React from "react"; import {createRoot} from "react-dom/client";
 import {DesignPlanBar} from "./src/editor/agent/DesignPlanBar";
 const screens=["pending","in_progress","qa_failed","done","review"].map((status,i)=>({status,key:String(i),artboardId:"a"+i,title:"页面 "+i}));
 createRoot(document.getElementById("root")).render(<DesignPlanBar plan={{screens}} onFocusNode={id=>document.querySelector('output').textContent=id}/>);
 `,
          loader: "tsx",
          resolveDir: process.cwd(),
        },
        bundle: true,
        write: false,
        jsx: "automatic",
        define: { "process.env.NODE_ENV": '"production"' },
      });
      await p.route("**/progress-fixture", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: '<main id="root"></main><output></output>',
        }),
      );
      await p.goto(base + "progress-fixture");
      await p.addScriptTag({ content: outputFiles[0].text });
      const buttons = p.getByRole("button");
      await buttons.first().waitFor();
      action.states = [];
      for (const [i, t] of (await buttons.all()).entries()) {
        await press(t);
        assert.equal(await p.locator("output").textContent(), "a" + i);
        action.states.push(await t.getAttribute("aria-label"));
      }
      assert.equal(action.states.length, 5);
    },
    true,
  );
} finally {
  await b.close();
  writeFileSync(
    (process.env.OUTPUT_DIR || dir) + "commands.json",
    JSON.stringify(cases, null, 2) + "\n",
  );
  console.log(cases);
}

import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const out = fileURLToPath(new URL("./", import.meta.url));
const base = pathToFileURL(out + "index.html").href;
const report = {};
for (const engine of process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["chromium"]) {
  const b = await launchQaBrowser(engine);
  try {
    const errors = [];
    const p = await b.newPage({ viewport: { width: 1344, height: 890 } });
    const r = (report[engine] = { version: b.version(), errors, checks: [] });
    p.setDefaultTimeout(3500);
    p.on("pageerror", (er) => errors.push(er.message));
    p.on("console", (er) => {
      if (er.type() === "error") errors.push(er.text().slice(0, 130));
    });
    await p.goto(base);
    const L = (s) => p.locator(s),
      click = (s) => L(s).first().click(),
      test = (k, v = true) => {
        assert.ok(v, k);
        r.checks.push(k);
      };
    const go = (tab) => click('nav a[href="#' + tab + '"]');
    const snap = async (name, s) => {
      if (engine === "chromium")
        await (s ? L(s) : p).screenshot({
          path: out + name + ".png",
          animations: "disabled",
        });
    };
    await L(".option").first().waitFor();
    await p.evaluate(
      async () =>
        await Promise.all([...document.images].map((x) => x.decode())),
    );
    await snap("preview");
    await snap("comparisons", "#studies");
    for (const v of ["line", "color", "mix"])
      await click("[data-mode=" + v + "]");
    await click("[data-op=rotate]");
    test("模式和旋转", (await L("[data-field=angle]").inputValue()) === "90");
    await click("[data-op=layout-grid]");
    await L("[data-field=cols]").waitFor();
    await click("[data-op=layout-free]");
    await click("[data-op=ratio]");
    const set = async (key, val) => {
      let t = L("[data-field=" + key + "]");
      await t.fill(String(val));
      await t.press("Enter");
    };
    await set("w", 786);
    test("等比尺寸", (await L("[data-field=h]").inputValue()) === "1704");
    await click("[data-section=range] summary");
    await set("maxW", 600);
    test("宽度限制", (await L(".limit").textContent()).includes("600"));
    await click("[data-op=corners]");
    await set("r1", 12);
    await click("[data-op=corners]");
    test("收起多值", (await L("[data-field=r]").inputValue()) === "多值");
    await click("[data-op=corners]");
    test("还原四角", (await L("[data-field=r1]").inputValue()) === "12");
    await click("[data-op=swatch]");
    await click('[data-var="0"]');
    test("绑定变量", await L(".bound").isVisible());
    await click(".bound");
    await click('[data-var="2"]');
    await set("hex", "JG4");
    test("无效 HEX", await L(".mistake").isVisible());
    await L("[data-field=hex]").press("Escape");
    await click("[data-op=locked]");
    test("锁定", await L("[data-field=w]").isDisabled());
    await click("[data-op=locked]");
    await click("#reset");
    await click("[data-key=proto]");
    await click("[data-op=action-0]");
    test("确认前不添加", await L("#confirm").isDisabled());
    await p.keyboard.press("Escape");
    test("取消新增", (await L(".mockpop").count()) === 0);
    await click("[data-op=action-0]");
    await L("#actionType").selectOption({ label: "打开浮层" });
    await L("#actionTarget").selectOption({ label: "购物车" });
    await snap("branch", ".stage");
    await click("#confirm");
    test(
      "确认新增",
      (await L("#mock").innerText()).includes("打开浮层 · 购物车"),
    );
    await click("[data-op=remove-0-0]");
    await click("[data-op=action-1]");
    await L("#actionType").selectOption({ label: "返回" });
    await click("#confirm");
    await click("[data-field=online]");
    await click("#keepBranch");
    test("保护备用分支", await L("[data-op=remove-1-0]").isVisible());
    await click("[data-field=online]");
    await click("#moveBranch");
    test("迁移已有动作", await L("[data-op=remove-0-0]").isVisible());
    test("切换联网", (await L("[data-op=action-1]").count()) === 0);
    await click("[data-key=slider]");
    await set("current", 120);
    test("范围校验", await L(".mistake").isVisible());
    await snap("slider", ".stage");
    await L("[data-field=current]").press("Escape");
    test("恢复草稿", (await L("[data-field=current]").inputValue()) === "5");
    await click("[data-key=instance]");
    await set("copy", "文字覆盖");
    await click("[data-op=resetText]");
    test(
      "重置文案",
      (await L("[data-field=copy]").inputValue()) === "输入你的文字",
    );
    await click("[data-key=frame]");
    for (const n of [12, 16, 20, 24])
      await click('#sizes button[data-key="' + n + '"]');
    test("对比数量", (await L(".comp").count()) === 36);
    await click(".comp[data-id=radius]");
    test("图标导出", (await L("#inside a[download]").count()) > 0);
    await click("#close");
    await click("#contextSwitch [data-key=before]");
    await click("#sceneShot");
    test("对照图放大", await L("#inside img").isVisible());
    await p.keyboard.press("Escape");
    await go("icons");
    test("图录项目", (await L(".item").count()) === 253);
    await L("#find").fill("独立内边距");
    await click(".item");
    test("源码引用", (await L(".ref").count()) > 0);
    await click("#close");
    await L("#find").fill("");
    await L("#policy").selectOption({ label: "仅登记" });
    test("未显示表项", (await L(".item").count()) === 2);
    await L("#policy").selectOption({ index: 0 });
    await go("actions");
    test("深入记录", (await L("tbody tr").count()) === 1212);
    await L("#result").selectOption({ label: "问题" });
    test("问题观测", (await L("tbody tr").count()) === 86);
    await click("tbody button");
    await L("#inside img").evaluate((e) => e.decode());
    await click("#close");
    await click("#tables [data-key=actions]");
    test("入口索引", (await L("tbody tr").count()) === 366);
    await go("panels");
    await click(".auditList summary");
    await click("[data-step]");
    test("选区操作回溯", await L("#zoom").isVisible());
    await click("#close");
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") await click("#theme");
      let n = await p.evaluate(async () => {
        let n = 0;
        for (const b of document.querySelectorAll("#choices button")) {
          b.click();
          for (const i of document.querySelectorAll(".boards img")) {
            await i.decode();
            if (i.naturalWidth > 0) n++;
          }
        }
        return n;
      });
      test("原图载入 " + theme, n === 104);
    }
    await go("proposal");
    await snap("night", ".stage");
    for (const width of [1440, 1100, 1024, 768, 390, 360]) {
      await p.setViewportSize({ width, height: 680 });
      for (const tab of ["icons", "panels", "actions", "proposal"]) {
        await go(tab);
        let excess = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        test("宽度 " + width + " " + tab, excess <= 1);
      }
      for (const k of ["frame", "instance", "slider", "proto"]) {
        await click("#scenes [data-key=" + k + "]");
        let excess = await L("#mock").evaluate(
          (el) => el.scrollWidth - el.clientWidth,
        );
        test("256 栏 " + width + " " + k, excess <= 1);
      }
    }
    test("脚本及资源无报错", !errors.length);
    console.log(engine, r.version, r.checks.length);
  } catch (e) {
    console.log(report[engine]?.errors.slice(0, 3));
    throw e;
  } finally {
    await b.close();
  }
}
writeFileSync(
  out + "verification.json",
  JSON.stringify(report, null, 2) + "\n",
);

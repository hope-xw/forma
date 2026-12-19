import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
import { strict as assert } from "node:assert";
import { fileURLToPath } from "node:url";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
const root = fileURLToPath(new URL(".", import.meta.url));
const origin = new URL(process.env.FORMA_URL || "http://127.0.0.1:5346/");
if (!["localhost", "127.0.0.1"].includes(origin.hostname))
  throw Error("Local editor required");
const b = await launchQaBrowser("chromium");
async function run(name, operation, home = false) {
  if (process.env.NAV_CASES && !process.env.NAV_CASES.split(",").includes(name))
    return;
  const p = await b.newPage({
    viewport: { width: 1360, height: 820 },
    serviceWorkers: "block",
    acceptDownloads: true,
  });
  const save = await observeUiIcons(p.context(), "navigation-" + name);
  const errors = [],
    observations = [];
  let blocked = 0;
  await p.route("**/*", (request) => {
    const url = new URL(request.request().url());
    if (url.origin !== origin.origin || /^\/api(?:\/|$)/.test(url.pathname)) {
      blocked++;
      return request.abort();
    }
    return request.continue();
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(5000);
  const app = p.locator(".app:visible"),
    panel = app.locator(".right-panel");
  const btn = (name, scope = p) =>
    scope.getByRole("button", { name, exact: true });
  const input = (name, scope = p) => scope.getByLabel(name, { exact: true });
  const icon = (key, scope = p) =>
    scope.locator('svg[data-ui-icon="' + key + '"]:visible').first();
  const show = async (name, target = p) => {
    await p.waitForTimeout(190);
    await target.screenshot({
      path: join(root, name + ".png"),
      animations: "disabled",
    });
  };
  const row = (key, kind, action, observed) => {
    observations.push({ key, kind, action, observed });
    console.log(name, key, observed);
  };
  const click = async (key, scope = p) => {
    const target = icon(key, scope).locator(
      "xpath=ancestor::*[self::summary or self::button][1]",
    );
    await target.scrollIntoViewIfNeeded();
    await p.waitForTimeout(180);
    await target.click();
  };
  const display = async (key, scope = p) => {
    const node = icon(key, scope);
    await node.scrollIntoViewIfNeeded();
    await p.waitForTimeout(180);
    assert.equal(
      await node.evaluate(
        (el) => el.closest("summary,button,a,[role=button]") === null,
      ),
      true,
    );
  };
  try {
    await p.goto(new URL(home ? "/" : "?editor=1", origin).href);
    await (
      home
        ? p.locator(".workspace-home:visible")
        : app.locator(".editor-canvas")
    ).waitFor({ timeout: 18000 });
    await operation({
      p,
      app,
      panel,
      btn,
      input,
      icon,
      show,
      row,
      click,
      display,
    });
    await p.waitForTimeout(225);
    assert.deepEqual(errors, []);
  } catch (e) {
    errors.push(String(e.stack));
    console.log(name, errors);
    await show(name + "-error").catch(() => {});
    process.exitCode = 1;
  } finally {
    save();
    await writeFile(
      join(root, name + ".json"),
      JSON.stringify(
        { name, browser: b.version(), observations, blocked, errors },
        null,
        2,
      ) + "\n",
    );
    await p.close();
  }
}
try {
  await run(
    "home",
    async ({ p, btn, input, click, display, show, row }) => {
      await click("Files");
      await display("AppWindow");
      await show("empty");
      row("Files", "按钮", "打开全部文件", "仅隔离工作台，显示空文件列表");
      row(
        "AppWindow",
        "展示",
        "检查全部文件空状态",
        "图示旁为无已保存文件提示",
      );
      await btn("新建项目").click();
      await input("项目名称").fill("临时导航");
      await btn("创建项目").click();
      await btn("临时导航").waitFor();
      await click("Files");
      await click("Folder");
      assert.equal(await btn("临时导航").getAttribute("aria-current"), "page");
      await show("project");
      row(
        "Folder",
        "按钮",
        "点击新建项目后切回全部文件，再点击项目",
        "当前项目为临时导航",
      );
    },
    true,
  );
  await run(
    "desktop",
    async ({ p, panel, click, row, input, btn, show }) => {
      await click("Monitor");
      await btn("选择图层 Desktop 1440×900").click();
      const values = await Promise.all(
        ["宽度", "高度"].map((name) => input(name, panel).inputValue()),
      );
      assert.deepEqual(values, ["1440", "900"]);
      row("Monitor", "按钮", "新建桌面端设计", values);
      await p.keyboard.press("Escape");
      await btn("添加画板").click();
      await btn("预览").click();
      const previous = btn("上一画面");
      await previous.waitFor();
      const counter = previous.locator("..").locator("small");
      if ((await counter.innerText()).startsWith("1"))
        await btn("下一画面").click();
      await click("ChevronLeft");
      await show("previous");
      assert.match(await counter.innerText(), /1\s*\/\s*2/);
      row(
        "ChevronLeft",
        "按钮",
        "两画板预览回到上一画面",
        await counter.innerText(),
      );
    },
    true,
  );
  await run(
    "blank",
    async ({ p, app, click, row, btn }) => {
      await click("SquareDashed");
      await app.locator(".editor-canvas").waitFor();
      assert.equal(
        await app.locator(".canvas-stage [data-node-id]").count(),
        0,
      );
      row("SquareDashed", "按钮", "新建空白画布", "空画布，无图层");
      await click("Monitor", app.locator(".canvas-welcome-overlay"));
      await btn("选择图层 Desktop 1440×900").waitFor();
      row(
        "Monitor",
        "按钮",
        "空画布快速开始中选择桌面端画板",
        "生成 Desktop 1440×900",
      );
    },
    true,
  );
  await run(
    "presets",
    async ({ p, app, panel, btn, input, click, row, show }) => {
      for (const [key, label, expected] of [
        ["Tablet", "iPad 横屏", ["1024", "768"]],
        ["Monitor", "Desktop 1440×1024", ["1440", "1024"]],
        ["Presentation", "16:9 宽屏", ["1920", "1080"]],
        ["Watch", "Apple Watch Ultra", ["205", "251"]],
        ["Share2", "分享卡片 OG", ["1200", "630"]],
      ]) {
        await p.keyboard.press("Escape");
        await btn("绘制画板 F").click();
        const details = panel
          .locator(".preset-category")
          .filter({ has: p.locator('svg[data-ui-icon="' + key + '"]') });
        await click(key, details);
        const button = details
          .locator(".preset-row-btn")
          .filter({ hasText: label });
        await button.waitFor();
        if (key === "Watch") await show("watch", panel);
        await button.click();
        const values = await Promise.all(
          ["宽度", "高度"].map((name) => input(name, panel).inputValue()),
        );
        assert.deepEqual(values, expected);
        row(key, "可展开标题", "展开画板预设并插入 " + label, values);
        await btn("撤销").click();
      }
    },
    false,
  );
  await run(
    "scale",
    async ({ p, app, panel, btn, input, row, show, display }) => {
      await app.locator(".frame-label").first().click();
      await btn("移动与缩放工具").click();
      await app.getByRole("menuitemradio", { name: /比例缩放/ }).click();
      await display("Maximize2", panel);
      const factor = input("缩放倍率", panel);
      await factor.fill("0.5");
      await show("scale", panel);
      await factor.press("Enter");
      await btn("退出缩放模式").click();
      await btn("撤销").click();
      row(
        "Maximize2",
        "展示",
        "比例缩放标题，设置 0.5 倍后退出并撤销",
        "标题本身不可点击，倍率可提交",
      );
    },
  );
  await run("library", async ({ p, app, btn, show, display, input, row }) => {
    await app.locator(".frame-label").first().click();
    await btn("资源").click();
    await btn("保存选区").click();
    await p.waitForTimeout(200);
    await btn("组件库管理").click();
    const lib = p.getByRole("dialog", { name: "组件库管理" });
    await lib.getByRole("tab", { name: "本文件与自定义" }).click();
    await display("FileInput", lib);
    await display("Archive", lib);
    await show("library", lib);
    const choose = p.waitForEvent("filechooser");
    await btn("从 JSON 导入组件库", lib).click();
    await (await choose).setFiles([]);
    row(
      "FileInput",
      "展示",
      "检查导入 JSON 卡片及卡内选择按钮",
      "图示未绑定动作，按钮唤起文件选择并取消",
    );
    await input("打包组件库名称", lib).fill("临时导航样例");
    await btn("打包并保存", lib).click();
    await p
      .getByText(/已打包「临时导航样例」/)
      .first()
      .waitFor();
    await show("pack", lib);
    row(
      "Archive",
      "展示",
      "检查打包卡片及卡内保存按钮",
      "打包当前临时主组件并在隔离存储中保存",
    );
  });
  await run("session", async ({ p, app, btn, click, row, show }) => {
    await btn("AI 设计助手").click();
    const compact = btn("整理并压缩当前对话上下文");
    await compact.waitFor();
    assert.equal(await compact.isDisabled(), true);
    await btn("切换对话会话").click();
    await btn("新建对话").click();
    await p.waitForTimeout(340);
    // Populate only the session that was just created in this browser's fresh, disposable context.
    const saved = await p.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("forma-agent-sessions-v1", 1);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      const rows = await new Promise((resolve, reject) => {
        const r = db.transaction("sessions").objectStore("sessions").getAll();
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      if (rows.length !== 1 || rows[0].turns.length !== 0)
        throw Error("Expected a single new empty session");
      const session = {
        ...rows[0],
        turns: Array.from({ length: 14 }, (_, i) => ({
          id: "fixture-" + i,
          role: i % 2 ? "assistant" : "user",
          text: "临时练习第 " + (i + 1) + " 条",
          createdAt: new Date().toISOString(),
        })),
      };
      await new Promise((resolve, reject) => {
        const tx = db.transaction("sessions", "readwrite");
        tx.objectStore("sessions").put(session);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
      return session.turns.length;
    });
    await p.reload();
    await app.locator(".editor-canvas").waitFor({ timeout: 12000 });
    if (!(await compact.isVisible())) await btn("AI 设计助手").click();
    await click("Minimize2", app.locator(".left-panel"));
    await p.waitForFunction(async () => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open("forma-agent-sessions-v1", 1);
        r.onsuccess = () => resolve(r.result);
      });
      const [session] = await new Promise((resolve) => {
        const r = db.transaction("sessions").objectStore("sessions").getAll();
        r.onsuccess = () => resolve(r.result);
      });
      db.close();
      return !!session.compactedThroughId;
    });
    const left = app.locator(".left-panel");
    await left.getByText("生成过程", { exact: true }).last().click();
    await left.getByText("已整理上下文", { exact: true }).last().waitFor();
    await show("compact", left);
    row(
      "Minimize2",
      "按钮",
      "空会话禁用，加入 " + saved + " 条本地合成消息后点击整理上下文",
      "已保存摘要进度，生成过程显示已整理上下文，未接入模型",
    );
  });
} finally {
  await b.close();
}

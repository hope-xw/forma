// npm run dev -- --port 5343 --strictPort
import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { fileURLToPath } from "node:url";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { unzipSync } from "fflate";
import { build } from "esbuild";
import assert from "node:assert/strict";
import original from "../../interface-review/prototype/fixture.mjs";
const root = fileURLToPath(new URL(".", import.meta.url));
const origin = process.env.FORMA_URL || "http://127.0.0.1:5343/";
assert.equal(new URL(origin).hostname, "127.0.0.1");
const browser = await launchQaBrowser("chromium");
const results = [];
const sample = structuredClone(original);
sample.nodes = sample.nodes.filter(
  (n) => !["Limit", "Dangling"].includes(n.id),
);
sample.pages[1].nodes[0].name = "完成页";
sample.pages[1].nodes[0].interactions = [
  {
    condition: { variable: "ready", operator: "equals", value: true },
    actions: [{ kind: "set", variable: "tag", value: "已完成" }],
    otherwise: [{ kind: "toggle", variable: "stock" }],
  },
];
const errors = [];
async function run(group, cb, short = false, fixture = sample) {
  if (process.argv.length > 2 && !process.argv.includes(group)) return;
  const p = await browser.newPage({
    viewport: { width: 1440, height: short ? 620 : 912 },
    deviceScaleFactor: 1,
  });
  const saveTrace = await observeUiIcons(p.context(), "prototype-" + group);
  await p.routeWebSocket("**/*", () => {});
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === new URL(origin).origin
      ? r.continue()
      : r.abort(),
  );
  p.on("pageerror", (err) => errors.push(err.message));
  p.setDefaultTimeout(12000);
  await p.addInitScript((short) => {
    localStorage.setItem("forma.ui-theme", short ? "dark" : "light");
    localStorage.setItem("forma.editor.panel.right", short ? "256" : "292");
  }, short);
  const panel = p.locator(".app:visible .right-panel");
  const b = (name, scope = p) =>
    scope.getByRole("button", { name, exact: true });
  const f = (name, scope = p) => scope.getByLabel(name, { exact: true });
  const pick = async (name) => await b("选择图层 " + name).click();
  const tick = () =>
    p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const snap = async (id, scope = panel) => {
    await p.mouse.move(700, 100);
    await tick();
    const file = id + ".png";
    await scope.screenshot({
      path:
        (group === "design-system" ? root + "../design-system/" : root) + file,
    });
    return file;
  };
  const record = (action, observed, shot) => {
    const row = { group, action, observed, ...(shot && { shot }) };
    results.push(row);
    console.log(action, observed);
  };
  const select = async (name, value, scope = panel) => {
    await f(name, scope).selectOption(value);
    await tick();
  };
  const edit = async (name, value, key = "Enter", scope = panel) => {
    const t = f(name, scope);
    await t.fill(String(value));
    await t.press(key);
    await tick();
    return t.inputValue();
  };
  const save = async () => {
    await p.getByTitle(/^已保存到(此浏览器|本机)$/).waitFor();
    await p.reload();
    await pick("iPhone 16");
    await b("原型").click();
  };
  try {
    await p.goto(new URL("?editor=1", origin).href);
    await p
      .locator('[data-testid="design-file-input"]')
      .setInputFiles({
        name: "购物流程练习.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(fixture)),
      });
    await pick("iPhone 16");
    await b("原型").click();
    await f("流程名称").waitFor();
    await cb({ panel, b, f, pick, tick, snap, record, select, edit, p, save });
    assert.deepEqual(errors, []);
  } catch (e) {
    await p.screenshot({
      path: "output/interface-delivery/prototype/" + group + "-error.png",
    });
    throw e;
  } finally {
    saveTrace();
    await p.close();
  }
}
try {
  await run(
    "references",
    async ({
      panel,
      b,
      f,
      pick,
      tick,
      snap,
      record,
      select,
      edit,
      p,
      save,
    }) => {
      const dialog = p.getByRole("dialog", { name: "变量与样式" }),
        db = (n) => b(n, dialog),
        alert = dialog.locator(".ds-error");
      await select("条件变量", "ready");
      await b("管理原型变量").click();
      for (const [name, what] of [
        ["状态/已登录", "交互 2 的条件"],
        ["文案/标题", "交互 2 / 动作 1"],
        ["状态/有货", "交互 2 / 备用动作 1"],
        ["", "4 处引用"],
      ]) {
        const button = name ? "删除变量 " + name : "删除集合";
        await db(button).click();
        await alert.waitFor();
        const msg = await alert.innerText();
        assert.ok(msg.includes(what), msg);
        assert.ok(msg.includes("第二页 / 完成页"), msg);
        assert.equal(
          await dialog.locator(".variable-table tbody tr").count(),
          8,
        );
        record(
          button,
          msg,
          name === "状态/已登录"
            ? await snap("01-protected", dialog)
            : undefined,
        );
        await db("清除设计系统错误").click();
      }
      await f("变量名称 数量/库存", dialog).click();
      await dialog
        .locator(".scope-list label")
        .filter({ hasText: "不透明度" })
        .first()
        .click();
      await alert.waitFor();
      assert.match(await alert.innerText(), /不透明度需要 0 到 1/);
      record(
        "不透明度作用域",
        await alert.innerText(),
        await snap("02-scope", dialog),
      );
      await db("清除设计系统错误").click();
      await db("关闭变量详情").click();
      assert.equal(await edit("数量/库存 默认", "", "Enter", dialog), "3");
      record("清空库存", "保留原值 3");
      await db("删除变量 数量/库存").click();
      await tick();
      assert.equal(await dialog.locator(".variable-table tbody tr").count(), 7);
      await db("撤销设计系统修改").click();
      await tick();
      assert.equal(await f("数量/库存 默认", dialog).inputValue(), "3");
      await db("关闭变量与样式").click();
      await save();
      assert.equal(await f("条件变量").inputValue(), "ready");
      await panel.locator(".prototype-flows summary").click();
      await b("完成订单 第二页").click();
      await f("交互 2 条件变量").waitFor();
      assert.equal(await f("交互 2 条件变量").inputValue(), "ready");
      assert.deepEqual(
        await f("交互 2 目标变量").evaluateAll((es) => es.map((e) => e.value)),
        ["tag", "stock"],
      );
      record(
        "删除闲置变量、撤销、保存后重开并跳到第二页",
        "恢复原值。两页条件、第二页动作与备用动作完整",
        await snap("03-reopened"),
      );
    },
  );
  await run(
    "draft",
    async ({
      panel,
      b,
      f,
      pick,
      tick,
      snap,
      record,
      select,
      edit,
      p,
      save,
    }) => {
      const flow = panel.locator(".prototype-flows summary");
      await flow.focus();
      await p.keyboard.press("Space");
      await tick();
      assert.ok(await flow.evaluate((e) => e.parentElement.open));
      await b("商品详情").click();
      await tick();
      assert.ok(await flow.evaluate((e) => e.parentElement.open));
      assert.equal(
        await b("商品详情").getAttribute("aria-current"),
        "location",
      );
      record(
        "空格展开、定位画板",
        "保留列表并标出当前起点",
        await snap("04-flow"),
      );
      await flow.press("Enter");
      await pick("Actions");
      await b("添加动作").click();
      await select("新动作类型", "navigate");
      assert.equal(await f("动作类型").count(), 0);
      assert.ok(await b("确认添加").isDisabled());
      record(
        "新动作尚无目标",
        "确认按钮禁用，未写入动作",
        await snap("05-draft"),
      );
      await select("新动作目标", "Receipt");
      await p.keyboard.press("Escape");
      await tick();
      assert.equal(await f("动作类型").count(), 0);
      assert.equal(
        await p.evaluate(() =>
          document.activeElement.getAttribute("aria-label"),
        ),
        "添加动作",
      );
      await b("添加动作").click();
      await select("新动作类型", "navigate");
      await select("新动作目标", "Detail");
      await b("确认添加").click();
      await tick();
      assert.equal(await f("动作目标").inputValue(), "Detail");
      await b("撤销").click();
      assert.equal(await f("动作目标").count(), 0);
      await b("重做").click();
      await select("转场动画", "push");
      await select("转场方向", "right");
      await edit("转场时长毫秒", "310");
      await select("缓动曲线", "linear");
      await f("重置目标滚动位置").check();
      await select("动作类型", "overlay");
      assert.equal(await f("转场时长毫秒").inputValue(), "310");
      await select("浮层位置", "bottom");
      await select("动作类型", "navigate");
      assert.ok(await f("重置目标滚动位置").isChecked());
      await select("转场动画", "instant");
      await select("转场动画", "push");
      assert.equal(await f("转场方向").inputValue(), "right");
      assert.equal(await f("缓动曲线").inputValue(), "linear");
      await select("动作类型", "overlay");
      assert.equal(await f("浮层位置").inputValue(), "bottom");
      record(
        "Esc 放弃、单步撤销重做、切换跳转与浮层",
        "保留原目标、310 ms、向右、线性和各自设置",
        await snap("06-motion"),
      );
      await b("添加动作").click();
      await select("新动作类型", "set");
      await select("新动作目标", "count");
      await edit("新动作值", "18");
      await b("确认添加").click();
      assert.equal(await f("值").inputValue(), "18");
      assert.equal(await f("动作类型").count(), 2);
      await b("上移动作").last().click();
      assert.equal(await f("动作类型").first().inputValue(), "set");
      await b("下移动作").first().click();
      assert.equal(await f("动作类型").first().inputValue(), "overlay");
      await b("上移动作").last().click();
      const fold = panel.locator(".prototype-sequence .prototype-disclosure");
      await fold.click();
      assert.equal(await f("动作类型").count(), 0);
      await fold.click();
      await b("交互").click();
      assert.match(
        await panel.locator(".prototype-summary").innerText(),
        /设置变量.*库存.*\+1/,
      );
      record(
        "排序、折叠动作与整条交互",
        "展开顺序与收起摘要一致",
        await snap("07-summary"),
      );
      await b("交互").click();
      await b("添加交互").click();
      await select("新交互触发方式", "delay");
      await edit("新交互延迟毫秒", "650");
      await select("新动作类型", "overlay");
      await select("新动作目标", "Sheet");
      record(
        "起草第二条交互",
        "可见触发、延迟、动作和目标",
        await snap("08-rule-draft"),
      );
      await b("确认添加").click();
      await tick();
      await select("交互 2 触发方式", "hover");
      await select("交互 2 触发方式", "delay");
      assert.equal(await f("交互 2 延迟毫秒").inputValue(), "650");
      await edit("交互 2 延迟毫秒", "60001");
      assert.equal(
        await f("交互 2 延迟毫秒").getAttribute("aria-invalid"),
        "true",
      );
      record(
        "输入 60001 ms",
        "保留超限草稿并展示有效范围",
        await snap("13-invalid-delay"),
      );
      await f("交互 2 延迟毫秒").press("Escape");
      await tick();
      assert.equal(await f("交互 2 延迟毫秒").inputValue(), "650");
      await f("交互 2 需要联网").check();
      await b("交互 2 添加否则动作").click();
      await select("新动作类型", "back");
      await b("确认添加").click();
      await b("删除交互 2").click();
      await b("取消").press("Escape");
      assert.equal(await f("交互 2 动作类型").count(), 2);
      await b("删除交互 2").click();
      record(
        "多动作交互删除保护",
        "Esc 取消保留两个分支，确认前提示数量",
        await snap("09-confirm"),
      );
      await b("确认删除").click();
      await tick();
      assert.equal(await f("交互 2 动作类型").count(), 0);
      await b("撤销").click();
      await save();
      await pick("Actions");
      assert.equal(await f("交互 2 延迟毫秒").inputValue(), "650");
      assert.equal(await f("交互 2 动作类型").count(), 2);
      assert.equal(await f("转场时长毫秒").inputValue(), "310");
      record(
        "撤销删除并刷新重开",
        "两个分支、延迟和转场仍完整",
        await snap("10-reopen"),
      );
      await pick("Progress");
      assert.ok(await b("添加动作").isDisabled());
      await select("触发方式", "hover");
      assert.ok(await b("添加动作").isEnabled());
      record(
        "进度条改为悬停触发",
        "未选触发方式前不允许新增动作",
        await snap("11-progress"),
      );
      await pick("Hidden");
      assert.ok((await panel.innerText()).includes("已隐藏"));
      record("隐藏图层", "原型顶部显示已隐藏", await snap("12-hidden"));
    },
    true,
  );
  const delays = structuredClone(sample);
  delays.nodes[0].interaction = { flow: "计时验收" };
  delays.nodes = delays.nodes.filter((n) =>
    ["Home", "Next", "Input"].includes(n.id),
  );
  delays.pages = [delays.pages[0]];
  const timer = delays.nodes.find((n) => n.id === "Next");
  const timed = (delayMs, value) => ({
    trigger: "delay",
    delayMs,
    actions: [{ kind: "control", target: "Input", value }],
  });
  timer.interaction = timed(250, "第一步");
  timer.interactions = [timed(1600, "第二步")];
  await run(
    "timers",
    async ({ panel, b, f, pick, tick, snap, record, p }) => {
      await pick("Next");
      await b("预览").click();
      const input = p.locator('[data-design-id="Input"] input').first();
      await input.waitFor();
      await p.waitForTimeout(540);
      const first = await input.inputValue();
      const firstShot = await snap("14-before-second", p);
      await p.waitForTimeout(1550);
      const second = await input.inputValue();
      record("同层延迟 250 与 1600 ms", first + " → " + second, firstShot);
      assert.deepEqual([first, second], ["第一步", "第二步"]);
      await b("关闭预览").click();
      const [file] = await Promise.all([
        p.waitForEvent("download"),
        b("导出 React 项目").click(),
      ]);
      const files = unzipSync(readFileSync(await file.path()));
      const dir = "output/interface-delivery/prototype/timed-export";
      mkdirSync(dir + "/src", { recursive: true });
      for (const [name, data] of Object.entries(files))
        if (/^src\/[\w.-]+\.(tsx?|css|json)$/.test(name))
          writeFileSync(dir + "/" + name, data);
      assert.ok(
        Buffer.from(files["src/prototype-machine.ts"])
          .toString()
          .includes("delayDeadlines"),
      );
      await build({
        entryPoints: [dir + "/src/main.tsx"],
        bundle: true,
        outfile: dir + "/app.js",
        jsx: "automatic",
        define: { "process.env.NODE_ENV": '"production"' },
      });
      const exported = await browser.newPage({
        viewport: { width: 1024, height: 900 },
      });
      await exported.route("**/*", (r) => r.abort());
      await exported.setContent('<div id="root"></div>');
      await exported.addStyleTag({ path: dir + "/app.css" });
      await exported.addScriptTag({ path: dir + "/app.js" });
      const value = exported.locator('[data-design-id="Input"] input').first();
      await value.waitFor({ timeout: 6000 });
      await exported.waitForTimeout(540);
      const a = await value.inputValue();
      await exported.waitForTimeout(1550);
      const z = await value.inputValue();
      assert.deepEqual([a, z], ["第一步", "第二步"]);
      record(
        "从编辑器导出 React ZIP，在独立空白页加载编译产物",
        a + " → " + z,
        await snap("15-react", exported),
      );
      await exported.close();
    },
    false,
    delays,
  );
  if (process.argv.length === 2 || process.argv.includes("design-system")) {
    await run(
      "design-system",
      (await import("../design-system/exercise.mjs")).default,
      true,
    );
    writeFileSync(
      root + "../design-system/results.json",
      JSON.stringify(
        {
          engine: browser.version(),
          observations: results.filter((r) => r.group === "design-system"),
          errors,
        },
        null,
        2,
      ) + "\n",
    );
  }
  await run(
    "actions",
    async ({ b, f, pick, tick, snap, record, select, edit, p, panel }) => {
      await pick("Actions");
      for (const [kind, target, value] of [
        ["navigate", "Receipt"],
        ["overlay", "Sheet"],
        ["scrollTo", "Input"],
        ["control", "Quantity", "14"],
        ["openLink", "https://example.invalid/local"],
        ["toggle", "stock"],
        ["input", "ready"],
        ["set", "blue"],
        ["close"],
        ["back"],
        ["reset"],
      ]) {
        await b("添加动作").click();
        await select("新动作类型", kind);
        if (target !== undefined) {
          assert.ok(await b("确认添加").isDisabled());
          if (kind === "openLink") {
            await f("新动作链接").fill("ftp://bad.invalid");
            assert.ok(await b("确认添加").isDisabled());
            await f("新动作链接").fill(target);
          } else await select("新动作目标", target);
        }
        if (value !== undefined) await edit("新动作值", value);
        if (kind === "set") {
          await b("编辑新动作赋值颜色").click();
          await p.locator(".color-popover").waitFor();
          await p.keyboard.press("Escape");
          await tick();
          assert.ok(await b("确认添加").isVisible());
        }
        assert.equal(await f("动作类型").count(), 0);
        await b("确认添加").click();
        await tick();
        assert.equal(await f("动作类型").inputValue(), kind);
        if (target !== undefined) {
          const name =
            kind === "openLink"
              ? "链接地址"
              : ["toggle", "input", "set"].includes(kind)
                ? "目标变量"
                : "动作目标";
          assert.equal(await f(name).inputValue(), target);
        }
        if (value !== undefined)
          assert.equal(await f("值").inputValue(), value);
        assert.ok(
          await panel.evaluate((el) => el.scrollWidth <= el.clientWidth),
        );
        record(
          "确认新增 " + kind,
          target ?? "无目标参数",
          kind === "scrollTo" ? await snap("16-scroll") : undefined,
        );
        await b("删除动作").click();
        await tick();
      }
      await b("添加动作").click();
      await select("新动作类型", "navigate");
      await b("添加交互").click();
      assert.equal(await f("新动作目标").count(), 0);
      await b("取消").click();
      await pick("Guard");
      await b("添加交互").click();
      await select("新交互触发方式", "click");
      assert.match(await panel.innerText(), /已有相同的触发方式/);
      record(
        "切换草稿与重复触发",
        "同一时刻仅一个草稿，重复触发时显示提醒",
        await snap("17-duplicate"),
      );
      await b("取消").click();
      await f("需要联网").click();
      await b("确认删除").click();
      await b("撤销").click();
      assert.equal(await f("动作类型").count(), 2);
      record("备用动作误删保护", "确认后可单步撤销");
    },
  );
} finally {
  await browser.close();
}
if (process.argv.length === 2)
  writeFileSync(
    root + "results.json",
    JSON.stringify(
      {
        engine: browser.version(),
        observations: results.filter((r) => r.group !== "design-system"),
        errors,
      },
      null,
      2,
    ) + "\n",
  );

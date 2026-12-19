import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const dir = fileURLToPath(new URL("./", import.meta.url)),
  url = process.env.FORMA_URL || "http://127.0.0.1:5327/";
const b = await launchQaBrowser("chromium");
const p = await b.newPage({
  viewport: { width: 1440, height: 930 },
  acceptDownloads: true,
});
const saveIcons = await observeUiIcons(p.context(), "paint");
p.setDefaultTimeout(6000);
const R = p.locator(".app:visible .right-panel"),
  D = p.locator("[role=dialog]:visible").last();
const field = (n, r = R) => r.locator('[aria-label="' + n + '"]').first(),
  btn = (n, r = R) => r.getByRole("button", { name: n, exact: true }).first(),
  row = (id) => p.locator('[data-layer-id="' + id + '"] .layer-main').first();
const tick = async () => p.waitForTimeout(77);
const cases = [],
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const log = (control, action, observed, status = "通过", shot) => {
  cases.push({ group, control, action, observed, status, shot });
  writeFileSync(dir + "cases.json", JSON.stringify(cases, null, 2) + "\n");
};
const photo = async (n, pop = false) => {
  await p.mouse.move(450, 180);
  await tick();
  let path = dir + n + ".png";
  if (pop) {
    let r = await R.boundingBox(),
      d = await D.boundingBox();
    let x = Math.max(0, Math.min(d.x - 15, r.x - 10));
    await p.screenshot({
      path,
      clip: {
        x,
        y: Math.max(0, Math.min(r.y, d.y) - 8),
        width: p.viewportSize().width - x,
        height: p.viewportSize().height,
      },
    });
  } else await R.screenshot({ path });
  return n + ".png";
};
async function sel(id) {
  await row(id).click();
  await tick();
}
async function load(id) {
  const doc = JSON.parse(
    readFileSync(dir + "../../inspector/inspector.forma.json"),
  );
  for (const [id, n] of [
    ["measure", 64],
    ["alpha", 0.55],
  ]) {
    doc.designSystem.variables[id] = {
      ...doc.designSystem.variables.accent,
      id,
      type: "number",
      name: id === "alpha" ? "透明度样本" : "间距样本",
      scopes:
        id === "alpha"
          ? ["opacity", "strokeOpacity"]
          : [
              "width",
              "height",
              "radius",
              "minWidth",
              "minHeight",
              "maxWidth",
              "maxHeight",
              "strokeWidth",
              "blur",
              "backdropBlur",
            ],
      values: { default: n },
    };
  }
  await p.goto(new URL("/?editor=1", url).href);
  await p.locator('[data-testid="design-file-input"]').setInputFiles({
    name: "inspector.forma.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await row("frame").waitFor();
  if (id) await sel(id);
}
const click = async (n, r) => {
  await btn(n, r).click();
  await tick();
};
const exp = async (el) => {
  if (!(await el.evaluate((e) => e.parentElement.open))) {
    await el.click();
    await tick();
  }
  assert.ok(await el.evaluate((e) => e.parentElement.open));
};
const input = async (n, v, r = R, k = "Enter") => {
  let q = field(n, r);
  await q.fill(String(v));
  await q.press(k);
  await tick();
  return q.inputValue();
};
const set = async (n, v, r = R) => {
  let val = await input(n, v, r);
  log(
    n,
    "输入 " + v + "，回车",
    "回读 " + val,
    String(v) === val ? "通过" : "部分",
  );
};
const options = async (n, r = R, tag = n) => {
  const el = field(n, r);
  const ops = await el
    .locator("option:enabled")
    .evaluateAll((els) =>
      els
        .filter((e) => e.value !== "mixed" && e.value !== "")
        .map((e) => [e.value, e.textContent]),
    );
  let good = [],
    bad = [];
  for (let [v, label] of ops) {
    await el.selectOption(v);
    await p.waitForTimeout(42);
    ((await el.inputValue()) === v ? good : bad).push(label);
  }
  log(
    tag,
    "逐项选择 " + ops.length + " 个值",
    good.join("、") + (bad.length ? "。未保持 " + bad.join("、") : ""),
    bad.length || !good.length ? "问题" : "通过",
  );
};
const toggle = async (n) => {
  const q = btn(n);
  let before = await q.getAttribute("aria-pressed");
  await click(n);
  let after = await q.getAttribute("aria-pressed");
  log(
    n,
    "切换",
    before + " → " + after,
    after !== null && after !== before ? "通过" : "部分",
  );
};
let group = "";
async function part(g, id, fn) {
  group = g;
  try {
    await p.setViewportSize({ width: 1440, height: 930 });
    await load(id);
    await fn();
    console.log("OK", g, cases.length);
  } catch (e) {
    console.log(
      "ERROR",
      g,
      e.message.slice(0, 300),
      e.stack
        .split("\n")
        .filter((l) => l.includes("check.mjs"))
        .slice(0, 2),
    );
    await p.screenshot({ path: "output/interface-review/error-" + g + ".png" });
    log(g, "操作中断", e.message.slice(0, 95), "未测");
  }
}
async function colors(label) {
  await click("编辑" + label + "颜色");
  await D.waitFor();
  let old = await field(label + " HEX").inputValue();
  await click("关闭颜色选择器", D);
  assert.equal(await D.count(), 0);
  log(label + "色板", "打开后点关闭", "关闭，色值 " + old);
}
try {
  await part("外观", "effects", async () => {
    await options("混合模式");
    await set("不透明度", "62.5");
    for (const n of ["左上圆角", "右上圆角", "右下圆角", "左下圆角"])
      await set(n, "9");
    let s = field("圆角平滑");
    await s.click({ position: { x: 70, y: 8 } });
    let a = await s.inputValue();
    await s.press("ArrowRight");
    log("圆角平滑", "点轨道再按右键", a + " → " + (await s.inputValue()));
    await click("独立圆角");
    await set("圆角", "12");
    await click("独立圆角");
    assert.equal(await field("左上圆角").inputValue(), "12");
    log("独立圆角", "合并为 12 再分开", "左上角仍为 12");
  });
  await part("颜色选择器", "rectangle", async () => {
    await set("填充 HEX", "2277CC");
    await set("填充不透明度", "73");
    let bad = await input("填充 HEX", "XX4");
    log(
      "无效 HEX",
      "输入 XX4，回车",
      bad +
        "。aria-invalid 为 " +
        ((await field("填充 HEX").getAttribute("aria-invalid")) ?? "未设"),
      bad === "XX4" &&
        (await field("填充 HEX").getAttribute("aria-invalid")) === "true"
        ? "通过"
        : "问题",
      await photo("hex"),
    );
    await field("填充 HEX").press("Escape");
    assert.equal(await field("填充 HEX").inputValue(), "2277CC");
    assert.equal(
      await row("rectangle").evaluate((e) =>
        e.closest(".layer-row").classList.contains("active"),
      ),
      true,
    );
    await click("编辑填充颜色");
    await D.waitFor();
    const hsv = field("饱和度与亮度", D);
    await hsv.click({ position: { x: 72, y: 62 } });
    let val = await field("颜色值", D).inputValue();
    await hsv.press("ArrowRight");
    await hsv.press("Shift+ArrowDown");
    log(
      "饱和度与亮度",
      "点选，方向键和 Shift 微调",
      val + " → " + (await field("颜色值", D).inputValue()),
    );
    for (const n of ["色相", "颜色透明度"]) {
      let x = field(n, D);
      await x.click({ position: { x: 50, y: 5 } });
      let v = await x.inputValue();
      await x.press("ArrowRight");
      log(n, "点击后按右键", v + " → " + (await x.inputValue()));
    }
    for (let [kind, value] of [
      ["RGB", "40, 100, 200"],
      ["HSL", "234, 60%, 50%"],
      ["HSB", "200, 45%, 80%"],
      ["CSS", "rgba(200, 10, 11, 0.6)"],
      ["HEX", "22334480"],
    ]) {
      await field("颜色模型", D).selectOption(kind);
      let v = await input("颜色值", value, D);
      log(
        "颜色模型 " + kind,
        "填写 " + value,
        v +
          "，主栏 " +
          (await field("填充 HEX").inputValue()) +
          " / " +
          (await field("填充不透明度").inputValue()) +
          "%",
      );
    }
    await set("颜色不透明度百分比", "32", D);
    let c = btn("对比度参照背景", D);
    await c.click();
    await tick();
    log(
      "对比度参照背景",
      "切换背景",
      await field("WCAG 对比度检查", D).innerText(),
      "通过",
      await photo("picker", true),
    );
    let sw = D.locator('button[aria-label^="使用颜色"]');
    let names = await sw.evaluateAll((els) =>
        els.map((x) => x.getAttribute("aria-label")),
      ),
      n = 0;
    for (let name of names) {
      if (await btn(name, D).count()) {
        await click(name, D);
        n++;
      }
    }
    log(
      "文件色板",
      "依次点选 " + n + " 个按钮",
      "最终 " + (await field("填充 HEX").inputValue()),
    );
    let dr = btn("吸管", D);
    if (await dr.isDisabled())
      log("吸管", "检查可用性", "当前环境禁用", "禁用");
    else {
      await dr.click();
      await p.waitForTimeout(180);
      await p.keyboard.press("Escape");
      log("吸管", "启动，按 Esc", "未验证系统屏幕取色结果", "部分");
    }
    await p.keyboard.press("Escape");
    await tick();
    if (await D.count()) await click("关闭颜色选择器", D);
    log("键盘退出", "Esc 退出选择器", "剩余弹窗 " + (await D.count()));
    await colors("填充");
  });
  await part("渐变", "effects", async () => {
    await options("填充类型");
    await field("填充类型").selectOption("linear");
    await set("渐变角度", "145");
    await click("添加色标");
    let q = field("色标 3 位置");
    await q.waitFor();
    log(
      "添加色标",
      "点击 添加色标",
      "三枚色标，末尾位置 " + (await q.inputValue()),
    );
    await set("色标 2 位置", "45");
    await set("色标 2 HEX", "448899");
    await set("色标 2不透明度", "56");
    await colors("色标 2");
    await field("色标 2 颜色变量").selectOption("accent");
    log(
      "色标变量",
      "选品牌主色",
      "回读 " + (await field("色标 2 HEX").inputValue()),
      "通过",
      await photo("stop"),
    );
    await field("色标 2 颜色变量").selectOption("");
    await click("删除色标 2");
    assert.ok(await btn("删除色标 1").isDisabled());
    log("删除色标", "解除变量后移除中间项", "剩两项时禁用删除");
  });
  await part("描边", "effects", async () => {
    await set("描边 HEX", "2859B4");
    await set("描边不透明度", "63");
    await colors("描边");
    await set("粗细", "3");
    await options("描边线型");
    await field("描边线型").selectOption("dashed");
    await set("虚线样式", "5 2");
    if (!(await field("上描边").isVisible())) await toggle("独立边描边");
    for (let n of ["上描边", "右描边", "下描边", "左描边"]) await set(n, "4");
    for (let n of ["居中描边", "外描边", "内描边"]) {
      await click(n);
      assert.equal(await btn(n).getAttribute("aria-pressed"), "true");
      log(n, "切换位置", "选中态为 true");
    }
    await toggle("独立边描边");
    await click("隐藏描边");
    await click("显示描边");
    log("描边可见性", "隐藏，再显示", "隐藏按钮可再次使用");
    await click("移除描边");
    await click("添加描边");
    log(
      "删除与添加描边",
      "移除后添加",
      "粗细 " + (await field("粗细").inputValue()),
    );
  });
  await part("阴影与模糊", "effects", async () => {
    let h = R.locator("summary").filter({ hasText: "内阴影" }).first();
    await exp(h);
    for (let [key, val] of Object.entries({ x: 6, y: 7, blur: 8, spread: 3 }))
      await set(
        "阴影 1 " + { x: "X", y: "Y", blur: "模糊", spread: "扩散" }[key],
        val,
      );
    await set("阴影 1 HEX", "3254A0");
    await set("阴影 1不透明度", "52");
    await colors("阴影 1");
    const inset = R.getByRole("checkbox", { name: "内阴影" }).first();
    await inset.click();
    log("内阴影", "取消", "勾选为 " + (await inset.isChecked()));
    await click("添加投影");
    await click("下移阴影 1");
    await click("上移阴影 2");
    log(
      "阴影栈",
      "添加、下移、上移",
      "第一层 X " + (await field("阴影 1 X").inputValue()),
      "通过",
      await photo("shadow"),
    );
    await click("隐藏阴影 1");
    await click("显示阴影 1");
    await click("删除阴影 2");
    log(
      "阴影显隐与删除",
      "隐藏、显示，删除第二项",
      "剩 " +
        (await R.locator('button[aria-label^="删除阴影"]').count()) +
        " 项",
    );
    await exp(R.locator("summary").filter({ hasText: "模糊" }).last());
    for (const n of ["图层模糊", "背景模糊"]) {
      await set(n, "10");
      let t = "切换" + n + "可见性";
      await click(t);
      let hidden = await btn(t).getAttribute("data-tip");
      await click(t);
      log(
        t,
        "连续切换两次",
        hidden + " → " + (await btn(t).getAttribute("data-tip")),
      );
    }
  });
  for (const channel of ["填充", "描边"])
    await part(channel + "叠层", "effects", async () => {
      const add = "添加" + channel + "层";
      await click(add);
      await click(add);
      await click("下移" + channel);
      await btn("上移" + channel)
        .nth(0)
        .count();
      await R.getByRole("button", { name: "上移" + channel, exact: true })
        .nth(1)
        .click();
      const layer = R.locator(".paint-layer")
        .filter({
          has: R.page().locator('input[aria-label="' + channel + '层 1 HEX"]'),
        })
        .first();
      await exp(layer.locator("summary").first());
      log(
        channel + "叠层",
        "添加两层、下移、上移",
        "共 " +
          (await R.getByRole("button", {
            name: "删除" + channel + "层",
          }).count()) +
          " 层",
        "通过",
        await photo("stack-" + channel),
      );
      await options(channel + "层 1 混合模式");
      const labels = await field(channel + "层 1 混合模式")
        .locator("option:enabled")
        .allTextContents();
      const parent = await field("混合模式")
        .locator("option:enabled")
        .allTextContents();
      assert.deepEqual(
        labels,
        parent.filter((label) => label !== "穿透" && label !== "多值"),
      );
      log(
        channel + "多层混合选项",
        "展开查看标签",
        "除穿透外与上级一致，共 " + labels.length + " 项",
        "通过",
        "stack-" + channel + ".png",
      );
      await set(channel + "层 1 HEX", "A67279");
      await set(channel + "层 1不透明度", "65");
      await colors(channel + "层 1");
      for (let sub of channel === "描边" ? ["颜色变量", "透明度变量"] : []) {
        let n = channel + "层 1 " + sub,
          q = field(n);
        if (!(await q.count())) {
          log(n, "展开当前层", "当前层无这个入口", "未测");
          continue;
        }
        if ((await q.locator("option").count()) > 1) {
          await q.selectOption({ index: 1 });
          let v = await q.inputValue();
          await q.selectOption("");
          log(n, "绑定，再解除", v + " → 未绑定");
        } else log(n, "拉开选项", "只有未绑定", "部分");
      }
      await options("填充类型", layer, channel + "叠层类型");
      await click("切换" + channel + "可见性");
      await click("切换" + channel + "可见性");
      await click("删除" + channel + "层");
      log(
        "显隐与移除",
        "切换两次再删除",
        "剩 " +
          (await R.getByRole("button", {
            name: "删除" + channel + "层",
          }).count()) +
          " 层",
      );
    });
  for (const [key, title] of [
    ["paint", "颜色"],
    ["stroke", "描边"],
    ["effect", "效果"],
  ])
    await part(title + "样式", "effects", async () => {
      let trigger = "应用或新建" + title + "样式";
      await click(trigger);
      await click("创建" + title + "样式", D);
      const val = "审阅/" + title;
      await field("新样式名称", D).fill(val);
      const shot = await photo("new-" + key, true);
      await click("创建", D);
      await btn("解除" + title + "样式").waitFor();
      log(
        title + "样式创建",
        "输入名称并创建",
        await field(title + "样式")
          .locator("option:checked")
          .innerText(),
        "通过",
        shot,
      );
      await click("解除" + title + "样式");
      await click(trigger);
      await D.locator(".binding-option")
        .filter({ hasText: val })
        .first()
        .click();
      assert.ok(await btn("解除" + title + "样式").isVisible());
      log(title + "样式复用", "解绑后从弹层重新选取", "已重新绑定 " + val);
      await click("解除" + title + "样式");
    });
  await part("变量", "rectangle", async () => {
    await exp(R.locator("summary").filter({ hasText: "尺寸范围" }));
    await exp(R.locator("summary").filter({ hasText: "模糊" }).last());
    await click("添加描边");
    for (const prop of [
      "fill",
      "radius",
      "opacity",
      "width",
      "height",
      "minWidth",
      "minHeight",
      "maxWidth",
      "maxHeight",
      "stroke",
      "strokeWidth",
      "blur",
      "backdropBlur",
    ]) {
      const n = "绑定变量 " + prop;
      let trigger = btn(n);
      await trigger.scrollIntoViewIfNeeded();
      await trigger.focus();
      await trigger.press("Enter");
      await D.waitFor();
      const inp = D.locator("input").first();
      await inp.fill("无此变量");
      assert.ok((await D.innerText()).includes("无匹配变量"));
      await inp.fill("");
      let opts = D.locator("button.binding-option"),
        k = await opts.count(),
        shot;
      if (prop === "fill") shot = await photo("token", true);
      if (k) {
        await opts.first().click();
        await tick();
        const v = await trigger.textContent(),
          visible = !!(await trigger.innerText()),
          tip = await trigger.getAttribute("data-tip");
        assert.ok(v && tip.includes(v));
        if (prop === "width") {
          await trigger.hover();
          await p.waitForTimeout(720);
          shot = await photo("numeric");
        }
        await click("解除变量 " + prop);
        assert.ok(!(await btn("解除变量 " + prop).count()));
        log(
          n,
          "键盘打开，搜索无结果，清空、绑定再解绑",
          "绑定「" +
            v +
            "」，" +
            (visible ? "按钮显示名称" : "按钮仅显示图形，名称在提示属性中") +
            "，随后解除",
          "通过",
          shot,
        );
      } else {
        await click("关闭变量列表", D);
        log(n, "键盘打开，搜索再关闭", "练习稿无匹配变量", "部分");
      }
    }
  });
  await part("选区颜色", "effects", async () => {
    await exp(R.locator("summary").filter({ hasText: "选区纯色" }));
    let hex = R.locator(
      '.selection-color-row input[aria-label$="HEX"]',
    ).first();
    await hex.waitFor();
    let n = await R.locator(".selection-color-row").count();
    await hex.fill("F08456");
    await hex.press("Enter");
    await tick();
    let s = await photo("select");
    log(
      "替换选区颜色",
      "展开 " + n + " 项，修改第一项",
      "回读 " + (await hex.inputValue()),
      "通过",
      s,
    );
    await R.locator('.selection-color-row button[aria-label^="选中所有"]')
      .first()
      .click();
    log(
      "定位颜色",
      "点击定位",
      "选中 " + (await p.locator(".layer-row.active").count()) + " 个图层",
    );
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(
    cases.filter((x) => ["未测", "问题"].includes(x.status)),
    [],
  );
} finally {
  await b.close();
  saveIcons();
}

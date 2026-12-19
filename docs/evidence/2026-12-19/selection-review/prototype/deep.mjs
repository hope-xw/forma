import assert from "node:assert/strict";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { unzipSync } from "fflate";
import { build } from "esbuild";
export async function details(
  { b, f, pick, panel, p, sel, edit, snap, save },
  report,
) {
  await pick("rectangle");
  await b("添加动作").click();
  await sel("新动作类型", "control");
  const draft = f("新动作值"),
    confirm = b("确认添加");
  assert.ok(
    await f("新动作目标").locator('[value="control-button"]').isDisabled(),
  );
  for (const [kind, value, expect] of [
    ["slider", "101", "5"],
    ["stepper", "-1", "5"],
    ["progress", "101", "5"],
  ]) {
    await sel("新动作目标", "control-" + kind);
    await edit(draft, value);
    assert.equal(await draft.getAttribute("aria-invalid"), "true");
    assert.ok(await confirm.isDisabled());
    report(
      "控制目标/" + kind,
      "越界后按 Enter",
      {
        value,
        issue: await panel.getByRole("alert").innerText(),
        disabled: true,
      },
      kind === "slider" ? await snap("out-of-range") : undefined,
    );
    await draft.press("Escape");
    assert.equal(await draft.inputValue(), expect);
    assert.ok(await confirm.isEnabled());
    await edit(draft, "");
    assert.ok(await confirm.isDisabled());
  }
  for (const kind of ["switch", "checkbox"]) {
    await sel("新动作目标", "control-" + kind);
    await sel(draft, "false");
    assert.ok(await confirm.isEnabled());
    report(
      "控制目标/" + kind,
      "更换目标，改布尔选项",
      await draft.inputValue(),
    );
  }
  await sel("新动作目标", "control-textfield");
  await edit(draft, "临时文字");
  assert.equal(await draft.inputValue(), "临时文字");
  report("控制目标/textfield", "改字符串", await draft.inputValue());
  await sel("新动作目标", "control-segmented");
  assert.deepEqual(await draft.locator("option").allTextContents(), [
    "上午",
    "下午",
  ]);
  await sel(draft, "1");
  await confirm.click();
  assert.equal(await f("值").inputValue(), "1");
  const stored = (await save()).nodes.find((n) => n.id === "rectangle")
    .interaction.actions[0];
  assert.deepEqual(stored, {
    kind: "control",
    target: "control-segmented",
    value: "下午",
  });
  report(
    "控制目标/segmented",
    "选择下午，下载副本读回",
    stored,
    await snap("segmented"),
  );
  await sel("动作目标", "control-slider");
  await edit("值", "0.5");
  assert.match(await panel.getByRole("alert").innerText(), /步长/);
  await sel("动作目标", "control-stepper");
  assert.equal(await f("值").getAttribute("aria-invalid"), "false");
  assert.equal(await f("值").inputValue(), "5");
  await edit("值", 12);
  await b("撤销").click();
  assert.equal(await f("值").inputValue(), "5");
  await b("重做").click();
  assert.equal(await f("值").inputValue(), "12");
  report(
    "rectangle",
    "同初值控件间切目标后错误消失，12 → 撤销 → 重做",
    await f("值").inputValue(),
  );
  await sel("动作类型", "set");
  for (const type of ["number", "string", "boolean", "color"]) {
    await sel("赋值类型", type);
    const dest = await f("目标变量").inputValue();
    if (type === "color") {
      await b("编辑赋值颜色").click();
      await p.locator(".color-popover").waitFor();
      await p.keyboard.press("Escape");
      await edit("赋值 HEX", "eebb44");
      assert.equal(await f("赋值 HEX").inputValue(), "EEBB44");
    } else if (type === "boolean") await sel("值", "false");
    else await edit("值", type === "string" ? "确认文本" : 23);
    report("rectangle", "切换赋值类型 " + type, {
      dest,
      value: await f(type === "color" ? "赋值 HEX" : "值").inputValue(),
    });
  }
  await b("添加动作").click();
  await sel("新动作类型", "set");
  await sel("新动作目标", "accent");
  await b("编辑新动作赋值颜色").click();
  const popup = p.locator(".color-popover");
  await popup.waitFor();
  await p
    .getByLabel("颜色模型", { exact: true })
    .selectOption({ label: "HSL" });
  await p.keyboard.press("Escape");
  assert.equal(await popup.count(), 0);
  assert.ok(await b("确认添加").isVisible());
  await b("取消").click();
  assert.equal(await f("动作类型").count(), 1);
  report(
    "rectangle",
    "草稿色板切换 HSL、Esc、取消",
    "仅退色板，取消后仍仅一条原动作",
  );
  await sel("条件变量", "accent");
  await b("编辑条件颜色").click();
  await popup.waitFor();
  await p.keyboard.press("Escape");
  await edit("条件 HEX", "abc123");
  assert.equal(await f("条件 HEX").inputValue(), "ABC123");
  for (const [variable, values] of [
    ["accent", ["different", "equals"]],
    ["note", ["different", "equals"]],
    ["stock", ["different", "equals"]],
    ["qty", ["different", "greater", "less", "equals"]],
  ]) {
    if (variable !== "accent") await sel("条件变量", variable);
    for (const op of values) await sel("比较方式", op);
    report("rectangle", "切换条件 " + variable, values);
  }
  await b("添加否则动作").click();
  await sel("新动作类型", "back");
  await b("确认添加").click();
  await f("需要联网").check();
  await sel("条件变量", "");
  assert.equal(
    await panel.getByRole("group", { name: "离线时", exact: true }).count(),
    1,
  );
  await f("需要联网").click();
  await b("取消").press("Escape");
  assert.ok(await f("需要联网").isChecked());
  await f("需要联网").click();
  await b("确认删除").click();
  assert.equal(await f("动作类型").count(), 1);
  await b("撤销").click();
  assert.equal(await f("动作类型").count(), 2);
  report(
    "rectangle",
    "移除变量条件，移除联网，Esc，确认，撤销",
    "离线分支恢复",
    await snap("offline"),
  );
  await pick("button");
  await sel("动作目标", "column");
  await sel("转场动画", "push");
  await sel("转场方向", "bottom");
  await sel("缓动曲线", "linear");
  await edit("转场时长毫秒", 480);
  for (const type of [
    "instant",
    "dissolve",
    "smart-animate",
    "move-in",
    "slide-in",
    "push",
  ]) {
    await sel("转场动画", type);
    if (type !== "instant")
      assert.equal(await f("转场时长毫秒").inputValue(), "480");
  }
  await sel("动作类型", "overlay");
  await sel("浮层位置", "bottom");
  await sel("动作类型", "navigate");
  assert.ok(await f("重置目标滚动位置").isChecked());
  await sel("动作类型", "overlay");
  assert.equal(await f("浮层位置").inputValue(), "bottom");
  assert.equal(await f("转场方向").inputValue(), "bottom");
  assert.equal(await f("缓动曲线").inputValue(), "linear");
  report(
    "button",
    "六种转场往返、跳转与浮层互换",
    "column / 480 ms / bottom / linear，滚动重置与浮层位置分别保留",
    await snap("motion"),
  );
  await b("定位目标画板").click();
  assert.ok(await f("溢出滚动").isVisible());
  await b("返回连线来源").click();
  assert.equal(await f("动作目标").inputValue(), "column");
  await pick("frame");
  await edit("流程名称", "起始页");
  await b("添加交互").click();
  await sel("新交互触发方式", "delay");
  for (const value of ["-1", "0.25", "60001", ""]) {
    await edit("新交互延迟毫秒", value);
    assert.equal(
      await f("新交互延迟毫秒").getAttribute("aria-invalid"),
      "true",
    );
  }
  await edit("新交互延迟毫秒", 60000);
  await sel("新动作类型", "openLink");
  await edit("新动作链接", "file:///unused");
  assert.ok(await confirm.isDisabled());
  await edit("新动作链接", "https://example.invalid/ok");
  await confirm.click();
  assert.equal(await f("交互 2 延迟毫秒").inputValue(), "60000");
  await edit("交互 2 链接地址", "https://example.invalid/new", "Escape");
  assert.equal(
    await f("交互 2 链接地址").inputValue(),
    "https://example.invalid/ok",
  );
  report(
    "frame",
    "新建延迟交互，错误延迟、无效 URL、取消编辑",
    "拦截空值、小数、负数、超限值与文件链接，回退到已保存 HTTPS 地址",
  );
}
export async function more(
  { b, f, pick, panel, p, sel, edit, snap, save },
  report,
) {
  await pick("Home");
  const summary = panel.locator(".prototype-flows summary");
  if (!(await summary.evaluate((el) => el.parentElement.open)))
    await summary.press("Space");
  const starts = panel.locator(".prototype-flows button");
  for (const title of ["商品详情", "确认浮层", "完成订单", "首页"]) {
    await starts.filter({ hasText: title }).click();
    assert.equal(await f("流程名称").inputValue(), title);
    assert.equal(
      await panel.locator('.prototype-flows [aria-current="location"]').count(),
      1,
    );
    report(
      "起点/" + title,
      "由流程起点列表定位",
      await f("流程名称").inputValue(),
    );
  }
  await pick("ChipInstance");
  await sel("组件状态触发方式", "none");
  assert.ok(await f("目标组件状态").isDisabled());
  await sel("组件状态触发方式", "click");
  await sel("目标组件状态", "Green");
  await sel("组件状态触发方式", "hover");
  assert.equal(await f("目标组件状态").inputValue(), "Green");
  report(
    "ChipInstance",
    "停用 → 点击 → Green → 悬停",
    "停用时状态不可选，恢复后目标 Green",
    await snap("variant"),
  );
  await pick("Actions");
  await sel(f("动作目标").first(), "Receipt");
  await b("定位目标画板").first().click();
  assert.equal(await f("流程名称").inputValue(), "完成订单");
  await b("返回连线来源").click();
  assert.equal(await f("动作目标").first().inputValue(), "Receipt");
  await b("添加动作").click();
  await sel("新动作类型", "control");
  await sel("新动作目标", "Input");
  await edit("新动作值", "不可串写", null);
  await pick("Next");
  await b("添加动作").click();
  await sel("新动作类型", "control");
  await sel("新动作目标", "Input");
  assert.equal(await f("新动作值").inputValue(), "访客");
  await b("取消").click();
  await pick("Actions");
  assert.equal(await panel.locator(".prototype-composer").count(), 0);
  const nodes = (await save()).nodes;
  assert.equal(
    nodes.find((n) => n.id === "Actions").interaction.actions.length,
    2,
  );
  assert.equal(
    nodes.find((n) => n.id === "Next").interaction?.actions?.length ?? 0,
    0,
  );
  report(
    "同名图层",
    "跨页定位返回、填写未确认动作后切选，在另一个同名图层重开",
    "目标为 Receipt，新草稿显示访客，保存副本核实无串写",
  );
}
export function typed(sample) {
  const d = structuredClone(sample);
  d.nodes = d.nodes.filter((n) =>
    ["Home", "Input", "Echo", "Next", "Quantity", "Switch"].includes(n.id),
  );
  d.pages = [d.pages[0]];
  const find = (id) => d.nodes.find((n) => n.id === id);
  const input = (variable) => ({ kind: "input", variable });
  find("Next").control = { kind: "button", label: "同时写入", value: 5 };
  find("Next").interaction = { actions: [input("count"), input("stock")] };
  find("Switch").interaction = { actions: [input("stock")] };
  find("Quantity").interaction = { actions: [input("count")] };
  return d;
}
export async function preview(
  { p, b, f, panel, pick, snap, save },
  report,
  tmp,
) {
  await pick("Next");
  assert.match(await panel.innerText(), /旧绑定/);
  const before = (await save()).nodes.find((n) => n.id === "Next").interaction;
  assert.deepEqual(before.actions, [
    { kind: "input", variable: "count" },
    { kind: "input", variable: "stock" },
  ]);
  report(
    "Next",
    "旧按钮数值绑定与新布尔绑定",
    "文件副本仍保留原始两个 ID",
    await snap("legacy"),
  );
  async function check(page, stage) {
    const q = (id) => page.locator('[data-design-id="' + id + '"]').first(),
      i = q("Input").locator("input"),
      o = q("Echo").locator("input"),
      s = q("Switch").getByRole("switch"),
      quantity = q("Quantity");
    await i.waitFor();
    await page.waitForTimeout(510);
    assert.equal(await o.inputValue(), "访客");
    await i.fill("本地改写");
    await page.mouse.move(20, 50);
    await i.hover();
    await page.waitForTimeout(100);
    assert.equal(await o.inputValue(), "本地改写");
    await i.fill("");
    await page.mouse.move(20, 50);
    await i.hover();
    await page.waitForTimeout(100);
    assert.equal(await o.inputValue(), "");
    assert.match(await quantity.innerText(), /3/);
    assert.equal(await s.getAttribute("aria-checked"), "false");
    await q("Next").locator("button").click();
    assert.match(await quantity.innerText(), /5/);
    assert.equal(await s.getAttribute("aria-checked"), "true");
    report(
      stage,
      "延迟、悬停、清空、旧数值按钮与新布尔混合写入",
      ["访客", "本地改写", "", "3 → 5", "false → true"],
      stage === "React" ? await snap("react", page) : undefined,
    );
  }
  await b("预览").click();
  await check(p, "预览");
  await b("关闭预览").click();
  await pick("Home");
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    b("导出 React 项目").click(),
  ]);
  const files = unzipSync(readFileSync(await file.path())),
    dir = tmp + "typed";
  mkdirSync(dir + "/src", { recursive: true });
  for (const [name, data] of Object.entries(files))
    if (/^src\/[\w.-]+\.(tsx?|css|json)$/.test(name))
      writeFileSync(dir + "/" + name, data);
  await build({
    entryPoints: [dir + "/src/main.tsx"],
    bundle: true,
    outfile: dir + "/app.js",
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const exported = await p
    .context()
    .browser()
    .newPage({ viewport: { width: 640, height: 900 } });
  await exported.route("**/*", (r) => r.abort());
  await exported.setContent('<div id="root"></div>');
  await exported.addStyleTag({ path: dir + "/app.css" });
  await exported.addScriptTag({ path: dir + "/app.js" });
  await check(exported, "React");
  await exported.close();
}

export async function inheritance(
  { p, pick, b, f, sel, edit, snap, save, panel },
  report,
) {
  for (const id of ["slice", "section"]) {
    await pick(id);
    const note = panel.getByText(/不参与原型播放/);
    assert.ok(await note.isVisible());
    report(
      id,
      "预览范围",
      await note.innerText(),
      id === "section" ? await snap("section") : undefined,
    );
  }
  await pick("master-normal");
  await b("添加交互").click();
  await sel("新交互触发方式", "delay");
  await edit("新交互延迟毫秒", "1000");
  await sel("新动作类型", "navigate");
  await sel("新动作目标", "row");
  await b("确认添加").click();
  await pick("instance-normal");
  assert.equal(await f("交互 2 动作目标").inputValue(), "row");
  await edit("流程名称", "普通实例起点");
  report(
    "instance-normal",
    "主组件新增延迟跳转，切实例核对继承",
    await f("交互 2 动作目标").inputValue(),
    await snap("inherited"),
  );
  await b("预览").click();
  const active = (id) =>
    p.locator('[data-active-screen] [data-design-id="' + id + '"]').first();
  await active("instance-normal").waitFor();
  await active("row").waitFor();
  report(
    "instance-normal",
    "打开实例预览，延迟后激活",
    "instance-normal → row",
    await snap("inherit-preview", p),
  );
  await b("关闭预览").click();
  await sel("交互 2 动作目标", "grid");
  await pick("master-normal");
  await sel("交互 2 动作目标", "column");
  await pick("instance-normal");
  assert.equal(await f("交互 2 动作目标").inputValue(), "grid");
  const result = await save();
  const read = (id) =>
    result.nodes.find((n) => n.id === id).interactions[0].actions[0].target;
  assert.deepEqual(
    [read("master-normal"), read("instance-normal")],
    ["column", "grid"],
  );
  report("instance-normal", "实例改指 grid，主组件改指 column，保存后读回", {
    master: read("master-normal"),
    override: read("instance-normal"),
  });
  await b("预览").click();
  await active("instance-normal").waitFor();
  await active("grid").waitFor();
  await b("关闭预览").click();
  report("instance-normal", "再次打开实例预览", "instance-normal → grid");
}
export async function online(
  { p, pick, b, f, sel, edit, snap, panel },
  report,
) {
  await pick("Guard");
  await sel("条件变量", "ready");
  for (const [online, condition, expected] of [
    [true, "true", "Detail"],
    [true, "false", "Sheet"],
    [false, "true", "Sheet"],
  ]) {
    await sel(f("值", panel.locator(".prototype-test")), condition);
    await b("预览").click();
    await p.context().setOffline(!online);
    assert.equal(await p.evaluate(() => navigator.onLine), online);
    await p.locator('[data-active-screen] [data-design-id="Guard"]').click();
    await p
      .locator('[data-active-screen] [data-design-id="' + expected + '"]')
      .waitFor();
    report("Guard", "预览点击已声明的联网与变量复合条件", {
      online,
      condition,
      expected,
    });
    await p.context().setOffline(false);
    await b("关闭预览").click();
  }
}

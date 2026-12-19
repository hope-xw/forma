import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
export default async ({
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
  const dlg = p.getByRole("dialog", { name: "变量与样式" }),
    db = (n) => b(n, dlg),
    df = (n) => f(n, dlg),
    alert = dlg.locator(".ds-error");
  const set = (name, value, key = "Enter") => edit(name, value, key, dlg),
    choose = (name, value) => select(name, value, dlg),
    rowCount = () => dlg.locator(".variable-table tbody tr").count();
  const clearError = async () => {
    await db("清除设计系统错误").click();
    assert.ok(!(await alert.isVisible()));
  };
  await b("管理原型变量").click();
  await dlg.waitFor();
  assert.equal(await rowCount(), 8);
  await df("搜索变量或样式").fill("库存");
  assert.equal(await rowCount(), 1);
  await df("搜索变量或样式").clear();
  for (const name of ["状态", "数量", "文案", "颜色", "全部变量"]) {
    await dlg
      .getByRole("button", { name: new RegExp("^" + name) })
      .first()
      .click();
    const count = await rowCount();
    assert.equal(count, name === "全部变量" ? 8 : 2);
    record("分组 · " + name, count + " 行");
  }
  await db("添加模式").click();
  assert.equal(await df("数量/库存 Mode 2").inputValue(), "3");
  await df("模式名称 Mode 2").fill("夜间");
  await df("模式名称 Mode 2").press("Enter");
  await db("设为默认 夜间").click();
  assert.ok(await db("删除模式 夜间").isDisabled());
  record(
    "搜索、新建模式、切换默认",
    "库存复制为 3，夜间成为默认后不可删除",
    await snap("01-modes", dlg),
  );
  await db("设为默认 默认").click();
  await db("删除模式 夜间").click();
  assert.equal(await dlg.locator(".mode-heading").count(), 1);
  await df("变量名称 数量/库存").click();
  for (const [label, value] of [
    ["变量描述", "当前库存"],
    ["变量代码名称", "inventory"],
    ["Web (CSS) 代码语法", "--inventory"],
    ["React 代码语法", "shop.inventory"],
    ["iOS 代码语法", "Shop.inventory"],
    ["Android 代码语法", "R.integer.inventory"],
  ]) {
    assert.equal(await set(label, value), value);
    record(label, "已写入 " + value);
  }
  const scopes = dlg.locator(".scope-list label");
  const rejected = [];
  for (let i = 0; i < (await scopes.count()); i++) {
    const c = scopes.nth(i),
      label = await c.innerText();
    assert.ok(!label.includes("."));
    await c.click();
    await tick();
    if (!(await c.locator("input").isChecked())) {
      rejected.push(label);
      assert.match(await alert.innerText(), /含有值 3/);
      if (label === "字重") await snap("02-weight", dlg);
      await clearError();
    }
  }
  assert.equal(rejected.length, 5);
  record(
    "逐一点击数值变量的 " + (await scopes.count()) + " 个作用域",
    "库存为 3 时拒绝 " + rejected.join("、") + "，只展示中文约束",
    "02-weight.png",
  );
  await db("重置变量作用域").click();
  assert.equal(await dlg.locator(".scope-list input:checked").count(), 0);
  assert.ok((await dlg.innerText()).includes("不限用途"));
  record("取消作用域限制", "显示不限用途", await snap("03-scope", dlg));
  await db("关闭变量详情").click();
  assert.equal(await set("数量/库存 默认", ""), "3");
  assert.equal(await set("数量/库存 默认", "-2.5"), "-2.5");
  await db("撤销设计系统修改").click();
  assert.equal(await df("数量/库存 默认").inputValue(), "3");
  await db("重做设计系统修改").click();
  assert.equal(await df("数量/库存 默认").inputValue(), "-2.5");
  await choose("状态/已登录 默认", "false");
  assert.equal(
    await df("状态/已登录 默认").locator("option:checked").innerText(),
    "假",
  );
  assert.equal(await set("文案/标题 默认", "退货"), "退货");
  assert.equal(await set("颜色/品牌色 默认 HEX", "abc123"), "ABC123");
  await db("编辑颜色/品牌色 默认颜色").click();
  const pop = p.locator(".color-popover");
  await pop.waitFor();
  await select("颜色模型", "HSL", pop);
  await f("色相", pop).press("End");
  record(
    "数值、布尔、文字、颜色",
    "可清空回退、撤销重做，布尔项为假，色块上层切至 HSL",
    await snap("04-color", p),
  );
  await p.keyboard.press("Escape");
  await tick();
  assert.equal(await pop.count(), 0);
  assert.equal(await dlg.count(), 1);
  await choose("引用 数量/库存 默认", "price");
  assert.match(await dlg.locator(".alias-chip").first().innerText(), /单价/);
  await db("删除变量 数量/单价").click();
  assert.match(await alert.innerText(), /库存/);
  record(
    "别名所用变量删除保护",
    await alert.innerText(),
    await snap("05-alias", dlg),
  );
  await clearError();
  await choose("引用 数量/库存 默认", "");
  assert.equal(await df("数量/库存 默认").inputValue(), "10.5");
  await db("新建集合").click();
  await set("集合名称", "试验");
  for (const type of ["boolean", "string", "number", "color"])
    await choose("新变量类型", type);
  await db("创建变量").click();
  const next = dlg.locator('input[aria-label^="变量名称"]').first();
  await next.fill("临时色");
  await next.press("Enter");
  await db("删除变量 临时色").click();
  await db("删除集合").click();
  assert.equal(await df("集合名称").inputValue(), "结算");
  record("新建、改名、删除集合和变量", "无引用的临时内容可删除，返回结算");
  await db("样式").click();
  for (const kind of ["paint", "stroke", "text", "effect", "grid"]) {
    await choose("新建样式类型", kind);
    await db("新建样式").click();
    await tick();
    const name = await df("样式名称").inputValue();
    switch (kind) {
      case "paint":
        await choose("样式属性 fillBlendMode", "multiply");
        await choose("填充类型", "linear");
        assert.equal(await set("色标 1 HEX", "112244"), "112244");
        await db("添加填充层").click();
        await set("填充层 1 HEX", "BB448080");
        await db("应用样式").click();
        await tick();
        const bg = await p
          .locator('.editor-canvas [data-node-id="Home"]')
          .evaluate((el) => getComputedStyle(el).backgroundImage);
        assert.match(bg, /17, 34, 68/);
        assert.match(bg, /187, 68, 128/);
        await db("从选区更新样式").click();
        await db("删除样式").click();
        assert.match(await alert.innerText(), /首页|iPhone 16/);
        record(
          "渐变叠加、应用并尝试删除被引用样式",
          await alert.innerText(),
          await snap("06-protected-paint", dlg),
        );
        await clearError();
        break;
      case "stroke":
        await choose("样式属性 strokeBlendMode", "screen");
        for (const side of ["上边宽度", "右边宽度", "下边宽度", "左边宽度"])
          assert.equal(await set(side, "3"), "3");
        assert.equal(await set("上边宽度", ""), "");
        await db("添加描边层").click();
        await set("描边层 1 HEX", "112233");
        break;
      case "text":
        await set("样式属性 fontSize", "18");
        await choose("样式属性 fontStyle", "italic");
        await choose("样式属性 textDecoration", "underline");
        await set("样式属性 lineHeight", "25");
        break;
      case "effect": {
        await db("添加样式阴影").click();
        const count = await dlg.locator(".style-shadow").count();
        await db("删除样式阴影 " + count).click();
        assert.equal(await dlg.locator(".style-shadow").count(), count - 1);
        break;
      }
      case "grid":
        await set("样式属性 columns", "4");
        const summary = dlg.locator(".breakpoint-editor summary");
        await summary.click();
        await db("添加断点").click();
        await set("断点 1 最大宽度", "720");
        await set("断点 1 列数", "2");
        assert.equal(await df("断点 1 列数").inputValue(), "2");
        record(
          "断点展开、添加、填写",
          "断点宽度 720，2 列",
          await snap("07-breakpoint", dlg),
        );
        await db("移除断点 1").click();
        assert.equal(await df("断点 1 列数").count(), 0);
        await summary.click();
        break;
    }
    assert.equal(await alert.count(), 0);
    record("新建并修改 " + name, "未见校验错误", await snap("07-" + kind, dlg));
  }
  await db("变量").click();
  const [dl] = await Promise.all([
    p.waitForEvent("download"),
    db("导出设计系统").click(),
  ]);
  const bytes = readFileSync(await dl.path());
  const json = JSON.parse(bytes);
  assert.equal(Object.keys(json.system.variables).length, 8);
  assert.equal(Object.keys(json.system.styles).length, 5);
  const send = async (buffer) => {
    const [chooser] = await Promise.all([
      p.waitForEvent("filechooser"),
      db("导入设计系统").click(),
    ]);
    await chooser.setFiles({
      name: "本地体系.json",
      mimeType: "application/json",
      buffer,
    });
    await tick();
  };
  await send(Buffer.from("{}"));
  await alert.waitFor();
  record("无效导入", await alert.innerText());
  await clearError();
  await send(bytes);
  assert.equal(await alert.count(), 0);
  await db("添加 Forma 基础体系").click();
  await tick();
  record(
    "导出重导和基础体系",
    await dlg.locator(".ds-footer").innerText(),
    await snap("08-imported", dlg),
  );
  const head = await dlg.locator(".ds-header strong").boundingBox();
  await p.mouse.move(head.x + 10, head.y + 6);
  await p.mouse.down();
  await p.mouse.move(1436, 619, { steps: 5 });
  await p.mouse.up();
  await tick();
  const box = await dlg.boundingBox();
  assert.ok(box.x + box.width <= 1440 && box.y + box.height <= 620);
  record("短窗拖到右下角", "窗口没有越界", await snap("09-clamp", p));
  await p.keyboard.press("Escape");
  await tick();
  assert.equal(await dlg.count(), 0);
  await b("变量与样式").click();
  await dlg.waitFor();
  await db("关闭变量与样式").click();
  assert.equal(await dlg.count(), 0);
  record("Esc 关闭与重新打开", "原型入口和主工具栏入口均可用");
};

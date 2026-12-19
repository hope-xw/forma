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
  focus,
  state,
  options,
  p,
  tmp,
  doc,
  assert,
}) => {
  const dlg = p.getByRole("dialog", { name: "变量与样式" }),
    db = (n) => b(n, dlg),
    df = (n) => f(n, dlg);
  const foot = () => dlg.locator(".ds-footer").innerText(),
    rowcount = () => dlg.locator(".variable-table tbody tr").count(),
    open = async () => {
      await b("管理原型变量").click();
      await dlg.waitFor();
      await tick();
    };
  const alert = () => dlg.locator(".ds-error").allInnerTexts();
  await open();
  record(
    "管理原型变量",
    "从原型标题右侧图标打开",
    "弹层 " +
      (await dlg.getAttribute("aria-label")) +
      "，页脚 " +
      (await foot()) +
      "。变量类型、布尔值和别名选择器无下拉标记，布尔显示 True / False，与原型的真 / 假不同",
    "问题",
    await snap("50-variables", p),
  );
  const search = df("搜索变量或样式");
  await search.fill("库存");
  record("搜索变量或样式", "键入库存", "剩余 " + (await rowcount()) + " 行");
  await search.clear();
  for (const n of ["状态", "数量", "文案", "颜色", "全部变量"]) {
    await dlg
      .getByRole("button", { name: new RegExp("^" + n) })
      .first()
      .click();
    record("分组 · " + n, "点击左侧分组", "显示 " + (await rowcount()) + " 行");
  }
  await db("添加模式").click();
  record(
    "添加模式",
    "点加号",
    "列名 " +
      (await df("模式名称 Mode 2").inputValue()) +
      "，库存复制为 " +
      (await df("数量/库存 Mode 2").inputValue()),
  );
  await df("模式名称 Mode 2").fill("深色");
  await df("模式名称 Mode 2").press("Enter");
  record(
    "模式名称",
    "Mode 2 改名深色",
    "表头读回 " + (await df("模式名称 深色").inputValue()),
  );
  await db("设为默认 深色").click();
  record(
    "设为默认",
    "点击深色模式菱形按钮",
    "深色列删除禁用 " +
      (await db("删除模式 深色").isDisabled()) +
      "，原默认列禁用 " +
      (await db("删除模式 默认").isDisabled()),
    "通过",
    await snap("51-modes", dlg),
  );
  await db("设为默认 默认").click();
  await db("删除模式 深色").click();
  record(
    "删除模式",
    "切回原默认后删除新增列",
    "剩余列数 " + (await dlg.locator(".mode-heading").count()),
  );
  await df("变量名称 数量/库存").click();
  await tick();
  record(
    "变量行",
    "点击变量名称",
    "右侧详情可见 " + (await dlg.locator(".variable-detail").isVisible()),
    "通过",
    await snap("52-detail", dlg),
  );
  for (const [k, v] of [
    ["变量描述", "剩余商品数量"],
    ["变量代码名称", "stockCount"],
    ["Web (CSS) 代码语法", "--stock"],
    ["React 代码语法", "tokens.stock"],
    ["iOS 代码语法", "Store.stock"],
    ["Android 代码语法", "R.integer.stock"],
  ])
    record(
      k,
      "填入 " + v + " 后回车",
      "读回 " + (await edit(k, v, "Enter", dlg)),
    );
  const scope = dlg.locator(".scope-list label");
  for (let i = 0; i < (await scope.count()); i++) {
    const c = scope.nth(i),
      label = await c.innerText();
    await c.click();
    const yes = await c.locator("input").isChecked();
    record(
      "作用域 · " + label,
      "尝试勾选该属性",
      "勾选 " +
        yes +
        "。" +
        (yes ? "" : "错误提示 " + (await alert()).join(" ")),
      yes ? "通过" : "问题",
      label === "不透明度" ? "56-invalid-scope.png" : undefined,
    );
    if (!yes && (await db("清除设计系统错误").isVisible())) {
      if (label === "不透明度") await snap("56-invalid-scope", dlg);
      await db("清除设计系统错误").click();
    }
  }
  await db("重置变量作用域").click();
  record(
    "重置变量作用域",
    "点全部",
    "勾选项数 " +
      (await dlg.locator(".scope-list input:checked").count()) +
      "，全部以零勾选表示，与用户直觉冲突",
    "问题",
    await snap("53-scope", dlg),
  );
  await db("关闭变量详情").click();
  record(
    "关闭变量详情",
    "点详情关闭",
    "右侧详情剩 " + (await dlg.locator(".variable-detail").count()) + " 个",
  );
  record(
    "数值变量输入",
    "清空非零库存并按 Enter",
    "原 3 变成 " +
      (await edit("数量/库存 默认", "", "Enter", dlg)) +
      "，清空直接写零，原型条件数值清空则恢复旧值",
    "问题",
  );
  await db("撤销设计系统修改").click();
  record(
    "撤销设计系统修改",
    "撤销清空",
    "库存恢复为 " + (await df("数量/库存 默认").inputValue()),
  );
  await db("重做设计系统修改").click();
  record(
    "重做设计系统修改",
    "恢复清空",
    "库存为 " + (await df("数量/库存 默认").inputValue()),
  );
  await db("撤销设计系统修改").click();
  record(
    "布尔变量输入",
    "状态/已登录改为假",
    "选择器为 " + (await select("状态/已登录 默认", "false", dlg)),
  );
  record(
    "文本变量输入",
    "将默认标题改为省市",
    "读回 " + (await edit("文案/标题 默认", "省市", "Enter", dlg)),
  );
  record(
    "颜色变量 HEX",
    "填入 abc123",
    "读回 " + (await edit("颜色/品牌色 默认 HEX", "abc123", "Enter", dlg)),
  );
  await db("编辑颜色/品牌色 默认颜色").click();
  await p.locator(".color-popover").waitFor();
  record(
    "颜色变量色块",
    "点颜色/品牌色的色块",
    "在变量对话框上出现 " +
      (await p.locator(".color-popover").getAttribute("aria-label")),
    "通过",
    await snap("54-color-on-modal", p),
  );
  await p.keyboard.press("Escape");
  await tick();
  record(
    "颜色弹窗 Esc",
    "在变量对话框上层按 Esc",
    "颜色弹层剩 " +
      (await p.locator(".color-popover").count()) +
      "、变量对话框剩 " +
      (await dlg.count()),
  );
  if (!(await dlg.count())) await open();
  await select("引用 数量/库存 默认", "price", dlg);
  record(
    "引用变量",
    "将库存引用到单价",
    "显示标签 " + (await dlg.locator(".alias-chip").first().innerText()),
    "通过",
    await snap("55-alias", dlg),
  );
  await select("引用 数量/库存 默认", "", dlg);
  record(
    "解除引用",
    "选择解除引用",
    "库存写入 " + (await df("数量/库存 默认").inputValue()),
  );
  const types = [];
  for (const t of ["boolean", "string", "number", "color"])
    types.push(await select("新变量类型", t, dlg));
  record("新变量类型", "切换四种类型", "当前项依次为 " + types.join("、"));
  await db("创建变量").click();
  record(
    "创建变量",
    "以颜色类型新建变量",
    "名称 " +
      (await df("变量名称 颜色/New 1").inputValue()) +
      "，页脚 " +
      (await foot()),
  );
  await df("变量名称 颜色/New 1").fill("颜色/品牌辅色");
  await df("变量名称 颜色/New 1").press("Enter");
  record(
    "变量名称",
    "改为颜色/品牌辅色",
    "读回 " + (await df("变量名称 颜色/品牌辅色").inputValue()),
  );
  await db("删除变量 颜色/品牌辅色").click();
  record(
    "删除变量",
    "删除临时未引用变量",
    "表格剩 " + (await rowcount()) + " 行",
  );
  await db("新建集合").click();
  record(
    "新建集合",
    "点集合标题右侧加号",
    "新集合 " + (await df("集合名称").inputValue()),
  );
  record(
    "集合名称",
    "改名为临时集合",
    "读回 " + (await edit("集合名称", "临时集合", "Enter", dlg)),
  );
  await db("删除集合").click();
  record(
    "删除集合",
    "删除临时空集合",
    "回到 " + (await df("集合名称").inputValue()),
  );
  await dlg.locator(".collection-item").first().click();
  record("集合行", "点结算", "当前集合 " + (await df("集合名称").inputValue()));
  await db("样式").click();
  record(
    "样式页签",
    "从变量切换为样式",
    "类型控件可见 " + (await df("新建样式类型").isVisible()),
  );
  const styles = [];
  for (const kind of ["paint", "stroke", "text", "effect", "grid"]) {
    const k = await select("新建样式类型", kind, dlg);
    styles.push(k);
    await db("新建样式").click();
    await tick();
    record(
      "新建样式 · " + k,
      "选择 " + k + " 后新建",
      "选中 " + (await df("样式名称").inputValue()),
    );
  }
  record("新建样式类型", "选择全部五个类型", "类型依次为 " + styles.join("、"));
  await db("颜色样式 1").click();
  record(
    "样式行",
    "选择第一项颜色样式",
    "选中 " + (await df("样式名称").inputValue()),
    "通过",
    await snap("57-styles", dlg),
  );
  record(
    "样式名称",
    "改为临时填充",
    "写入 " + (await edit("样式名称", "临时填充", "Enter", dlg)),
  );
  record(
    "样式描述",
    "输入临时描述",
    "写入 " + (await edit("样式描述", "临时描述", "Enter", dlg)),
  );
  record(
    "样式填充 HEX",
    "将样式颜色改为 #354657",
    "读回 " + (await edit("样式填充 HEX", "354657", "Enter", dlg)),
  );
  await db("应用样式").click();
  await tick();
  record(
    "应用样式",
    "将当前颜色样式应用给选中画板",
    "错误提示 " +
      JSON.stringify(await alert()) +
      "，对话框可见 " +
      (await dlg.isVisible()) +
      "。未核对导出结果",
    "部分",
  );
  await db("从选区更新样式").click();
  await tick();
  record(
    "从选区更新样式",
    "用当前画板刷新样式",
    "色值 " + (await df("样式填充 HEX").inputValue()),
  );
  await db("删除样式").click();
  await tick();
  record(
    "删除样式",
    "删除已应用的临时颜色样式",
    "页脚 " +
      (await foot()) +
      "，提示 " +
      JSON.stringify(await alert()) +
      "。已有引用时错误未指出引用位置",
    "问题",
    await snap("59-style-error", dlg),
  );
  if (await db("清除设计系统错误").isVisible())
    await db("清除设计系统错误").click();
  await db("变量").click();
  record("变量页签", "从样式切回变量", "表格行数 " + (await rowcount()));
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    db("导出设计系统").click(),
  ]);
  const content = (await import("node:fs")).readFileSync(await download.path());
  record(
    "导出设计系统",
    "导出本次合成变量为 JSON",
    "文件 " +
      download.suggestedFilename() +
      "，变量数 " +
      Object.keys(JSON.parse(content).system.variables).length,
  );
  const submit = async (buffer) => {
    const [c] = await Promise.all([
      p.waitForEvent("filechooser"),
      db("导入设计系统").click(),
    ]);
    await c.setFiles({
      name: "synthetic.json",
      mimeType: "application/json",
      buffer,
    });
    await tick();
  };
  await submit(Buffer.from("{}"));
  await dlg.locator(".ds-error").waitFor();
  record(
    "导入设计系统 · 无效文件",
    "选择空对象 JSON",
    "提示 " + (await alert()).join(" "),
  );
  await db("清除设计系统错误").click();
  record(
    "清除设计系统错误",
    "点错误旁的关闭",
    "余 " + (await alert()).length + " 项",
  );
  await submit(content);
  record(
    "导入设计系统",
    "重选刚导出的合成 JSON",
    "页脚 " + (await foot()) + "，错误 " + JSON.stringify(await alert()),
  );
  await db("添加 Forma 基础体系").click();
  await tick();
  record(
    "添加 Forma 基础体系",
    "点击左侧添加",
    "页脚 " +
      (await foot()) +
      "，当前集合 " +
      (await df("集合名称").inputValue()),
  );
  const d = await dlg.locator(".ds-header strong").boundingBox();
  await p.mouse.move(d.x + 6, d.y + 6);
  await p.mouse.down();
  await p.mouse.move(1438, 909, { steps: 5 });
  await p.mouse.up();
  await tick();
  const rect = await dlg.boundingBox();
  record(
    "变量弹层拖动",
    "拖动标题至窗口最右下角",
    "右侧、底部留白分别为 " +
      (1440 - rect.x - rect.width) +
      "、" +
      (912 - rect.y - rect.height) +
      " px",
    "通过",
    await snap("58-drag", p),
  );
  await p.keyboard.press("Escape");
  await tick();
  record(
    "变量弹层 Esc",
    "拖动后按 Esc",
    "弹层个数 " + (await dlg.count()) + "，焦点 " + (await focus()),
  );
  if (!(await dlg.count())) await open();
  await db("关闭变量与样式").click();
  await tick();
  record(
    "关闭变量与样式",
    "点弹层右上角关闭",
    "弹层个数 " + (await dlg.count()) + "，焦点 " + (await focus()),
  );
};

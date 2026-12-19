// Local browser contexts are isolated from the user's profile. Network requests stay on the local editor.
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
import { strict as assert } from "node:assert";
import { tsImport } from "tsx/esm/api";
import { writeFile, mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
const root = resolve(
  process.env.WORKSPACE_OUTPUT || "output/interface-delivery/workspace",
);
await mkdir(root, { recursive: true });
const origin = new URL(process.env.FORMA_URL || "http://127.0.0.1:5342/");
if (!["127.0.0.1", "localhost"].includes(origin.hostname))
  throw Error("Local editor required");
const { createNode, parseDocument } = await tsImport(
  "../../../../../src/domain/document.ts",
  import.meta.url,
);
const layer = (id, type, x, y, width, height, parent = "board") => {
  const node = createNode(type, parent);
  Object.assign(node, { id, name: id });
  Object.assign(node.style, { x, y, width, height });
  return node;
};
const doc = parseDocument({
  schemaVersion: 1,
  id: "playground",
  name: "入口复验",
  tokens: {},
  revision: 0,
  nodes: [
    layer("board", "frame", 60, 60, 760, 520, null),
    layer("A", "rectangle", 56, 62, 160, 120),
    layer("B", "ellipse", 105, 100, 150, 100),
    layer("C", "rectangle", 324, 310, 144, 82),
    layer("headline", "text", 310, 46, 205, 54),
  ],
});
const b = await launchQaBrowser("chromium");
async function scenario(group, run) {
  if (
    process.env.GROUPS_TO_RUN &&
    !process.env.GROUPS_TO_RUN.split(",").includes(group)
  )
    return;
  const p = await b.newPage({
    viewport: { width: 1390, height: 790 },
    acceptDownloads: true,
  });
  const save = await observeUiIcons(p.context(), "workspace-" + group);
  const errors = [],
    cases = [];
  p.on("pageerror", (error) => errors.push(error.message));
  p.setDefaultTimeout(3600);
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin.origin
      ? r.continue()
      : r.abort(),
  );
  const app = p.locator(".app:visible"),
    left = app.locator(".left-panel"),
    panel = app.locator(".right-panel"),
    canvas = app.locator(".editor-canvas");
  const btn = (name, scope = p) =>
    scope.getByRole("button", { name, exact: true });
  const field = (name, scope = p) => scope.getByLabel(name, { exact: true });
  const row = (id) => left.locator('[data-layer-id="' + id + '"] .layer-main');
  const layer = (id) =>
    app.locator('.canvas-stage [data-node-id="' + id + '"]').first();
  const count = () => app.locator(".canvas-stage [data-node-id]").count();
  const select = async (...ids) => {
    for (const [i, id] of ids.entries()) {
      if (!(await row(id).count()))
        await left.locator('[data-layer-id="board"] .tree-toggle').click();
      await row(id).click({ modifiers: i ? ["ControlOrMeta"] : [] });
    }
  };
  const settle = () => p.waitForTimeout(175);
  const shot = async (name) => {
    await settle();
    await p.screenshot({
      path: resolve(root, group + "-" + name + ".png"),
      animations: "disabled",
    });
  };
  const esc = () => p.keyboard.press("Escape");
  const step = async (action, op) => {
    let record;
    try {
      const observed = await op();
      record = { action, observed, status: "通过" };
    } catch (error) {
      const message = String(error.stack).slice(0, 560);
      record = { action, observed: message, status: "待核" };
      await shot("error" + cases.length).catch(() => {});
      await esc().catch(() => {});
      await esc().catch(() => {});
      process.exitCode = 1;
    }
    console.log(
      group,
      record.status,
      action,
      record.observed?.toString().slice(0, 125),
    );
    cases.push(record);
  };
  const pick = async (trigger) => {
    const ticket = p.waitForEvent("filechooser");
    await trigger.click();
    const chooser = await ticket;
    await chooser.setFiles([]);
    return "已唤起文件选择，未导入";
  };
  const download = async (trigger) => {
    const ticket = p.waitForEvent("download", { timeout: 10000 });
    await trigger.click();
    const dl = await ticket;
    const bytes = await readFile(await dl.path());
    assert.ok(bytes.length > 0);
    return dl.suggestedFilename() + " · " + bytes.length + " B";
  };
  try {
    await p.goto(new URL("?editor=1", origin).href);
    await app.locator('[data-testid="design-file-input"]').setInputFiles(
      {
        name: "playground.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      },
      { timeout: 20000 },
    );
    await row("board").waitFor({ timeout: 12000 });
    await settle();
    await run({
      p,
      app,
      left,
      panel,
      canvas,
      btn,
      field,
      row,
      layer,
      count,
      select,
      settle,
      shot,
      esc,
      step,
      pick,
      download,
    });
    await settle();
  } catch (error) {
    errors.push(String(error.stack));
    process.exitCode = 1;
  } finally {
    if (errors.length) {
      console.log("errors", errors);
      process.exitCode = 1;
    }
    save();
    await writeFile(
      resolve(root, group + ".json"),
      JSON.stringify({ group, cases, errors }, null, 2) + "\n",
    );
    await p.close();
  }
}
try {
  await scenario(
    "tools",
    async ({
      p,
      app,
      panel,
      canvas,
      btn,
      field,
      count,
      select,
      settle,
      shot,
      esc,
      step,
      pick,
    }) => {
      const bar = app.getByRole("toolbar", { name: "画布绘图工具栏" });
      const choose = async (menu, name, save = false) => {
        await btn(menu, bar).click();
        const options = bar.getByRole("menuitemradio");
        await options.first().waitFor();
        await settle();
        if (save) await shot(name);
        const option = options.filter({ hasText: name });
        await option.click();
        await options.first().waitFor({ state: "hidden" });
        const active = bar.locator("button.selected-tool").first();
        const result = await active.getAttribute("aria-label");
        await active.click();
        return result;
      };
      const r = await canvas.boundingBox(),
        x = r.x + r.width * 0.55,
        y = r.y + r.height * 0.49;
      const drag = async () => {
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(x + 38, y + 8, { steps: 4 });
        await p.mouse.move(x + 88, y + 48, { steps: 6 });
        await p.mouse.up();
      };
      await select("A");
      await step("移动与缩放工具 / 比例缩放", async () => {
        const name = await choose("移动与缩放工具", "比例缩放", true);
        const input = field("缩放倍率", panel);
        await input.fill("0");
        await input.press("Enter");
        const error = await panel.locator(".fp-scale-note.is-warn").innerText();
        assert.match(error, /0.01.*100/);
        await input.fill("2");
        await input.press("Enter");
        await settle();
        await btn("撤销").click();
        return name + "，非法倍率提示 " + error + "。2 倍后撤销";
      });
      await step("移动与缩放工具 / 抓手", async () => {
        const name = await choose("移动与缩放工具", "抓手");
        const pos = async () =>
          (
            await app
              .locator('.canvas-stage [data-node-id="board"]')
              .first()
              .boundingBox()
          ).x;
        const before = await pos();
        await drag();
        await settle();
        const after = await pos();
        assert.ok(Math.abs(after - before) > 20);
        return name + "，画板移动 " + Math.round(after - before) + " px";
      });
      await step("移动与缩放工具 / 选择", async () => {
        const name = await choose("移动与缩放工具", "选择");
        await btn("适应全部内容").click();
        return name;
      });
      for (const [menu, names] of [
        ["画板与分区工具", ["画板", "分区", "切片"]],
        ["形状工具", ["矩形", "椭圆", "直线", "多边形", "星形"]],
        ["矢量绘图工具", ["钢笔", "铅笔"]],
        ["文本工具", ["文本"]],
      ]) {
        for (const [index, name] of names.entries())
          await step(menu + " / " + name, async () => {
            const before = await count();
            const active =
              name === "文本"
                ? (await btn("绘制文本 T", bar).click(), "绘制文本 T")
                : await choose(menu, name, index === 0);
            if (name === "钢笔") {
              await p.mouse.click(x, y);
              await p.mouse.click(x + 66, y + 17);
              await p.mouse.click(x + 72, y + 87);
              await p.keyboard.press("Enter");
            } else await drag();
            await settle();
            if (name === "文本") {
              await p.keyboard.type("Forma");
              await esc();
              await settle();
            }
            const after = await count();
            assert.ok(after > before, active + " " + before + " -> " + after);
            await esc();
            await btn("撤销").click();
            await settle();
            if (name === "文本" && (await count()) > before)
              await btn("撤销").click();
            assert.equal(await count(), before);
            return (
              active +
              "，画布图层数 " +
              before +
              " → " +
              after +
              "，撤销后 " +
              before
            );
          });
      }
      await step("置入图像或 SVG", () => pick(btn("置入图像或 SVG", bar)));
      for (const name of [
        "评论工具 C",
        "Touch Edit 图钉局改",
        "AI 画布对话",
        "切换开发模式",
      ]) {
        await step(name, async () => {
          const trigger = btn(name, bar);
          await trigger.click();
          await settle();
          const state = await trigger.evaluate((e) =>
            [e.className, e.getAttribute("aria-pressed")].join(" "),
          );
          const panels = await p
            .locator(
              "[role=dialog]:visible, textarea:visible, .fp-dev-mode-panel:visible",
            )
            .evaluateAll((es) =>
              es.map((e) => e.getAttribute("aria-label") || e.className),
            );
          if (name === "切换开发模式") await trigger.click();
          else await esc();
          return [state, ...panels].join(" / ");
        });
      }
    },
  );
  await scenario(
    "context",
    async ({
      p,
      app,
      btn,
      field,
      canvas,
      row,
      layer,
      count,
      select,
      settle,
      shot,
      esc,
      step,
    }) => {
      const menu = app.locator(".context-backdrop [role=menu]");
      const command = async (title, sub, ids = ["A", "B", "C"]) => {
        await select(...ids);
        await row(ids[0]).click({ button: "right" });
        await settle();
        await menu.locator('[data-category="' + title + '"]').click();
        await settle();
        const submenu = menu.locator(".context-cascade-submenu");
        const options = await submenu
          .locator("button[role=menuitem] > span:first-child")
          .allTextContents();
        if (title === "布尔运算" || title === "复制为") await shot(title);
        await submenu
          .locator("button")
          .filter({ hasText: sub })
          .first()
          .click();
        await settle();
        assert.ok(!(await menu.isVisible()));
        return options.join("、");
      };
      for (const [title, sub] of [
        ["排列", "置于顶层"],
        ["组织", "编组"],
        ["布尔运算", "形状联集"],
        ["对齐与分布", "左对齐"],
        ["图层与样式", "隐藏"],
        ["复制为", "复制样式"],
      ]) {
        await step("图层右键 / " + title + " / " + sub, async () => {
          const before = await count();
          const names = await command(title, sub);
          const after = await count();
          if (title !== "复制为") {
            await btn("撤销").click();
            await settle();
            assert.equal(await count(), before);
          }
          return names + "；执行后图层数 " + after;
        });
      }
      await step("画布右键 / 选择重叠图层", async () => {
        const r = await layer("B").boundingBox();
        await p.mouse.click(r.x + 30, r.y + 25, { button: "right" });
        await menu.locator('[data-category="选择重叠图层"]').click();
        await settle();
        await shot("overlap");
        const chosen = menu.getByRole("menuitem", {
          name: "选取 A",
          exact: true,
        });
        await chosen.click();
        const x = await field("X", app.locator(".right-panel")).inputValue();
        assert.equal(x, "56");
        return "选取 A，X = " + x;
      });
      await step("画布空白右键 / 视图 / 缩放至 100%", async () => {
        const r = await canvas.boundingBox();
        await p.mouse.click(r.x + 9, r.y + r.height - 12, { button: "right" });
        await menu.locator('[data-category="视图"]').click();
        await settle();
        await shot("view");
        await menu
          .locator(".context-cascade-submenu button")
          .filter({ hasText: "缩放至 100%" })
          .click();
        await settle();
        return app.locator(".zoom-readout").innerText();
      });
    },
  );
  await scenario(
    "files",
    async ({ p, app, btn, field, step, settle, esc, shot, pick, download }) => {
      const trigger = app.locator('summary[aria-label="文件菜单"]');
      const menu = trigger.locator("..");
      const entry = async (text) => {
        if (!(await menu.evaluate((el) => el.open))) await trigger.click();
        const item = menu.locator("button").filter({ hasText: text }).first();
        await item.scrollIntoViewIfNeeded();
        await settle();
        return item;
      };
      await step("文件菜单 / 最近打开", async () => {
        await shot("before");
        const item = await entry("最近打开");
        await shot("menu");
        await item.click();
        const recent = p.getByRole("menu", { name: "最近打开" });
        await recent.waitFor();
        const n = await recent.getByRole("menuitem").count();
        await shot("recent");
        await esc();
        await esc();
        return "最近打开下拉 " + n + " 个菜单项";
      });
      for (const title of [
        "打开设计文件",
        "替换当前设计",
        "从 React 工程回写设计稿",
        "更新已有 React 工程",
      ])
        await step("文件菜单 / " + title, async () => pick(await entry(title)));
      for (const title of [
        "保存设计文件",
        "保存本地副本",
        "导出整个文件为 React 项目",
        "下载存储备份",
      ])
        await step("文件菜单 / " + title, async () =>
          download(await entry(title)),
        );
      for (const [title, close] of [
        ["浏览本机文件", "关闭本机文件"],
        ["颜色配置", "关闭颜色配置"],
        ["批量导出切片与资源", "关闭批量导出"],
        ["设计规范校验", "关闭设计规范校验"],
        ["版本日志", null],
      ]) {
        await step("文件菜单 / " + title, async () => {
          await (await entry(title)).click();
          await settle();
          if (title === "浏览本机文件") {
            await btn("列表视图").click();
            await btn("网格视图").click();
            const search = field("搜索文件");
            await search.fill("入口复验");
            await btn("清空搜索").click();
          }
          if (close) {
            await btn(close).waitFor();
            await shot(title);
            await btn(close).click();
            await btn(close).waitFor({ state: "hidden" });
            return "出现并关闭" + title;
          }
          const titleText = await p
            .locator("[role=dialog]:visible")
            .first()
            .innerText();
          await esc();
          return titleText.slice(0, 40);
        });
      }
      await step("文件菜单 / 切换界面主题", async () => {
        const before = await app.getAttribute("data-theme");
        await (await entry("界面主题")).click();
        const after = await app.getAttribute("data-theme");
        assert.notEqual(before, after);
        return before + " → " + after;
      });
      await step("文件菜单 / 新建空白文件", async () => {
        await (await entry("新建空白文件")).click();
        await settle();
        return (
          (await p.locator("[role=dialog]:visible").count()) +
          " 个弹窗，" +
          (await p
            .locator(".app:visible .canvas-stage [data-node-id]")
            .count()) +
          " 个画布图层"
        );
      });
    },
  );
  await scenario(
    "layers",
    async ({
      p,
      app,
      left,
      panel,
      btn,
      field,
      step,
      row,
      select,
      settle,
      shot,
      count,
      esc,
      pick,
    }) => {
      const leftBtn = (n) => btn(n, left);
      await step("图层面板 / 收起再展开", async () => {
        await btn("图层与资源面板").click();
        await leftBtn("图层").waitFor({ state: "hidden" });
        await btn("图层与资源面板").click();
        await leftBtn("图层").waitFor();
        return "隐藏、恢复";
      });
      await step("图层面板 / 折叠与展开图层", async () => {
        await leftBtn("折叠图层").click();
        await row("A").waitFor({ state: "hidden" });
        await select("A");
        return "折叠后展开并选中 A";
      });
      for (const [start, end] of [
        ["锁定图层", "解锁图层"],
        ["隐藏图层", "显示图层"],
      ]) {
        await step("图层行 / " + start, async () => {
          const target = left.locator('[data-layer-id="A"]');
          await target.hover();
          await btn(start, target).click();
          await btn(end, target).click();
          return start + " → " + end;
        });
      }
      await step("图层面板 / 匹配图层", async () => {
        await select("A");
        await leftBtn("选择匹配图层").click();
        await settle();
        await shot("matches");
        return (await panel.innerText()).slice(0, 54);
      });
      await step("图层面板 / 分类筛选", async () => {
        await leftBtn("筛选图层类型").click();
        const values = [];
        for (const title of ["画板", "文本", "矢量", "组件", "全部"]) {
          await leftBtn(title).click();
          await settle();
          values.push([title, await left.locator("[data-layer-id]").count()]);
        }
        return values;
      });
      await step("图层面板 / 搜索和清空", async () => {
        const query = field("搜索图层", left);
        await query.fill("headline");
        await row("headline").waitFor();
        assert.ok(!(await row("A").count()));
        await shot("filter");
        await query.fill("");
        return "关键字 headline 匹配文本，清空后恢复";
      });
      await step("图层面板 / 添加画板", async () => {
        const before = await count();
        await leftBtn("添加画板").click();
        await settle();
        assert.ok((await count()) > before);
        await btn("撤销").click();
        return "新增画板并撤销";
      });
      await step("页面列表 / 收起和展开", async () => {
        await leftBtn("收起页面列表").click();
        await leftBtn("展开页面列表").click();
        return "切换后恢复";
      });
      await step("页面列表 / 新建并切回首页", async () => {
        const pages = left.locator(".page-name"),
          before = await pages.count();
        await leftBtn("新建页面").click();
        await settle();
        await esc();
        await settle();
        const after = await pages.count();
        assert.ok(after > before);
        await pages.first().click();
        return before + " → " + after + " 页，切回原页";
      });
      await step("图层面板 / 导入设计文件", () =>
        pick(leftBtn("导入设计文件")),
      );
      for (const title of ["操作", "变量与样式", "打开移动设计样例"]) {
        await step("图层面板 / " + title, async () => {
          await leftBtn(title).click();
          await settle();
          await shot(title);
          if (title === "打开移动设计样例") {
            await left
              .locator(".page-name")
              .filter({ hasText: "Soundspace" })
              .waitFor({ timeout: 10000 });
            return await left.locator(".page-name").allTextContents();
          }
          const portals = await p
            .locator("[role=dialog]:visible,[role=menu]:visible")
            .evaluateAll((els) =>
              els.map(
                (e) => e.getAttribute("aria-label") || e.innerText.slice(0, 24),
              ),
            );
          await esc();
          return portals;
        });
      }
    },
  );
  await scenario(
    "assets",
    async ({
      p,
      app,
      left,
      btn,
      step,
      field,
      select,
      settle,
      shot,
      esc,
      download,
      pick,
      count,
    }) => {
      await select("A");
      const action = (n) => btn(n, left);
      await action("资源").click();
      await action("组件库管理").waitFor({ timeout: 12000 });
      await step("资源 / 分类、外观与搜索", async () => {
        const category = field("组件分类", left);
        await category.selectOption({ index: 1 });
        const label = await category.inputValue();
        await category.selectOption({ index: 0 });
        await field("资源外观", left).selectOption("Dark");
        await field("搜索组件", left).fill("按钮");
        await settle();
        const matches = await left.locator(".component-card").count();
        assert.ok(matches > 0);
        await shot("match");
        await action("清空组件搜索").click();
        return label + "，深色，按钮 " + matches + " 条";
      });
      await step("资源 / 列表与网格两种视图", async () => {
        await action("切换为列表视图").click();
        await action("切换为网格视图").click();
        return "列表 → 网格";
      });
      await step("资源 / 预览参数后插入组件", async () => {
        await action("查看 按钮 Button").click();
        const detail = field("组件详情");
        await detail.waitFor();
        const variant = detail.locator('select[aria-label^="预览 "]');
        const changes = [];
        for (const input of await variant.all())
          if ((await input.locator("option").count()) > 1) {
            await input.selectOption({ index: 1 });
            changes.push([
              await input.getAttribute("aria-label"),
              await input.inputValue(),
            ]);
          }
        await shot("detail");
        const before = await count();
        await btn("插入组件", detail).click();
        await settle();
        const after = await count();
        assert.ok(after > before);
        await esc();
        await btn("撤销").click();
        return { changes, before, after };
      });
      await step("资源 / 页面与规范", async () => {
        const options = [];
        for (const [name, query] of [
          ["页面", "模板体系"],
          ["规范", "规范体系"],
        ]) {
          await action(name).click();
          const selector = field(query, left);
          for (const option of await selector.locator("option").all()) {
            const label = await option.textContent();
            await selector.selectOption({ label });
            options.push(label);
          }
          await shot(name);
        }
        await action("组件").click();
        return options;
      });
      await step("资源 / 导入组件库", () => pick(action("导入组件库")));
      await step("资源 / 组件库管理", async () => {
        await action("组件库管理").click();
        const dialog = p.getByRole("dialog", { name: "组件库管理" });
        await dialog.waitFor();
        await shot("library");
        const summary = await download(btn("导出 JSON", dialog).first());
        await btn("AI 说明书 · Forma Mobile", dialog).click();
        await shot("guide");
        await btn("返回组件库列表", dialog).click();
        for (const name of ["本文件与自定义", "在线订阅", "官方体系"]) {
          await dialog.getByRole("tab", { name, exact: true }).click();
          await settle();
          await shot(name);
        }
        await btn("关闭组件库管理").click();
        return "本地说明书、三页签及 " + summary;
      });
    },
  );
  await scenario("view", async ({ p, app, btn, step, settle, shot, esc }) => {
    const menu = app.getByRole("menu", { name: "缩放与视图选项" });
    const open = async () => {
      if (!(await menu.isVisible())) await btn("缩放与视图选项").click();
      await menu.waitFor();
    };
    await step("画布 / 缩小、放大、适应全部内容", async () => {
      const reads = [];
      for (const k of ["缩小", "放大", "适应全部内容"]) {
        await btn(k).click();
        await settle();
        reads.push(await app.locator(".zoom-readout").innerText());
      }
      return reads;
    });
    await step("视图菜单 / 快捷倍率", async () => {
      await open();
      await shot("presets");
      const presets = await menu
        .locator(".fp-view-preset-btn")
        .allTextContents();
      for (const label of presets) {
        await open();
        await menu
          .locator(".fp-view-preset-btn")
          .filter({ hasText: new RegExp("^" + label + "$") })
          .click();
        await settle();
        assert.equal(await app.locator(".zoom-readout").innerText(), label);
      }
      return presets;
    });
    await step("视图菜单 / 切换显示项目并恢复", async () => {
      await open();
      const labels = await menu
        .locator("[role=menuitemcheckbox] .fp-menu-label")
        .allTextContents();
      const switched = [];
      for (const label of labels.slice(0, 7)) {
        await open();
        const item = menu
          .getByRole("menuitemcheckbox")
          .filter({ hasText: label });
        const initial = await item.getAttribute("aria-checked");
        await item.click();
        await open();
        assert.notEqual(initial, await item.getAttribute("aria-checked"));
        await item.click();
        switched.push(label);
      }
      await esc();
      return switched;
    });
    await step("画布 / 标尺、智能吸附和小地图", async () => {
      for (const label of ["标尺与辅助线", "智能吸附对齐", "画布小地图"]) {
        await btn(label).click();
        await settle();
        await btn(label).click();
      }
      return "三组开关分别切换两次";
    });
  });
  await scenario(
    "header",
    async ({
      p,
      app,
      btn,
      field,
      select,
      settle,
      step,
      shot,
      esc,
      download,
    }) => {
      await select("board");
      for (const [label, close] of [
        ["动态视觉风格", "关闭风格滑块面板"],
        ["截图或草图逆向重构", "关闭截图草图重构对话框"],
        ["设计规范校验", "关闭设计规范校验"],
        ["画布评审评论", "关闭评论面板"],
        ["快捷键 ?", "关闭快捷键帮助"],
        ["代码", "关闭代码"],
        ["预览", "关闭预览"],
      ]) {
        await step("顶栏 / " + label, async () => {
          await btn(label).click();
          await btn(close).waitFor();
          await settle();
          const selected = [];
          if (label === "截图或草图逆向重构") {
            for (const option of await field("选择截图或草图重构模式")
              .locator("button")
              .all()) {
              await option.click();
              selected.push(await option.getAttribute("aria-label"));
            }
          } else if (label === "画布评审评论" || label === "代码") {
            const tablist = field(
              label === "代码" ? "代码文件" : "评论状态筛选",
            );
            for (const option of await tablist.getByRole("tab").all()) {
              await option.click();
              selected.push(await option.innerText());
            }
          }
          await shot(label.replace(" ?", ""));
          await btn(close).click();
          await btn(close).waitFor({ state: "hidden" });
          return (
            "打开并关闭" +
            (selected.length ? "，切换 " + selected.join(" / ") : "")
          );
        });
      }
      await step("顶栏 / 设计文件", () => download(btn("设计文件")));
      await step("顶栏 / 导出 React 项目", () =>
        download(btn("导出 React 项目")),
      );
      await step("顶栏 / 切换主题", async () => {
        const before = await app.getAttribute("data-theme");
        await btn(before === "dark" ? "切换浅色主题" : "切换深色主题").click();
        assert.notEqual(before, await app.getAttribute("data-theme"));
        return "已切换到 " + (await app.getAttribute("data-theme"));
      });
      await step("顶栏 / 本机工作空间", async () => {
        await btn("打开本机工作空间文件列表").click();
        await btn("关闭本机文件").click();
        return "打开并关闭本机文件浏览器";
      });
      await step("文件菜单 / 返回工作台首页", async () => {
        await app.locator('summary[aria-label="文件菜单"]').click();
        await btn("返回工作台首页").click();
        await p.locator(".workspace-home:visible").waitFor({ timeout: 8500 });
        await shot("home");
        return "可见工作台";
      });
    },
  );
  await scenario("mobile", async ({ p, app, btn, step, settle, shot }) => {
    await step("窄工作台 / 工作台导航", async () => {
      await app.locator('summary[aria-label="文件菜单"]').click();
      await btn("返回工作台首页").click();
      await p.locator(".workspace-home:visible").waitFor({ timeout: 8500 });
      await p.setViewportSize({ width: 560, height: 740 });
      await settle();
      const toggle = btn("工作台导航");
      await toggle.waitFor();
      await shot("closed");
      await toggle.click();
      assert.equal(await toggle.getAttribute("aria-expanded"), "true");
      await shot("open");
      await toggle.click();
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      return "560 × 740，可展开并收起导航";
    });
  });
  await scenario(
    "conflict",
    async ({ p, app, btn, panel, select, field, step, shot, settle }) => {
      await step("工程增量更新 / 文件冲突", async () => {
        const { zipSync, unzipSync, strToU8 } = await import("fflate");
        const fileMenu = app.locator('summary[aria-label="文件菜单"]');
        await fileMenu.click();
        const ticket = p.waitForEvent("download");
        await btn("导出整个文件为 React 项目…").click();
        const entries = unzipSync(await readFile(await (await ticket).path()));
        assert.ok(entries["src/Page1.tsx"]);
        entries["src/Page1.tsx"] = strToU8("// developer edit\n");
        await select("A");
        const input = field("宽度", panel);
        await input.fill("244");
        await input.press("Enter");
        await fileMenu.click();
        const choose = p.waitForEvent("filechooser");
        await btn("更新已有 React 工程…").click();
        await (
          await choose
        ).setFiles({
          name: "playground.zip",
          mimeType: "application/zip",
          buffer: Buffer.from(zipSync(entries)),
        });
        const conflict = p.getByText("React 工程增量更新冲突", { exact: true });
        await conflict.waitFor({ timeout: 8000 });
        await settle();
        await shot("diff");
        await btn("关闭错误").click();
        await conflict.waitFor({ state: "hidden" });
        return "临时 ZIP 中的 Page1.tsx 与修改后的设计发生冲突，关闭窗口，保留原文件";
      });
    },
  );
  await scenario(
    "protected",
    async ({ p, app, btn, field, step, shot, settle, esc }) => {
      await step("预览 / 保护流程 / 改版对照 / 下一步", async () => {
        const { screens } = JSON.parse(
          await readFile(
            "docs/evidence/2026-12-15/product-review/replay/replay.json",
            "utf8",
          ),
        );
        await app
          .locator('[data-testid="design-file-input"]')
          .setInputFiles(
            "docs/evidence/2026-12-14/ui-audit/recheck/agent/teahouse.forma",
          );
        await app
          .locator('[data-layer-id="' + screens[0].rootId + '"]')
          .waitFor({ timeout: 12500 });
        await btn("预览").click();
        await btn("记录步骤").click();
        for (const { buttonId } of screens.slice(0, 4)) {
          await p
            .locator(
              '[data-design-id="' + buttonId + '"][data-forma-hotspot]:visible',
            )
            .last()
            .click();
        }
        await btn("保护这条流程").click();
        await field("流程名称").fill("隔离对照");
        await btn("确认保护").click();
        await p
          .getByRole("dialog", { name: "确认保护流程" })
          .waitFor({ state: "hidden" });
        await esc();
        await btn("改版对照").waitFor();
        await settle();
        await btn("改版对照").click();
        const dialog = p.getByRole("dialog", { name: "改版对照" });
        await dialog.waitFor();
        await shot("step1");
        const before = await dialog.innerText();
        await btn("下一步", dialog).click();
        await settle();
        const after = await dialog.innerText();
        assert.notEqual(before, after);
        await shot("step2");
        await btn("关闭改版对照").click();
        return "茶饮公开练习稿，记录 4 步，确认保护并成功切至第二步";
      });
    },
  );
} finally {
  await b.close();
}

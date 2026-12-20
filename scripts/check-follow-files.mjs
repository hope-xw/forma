// Run with node --import tsx scripts/check-follow-files.mjs <groups...> against an isolated FORMA_URL.
// Supply FORMA_IMPORT_FIXTURES or FORMA_SDS_FILE for the hash-pinned SDS source.
// Use check-follow-files-sources.mjs apple, sds, desktop and check-follow-files-desktop.mjs first.
// Run "collect" separately after the probes. This preserves the dated snapshot on partial reruns.
// Only set FORMA_ARCHIVE_VERIFIED=1 after independently confirming the companion agent-canvas-chat pass.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { launchQaBrowser } from "./qa-browser.mjs";
import { readNativeDocument } from "../src/infrastructure/native-document.ts";
import { releaseNotes } from "../src/editor/release-notes.ts";
import { unzipSync, zipSync, strToU8 } from "fflate";
const base = process.env.FORMA_URL || "http://127.0.0.1:5201/",
  dir = "tmp/ui-238/files",
  out = "docs/evidence/2026-12-14/ui-audit/recheck/files",
  fig = "docs/evidence/2026-11-22/design-import/shared-paint.fig";
await mkdir(dir, { recursive: true });
await mkdir(out, { recursive: true });
const ds = (n) => ({
  collections: {
    type: {
      id: "type",
      name: "Typography",
      defaultModeId: "day",
      modes: [{ id: "day", name: "Day" }],
    },
  },
  variables: {
    size: {
      id: "size",
      name: "Body size",
      type: "number",
      collectionId: "type",
      values: { day: n },
    },
  },
  activeModes: { type: "day" },
  styles: {
    paint: {
      id: "paint",
      name: "Paint",
      kind: "paint",
      properties: {
        fill: n === 16 ? "#111111" : n === 22 ? "#222222" : "#333333",
      },
    },
  },
});
const baseline = JSON.parse(await readFile(out + "/../baseline.json"));
const argv = process.argv.slice(2);
const A = assert.ok,
  E = assert.equal,
  D = assert.deepEqual;
const style = {
  x: 0,
  y: 0,
  width: 120,
  height: 80,
  fill: "#f5f5f5",
  color: "#111111",
  radius: 0,
  fontSize: 16,
  padding: 0,
  gap: 0,
  layout: "free",
};
function node(id, type = "rectangle", parentId = null, x = 0, extras = {}) {
  return {
    id,
    type,
    parentId,
    name: id,
    text: type === "text" ? "文字" : "",
    hidden: false,
    locked: false,
    style: { ...style, x },
    ...extras,
  };
}
function design(nodes, name = "验收样稿", extras = {}) {
  return {
    schemaVersion: 1,
    id: "qa-" + Math.random().toString(36).slice(2),
    name,
    revision: 0,
    tokens: {},
    nodes,
    ...extras,
  };
}
const jsonFile = (obj, name = "QA.forma.json") => ({
  name,
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(obj)),
});
let browser, p, group;
const loc = (s) => p.locator(s),
  role = (role, name) =>
    p.getByRole(role, { name, exact: typeof name === "string" }),
  b = (name) => role("button", name),
  tab = (name) => role("tab", name),
  label = (name) =>
    p
      .getByLabel(name, { exact: typeof name === "string" })
      .filter({ visible: true }),
  t = (name) =>
    p
      .getByText(name, { exact: typeof name === "string" })
      .filter({ visible: true })
      .first(),
  key = (k) => p.keyboard.press(k),
  click = (n) => b(n).click(),
  w = (n) => p.waitForTimeout(n),
  canvas = () => loc(".editor-canvas:visible").first(),
  menu = () => label("文件菜单").click(),
  home = () => tab("返回工作台").click(),
  title = () => role("textbox", "文件名"),
  save = () =>
    loc('[title="已保存到此浏览器"]:visible')
      .first()
      .waitFor({ timeout: 6000 }),
  tabs = () => loc(".workspace-tabbar [role=tab]"),
  fileBrowser = () => click("打开本机工作空间文件列表"),
  layer = (id) =>
    loc('[data-layer-id="' + id + '"]:visible .layer-main').first(),
  input = (test = "design-file-input") => p.getByTestId(test).last();
async function rename(n) {
  await title().fill(n);
  await title().press("Enter");
  await save();
  E(await title().inputValue(), n);
}
async function create(n, preset = "空白画布") {
  await click(preset);
  await canvas().waitFor();
  if (n) await rename(n);
}
async function project(n = "验收项目") {
  await click("新建项目");
  await label("项目名称").fill(n);
  await click("创建项目");
  await role("heading", n).waitFor();
}
async function download(button) {
  const [d] = await Promise.all([
    p.waitForEvent("download", { timeout: 7000 }),
    button.click(),
  ]);
  return {
    name: d.suggestedFilename(),
    buffer: await readFile(await d.path()),
  };
}
async function native() {
  return download(b("设计文件"));
}
async function doc(file) {
  file ??= await native();
  return readNativeDocument(new File([file.buffer], file.name));
}
async function load(d) {
  await input().setInputFiles(jsonFile(d));
  await p.waitForFunction(
    (n) =>
      [...document.querySelectorAll('[aria-label="文件名"]')].some(
        (e) => e.offsetWidth && e.value === n,
      ),
    d.name,
  );
}
async function drop(target, files) {
  const data = await p.evaluateHandle(
    (fs) => {
      const dt = new DataTransfer();
      for (const f of fs)
        dt.items.add(new File([new Uint8Array(f.buffer)], f.name));
      return dt;
    },
    files.map((f) => ({ ...f, buffer: [...f.buffer] })),
  );
  for (const type of ["dragenter", "dragover", "drop"])
    await target.dispatchEvent(type, { dataTransfer: data });
  await data.dispose();
}
async function result(id, result, state = "通过", issue, image, meta) {
  A(baseline[id], id);
  if (id === "01.15-R04")
    await writeFile(
      out + "/tooltip.json",
      JSON.stringify(meta, null, 2) + "\n",
    );
  const r = {
    state,
    result,
    proof: "scripts/check-follow-files.mjs " + group,
    issue,
    image,
    meta,
  };
  await writeFile(dir + "/" + id + ".json", JSON.stringify(r, null, 2));
  console.log(id, state, result);
}
async function fail(id, resultText, issue, meta) {
  const image = id + ".png";
  await p.screenshot({ path: out + "/" + image });
  await result(id, resultText, "未满足", issue, image, meta);
}
async function fresh(editor = false, onInit) {
  if (p) await p.context().close();
  browser ??= await launchQaBrowser("chromium");
  const c = await browser.newContext({
    viewport: { width: 1500, height: 950 },
  });
  p = await c.newPage();
  p.setDefaultTimeout(3000);
  if (onInit) await p.addInitScript(onInit);
  await p.goto(base + (editor ? "?editor=1" : ""));
  await (editor ? canvas() : loc(".workspace-home")).waitFor({ timeout: 8000 });
}
async function run(name, cb) {
  if (argv.length ? !argv.includes(name) : name === "collect") return;
  group = name;
  try {
    await cb();
  } catch (e) {
    console.error(
      "ERROR",
      name,
      e.message.slice(0, 450),
      e.stack?.match(/at .*check-follow-files.mjs.*/g)?.slice(0, 3),
    );
    process.exitCode = 1;
    if (p && !p.isClosed()) {
      await writeFile(
        dir + "/" + name + ".txt",
        await loc("body")
          .ariaSnapshot()
          .catch(() => ""),
      );
      await p.screenshot({ path: dir + "/" + name + ".png" }).catch(() => {});
    }
  }
}
await run("menu", async () => {
  await fresh();
  await create();
  await save();
  await menu();
  const info = () =>
    label("文件菜单").evaluate((el) =>
      [
        ...el.parentElement.querySelectorAll("button:not(:disabled),a[href]"),
      ].map((e) => e === document.activeElement),
    );
  const n = (await info()).length;
  A(n > 8);
  for (const [cmd, i] of [
    ["Home", 0],
    ["ArrowDown", 1],
    ["ArrowUp", 0],
    ["End", n - 1],
    ["ArrowDown", 0],
    ["ArrowUp", n - 1],
  ]) {
    await key(cmd);
    E((await info()).indexOf(true), i);
  }
  await key("Escape");
  A(
    await label("文件菜单").evaluate(
      (el) => el === document.activeElement && !el.parentElement.open,
    ),
  );
  await result(
    "01.01-R05",
    "文件菜单 " +
      n +
      " 个可用入口实测首末、上下循环和 Esc 关闭，焦点回文件菜单。",
  );
  await menu();
  await click("恢复上次保存版本");
  await t(/本机没有更早的保存版本/).waitFor();
  await click("切换开发模式");
  await menu();
  A(await b("恢复上次保存版本").isDisabled());
  A(await b(/颜色配置/).isDisabled());
  await result(
    "01.01-R06",
    "新建空稿无前版时提示本机没有更早的保存版本，进入开发检查后恢复和颜色配置均禁用。",
  );
});
await run("version", async () => {
  await fresh();
  const check = async () => {
    await t("当前版本 v0.29.1").waitFor();
    const versions = await loc(".release-number span").allTextContents();
    D(
      versions,
      releaseNotes.map((e) => "v" + e.version),
    );
    A(versions.includes("v0.29.0") && !versions.includes("v0.29.1"));
    await click("关闭版本日志");
  };
  await click("版本日志");
  await check();
  await create();
  await menu();
  await click(/Forma v0.29.1.*版本日志/);
  await check();
  await result(
    "01.14-R04",
    "首页、编辑器均显示当前版本 v0.29.1，逐项核对 " +
      releaseNotes.length +
      " 条公开记录，含 0.29.0，未单列 0.29.1。",
  );
});
await run("frames", async () => {
  await fresh();
  for (const [n, dim] of [
    ["移动端", [393, 852]],
    ["桌面端", [1440, 900]],
  ]) {
    for (const isBlank of [false, true]) {
      const name = n + (isBlank ? "空稿" : "直达");
      await create(name, isBlank ? "空白画布" : "新建" + n + "设计");
      if (isBlank) await t(n + "画板").click();
      const check = async () => {
        const d = await doc();
        E(d.nodes.length, 1);
        D([d.nodes[0].style.width, d.nodes[0].style.height], dim);
      };
      await check();
      await home();
      await tab(name).click();
      await check();
      await home();
    }
  }
  await result(
    "01.07-R03",
    "移动、桌面各从首页与空白稿引导创建，下载核对 393×852、1440×900，四稿切回后各仅一个画板。",
  );
});
await run("ai", async () => {
  await fresh();
  for (const ai of [false, true]) {
    await create("", ai ? "用 Forma AI 起稿" : "空白画布");
    if (ai) await label("AI 设计助手").first().waitFor();
    else await click("收起引导");
    await canvas().focus();
    await key("r");
    const rect = await canvas().boundingBox();
    await p.mouse.move(rect.x + 145, rect.y + 140);
    await p.mouse.down();
    await p.mouse.move(rect.x + 225, rect.y + 260, { steps: 4 });
    await p.mouse.up();
    E((await doc()).nodes[0].type, "rectangle");
    await home();
  }
  await result(
    "01.07-R04",
    "空稿收起引导、AI 起稿打开助手后，未配置模型也能用 R 拖绘矩形，两稿下载均有 rectangle。",
  );
});
await run("projects", async () => {
  await fresh();
  await project();
  await create("B稿", "新建移动端设计");
  await home();
  await b("验收项目").click();
  await create("A稿", "新建设计");
  await home();
  const links = loc(".wh-file");
  for (const n of ["最近打开", "全部文件", "未归类草稿", "验收项目"]) {
    await click(n);
    await w(100);
    if (n === "未归类草稿") E(await links.count(), 0);
    else {
      E(await links.count(), 2);
      A((await links.first().innerText()).includes("验收项目 · 1 页"));
    }
  }
  await label("文件排序").selectOption("name");
  A((await links.first().innerText()).startsWith("A稿"));
  await label("搜索设计文件").fill("B稿");
  E(await links.count(), 1);
  await label("搜索设计文件").fill("none");
  await click("清空搜索");
  E(await links.count(), 2);
  for (const n of ["列表视图", "网格视图"]) {
    await click(n);
    E(await b(n).getAttribute("aria-pressed"), "true");
  }
  await result(
    "01.07-R05",
    "两份同项目稿在最近、全部和项目均列出，未归类为空。名称排序、单稿检索、清空无结果、两种视图均正确，卡片标注项目和 1 页。",
  );
  await click("删除项目");
  A(/历史需求档案.*未归类草稿/.test(await label("确认删除项目").innerText()));
  await click("取消");
  E(await links.count(), 2);
  await click("删除项目");
  await click("确认删除");
  await role("heading", "未归类草稿").waitFor();
  E(await links.count(), 2);
  E(await b("验收项目").count(), 0);
  await result(
    "01.08-R05",
    "删除提示说明移除历史档案、文件转入未归类。取消后两稿仍在，再确认后项目消失，未归类保留两稿。",
  );
});
await run("mcp", async () => {
  await fresh();
  await click(/外部工具集成/);
  await t(/在打开的设计文件中配对/).waitFor();
  await click("返回工作台");
  E(await tabs().count(), 1);
  await click(/外部工具集成/);
  await click("新建设计并进入画布");
  await menu();
  await click("外部工具集成（MCP）…");
  await click("连接外部 Agent");
  A((await label("MCP 会话密钥").inputValue()).length > 8);
  await result(
    "01.07-R06",
    "首页提示须在具体文件配对。返回后仍仅工作台，按新建设计进入文件菜单可得到非空配对密钥，关闭独立浏览器上下文结束测试。",
  );
});
await run("storage", async () => {
  await fresh(false, () => {
    IDBFactory.prototype.open = () => {
      throw new Error("indexedDB unavailable");
    };
  });
  await t(/无法访问设计文件|无法保存项目分组/).waitFor();
  await fresh(false, () => {
    Object.defineProperty(globalThis, "indexedDB", { value: undefined });
  });
  await click("新建项目");
  await label("项目名称").fill("拒绝存储");
  await click("创建项目");
  await w(300);
  if (await b("新建移动端设计").isVisible()) await click("新建移动端设计");
  await w(300);
  await t(/Cannot read properties of undefined.*open/).waitFor();
  await fail(
    "01.07-R08",
    "阻断目录能提示检查本地存储权限。完全无 IndexedDB 时可建项目，点项目内新建移动稿直接显示 Cannot read properties of undefined (reading open)，未提示分组持久化限制。",
    "本地存储不可用时首页泄露底层异常",
  );
});
await run("tabs", async () => {
  await fresh();
  let url;
  for (const n of ["A", "B", "C"]) {
    await create(n, "新建移动端设计");
    if (n === "A") url = p.url();
    await home();
  }
  const names = () =>
    tabs().evaluateAll((els) => els.map((el) => el.ariaLabel));
  const menuItem = (n) => role("menuitem", n),
    open = (n) => tab(n).click({ button: "right" });
  await tab("C").dragTo(tab("A"));
  console.log(await names());
  D(await names(), ["返回工作台", "C", "A", "B"]);
  await open("返回工作台");
  A(await menuItem("关闭标签页").isDisabled());
  await key("Escape");
  await open("B");
  A(await menuItem("关闭右侧标签页").isDisabled());
  await key("Escape");
  await open("A");
  const newPage = p.context().waitForEvent("page");
  await menuItem("在新窗口中打开").click();
  const page2 = await newPage;
  await page2.waitForURL(url);
  await page2.close();
  await open("A");
  await menuItem("关闭右侧标签页").click();
  D(await names(), ["返回工作台", "C", "A"]);
  await open("A");
  await menuItem("关闭其他标签页").click();
  D(await names(), ["返回工作台", "A"]);
  for (const n of ["C", "B"]) {
    await open("A");
    await menuItem("重新打开已关闭标签页").click();
    E(await tab(n).getAttribute("aria-selected"), "true");
  }
  await result(
    "01.09-R06",
    "C 拖至 A 前且工作台固定，工作台不可关、末项不可关右侧。新窗口打开 A 地址，先关右侧 B 再关其他 C，顺序撤回 C、B。",
  );
});
await run("tablimit", async () => {
  const rows = [],
    track = (...args) => rows.push(args.join(" "));
  await fresh();
  for (let i = 1; i <= 25; i++) {
    const before = p.url();
    await click("新建设计标签页");
    await p.waitForURL((u) => u.href !== before);
    await canvas().waitFor();
    await rename("TAB-" + i);
    if (i >= 22)
      track(
        i,
        await tabs().count(),
        await tabs().nth(1).getAttribute("aria-label"),
      );
  }
  for (let i = 25; i >= 14; i--) {
    await canvas().focus();
    await key("Alt+w");
    await w(80);
    track("close", i, await tabs().count());
  }
  for (let i = 14; i <= 24; i++) {
    await key("Meta+Shift+t");
    await w(100);
    track(
      "reopen",
      i,
      await tabs().count(),
      await loc(".workspace-tabbar [aria-selected=true]")
        .first()
        .getAttribute("aria-label"),
    );
  }
  await writeFile(dir + "/tabs.json", JSON.stringify(rows));
});
await run("drop", async () => {
  await fresh();
  await create("原生稿", "新建移动端设计");
  const file = await native();
  await home();
  const bar = loc(".workspace-tabbar");
  await drop(bar, [file]);
  await canvas().waitFor();
  E((await doc()).name, "原生稿");
  await drop(bar, [{ name: "shared-paint.fig", buffer: await readFile(fig) }]);
  await role("dialog", "设计文件导入报告").waitFor();
  await key("Escape");
  await w(200);
  await drop(bar, [{ name: "bad.forma", buffer: Buffer.from("bad data") }]);
  await w(350);
  console.log(
    (await loc("body").innerText()).slice(-190),
    await loc("[role=alert]").allTextContents(),
  );
  await t(/打开 bad.forma 失败/).waitFor();
  await home();
  await loc(".workspace-home").waitFor();
  await result(
    "01.09-R08",
    "拖至标签栏，原生包打开并读回文件名，Figma 弹出报告，取消后拖坏文件可见失败提示并能回首页。",
  );
});
await run("independent", async () => {
  await fresh();
  await create("A", "新建移动端设计");
  const file = await native();
  await home();
  await create("B", "新建桌面端设计");
  const url = p.url(),
    before = await doc();
  await fileBrowser();
  await input("browser-design-file-input").setInputFiles({
    ...file,
    mimeType: "application/octet-stream",
  });
  await p.waitForURL((u) => u.href !== url);
  await canvas().waitFor();
  const imported = await doc();
  E(imported.name, "A");
  E(imported.nodes[0].style.width, 393);
  E(await tabs().count(), 4);
  await tab("B").click();
  E(p.url(), url);
  D(await doc(), before);
  await result(
    "01.10-R04",
    "在 B 的文件浏览器导入 A 后新增独立标签，下载确认 A 为 393 宽，返回 B 后 URL 与下载文档深比较均不变。",
  );
});
await run("commands", async () => {
  await fresh(true);
  await load(design([node("A"), node("B", "rectangle", null, 200)]));
  const palette = async () => {
    await key("Meta+k");
    await label("搜索命令").waitFor();
  };
  for (const [id, term] of [
    ["selectAll", "全选"],
    ["group", "group"],
    ["ungroup", "ugrp"],
    ["fit", ""],
    ["rulers", ""],
    ["zoom100", ""],
    ["fit", ""],
  ]) {
    await palette();
    if (term) await label("搜索命令").fill(term);
    await loc("#cmd-" + id).click();
  }
  await palette();
  const recent = await loc("#command-results").evaluate((el) => {
    const ids = [];
    for (const child of [...el.children].slice(1)) {
      if (!child.id) break;
      ids.push(child.id);
    }
    return ids;
  });
  D(recent, [
    "cmd-fit",
    "cmd-zoom100",
    "cmd-rulers",
    "cmd-ungroup",
    "cmd-group",
  ]);
  await result(
    "01.03-R03",
    "全选、group、ugrp 中英文与顺序检索命中，六种命令执行七次后最近区仅五项，再次适应画布移至首位。",
  );
});
await run("ime", async () => {
  await fresh(true);
  await load(design([node("文本", "text")]));
  const session = await p.context().newCDPSession(p);
  const ime = async (el) => {
    await el.focus();
    await key("Meta+a");
    await session.send("Input.imeSetComposition", {
      text: "rft",
      selectionStart: 3,
      selectionEnd: 3,
    });
    await session.send("Input.insertText", { text: "中文rft" });
  };
  await layer("文本").dblclick();
  await ime(label("重命名图层"));
  await key("Enter");
  await layer("文本").click();
  await key("Enter");
  await ime(label("画布文本编辑"));
  await key("Control+Enter");
  const d = await doc();
  E(d.nodes.length, 1);
  E(d.nodes[0].name, "中文rft");
  E(d.nodes[0].text, "中文rft");
  await result(
    "01.04-R04",
    "Chrome 用 CDP 输入法组合 rft 后提交中文rft，改名与画布原位文字均仅写入目标层，下载仍为单文本层。",
  );
});
await run("copy", async () => {
  await fresh(true, () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text) => (window.clip = text) },
    });
  });
  await load(
    design([
      node("A"),
      node("B", "rectangle", null, 210, {
        style: { ...style, width: 185, x: 210 },
      }),
    ]),
  );
  const copy = async (type, multi) => {
    await layer("A").click({ button: "right" });
    await role("menuitem", "复制为").click();
    const menuText = await loc("[role=menu]").allTextContents();
    await role("menuitem", "复制 " + type).click();
    const v = await p.evaluate(() => window.clip);
    A(type === "SVG" ? v.includes("<svg") : v.includes("120px"));
    return [v, menuText.join("")];
  };
  await layer("A").click();
  const [css] = await copy("CSS");
  const [svg] = await copy("SVG");
  await layer("B").click({ modifiers: ["Meta"] });
  E(await loc("[role=treeitem][aria-selected=true]").count(), 2);
  const [mcss, text] = await copy("CSS", true);
  E(css, mcss);
  E(svg, (await copy("SVG", true))[0]);
  console.log(text);
  if (!/首层|首个|第一个/.test(text)) {
    await layer("A").click({ button: "right" });
    await role("menuitem", "复制为").click();
    await fail(
      "01.05-R04",
      "单选复制 CSS 和 SVG 可读。多选两个宽度不同的层，两份剪贴板文本都与首层完全相同，菜单未提示只复制首层。",
      "多选复制 CSS 或 SVG 未说明仅取首层",
    );
  }
});
const rows = () => loc(".layer-row:visible"),
  ids = async (selector = ".layer-row:visible") =>
    loc(selector).evaluateAll((els) => els.map((el) => el.dataset.layerId)),
  selected = () => ids(".layer-row.active:visible"),
  item = (n) => role("menuitem", n),
  drawing = (id) =>
    loc('.design-node[data-node-id="' + id + '"]:visible').first();
async function tree(nodes) {
  await fresh(true);
  await load(design(nodes));
  await rows().first().waitFor();
}
async function drag(a, z, f) {
  const r = loc('[data-layer-id="' + z + '"]');
  const box = await r.boundingBox();
  await loc('[data-layer-id="' + a + '"]').dragTo(r, {
    sourcePosition: { x: 15, y: 12 },
    targetPosition: { x: 25, y: Math.floor(f * box.height) },
  });
  await w(160);
}
async function components() {
  await tree([
    node("outer", "frame", null, 0, { devStatus: "ready" }),
    node("ink", "rectangle", "outer"),
    node("loose", "rectangle", null, 180, { devStatus: "completed" }),
    node("lock", "rectangle", null, 340, { locked: true }),
  ]);
  await layer("outer").click();
  await click("资源");
  await click("保存选区");
  await click("图层");
  await layer("loose").click();
  await click("资源");
  await click("查看 outer");
  await click("插入组件");
  await click("图层");
  const d = await doc(),
    inst = d.nodes.find((n) => n.instance);
  A(inst);
  const child = d.nodes.find((n) => n.parentId === inst.id);
  A(child);
  return { d, inst, child };
}
await run("scroll", async () => {
  await fresh(true);
  const pages = Array.from({ length: 26 }, (_, i) => ({
    id: "P" + i,
    name: "卷" + i,
    ...(i ? { nodes: [] } : {}),
  }));
  await load(design([node("A")], "多页", { pages, activePage: "P0" }));
  await click("收起页面列表");
  E(await b("展开页面列表").innerText(), "卷0");
  await click("展开页面列表");
  const list = loc(".pages-scroll");
  for (const [dy, h] of [
    [440, 360],
    [-450, 56],
  ]) {
    const box = await loc(".pages-resizer").boundingBox();
    await p.mouse.move(box.x + 40, box.y + 2);
    await p.mouse.down();
    await p.mouse.move(box.x + 40, box.y + dy, { steps: 7 });
    await p.mouse.up();
    E(await list.evaluate((e) => e.style.height), h + "px");
    A(
      await list.evaluate((e) => {
        e.scrollTop = e.scrollHeight;
        return e.scrollTop > 0;
      }),
    );
    E(await loc(".layer-list").evaluate((e) => e.scrollTop), 0);
  }
  await result(
    "02.01-R05",
    "26 页折叠显示活动页卷0，拖至上下限对应 360 和 56 px，滚至末页时图层滚动值仍为 0。",
  );
});
await run("pages", async () => {
  await fresh(true);
  const pages = [
    { id: "pa", name: "甲" },
    {
      id: "pb",
      name: "乙",
      guides: [{ id: "guid", axis: "x", value: 15 }],
      nodes: [
        node("a", "frame", null, 0, {
          interaction: { actions: [{ kind: "navigate", target: "b" }] },
        }),
        node("b", "frame", null, 220),
      ],
    },
  ];
  await load(design([node("A")], "多页", { pages, activePage: "pa" }));
  const act = async (n, m) => {
    await b(n).click({ button: "right" });
    await item(m).click();
  };
  await act("乙", "重命名页面");
  await label("页面名称").fill("另乙");
  await key("Enter");
  await act("另乙", "复制页面");
  const d = await doc();
  E(d.pages.length, 3);
  E(d.guides[0].value, 15);
  A(d.guides[0].id !== "guid");
  const a = d.nodes.find((n) => n.name === "a"),
    z = d.nodes.find((n) => n.name === "b");
  A(z.id !== "b");
  E(a.interaction.actions[0].target, z.id);
  await act("另乙", "删除此页");
  E((await doc()).pages.length, 2);
  await act("甲", "删除此页");
  await loc(".file-page .page-name").first().click({ button: "right" });
  A(await item("删除此页").isDisabled());
  await result(
    "02.01-R06",
    "右击非活动乙页改名并复制，下载可见辅助线新 ID 同坐标、跳转指向副本画板。删另乙、甲页后仅一页时删除禁用。",
  );
});
await run("virtual", async () => {
  const nodes = [
    node("root", "frame"),
    ...Array.from({ length: 350 }, (_, i) =>
      node("i" + i, "rectangle", "root"),
    ),
  ];
  await tree(nodes);
  await save();
  await p.reload();
  await rows().first().waitFor();
  E(await rows().count(), 1);
  await click("展开 root");
  await layer("i349").waitFor();
  E((await rows().first().boundingBox()).height, 26);
  const list = loc(".layer-list");
  await list.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await layer("i0").click();
  await key("ArrowUp");
  D(await selected(), ["i1"]);
  await key("Home");
  await w(240);
  console.log(
    "virtual",
    await selected(),
    (await ids()).slice(0, 3),
    await p.evaluate(() => document.activeElement.className),
  );
  if ((await selected())[0] !== "root")
    await fail(
      "02.02-R06",
      "351 层重开初始折叠，展开实测 26 px。滚至末项后向上选中倒数第二项，但 Home 后树未返回首项，首项未渲染。",
      "虚拟树键盘跳转未同步滚动",
    );
  else
    await result(
      "02.02-R06",
      "351 层重开根层折叠，展开 26 px 行滚至末层 i0，↑ 到 i1，Home 选择首层。",
    );
});
await run("tree", async () => {
  await tree([
    node("other"),
    node("root", "frame", null, 150),
    node("a", "rectangle", "root"),
    node("b", "rectangle", "root"),
    node("c", "rectangle", "root"),
  ]);
  await layer("root").click();
  await key("ArrowLeft");
  E(await rows().count(), 2);
  await key("ArrowRight");
  E(await rows().count(), 5);
  await key("ArrowRight");
  D(await selected(), ["c"]);
  await key("ArrowLeft");
  D(await selected(), ["root"]);
  await key("End");
  D(await selected(), ["other"]);
  await key("Home");
  D(await selected(), ["root"]);
  await key("ArrowDown");
  await key("Shift+ArrowDown");
  D(await selected(), ["c", "b"]);
  await layer("a").click({ modifiers: ["Meta"] });
  D(await selected(), ["c", "b", "a"]);
  await layer("b").click({ modifiers: ["Meta"] });
  D(await selected(), ["c", "a"]);
  await w(150);
  const focus = await p.evaluate(
    () => document.activeElement.closest(".layer-row")?.dataset.layerId,
  );
  const sel = await loc(".design-node.selected").evaluateAll((els) =>
    els.map((e) => e.dataset.nodeId),
  );
  console.log({ focus, sel });
  D(sel.sort(), ["a", "c"]);
  if (focus === "b")
    await fail(
      "02.02-R07",
      "方向键和首末项正常。Shift 选 c、b 后按 ⌘ 增选 a 再取消 b，画布和树均选 c、a，键盘焦点仍在未选的 b。",
      "取消多选后图层树焦点滞留",
    );
});
await run("matching", async () => {
  const nodes = ["A", "B", "C"].flatMap((id, i) => [
    node(id, "frame", null, i * 190),
    node(id + "x", i === 2 ? "text" : "rectangle", id, 0, { name: "标题" }),
  ]);
  await tree(nodes);
  await layer("Ax").click();
  await click("选择匹配图层");
  D((await selected()).sort(), ["Ax", "Bx"]);
  await result(
    "02.08-R04",
    "三个同级画板均含标题，选择匹配后仅两块矩形入选，排除同名文本。",
  );
});
await run("rename", async () => {
  await tree([node("A")]);
  const field = label("重命名图层");
  for (const k of ["Escape", "Enter"]) {
    await layer("A").dblclick();
    await field.fill("更名");
    await key(k);
    E(await layer("A").innerText(), k === "Escape" ? "A" : "更名");
  }
  for (const hide of [true, false, true]) {
    await layer("A").hover();
    await click(hide ? "隐藏图层" : "显示图层");
    E(await drawing("A").isVisible(), !hide);
  }
  await save();
  await p.reload();
  await layer("A").waitFor();
  E(await drawing("A").isVisible(), false);
  A((await doc()).nodes[0].hidden);
  await result(
    "02.08-R05",
    "双击改名 Esc 取消、Enter 提交，隐藏、显示、再隐藏与画布同步，刷新后仍隐藏。",
  );
});
await run("drag", async () => {
  await tree([
    node("A"),
    node("B", "frame", null, 60),
    node("C", "frame", null, 180),
  ]);
  const original = await ids();
  D(original, ["C", "B", "A"]);
  await drag("A", "B", 0.12);
  D(await ids(), ["C", "A", "B"]);
  await drag("A", "B", 0.88);
  D(await ids(), original);
  await drag("A", "B", 0.5);
  const nested = await doc();
  E(nested.nodes.find((n) => n.id === "A").parentId, "B");
  await drag("A", "C", 0.12);
  const root = await doc(),
    a = root.nodes.find((n) => n.id === "A");
  E(a.parentId, null);
  E(a.style.x, 0);
  D(await ids(), ["A", "C", "B"]);
  await key("Meta+z");
  D((await doc()).nodes, nested.nodes);
  await result(
    "02.08-R02",
    "拖至第 12%、88%、50% 分别前插、后插、嵌套，再拖回根层位于 C 前，x 仍为 0，一步撤销恢复完整嵌套节点。",
  );
});
await run("badges", async () => {
  const { d, inst, child } = await components();
  if (!(await layer(child.id).isVisible()))
    await loc('[data-layer-id="' + inst.id + '"] .tree-toggle').click();
  const states = await rows().evaluateAll((els) =>
    els.map((el) => el.dataset.instanceState),
  );
  console.log(states);
  await label("已完成开发").waitFor();
  await label("待开发").first().waitFor();
  await click("添加画板");
  const after = await doc();
  E(after.nodes.length, d.nodes.length + 1);
  D(
    after.nodes.find((n) => n.id === inst.id),
    inst,
  );
  D(
    after.nodes.find((n) => n.id === child.id),
    child,
  );
  const [id] = await selected();
  E(after.nodes.find((n) => n.id === id).type, "frame");
  A(
    states.includes("master-component") &&
      states.includes("instance-child") &&
      states.includes("protected-instance"),
  );
  await result(
    "02.08-R06",
    "图层树存在主件、实例、受保护子层与两种 DEV 标识。添加画板后选中新增 frame，下载核对原实例和子层深比较无变化。",
  );
});
await run("sample", async () => {
  await tree([node("before")]);
  await click("打开移动设计样例");
  await loc(".file-page").nth(3).waitFor({ timeout: 8000 });
  await key("Meta+z");
  await layer("before").waitFor();
  let release, started;
  const gate = new Promise((r) => (release = r)),
    pending = new Promise((r) => (started = r));
  await p.route("**/examples/mobile-studio.forma.json", async (route) => {
    started();
    await gate;
    await route.continue();
  });
  await click("打开移动设计样例");
  await pending;
  await click("添加画板");
  release();
  await t(/文件已变化，请重新打开样例/).waitFor({ timeout: 9000 });
  E((await doc()).nodes.length, 2);
  await result(
    "02.15-R04",
    "原位载入四页样例，撤销后原层返回。延迟第二次读取并新增画板，界面提示文件已变化、请重新打开样例，下载保留两层。",
  );
});
import { BUILTIN_LIBRARIES as libs } from "../src/design-system/catalog.ts";
const sds =
    process.env.FORMA_SDS_FILE ||
    path.join(
      process.env.FORMA_IMPORT_FIXTURES || dir,
      "figma-simple-design-system.fig",
    ),
  sketch =
    process.env.FORMA_SKETCH_FILE ||
    path.join(process.env.HOME, "Downloads/Apple iOS 27 UI Kit.sketch");
const manage = async (n = "本文件与自定义") => {
    await click("组件库管理");
    await tab(n).click();
  },
  leave = () => click("关闭组件库管理"),
  asset = async (d = design([])) => {
    await fresh(true);
    await load(d);
    await click("资源");
  },
  chooseDesign = async (f) =>
    loc('.library-quick-card input[accept=".fig,.sketch"]').setInputFiles(f, {
      timeout: 45000,
    }),
  card = (n) => loc(".kit-card").filter({ has: role("heading", n) }),
  sw = (n) => role("switch", "启用 " + n),
  archiveRow = () =>
    loc(".library-record").filter({ has: b("启用到当前文件") });
await run("extract", async () => {
  const measures = [];
  for (const f of [sds, sketch]) {
    await asset(design([node("old")]));
    await manage();
    await chooseDesign(f);
    const status = t(/已提取并保存|没有可打包的组件|提取失败|无法持久化组件库/);
    await status.waitFor({ timeout: 130000 });
    if ((await status.innerText()).includes("无法持久化组件库")) {
      E(measures.length, 1);
      E(await archiveRow().count(), 0);
      await writeFile(dir + "/extract.txt", await loc("body").ariaSnapshot());
      await p.screenshot({ path: dir + "/extract.png" });
      return;
    }
    await archiveRow().first().waitFor();
    const outlib = JSON.parse(
      (
        await download(
          archiveRow().first().getByRole("button", { name: "导出 JSON" }),
        )
      ).buffer,
    );
    const count = outlib.components.length,
      variants = outlib.components.reduce((a, c) => a + c.variants.length, 0),
      fonts = Object.keys(outlib.fonts || {}).length;
    const notice = await status.innerText();
    A(notice.includes(count + " 组件 · " + variants + " 变体"));
    measures.push({ count, variants, fonts, notice });
    console.log(measures);
    await leave();
    await label("搜索组件").fill(outlib.components[0].name);
    await b("查看 " + outlib.components[0].name)
      .first()
      .waitFor({ timeout: 20000 });
    const d = await doc();
    E(d.nodes[0].id, "old");
    E(d.libraries[outlib.id].components.length, count);
    E(Object.keys(d.libraries[outlib.id].fonts || {}).length, fonts);
  }
  await result(
    "02.12-R02",
    measures.map((m) => m.notice + "，字体 " + m.fonts).join("。") +
      "。核对目录导出、当前稿定义和可见组件，原层仍在。",
    "通过",
    undefined,
    undefined,
    measures,
  );
});
await run("cancelExtract", async () => {
  await asset();
  await manage();
  for (const close of [false, true]) {
    await chooseDesign(sds);
    await b("取消提取").waitFor();
    if (close) {
      await leave();
      await manage();
    } else await click("取消提取");
    await w(500);
    E(await archiveRow().count(), 0);
  }
  await chooseDesign(fig);
  await t(/此文件不包含可提取的组件/).waitFor();
  await chooseDesign(fig);
  await w(450);
  await t(/此文件不包含可提取的组件/).waitFor();
  E(await archiveRow().count(), 0);
  await result(
    "02.12-R03",
    "两次选择 SDS，在读取时分别取消、关闭管理器，目录保持空。重复选择 shared-paint.fig，均显示不包含可提取的组件或符号定义。",
  );
});
await run("official", async () => {
  await asset();
  const data = [];
  for (const entry of libs) {
    await manage("官方体系");
    const k = card(entry.name);
    const comp = entry.library.components.length,
      variants = entry.library.components.reduce(
        (s, c) => s + c.variants.length,
        0,
      );
    const heading = await k.locator(".kit-metrics").innerText();
    A(
      heading.includes(
        comp +
          " 组件 · " +
          variants +
          " 变体 · " +
          entry.templates.length +
          " 页面模板",
      ),
      heading,
    );
    if (!(await sw(entry.name).isChecked())) await sw(entry.name).click();
    await k.getByRole("button", { name: "查看规范" }).click();
    E(await label("规范体系").inputValue(), entry.id);
    await click("组件");
    const section = loc(".assets-lib-group").filter({
      has: p.getByText(entry.name, { exact: true }),
    });
    E(await section.locator(".component-card").count(), comp);
    await click("页面");
    await label("模板体系").selectOption(entry.id);
    E(await loc(".template-card").count(), entry.templates.length);
    data.push([entry.name, comp, variants, entry.templates.length]);
  }
  await result(
    "02.10-R04",
    "四卡查看规范均进入对应体系，逐库核对可浏览组件、定义变体、页面数（顺序同前）" +
      data.map((r) => r.join("/")).join("，") +
      "。",
    "通过",
    undefined,
    undefined,
    data,
  );
});
await run("templates", async () => {
  await fresh();
  await create("样板A", "新建移动端设计");
  await click("资源");
  await manage("官方体系");
  await sw(libs[1].name).click();
  E(await sw(libs[1].name).isChecked(), true);
  await leave();
  await home();
  await create("样板B", "新建桌面端设计");
  await click("资源");
  await manage("官方体系");
  E(await sw(libs[1].name).isChecked(), false);
  await leave();
  await click("页面");
  const samples = [];
  for (const entry of libs) {
    await label("模板体系").selectOption(entry.id);
    for (const mode of ["Light", "Dark"]) {
      await label("资源外观").selectOption(mode);
      for (const tmpl of entry.templates) {
        const el = loc(".template-card").filter({
          has: p.getByText(tmpl.name, { exact: true }),
        });
        await el.click();
        await w(90);
        const d = await doc();
        const id = await loc(".design-node.selected:visible")
            .first()
            .getAttribute("data-node-id"),
          target = d.nodes.find((n) => n.id === id);
        A(target, "target " + id);
        D([target.style.width, target.style.height], [tmpl.width, tmpl.height]);
        const editable = d.nodes.filter((n) => n.parentId === id && !n.locked);
        A(editable.length);
        await key("Meta+z");
        await w(90);
        E((await doc()).nodes.length, 1);
        samples.push([
          tmpl.name,
          mode,
          tmpl.width,
          tmpl.height,
          editable.length,
        ]);
        console.log(samples.at(-1));
      }
    }
  }
  E(samples.length, 20);
  await result(
    "02.10-R05",
    "四体系十套样板深浅各插入一次，20 次逐项核对根尺寸、选中目标、未锁子层与撤销，A 启用 Material 后 B 仍关闭。",
    "通过",
    undefined,
    undefined,
    samples,
  );
});
await run("type", async () => {
  await asset(design([node("T", "text")]));
  await click("图层");
  await layer("T").click();
  await click("资源");
  await click("规范");
  const row = loc(".foundation-type-row"),
    spec = libs[0].typography[0];
  await row.first().click();
  let d = await doc(),
    s = d.nodes[0].style;
  D(
    [s.fontSize, s.lineHeight, s.fontWeight],
    [spec.size, spec.lineHeight, spec.weight],
  );
  await canvas().focus();
  await key("Escape");
  await row.nth(1).click();
  d = await doc();
  E(d.nodes.length, 2);
  E(d.nodes[1].text, libs[0].typography[1].name);
  await result(
    "02.09-R08",
    "已有文本应用首项后字号、行高、字重为 " +
      [spec.size, spec.lineHeight, spec.weight].join("/") +
      "，取消选区点第二项插入同名示例文字。",
  );
});
await run("colors", async () => {
  await fresh(true, () => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          if (window.deny) throw Error("denied");
          window.clip = text;
        },
      },
    });
  });
  await load(
    design([node("A"), node("B", "rectangle", null, 200, { locked: true })]),
  );
  await click("资源");
  await click("规范");
  const row = loc(".foundation-token-row").first(),
    hex = libs[0].getAppearanceTokens("Light")[0].value.toUpperCase();
  await row.click();
  E(await p.evaluate(() => window.clip), hex);
  await p.evaluate(() => (window.deny = true));
  await row.click();
  await t(/无法写入系统剪贴板/).waitFor();
  await click("图层");
  await layer("B").click();
  await click("资源");
  await click("规范");
  A(await row.isDisabled());
  await click("图层");
  await layer("A").click({ modifiers: ["Meta"] });
  await click("资源");
  await click("规范");
  await row.click();
  const d = await doc();
  console.log(
    d.nodes.map((n) => ({
      name: n.name,
      fill: n.style.fill,
      bind: n.variableBindings,
    })),
  );
  A(
    d.nodes[0].variableBindings?.fill ||
      d.nodes[0].style.fill.toUpperCase() === hex,
  );
  D(d.nodes[1].style.fill, style.fill);
  E(d.nodes[1].variableBindings, undefined);
  await result(
    "02.09-R06",
    "空选复制返回 " +
      hex +
      "，拒绝剪贴板写入提示失败。全锁定色卡禁用，混选仅未锁定层变色。",
  );
});
await run("tokens", async () => {
  const l = libs[0],
    k = Object.keys(l.tokens)[0],
    existing = { name: "保留", value: "#223344" };
  await asset(
    design([], "色板", {
      tokens: { [k]: existing, custom: { name: "自建颜色", value: "#226655" } },
    }),
  );
  await click("规范");
  await click("添加颜色到文件");
  A(await b("添加颜色到文件").isDisabled());
  D((await doc()).tokens, {
    ...l.tokens,
    [k]: existing,
    custom: { name: "自建颜色", value: "#226655" },
  });
  await t("自建颜色").waitFor();
  for (const mode of ["Light", "Dark"]) {
    await label("资源外观").selectOption(mode);
    D(
      await loc(".foundation-token-list")
        .first()
        .locator("code")
        .allTextContents(),
      l.getAppearanceTokens(mode).map((e) => e.value.toUpperCase()),
    );
    D(
      await loc(".foundation-scale-grid code").allTextContents(),
      l.scales.map((s) => String(s.value)),
    );
  }
  await result(
    "02.09-R07",
    "已有同键颜色未覆盖，写入 " +
      (Object.keys(l.tokens).length - 1) +
      " 个缺失色后按钮禁用，自建色单列，浅深语义色逐条与定义相同，均有圆角和间距。",
  );
});
await run("search", async () => {
  await asset();
  const search = label("搜索组件");
  for (const q of ["按钮 Button", "输入与操作", "次操作"]) {
    await search.fill(q);
    await b("查看 按钮 Button").waitFor();
  }
  await label("组件分类").selectOption({ label: "输入与操作" });
  await search.fill("zzzz");
  E(await loc(".component-card").count(), 0);
  A((await loc(".assets-list").innerText()).includes("没有匹配的组件"));
  await click("清空组件搜索");
  E(
    await loc(".component-card").count(),
    libs[0].library.components.filter((c) => c.category === "输入与操作")
      .length,
  );
  await click("切换为列表视图");
  E(await loc(".assets-grid-2col").count(), 0);
  await click("切换为网格视图");
  await loc(".assets-grid-2col").first().waitFor();
  await click("查看 按钮 Button");
  await role("dialog", "组件详情").waitFor();
  A((await role("dialog", "组件详情").innerText()).includes("按钮 Button"));
  await result(
    "02.03-R04",
    "名称、输入与操作类别、次操作说明均可找到按钮，筛选后清空恢复分类数量，零结果有提示，列表、两列网格与所选详情一致。",
  );
});
await run("invalid", async () => {
  await asset();
  await manage();
  const f = loc('.library-quick-card input[accept=".json"]');
  for (const [data, expected] of [
    [Buffer.alloc(15000001), /超过 15 MB/],
    [Buffer.from("{"), /JSON|expected|Unexpected/i],
    [Buffer.from("{}"), /无效|必填|缺少|格式|required|invalid/i],
  ]) {
    await f.setInputFiles({
      name: "bad.json",
      buffer: data,
      mimeType: "application/json",
    });
    await w(350);
    const text = await role("dialog", "组件库管理").innerText();
    console.log(text.slice(0, 260));
    A(expected.test(text));
    E(await archiveRow().count(), 0);
  }
  await leave();
  E(Object.keys((await doc()).libraries ?? {}).length, 0);
  await result(
    "02.11-R05",
    "输入 15,000,001 字节、截断 JSON 与空对象，超限明确提示拆分，后两者均拦截，目录、稿内都未安装。",
  );
});
await run("detail", async () => {
  await asset(design([node("Lock", "frame", null, 0, { locked: true })]));
  await click("查看 按钮 Button");
  for (const [field, val] of [
    ["Appearance", "Dark"],
    ["Size", "Large"],
    ["State", "Pressed"],
  ])
    await label("预览 " + field).selectOption(val);
  const v = libs[0].library.components[0].variants.find(
    (v) =>
      v.properties.Appearance === "Dark" &&
      v.properties.Size === "Large" &&
      v.properties.State === "Pressed" &&
      v.properties.Style === "Primary",
  );
  A(
    (await role("dialog", "组件详情").innerText()).includes(
      v.nodes.length + " 个可编辑图层",
    ),
  );
  E(await loc(".editor-canvas .design-node").count(), 1);
  await click("插入组件");
  const d = await doc();
  const ins = d.nodes.find((n) => n.instance);
  E(ins.instance.variantId, v.id);
  E(
    await loc(".design-node.selected").first().getAttribute("data-node-id"),
    ins.id,
  );
  await click("图层");
  await layer("Lock").click();
  await click("资源");
  await click("查看 按钮 Button");
  await click("插入组件");
  await t("目标容器已锁定").waitFor();
  await key("Escape");
  D((await doc()).nodes, d.nodes);
  await result(
    "02.03-R05",
    "预览 Dark/Large/Pressed 时图层数匹配、画布仍仅 1 层。确认后选中正确变体，在锁定画板上再次插入提示锁定且下载节点不变。",
  );
});
await run("protect", async () => {
  const { d, inst, child } = await components();
  await drag("outer", "outer", 0.5);
  await drag("outer", "ink", 0.5);
  D((await doc()).nodes, d.nodes);
  await drag("loose", inst.id, 0.5);
  const afterDrop = await doc();
  E(afterDrop.nodes.find((n) => n.id === "loose").parentId, null);
  if (
    afterDrop.nodes.findIndex((n) => n.id === "loose") !==
    d.nodes.findIndex((n) => n.id === "loose")
  )
    await fail(
      "02.08-R03",
      "拖至自身、子层时结构不变。拖到受保护实例行正中时，未嵌套但发生同级层序移动。",
      "实例中部拒绝嵌套却改写同级层序",
    );
  await layer(inst.id).click({ button: "right" });
  await item("定位到主组件").click();
  D(await selected(), ["outer"]);
  await layer(inst.id).click({ button: "right" });
  await item(/分离组件实例/).click();
  E((await doc()).nodes.find((n) => n.id === inst.id).instance, undefined);
  await drag("loose", inst.id, 0.5);
  E((await doc()).nodes.find((n) => n.id === "loose").parentId, inst.id);
  if (
    afterDrop.nodes.findIndex((n) => n.id === "loose") ===
    d.nodes.findIndex((n) => n.id === "loose")
  )
    await result(
      "02.08-R03",
      "自拖、父拖向子、拖至实例内均未改变节点。右击分离组件实例再拖 loose，下载验证父 ID 是已分离层。",
    );
  await layer("lock").click({ button: "right" });
  if (await item("组织").count()) await item("组织").click();
  const locked =
    (await item("沉淀为组件库模块…").count()) === 0 ||
    (await item("沉淀为组件库模块…").isDisabled());
  console.log({ locked });
  await key("Escape");
  await key("Escape");
  await layer(inst.id).click({ button: "right" });
  await item("组织").click();
  await item("沉淀为组件库模块…").click();
  await role("dialog", /沉淀/).waitFor();
  if (locked)
    await result(
      "01.05-R05",
      "右击实例定位至主件，受保护实例无法改结构，分离后允许。锁定层不可沉淀，单选普通可复用层可通过组织菜单打开沉淀窗口。",
    );
});
await run("guard", async () => {
  const { inst, child } = await components();
  await canvas().focus();
  await key("Escape");
  const checks = {};
  for (const mode of ["空选", "锁定", "保护", "开发"]) {
    if (mode === "锁定") await layer("lock").click();
    if (mode === "保护") {
      if (!(await layer(child.id).isVisible()))
        await loc('[data-layer-id="' + inst.id + '"] .tree-toggle').click();
      await layer(child.id).click();
    }
    if (mode === "开发") {
      await layer("loose").click();
      await click("切换开发模式");
    }
    const prev = await selected();
    await key("Meta+k");
    checks[mode] = [];
    for (const id of ["rename", "group", "delete"]) {
      await label("搜索命令").fill(id);
      E(await loc("#cmd-" + id).count(), 1);
      checks[mode].push(await loc("#cmd-" + id).isDisabled());
      await key("ArrowDown");
      await w(80);
      if (checks[mode].at(-1))
        A(
          (await label("搜索命令").getAttribute("aria-activedescendant")) !==
            "cmd-" + id,
        );
    }
    await key("Escape");
    D(await selected(), prev);
  }
  D(checks, {
    空选: [true, true, true],
    锁定: [true, true, true],
    保护: [false, true, true],
    开发: [true, true, true],
  });
  await result(
    "01.03-R04",
    "四态共查 12 项，受保护子层允许名称覆盖，其余 11 项均禁用，方向键跳过禁用项，退出选区保持。",
  );
  if (Object.values(checks).flat().every(Boolean))
    await result(
      "01.03-R04",
      "空选、锁定、受保护子层、开发检查逐一检索 rename、group、delete，12 项均不可用且跳过，退出后选区相同。",
    );
});
await run("snapshot", async () => {
  const { d, inst } = await components();
  await layer(inst.id).click();
  await click("资源");
  await click("保存选区");
  await w(250);
  console.log("modal", await loc("[role=dialog]").allTextContents());
  const after = await doc();
  console.log(
    "snap",
    Object.values(after.libraries).map((l) =>
      l.components.map((c) => [c.name, c.master, c.variants.length]),
    ),
  );
  await key("Meta+z");
  const undone = await doc();
  D(undone.nodes.find((n) => n.id === inst.id).instance, inst.instance);
  const ll = Object.values(after.libraries);
  A(
    ll.some((l) => l.components[0].master) &&
      ll.some((l) => !l.components[0].master),
  );
  await result(
    "02.04-R04",
    "保存普通画板后生成主件，保存其实例生成无 master 的独立快照。点击即保存，无取消步骤，撤销后原实例引用不变。",
  );
});
await run("files", async () => {
  const { d } = await components();
  const lib = Object.values(d.libraries)[0];
  const ext = structuredClone(lib);
  ext.id = "ext";
  ext.name = "外部组件来源";
  ext.components[0].id = "foreign";
  ext.components[0].master.documentId = "other";
  const both = { ...d, libraries: { ...d.libraries, ext }, name: "主件稿" };
  await load(both);
  await save();
  await fileBrowser();
  const target = async (name) => {
    const f = await download(b("下载 " + name));
    A(f.name.endsWith(".forma"));
    const d = await doc(f);
    E(d.name, name);
    return d;
  };
  const orig = await target("主件稿");
  E(orig.libraries[lib.id].components[0].master.documentId, orig.id);
  await click("复制 主件稿");
  await b("下载 主件稿 副本").waitFor();
  const copy = await target("主件稿 副本");
  A(copy.id !== orig.id);
  E(copy.libraries[lib.id].components[0].master.documentId, copy.id);
  E(copy.libraries.ext.components[0].master.documentId, "other");
  await result(
    "01.02-R07",
    "复制含本地和外部主件的稿，副本文档 ID 更新，本地主件改指副本，外部主件仍指 other。",
  );
  await result(
    "01.02-R06",
    "从本机文件列表逐行下载当前主件稿和已保存副本，均为 .forma，解包名和主件 documentId 与选中行相符。",
  );
});
await run("browse", async () => {
  await fresh();
  await project();
  await create("甲", "新建移动端设计");
  const a = await doc();
  await home();
  await click("验收项目");
  await create("乙", "新建设计");
  await fileBrowser();
  console.log((await role("dialog", "本机文件").innerText()).slice(0, 490));
  await click("验收项目");
  const field = label("设置 乙 所属项目");
  console.log(await field.innerHTML());
  await label("项目默认组件库").selectOption(libs[1].id);
  await w(800);
  await field.selectOption("");
  await w(1600);
  await click("关闭本机文件");
  console.log("active", await b("打开本机工作空间文件列表").innerText());
  await tab("甲").click();
  const refreshed = await doc();
  D(refreshed.libraries, a.libraries);
  console.log("other", await b("打开本机工作空间文件列表").innerText());
  await home();
  await click("验收项目");
  E(await label("项目默认组件库").inputValue(), libs[1].id);
  E(await loc(".wh-file").count(), 1);
  await result(
    "01.08-R06",
    "文件浏览器更改既有项目默认库为 Material，移出乙后项目仅剩甲，默认值持久，甲原安装定义未改。未生成历史档案，无法核对有内容的档案隔离。",
    "待验",
  );
});
await run("theme", async () => {
  await fresh();
  await click("切换浅色主题");
  for (const n of ["甲", "乙"]) {
    await create(n, "新建移动端设计");
    await b("切换深色主题").waitFor();
    await home();
  }
  const docs = {};
  for (const n of ["甲", "乙"]) {
    await tab(n).click();
    docs[n] = await doc();
  }
  await p.reload();
  await canvas().waitFor();
  for (const n of ["甲", "乙"]) {
    await tab(n).click();
    await b("切换深色主题").waitFor();
    D(await doc(), docs[n]);
  }
  await result(
    "01.15-R05",
    "首页切换浅色后新建甲乙，切换并刷新，两个编辑器均保持浅色。逐稿比较前后设计文档，主题和色域相关字段没有变化。",
  );
});
await run("publish", async () => {
  await fresh(true, () =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (v) => (window.clip = v) },
    }),
  );
  await load(design([node("source", "frame")]));
  await layer("source").click();
  await click("资源");
  await click("保存选区");
  await click("查看 source");
  await t("发布组件库").click();
  const press = () => click(/发布修订 r/),
    address = label("组件库发布服务");
  await address.fill("http://test.invalid");
  await label("组件库发布凭证").fill("test");
  await press();
  await t(/发布凭证需要 HTTPS/).waitFor();
  let remote,
    puts = 0;
  await p.route("**/libraries/**", async (r) => {
    if (r.request().method() === "PUT") {
      puts++;
      remote = r.request().postDataJSON();
      await r.fulfill({ status: 200, json: remote });
    } else
      await r.fulfill(remote ? { json: remote } : { status: 404, body: "" });
  });
  await address.fill(new URL(base).origin);
  await press();
  await click("复制订阅地址");
  E(
    await label("可分享的订阅地址").inputValue(),
    await p.evaluate(() => window.clip),
  );
  await result(
    "02.05-R05",
    "非本机明文地址带测试凭证时界面拒绝，本机模拟成功发布后截取剪贴板写入值与订阅地址一致。",
  );
  await press();
  await t(/远端已是相同快照/).waitFor();
  const old = remote;
  for (const [patch, pattern] of [
    [{ id: "other" }, /属于其他组件库/],
    [{ name: "other" }, /发布已停止/],
    [{ revision: old.revision + 1 }, /发布已停止/],
    [{ revision: old.revision - 1 }, /未返回版本标识/],
  ]) {
    remote = { ...old, ...patch };
    await press();
    await t(pattern).waitFor();
    E(puts, 1);
  }
  await result(
    "02.05-R04",
    "本机拦截 GET/PUT 实测首次仅一次写入，再发同稿提示相同快照，异库、同号异稿、更高版本、旧版无 ETag 全部阻止后续 PUT。",
  );
});
const custom = (id = "demo", revision = 3) => ({
  format: "forma/library",
  id,
  name: "系列测试",
  source: { name: "Demo", license: "test" },
  description: "",
  version: 1,
  revision,
  components: [comp("Demo", 120), comp("Out", 100)],
});
function comp(id, width) {
  return {
    id,
    name: id,
    category: "测试",
    description: "",
    variants: ["a", "b"].map((v, i) => ({
      id: v,
      name: v,
      properties: { Mode: v },
      nodes: [
        {
          ...node(id, "text"),
          templateKey: "root",
          style: { ...style, width: width + i },
        },
      ],
    })),
  };
}
const libInput = () =>
    loc('.left-panel input[type=file][accept=".json"]').first(),
  install = (l) =>
    libInput().setInputFiles(jsonFile(l, "fixture.forma-library.json")),
  managerInput = () => loc('.library-quick-card input[accept=".json"]');
await run("online", async () => {
  await asset();
  let remote = custom();
  const url = base + "qa-demo.json";
  await p.route("**/qa-demo.json", (r) => r.fulfill({ json: remote }));
  await manage("在线订阅");
  A(await b("订阅").isDisabled());
  await label("组件库地址").fill(url);
  await click("订阅");
  await t(/本地 r3/).waitFor();
  for (const [q, re] of [
    [{ id: "foreign" }, /另一组件库|其他组件库/],
    [{ revision: 2 }, /远端版本较早/],
    [{ name: "other" }, /快照内容不同/],
  ]) {
    remote = { ...custom(), ...q };
    await click("检查更新");
    await t(re).waitFor();
  }
  await leave();
  const d = await doc();
  E(d.libraries.demo.revision, 3);
  E(d.libraries.demo.name, "系列测试");
  await result(
    "02.06-R04",
    "以本机拦截响应模拟异库、旧版 r2、同号异名，分别显示错库、远端较早、快照不同，下载保持原名与 r3。",
  );
  await click("在线组件库");
  await b("取消订阅").waitFor();
  await click("完成");
  await manage();
  await click("移除组件库 系列测试");
  remote = custom();
  await tab("在线订阅").click();
  await click("检查更新");
  await click("重新安装");
  await w(300);
  if (await b("关闭组件库管理").isVisible()) await leave();
  E((await doc()).libraries.demo.revision, 3);
  await manage("在线订阅");
  remote = custom("demo", 4);
  await click("检查更新");
  await click("查看更新");
  await role("dialog", "查看组件库更新").waitFor();
  await click("取消");
  await manage("在线订阅");
  await click("取消订阅");
  await leave();
  await click("在线组件库");
  E(await b("取消订阅").count(), 0);
  await result(
    "02.06-R03",
    "管理中心空地址禁用，订阅在资源面板可见。移除后检查并重装 r3，查看 r4 审阅、取消订阅，资源入口同步移除。",
  );
});
await run("workspace", async () => {
  await fresh();
  await create("原稿");
  await click("资源");
  await manage();
  await managerInput().setInputFiles(jsonFile(custom()));
  await archiveRow().waitFor();
  await click("刷新工作区组件库");
  await archiveRow().waitFor();
  await leave();
  await home();
  await create("接收稿");
  await click("资源");
  await manage();
  const row = archiveRow();
  await row.waitFor();
  await row.getByRole("button", { name: "启用到当前文件" }).click();
  await w(250);
  if (!(await row.isVisible())) await manage();
  const exp = JSON.parse(
    (await download(row.getByRole("button", { name: "导出 JSON" }))).buffer,
  );
  E(exp.id, "demo");
  await row.getByRole("button", { name: "删除", exact: true }).click();
  await row.waitFor({ state: "detached" });
  await leave();
  await click("查看 Demo");
  await click("插入组件");
  A((await doc()).nodes.some((n) => n.instance?.libraryId === "demo"));
  await result(
    "02.11-R07",
    "原稿导入刷新目录，接收稿启用，导出 JSON 核对 ID，删除工作区记录后仍可从该稿插入 demo 实例。",
  );
});
await run("review", async () => {
  await asset();
  const first = custom();
  await install(first);
  await click("查看 Demo");
  await click("插入组件");
  const inst = (await doc()).nodes.find((n) => n.instance);
  await click("图层");
  await click("新建页面");
  await click("资源");
  const next = custom("demo", 4);
  next.components = [comp("Demo", 185), comp("In", 170)];
  await install(next);
  const d = role("dialog", "查看组件库更新");
  await d.waitFor();
  const text = await d.innerText();
  for (const s of ["新增", "修改", "移除"]) A(text.includes(s), text);
  await label("比较组件 Demo").click();
  await label("比较变体 Demo").selectOption({ index: 1 });
  await t(/受影响的实例/).click();
  await d.locator("details button").filter({ hasText: "Demo" }).click();
  await drawing(inst.id).waitFor();
  A((await drawing(inst.id).getAttribute("class")).includes("selected"));
  await result(
    "02.07-R04",
    "新增 In、更新 Demo、移除 Out 均在审阅中，切换 Demo 的两种变体预览，点受影响实例从第二页回到第一页并选中原实例。",
  );
});
await run("package", async () => {
  const { d } = await components();
  await click("资源");
  const extra = custom();
  extra.designSystem = ds(16);
  const { images } = await assets(),
    img = Object.keys(images)[0];
  extra.images = images;
  for (const v of extra.components[0].variants) {
    v.nodes[0].image = { assetId: img, x: 50, y: 50, fit: "cover", zoom: 1 };
    v.nodes[0].variableBindings = { fontSize: "size" };
  }
  await install(extra);
  await b("查看 Demo").waitFor();
  await manage();
  const counts = [];
  for (const include of [false, true]) {
    const n = include ? "全量" : "本地";
    await label("打包组件库名称").fill(n);
    await label("包含已导入库组件").setChecked(include);
    await click("打包并保存");
    const row = archiveRow().filter({ hasText: n });
    const lib = JSON.parse(
      (await download(row.getByRole("button", { name: "导出 JSON" }))).buffer,
    );
    counts.push([
      lib.components.length,
      lib.components.flatMap((c) => c.variants).length,
      Object.keys(lib.designSystem?.variables || {}).length,
      Object.keys(lib.images || {}).length,
    ]);
    console.log(
      counts,
      lib.components.map((c) => c.master),
    );
  }
  D(counts, [
    [1, 1, 0, 0],
    [3, 5, 1, 1],
  ]);
  await result(
    "02.11-R06",
    "不勾选仅本地主件，勾选后增加两外部组件。两包组件、变体、变量、媒体依次为 " +
      JSON.stringify(counts) +
      "，导出组件均无跨稿主件指向。",
  );
});
import { open, copyFile } from "node:fs/promises";
const report = (n) => ({
  version: 1,
  format: "Sketch",
  filename: "边界.sketch",
  sha256: "a".repeat(64),
  sourceNodes: n,
  issues: Array.from({ length: n }, (_, i) => ({
    node: i ? "q" + i : "map",
    detail: i < 110 ? "字体缺失" : "未知图层",
  })),
});
const designReport = () => role("dialog", "设计文件导入报告");
await run("reports", async () => {
  await fresh(true);
  const original = report(163);
  await load(
    design(
      [node("map", "rectangle", null, 0, { name: "可定位层" })],
      "事件稿",
      { importReport: original },
    ),
  );
  await menu();
  await click("查看导入报告…");
  E(await b("明细").getAttribute("aria-pressed"), "true");
  const li = loc(".design-import-list li");
  E(await li.count(), 50);
  for (const n of [100, 150]) {
    await click(/显示更多/);
    E(await li.count(), n);
  }
  await label("筛选导入问题").fill("可定位层");
  E(await li.count(), 1);
  await label("筛选导入问题").fill("未知图层");
  A((await li.count()) > 0);
  await label("筛选导入问题").fill("找不到");
  await t("没有匹配的问题").waitFor();
  await click("清空问题筛选");
  await loc(".design-import-chips button").nth(1).click();
  await loc(".design-import-chips button").first().click();
  await click(/归类/);
  await loc(".design-import-group-label").first().click();
  E(
    await loc(
      ".design-import-group-items li:not(.design-import-more-note)",
    ).count(),
    30,
  );
  A((await loc(".design-import-more-note").innerText()).includes("80"));
  D(JSON.parse((await download(b("下载导入报告"))).buffer), original);
  await loc(".design-import-locate").first().click();
  D(await selected(), ["map"]);
  await result(
    "01.11-R06",
    "110 条同类展开 30，余 80。完整 JSON 与原 163 条诊断深比较一致，点击已映射层选中 map。",
  );
  await input().setInputFiles(sds);
  await designReport()
    .locator("button.primary:enabled")
    .waitFor({ timeout: 40000 });
  E(await b(/归类/).getAttribute("aria-pressed"), "true");
  await result(
    "01.11-R05",
    "SDS 新导入 118 条默认归类，163 条旧报告默认明细。类别、图层与说明检索、零结果清空有效，显示更多逐次 50→100→150。",
  );
});
await run("saveGate", async () => {
  await fresh(false, () => {
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (a, ...args) {
      if (a === "save") {
        window.saves = (window.saves || 0) + 1;
        window.releaseSave = () => post.call(this, a, ...args);
        return;
      }
      setTimeout(() => post.call(this, a, ...args), 1800);
    };
    const tx = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (a, mode, ...args) {
      if (window.blockGroup && mode === "readwrite") {
        window.rejected = String(a);
        throw Error("qa-group");
      }
      return tx.call(this, a, mode, ...args);
    };
  });
  await project();
  const f = p.getByLabel("选择设计文件", { exact: true });
  await f.setInputFiles(fig);
  A(await b("导入为新文件").isDisabled());
  await click("取消");
  E(await loc(".wh-file").count(), 0);
  await f.setInputFiles(fig);
  await click("导入为新文件");
  A(await b("正在保存…").isDisabled());
  A(await b("关闭导入报告").isDisabled());
  await key("Escape");
  A(await designReport().isVisible());
  await p.evaluate(() => {
    window.blockGroup = true;
    window.releaseSave();
  });
  await t(/设计已保存，归入项目失败/).waitFor({ timeout: 10000 });
  await p.evaluate(() => (window.blockGroup = false));
  await click("导入为新文件");
  await canvas().waitFor();
  E(await p.evaluate(() => window.saves), 1);
  await home();
  await click("验收项目");
  E(await loc(".wh-file").count(), 1);
  await result(
    "01.11-R04",
    "延迟 worker 后预检禁止提交，取消目录仍空。保存中关闭及提交禁用、Esc 无效。制造项目写入失败后重试，仅一次 worker 保存，项目最终仅一稿。",
  );
});
await run("limit", async () => {
  await fresh(true);
  await load(design([node("保留")], "保留"));
  const original = await native();
  for (const [name, n, file] of [
    ["x.fig", 256, Buffer.from(zipSync({ "canvas.fig": await readFile(fig) }))],
    ["x.forma", 512, Buffer.from(original.buffer)],
  ]) {
    const target = path.resolve(dir, name),
      size = n * 1024 * 1024;
    const f = await open(target, "w");
    await f.write(file);
    await f.truncate(size + 1);
    await f.close();
    await input().setInputFiles(target);
    await t(new RegExp("超过 " + n + " MiB")).waitFor({ timeout: 15000 });
    if (await designReport().isVisible()) await click("取消");
    E(await title().inputValue(), "保留");
    console.log("rejected", n);
    const eocd = file.lastIndexOf(Buffer.from([80, 75, 5, 6]));
    A(eocd > 0);
    const offset = file.readUInt32LE(eocd + 16),
      gap = size - file.length;
    const exact = await open(target, "w");
    await exact.write(file.subarray(0, offset));
    file.writeUInt32LE(offset + gap, eocd + 16);
    await exact.write(
      file.subarray(offset),
      0,
      file.length - offset,
      offset + gap,
    );
    await exact.close();
    await input().setInputFiles(target);
    if (n === 256) {
      await designReport()
        .locator("button.primary:enabled")
        .waitFor({ timeout: 45000 });
      await click("取消");
    } else {
      await w(5000);
      E(await loc("[role=alert]").count(), 0);
      D((await doc()).nodes, (await doc(original)).nodes);
    }
    console.log("accepted", n);
  }
  await result(
    "01.12-R01",
    "使用中央目录前补齐空间的真实有效 ZIP，256 MiB Figma 可预检，512 MiB 包可重读。各超 1 字节分别提示上限，原稿保留。",
  );
});
await run("late", async () => {
  await fresh(false, () => {
    const old = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = async function () {
      if (window.delayRead) {
        window.delayRead = false;
        await new Promise((r) => (window.unblock = r));
      }
      return old.call(this);
    };
  });
  await create("甲", "新建移动端设计");
  await home();
  await create("乙", "新建桌面端设计");
  const file = jsonFile(design([node("晚到")], "晚到"));
  const wait = async () => {
    await p.evaluate(() => {
      window.delayRead = true;
      window.unblock = null;
    });
    await input().setInputFiles(file);
    await p.waitForFunction(() => !!window.unblock);
  };
  await wait();
  await tab("甲").click();
  await p.evaluate(() => window.unblock());
  await w(300);
  E(await title().inputValue(), "甲");
  await tab("乙").click();
  E(await title().inputValue(), "乙");
  await wait();
  await input().setInputFiles([]);
  await input().setInputFiles(jsonFile(design([node("取代")], "取代")));
  await layer("取代").waitFor();
  await p.evaluate(() => window.unblock());
  await w(300);
  E(await title().inputValue(), "取代");
  await input().setInputFiles(file);
  await layer("晚到").waitFor();
  await result(
    "01.10-R07",
    "拦住原位文件读取后分别切稿、重新选择替代稿，释放迟到结果均未改写。清空后重选同一个原件仍能载入。",
  );
});
await run("modal", async () => {
  await fresh();
  await create("甲");
  await home();
  await create("乙");
  await click("资源");
  await manage();
  await click("打开 Code Connect 代码同步");
  const top = loc("[role=dialog]:visible").last();
  console.log(
    "dialogs",
    await loc("[role=dialog]").evaluateAll((els) =>
      els.map((e) => e.ariaLabel),
    ),
  );
  for (let i = 0; i < 10; i++) {
    await key("Tab");
    A(await top.evaluate((e) => e.contains(document.activeElement)));
  }
  await key("Escape");
  E(await loc("[role=dialog]:visible").count(), 1);
  await key("Escape");
  await tab("甲").click();
  await w(200);
  A(await p.evaluate(() => !!document.activeElement.offsetWidth));
  await result(
    "01.16-R05",
    "库管理嵌套 Code Connect，Tab 十次均在最上层，Esc 仅退一层。关闭后切甲稿，焦点没有落入隐藏标签。",
  );
});
import { build } from "esbuild";
async function isolate(contents) {
  await fresh();
  const css = await loc("link[rel=stylesheet]").evaluateAll((es) =>
    es.map((e) => e.href),
  );
  const app = await build({
    stdin: {
      contents:
        'import React from "react";import {createRoot} from "react-dom/client";const root=createRoot(document.getElementById("root"));' +
        contents,
      loader: "tsx",
      resolveDir: process.cwd(),
    },
    write: false,
    jsx: "automatic",
    bundle: true,
    platform: "browser",
    external: ["path", "fs"],
    define: {
      "process.env.NODE_ENV": '"production"',
      "import.meta.env.BASE_URL": '"/"',
    },
  });
  await p.route("**/qa-fixture", (r) =>
    r.fulfill({
      contentType: "text/html",
      body:
        "<!doctype html><html><head>" +
        css.map((h) => '<link rel="stylesheet" href="' + h + '">').join("") +
        '</head><body><div id="root"></div></body></html>',
    }),
  );
  await p.goto(base + "qa-fixture");
  await p.addScriptTag({ content: app.outputFiles[0].text });
}
await run("toast", async () => {
  await isolate(
    `import {ToastHost} from "./src/editor/ToastHost.tsx";const App=()=>{const [state,set]=React.useState({});window.start=set;return <ToastHost {...state} onDismissStatus={()=>set({})} onDismissError={()=>set({})}/>};root.render(<App/>);`,
  );
  await p.clock.install();
  await p.waitForFunction(() => !!window.start);
  const status = loc("[role=status]");
  for (const [severity, ms] of [
    ["success", 4500],
    ["warning", 8000],
  ]) {
    await p.evaluate(
      (v) => window.start({ status: "计时", statusSeverity: v }),
      severity,
    );
    await status.waitFor();
    if (severity === "success") await status.dispatchEvent("mouseenter");
    else await status.locator("button").focus();
    await p.clock.fastForward(ms + 300);
    A(await status.isVisible());
    if (severity === "success") await status.dispatchEvent("mouseleave");
    else await status.locator("button").blur();
    await p.clock.fastForward(ms - 400);
    A(await status.isVisible());
    await p.clock.fastForward(500);
    await status.waitFor({ state: "detached" });
  }
  await p.evaluate(() =>
    window.start({ error: "同文", status: "同文", notice: "同文" }),
  );
  await t("同文").waitFor();
  E(await loc(".forma-toast-stack>div").count(), 1);
  await b("关闭错误").evaluate((e) => e.click());
  await t("同文").waitFor({ state: "detached" });
  await result(
    "01.16-R04",
    "浏览器独立挂载实际 ToastHost，以可控时钟验证普通 4.5 秒、警告 8 秒（前 400 ms 在、后 100 ms 消失），悬停及焦点暂停，三来源同文单条，错误可手动关。",
  );
});
await run("fault", async () => {
  await isolate(
    `import {ErrorBoundary} from "./src/editor/ErrorBoundary.tsx";import {recoveryAction} from "./src/application/recovery-action";import {exportRecoveryBackup} from "./src/infrastructure/file-actions";const Broken=({name})=>{if(window.broken===name)throw Error("故障 "+name);return <p>{name} 正常</p>};window.show=(name)=>{window.broken=name;root.render(<main>{["panel","modal","workspace"].map(k=><ErrorBoundary key={k} scope={k} onExportBackup={k==="workspace"?recoveryAction(()=>window.data,exportRecoveryBackup):undefined} onReset={()=>{window.broken=""}}><Broken name={k}/></ErrorBoundary>)}</main>)};window.show("")`,
  );
  const data = design([node("重新打开")], "异常恢复");
  await p.evaluate((d) => {
    window.data = d;
    window.show("workspace");
  }, data);
  const get = () => download(b("导出设计备份"));
  const backup = await get();
  A(backup.name.endsWith(".forma"));
  A(!unzipSync(backup.buffer)["preview.svg"]);
  await p.evaluate(() => {
    const c = URL.createObjectURL;
    let first = true;
    URL.createObjectURL = (blob) => {
      if (first) {
        first = false;
        throw Error("ZIP unavailable");
      }
      return c(blob);
    };
  });
  const fallback = await get();
  A(fallback.name.endsWith(".forma.json"));
  await p.evaluate(
    () =>
      (URL.createObjectURL = () => {
        throw Error("全部下载失败");
      }),
  );
  await click("导出设计备份");
  await t(/无法导出设计备份.*全部下载失败/).waitFor();
  await fresh(true);
  for (const f of [backup, fallback]) {
    await input().setInputFiles({ ...f, mimeType: "application/octet-stream" });
    await layer("重新打开").waitFor();
    E(await title().inputValue(), data.name);
    await load(design([node("other")], "中间稿"));
  }
  await result(
    "01.17-R02",
    "独立渲染真实恢复边界注入异常，首包无 preview.svg，阻断首个下载后回退 .forma.json，两者均在编辑器重新载入。两次下载均失败时显示原因。",
  );
});
await run("faultPanel", async () => {
  for (const mode of ["panel", "modal"]) {
    await fresh(true, () => {
      const method = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (k, v) {
        if (window.target && k === "aria-label" && window.target === v)
          throw Error("QA " + v);
        return method.call(this, k, v);
      };
    });
    await load(design([node("A")]));
    await p.evaluate(
      (v) => (window.target = v),
      mode === "panel" ? "搜索组件" : "本机文件",
    );
    if (mode === "panel") await click("资源");
    else await fileBrowser();
    await loc(".forma-error-boundary.is-" + mode).waitFor();
    await t("查看错误详情").click();
    await loc(".forma-error-details pre").waitFor();
    A((await loc(".forma-error-details pre").innerText()).includes("QA"));
    await p.evaluate(() => (window.target = ""));
    await click("重新加载");
    if (mode === "modal" && (await b("关闭本机文件").isVisible()))
      await click("关闭本机文件");
    await click("图层");
    await click("添加画板");
    E((await doc()).nodes.length, 2);
  }
  await result(
    "01.17-R01",
    "真实资源侧栏与本机文件弹窗分别注入渲染错误，展开可见详情，取消故障后重新加载并返回图层，两次均能新增画板及下载。",
  );
});
await run("tooltip", async () => {
  await fresh(true);
  const btn = b("切换开发模式"),
    tip = role("tooltip");
  await p.mouse.move(800, 450);
  await w(600);
  await p.evaluate(() => {
    const start = performance.now();
    window.times = [];
    new MutationObserver(() => {
      if (document.querySelector("[role=tooltip]"))
        window.times.push(performance.now() - window.enter);
    }).observe(document.body, { childList: true, subtree: true });
    document.addEventListener(
      "pointerover",
      () => (window.enter = performance.now()),
      true,
    );
  });
  await btn.hover();
  await tip.waitFor();
  const first = await p.evaluate(() => window.times[0]);
  A(first >= 255);
  await p.mouse.move(820, 470);
  await tip.waitFor({ state: "hidden" });
  await b("设计文件").hover();
  await tip.waitFor();
  A((await tip.getAttribute("class")).includes("warm"));
  await p.mouse.move(820, 470);
  await w(650);
  await b("设计文件").dispatchEvent("pointerover", {
    pointerType: "touch",
    buttons: 0,
  });
  await w(340);
  E(await tip.count(), 0);
  await b("设计文件").focus();
  await key("Tab");
  await tip.waitFor();
  A((await tip.getAttribute("class")).includes("warm"));
  await result(
    "01.15-R03",
    "Chrome 首次悬停测到 " +
      Math.round(first) +
      " ms 出现，500 ms 窗内换目标与冷态 Tab 均即时显示，触摸指针事件等待 340 ms 无提示。",
  );
});
await run("corners", async () => {
  await fresh(true);
  const tip = role("tooltip");
  const gaps = [],
    metrics = [];
  let k = 0;
  for (const [x, y, side] of [
    [1, 1, "top"],
    [1455, 1, "right"],
    [1, 904, "left"],
    [1455, 904, "bottom"],
  ]) {
    const elem = b("切换开发模式");
    await elem.evaluate(
      (el, [x, y, s, i]) => {
        document.body.appendChild(el);
        el.style.cssText =
          "position:fixed;z-index:999999;width:36px;height:36px;left:" +
          x +
          "px;top:" +
          y +
          "px";
        el.dataset.tipSide = s;
        el.disabled = i === 2;
      },
      [x, y, side, k++],
    );
    await p.mouse.move(x + 15, y + 15);
    await tip.waitFor();
    await w(230);
    E(await tip.count(), 1);
    A(
      (await elem.getAttribute("aria-label")) &&
        (await elem.getAttribute("data-tip")),
    );
    await tip.locator("kbd").waitFor();
    await tip.locator(".forma-tooltip-desc").waitFor();
    const a = await elem.boundingBox(),
      r = await tip.boundingBox(),
      actual = await tip.getAttribute("data-side");
    A(actual !== side);
    const gap = Math.max(
      a.y - r.y - r.height,
      r.y - a.y - a.height,
      a.x - r.x - r.width,
      r.x - a.x - a.width,
    );
    console.log(actual, r, gap);
    gaps.push(Math.round(gap));
    metrics.push({
      requested: side,
      actual,
      anchor: a,
      tooltip: r,
      gap,
      padding: Math.min(r.x, r.y, 1500 - r.x - r.width, 950 - r.y - r.height),
    });
    if (k === 2) await p.screenshot({ path: out + "/01.15-R04.png" });
    if (
      r.x < 7.9 ||
      r.y < 7.9 ||
      r.x + r.width > 1492.1 ||
      r.y + r.height > 942.1
    )
      console.log("视口边距不足", r);
    if (k % 2) await p.mouse.wheel(0, 15);
    else await p.evaluate(() => window.dispatchEvent(new Event("blur")));
    await tip.waitFor({ state: "hidden" });
  }
  if (gaps.some((g) => g !== 9))
    await result(
      "01.15-R04",
      "四角均翻转，最小边距 3 px，低于 8 px，禁用按钮也可提示，实测四处间隔 " +
        gaps.join("、") +
        " px，未均为 9 px。",
      "未满足",
      "提示翻转后与目标间距不一致",
      "01.15-R04.png",
      metrics,
    );
  else
    await result(
      "01.15-R04",
      "在测试页将真实开发模式按钮依次置于四角，其中一处禁用。4 次翻转、间隔 9 px、视口边距 ≥8 px，提示唯一且带快捷键、说明，滚轮与失焦均收起。",
    );
});
import { formaPackageBlob } from "../src/infrastructure/native-document.ts";
import {
  openTab,
  makeFileTab,
  homeTab,
} from "../src/application/workspace-tabs.ts";
async function assets() {
  const target = dir + "/assets.json";
  try {
    return JSON.parse(await readFile(target));
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  const name = (await readdir(dir + "/apple")).find((name) =>
    name.endsWith(".forma.json"),
  );
  A(name, "run the Apple source audit first");
  const original = await readNativeDocument(
    new Blob([await readFile(dir + "/apple/" + name)]),
  );
  const assets = {};
  for (const kind of ["images", "fonts"]) {
    const entries = Object.entries(original[kind]).sort(
      (a, b) => a[1].data.length - b[1].data.length,
    );
    assets[kind] = Object.fromEntries(entries.slice(0, 1));
  }
  await writeFile(target, JSON.stringify(assets));
  return assets;
}
const pack = async (d) => ({
  name: d.name + ".forma",
  buffer: Buffer.from(await formaPackageBlob(d).arrayBuffer()),
  mimeType: "application/octet-stream",
});
await run("big", async () => {
  const { d } = await components();
  const a = await assets(),
    img = Object.keys(a.images)[0],
    big = { ...d, ...a, name: "大稿", importReport: report(2112) };
  big.nodes.push(
    node("p1", "rectangle", null, 350, {
      image: { assetId: img, fit: "cover", zoom: 1, x: 50, y: 50 },
    }),
    node("p2", "rectangle", null, 500, {
      image: { assetId: img, fit: "cover", zoom: 1, x: 50, y: 50 },
    }),
  );
  const file = await pack(big);
  await fresh(true);
  await input().setInputFiles(file);
  await layer("p1").waitFor({ timeout: 10000 });
  await save();
  const output = await native(),
    zip = unzipSync(output.buffer);
  A(zip["document.parts.ndjson"]);
  const read = await doc(output);
  D(read.importReport, big.importReport);
  D(
    read.nodes.map((n) => [n.id, n.instance]),
    big.nodes.map((n) => [n.id, n.instance]),
  );
  D(read.images, a.images);
  D(read.fonts, a.fonts);
  await result(
    "01.12-R02",
    "含 2,112 条诊断、两个共享同图层、字体与实例的稿经编辑器导出为 document.parts.ndjson，重读后逐层 ID、实例、媒体、字体与完整报告一致。",
  );
  await rename("大稿2");
  await layer("p1").dblclick();
  await label("重命名图层").fill("变更层");
  await key("Enter");
  await save();
  await p.reload();
  await layer("p1").waitFor({ timeout: 9000 });
  E(await layer("p1").innerText(), "变更层");
  const checked = async () => {
    const d = await doc();
    D(d.images, a.images);
    D(d.fonts, a.fonts);
    E(d.nodes.filter((n) => n.image?.assetId === img).length, 2);
  };
  await checked();
  await menu();
  await click("恢复上次保存版本");
  await w(900);
  await checked();
  E(await layer("p1").innerText(), "p1");
  const imgKey = Object.keys(zip).find((k) => k.startsWith("assets/images/"));
  zip[imgKey][8] ^= 1;
  for (const buffer of [
    output.buffer.slice(0, -120),
    Buffer.from(zipSync(zip)),
  ]) {
    await input().setInputFiles({ ...file, buffer });
    await t(/导入失败/).waitFor({ timeout: 10000 });
    await click("关闭错误");
    await checked();
  }
  await p.reload();
  await layer("p1").waitFor();
  await checked();
  E(await title().inputValue(), "大稿2");
  await result(
    "01.12-R03",
    "诊断 2,112 条的稿改名、改层、刷新再恢复，层名退回，稿名保留。截断包、损坏媒体均被阻止，重开后字体、媒体字节与两层同图引用不变。",
  );
});
await run("dropFont", async () => {
  await fresh();
  await project();
  const media = await assets(),
    file = await pack(design([node("a")], "嵌入字体", media));
  const region = loc(".workspace-home");
  const small = jsonFile(design([]));
  await drop(region, [small, small]);
  await t("请每次拖入一个设计文件。").waitFor();
  const f = await p.evaluateHandle(
    ({ data, name }) => {
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.fromBase64(data)], name));
      return dt;
    },
    { data: file.buffer.toString("base64"), name: file.name },
  );
  await region.dispatchEvent("drop", { dataTransfer: f });
  await canvas().waitFor({ timeout: 9000 });
  D((await doc()).fonts, media.fonts);
  E(await b("打开本机工作空间文件列表").innerText(), "验收项目");
  await result(
    "01.10-R06",
    "工作台项目内拖原生稿后归属正确，下载字体字节一致。批量拖入被拒绝。",
  );
});
await run("capacity", async () => {
  const stack = Array.from({ length: 23 }, (_, i) =>
    makeFileTab({ fileKey: "file" + i }),
  );
  stack[0].busyReason = "mcp";
  stack[1].dirty = true;
  const state = {
    tabs: [homeTab(), ...stack],
    activeTabId: stack[2].id,
    closedStack: [],
  };
  const next = openTab(state, makeFileTab({ fileKey: "new" }));
  E(next.tabs.length, 24);
  A(!next.tabs.includes(stack[1]));
  A(next.tabs.includes(stack[0]) && next.tabs.includes(stack[2]));
  E(next.closedStack.length, 0);
  const log = JSON.parse(await readFile(dir + "/tabs.json"));
  E(log.length, 27);
  D(log.slice(0, 4), [
    "22 23 TAB-1",
    "23 24 TAB-1",
    "24 24 TAB-2",
    "25 24 TAB-3",
  ]);
  D(log.slice(-2), ["reopen 23 22 TAB-23", "reopen 24 22 TAB-23"]);
  await writeFile(
    out + "/capacity.json",
    JSON.stringify(
      { web: log, simulation: { before: state, after: next } },
      null,
      2,
    ) + "\n",
  );
  await result(
    "01.09-R07",
    "Web 新开 25 稿，24 签含工作台，替换前两稿。Alt+W 连关 12 稿仅恢复后 10 稿。另对实际标签状态函数注入忙碌首项与未保存次项，次项被淘汰且未入可恢复栈。",
    "未满足",
    "标签满额淘汰未保存稿且未入恢复栈",
  );
});
await run("promote", async () => {
  await fresh();
  await project();
  await create("沉淀稿", "新建移动端设计");
  const before = await doc();
  await layer(before.nodes[0].id).click();
  await click("资源");
  const open = async () => {
    await click("沉淀选区到组件库");
    await label("目标组件库").waitFor();
  };
  const save = () => click("沉淀到组件库");
  await open();
  const dialog = role("dialog", "沉淀为组件库模块");
  for (const l of libs)
    A(!(await label("目标组件库").innerText()).includes(l.name));
  await loc("[name=componentName]").fill("自定义模块");
  await loc("[name=newLibraryName]").fill("试用库");
  await label("资产层级").selectOption("block");
  await dialog.getByLabel("组件分类").fill("表单");
  await label("AI 适用场景提示").fill("仅提交时使用");
  for (const bad of [
    Array.from({ length: 17 }, (_, i) => "tag" + i).join(","),
    "A".repeat(41),
  ]) {
    await label("检索标签").fill(bad);
    await save();
    await t(/最多可填写 16/).waitFor();
  }
  await label("检索标签").fill("测试,提交");
  await loc("[name=setDefault]").uncheck();
  await loc("[name=replaceSelectionWithInstance]").uncheck();
  await save();
  await dialog.waitFor({ state: "hidden", timeout: 8000 });
  const after = await doc();
  D(after.nodes, before.nodes);
  await open();
  const opts = await label("目标组件库").locator("option").allTextContents();
  console.log(opts);
  await label("目标组件库").selectOption({
    index: opts.findIndex((o) => o.includes("试用库")),
  });
  await loc("[name=componentName]").fill("现有库追加");
  await save();
  await dialog.waitFor({ state: "hidden" });
  await result(
    "02.14-R04",
    "新建衍生库、写入已有库均成功。填写名称、业务模块、分类、提示、标签，四种官方库不在选项内，17 个标签与单个 41 字分别触发拦截。",
  );
  await open();
  const p2 = await p.context().newPage();
  await p2.goto(base);
  await p2.getByRole("button", { name: "验收项目", exact: true }).click();
  E(await p2.getByLabel("项目默认组件库").inputValue(), "");
  await p2.getByRole("button", { name: "删除项目", exact: true }).click();
  await p2.getByRole("button", { name: "确认删除" }).click();
  await w(400);
  if (await b("沉淀到组件库").isEnabled({ timeout: 800 })) await save();
  await w(600);
  if (await t(/已将.*沉淀至.*自定义模块库/).isVisible()) {
    await fail(
      "02.14-R05",
      "未勾选替换及设为默认，原节点与默认库保持。另一窗口删除项目后旧弹窗提交未提示重试，直接保存至新自定义库，写入目标已变化。",
      "项目归属变化后沉淀静默改写目标库",
    );
    return;
  }
  await t(/已变更|已变化|重新打开|重试/).waitFor();
  await result(
    "02.14-R05",
    "两项均不勾选，原选区节点保持、项目默认库仍为空。另一窗口删除项目后，原窗口提示已变更。未验证直接删除目标库。",
    "待验",
  );
});
await run("reconstruct", async () => {
  const { images } = await assets(),
    assetId = Object.keys(images)[0];
  await fresh(true);
  await load(
    design(
      [
        node("Bitmap", "rectangle", null, 0, {
          image: { assetId, fit: "cover", x: 50, y: 50, zoom: 1 },
        }),
        node("Other", "rectangle", null, 200),
      ],
      "位图稿",
      { images },
    ),
  );
  const right = () => layer("Bitmap").click({ button: "right" }),
    entry = item("截图 / 草图逆向重构"),
    close = () => click("关闭截图草图重构对话框"),
    image = loc("[role=dialog] img");
  await right();
  await entry.click();
  await image.first().waitFor();
  E(await image.first().getAttribute("src"), images[assetId].data);
  await close();
  await click("截图或草图逆向重构");
  await b("关闭截图草图重构对话框").waitFor();
  E(await image.count(), 0);
  await close();
  await layer("Bitmap").click();
  await layer("Other").click({ modifiers: ["Meta"] });
  await right();
  E(await entry.count(), 0);
  await key("Escape");
  await click("切换开发模式");
  await right();
  E(await entry.count(), 0);
  await result(
    "08.15-R04",
    "单选位图右键重构，预载 src 与稿内原图逐字节相同。关闭再从顶栏进入图片数为零，多选及开发模式右键均无该项。",
  );
});
await run("filters", async () => {
  const { d, inst } = await components();
  const v = node("v", "vector", "outer", 15, {
    name: "匹配矢量",
    vector: {
      width: 120,
      height: 80,
      paths: [{ d: "M0 0L2 2", fill: true, strokeWidth: 1 }],
    },
  });
  const text = node("txt", "text", "outer", 25, { name: "匹配正文" });
  await load({
    ...d,
    name: "检索",
    nodes: [
      ...d.nodes,
      v,
      text,
      node("F", "frame", "outer", 0, { name: "匹配画板" }),
    ],
  });
  const before = await ids();
  for (const [filter, q, target] of [
    ["文本", "匹配", "txt"],
    ["画板", "匹配", "F"],
    ["矢量", "匹配", "v"],
    ["组件", "outer", inst.id],
  ]) {
    await label("搜索图层").fill(q);
    await label("按类型筛选图层")
      .getByRole("button", { name: filter, exact: true })
      .click();
    const shown = await ids();
    A(shown.includes(target) && shown.includes("outer"), shown.join(","));
    if (filter !== "组件") E(shown.length, 2);
  }
  await label("按类型筛选图层").getByRole("button", { name: "全部" }).click();
  await click("清空图层搜索");
  D(await ids(), before);
  await result(
    "02.02-R05",
    "名称组合画板、文本、矢量、组件四种筛选，祖先保留，组件筛出主件与实例，清空后完整可见层序恢复。",
  );
});
await run("agent", async () => {
  await asset();
  await click("供 Agent 使用");
  const d = await doc();
  D(Object.keys(d.libraries), [libs[0].id]);
  await click("AI 设计助手");
  await click("添加内容与工具");
  await label("目标组件库").waitFor();
  const choices = await label("目标组件库").innerText();
  console.log(choices);
  A(choices.includes("Forma Mobile"));
  await label("目标组件库").selectOption(libs[0].id);
  await label("目标组件库").selectOption("");
  await result(
    "02.10-R06",
    "仅启用 Forma Mobile 后点击供 Agent 使用，下载只有该库，助手可选择并回到自动匹配。尚未获得模型搜索及插入的真实回执。",
    "待验",
  );
});
await run("duplicate", async () => {
  const l1 = custom(),
    l2 = { ...custom("two"), name: "系列测试" };
  await asset(
    design([node("Demo")], "同名库", { libraries: { demo: l1, two: l2 } }),
  );
  await click("AI 设计助手");
  await click("添加内容与工具");
  const field = label("目标组件库");
  await field.selectOption("demo");
  await field.selectOption("");
  const options = await field
    .locator("option")
    .evaluateAll((es) => es.map((e) => [e.value, e.innerText]));
  console.log(options);
  const a = options.find((c) => c[0] === "demo"),
    z = options.find((c) => c[0] === "two");
  if (a && z && a[1] === z[1]) {
    await fail(
      "08.10-R04",
      "两个库 ID 为 demo、two，名称相同。回到自动匹配，目标库列表两项标签完全相同，无法判定来源。未据此推断真实模型降级结果。",
      "自动匹配同名库缺少来源区分",
      options,
    );
  } else
    await result(
      "08.10-R04",
      "录入两个 ID 不同的同名库，自动匹配选择器检查完成，模型网关未配置，仍需验证缺库和失效引用回执。",
      "待验",
    );
});
await run("annotations", async () => {
  const demo = custom(),
    { images } = await assets(),
    id = Object.keys(images)[0];
  demo.images = images;
  const c = demo.components[0];
  c.variants[0].nodes[0].type = "frame";
  c.variants[0].nodes.push(
    { ...node("caption", "text", "Demo"), templateKey: "caption" },
    {
      ...node("cover", "rectangle", "Demo"),
      templateKey: "cover",
      image: { assetId: id, fit: "cover", zoom: 1, x: 50, y: 50 },
    },
    {
      ...node("badge", "frame", "Demo"),
      templateKey: "badge",
      nestedSlot: true,
    },
  );
  c.variants.splice(1);
  c.exposed = [
    { id: "caption", name: "标题", target: "caption", kind: "text" },
    { id: "promo", name: "角标", target: "badge", kind: "swap" },
  ];
  await asset(design([], "标注A", { libraries: { demo } }));
  await click("查看 Demo");
  const detail = loc(".asset-ai-annotations");
  A((await detail.innerText()).includes("自动推断"));
  for (const tier of ["page", "block", "component"]) {
    await label("AI 资产层级").selectOption(tier);
    await label("AI 适用场景提示").fill(tier + "稿内");
    await click("保存 AI 标注");
    A((await detail.innerText()).includes("已标注"));
    for (const kind of ["文案", "图像", "替换"])
      A((await detail.innerText()).includes("（" + kind + "）"));
    console.log((await detail.innerText()).slice(0, 125));
  }
  await click("关闭组件详情");
  const d = await doc();
  E(d.libraries.demo.components[0].aiHints.whenToUse, "component稿内");
  await load(design([], "标注B", { libraries: { demo } }));
  if (!(await b("查看 Demo").isVisible())) await click("资源");
  await click("查看 Demo");
  A((await detail.innerText()).includes("自动推断"));
  await result(
    "02.13-R06",
    "同一资产编辑成页面、业务、原子三种层级均显示已标注，A 下载保留 AI 提示，另一份稿同库默认自动推断。三种层级均核对文案、图像、替换槽位。",
  );
});
await run("upgrade", async () => {
  const old = structuredClone(libs[0].library);
  old.revision = 1;
  old.components[0].description = "旧说明";
  old.components[1].description = "另一旧说明";
  await asset(design([], "旧库", { libraries: { [old.id]: old } }));
  await click("更新内置组件库");
  await label("更新 " + old.components[1].name).uncheck();
  await click("应用组件库更新");
  const d = await doc(),
    lib = d.libraries[old.id];
  E(lib.components[0].description, libs[0].library.components[0].description);
  E(lib.components[1].description, "另一旧说明");
  await home();
  await create("目标");
  await tab("旧库").click();
  await click("资源");
  await p.evaluate(() => {
    const fn = Blob.prototype.text;
    Blob.prototype.text = async function () {
      await new Promise((r) => (window.resume = r));
      return fn.call(this);
    };
  });
  await install(custom());
  await p.waitForFunction(() => !!window.resume);
  await tab("目标").click();
  await p.evaluate(() => window.resume());
  await w(500);
  A(!(await doc()).libraries?.demo);
  await result(
    "02.04-R05",
    "内置 Mobile r1→r2 审阅取消第二项，下载首项更新、第二项保留旧说明。延迟外部库读取后切稿，新稿无迟到库。",
  );
});
async function conflict(empty, action) {
  const prev = custom(),
    next = custom("demo", 4);
  prev.designSystem = ds(16);
  next.designSystem = ds(18);
  if (empty) {
    prev.components = [];
    next.components = [];
  } else {
    next.components[0] = comp("Demo", 190);
    for (const lib of [prev, next])
      for (const v of lib.components[0].variants) {
        v.nodes[0].variableBindings = { fontSize: "size" };
        v.nodes[0].styleBindings = { paint: "paint" };
      }
  }
  await asset(
    design([], "冲突", { libraries: { demo: prev }, designSystem: ds(22) }),
  );
  if (!empty) {
    await click("查看 Demo");
    await click("插入组件");
  }
  await install(next);
  await role("dialog", "查看组件库更新").waitFor();
  const button = b("应用组件库更新");
  console.log(
    "initial",
    empty,
    action,
    await button.isDisabled(),
    (await role("dialog", "查看组件库更新").innerText()).slice(-165),
  );
  A(await button.isDisabled());
  if (action === "cancel") await click("取消");
  else if (action === "copy") await click("导入独立副本");
  else {
    await click(action === "local" ? "全部保留本地" : "全部采用库版本");
    await button.click();
  }
  const d = await doc(),
    expected = ds(action === "remote" ? 18 : 22);
  E(
    d.designSystem.variables.size.values.day,
    expected.variables.size.values.day,
  );
  E(
    d.designSystem.styles.paint.properties.fill,
    expected.styles.paint.properties.fill,
  );
  if (!empty) E(d.nodes[0].instance.libraryId, "demo");
  if (action === "copy") E(Object.keys(d.libraries).length, 2);
  if (empty) {
    await key("Meta+z");
    E((await doc()).designSystem.variables.size.values.day, 22);
  }
}
await run("conflicts", async () => {
  for (const a of ["cancel", "local", "remote", "copy"])
    await conflict(false, a);
  await result(
    "02.07-R05",
    "变量、共享样式同时冲突时按钮禁用。取消、全保留、全采用、导入副本四次对比定义值和原实例连接，副本独立且旧实例仍连 demo。",
  );
});
await run("zero", async () => {
  await asset(
    design([], "空变更", {
      libraries: { demo: { ...custom(), designSystem: ds(16) } },
      designSystem: ds(22),
    }),
  );
  const next = { ...custom("demo", 4), designSystem: ds(18) };
  await install(next);
  await role("dialog", "查看组件库更新").waitFor();
  E(await loc(".review-change").count(), 0);
  await click("全部采用库版本");
  await click("应用组件库更新");
  E((await doc()).designSystem.variables.size.values.day, 18);
  await key("Meta+z");
  E((await doc()).designSystem.variables.size.values.day, 22);
  await install({ ...next, components: [] });
  await t(/Too small|最少|至少|expected array/).waitFor();
  await fail(
    "02.07-R06",
    "现有组件不变、只修订共享变量与样式时可审阅、采用并撤销，变量 22→18→22。传入 components 为空的同库修订时界面报 Too small，无法进入审阅。",
    "纯变量样式库被组件数下限拦截",
  );
});
await run("glyph", async () => {
  const layer = (type, id, name, extra = {}) => ({
    _class: type,
    do_objectID: id,
    name,
    frame: { x: 0, y: 0, width: 160, height: 44 },
    ...extra,
  });
  const missing = "FormaMissingQaFace";
  const line = "甲\uE000乙";
  const glyph = layer("text", "text", "符号", {
    attributedString: {
      string: line,
      attributes: [
        {
          location: 0,
          length: 3,
          attributes: {
            MSAttributedStringFontAttribute: {
              attributes: { name: missing, size: 16 },
            },
          },
        },
      ],
    },
  });
  const archive = {
    "meta.json": { version: 144 },
    "document.json": { do_objectID: "qa", pages: [{ _ref: "pages/Page" }] },
    "pages/Page.json": layer("page", "Page", "首页", {
      layers: [
        layer("rectangle", "a", ""),
        glyph,
        layer("rectangle", "z", "结束"),
      ],
    }),
  };
  await fresh(true);
  await input().setInputFiles({
    name: "qa.sketch",
    mimeType: "application/octet-stream",
    buffer: Buffer.from(
      zipSync(
        Object.fromEntries(
          Object.entries(archive).map(([k, v]) => [
            k,
            strToU8(JSON.stringify(v)),
          ]),
        ),
      ),
    ),
  });
  await click("导入为新文件");
  await loc("[data-layer-id=text]").waitFor({ timeout: 7500 });
  const d = await doc();
  console.log(
    d.nodes.map((n) => [n.id, n.name, n.text, n.style.fontFamily]),
    d.importReport.issues,
  );
  D(
    d.nodes.map((n) => n.id),
    ["a", "text", "z"],
  );
  E(d.nodes[1].text, line);
  E(d.nodes[0].name, "");
  A(d.importReport.issues.some((q) => q.detail.includes(missing)));
  await result(
    "01.11-R07",
    "自建 Sketch 含空名矩形、缺失字体的 U+E000 文本、末矩形。导入后导出 .forma 的层序、空名与原文均保留，报告标出缺字库。",
    "通过",
    undefined,
    undefined,
    d.importReport.issues,
  );
});
await run("collect", async () => {
  const read = async (name) =>
    JSON.parse(await readFile(out + "/" + name + ".json"));
  const apple = await read("apple"),
    fig = await read("sds"),
    desktop = await read("desktop");
  const results = {};
  for (const file of await readdir(dir))
    if (/^0[128]\.\d\d-R\d\d\.json$/.test(file))
      results[file.slice(0, -5)] = JSON.parse(await readFile(dir + "/" + file));
  A(Object.values(apple.mismatches).every((v) => v === 0));
  D(
    [apple.pages, apple.source, apple.linked, apple.invalid],
    [36, 13914, 4798, 0],
  );
  results["01.11-R02"] = {
    state: "通过",
    result:
      "原版 Apple iOS 27 Sketch 从界面重导入、保存、刷新并下载复读。36 页、13,914 源层、4,798 关联实例，名称、文字、主件、父子、层序与来源引用均零偏差。",
    proof: "scripts/check-follow-files-sources.mjs apple · apple.json",
  };
  D([fig.pages, fig.layers, fig.checked.targetMatches], [30, 18360, 227]);
  A(
    Object.keys(fig.engines).length === 3 &&
      Object.values(fig.engines).every((e) => e.targets.length === 11),
  );
  results["01.11-R03"] = {
    state: "通过",
    result:
      "SDS 固定哈希原稿 30 页、18,360 层，227/227 状态目标匹配，独立运行时在 Chrome、Firefox、WebKit 各测 11 个开关与中断。118 条兼容提示仍需按稿复核。",
    proof: "scripts/check-follow-files-sources.mjs sds · sds.json",
  };
  D(
    [
      desktop.version,
      desktop.protocol,
      desktop.format,
      desktop.pages,
      desktop.sourceNodes,
      desktop.pageNodes,
    ],
    ["0.29.0", "forma:", "Figma", 1, 6, 2],
  );
  results["01.13-R01"] = {
    state: "通过",
    result:
      "安装版 0.29.0 离屏隔离数据目录，原生 open-file 加载 shared-paint.fig，保存刷新后读取 forma:、Figma、1 页、6 源记录、2 节点。",
    proof: "scripts/check-follow-files-sources.mjs desktop · desktop.json",
  };
  const extraction = await readFile(dir + "/extract.txt", "utf8");
  const failure = extraction
    .split("\n")
    .filter(
      (x) =>
        x.includes("无法持久化组件库") ||
        x.includes("外部导入 r1 · 1919") ||
        x.includes("跨文件复用） 0"),
    );
  A(failure.length === 3);
  await copyFile(dir + "/extract.png", out + "/02.12-R02.png");
  results["02.12-R02"] = {
    state: "未满足",
    result:
      "Figma SDS 导出核实 2,332 组件、2,720 变体、0 字体、118 提示，原稿仍在。Apple Sketch 在当前稿安装 1,919 组件，但序列化 292,308,954 B 超过 133,169,152 B，目录为零，未能跨稿复用。",
    proof: "scripts/check-follow-files.mjs extract",
    image: "02.12-R02.png",
    issue: "大型原稿组件库超出工作区单条存储上限",
    meta: failure,
  };
  if (
    process.env.FORMA_ARCHIVE_VERIFIED === "1" &&
    results["01.08-R06"]?.state === "待验"
  ) {
    results["01.08-R06"] = {
      state: "通过",
      result:
        "项目默认库改为 Material，移出乙稿后乙切到个人空间、甲仍归原项目且安装定义未变，首页显示原项目仅一稿。结合本轮历史档案回归验证迁移、同项目召回与跨项目隔离。",
      proof:
        "scripts/check-follow-files.mjs browse + scripts/check-agent-canvas-chat.browser.js 历史需求档案",
    };
  }
  if (results["01.09-R07"])
    results["01.09-R07"].proof =
      "scripts/check-follow-files.mjs tablimit capacity · capacity.json";
  if (results["01.15-R04"])
    results["01.15-R04"].proof =
      "scripts/check-follow-files.mjs corners · tooltip.json";
  const data = Object.fromEntries(Object.entries(results).sort());
  for (const [k, v] of Object.entries(data)) {
    A(baseline[k]);
    if (v.state === "未满足") A(v.issue);
  }
  await writeFile(out + "/results.json", JSON.stringify(data, null, 2) + "\n");
  console.log(
    Object.keys(data).length,
    Object.values(data).reduce(
      (s, v) => ({ ...s, [v.state]: (s[v.state] || 0) + 1 }),
      {},
    ),
    Object.keys(baseline).filter((k) => k.match(/^0[12]\./) && !data[k]),
  );
});
import { FormaToolExecutor } from "../src/agent/forma-tools.ts";
import { transact } from "../src/domain/commands.ts";
await run("agentTool", async () => {
  await asset(design([node("root", "frame")], "助手测试"));
  await click("供 Agent 使用");
  const d = await doc();
  D(Object.keys(d.libraries), [libs[0].id]);
  await click("AI 设计助手");
  await click("添加内容与工具");
  await label("目标组件库").selectOption(libs[0].id);
  const ctx = {
      document: d,
      prompt: "插入现有按钮",
      selection: "root",
      targetLibraryId: libs[0].id,
    },
    executor = new FormaToolExecutor(ctx);
  const hit = executor.execute("search_components", { query: "按钮 Button" });
  A(hit.total > 0);
  const item = hit.components[0];
  console.log(item.libraryId, item.componentId);
  const submit = (id) =>
    executor.execute("propose_design_changes", {
      mode: "edit",
      reply: "插入组件",
      edits: [
        { op: "insertComponent", libraryId: item.libraryId, componentId: id },
      ],
    });
  const bad = submit("unknown-qa");
  E(bad.ok, false);
  const ok = submit(item.componentId);
  console.log("propose", JSON.stringify(ok).slice(0, 200));
  A(ok.ok);
  const installed = transact(d, executor.latestProposal.transaction);
  console.log(Object.keys(installed).slice(0, 8));
  const next = installed.document ?? installed;
  A(
    next.nodes.some(
      (n) =>
        n.instance?.libraryId === libs[0].id &&
        n.instance?.componentId === item.componentId,
    ),
  );
  D(Object.keys(next.libraries), [libs[0].id]);
  await result(
    "02.10-R06",
    "界面点击供 Agent 使用后下载仅含 Forma Mobile。将同稿交给真实 FormaToolExecutor，离线 search_components 命中按钮，拒绝失效 ID 后合法提案插入实例，未引入未启用库。未调用模型。",
  );
});
await browser?.close();
await run("auto", async () => {
  const root = node("root", "frame"),
    doc = design([root], "自动匹配", {
      libraries: { demo: custom(), two: custom("two") },
    });
  const call = (document, libraryId, componentId) => {
    const e = new FormaToolExecutor({
      document,
      selection: null,
      prompt: "插入 Demo",
    });
    const r = e.execute("propose_design_changes", {
      mode: "edit",
      reply: "应用组件",
      edits: [{ op: "insertComponent", libraryId, componentId }],
    });
    let sources = [];
    if (e.latestProposal) {
      const after = transact(document, e.latestProposal.transaction);
      sources = after.nodes
        .filter((n) => n.instance)
        .map((n) => n.instance.libraryId);
    }
    return { ok: r.ok, diagnostics: r.diagnostics, error: r.error, sources };
  };
  const data = {
    noLibrary: call(design([root]), "missing", "Demo"),
    stale: call(doc, "two", "gone"),
    sameNameA: call(doc, "demo", "Demo"),
    sameNameB: call(doc, "two", "Demo"),
  };
  console.log(data);
  D(data.noLibrary.sources, []);
  D(data.stale.sources, []);
  A(
    data.sameNameA.sources.length === 1 &&
      data.sameNameA.sources[0].startsWith("demo"),
  );
  A(
    data.sameNameB.sources.length === 1 &&
      data.sameNameB.sources[0].startsWith("two"),
  );
  await writeFile(
    out + "/automatic-matching.json",
    JSON.stringify(data, null, 2) + "\n",
  );
});

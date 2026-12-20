import {
  runtimeModules,
  playerModules,
} from "../src/compiler/runtime-sources.ts";
// Use an isolated local preview. No agent provider is needed.
// 1. node scripts/check-follow-delivery-agents.mjs
// 2. FORMA_URL=http://127.0.0.1:5203/ node --import tsx scripts/check-follow-delivery.mjs [06.01-R01 ...]
// 3. Run check-follow-delivery-existing.mjs once per mode (mobile, motion, external).
//    Supply FORMA_IMPORT_FIXTURES for the SDS source folder and FORMA_URL for the local editor.
// 4. node scripts/check-follow-delivery-results.mjs to aggregate completed evidence.
import { launchQaBrowser } from "./qa-browser.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { unzipSync, zipSync, strFromU8 as str, strToU8 as bytes } from "fflate";
import { transformSync } from "esbuild";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const D = "docs/evidence/2026-12-14/ui-audit/recheck/delivery",
  T = "tmp/ui-238/delivery";
for (const dir of [D, T]) mkdirSync(dir, { recursive: true });
const url = new URL(process.env.FORMA_URL || "http://127.0.0.1:5203/");
const browser = await launchQaBrowser("chromium");
const tests = {};
const node = (id, parentId, type = "frame", style = {}, extra = {}) => ({
  id,
  parentId,
  name: id,
  text: type === "button" ? id : "",
  type,
  hidden: false,
  locked: false,
  style: {
    x: 0,
    y: 0,
    width: 320,
    height: 300,
    fill: "#f5f6f8",
    color: "#222222",
    fontSize: 16,
    gap: 0,
    padding: 0,
    layout: "free",
    radius: 0,
    ...style,
  },
  ...extra,
});
const go = (target) => ({ kind: "navigate", target });
const btn = (id, y, actions = [], parent = "Home", extra = {}) =>
  node(
    id,
    parent,
    "button",
    { x: 20, y, width: 144, height: 38, fill: "#aabbff" },
    { interaction: { actions, ...extra } },
  );
const field = (id, y, parent = "Home", extra = {}) =>
  node(
    id,
    parent,
    "frame",
    { x: 20, y, width: 230, height: 45 },
    { control: { kind: "textfield", label: id, value: "" }, ...extra },
  );
const fixture = (...nodes) => ({
  id: "journey",
  name: "Journey",
  schemaVersion: 1,
  revision: 0,
  tokens: {},
  designSystem: {
    collections: {
      ui: {
        id: "ui",
        name: "State",
        defaultModeId: "default",
        modes: [{ id: "default", name: "Default" }],
      },
    },
    variables: {},
    activeModes: {},
    styles: {},
  },
  nodes: [
    node("Home", null, "frame", {}, { interaction: { flow: "Main" } }),
    node(
      "Detail",
      null,
      "frame",
      { x: 400 },
      { interaction: { flow: "More" } },
    ),
    node("Sheet", null, "frame", { x: 800 }),
    ...nodes,
  ],
});
const variable = (doc, id, val) =>
  (doc.designSystem.variables[id] = {
    id,
    name: id,
    type: typeof val,
    collectionId: "ui",
    values: { default: val },
  });
const digest = (blob) => createHash("sha256").update(blob).digest("hex");
let p, id, log;
const note = (...a) => {
  log.push(a);
  console.log(id, ...a);
};
const b = (name, scope = p) => scope.getByRole("button", { name, exact: true }),
  f = (name, scope = p) => scope.getByLabel(name, { exact: true }),
  n = (name) => p.locator('[data-design-id="' + name + '"]').first(),
  q = (s) => p.locator(s),
  pick = (name) => b("选择图层 " + name).click(),
  press = (k) => p.keyboard.press(k),
  fill = async (name, value, key = "Enter") => {
    await f(name).fill(value);
    await f(name).press(key);
  };
const imp = async (doc, name = "journey.forma.json") => {
  await q('[data-testid="design-file-input"]').setInputFiles({
    name,
    mimeType: "application/json",
    buffer: Buffer.isBuffer(doc) ? doc : Buffer.from(JSON.stringify(doc)),
  });
  await b("选择图层 Home").waitFor();
};
const preview = async () => {
    await b("预览").click();
    await f("交互预览").waitFor();
  },
  closePreview = () => b("关闭预览").click();
const proto = async (doc, target = "Next") => {
  await imp(doc);
  await pick(target);
  await b("原型").click();
};
const composeAction = async (kind, target) => {
  await f("新动作类型").selectOption(kind);
  if (kind === "openLink") await f("新动作链接").fill(target);
  else if (target !== undefined) await f("新动作目标").selectOption(target);
  await b("确认添加").click();
};
const menu = () => f("文件菜单").last().click();
const download = async (l) => {
  let [d] = await Promise.all([p.waitForEvent("download"), l.click()]);
  const buffer = readFileSync(await d.path());
  note(d.suggestedFilename(), buffer.length, digest(buffer));
  return { name: d.suggestedFilename(), buffer };
};
const save = async () => {
  await menu();
  return (await download(b("保存本地副本 (.forma)"))).buffer;
};
const unpack = (buffer) => JSON.parse(str(unzipSync(buffer)["document.json"]));
const zip = async () => {
  await menu();
  return unzipSync((await download(b("导出整个文件为 React 项目…"))).buffer);
};
const snap = async () => {
  const file = id + ".png";
  await p.screenshot({ path: D + "/" + file });
  return file;
};
tests["06.01-R01"] = async () => {
  await proto(fixture(), "Home");
  await fill("流程名称", "结算");
  await fill("流程名称", "已弃用", "Escape");
  assert.equal(await f("流程名称").inputValue(), "结算");
  await preview();
  await f("预览流程").selectOption("Detail");
  await n("Detail").waitFor();
  await f("预览流程").selectOption("Home");
  await n("Home").waitFor();
  const names = await f("预览流程").locator("option").allInnerTexts();
  note(names);
  assert.match(names.join(), /结算/);
  return "Home 按 Enter 改名为「结算」，Esc 放弃「已弃用」。预览可切到 More，再选「结算」回 Home。";
};
tests["06.02-R02"] = async () => {
  await proto(fixture(btn("Next", 20)));
  for (const v of ["hover", "click", "delay"]) {
    await f("触发方式").selectOption(v);
    assert.equal(await f("触发方式").inputValue(), v);
  }
  assert.equal(await f("延迟毫秒").inputValue(), "1000");
  for (const x of [-1, 60001, 0, 60000]) {
    await fill("延迟毫秒", String(x));
    const v = await f("延迟毫秒").inputValue();
    note(x, v);
    assert.equal(+v, x);
    if (x < 0 || x > 60000) {
      assert.equal(await f("延迟毫秒").getAttribute("aria-invalid"), "true");
      await f("延迟毫秒").press("Escape");
      assert.equal(await f("延迟毫秒").inputValue(), "1000");
    }
  }
  const newRule = async () => {
    await b("添加交互").click();
    await f("新交互触发方式").selectOption("hover");
    await composeAction("navigate", "Detail");
  };
  for (let i = 0; i < 16; i++) await newRule();
  const count = () => p.getByRole("button", { name: /^删除交互 \d+$/ }).count();
  note(await count());
  assert.equal(await count(), 16);
  assert.ok(await b("添加交互").isDisabled());
  await b("删除交互 2").click();
  assert.equal(await count(), 15);
  await newRule();
  assert.equal(await count(), 16);
  return "悬停、点击、延迟可切换。默认 1000 ms，−1 与 60001 均提示错误，Esc 回退 1000，两个端点均接受。16 条附加交互后禁加，删第 2 条可再加。";
};
tests["06.02-R03"] = async () => {
  const doc = fixture(
    btn("Next", 20),
    btn(
      "Limit",
      74,
      Array.from({ length: 63 }, () => ({ kind: "reset" })),
    ),
  );
  variable(doc, "ready", false);
  await proto(doc);
  const add = b("添加动作"),
    k = f("动作类型"),
    up = b("上移动作"),
    down = b("下移动作"),
    check = async (...seq) => {
      const v = await k.evaluateAll((a) => a.map((x) => x.value));
      note(v);
      assert.deepEqual(v, seq);
    };
  await add.click();
  await composeAction("set", "ready");
  await f("值").selectOption("true");
  await add.click();
  await composeAction("navigate", "Detail");
  await check("set", "navigate");
  assert.ok(await up.first().isDisabled());
  assert.ok(await down.last().isDisabled());
  await up.last().click();
  await check("navigate", "set");
  await down.first().click();
  await check("set", "navigate");
  await b("删除动作").last().click();
  await check("set");
  await pick("Limit");
  assert.equal(await k.count(), 63);
  await add.click();
  await composeAction("navigate", "Detail");
  assert.equal(await k.count(), 64);
  assert.ok(await add.isDisabled());
  note("disabled", await k.count());
  return "设置变量与跳转两动作可上移、下移、删除，首项上移和尾项下移禁用。另从 63 增到 64 条后添加按钮禁用。";
};
tests["06.02-R04"] = async () => {
  await proto(fixture(btn("Next", 20, [go("Detail")]), btn("Flip", 90)));
  await b("管理原型变量").click();
  for (const type of ["boolean", "number"]) {
    await f("新变量类型").selectOption(type);
    await b("创建变量").click();
  }
  await b("关闭变量与样式").click();
  await pick("Flip");
  await b("添加动作").click();
  await composeAction("toggle", { index: 1 });
  await pick("Next");
  const values = await f("条件变量")
    .locator("option")
    .evaluateAll((a) => a.map((x) => [x.text, x.value]));
  note(values);
  const [, bool, num] = values;
  await f("条件变量").selectOption(bool[1]);
  await b("添加否则动作").click();
  await composeAction("navigate", "Sheet");
  for (const [v, op, val, flip, want] of [
    [bool, "equals", true, false, "Detail"],
    [bool, "equals", true, true, "Sheet"],
    [bool, "different", true, true, "Detail"],
    [bool, "different", true, false, "Sheet"],
    [num, "greater", 15, false, "Detail"],
    [num, "greater", 16, false, "Sheet"],
    [num, "less", 17, false, "Detail"],
    [num, "less", 16, false, "Sheet"],
  ]) {
    await f("条件变量").selectOption(v[1]);
    await f("比较方式").selectOption(op);
    if (v === num) await fill("值", String(val));
    else await f("值").selectOption(String(val));
    await preview();
    if (flip) await n("Flip").click();
    await n("Next").click();
    await n(want).waitFor();
    note(op, val, flip, want);
    await closePreview();
  }
  return "从「管理原型变量」创建布尔和数值变量。切换布尔值验等于与不等于，数值 16 分别与 15、16、17 比较大小，8 次分支都到预期画板。";
};
tests["06.02-R05"] = async () => {
  const doc = fixture(
    field("Key", 20, "Home", {
      interaction: {
        actions: [
          { kind: "input", variable: "tag" },
          { kind: "control", target: "Mirror", value: "ok" },
        ],
      },
    }),
    field("Mirror", 80),
    btn("Next", 150, [go("Detail")], "Home", {
      condition: { variable: "tag", operator: "equals", value: "Hi" },
      otherwise: [go("Sheet")],
    }),
    btn("Restart", 20, [{ kind: "reset" }], "Detail"),
  );
  variable(doc, "tag", "");
  await proto(doc);
  const disabled = await f("动作类型")
    .locator("option:disabled")
    .evaluateAll((a) => a.map((x) => x.value));
  note(disabled);
  assert.ok(disabled.includes("toggle"));
  await preview();
  await f("Key").fill("Hi");
  assert.equal(await f("Mirror").inputValue(), "ok");
  await n("Next").click();
  await n("Restart").click();
  for (const name of ["Key", "Mirror"])
    assert.equal(await f(name).inputValue(), "");
  await n("Next").click();
  await n("Sheet").waitFor();
  note("Detail > reset > Sheet");
  return "输入 Hi 写入字符串变量，另一输入框变为 ok，条件命中 Detail。重新开始后两框清空，同一条件转到 Sheet。无布尔变量时不能选择切换动作。";
};
tests["06.02-R06"] = async () => {
  await proto(fixture(btn("Next", 20, [go("Detail")]), btn("Link", 80)));
  await f("需要联网").check();
  await b("添加否则动作").click();
  await composeAction("navigate", "Sheet");
  await pick("Link");
  await b("添加动作").click();
  await composeAction("openLink", url.origin + "/qa-link");
  const target = url.origin + "/qa-link";
  for (const v of [
    "https://example.org/",
    target,
    "ftp://example.org",
    "mailto:a@example.org",
    "data:text/plain,a",
  ]) {
    await fill("链接地址", v);
    const actual = await f("链接地址").inputValue();
    note(v, actual);
    assert.equal(actual, /^http/.test(v) ? v : target);
  }
  await p
    .context()
    .route(target, (r) =>
      r.fulfill({ body: "ready", contentType: "text/html" }),
    );
  await preview();
  const [popup] = await Promise.all([
    p.context().waitForEvent("page"),
    n("Link").click(),
  ]);
  await popup.waitForLoadState();
  assert.equal(popup.url(), target);
  assert.ok(await popup.evaluate(() => window.opener === null));
  await popup.close();
  for (const offline of [false, true]) {
    await p.context().setOffline(offline);
    if (offline) await preview();
    await n("Next").click();
    const want = offline ? "Sheet" : "Detail";
    await n(want).waitFor();
    note(offline, want);
    await closePreview();
  }
  return "在线进 Detail，浏览器离线进 Sheet。HTTP 与 HTTPS 可设，FTP、mailto 和 data 回退。打开本地测试外链后新页 opener 为 null。";
};
tests["06.02-R07"] = async () => {
  await proto(fixture(btn("Next", 20, [go("Detail")])));
  await pick("Detail");
  await press("Backspace");
  await b("选择图层 Detail").waitFor({ state: "hidden" });
  await pick("Next");
  const text = await f("动作目标").locator("option:checked").allTextContents();
  note(text);
  await f("动作目标").selectOption("Sheet");
  await preview();
  await n("Next").click();
  await n("Sheet").waitFor();
  assert.deepEqual(text, ["目标已删除"]);
  return "删除目标 Detail 后回选来源，目标显示「目标已删除」，换成 Sheet 后预览点击到达 Sheet。";
};
tests["06.03-R05"] = async () => {
  const doc = fixture(
    btn("Next", 20, [go("Detail")]),
    btn("Back", 20, [{ kind: "back" }], "Detail"),
  );
  await proto(doc);
  const before = unpack(await save()).nodes.map((x) => x.style);
  await preview();
  for (const bezel of ["none", "iphone16", "ipad-pro", "browser", "none"]) {
    await f("设备外框").selectOption(bezel);
    assert.equal(await f("设备外框").inputValue(), bezel);
    await n("Next").click();
    await n("Back").click();
    await n("Next").waitFor();
    note(bezel);
  }
  await closePreview();
  assert.deepEqual(
    unpack(await save()).nodes.map((x) => x.style),
    before,
  );
  return "无边框、iPhone 16、iPad Pro、浏览器、无边框五轮均可点入并返回；预览前后保存的全部图层坐标与样式一致。";
};
tests["06.03-R06"] = async () => {
  await proto(fixture(field("Email", 20, "Detail")), "Home");
  await preview();
  for (const [key, target] of [
    ["上一画面", "Sheet"],
    ["下一画面", "Home"],
    ["ArrowLeft", "Sheet"],
    ["ArrowRight", "Home"],
    ["ArrowRight", "Detail"],
  ]) {
    if (key.startsWith("Arrow")) await press(key);
    else await b(key).click();
    await n(target).waitFor();
    note(key, target);
  }
  await f("Email").fill("abc");
  await f("Email").press("ArrowLeft");
  await f("Email").press("Shift+R");
  await f("Email").press("ArrowRight");
  assert.equal(await f("Email").inputValue(), "abRc");
  await n("Detail").waitFor();
  await f("Email").blur();
  await press("r");
  await n("Detail").waitFor();
  assert.equal(await f("Email").inputValue(), "");
  return "上一画面、下一画面和左右键跨首尾循环。Detail 输入框内左右移动并输入 R 得 abRc，仍留在当前屏；失焦按 R 清空当前起点输入。";
};

const comments = async () => {
  const row = (id, author, text, resolved = false, replies = []) => ({
    id,
    author,
    text,
    resolved,
    replies,
    createdAt: "2026-12-14T06:22:06.000Z",
    x: 150,
    y: 130,
  });
  const doc = fixture();
  doc.activePage = "web";
  doc.comments = [
    row("A", "青苔", "先调整间距"),
    row(
      "B",
      "云鹤",
      "检查对齐",
      true,
      ["可以", "已验", "回看"].map((text, i) => ({
        id: "r" + i,
        text,
        author: "同行",
        createdAt: "2026-12-14T07:02:08.000Z",
      })),
    ),
  ];
  doc.pages = [
    { id: "web", name: "Web" },
    {
      id: "mobile",
      name: "Mobile",
      nodes: [node("Small", null)],
      comments: [row("C", "云朵", "独立讨论")],
    },
  ];
  await imp(doc);
  await b("画布评审评论").click();
  return doc;
};
const tabs = () => q(".fp-segmented [role=tab]"),
  cards = () => q(".fp-comment-card-main");
const pageSwitch = async (name) => {
  if (await b("展开页面列表").isVisible()) await b("展开页面列表").click();
  await q(".page-name")
    .getByText(name, { exact: true })
    .or(q(".page-name").filter({ hasText: name }))
    .first()
    .click();
};
tests["06.04-R04"] = async () => {
  await comments();
  const check = async (...texts) => {
    const items = await q(".fp-comment-card-text").allTextContents();
    note(items);
    assert.deepEqual(items.sort(), texts.sort());
  };
  for (const [i, values] of [
    [0, ["先调整间距"]],
    [1, ["检查对齐"]],
    [2, ["先调整间距", "检查对齐"]],
  ]) {
    await tabs().nth(i).click();
    await check(...values);
  }
  for (const s of ["云鹤", "同行", "回看"]) {
    await f("搜索评论").fill(s);
    await check("检查对齐");
  }
  await f("搜索评论").fill("");
  await b("重新打开评论", f("画布评论列表")).click();
  await tabs().first().click();
  await check("先调整间距", "检查对齐");
  const counts = (await tabs().allTextContents()).map((v) =>
    v.replace(/\s/g, ""),
  );
  note(counts);
  assert.deepEqual(counts, ["未解决2", "已解决0", "全部2"]);
  return "三个筛选初始命中 1 / 1 / 2。按作者云鹤、回复者同行和回复内容「回看」都只命中对齐讨论。重新打开后为 2 / 0 / 2。";
};
tests["06.04-R06"] = async () => {
  const doc = await comments();
  const open = async () => {
    await tabs().nth(1).click();
    await cards().click();
    await q(".fp-comment-thread").waitFor();
  };
  await open();
  await q(".fp-comment-entry.is-reply").nth(1).hover();
  await b("删除回复").nth(1).click();
  const replies = () => q(".fp-comment-entry.is-reply p").allTextContents();
  assert.deepEqual(await replies(), ["可以", "回看"]);
  await q(".editor-canvas").focus();
  await press("Meta+z");
  assert.deepEqual(await replies(), ["可以", "已验", "回看"]);
  await b("删除评论").click();
  assert.equal(await cards().count(), 0);
  await q(".editor-canvas").focus();
  await press("Meta+z");
  assert.equal(await cards().count(), 1);
  await b("关闭评论面板").click();
  const saved = await save();
  const verified = unpack(saved);
  note(verified.comments, verified.pages[1].comments);
  assert.deepEqual(verified.comments, doc.comments);
  assert.deepEqual(verified.pages[1].comments, doc.pages[1].comments);
  await p.reload();
  await q(".editor-canvas").waitFor();
  await imp(saved, "copy.forma");
  await b("画布评审评论").click();
  await open();
  assert.deepEqual(await replies(), ["可以", "已验", "回看"]);
  await b("关闭评论弹窗").click();
  await b("关闭评论面板").click();
  await pageSwitch("Mobile");
  await b("画布评审评论").click();
  await tabs().last().click();
  assert.deepEqual(await q(".fp-comment-card-text").allTextContents(), [
    "独立讨论",
  ]);
  return "删第二条回复后剩首末两条，撤销恢复；删除整个已解决讨论再撤销。保存 .forma 重开后已解决列表仍有该讨论，三回复顺序不变，切 Mobile 只有独立讨论。";
};
const copyRead = () => p.evaluate(() => window.testCopy);
const panel = () => q("pre[role=tabpanel]");
tests["07.01-R02"] = async () => {
  await imp(fixture(btn("Next", 20)));
  await pick("Home");
  await b("代码").click();
  await p.getByRole("tab", { name: "DesignPage.tsx" }).focus();
  for (const [key, name] of [
    ["ArrowRight", "tokens.css"],
    ["End", "StaticComponent.tsx"],
    ["ArrowLeft", "tokens.css"],
    ["Home", "DesignPage.tsx"],
  ]) {
    await q(".code-file-tabs [aria-selected=true]").focus();
    await press(key);
    assert.equal(
      await p.evaluate(() => document.activeElement.textContent),
      name,
    );
    assert.equal(await panel().getAttribute("aria-label"), name);
    const d = await download(b("下载源码文件"));
    assert.equal(d.name, name);
    const lines = await panel()
      .locator(".code-line > span:last-child")
      .allTextContents();
    assert.deepEqual(
      lines.map((s) => s.trimEnd()),
      d.buffer
        .toString()
        .split("\n")
        .map((s) => s.trimEnd()),
    );
  }
  return "右键、End、左键、Home 依次到 tokens.css、StaticComponent.tsx、tokens.css、DesignPage.tsx。焦点、面板标题、下载名和逐行内容一致。";
};
tests["07.01-R03"] = async () => {
  await imp(fixture(btn("Next", 20)));
  await pick("Home");
  await b("代码").click();
  const clicked = b("复制当前代码");
  await clicked.click();
  assert.equal(await clicked.getAttribute("data-tip"), "已复制到剪贴板");
  assert.equal(
    (await download(b("下载源码文件"))).buffer.toString(),
    await copyRead(),
  );
  const text = await panel().innerText();
  await p.evaluate(() => {
    window.rejectCopy = true;
  });
  await clicked.click();
  const alert = await f("React 代码").getByRole("alert").innerText();
  note(alert);
  assert.match(alert, /下载/);
  assert.equal(await panel().innerText(), text);
  return "隔离剪贴板回执成功后显示「已复制到剪贴板」，复制内容与下载一致。模拟 writeText 抛出 NotAllowedError，提示可下载当前源码文件，面板仍可读且内容未变。";
};
const cc = async () => {
  await b("资源").click();
  await b("组件库管理").click();
  await p.getByRole("tab", { name: "本文件与自定义" }).click();
  await b("打开 Code Connect 代码同步").click();
  await f("浏览器选择前端源码目录或文件").click();
};
const sourceFiles = async (files) => {
  const [chooser] = await Promise.all([
    p.waitForEvent("filechooser"),
    b("选择前端源码文件").click(),
  ]);
  await chooser.setFiles(
    files.map(([name, data]) => ({
      name,
      mimeType: "text/plain",
      buffer:
        typeof data === "number" ? Buffer.alloc(data, 32) : Buffer.from(data),
    })),
  );
};
const ccCheck = async (pattern) => {
  const hint = q(".wave-dropzone .wave-field-hint");
  await hint.filter({ hasText: pattern }).waitFor({ timeout: 6000 });
  const s = await hint.innerText();
  note(s);
  assert.match(s, pattern);
};
tests["07.07-R03"] = async () => {
  await imp(fixture());
  await cc();
  await sourceFiles(
    ["tsx", "jsx", "ts", "css", "json", "html"].map((ext) => [
      "example." + ext,
      32,
    ]),
  );
  await ccCheck(/已载入 5 .*1 个非源码/);
  await q(".wave-dropzone").evaluate((el) => {
    const dt = new DataTransfer();
    for (const path of [
      "src/card.tsx",
      "pkg/.git/card.jsx",
      "node_modules/demo/card.ts",
      ".git/card.css",
      "pkg/node_modules/test/package.json",
    ]) {
      const f = new File(["example"], path.split("/").pop());
      Object.defineProperty(f, "webkitRelativePath", { value: path });
      dt.items.add(f);
    }
    el.dispatchEvent(
      new DragEvent("drop", {
        bubbles: true,
        cancelable: true,
        dataTransfer: dt,
      }),
    );
  });
  await ccCheck(/已载入 1 .*4 个非源码/);
  const max = 512 * 1024;
  await sourceFiles([
    ["ok.ts", max],
    ["larger.ts", max + 1],
  ]);
  await ccCheck(/已载入 1 .*1 个超过 512 KiB/);
  await sourceFiles(
    Array.from({ length: 301 }, (_, i) => ["n" + i + ".tsx", 5]),
  );
  await ccCheck(/已载入 300 .*1 个超出 300/);
  await sourceFiles([
    ...Array.from({ length: 24 }, (_, i) => ["z" + i + ".ts", max]),
    ["last.ts", 1],
  ]);
  await ccCheck(/已载入 24 .*1 个超出 300 文件 \/ 12 MiB/);
  return "浏览器选择五类源码均载入，HTML 被过滤。带相对路径的目录拖放排除 4 个 .git / node_modules 文件。512 KiB、300 个文件、12 MiB 均可达，分别多 1 字节或 1 文件均给跳过提示。";
};
tests["07.07-R04"] = async () => {
  await imp(fixture());
  let lib;
  for (let i = 0; i < 2; i++) {
    await cc();
    await f("目标组件库名称").fill("Mint");
    await f("包导入前缀").fill("@mint/ui");
    if (lib) await f("选择要增量同步的已有组件库").selectOption(lib.id);
    const src =
      'import React from "react";\nexport interface BadgeProps {\n label?: string;\n variant?: "default" | "brand" | "success";\n disabled?: boolean;\n}\nexport function Badge({ label = "' +
      (i ? "新版" : "初版") +
      '", variant = "brand", disabled = false }: BadgeProps){\n return <span className="inline-flex px-3 py-1 rounded-full text-white">{label}</span>;\n}';
    await sourceFiles([["Badge.tsx", src]]);
    await ccCheck(/已载入 1/);
    await b("开始扫描已选源码文件").click();
    await f("Code Connect 扫描统计").waitFor();
    await b("一键安装或同步到当前文件组件库").click();
    await f("Code Connect 扫描统计").waitFor({ state: "hidden" });
    if (lib) await b("应用组件库更新").click();
    else await press("Escape");
    const doc = unpack(await save()),
      next = Object.values(doc.libraries).find((l) => l.name === "Mint");
    assert.ok(next);
    note(next.id, next.revision, next.components[0].codeConnect);
    if (lib) {
      assert.equal(next.id, lib.id);
      assert.equal(next.revision, lib.revision + 1);
    }
    lib = next;
  }
  const map = lib.components[0].codeConnect;
  assert.match(map.importPath, /^@mint\/ui/);
  assert.ok(Object.keys(map.propsMap).length >= 2);
  await b("资源").click();
  await f("搜索组件").fill("Badge");
  await q('[title="点击查看变体，或直接拖到画布插入 Badge"]').last().click();
  await b("插入组件").click();
  await b("切换开发模式").click();
  await f("Code Connect 源码映射").waitFor();
  for (const [action, expected] of [
    ["Import 语句", map.importPath],
    ["调用示例", map.snippetTemplate],
  ]) {
    await b("复制 Code Connect " + action).click();
    const value = await copyRead();
    note(value);
    assert.ok(value.includes(expected));
  }
  return "从浏览器扫描 Badge.tsx，以 @mint/ui 为包前缀安装再增量同步。原库 ID 不变，修订递增 1。已核对 Props、开发栏复制的导入语句与调用示例。";
};

import path from "node:path";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { preview as vitePreview } from "vite";
const build = async (files, callback) => {
  const dir = mkdtempSync(path.resolve(T, "build-"));
  let server;
  try {
    for (const [name, blob] of Object.entries(files)) {
      const dest = path.join(dir, name);
      assert.ok(dest.startsWith(dir + path.sep));
      mkdirSync(path.dirname(dest), { recursive: true });
      writeFileSync(dest, blob);
    }
    for (const args of [
      [
        "install",
        "--offline",
        "--include=dev",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
      ],
      ["run", "build"],
    ]) {
      try {
        execFileSync("npm", args, {
          cwd: dir,
          timeout: 120000,
          stdio: "pipe",
          env: { ...process.env, TMPDIR: path.resolve(T) },
        });
      } catch (e) {
        throw Error(
          String(e.stdout).slice(-1200) + String(e.stderr).slice(-600),
        );
      }
    }
    server = await vitePreview({
      root: dir,
      configFile: false,
      logLevel: "silent",
      preview: { host: "127.0.0.1", port: 0 },
    });
    const origin = "http://127.0.0.1:" + server.httpServer.address().port;
    note("离线安装并构建", Object.keys(files).length);
    const w = await browser.newPage({ viewport: { width: 1120, height: 760 } });
    w.setDefaultTimeout(5000);
    const errors = [];
    w.on("pageerror", (e) => errors.push(e.message));
    try {
      await callback(w, origin);
      assert.deepEqual(errors, []);
    } finally {
      await w.close();
    }
  } finally {
    await server?.close();
    rmSync(dir, { recursive: true, force: true });
  }
};
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+Xw9WAAAAAElFTkSuQmCC";
const photo = (doc) => {
  const assetId = "img-" + digest(Buffer.from(png, "base64"));
  doc.images = {
    [assetId]: {
      width: 1,
      height: 1,
      name: "asset.png",
      data: "data:image/png;base64," + png,
    },
  };
  doc.nodes.push(
    node(
      "Photo",
      "Home",
      "rectangle",
      { width: 52, height: 52, x: 235, y: 225 },
      { image: { assetId, x: 50, y: 50, fit: "fill", zoom: 1 } },
    ),
  );
};
const text = (id, parent = "Home", extra = {}) =>
  node(
    id,
    parent,
    "text",
    { x: 20, y: 20, width: 230, height: 32 },
    { text: "设计初版", ...extra },
  );
const docProject = () => {
  const doc = fixture(text("Label"));
  doc.activePage = "web";
  doc.pages = [
    { name: "Web", id: "web" },
    {
      id: "mobile",
      name: "Mobile",
      nodes: [node("Small", null), text("Title", "Small")],
    },
  ];
  return doc;
};
const edit = async (name = "Label") => {
  await pick(name);
  await q(".editor-canvas").focus();
  await press("ArrowRight");
  await b("撤销").waitFor();
};
const inputZip = async (files, writeback = false) => {
  const filename = writeback
    ? "从 React 工程回写设计稿…"
    : "更新已有 React 工程…";
  await menu();
  const [chooser] = await Promise.all([
    p.waitForEvent("filechooser"),
    b(filename).click(),
  ]);
  await chooser.setFiles(
    typeof files === "string"
      ? files
      : {
          name: "revision.zip",
          mimeType: "application/zip",
          buffer: Buffer.isBuffer(files) ? files : Buffer.from(zipSync(files)),
        },
  );
};
const error = async (pattern) => {
  const item = p.getByRole("alert").filter({ hasText: pattern }).first();
  await item.waitFor();
  const message = await item.innerText();
  note(message);
  assert.match(message, pattern);
  if (await b("关闭错误").isVisible()) await b("关闭错误").click();
  else await press("Escape");
};
const mergeFast = async (files) => {
  const [d] = await Promise.all([p.waitForEvent("download"), inputZip(files)]);
  return unzipSync(readFileSync(await d.path()));
};
const mf = "forma-project.json",
  design = "design.forma.json",
  read = (files, key) => JSON.parse(str(files[key]));
const other = (files) => ({
  ...files,
  [mf]: bytes(JSON.stringify({ ...read(files, mf), documentId: "other" })),
});
const exportScope = async (label = "导出 React 项目") =>
  unzipSync((await download(b(label).first())).buffer);
tests["07.02-R03"] = async () => {
  const doc = docProject();
  photo(doc);
  variable(doc, "spacing", 12);
  doc.designSystem.variables.spacing.codeSyntax = "--spacing";
  const rows = doc.pages[1].nodes;
  for (let i = 0; i < 130; i++)
    rows.push(
      node("item" + i, "Small", "rectangle", {
        x: i,
        y: 110,
        width: 10,
        height: 10,
        fill: "#388dda",
      }),
    );
  await imp(doc);
  const files = await zip(),
    manifest = read(files, mf),
    snap = read(files, design);
  note(Object.keys(files), manifest.scope, snap.pages[1].nodes.length);
  assert.equal(manifest.scope, "file");
  assert.equal(snap.id, doc.id);
  assert.equal(snap.pages[1].nodes.length, 132);
  for (const [name, hash] of Object.entries(manifest.generated))
    assert.equal(digest(files[name]), hash);
  assert.equal(
    read(files, "design-system.json").system.variables.spacing.values.default,
    12,
  );
  assert.match(str(files["src/tokens.css"]), /--spacing/);
  for (const name of [
    "src/tokens.ts",
    ...runtimeModules,
    ...playerModules,
    "src/FileRouter.tsx",
  ])
    assert.ok(files[name]?.length);
  const asset = Object.keys(files).find((x) => x.startsWith("src/assets/"));
  assert.equal(Buffer.from(files[asset]).toString("base64"), png);
  assert.match(str(files["src/Page2.tsx"]), /Page2.nodes.json\?raw/);
  assert.ok(!files["src/Page1.nodes.json"]);
  assert.match(str(files["src/pages.ts"]), /import\(.*Page2/);
  await build(files, async (w, origin) => {
    const loaded = [];
    w.on("response", (r) => {
      if (r.url().includes(".js")) loaded.push(r.url().split("/").at(-1));
    });
    await w.goto(origin);
    await w.locator('[data-design-id="Photo"]').first().waitFor();
    note(loaded.slice());
    const first = loaded.length;
    const link = await w.evaluate(() => location.hash);
    note("first", link);
    await w.goto(origin + "/#screen=Small");
    await w.locator('[data-design-id="item129"]').first().waitFor();
    note(loaded);
    assert.ok(loaded.length > first);
  });
  return "整稿两页 ZIP 中逐项比对清单摘要、设计副本、CSS 与 TS 变量、运行时和 PNG 原始字节。小页内联，大页 132 层生成 Page2.nodes.json，独立构建切页后按需载入并显示末层。";
};
tests["07.03-R04"] = async () => {
  await imp(docProject());
  const files = await zip();
  await edit();
  const fresh = await zip();
  const keys = Object.keys(read(files, mf).generated).filter(
    (k) => digest(files[k]) !== digest(fresh[k]),
  );
  note(keys);
  assert.equal(keys.length, 2);
  for (const file of keys) files[file] = bytes(str(files[file]) + " \n");
  const hashes = (src, k) => digest(src[k]);
  for (const mode of ["mixed", "local", "incoming"]) {
    await inputZip(files);
    const modal = f("审阅 React 工程冲突");
    await modal.waitFor();
    assert.equal(await modal.locator("select").count(), 2);
    assert.ok(await b("还有 2 处冲突未选择").isDisabled());
    if (mode === "mixed") {
      await f("解决冲突 " + keys[0]).selectOption("local");
      assert.ok(await b("还有 1 处冲突未选择").isDisabled());
      await f("解决冲突 " + keys[1]).selectOption("incoming");
    } else
      await b(mode === "local" ? "全部保留本地" : "全部采用设计新版").click();
    const merged = unzipSync(
      (await download(b("合并并下载更新后的 ZIP"))).buffer,
    );
    const actual = keys.map((k) => hashes(merged, k));
    note(mode, actual);
    assert.deepEqual(
      actual,
      keys.map((k, i) =>
        hashes(mode === "local" || (mode === "mixed" && !i) ? files : fresh, k),
      ),
    );
  }
  return "Page1.tsx 和设计副本同时冲突。剩 2、1 处未选都禁用。逐项一留一换与两个批量选项共导出三包，逐项比对 SHA-256 一致。";
};
tests["07.03-R05"] = async () => {
  await imp(docProject());
  const files = await zip(),
    wrapped = Object.fromEntries(
      Object.entries(files).map(([name, v]) => ["repo/" + name, v]),
    );
  const restored = await mergeFast(wrapped);
  assert.equal(read(restored, mf).documentId, read(files, mf).documentId);
  const wrong = other(files),
    missing = { ...files };
  delete missing[mf];
  const expanded = Buffer.from(zipSync({ "a.txt": bytes("sample") }));
  const header = expanded.indexOf(Buffer.from([80, 75, 1, 2]));
  assert.ok(header >= 0);
  expanded.writeUInt32LE(1024 * 1024 * 1024 + 1, header + 24);
  for (const [sample, pattern] of [
    [missing, /forma-project/],
    [wrong, /另一份设计/],
    [Buffer.from("damaged"), /zip|invalid|压缩/i],
    [expanded, /1 GiB/],
  ]) {
    await inputZip(sample);
    await error(pattern);
  }
  const big = path.resolve(T, "sparse-project.zip");
  writeFileSync(big, "");
  const { truncateSync } = await import("node:fs");
  truncateSync(big, 512 * 1024 * 1024 + 1);
  try {
    await inputZip(big);
    await error(/512 MiB/);
  } finally {
    rmSync(big, { force: true });
  }
  await pick("Detail");
  const scoped = await exportScope();
  assert.deepEqual(read(scoped, mf).selection, ["Detail"]);
  await q(".editor-canvas").focus();
  await press("Backspace");
  await b("选择图层 Detail").waitFor({ state: "hidden" });
  await inputZip(scoped);
  await error(/原选区/);
  return "单层 repo 目录可更新。缺清单、错稿、破损 ZIP、已删选区均报错；用稀疏文件 512 MiB+1 和 ZIP 目录声明 1 GiB+1 验证两个拒绝上限。";
};
tests["07.03-R06"] = async () => {
  await imp(docProject());
  const files = await zip(),
    missing = { ...files },
    required = "src/Page1.tsx",
    removed = "src/Page2.tsx",
    local = "src/FormaRuntime.tsx";
  delete missing[required];
  await inputZip(missing);
  const modal = f("审阅 React 工程冲突");
  await modal.waitFor();
  const message = await modal.locator("[role=alert]").innerText();
  note(message);
  const hint = /缺失|删除|恢复|丢失/.test(await modal.innerText());
  if (!hint) await snap();
  await b("全部采用设计新版").click();
  const recovered = unzipSync(
    (await download(b("合并并下载更新后的 ZIP"))).buffer,
  );
  assert.equal(digest(recovered[required]), digest(files[required]));
  files[local] = bytes(str(files[local]) + "\n// local-only\n");
  await q(".file-page").filter({ hasText: "Mobile" }).hover();
  note(
    await q(".file-page")
      .filter({ hasText: "Mobile" })
      .locator("button")
      .evaluateAll((a) => a.map((b) => b.getAttribute("aria-label"))),
  );
  await q(".file-page")
    .filter({ hasText: "Mobile" })
    .getByRole("button", { name: /删除此页/ })
    .click();
  if (await b("删除").isVisible()) await b("删除").click();
  const next = await mergeFast(files);
  assert.ok(!next[removed]);
  assert.equal(digest(next[local]), digest(files[local]));
  note("removed", removed, "preserved", local);
  const result =
    "丢失 Page1.tsx 后可选设计新版恢复，删除设计页后 Page2.tsx 随更新移除，仅本地改动的 FormaRuntime.tsx 保留。";
  return hint
    ? result
    : {
        state: "未满足",
        issue: "更新工程未区分文件缺失与本地修改",
        image: id + ".png",
        result: result + "但丢失文件被提示为「被本地修改」，无缺失或恢复说明。",
      };
};
const review = async (files) => {
  await inputZip(files, true);
  const modal = f("React 工程回写");
  await modal.waitFor();
  note((await modal.innerText()).slice(0, 1800));
  return modal;
};
tests["07.05-R07"] = async () => {
  await imp(docProject());
  const files = await zip();
  const bad = { ...files, [design]: bytes(str(files[design]) + " ") };
  for (const [src, pat] of [
    [other(files), /另一份设计/],
    [bad, /基线缺失或已被修改/],
  ]) {
    await inputZip(src, true);
    await error(pat);
  }
  const clean = await review(files);
  assert.match(await clean.innerText(), /当前设计与工程一致/);
  assert.ok(await b("应用到原设计稿").isDisabled());
  await b("关闭", clean).click();
  files["src/business.ts"] = bytes(
    "globalThis.__manualHandlerRan = true; export function execute(){ throw new Error('not executable'); } execute();",
  );
  const modal = await review(files);
  assert.match(await modal.innerText(), /自定义入口或业务逻辑/);
  assert.ok(await b("仅应用已识别改动").isDisabled());
  assert.ok(await p.evaluate(() => window.__manualHandlerRan === undefined));
  return "错稿和设计副本多 1 个空格的 ZIP 均被拒写。原包审阅为 0 项改动、当前设计与工程一致，应用禁用。另加 business.ts 函数和主动调用时，函数未执行，提示自定义业务逻辑且不能应用。";
};

const flatten = (rows) => rows.flatMap((x) => [x, ...flatten(x.children)]);
function modify(files, key, change) {
  const src = str(files[key]);
  const large = key.endsWith(".nodes.json");
  const raw = large
    ? src
    : src.match(/const nodes: RuntimeNode\[\] = (\[[\s\S]+?\n\]);/)?.[1];
  assert.ok(raw, key);
  const roots = JSON.parse(raw);
  const rows = flatten(roots);
  change(Object.fromEntries(rows.map((x) => [x.id, x])), roots, rows);
  files[key] = bytes(
    large
      ? JSON.stringify(roots)
      : src.replace(raw, JSON.stringify(roots, null, 2)),
  );
}
const P = "src/Page1.tsx",
  L = "src/Page2.nodes.json";
const sourceNested = async () => {
  const source = readFileSync(
    "scripts/check-nested-instances.browser.js",
    "utf8",
  ).replaceAll("output/playwright/", T + "/");
  const sample = source.slice(
    0,
    source.indexOf(
      'await (await ticket).saveAs("' + T + '/nested-instances-check.zip");',
    ) +
      ('await (await ticket).saveAs("' + T + '/nested-instances-check.zip");')
        .length,
  );
  assert.match(sample, /nested-instances-check\.zip/);
  const input = await browser.newPage({
    viewport: { width: 1500, height: 980 },
  });
  try {
    input.setDefaultTimeout(5500);
    await input.goto(url.origin + "/?editor=1");
    await input.locator(".editor-canvas").waitFor();
    await Function("return (" + sample + "\n})")()(input);
    return read(
      unzipSync(readFileSync(T + "/nested-instances-check.zip")),
      design,
    );
  } finally {
    await input.close();
  }
};
const seededNested = async () => {
  const doc = await sourceNested();
  doc.nodes[0].name = "Home";
  return doc;
};
tests["07.06-R03"] = async () => {
  const doc = await seededNested();
  const c = Object.values(doc.libraries)
    .flatMap((l) => l.components)
    .find((c) => c.name === "Toolbar");
  assert.ok(c);
  const v = c.variants[0];
  v.properties = { Size: "S", Theme: "Light" };
  v.nodes.push(
    node(
      "Switch",
      "Toolbar",
      "frame",
      { x: 126, y: 16, width: 48, height: 28 },
      {
        templateKey: "root/Switch:0",
        control: { kind: "switch", label: "推送", value: false },
      },
    ),
  );
  const other = structuredClone(v);
  other.id = "wide";
  other.name = "Wide";
  other.properties = { Size: "L", Theme: "Dark" };
  other.nodes[0].style.width = 250;
  other.nodes[0].style.fill = "#cad1f2";
  c.variants.push(other);
  await imp(doc);
  await pick("Home");
  const files = await exportScope();
  const moduleFor = (name) => {
    const key = Object.keys(files).find(
      (k) =>
        k.startsWith("src/components/") &&
        str(files[k]).includes('export const componentName = "' + name + '";'),
    );
    assert.ok(key, name);
    return JSON.stringify("./" + key.slice(4, -4));
  };
  files["src/main.tsx"] = bytes(
    'import {createRoot} from "react-dom/client";import Toolbar from ' +
      moduleFor("Toolbar") +
      ";import Badge from " +
      moduleFor("Secondary") +
      ';const log=(id:string,v:unknown)=>document.body.dataset.action=id+"="+v;createRoot(document.getElementById("root")!).render(<><Toolbar instanceId="one" variantProperties={{Size:"S",Theme:"Light"}} values={{标题:"工具一",标识:<Badge instanceId="mark1"/>}} onAction={log}/><Toolbar instanceId="two" variantProperties={{Size:"L",Theme:"Dark"}} values={{标题:"工具二",标识:<Badge instanceId="mark2"/>}} onAction={log}/></>);',
  );
  await build(files, async (w, origin) => {
    await w.goto(origin);
    for (const [inst, width, heading, mark] of [
      ["one", 200, "工具一", "mark1"],
      ["two", 250, "工具二", "mark2"],
    ]) {
      const root = w.locator('[data-design-id="' + inst + '"]');
      await root.getByText(heading, { exact: true }).waitFor();
      const nested = await root
        .locator('[data-design-id="' + mark + '"]')
        .innerText();
      assert.match(nested, /新版标识/);
      assert.equal((await root.boundingBox()).width, width);
      const sw = root.getByRole("switch");
      assert.equal(await sw.getAttribute("aria-checked"), "false");
      await sw.click();
      const action = await w.locator("body").getAttribute("data-action");
      note(inst, width, heading, nested, action);
      assert.equal(action, inst + "/root/Switch:0=true");
      assert.equal(await sw.getAttribute("aria-checked"), "true");
    }
  });
  return "从嵌套实例稿导出组件。独立业务页挂载 one、two 两份 Toolbar，S/Light 与 L/Dark 宽 200 / 250，标题和嵌套 Badge 分别替换。点击开关分别回调 one 与 two 的子层 ID，状态独立。";
};
const compareBoard = async (files) => {
  let result = [];
  await build(files, async (w, origin) => {
    for (const name of ["Home", "Small"]) {
      for (const width of [390, 900]) {
        await w.setViewportSize({ width, height: 560 });
        await w.goto(origin + "/#screen=" + name);
        const root = w.locator('[data-design-id="' + name + '"]').first();
        await root.waitFor();
        await w.evaluate(async () => {
          await document.fonts.ready;
          await new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(r)),
          );
        });
        const dom = await root.evaluate((el) =>
          [el, ...el.querySelectorAll("[data-design-id]")].map((n) => {
            const r = n.getBoundingClientRect(),
              s = getComputedStyle(n);
            return [
              n.dataset.designId,
              r.x,
              r.y,
              r.width,
              r.height,
              s.zIndex,
              s.opacity,
              s.backgroundColor,
              n.childElementCount === 0 ? n.textContent : null,
            ];
          }),
        );
        const screenshot = await root.screenshot({
          animations: "disabled",
          scale: "css",
        });
        const shot = digest(screenshot);
        const input = await root.getByRole("textbox").inputValue();
        assert.equal(input, "已改" + name);
        await root.getByText("改版" + name, { exact: true }).waitFor();
        const glyph = await root.locator("svg path").first().getAttribute("d");
        assert.match(glyph, /40/);
        const summary = {
          name,
          width,
          rows: dom.length,
          shot,
          dom: digest(JSON.stringify(dom)),
          input,
          glyph,
        };
        note(summary);
        result.push(summary);
      }
    }
  });
  return result;
};
tests["07.05-R06"] = async () => {
  const doc = fixture();
  doc.nodes = doc.nodes.slice(0, 1);
  doc.activePage = "web";
  doc.pages = [
    { id: "web", name: "Web" },
    { id: "mob", name: "Mobile", nodes: [node("Small", null)] },
  ];
  variable(doc, "radius", 6);
  doc.designSystem.variables.radius.codeSyntax = "--radius";
  for (const [parent, rows] of [
    ["Home", doc.nodes],
    ["Small", doc.pages[1].nodes],
  ]) {
    const board = rows[0];
    board.style.layoutBreakpoints = [{ maxWidth: 768, opacity: 0.96 }];
    board.variableBindings = { radius: "radius" };
    rows.push(
      text(parent + "Label", parent),
      field(parent + "Input", 76, parent),
      node(
        parent + "Vector",
        parent,
        "vector",
        { x: 30, y: 160, width: 60, height: 60, fill: "#2674b8" },
        {
          vector: {
            width: 60,
            height: 60,
            paths: [{ d: "M0 0L60 0L60 60L0 60Z", fill: true, strokeWidth: 0 }],
          },
        },
      ),
    );
    if (parent === "Small")
      for (let i = 0; i < 126; i++)
        rows.push(
          node("extra" + i, parent, "rectangle", {
            x: i,
            y: 255,
            width: 3,
            height: 3,
            fill: "#abcd34",
          }),
        );
  }
  await imp(doc);
  const files = await zip();
  note(Object.keys(files));
  const tokens = str(files["src/tokens.css"]);
  note(tokens.slice(0, 380));
  files["src/tokens.css"] = bytes(
    tokens.replaceAll("--radius: 6", "--radius: 12"),
  );
  assert.notEqual(str(files["src/tokens.css"]), tokens);
  for (const [key, parent] of [
    [P, "Home"],
    [L, "Small"],
  ]) {
    modify(files, key, (map) => {
      const root = map[parent];
      note(parent, root.gridBreakpoint, map[parent + "Vector"].vector);
      root.gridBreakpoint.rules[0].maxWidth = 640;
      map[parent + "Label"].text = "改版" + parent;
      map[parent + "Input"].control.value = "已改" + parent;
      map[parent + "Vector"].vector.paths[0].d = "M0 0L40 0L40 60Z";
      const c = root.children;
      [c[0], c[2]] = [c[2], c[0]];
    });
  }
  const modal = await review(files);
  assert.doesNotMatch(await modal.innerText(), /与当前设计冲突|未映射的代码/);
  await b("应用到原设计稿").click();
  const saved = await save();
  await p.reload();
  await q(".editor-canvas").waitFor();
  await imp(saved, "updated.forma");
  await pick("Home");
  const restored = await zip();
  const newDoc = read(restored, design);
  assert.equal(newDoc.designSystem.variables.radius.values.default, 12);
  for (const [parent, rows] of [
    ["Home", newDoc.nodes],
    ["Small", newDoc.pages[1].nodes],
  ]) {
    const by = Object.fromEntries(rows.map((x) => [x.id, x]));
    assert.equal(by[parent].style.layoutBreakpoints[0].maxWidth, 640);
    assert.equal(by[parent + "Label"].text, "改版" + parent);
    assert.equal(by[parent + "Input"].control.value, "已改" + parent);
    assert.match(by[parent + "Vector"].vector.paths[0].d, /40/);
    assert.ok(
      rows.findIndex((x) => x.id === parent + "Vector") <
        rows.findIndex((x) => x.id === parent + "Label"),
    );
  }
  const a = await compareBoard(files),
    z = await compareBoard(restored);
  assert.deepEqual(a, z);
  return "同稿 TSX 小页与 130 层 nodes.json 大页改同父顺序、输入框、矢量路径、断点和文字，共用 CSS 变量 6→12。保存 .forma 重开并再导出，改版工程和回写工程独立构建，两板在 390 / 900 宽下 DOM、输入值和整板 PNG 摘要逐项一致。";
};
tests["07.05-R04"] = async () => {
  const doc = await seededNested();
  doc.nodes.push(
    text("Locked", doc.nodes[0].id, { locked: true }),
    text("Mutable", doc.nodes[0].id),
  );
  await imp(doc);
  const files = await zip();
  const conflict = structuredClone(files);
  modify(conflict, P, (map) => {
    note(map.Mutable.style);
    map.Mutable.style.left = 35;
    map.Mutable.text = "工程侧";
  });
  await edit("Mutable");
  const deny = async (files) => {
    const modal = await review(files);
    const summary = await modal.innerText();
    assert.match(summary, /与当前设计冲突/);
    assert.ok(await modal.locator("footer .primary").isDisabled());
    await b("关闭", modal).click();
    return summary;
  };
  const problem = await deny(conflict);
  assert.match(problem, /Mutable/);
  await b("撤销").click();
  const locked = structuredClone(files);
  modify(locked, P, (map) => (map.Locked.text = "禁止"));
  assert.match(await deny(locked), /锁定/);
  const structural = structuredClone(files);
  modify(structural, P, (_, roots) => {
    const toolbar = roots[0].children.find((n) => n.name === "Toolbar");
    assert.ok(toolbar);
    toolbar.children.reverse();
  });
  assert.match(await deny(structural), /实例|组件/);
  const now = unpack(await save());
  for (const name of ["Locked", "Mutable"])
    assert.equal(now.nodes.find((n) => n.id === name).text, "设计初版");
  return "同一图层 x 在原稿右移 1、工程改至 35，审阅显示冲突，附带的文字改动也不可应用。独立试改锁定层文字与实例内部层序均拒写，保存检查正文未变。";
};

const enterDev = async () => {
  await b("切换开发模式").click();
  await f("开发模式检视器").waitFor();
};
const canvas = () => q(".editor-canvas"),
  dn = (name) => q('[data-node-id="' + name + '"]').first();
const devDoc = () => {
  const doc = fixture(
    node(
      "CTA",
      "Home",
      "button",
      {
        x: 16,
        y: 32,
        width: 256,
        height: 64,
        padding: 0,
        insets: { top: 4, right: 12, bottom: 2, left: 32 },
      },
      {
        text: '增长 < 1% > {"目标"}',
        variableBindings: { "insets.left": "indent-32" },
      },
    ),
    btn("Below", 128),
  );
  variable(doc, "indent-32", 32);
  Object.assign(doc.designSystem.variables["indent-32"], {
    name: "Indent",
    codeSyntax: "--indent",
  });
  return doc;
};
tests["07.04-R04"] = async () => {
  await imp(devDoc());
  await pick("Home");
  await enterDev();
  const list = q(".fp-dev-ready-card:not(.is-compact)");
  const clear = async () => {
    await canvas().click({ position: { x: 34, y: 70 } });
    await q(".fp-dev-empty-wrap").waitFor();
  };
  await b("Ready for dev").click();
  await b("添加开发标注").click();
  await b("无障碍 A11y").click();
  await f("标注内容").fill("核对字号与颜色");
  for (const tag of ["颜色", "字体"]) await b(tag, f("关联属性标签")).click();
  await b("保存标注").click();
  const text = await f("开发标注").innerText();
  note(text);
  for (const s of ["无障碍", "颜色", "字体", "核对字号与颜色"])
    assert.ok(text.includes(s));
  await b("删除标注").click();
  assert.equal(await q(".fp-annotation-text").count(), 0);
  assert.ok(await b("撤销").isDisabled());
  await b("退出开发模式").click();
  await b("撤销").click();
  await pick("Home");
  await enterDev();
  await q(".fp-annotation-text").waitFor();
  for (const state of ["Ready for dev", "Completed"]) {
    await clear();
    assert.equal(await list.count(), 1);
    const row = await list.innerText();
    note(row);
    assert.ok(row.includes("Home") && row.includes(state));
    await list.click();
    assert.equal(await q(".fp-dev-layer-title-row strong").innerText(), "Home");
    await b(state === "Completed" ? "未标记" : "Completed").click();
  }
  await clear();
  assert.equal(await list.count(), 0);
  return "Home 标记 Ready 后空选区可定位；Completed 更新列表，未标记后移除。无障碍标注关联颜色与字体，删除后消失，按只读约定退出检查再撤销后恢复。";
};
tests["07.04-R05"] = async () => {
  await imp(devDoc());
  await pick("CTA");
  await enterDev();
  await dn("Below").hover();
  const lines = await q(".measure-line span").allTextContents();
  note(lines);
  assert.ok(lines.includes("32"));
  const box = await dn("CTA").evaluate((e) => [
    e.offsetWidth,
    e.offsetHeight,
    getComputedStyle(e).padding,
  ]);
  note(box);
  assert.deepEqual(box, [256, 64, "4px 12px 2px 32px"]);
  for (const [u, label] of [
    ["px", "256px × 64px"],
    ["rem", "16rem × 4rem"],
  ]) {
    await b(u, f("代码尺寸单位")).click();
    const size = await q(".fp-dev-dim-line").innerText(),
      css = await f("CSS 盒模型").innerText();
    note(u, size, css);
    assert.ok(size.includes(label));
    assert.match(css, u === "px" ? /32/ : /2rem/);
  }
  for (const [platform, expected] of [
    ["Web", "calc(var(--indent) * 1px)"],
    ["React", 'tokens["indent-32"].value'],
    ["iOS", "DesignTokens.indent"],
    ["Android", "DesignTokens.indent"],
  ]) {
    await p.getByRole("tab", { name: platform, exact: true }).click();
    const syntax = await q(".fp-token-syntax-row code").innerText();
    await b("复制 Indent 代码语法").click();
    note(platform, syntax, await copyRead());
    assert.equal(await copyRead(), syntax);
    assert.equal(syntax, expected);
  }
  return "悬停相邻层红线为 32，CTA 画布 256×64，盒模型左填充 32px，换为 16×4rem 和 2rem。四平台逐项比对显示与复制文本，React 保留变量 ID。";
};
tests["07.04-R06"] = async () => {
  await imp(devDoc());
  await pick("CTA");
  await enterDev();
  await b("复制当前代码片段").click();
  const css = await copyRead();
  note(css);
  assert.ok(css.includes("padding-left: calc(var(--indent) * 1px);"));
  const widths = await p.evaluate((css) => {
    const host = document.createElement("div"),
      root = host.attachShadow({ mode: "open" }),
      style = document.createElement("style"),
      button = document.createElement("button");
    button.className = "cta";
    style.textContent = css;
    root.append(style, button);
    document.body.append(host);
    try {
      return [32, 24].map((v) => {
        button.style.setProperty("--indent", String(v));
        return getComputedStyle(button).paddingLeft;
      });
    } finally {
      host.remove();
    }
  }, css);
  note(widths);
  assert.deepEqual(widths, ["32px", "24px"]);
  await p.getByRole("tab", { name: "React TSX", exact: true }).click();
  await b("复制当前代码片段").click();
  const tsx = await copyRead();
  note(tsx);
  assert.ok(tsx.includes(JSON.stringify(devDoc().nodes[3].text)));
  transformSync(tsx, { loader: "tsx" });
  await p.getByRole("tab", { name: "React", exact: true }).click();
  await b("复制 Indent 代码语法").click();
  assert.equal(await copyRead(), 'tokens["indent-32"].value');
  return "含 <、>、花括号与引号正文复制为 TSX 后 esbuild 编译通过。复制的 CSS 在隔离 DOM 将 32、24 解析为 32px、24px，React 语法取真实键 indent-32。";
};
tests["07.04-R08"] = async () => {
  await imp(devDoc());
  await pick("CTA");
  const get = async (dev) => {
    await b(dev ? "查看完整 React 代码" : "代码").click();
    const code = (await download(b("下载源码文件"))).buffer;
    await b("关闭代码").click();
    const files = await exportScope(
      dev ? "导出 React 工程" : "导出 React 项目",
    );
    const m = read(files, mf);
    note(m.scope, m.selection, Object.keys(files).length);
    assert.equal(m.scope, "selection");
    assert.deepEqual(m.selection, ["Home"]);
    return {
      code: digest(code),
      files: Object.fromEntries(
        Object.entries(files).map(([k, v]) => [k, digest(v)]),
      ),
    };
  };
  const left = await get(false);
  await enterDev();
  const right = await get(true);
  assert.deepEqual(left, right);
  return "选中子层 CTA，设计与检查栏分别下载完整 React 代码及 ZIP。两包范围同为 Home，源码和解压后每个文件的 SHA-256 均一致。";
};
const localAgent = async () => {
  await p.route("**/api/agent/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith("/cli/status"))
      return r.fulfill({
        json: { clis: [{ id: "codex", installed: true, name: "Codex CLI" }] },
      });
    if (path.endsWith("/status"))
      return r.fulfill({
        json: {
          configured: false,
          activeProfile: null,
          activeProfileId: null,
          profiles: [],
        },
      });
    return r.abort();
  });
};
const mockEngine = async () => {
  await b("AI 设计助手").click();
  await b("选择设计引擎").click();
  await f("设计引擎")
    .getByRole("button", { name: /Codex CLI/ })
    .click();
  await q(".agent-composer:visible")
    .getByLabel("设计助手来源")
    .selectOption("codex");
  await b("切换到 Codex CLI 多 Agent 直绘").click();
  await canvas().focus();
  await press("Meta+Enter");
  return f("画布 AI 快捷对话栏");
};
tests["07.04-R07"] = async () => {
  await localAgent();
  await p.reload();
  const doc = docProject();
  photo(doc);
  await imp(doc);
  const before = unpack(await save());
  await pick("Label");
  await enterDev();
  await pageSwitch("Mobile");
  await b("选择图层 Small").waitFor();
  await pageSwitch("Web");
  await canvas().evaluate((el) => {
    const dt = new DataTransfer();
    dt.items.add(
      new File(
        [
          '<svg xmlns="http://www.w3.org/2000/svg" width="36" height="36"><rect width="36" height="36"/></svg>',
        ],
        "test.svg",
        { type: "image/svg+xml" },
      ),
    );
    const r = el.getBoundingClientRect();
    el.dispatchEvent(
      new DragEvent("drop", {
        bubbles: true,
        cancelable: true,
        clientX: r.left + 158,
        clientY: r.top + 166,
        dataTransfer: dt,
      }),
    );
  });
  await dn("Label").click({ button: "right" });
  const menuItems = await p.getByRole("menuitem").allInnerTexts();
  note("context", menuItems);
  assert.ok(await p.getByRole("menuitem", { name: /^删除/ }).isDisabled());
  await press("Escape");
  await b("退出开发模式").click();
  const after = unpack(await save());
  assert.deepEqual(after.nodes, before.nodes);
  assert.deepEqual(after.pages, before.pages);
  assert.deepEqual(after.images, before.images);
  const denied = async (s) => {
    if (s === "inline") await b("切换开发模式").evaluate((e) => e.click());
    else await b("切换开发模式").click();
    const alert = await p.getByRole("alert").first().innerText();
    note(s, alert);
    assert.match(alert, /开发检查/);
    assert.equal(await f("开发模式检视器").count(), 0);
    if (await b("关闭错误").isVisible()) await b("关闭错误").click();
  };
  await dn("Label").dblclick();
  await q("[contenteditable=true]:visible").first().waitFor();
  await denied("inline");
  await press("Escape");
  await pick("Photo");
  await b("在画布裁切").click();
  await f("画布裁切").waitFor();
  await denied("crop");
  await press("Escape");
  let resume;
  const hold = new Promise((r) => (resume = r));
  await p.route("**/api/agent/chat", async (r) => {
    await hold;
    await r.abort().catch(() => {});
  });
  try {
    const bar = await mockEngine();
    await f("画布 AI 指令", bar).fill("设计一页茶单，列出价格");
    await Promise.all([
      p.waitForRequest("**/api/agent/chat"),
      b("发送 AI 指令", bar).click(),
    ]);
    await b("停止生成", bar).waitFor();
    await denied("assistant");
  } finally {
    resume();
  }
  return "检查模式切两页、拖 SVG、右键后保存核对节点、页面及图片未变。行内编辑、画布裁切、助手请求进行中均不能进入开发检查。助手使用本地拦截请求。";
};
tests["06.06-R06"] = async () => {
  const rows = [];
  const modes = ["horizontal", "vertical", "both"];
  for (const [i, mode] of modes.entries()) {
    const board = ["Home", "Detail", "Sheet"][i],
      x = mode === "vertical" ? 16 : 600,
      y = mode === "horizontal" ? 24 : 550;
    rows.push(
      btn("Travel" + i, 18, [{ kind: "scrollTo", target: "Show" + i }], board),
      node(
        "Show" + i,
        board,
        "button",
        { x, y, width: 94, height: 40 },
        {
          text: "Overlay",
          interaction: {
            actions: [{ kind: "overlay", target: "Popup", position: "center" }],
          },
        },
      ),
    );
  }
  const doc = fixture(
    ...rows,
    node("Popup", null, "frame", { x: 1200, width: 160, height: 100 }),
    btn("Dismiss", 18, [{ kind: "close" }], "Popup"),
  );
  await proto(doc, "Home");
  for (const [i, mode] of modes.entries()) {
    await pick(["Home", "Detail", "Sheet"][i]);
    await f("溢出滚动").selectOption(mode);
    assert.equal(await f("溢出滚动").inputValue(), mode);
  }
  await pick("Home");
  await preview();
  for (const [i, mode] of modes.entries()) {
    const name = ["Home", "Detail", "Sheet"][i];
    if (i) await b("下一画面").click();
    const scroll = () =>
      n(name).evaluate((el) => [el.scrollLeft, el.scrollTop]);
    await n("Travel" + i).click();
    await p.waitForTimeout(220);
    const xy = await scroll();
    note(mode, xy);
    assert.equal(xy[0] > 0, mode !== "vertical");
    assert.equal(xy[1] > 0, mode !== "horizontal");
    await n("Show" + i).click();
    await n("Dismiss").waitFor();
    assert.deepEqual(await scroll(), xy);
    await n("Dismiss").click();
    await n("Dismiss").waitFor({ state: "hidden" });
    assert.deepEqual(await scroll(), xy);
  }
  await closePreview();
  const files = await zip();
  files["src/main.tsx"] = bytes(
    'import {createRoot} from "react-dom/client";import DesignPage from "./DesignPage";createRoot(document.getElementById("root")!).render(<><header style={{height:520}}>业务页</header><DesignPage screen="Home"/><footer style={{height:900}}/></>);',
  );
  await build(files, async (w, origin) => {
    await w.goto(origin);
    const tag = (name) => w.locator('[data-design-id="' + name + '"]').first();
    await tag("Travel0").waitFor();
    await w.evaluate(() => window.scrollTo(0, 420));
    await tag("Travel0").click();
    await tag("Show0").click();
    await tag("Dismiss").click();
    const y = await w.evaluate(() => window.scrollY);
    note("host", y);
    assert.equal(y, 420);
  });
  return "三画板逐一设水平、垂直、双向溢出，点击滚动到图层后对应轴移动。分别打开并关闭浮层，底板滚动值不变。嵌入独立业务页同路径后宿主仍在 Y=420。";
};

tests["07.05-R05"] = async () => {
  await imp(docProject());
  const files = await zip();
  modify(files, P, (map) => (map.Label.text = "可识别新值"));
  files["src/main.tsx"] = bytes(
    str(files["src/main.tsx"]) + "\n// Handwritten app sections\n",
  );
  const modal = await review(files);
  assert.match(await modal.innerText(), /未映射的代码/);
  assert.match(await modal.innerText(), /src\/main.tsx/);
  await b("仅应用已识别改动").click();
  const applied = unpack(await save());
  assert.equal(applied.nodes.find((x) => x.id === "Label").text, "可识别新值");
  const begin = async () => {
    await menu();
    const [wait] = await Promise.all([
      p.waitForEvent("filechooser"),
      b("从 React 工程回写设计稿…").click(),
    ]);
    return async () => {
      await wait.setFiles({
        name: "test.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(zipSync(files)),
      });
      await p.waitForTimeout(500);
      assert.equal(await f("React 工程回写").count(), 0);
    };
  };
  let finish = await begin();
  await edit();
  await finish();
  await error(/重新选择工程/);
  finish = await begin();
  await imp({
    ...docProject(),
    id: "alt",
    name: "Alt",
    nodes: [node("Home", null), text("Alt")],
  });
  await b("选择图层 Alt").waitFor();
  await finish();
  assert.equal(unpack(await save()).id, "alt");
  note("different document ignored");
  await p.goto(url.origin + "/");
  await b("新建移动端设计").click();
  await q(".editor-canvas:visible").waitFor();
  await imp(docProject());
  await p
    .getByTitle(/^已保存到(此浏览器|本机)$/)
    .first()
    .waitFor();
  finish = await begin();
  const srcTab = q(".workspace-tabbar [role=tab]")
    .filter({ hasText: "Journey" })
    .first();
  await srcTab.waitFor();
  await p.getByRole("tab", { name: "返回工作台" }).click();
  await q(".workspace-home").waitFor();
  await srcTab.click();
  await b("选择图层 Label").waitFor();
  await finish();
  note("tab roundtrip ignored");
  const retry = await review(files);
  assert.match(await retry.innerText(), /可识别新值/);
  return "审阅单列 main.tsx 未映射代码，显式仅应用后保存核对只写目标文本。选包期间更改修订提示重新选择；换稿或标签往返后旧包不能应用，重新选包才可审阅。";
};

const assertContracts = () => {
  for (const name of ["parallel", "quality"]) {
    const receipts = readFileSync(D + "/agent-" + name + ".log", "utf8");
    assert.match(receipts, /fail 0/);
    note(name, receipts.match(/pass (\d+)/)[1]);
  }
};
const intercept = async () => {
  const source = readFileSync(
    "scripts/check-workspace-home.browser.js",
    "utf8",
  );
  const profile = Function(
    "return (" +
      source.split("const mockStatus = ")[1].split(";\n  await page.route")[0] +
      ")",
  )();
  profile.activeProfile.updatedAt = "2026-12-14T00:00:00.000Z";
  profile.activeProfile.baseUrl = url.origin + "/disabled-provider";
  await p.route("**/api/agent/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    const value = path.endsWith("/cli/status")
      ? {
          clis: [
            { id: "codex", name: "Codex CLI", installed: true },
            { id: "claude", name: "Claude Code", installed: true },
          ],
        }
      : path.endsWith("/status")
        ? profile
        : path.endsWith("/skills")
          ? { skills: [] }
          : {};
    return r.fulfill({ json: value });
  });
  await p.addInitScript(() => {
    localStorage.setItem("forma.agent.configured-hint", "1");
    const old = window.fetch;
    window.sends = [];
    window.fetch = async (input, init) => {
      if (
        new URL(input instanceof Request ? input.url : input, location.href)
          .pathname !== "/api/agent/chat"
      )
        return old(input, init);
      window.sends.push(JSON.parse(init.body));
      init.signal.addEventListener("abort", () => {
        window.stopped = true;
      });
      return new Response(
        new ReadableStream({
          start(c) {
            window.sendReceipt = (ev) =>
              c.enqueue(
                new TextEncoder().encode(
                  "event: " +
                    ev.type +
                    "\ndata: " +
                    JSON.stringify(ev) +
                    "\n\n",
                ),
              );
            window.endStream = () => c.close();
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    };
  });
  await p.reload();
  await canvas().waitFor();
  await b("AI 设计助手").click();
};
const emit = (ev) => p.evaluate((ev) => window.sendReceipt(ev), ev);
const startAgent = async () => {
  await f("设计需求").fill("绘制首页和详情两页");
  await b("生成设计").click();
  await p.waitForFunction(() => window.sends.length === 1);
  return p.evaluate(() => window.sends[0]);
};
const agentScreens = (nodes) => ({
  summary: "两页流程",
  updatedAt: "2026-12-14T01:11:00.000Z",
  flows: [],
  screens: nodes.map((n, i) => ({
    key: "s" + i,
    title: n.name,
    width: 320,
    height: 300,
    role: i ? "detail" : "primary",
    status: i ? "pending" : "done",
    qaPass: !i,
    artboardId: n.id,
    sectionsBuilt: i ? 0 : 1,
    repairRounds: 0,
  })),
});
tests["08.20-R04"] = async () => {
  assertContracts();
  await intercept();
  await b("选择设计引擎").click();
  assert.equal(await f("并行上限").inputValue(), "3");
  await f("多 Agent").check();
  assert.equal(await f("并行上限").inputValue(), "3");
  await p.evaluate(() =>
    localStorage.removeItem("forma.agent.parallelPageLimit"),
  );
  await p.reload();
  await b("AI 设计助手").click();
  await b("选择设计引擎").click();
  const cap = await f("并行上限").inputValue();
  note("legacy", cap);
  assert.equal(cap, "2");
  await f("设计引擎")
    .getByRole("button", { name: /Claude/ })
    .click();
  await b("选择设计引擎").click();
  assert.equal(await f("并行上限").count(), 0);
  assert.equal(await b("多 Agent 并行绘制").count(), 0);
  return "浏览器首次启用为 3，保留已启用偏好并移除旧上限后重载为 2。模拟本机 Claude 可用，切换后无并行入口。调度合同验证三方案、图钉、无桥及额度不足均启动 0 分支。";
};
tests["08.21-R04"] = async () => {
  assertContracts();
  await intercept();
  await b("选择设计引擎").click();
  const control = f("生成请求上限");
  assert.equal(await control.inputValue(), "");
  assert.equal(await control.getAttribute("placeholder"), "自动");
  for (const n of ["1", "100000", "0", "1.5", "100001", "", "12"]) {
    await control.fill(n);
    const actual = await control.inputValue();
    note(n, actual);
    assert.equal(actual, ["0", "1.5", "100001"].includes(n) ? "100000" : n);
  }
  await press("Escape");
  const req = await startAgent();
  note("request", req.maxModelRequests);
  assert.equal(req.maxModelRequests, 12);
  await b("停止生成").click();
  assert.match(readFileSync(D + "/agent-budget.log", "utf8"), /pass 1/);
  return {
    state: "通过",
    proof: "scripts/check-follow-delivery.mjs 08.21-R04 · agent-budget.log",
    result:
      "界面留空自动，1、100000 接受，0、1.5、100001 回退。拦截请求上限 12。共享额度合同验证协调、分工、重试和续做，SDK 触顶返回部分进度。另以本地模拟服务在同轮实际发 5 次主模型、1 次视觉、1 次素材调用，额度仅计 5 次，已写画板仍在。",
  };
};
tests["08.20-R05"] = async () => {
  assertContracts();
  await intercept();
  await f("设计需求").waitFor();
  await startAgent();
  const create = async (id, x) => {
    const board = node(id, null, "frame", { x });
    await emit({
      type: "canvas_op",
      step: 1,
      opId: id,
      operations: [{ type: "create", node: board }],
      createdNodeIds: [id],
      focusNodeIds: [id],
    });
    await p.waitForTimeout(225);
  };
  await create("Recorded", 500);
  await p.waitForTimeout(260);
  await canvas().focus();
  await press("Shift+0");
  await p.waitForTimeout(250);
  const zoom = async () => b("缩放与视图选项").getAttribute("title");
  const z = await zoom();
  note(z);
  assert.match(z, /100%/);
  await create("Remote", 4400);
  await emit({
    type: "working_state",
    state: {
      runId: "mock",
      activeArtboardIds: ["Recorded", "Remote"],
      completedSections: 0,
      currentLabel: "双页",
      tasks: ["Recorded", "Remote"].map((s, i) => ({
        artboardId: s,
        taskId: "s" + i,
        title: s,
        lane: i + 1,
        phase: "preparing",
      })),
    },
  });
  await p.waitForTimeout(300);
  assert.equal(await zoom(), z);
  await b("停止生成").click();
  await p.waitForFunction(() => window.stopped);
  await emit({
    type: "canvas_op",
    step: 3,
    opId: "late",
    operations: [{ type: "create", node: node("Late", null) }],
    createdNodeIds: ["Late"],
  }).catch(() => {});
  await p.evaluate(() => window.endStream()).catch(() => {});
  await b("停止生成").waitFor({ state: "hidden" });
  const stored = unpack(await save());
  const names = stored.nodes.map((n) => n.id);
  note(names);
  assert.ok(
    names.includes("Recorded") &&
      names.includes("Remote") &&
      !names.includes("Late"),
  );
  await p.reload();
  await canvas().waitFor();
  await b("AI 设计助手").click();
  await startAgent();
  await create("OldFirst", 1600);
  const newer = fixture(text("Different"));
  newer.id = "another";
  newer.name = "Different";
  await q("[data-testid=design-file-input]").setInputFiles({
    name: "different.forma.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(newer)),
  });
  await p.waitForTimeout(430);
  await emit({
    type: "canvas_op",
    step: 4,
    opId: "later",
    operations: [{ type: "create", node: node("OldLate", null) }],
    createdNodeIds: ["OldLate"],
  }).catch(() => {});
  await p.evaluate(() => window.endStream()).catch(() => {});
  await p.waitForTimeout(240);
  const latest = unpack(await save());
  note(
    latest.id,
    latest.nodes.map((n) => n.id),
  );
  assert.equal(latest.id, "another");
  assert.ok(!latest.nodes.some((n) => n.id.includes("Old")));
  return {
    state: "通过",
    result:
      "调度合同整轮取消 4 路并清空队列。浏览器双画板模拟流手动缩放后不再跟随，停止后保存保留两板、忽略迟到图层。第二轮换文件后再发旧流，保存副本仍为新文件且不含任何旧节点。",
  };
};
tests["08.22-R03"] = async () => {
  assertContracts();
  const { runDeterministicArtboardQa } =
    await import("../src/agent/qa/deterministic-qa.ts");
  await intercept();
  const root = node("Card", null, "frame", { clipContent: true }),
    label = node(
      "Clipped",
      "Card",
      "text",
      { x: 16, y: 282, width: 256, height: 88 },
      { text: "标题过长的活动信息" },
    );
  const doc = fixture();
  doc.nodes = [root, label];
  const report = runDeterministicArtboardQa(doc, "Card");
  note(report.summary, report.issues);
  assert.ok(report.issues.some((i) => i.nodeId === "Clipped"));
  await startAgent();
  await emit({
    type: "canvas_op",
    step: 1,
    opId: "op",
    operations: [root, label].map((node) => ({ type: "create", node })),
    createdNodeIds: ["Card", "Clipped"],
    focusNodeIds: ["Card"],
  });
  const plan = agentScreens([root]);
  Object.assign(plan.screens[0], { qaPass: false, status: "qa_failed" });
  await emit({ type: "plan_updated", plan });
  const common = {
    type: "qa_result",
    artboardId: "Card",
    artboardName: "Card",
    round: 1,
  };
  await emit({
    ...common,
    tier: "L1",
    pass: report.pass,
    p0Count: report.p0Count,
    p1Count: report.p1Count,
    summary: report.summary,
  });
  const row = q("[data-kind=qa]").first();
  await row.waitFor();
  const show = await row.innerText();
  note(show);
  await b("定位图层", row).click();
  await p.waitForTimeout(290);
  const selected = await q(".design-node.selected").evaluateAll((a) =>
    a.map((n) => n.dataset.nodeId),
  );
  note(selected);
  await snap();
  await emit({
    ...common,
    tier: "L1",
    pass: true,
    p0Count: 0,
    p1Count: 0,
    summary: "检查通过",
  });
  await emit({
    ...common,
    tier: "L2",
    pass: false,
    skippedReason: "未配置可用的视觉模型",
    p0Count: 0,
    p1Count: 0,
    summary: "视觉未复核",
  });
  await q("[data-kind=qa]").filter({ hasText: "视觉未复核" }).first().waitFor();
  await b("停止生成").click();
  await p.evaluate(() => window.endStream()).catch(() => {});
  assert.ok(selected.length);
  return selected.includes("Clipped")
    ? "越界层定位正确，质量门禁与视觉跳过状态分开"
    : {
        state: "未满足",
        issue: "助手质检只定位到画板",
        image: id + ".png",
        result:
          "确定性检查实际识别越界文字层 Clipped，按真实 QA 回执结构模拟事件，点击「定位图层」选中 Card 整板。质量失败阻断结项、布局通过与视觉未复核可区分。",
      };
};

tests["08.21-R05"] = async () => {
  const cases = process.env.CASES?.split(",") ?? [
    "attachment",
    "mentions",
    "pin",
    "revision",
    "newtab",
    "close",
  ];

  await Promise.all(
    cases.map(async (which) => {
      const w = await (
        await browser.newContext({ viewport: { width: 1470, height: 966 } })
      ).newPage();
      w.setDefaultTimeout(5400);
      try {
        const source = readFileSync(
          "scripts/check-workspace-home.browser.js",
          "utf8",
        );
        const status = Function(
          "return (" +
            source
              .split("const mockStatus = ")[1]
              .split(";\n  await page.route")[0] +
            ")",
        )();
        status.activeProfile.updatedAt = "2026-12-14T00:00:00.000Z";
        status.activeProfile.baseUrl = url.origin + "/local-test-only";
        const context = w.context();
        await context.route("**/api/agent/**", (r) =>
          r.fulfill({
            json: r.request().url().endsWith("/status")
              ? status
              : { skills: [] },
          }),
        );
        await context.addInitScript(() => {
          localStorage.setItem("forma.agent.configured-hint", "1");
          window.requests = [];
          const fetchOrig = window.fetch;
          window.fetch = async (a, b) => {
            if (!String(a).includes("/api/agent/chat")) return fetchOrig(a, b);
            window.requests.push(JSON.parse(b.body));
            return new Response(
              new ReadableStream({
                start(c) {
                  window.feed = (e) =>
                    c.enqueue(
                      new TextEncoder().encode(
                        "event: " +
                          e.type +
                          "\ndata: " +
                          JSON.stringify(e) +
                          "\n\n",
                      ),
                    );
                },
              }),
              { headers: { "Content-Type": "text/event-stream" } },
            );
          };
          const store = Storage.prototype.setItem;
          Storage.prototype.setItem = function (k, v) {
            if (k === "forma.agent.reload-delivery.v1")
              store.call(localStorage, "audit-marker", v);
            return store.call(this, k, v);
          };
        });
        await w.goto(url.origin);
        await b("新建移动端设计", w).click();
        await w.locator(".editor-canvas").waitFor();
        await b("AI 设计助手", w).click();
        await f("设计需求", w).waitFor();
        if (which === "attachment") {
          await w
            .locator(
              'input[accept^="image/jpeg,image/png,image/webp,image/gif"]',
            )
            .last()
            .setInputFiles({
              name: "image.png",
              mimeType: "image/png",
              buffer: Buffer.from(png, "base64"),
            });
          await w.waitForTimeout(410);
        }
        if (which === "mentions") {
          await b("引用组件、变量、样式、画板或历史需求", w).click();
          const picker = f("引用设计元素", w);
          await picker.getByRole("option").first().click();
        }
        if (which === "pin") {
          await b("Touch Edit 图钉局改", w).click();
          const box = await w.getByTestId("canvas-pin-overlay").boundingBox();
          await w.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          await f("图钉 #1 修改要求", w).fill("调整这一处按钮颜色");
          await b("发起局改", w).click();
        } else {
          await f("设计需求", w).fill("绘制一套首页和支付详情，两页流程");
          await b("生成设计", w).click();
        }
        await w.waitForFunction(() => window.requests.length === 1);
        const req = await w.evaluate(() => window.requests[0]);
        note(
          which,
          "submitted",
          req.attachments?.length,
          req.mentions?.length,
          !!req.pinContext,
        );
        if (which === "attachment") assert.equal(req.attachments.length, 1);
        if (which === "mentions") assert.equal(req.mentions.length, 1);
        if (which === "pin") assert.ok(req.pinContext);
        const firstId = req.document.nodes.find((n) => !n.parentId).id,
          screen = node(firstId, null);
        screen.name = "首页";
        const plan = agentScreens([screen, node("待画详情", null)]);
        delete plan.screens[1].artboardId;
        const send = (e) => w.evaluate((e) => window.feed(e), e);
        await send({ type: "plan_updated", plan });
        await w
          .locator(".harness-plan")
          .filter({ hasText: "1/2" })
          .first()
          .waitFor();
        if (which === "revision") {
          await send({
            type: "canvas_op",
            step: 1,
            opId: "op",
            operations: [
              { type: "update", id: firstId, patch: { name: "修订过期" } },
            ],
          });
        }
        await w.waitForTimeout(660);
        let reopened = w;
        if (which === "newtab" || which === "close") {
          const href = w.url();
          if (which === "close") await w.close();
          reopened = await context.newPage();
          await reopened.goto(href);
        } else await w.reload();
        await reopened.locator(".editor-canvas").waitFor();
        await b("AI 设计助手", reopened).click();
        await reopened.waitForTimeout(1000);
        const checks = await reopened.evaluate(() => [
          window.requests.length,
          Boolean(localStorage.getItem("audit-marker")),
        ]);
        note(which, "reopened", checks);
        assert.equal(checks[0], 0);
        if (
          which === "mentions" ||
          which === "attachment" ||
          which === "pin" ||
          which === "revision"
        )
          assert.equal(checks[1], false);
        if (which === "close") {
          await b("继续完成剩余页面", reopened).click();
          await reopened.waitForFunction(() => window.requests.length === 1);
          const prompt = await reopened.evaluate(
            () => window.requests[0].prompt,
          );
          note(which, prompt);
          assert.match(prompt, /待画详情/);
        }
        writeFileSync(
          T + "/resume-" + which + ".json",
          JSON.stringify({ which, checks }),
        );
      } catch (e) {
        console.error(which, String(e).slice(0, 300));
        await w
          .screenshot({ path: T + "/resume-" + which + ".png" })
          .catch(() => {});
        throw e;
      } finally {
        await w.context().close();
      }
    }),
  );
  assert.equal(cases.length, 6);
  return "浏览器本地拦截两页任务。新标签打开、完整关闭后重开、带附件、引用、图钉以及修订变化重载后均 0 自动请求。手动继续的请求明确列出待画详情。";
};

tests["08.16-R04"] = async () => {
  const { HarnessCanvasToolExecutor } =
    await import("../src/agent/harness/canvas-tools.ts");
  const { inferModelCapabilities } =
    await import("../src/agent/capabilities.ts");
  const doc = docProject();
  doc.nodes.push(text("Removed"), text("Locked", "Home", { locked: true }));
  await intercept();
  await b("图层").click();
  await imp(doc);
  await pick("Removed");
  await canvas().focus();
  await press("Backspace");
  await b("选择图层 Removed").waitFor({ state: "hidden" });
  const baseline = unpack(await save());
  assert.equal(
    baseline.nodes.some((n) => n.id === "Removed"),
    false,
  );
  await pick("Label");
  await b("AI 设计助手").click();
  await f("设计需求").fill("更新这一处文字");
  await b("生成设计").click();
  await p.waitForFunction(() => window.sends.length);
  const req = await p.evaluate(() => window.sends[0]);
  note(req.selection, req.selectionIds, req.selectionCount, req.document.id);
  assert.equal(req.selection, "Label");
  assert.equal(req.document.id, baseline.id);
  const source = structuredClone(req.document);
  const freshPins = (id) => ({
    pins: [{ id: "pin1", targetNodeId: id, x: 0, y: 5, targetName: id }],
    targetNodeIds: [id],
  });
  for (const [name, missing, selected, target] of [
    ["deleted", false, "Removed", "Removed"],
    ["locked", false, "Locked", "Locked"],
    ["crossPage", false, "Title", "Title"],
    ["mismatched", false, "Label", "Locked"],
    ["countOnly", true, null, "Label"],
  ]) {
    const scope = {
      selection: selected,
      selectionIds: missing ? undefined : [selected],
      selectionCount: 1,
      pinContext: freshPins(target),
    };
    const events = [];
    const executor = new HarnessCanvasToolExecutor(
      { ...req, ...scope },
      {
        capabilities: inferModelCapabilities(
          "openai",
          "openai-chat",
          "gpt-4.1",
        ),
        allowNetworkMedia: false,
        criticModelConfig: null,
        onEvent: (e) => events.push(e),
      },
    );
    const edits = [
      {
        op: "update",
        id: name === "locked" ? "Locked" : "Label",
        patch: { text: "拒绝越界" },
      },
    ];
    const result = await executor.executeTool(
      { name: "mutate_nodes", id: name, arguments: JSON.stringify({ edits }) },
      1,
      new AbortController().signal,
    );
    note(
      name,
      result.ok,
      result.error,
      result.summary,
      events.filter((e) => e.type === "canvas_op").length,
    );
    assert.equal(result.ok, false);
    assert.equal(events.filter((e) => e.type === "canvas_op").length, 0);
    assert.deepEqual(executor.workingDocument.nodes, source.nodes);
    assert.deepEqual(executor.workingDocument.pages, source.pages);
    assert.equal(executor.workingDocument.revision, source.revision);
    assert.deepEqual(req.document, source);
    await emit({
      type: "warning",
      title: name,
      message: result.error || result.summary,
    });
  }
  await b("停止生成").click();
  await p.evaluate(() => window.endStream()).catch(() => {});
  await b("停止生成").waitFor({ state: "hidden" });
  const copy = unpack(await save());
  assert.deepEqual(copy.nodes, baseline.nodes);
  assert.deepEqual(copy.pages, baseline.pages);
  assert.equal(copy.revision, baseline.revision);
  return "编辑器两页稿实际删除一层后选中 Label，用拦截到的请求在本地运行写稿工具，分别注入已删、锁定、跨页、图钉 ID 不符与计数 1 缺 ID。五次均拒写、无画布事务。原稿与前后 .forma 副本修订、图层及兄弟页完全一致。";
};

tests["08.17-R03"] = async () => {
  const { createVisualAssetRouter } =
    await import("../src/agent/asset-router.ts");
  const { iconToFormaVector } = await import("../src/agent/icon-library.ts");
  const { runDeterministicArtboardQa } =
    await import("../src/agent/qa/deterministic-qa.ts");
  const signal = new AbortController().signal;
  const src =
    "iVBORw0KGgoAAAANSUhEUgAAAA0AAAAHCAIAAABcElBNAAAAFUlEQVR4nGP0MFRkIAIwEaNoGKkDALAjAKhevskuAAAAAElFTkSuQmCC";
  const controlled = Buffer.from(src, "base64");
  const d = fixture(),
    fallbacks = new Set();
  d.images = {};
  for (const mode of ["missing", "failed", "weak", "related"]) {
    const calls = [];
    const subject = "astronomy observatory nebulae telescope reflector";
    const router = createVisualAssetRouter({
      allowNetwork: true,
      fetchImpl: async (input) => {
        const u = new URL(String(input));
        calls.push(u.hostname);
        if (u.hostname === "images.unsplash.com")
          return new Response(controlled, {
            headers: { "content-type": "image/png" },
          });
        if (mode === "failed") return new Response("", { status: 503 });
        return Response.json({
          results:
            mode === "missing"
              ? []
              : [
                  {
                    id: "stock-controlled",
                    title:
                      mode === "weak"
                        ? "reflector on a beach umbrella"
                        : subject,
                    url: "https://images.unsplash.com/controlled",
                    width: 13,
                    height: 7,
                  },
                ],
        });
      },
    });
    const r = await router.resolveAsset(
      { subject, slotRole: "product_photo", preferAigc: false },
      signal,
    );
    note(mode, calls, r.source, r.kind, r.relevanceScore, r.assetId, r.note);
    assert.ok(r.asset);
    assert.ok(calls.some((host) => host.includes("openverse")));
    if (mode !== "related") {
      assert.equal(r.placeholder, true);
      assert.ok(!calls.includes("images.unsplash.com"));
      fallbacks.add(r.assetId);
    } else {
      assert.equal(r.source, "stock");
      assert.equal(r.assetId, "img-" + digest(controlled));
    }
    d.images[r.assetId] = r.asset;
    d.nodes.push(
      node(
        mode,
        "Home",
        "rectangle",
        {
          x: 16 + ["missing", "failed", "weak", "related"].indexOf(mode) * 74,
          y: 48,
          width: 62,
          height: 50,
        },
        { image: { assetId: r.assetId, fit: "fill", x: 50, y: 50, zoom: 1 } },
      ),
    );
  }
  const qa = runDeterministicArtboardQa(d, "Home", {
    placeholderAssetIds: fallbacks,
  });
  note(qa.issues.map((i) => [i.nodeId, i.code]));
  for (const target of ["missing", "failed", "weak"])
    assert.ok(
      qa.issues.some(
        (i) => i.nodeId === target && i.code === "unresolved_placeholder",
      ),
    );
  const fontBytes = readFileSync("tests/fixtures/forma-geometry-test.ttf"),
    font = "font-" + digest(fontBytes);
  d.fonts = {
    [font]: {
      name: "sample",
      axes: [],
      data: "data:font/ttf;base64," + fontBytes.toString("base64"),
    },
  };
  const vector = iconToFormaVector("camera");
  assert.ok(vector);
  d.nodes.push(
    node(
      "Camera",
      "Home",
      "vector",
      { x: 15, y: 112, width: 24, height: 24 },
      { vector },
    ),
    node(
      "Font",
      "Home",
      "text",
      { x: 56, y: 112, width: 170, height: 42, fontFamily: font },
      { text: "ABC" },
    ),
  );
  await imp(d);
  await pick("Home");
  const archived = await save();
  await preview();
  const verify = async (w) => {
    const root = w.locator('[data-design-id="Home"]').first();
    await root.waitFor();
    const probes = await root.evaluate(async (el, font) => {
      const v = (id) => el.querySelector('[data-design-id="' + id + '"]');
      const imageDims = [];
      for (const id of ["missing", "failed", "weak", "related"]) {
        const node = v(id);
        const target = [node, ...node.querySelectorAll("*")].find(
          (e) =>
            e.tagName === "IMG" ||
            getComputedStyle(e).backgroundImage.startsWith("url("),
        );
        if (!target) {
          imageDims.push(null);
          continue;
        }
        const im = new Image();
        im.src =
          target.src || getComputedStyle(target).backgroundImage.split('"')[1];
        await im.decode();
        imageDims.push([im.naturalWidth, im.naturalHeight]);
      }
      const faces = await document.fonts.load('16px "' + font + '"');
      return {
        imageDims,
        faces: faces.map((f) => f.status),
        font: getComputedStyle(v("Font")).fontFamily,
        paths: v("Camera").querySelectorAll("svg path").length,
      };
    }, font);
    note(probes);
    assert.deepEqual(probes.imageDims.at(-1), [13, 7]);
    assert.ok(probes.imageDims.every((v) => v?.[0] > 0));
    assert.deepEqual(probes.faces, ["loaded"]);
    assert.ok(probes.font.includes(font));
    assert.equal(probes.paths, vector.paths.length);
  };
  await verify(p);
  await closePreview();
  await zip();
  await p.context().setOffline(true);
  await pick("Camera");
  await canvas().focus();
  await press("Backspace");
  await b("选择图层 Camera").waitFor({ state: "hidden" });
  await imp(archived, "assets.forma");
  await b("选择图层 Camera").waitFor();
  await pick("Home");
  await preview();
  await verify(p);
  await closePreview();
  const files = await zip();
  note(Object.keys(files).filter((x) => x.includes("assets/")));
  assert.ok(Object.values(files).some((x) => digest(x) === digest(fontBytes)));
  assert.ok(Object.values(files).some((x) => digest(x) === digest(controlled)));
  await build(files, async (w, origin) => {
    const remote = [];
    await w.route("**/*", (r) => {
      if (
        r
          .request()
          .url()
          .startsWith(origin + "/")
      )
        return r.continue();
      remote.push(r.request().url());
      return r.abort();
    });
    await w.goto(origin);
    await verify(w);
    await w.context().setOffline(true);
    await verify(w);
    assert.deepEqual(remote, []);
  });
  return "本地受控检索分别返回空、503、仅一词相似，均未下载无关图，生成可见占位并被 L1 逐层标出。相关对照图被正确本地化。断网重开 .forma 并导出，独立工程仅允许本机加载；相机图标、4 个位图层（3 个占位层共用同一张图）与内嵌字体均可用。";
};
let failed = 0;
for (const [key, fn] of Object.entries(tests)) {
  if (process.argv[2] && !process.argv.slice(2).some((k) => key.startsWith(k)))
    continue;
  id = key;
  log = [];
  p = await browser.newPage({ viewport: { width: 1480, height: 960 } });
  p.setDefaultTimeout(2900);
  try {
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (v) => {
            if (window.rejectCopy)
              throw new DOMException("Denied", "NotAllowedError");
            window.testCopy = v;
          },
        },
      });
    });
    await p.goto(url.origin + "/?editor=1");
    await q(".editor-canvas").waitFor();
    const value = await fn();
    const result = {
      state: "通过",
      proof: "scripts/check-follow-delivery.mjs " + key,
      ...(typeof value === "string" ? { result: value } : value),
    };
    note(result);
    writeFileSync(
      D + "/" + id + ".json",
      JSON.stringify({ browser: browser.version(), log, result }, null, 2) +
        "\n",
    );
  } catch (err) {
    console.error(
      id,
      String(err).slice(0, 800),
      err.stack
        .split("\n")
        .filter((s) => s.includes("delivery.mjs"))
        .slice(-2),
    );
    await p.screenshot({ path: T + "/" + id + ".png" }).catch(() => {});
    writeFileSync(
      T + "/" + id + ".txt",
      await p
        .locator("body")
        .innerText()
        .catch(() => ""),
    );
    failed++;
  } finally {
    await p.context().close();
  }
}
await browser.close();
process.exitCode = failed > 0 ? 1 : 0;

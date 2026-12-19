import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import {
  mkdtempSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import sample from "../../interface-review/prototype/fixture.mjs";
const root = fileURLToPath(new URL(".", import.meta.url));
const origin = new URL(process.env.FORMA_URL || "http://127.0.0.1:5343/")
  .origin;
assert.equal(new URL(origin).hostname, "127.0.0.1");
const browser = await launchQaBrowser("chromium");
const context = await browser.newContext({
  viewport: { width: 1440, height: 912 },
  deviceScaleFactor: 1,
  serviceWorkers: "block",
});
const saveTrace = await observeUiIcons(context, "prototype-secondary");
const observations = [],
  errors = [],
  blocked = [],
  testRequests = [];
const repo = mkdtempSync(tmpdir() + "/forma-secondary-");
mkdirSync(repo + "/src/components", { recursive: true });
writeFileSync(
  repo + "/src/components/Badge.tsx",
  `import React from "react";
export interface BadgeProps {
 label?: string;
 variant?: "default" | "brand" | "success";
 disabled?: boolean;
}
export function Badge({ label = "已确认", variant = "brand", disabled = false }: BadgeProps){
 return <span className="inline-flex px-3 py-1 rounded-full text-white">{label}</span>;
}`,
);
const profile = {
  id: "qa-local",
  providerId: "comfyui",
  label: "离线验收",
  baseUrl: "https://example.invalid",
  model: "demo",
  maskedKey: "",
};
const testError = "验收拦截，未访问生图服务";
await context.routeWebSocket("**/*", () => {});
await context.route("**/*", (r) => {
  const req = r.request(),
    url = new URL(req.url());
  if (url.origin !== origin) {
    blocked.push(url.hostname + url.pathname);
    return r.abort("blockedbyclient");
  }
  const api = url.pathname;
  if (!api.startsWith("/api/agent/")) return r.continue();
  // Only the repository scanner may access a real local service.
  if (
    api === "/api/agent/code-connect/scan" &&
    req.method() === "POST" &&
    req.postDataJSON().repoPath === repo
  )
    return r.continue();
  if (
    api === "/api/agent/image-providers/qa-local/test" &&
    req.method() === "POST"
  ) {
    testRequests.push(req.method() + " " + api);
    return r.fulfill({ json: { ok: false, note: testError } });
  }
  if (api === "/api/agent/image-providers" && req.method() === "GET")
    return r.fulfill({
      json: {
        configured: true,
        activeProfileId: profile.id,
        activeProfile: profile,
        profiles: [profile],
      },
    });
  if (req.method() !== "GET") return r.abort();
  return r.fulfill({
    json: {
      configured: false,
      providers: [],
      profiles: [],
      skills: [],
      clis: [],
    },
  });
});
const p = await context.newPage();
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(8000);
const b = (name, scope = p) => scope.getByRole("button", { name, exact: true });
const f = (name, scope = p) => scope.getByLabel(name, { exact: true });
const tab = (name) => p.getByRole("tab", { name, exact: true });
const shot = async (shot, scope, icons, result) => {
  await p.mouse.move(60, 80);
  await p.waitForTimeout(240);
  await scope.screenshot({ path: root + shot + ".png" });
  observations.push({ icons, result, shot: shot + ".png" });
  console.log(icons, result);
};
const save = async () => {
  await f("文件菜单").last().click();
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    b("保存本地副本 (.forma)").click(),
  ]);
  return JSON.parse(
    strFromU8(unzipSync(readFileSync(await file.path()))["document.json"]),
  );
};
const click = async (control) => {
  await control.hover();
  await p.waitForTimeout(190);
  await control.click();
};
try {
  await p.goto(origin + "/?editor=1");
  await p
    .locator('[data-testid="design-file-input"]')
    .setInputFiles({
      name: "入口验证.forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(sample)),
    });
  const home = b("选择图层 iPhone 16");
  await home.click();
  const before = await save();
  await b("资源").click();
  await b("组件库管理").click();
  await tab("本文件与自定义").click();
  await b("打开 Code Connect 代码同步").click();
  await tab("浏览器选择前端源码目录或文件").click();
  await click(tab("本地仓库路径扫描"));
  await f("包导入前缀").fill("@forma-qa/example");
  await f("目标组件库名称").fill("临时徽章库");
  await f("本地设计系统仓库路径").fill(repo);
  const [response] = await Promise.all([
    p.waitForResponse((r) => r.url().endsWith("/api/agent/code-connect/scan")),
    click(b("开始扫描本地仓库")),
  ]);
  assert.ok(response.ok(), await response.text());
  const dialog = p.getByRole("dialog", { name: /Code Connect/ });
  await f("Code Connect 扫描统计").waitFor();
  await dialog.getByText("Badge", { exact: true }).first().waitFor();
  await f("本地设计系统仓库路径").fill("");
  await shot(
    "01-preview",
    dialog,
    ["FolderSearch"],
    "临时仓库扫描出 Badge，安装前显示源码映射与统计。",
  );
  await click(b("一键安装或同步到当前文件组件库"));
  await dialog.waitFor({ state: "hidden" });
  const manager = p.getByRole("dialog", { name: "组件库管理" });
  const installed = manager.getByText("临时徽章库", { exact: true }).first();
  await installed.waitFor();
  await shot(
    "02-installed",
    manager,
    ["PackageCheck"],
    "临时徽章库出现在当前文件，副本含 Badge 的 Props 与包路径。",
  );
  await b("关闭组件库管理").click();
  const after = await save();
  const library = Object.values(after.libraries).find(
    (l) => l.name === "临时徽章库",
  );
  const map = library.components[0].codeConnect;
  assert.match(map.importPath, /^@forma-qa\/example/);
  assert.ok(Object.keys(map.propsMap).length >= 2);
  await b("撤销").click();
  const undone = await save();
  assert.deepEqual(undone.libraries, before.libraries);
  await b("图层").click();
  await home.click();
  await b("切换开发模式").click();
  await b("添加开发标注").click();
  await b("无障碍 A11y").click();
  await f("标注内容").fill("主按钮要支持键盘操作");
  await click(b("保存标注"));
  assert.match(await f("开发标注").innerText(), /主按钮要支持键盘操作/);
  await shot(
    "03-note",
    f("开发标注"),
    ["MessageSquarePlus"],
    "保存无障碍标注后在当前画板可见。",
  );
  await b("退出开发模式").click();
  const canvas = p.locator(".app:visible .editor-canvas");
  await canvas.focus();
  await p.keyboard.press("c");
  await canvas.click({ position: { x: 175, y: 146 } });
  await f("回复评论").fill("已核对键盘操作");
  await click(b("发送回复"));
  const thread = p.locator(".app:visible .fp-comment-popover");
  await thread.getByText("已核对键盘操作", { exact: true }).waitFor();
  assert.equal(await f("回复评论").inputValue(), "");
  await shot(
    "04-reply",
    thread,
    ["Send"],
    "临时本地文档内新增一条回复，输入框清空。",
  );
  await b("关闭评论弹窗").click();
  await canvas.focus();
  await p.keyboard.press("v");
  if (!(await f("设计需求").isVisible())) await b("AI 设计助手").click();
  await b("配置模型供应商").click();
  const m = p.getByRole("dialog", { name: "配置 AI 模型服务" });
  await tab("连接供应商").click();
  await b("OpenAI", m).click();
  const link = m.locator(".agent-docs-link");
  const [popup] = await Promise.all([p.waitForEvent("popup"), click(link)]);
  await popup.close();
  assert.ok(blocked.includes("platform.openai.com/api-keys"));
  await shot(
    "05-docs",
    m,
    ["ExternalLink"],
    "获取密钥打开新页，浏览器已拦截外部导航。",
  );
  await tab("图像生成").click();
  await click(b("测试生图连接 离线验收"));
  const alert = m.getByText(testError, { exact: true });
  await alert.waitFor();
  assert.equal(testRequests.length, 1);
  await alert.scrollIntoViewIfNeeded();
  await shot(
    "06-blocked",
    m,
    ["FlaskConical"],
    "拦截测试连接请求并模拟失败，界面显示错误。",
  );
  assert.deepEqual(errors, []);
  writeFileSync(
    root + "results.json",
    JSON.stringify(
      {
        engine: browser.version(),
        observations,
        blocked,
        testRequests,
        verifiedUndo: true,
        errors,
      },
      null,
      2,
    ) + "\n",
  );
} catch (e) {
  console.error(
    (await p.locator('[role="dialog"]:visible').allInnerTexts())
      .join("\n")
      .slice(-650),
  );
  await p.screenshot({
    path: "output/interface-delivery/prototype/secondary-error.png",
  });
  throw e;
} finally {
  saveTrace();
  await browser.close();
  rmSync(repo, { recursive: true, force: true });
}

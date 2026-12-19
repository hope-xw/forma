// Use an isolated local preview. Never read or overwrite everyday provider settings.
import { launchQaBrowser } from "./qa-browser.mjs";
import { mkdir, mkdtemp, rm, readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import assert from "node:assert/strict";
import path from "node:path";
import { tmpdir } from "node:os";
import { preview } from "vite";
const base = new URL("http://127.0.0.1:5243/");
const version = JSON.parse(await readFile("package.json", "utf8")).version;
const out =
  process.env.QA_OUT ||
  (await mkdtemp(path.join(tmpdir(), "forma-rv01-evidence-")));
console.log("Evidence", out);
await mkdir(out, { recursive: true });
const isolated = await mkdtemp(path.join(tmpdir(), "forma-rv01-"));
process.env.FORMA_AGENT_CONFIG_DIR = path.join(isolated, "config");
process.env.FORMA_LIBRARY_DIRECTORY = path.join(isolated, "lib");
process.env.AGENT_PORT = "1";
let pending;
const fixture = http.createServer(async (req, res) => {
  if (req.url === "/v1/chat/completions" && pending) {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const tools = JSON.parse(raw).tools?.map((t) => t.function.name) ?? [];
    pending.webTools = tools
      .filter((n) => n === "web_search" || n === "fetch_reference")
      .sort();
    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8" });
    res.end(
      "data: " +
        JSON.stringify({
          choices: [
            {
              index: 0,
              delta: { content: "本地受控回复 " + pending.key },
              finish_reason: "stop",
            },
          ],
        }) +
        "\n\ndata: [DONE]\n\n",
    );
    return;
  }
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      object: "list",
      data: [
        {
          id: "layout-test",
          object: "model",
          input_modalities: ["text"],
          supported_parameters: ["tools"],
        },
      ],
    }),
  );
});
let app, browser;
try {
  app = await preview({
    build: { outDir: process.env.FORMA_BUILD_DIR ?? "dist" },
    preview: { host: base.hostname, port: Number(base.port), strictPort: true },
    logLevel: "error",
  });
  await new Promise((resolve) => fixture.listen(0, "127.0.0.1", resolve));
  browser = await launchQaBrowser("chromium");
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
  });
  page.setDefaultTimeout(5500);
  const btn = (name, root = page) =>
    root
      .getByRole("button", { name, exact: true })
      .filter({ visible: true })
      .last();
  const tools = btn("添加内容与工具");
  const panel = page.locator(".agent-panel-root:visible");
  const toggle = panel.locator(
    '.agent-tools-menu button[aria-label="联网参考"]',
  );
  const openTools = async () => {
    if (!(await toggle.isVisible())) await tools.click();
    await toggle.waitFor();
  };
  const data = {
    browser: browser.version(),
    scope:
      version +
      " 本机生产预览。合成需求，模型列表由回环地址提供，成功轮使用回环地址固定回复，停止与失败轮由浏览器拦截。",
    states: [],
    chat: [],
    external: 0,
  };
  const shot = async (name) => {
    await page.waitForTimeout(280);
    await page.screenshot({ path: path.join(out, name + ".png") });
  };
  const state = async (key) => {
    await toggle.waitFor({ state: "attached" });
    data.states.push({
      key,
      pressed: await toggle.getAttribute("aria-pressed"),
      hint: await toggle.getAttribute("data-tip-desc"),
    });
  };
  const agent = async () => {
    await page.locator(".editor-canvas").first().waitFor();
    if (!(await tools.isVisible())) await btn("AI 设计助手").click();
    await tools.waitFor();
  };
  const modal = page.getByRole("dialog", { name: "配置 AI 模型服务" });
  let id;
  let unblock;
  try {
    await page.route("**/*", async (r) => {
      const req = r.request(),
        u = new URL(req.url());
      if (u.origin !== base.origin) {
        data.external++;
        return r.abort();
      }
      if (u.pathname === "/api/agent/chat") {
        const body = req.postDataJSON();
        assert.ok(pending);
        pending.enabled = body.webSearchEnabled;
        pending.route = body.routingPreference ?? null;
        data.chat.push(pending);
        if (pending.mode === "stop") {
          await new Promise((resolve) => {
            unblock = resolve;
          });
          return r.abort().catch(() => {});
        }
        if (pending.mode === "fail")
          return r.fulfill({ status: 503, json: { error: "模拟连接中断" } });
      }
      return r.continue();
    });
    const status = await page.request.get(
      new URL("/api/agent/status", base).href,
    );
    const providers = await status.json();
    assert.equal(providers.profiles.length, 0, "Use an isolated preview");
    await page.goto(base.href);
    await page.evaluate(() =>
      localStorage.setItem("forma.agent.webSearchEnabled", "true"),
    );
    await btn("新建移动端设计").click();
    await agent();
    await state("新文件");
    data.legacyPreference = await page.evaluate(() =>
      localStorage.getItem("forma.agent.webSearchEnabled"),
    );
    assert.equal(data.legacyPreference, null);
    assert.equal(data.states.at(-1).pressed, "false");
    await openTools();
    await toggle.click();
    await page.locator(".harness-search-note").waitFor();
    await state("无供应商");
    assert.equal(data.states.at(-1).pressed, "false");
    await shot("01-empty");
    await btn("配置模型供应商").click();
    await btn("自定义兼容网关", modal).click();
    await modal
      .getByLabel("自定义 Base URL", { exact: true })
      .fill("http://127.0.0.1:" + fixture.address().port + "/v1");
    await modal.getByLabel("API Key", { exact: true }).fill("QA-only");
    await btn("连接并获取模型", modal).click();
    await modal.getByLabel("选用模型").selectOption("layout-test");
    const [saved] = await Promise.all([
      page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/agent/profiles") &&
          r.request().method() === "POST",
      ),
      btn("保存并启用", modal).click(),
    ]);
    id = (await saved.json()).profile.id;
    await modal.waitFor({ state: "hidden" });
    await btn("配置模型供应商").click();
    await modal.getByRole("tab", { name: "联网与本机代理" }).click();
    const allow = modal.getByLabel("允许使用搜索服务");
    await modal.getByLabel("搜索供应商").selectOption("brave");
    assert.ok(!(await allow.isChecked()));
    await modal.getByLabel("搜索 API Key").fill("QA-only");
    await btn("保存并使用", modal).click();
    await page.waitForTimeout(330);
    if (!(await allow.isChecked())) await allow.click();
    await page.waitForTimeout(320);
    assert.ok(await allow.isChecked());
    await page.keyboard.press("Escape");

    const check = async (key, expected = false) => {
      await state(key);
      assert.equal(data.states.at(-1).pressed, String(expected), key);
    };
    const arm = async () => {
      await openTools();
      await toggle.click();
      await page
        .locator(
          '.agent-panel-root:visible .agent-intent button[data-tip="关闭本轮联网参考"]',
        )
        .waitFor();
    };
    await check("仅设置供应商");
    const prompt = page
      .getByLabel("设计需求", { exact: true })
      .filter({ visible: true })
      .first();
    const route = page
      .getByLabel("模型路由策略", { exact: true })
      .filter({ visible: true })
      .first();
    const send = async (key, mode, expected, text = key, routeId = "") => {
      await openTools();
      await route.selectOption(routeId);
      await route.press("Escape");
      await prompt.fill("只回答一个问题，茶单按钮用哪种措辞更短？" + text);
      pending = { key, mode };
      const [request] = await Promise.all([
        page.waitForRequest((r) => r.url().endsWith("/api/agent/chat")),
        btn("生成设计").click(),
      ]);
      if (mode === "stop") {
        await btn("停止生成").waitFor();
        await check("发送后未结束");
        assert.ok(await toggle.isDisabled());
        await btn("停止生成").click();
        unblock();
        unblock = undefined;
      } else {
        const response = await request.response();
        assert.equal(response.status(), mode === "fail" ? 503 : 200);
        await response.finished();
        if (mode === "success") {
          await page
            .getByText("本地受控回复 " + key, { exact: false })
            .last()
            .waitFor();
          assert.deepEqual(
            pending.webTools,
            expected ? ["fetch_reference", "web_search"] : [],
          );
        }
      }
      await btn("生成设计").waitFor();
      await check(key);
      assert.equal(pending.enabled, expected, key);
      assert.equal(pending.route, routeId || null);
      const last = page.locator(".agent-msg-user:visible").last();
      pending.receipt = await last.locator("small").first().innerText();
      assert.equal(pending.receipt, expected ? "已请求联网" : "未请求联网");
      console.log(pending);
    };
    await arm();
    await check("手动开一次", true);
    await panel
      .locator('.agent-intent button[data-tip="关闭本轮联网参考"]')
      .hover();
    await page.waitForTimeout(680);
    await shot("02-once");
    await send("停止", "stop", true, "停止", "auto");
    await shot("03-stopped");
    await send("停止后下一次", "success", false);
    await arm();
    await send("成功", "success", true, "成功", "fast");
    await send("成功后下一次", "success", false, "下一次", "flagship");
    await shot("04-receipts");
    await arm();
    await send("失败", "fail", true, "同一需求");
    await send("失败后原文重发", "success", false, "同一需求");
    await arm();
    await btn("配置模型供应商").click();
    await modal.getByRole("tab", { name: "联网与本机代理" }).click();
    await modal
      .getByRole("switch", { name: "允许使用搜索服务", checked: true })
      .waitFor();
    await allow.click();
    await page.waitForTimeout(320);
    assert.ok(!(await allow.isChecked()));
    await page.keyboard.press("Escape");
    await check("关闭服务");
    await openTools();
    await toggle.click();
    await page.locator(".harness-search-note").waitFor();
    await check("关闭服务后尝试开启");
    await shot("05-disabled");
    await send("服务未开启", "success", false);
    await btn("配置模型供应商").click();
    await modal.getByRole("tab", { name: "联网与本机代理" }).click();
    await modal.getByLabel("搜索供应商").selectOption("brave");
    await allow.click();
    await page.waitForTimeout(320);
    await page.keyboard.press("Escape");
    await check("重新打开服务");
    await arm();
    await page.reload();
    await agent();
    await check("刷新");
    await send("刷新后下一次", "success", false);
    await arm();
    await btn("新建设计标签页").click();
    await page.getByText("开始你的新设计", { exact: true }).waitFor();
    await agent();
    await check("新建标签");
    await send("新文件首轮", "success", false);
    await shot("06-next-file");
    await arm();
    await openTools();
    await toggle.click();
    await check("手动取消");
    await send("取消后下一次", "success", false);
    assert.equal(data.chat.length, 10);
    assert.equal(data.external, 0);
    await writeFile(
      path.join(out, "scope.json"),
      JSON.stringify(data, null, 2) + "\n",
    );
  } catch (e) {
    await shot("debug");
    console.error(data);
    throw e;
  } finally {
    unblock?.();
    if (id)
      await page.request.delete(
        new URL("/api/agent/profiles/" + id, base).href,
        {
          headers: { Origin: base.origin },
        },
      );
  }
} finally {
  await browser?.close();
  await app?.close();
  fixture.closeAllConnections();
  fixture.close();
  await rm(isolated, { recursive: true, force: true });
}

// FORMA_URL=http://127.0.0.1:5203 node --import tsx scripts/check-follow-cli.mjs
// Private temporary CLI, local agent server, fresh browser context per branch.
// No credential changes, real models or real CLI invocations.
import { launchQaBrowser } from "./qa-browser.mjs";
import fs from "node:fs";
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { createServer } from "node:http";
import { once } from "node:events";
import { resolve, basename } from "node:path";
import assert from "node:assert/strict";
const D = "docs/evidence/2026-12-14/ui-audit/recheck/cli";
fs.mkdirSync(D, { recursive: true });
const scratch = resolve("tmp/ui-238/delivery/cli");
fs.mkdirSync(scratch, { recursive: true });
const home = fs.mkdtempSync(scratch + "/home-");
fs.writeFileSync(home + "/package.json", JSON.stringify({ type: "commonjs" }));
const exe = home + "/codex";
const browser = await launchQaBrowser("chromium");
const origin = new URL(process.env.FORMA_URL || "http://127.0.0.1:5203/")
  .origin;
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const report = {
  findings: [],
  run:
    "FORMA_URL=" + origin + " node --import tsx scripts/check-follow-cli.mjs",
  scope:
    "独立本机 Agent API + 真实浏览器。仅模拟 CLI 可执行文件和安装目录可见性，账户与网关均未接入。真机证据见 ../agent/network.json、../agent/tea.json。",
  platform: process.platform + " " + process.arch,
  node: process.version,
  version: JSON.parse(fs.readFileSync("package.json")).version,
  chromium: browser.version(),
  controlled: {},
};
let server;
try {
  const access = fs.promises.access;
  fs.promises.access = async (file, ...args) => {
    if (
      ["claude", "codex", "dsh", "opencode"].includes(basename(String(file))) &&
      file !== exe
    )
      throw new Error("fixture only");
    return access(file, ...args);
  };
  for (const method of ["spawn", "execFile"]) {
    const orig = cp[method];
    cp[method] = function (file, ...args) {
      assert.equal(file, exe, "Only the temporary fake CLI may run");
      return orig.call(this, file, ...args);
    };
  }
  syncBuiltinESMExports();
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, {
    HOME: home,
    CODEX_HOME: home + "/.codex",
    PATH: home,
    TMPDIR: home,
  });
  globalThis.fetch = () => {
    throw new Error("external request forbidden");
  };
  const { createAgentRequestHandler } = await import("../server/agent-http.ts");
  const handler = createAgentRequestHandler({
    origins: [origin],
    configDir: home + "/profile",
  });
  server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const local = "http://127.0.0.1:" + server.address().port;
  const fixture = String.raw`
const fs = require("node:fs");
const entry = (name) => fs.appendFileSync(__dirname + "/calls", name + "\n");
entry(process.argv[2]);
if (process.argv[2] === "--version") {
  console.log("codex-cli 0.179.0");
} else if (mode === "login" || mode === "managed-login") {
  console.error("not logged in; run codex login");
  process.exitCode = 1;
} else {
  const emit = (o) => console.log(JSON.stringify(o));
  require("node:readline")
    .createInterface({ input: process.stdin })
    .on("line", (line) => {
      const { id, method, params } = JSON.parse(line);
      entry(method + (method === "turn/start" ? " " + params.model : ""));
      if (method === "initialize" && mode === "rpc-login") {
        emit({
          id,
          error: { code: 401, message: "not logged in; run codex login" },
        });
        return;
      }
      if (method === "initialize") emit({ id, result: {} });
      if (method === "thread/start")
        emit({
          id,
          result: {
            thread: { id: "t", ephemeral: true },
            cwd: process.cwd(),
            approvalPolicy: "never",
            sandbox: { type: "readOnly", networkAccess: false },
            model: "gpt-expired",
            modelProvider: "openai",
          },
        });
      if (method === "model/list")
        emit({
          id,
          result: {
            nextCursor: null,
            data: [{ model: "gpt-default", isDefault: true }],
          },
        });
      if (method === "turn/start") {
        if (mode === "failed") {
          emit({
            id,
            error: {
              code: -32602,
              message: "model not available after dispatch",
            },
          });
          process.exit(1);
        }
        emit({ id, result: { turn: { id: "r" } } });
        emit({
          method: "item/agentMessage/delta",
          params: {
            threadId: "t",
            turnId: "r",
            itemId: "i",
            delta: "层级清晰。",
          },
        });
        emit({
          method: "turn/completed",
          params: { threadId: "t", turn: { id: "r", status: "completed" } },
        });
        if (mode === "fast-exit") process.exit(0);
      }
    });
}
`;

  for (const mode of [
    "missing",
    "login",
    "managed-login",
    "failed",
    "fallback",
    "rpc-login",
    "fast-exit",
  ]) {
    if (mode !== "missing")
      fs.writeFileSync(
        exe,
        "#!" +
          process.execPath +
          "\nconst mode=" +
          JSON.stringify(mode) +
          ";\n" +
          fixture,
        { mode: 0o700 },
      );
    fs.writeFileSync(home + "/calls", "");
    const p = await browser.newPage({
      viewport: { width: 1480, height: 960 },
      serviceWorkers: "block",
    });
    p.setDefaultTimeout(3500);
    const rec = (report.controlled[mode] = {});
    const b = (name, scope = p) =>
      scope.getByRole("button", { name, exact: true });
    const panel = p.locator(".agent-panel-root:visible");
    const pending = [];
    let apiCalls = 0;
    await p.route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== origin) return r.abort();
      if (!u.pathname.startsWith("/api/")) return r.continue();
      if (!u.pathname.startsWith("/api/agent/")) return r.abort();
      const isChat = u.pathname.endsWith("/chat");
      if (isChat) apiCalls++;
      const response = await r.fetch({
        url: local + u.pathname + u.search,
        maxRedirects: 0,
        headers: { ...r.request().headers(), host: new URL(local).host },
      });
      if (isChat) {
        const text = await response.text();
        pending.push(text);
        console.log(mode, response.status());
      }
      await r.fulfill({ response }).catch(() => {});
    });
    try {
      await p.goto(origin + "/?editor=1");
      await p.locator(".editor-canvas").waitFor();
      await b("AI 设计助手").click();
      if (mode === "missing" || mode === "login") {
        await b("配置模型供应商").click();
        const modal = p.getByRole("dialog", { name: "配置 AI 模型服务" });
        await modal.getByRole("tab", { name: "联网与本机代理" }).click();
        await Promise.all([
          p.waitForResponse("**/api/agent/cli/status"),
          b("刷新本机 CLI", modal).click(),
        ]);
        const li = modal.locator("li").filter({ hasText: "Codex CLI" });
        await li
          .getByText(mode === "missing" ? "未安装" : "已安装", { exact: true })
          .waitFor();
        rec.refreshed = await li.innerText();
        await p.keyboard.press("Escape");
      }
      if (mode === "login") {
        await panel.getByLabel("设计助手来源").selectOption("codex");
      } else {
        await b("选择设计引擎").click();
        const cli = p
          .getByLabel("设计引擎", { exact: true })
          .getByRole("button", { name: /Codex CLI/ });
        await cli.waitFor();
        rec.disabled = await cli.isDisabled();
        rec.hint = await cli.getAttribute("data-tip-desc");
        assert.equal(rec.disabled, mode === "missing");
        if (mode === "missing") {
          assert.match(rec.hint, /安装.*codex login/);
          await cli.hover();
          await p.waitForTimeout(1150);
          rec.image = "missing.png";
          rec.visibleHint = await p
            .getByText(rec.hint, { exact: true })
            .isVisible();
          assert.equal(rec.visibleHint, true);
          await p.screenshot({
            path: D + "/missing.png",
            clip: { x: 0, y: 0, width: 960, height: 960 },
          });
          continue;
        }
        await cli.click();
      }
      await panel
        .getByLabel("设计需求", { exact: true })
        .fill("请用一句话评价当前设计，不修改画布");
      await Promise.all([
        p.waitForResponse((r) => r.url().endsWith("/chat")),
        b("生成设计", panel).click(),
      ]);
      await p.waitForTimeout(440);
      rec.image = mode + ".png";

      if (["fallback", "fast-exit"].includes(mode)) {
        const title = "已切换到当前账户的默认模型";
        const notice = panel.getByText(title, { exact: true }).first();
        rec.timelineInitiallyCollapsed = !(await notice.isVisible());
        if (rec.timelineInitiallyCollapsed) {
          const summary = panel
            .locator("details:not([open]) > summary")
            .first();
          if (await summary.isVisible()) await summary.click();
        }
        await notice.waitFor();
        assert.match(await panel.textContent(), /gpt-default/);
        assert.match(pending[0], /gpt-default/);
      }
      rec.ui = await panel.innerText();
      rec.apiCalls = apiCalls;
      rec.commands = fs
        .readFileSync(home + "/calls", "utf8")
        .trim()
        .split("\n");
      assert.equal(apiCalls, 1);
      if (mode === "login") {
        rec.fixtureStderr = "not logged in; run codex login";
        assert.match(rec.ui, /codex login/);
      }
      if (mode === "managed-login") {
        rec.fixtureStderr = "not logged in; run codex login";
        rec.loginExplained = /登录|codex login/i.test(rec.ui);
        assert.match(rec.ui, /流式会话提前结束|登录|codex login/i);
        assert.deepEqual(rec.commands, ["--version", "app-server"]);
        if (!rec.loginExplained)
          report.findings.push({
            mode,
            requirement: "08.08-R05",
            expected: "在会话中提示登录",
            observed: "标准错误已明确提示登录，界面仅报会话提前结束。",
            suggestsContinuing: rec.ui.includes("继续完成剩余页面"),
          });
      }
      if (mode === "rpc-login") {
        rec.fixtureRpcError = "401 not logged in; run codex login";
        assert.match(rec.ui, /codex login/);
        rec.loginExplained = /登录|codex login/i.test(rec.ui);
      }
      if (mode === "failed")
        assert.match(rec.ui, /model not available after dispatch/);
      if (["fallback", "fast-exit"].includes(mode)) {
        assert.match(rec.ui, /层级清晰/);
        rec.interrupted = rec.ui.includes("本轮中途停止");
        rec.eperm = rec.ui.includes("kill EPERM");
        if (rec.interrupted || rec.eperm)
          report.findings.push({
            mode,
            related: "08.23-R04",
            expected: "成功回包后不报中断",
            observed: rec.eperm ? "kill EPERM" : "本轮中途停止",
          });
      }
      if (["fallback", "failed", "fast-exit"].includes(mode)) {
        rec.inherited = "gpt-expired";
        rec.completeModelList = ["gpt-default"];
        rec.autoRetries =
          rec.commands.filter((c) => c.startsWith("turn/start")).length - 1;
        assert.equal(rec.autoRetries, 0);
        assert.ok(
          rec.commands.indexOf("model/list") > 0 &&
            rec.commands.indexOf("model/list") <
              rec.commands.indexOf("turn/start gpt-default"),
        );
        assert.ok(rec.commands.includes("turn/start gpt-default"));
        assert.equal(rec.commands.filter((c) => c === "app-server").length, 1);
        assert.ok(!rec.commands.includes("exec"));
      }
      await panel.screenshot({ path: D + "/" + mode + ".png" });
    } catch (e) {
      console.error(
        mode,
        await p
          .locator("body")
          .innerText()
          .then((x) => x.slice(-830)),
      );
      throw e;
    } finally {
      await p.close();
    }
  }
  console.log(
    JSON.stringify({
      cases: Object.keys(report.controlled).length,
      findings: report.findings,
    }),
  );
  fs.writeFileSync(D + "/receipt.json", JSON.stringify(report, null, 2) + "\n");
} finally {
  server?.close();
  server?.closeAllConnections();
  await browser.close();
  fs.rmSync(home, { recursive: true, force: true });
}

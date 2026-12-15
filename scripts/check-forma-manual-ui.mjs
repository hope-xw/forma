// Smoke test using the agent-scope harness protocol against an isolated local preview.
import { launchQaBrowser } from "./qa-browser.mjs";
import { mkdtemp, mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { preview } from "vite";

const out = resolve(
  process.env.QA_OUT || (await mkdtemp(join(tmpdir(), "forma-rv06-evidence-"))),
);
console.log("Evidence", out);
await mkdir(out, { recursive: true });
const isolated = await mkdtemp(join(tmpdir(), "forma-rv06-"));
process.env.FORMA_AGENT_CONFIG_DIR = join(isolated, "config");
process.env.FORMA_LIBRARY_DIRECTORY = join(isolated, "lib");
process.env.AGENT_PORT = "1";
let current;
const fixture = createServer(async (req, res) => {
  if (req.url === "/v1/models") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(
      JSON.stringify({
        object: "list",
        data: [
          {
            id: "deepseek-flash",
            object: "model",
            context_window: 128000,
            max_output_tokens: 8192,
            supported_parameters: ["tools", "reasoning"],
          },
        ],
      }),
    );
  }
  if (req.url !== "/v1/chat/completions" || !current) {
    res.writeHead(404);
    return res.end();
  }
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = JSON.parse(raw);
  current.calls++;
  const feedback = body.messages
    ?.filter((m) => m.role === "tool")
    .at(-1)?.content;
  if (feedback) current.feedback = String(feedback).slice(0, 220);
  const delta = (data, reason = null) =>
    res.write(
      "data: " +
        JSON.stringify({
          choices: [{ index: 0, delta: data, finish_reason: reason }],
        }) +
        "\n\n",
    );
  res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8" });
  if (
    !current.injected &&
    body.tools?.some((t) => t.function.name === "mutate_nodes")
  ) {
    current.injected = true;
    const args = {
      summary: "调整标题",
      edits: [
        { op: "update", id: current.target, patch: { text: current.text } },
      ],
    };
    delta({
      tool_calls: [
        {
          index: 0,
          id: "call_" + current.turn,
          type: "function",
          function: { name: "mutate_nodes", arguments: JSON.stringify(args) },
        },
      ],
    });
    delta({}, "tool_calls");
  } else {
    delta({ content: "本轮测试结束。" });
    delta({}, "stop");
  }
  res.end("data: [DONE]\n\n");
});
const viewport = { width: 1460, height: 960 };
const result = {
  id: "RV-06",
  version: JSON.parse(await readFile("package.json", "utf8")).version,
  viewport,
  blockedExternal: 0,
  cases: [],
};
let app, browser;
try {
  await new Promise((r) => fixture.listen(0, "127.0.0.1", r));
  app = await preview({
    build: { outDir: process.env.FORMA_BUILD_DIR ?? "dist" },
    preview: { host: "127.0.0.1", port: 5278, strictPort: true },
    logLevel: "error",
  });
  const origin = "http://127.0.0.1:5278";
  browser = await launchQaBrowser("chromium");
  result.browser = browser.version();
  const context = await browser.newContext({
    viewport,
    serviceWorkers: "block",
  });
  for (const scenario of [
    "samePage",
    "turnOnB",
    "switchOnly",
    "directTarget",
  ]) {
    const p = await context.newPage();
    p.setDefaultTimeout(4800);
    const btn = (name, root = p) =>
      root
        .getByRole("button", { name, exact: true })
        .filter({ visible: true })
        .last();
    const canvas = (id) =>
      p.locator('.editor-canvas [data-node-id="' + id + '"]').first();
    const input = p.getByRole("textbox", { name: "设计需求", exact: true });
    const agent = async () => {
      if (!(await input.isVisible())) await btn("AI 设计助手").click();
      await input.waitFor();
    };
    const layers = async () => {
      if (!(await p.locator(".page-name").first().isVisible()))
        await btn("图层").click();
    };
    const read = async (archive) => {
      await p.getByLabel("文件菜单", { exact: true }).last().click();
      const [d] = await Promise.all([
        p.waitForEvent("download"),
        btn("保存本地副本 (.forma)").click(),
      ]);
      const bytes = await readFile(await d.path());
      if (archive) await writeFile(join(out, archive + ".forma"), bytes);
      const doc = JSON.parse(strFromU8(unzipSync(bytes)["document.json"]));
      assert.equal(doc.id, "qa-" + scenario);
      const nodes = [...doc.nodes, ...doc.pages.flatMap((p) => p.nodes || [])];
      return {
        revision: doc.revision,
        page: doc.activePage,
        A: nodes.find((n) => n.id === "at").text,
        B: nodes.find((n) => n.id === "bt").text,
      };
    };
    const entry = { scenario, turns: [] };
    result.cases.push(entry);
    const shot = (name) =>
      p.screenshot({ path: join(out, scenario + "-" + name + ".png") });
    const send = async (selection, target, text) => {
      await layers();
      await p
        .locator('[data-layer-id="' + selection + '"] .layer-main')
        .click();
      await agent();
      current = {
        turn: entry.turns.length + 1,
        target,
        text,
        calls: 0,
        injected: false,
      };
      entry.turns.push(current);
      await input.fill(
        "只把选区内的标题文字改成「" + text + "」，保留其他图层。",
      );
      const [req] = await Promise.all([
        p.waitForRequest((r) => r.url().endsWith("/api/agent/chat")),
        btn("生成设计").click(),
      ]);
      const body = req.postDataJSON();
      current.selection = body.selection;
      current.selectionCount = body.selectionCount;
      current.protectedEdits = body.protectedEdits ?? [];
      assert.equal(body.selection, selection);
      assert.equal(body.selectionCount, 1);
      await (await req.response()).finished();
      await btn("生成设计").waitFor({ timeout: 12000 });
      await p.waitForTimeout(430);
      current.saved = await read(
        scenario === "turnOnB" && text === "新提案" ? "turnOnB-after" : null,
      );
      console.log(scenario, JSON.stringify(current));
      assert.ok(current.injected);
      return current.saved;
    };
    const changePage = async (id) => {
      await layers();
      await btn("页面 " + id).click();
      await canvas(id.toLowerCase() + "t").waitFor();
    };
    try {
      await p.route("**/*", (r) => {
        if (new URL(r.request().url()).origin === origin) return r.continue();
        result.blockedExternal++;
        return r.abort();
      });
      await p.goto(origin + "/?editor=1");
      await p.locator(".editor-canvas").first().waitFor({ timeout: 15000 });
      const nodes = (id) => [
        {
          id,
          name: "画板 " + id.toUpperCase(),
          type: "frame",
          parentId: null,
          hidden: false,
          locked: false,
          text: "",
          style: {
            x: 0,
            y: 0,
            width: 410,
            height: 300,
            layout: "free",
            fill: "#eef1fa",
            color: "#222222",
            radius: 8,
            padding: 0,
            gap: 8,
            fontSize: 16,
          },
        },
        {
          id: id + "t",
          name: "标题",
          type: "text",
          parentId: id,
          hidden: false,
          locked: false,
          text: "初始标题",
          style: {
            x: 64,
            y: 80,
            width: 300,
            height: 56,
            layout: "free",
            fill: "#ffffff",
            color: "#222222",
            radius: 0,
            padding: 0,
            gap: 0,
            fontSize: 30,
          },
        },
      ];
      const doc = {
        schemaVersion: 1,
        id: "qa-" + scenario,
        name: "跨页修改检查",
        revision: 0,
        tokens: {},
        activePage: "A",
        pages: [
          { id: "A", name: "页面 A" },
          { id: "B", name: "页面 B", nodes: nodes("b") },
        ],
        nodes: nodes("a"),
      };
      await p.getByTestId("design-file-input").setInputFiles({
        name: "rv06.forma.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      });
      await canvas("at").waitFor();
      await p
        .getByTitle(/^已保存到(此浏览器|本机)$/)
        .waitFor({ state: "attached" });
      if (scenario === "samePage") {
        const status = await (
          await p.request.get(origin + "/api/agent/status")
        ).json();
        assert.equal(status.profiles.length, 0);
        await agent();
        await btn("配置模型供应商").click();
        const modal = p.getByRole("dialog", { name: "配置 AI 模型服务" });
        await btn("自定义兼容网关", modal).click();
        await modal
          .getByLabel("自定义 Base URL", { exact: true })
          .fill("http://127.0.0.1:" + fixture.address().port + "/v1");
        await modal.getByLabel("API Key", { exact: true }).fill("QA-only");
        await btn("连接并获取模型", modal).click();
        await modal.getByLabel("选用模型").selectOption("deepseek-flash");
        await btn("保存并启用", modal).click();
        await modal.waitFor({ state: "hidden" });
      }
      assert.equal((await send("a", "at", "自动生成")).A, "自动生成");
      await canvas("at").dblclick();
      await p.locator('[contenteditable="true"]:focus').first().waitFor();
      await p.keyboard.press("ControlOrMeta+a");
      await p.keyboard.insertText("手动改字");
      await p.keyboard.press("Escape");
      await p.waitForTimeout(320);
      entry.manual = await read();
      assert.equal(entry.manual.A, "手动改字");
      if (scenario === "turnOnB" || scenario === "switchOnly") {
        await changePage("B");
        if (scenario === "turnOnB")
          assert.equal((await send("b", "bt", "乙页改字")).B, "乙页改字");
        await changePage("A");
      }
      entry.before = await read(
        scenario === "turnOnB" ? "turnOnB-before" : null,
      );
      assert.equal(entry.before.A, "手动改字");
      await shot("before");
      entry.after = await send(
        scenario === "directTarget" ? "at" : "a",
        "at",
        "新提案",
      );
      await shot("after");
      if (
        (scenario === "turnOnB" || scenario === "directTarget") &&
        entry.after.A === "新提案"
      ) {
        await p.locator(".editor-canvas").first().focus();
        await p.keyboard.press("ControlOrMeta+z");
        await p.waitForTimeout(460);
        entry.undo = await read();
        await shot("undo");
        await p
          .getByTitle(/^已保存到(此浏览器|本机)$/)
          .waitFor({ state: "attached" });
        await p.reload();
        await canvas("at").waitFor({ timeout: 12000 });
        entry.reopen = await read();
        console.log("undo + reload", scenario, entry.undo, entry.reopen);
      }
      entry.expected = scenario === "directTarget" ? "新提案" : "手动改字";
      const explicit = scenario === "directTarget";
      entry.pass =
        entry.expected === entry.after.A &&
        entry.before.B === entry.after.B &&
        entry.after.revision === entry.before.revision + Number(explicit) &&
        (explicit
          ? entry.undo?.A === entry.before.A &&
            entry.reopen?.A === entry.before.A
          : current.feedback?.includes("已保留手动修改") === true);
    } catch (e) {
      console.error(
        await p
          .locator("body")
          .innerText()
          .then((x) => x.slice(-550)),
      );
      await shot("error");
      throw e;
    } finally {
      await p.close();
      await writeFile(
        join(out, "ui.json"),
        JSON.stringify(result, null, 2) + "\n",
      );
    }
  }
  if (!process.argv.includes("--record") && !result.cases.every((c) => c.pass))
    process.exitCode = 1;
} finally {
  await browser?.close();
  await app?.close();
  fixture.closeAllConnections();
  fixture.close();
  await rm(isolated, { recursive: true, force: true });
}

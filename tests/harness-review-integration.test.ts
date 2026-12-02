import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type RequestListener } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { AgentConfigStore } from "../server/agent-config-store";
import { resolveCritic } from "../server/agent-http";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { createNode } from "../src/domain/document";
import { createStarter } from "../src/domain/seed";
import { localAgentMiddleware } from "../vite.config";

async function listen(t: TestContext, handler: RequestListener) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const address = server.address();
  assert.ok(address && typeof address === "object");
  return { port: address.port, url: "http://127.0.0.1:" + address.port };
}
async function temp(t: TestContext) {
  const dir = await mkdtemp(path.join(tmpdir(), "forma-review-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test("critic uses only the active model profile and honors a user-selected model on that endpoint", async (t) => {
  const store = new AgentConfigStore({ configDir: await temp(t), env: {} });
  const addProfile = (
    providerId: string,
    selectedModel: string,
    apiKey: string,
    baseUrl: string,
    supportsVision: boolean,
  ) =>
    store.createProfile({
      providerId,
      providerName: providerId,
      selectedModel,
      apiKey,
      baseUrl,
      protocol: "openai-chat",
      models: [],
      capabilities: inferModelCapabilities(
        providerId,
        "openai-chat",
        selectedModel,
      ),
      capabilityOverrides: { supportsVision },
    });
  const cloud = addProfile(
    "openai",
    "gpt-4.1",
    "test-cloud",
    "https://cloud.invalid/v1",
    true,
  );
  addProfile(
    "custom",
    "local-text",
    "test-local",
    "http://127.0.0.1:4321/v1",
    false,
  );
  const selected = store.getResolvedProfile();
  assert.equal(resolveCritic(selected), null);
  assert.equal(resolveCritic(null, undefined, "gpt-4.1"), null);
  const explicit = resolveCritic(selected, undefined, "gpt-4.1");
  assert.equal(explicit?.baseUrl, selected?.baseUrl);
  assert.equal(explicit?.apiKey, "test-local");
  assert.equal(explicit?.model, "gpt-4.1");
  assert.equal(
    resolveCritic(store.getResolvedProfile(cloud.id))?.apiKey,
    "test-cloud",
  );
});

const codex = String.raw`#!/usr/bin/env node
const {text} = require("node:stream/consumers");
async function run(){
  if (process.argv.includes("--version")) { console.log("codex fixture"); return; }
  const prompt = await text(process.stdin);
  const endpoint = JSON.parse(process.argv.find(arg => arg.startsWith("mcp_servers.forma.url=")).split("=")[1]);
  async function call(name, args) {
    const res = await fetch(endpoint,{method:"POST",headers:{authorization:"Bearer " + process.env.FORMA_HARNESS_TOKEN,accept:"application/json, text/event-stream","content-type":"application/json","mcp-protocol-version":"2025-11-25"},body: JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}})});
    const text = await res.text();
    if (!res.ok) throw Error("MCP HTTP " + res.status);
    const result = JSON.parse(text.startsWith("{") ? text : text.split("\n").find(line => line.startsWith("data:")).slice(5));
    if (result.error || result.result.isError) throw Error(JSON.stringify(result));
    return JSON.parse(result.result.content[0].text);
  }
  const screen = {key:"details",title:"商品详情",width:390,height:844,role:"detail"};
  if (prompt.endsWith("unfinished")) {
    await call("set_design_plan",{summary:"购买流程",screens:[screen],flows:[]});
    const {artboardId} = await call("create_artboard",{name:"空白",width:390,height:844});
    await call("capture_screenshot",{artboardId});
  } else if (prompt.endsWith("finish existing")) {
    await call("finish_artboard", {artboardId:"review-board"});
  } else if (prompt.endsWith("variants")) {
    await call("propose_html_design",{reply:"请选择",artboards:["甲","乙","丙"].map(name=>({name,width:390,height:844,html:"<main><h1>"+name+"</h1></main>"}))});
  } else if (prompt.endsWith("scope")) {
    await call("propose_scope_plan",{reply:"请确认",summary:"设计范围",screens:[{refId:"a",name:"方案",width:390,height:844,role:"primary",summary:"主页面"}],reusedAssets:[],customModules:[]});
  } else if (prompt.endsWith("transaction")) {
    await call("propose_design_changes",{reply:"修改标题",mode:"edit",edits:[{op:"update",id:"review-board",patch:{name:"新标题"}}]});
  }
  console.log(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:"CLI 已结束"}}));
}
run().catch(error=>{console.error(error.message);process.exitCode=1});
`;

test("Vite chat and managed MCP share the same registry or the same shape-checked external service", async (t) => {
  let response = "{}";
  const seen: { url?: string; authorized: boolean }[] = [];
  const service = await listen(t, (req, res) => {
    seen.push({
      url: req.url,
      authorized: !!(
        req.headers.authorization || req.headers["x-forma-bridge-token"]
      ),
    });
    if (req.url === "/api/agent/sessions/context") {
      res
        .writeHead(400)
        .end(JSON.stringify({ error: "外部 Agent 会话已结束" }));
      return;
    }
    res.end(req.url === "/api/agent/providers" ? response : "external");
    if (response === "{}") response = '{"providers":[]}'; // A standalone service appears mid-turn.
  });
  const configDir = await temp(t);
  const middleware = localAgentMiddleware(service.port, {
    env: {
      MODEL_BASE_URL: "https://api.openai.com/v1",
      MODEL_ID: "gpt-4.1",
      MODEL_API_KEY: "test-active-cloud",
    },
    fetchImpl: async () => assert.fail("unexpected provider call"),
    configDir,
  });
  const vite = await listen(t, (req, res) =>
    middleware(req, res, () => res.writeHead(404).end()),
  );
  await writeFile(path.join(configDir, "codex"), codex, { mode: 0o700 });
  const original = process.env.PATH;
  process.env.PATH = configDir + path.delimiter + original;
  t.after(() => {
    if (original === undefined) delete process.env.PATH;
    else process.env.PATH = original;
  });
  const doc = createStarter();
  const board = createNode("frame");
  board.id = "review-board";
  const panel = createNode("rectangle", board.id);
  Object.assign(panel.style, { x: 0, y: 0, width: 300, height: 440 });
  doc.nodes = [board, panel];
  const chat = async (prompt: string) => {
    const res = await fetch(vite.url + "/api/agent/chat", {
      method: "POST",
      headers: {
        accept: "text/event-stream",
        "content-type": "application/json",
        origin: vite.url,
      },
      body: JSON.stringify({
        document: doc,
        selection: prompt === "transaction" ? board.id : null,
        prompt,
        allowNetworkMedia: false,
        explorationCount: 3,
        harnessMode: true,
        supportsClientBridge: true,
        engineMode: "managed-cli",
        managedCli: "codex",
      }),
    });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let output = "",
      pending = "",
      bridgeToken = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      output += value;
      const events = (pending + value).split("\n\n");
      pending = events.pop() ?? "";
      for (const event of events) {
        const data = event.split("\ndata: ")[1];
        if (!data) continue;
        if (event.startsWith("event: harness_init"))
          bridgeToken = JSON.parse(data).bridgeToken;
        if (event.startsWith("event: bridge_request")) {
          assert.equal(
            prompt,
            "unfinished",
            "managed CLI requested a cloud critic capture",
          );
          const { request } = JSON.parse(data);
          const submit = await fetch(
            vite.url + "/api/agent/harness/tool-result",
            {
              method: "POST",
              headers: {
                origin: vite.url,
                "content-type": "application/json",
                "x-forma-bridge-token": bridgeToken,
              },
              body: JSON.stringify({
                runId: request.runId,
                callId: request.callId,
                ok: true,
                data: {
                  artboardId: request.payload.artboardId,
                  name: "画板",
                  width: 1,
                  height: 1,
                  dataUrl: "data:image/png;base64,AQID",
                },
              }),
            },
          );
          assert.equal(submit.status, 200);
        }
      }
    }
    const line = output.split("event: result\ndata: ")[1]?.split("\n")[0];
    assert.ok(line, output);
    return { result: JSON.parse(line), output };
  };
  const incomplete = await chat("unfinished");
  assert.match(incomplete.output, /event: warning/);
  assert.equal(incomplete.result.stoppedReason, "step_budget");
  assert.match(incomplete.result.reply, /尚未完成.*商品详情.*空画板/);
  assert.match(incomplete.result.summary, /空画板/);
  assert.equal(incomplete.result.capabilities.supportsVision, true);
  response = "null";
  const finished = await chat("finish existing");
  assert.equal(finished.result.qaReports.l1[0].pass, true);
  assert.equal(finished.result.stoppedReason, "completed");
  assert.doesNotMatch(finished.output, /event: bridge_request/);
  response = "<html></html>";
  const variants = (await chat("variants")).result;
  assert.equal(variants.stoppedReason, "completed");
  assert.equal(variants.directApplied, false);
  assert.equal(variants.mode, "generate");
  assert.deepEqual(
    variants.htmlDraft.artboards.map((b: { name: string }) => b.name),
    ["甲", "乙", "丙"],
  );
  response = '{"providers":{}}';
  assert.equal((await chat("scope")).result.scopeProposal.summary, "设计范围");
  const tx = (await chat("transaction")).result.transaction;
  assert.equal(tx.operations[0].patch.name, "新标题");
  assert.ok(
    seen.length >= 4 &&
      seen.every((r) => r.url === "/api/agent/providers" && !r.authorized),
  );
  assert.equal(await (await fetch(vite.url + "/mcp")).text(), "external");
  response = '{"providers":[]}';
  for (const route of ["/api/agent/chat", "/mcp/harness"]) {
    const res = await fetch(vite.url + route, {
      method: "POST",
      headers: { authorization: "Bearer test-stub" },
    });
    assert.equal(await res.text(), "external");
  }
  assert.deepEqual(
    seen.filter((r) => r.authorized).map((r) => r.url),
    ["/api/agent/chat", "/mcp/harness"],
  );
});

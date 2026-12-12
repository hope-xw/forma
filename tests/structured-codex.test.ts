import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { structuredCodex } from "../server/structured-codex";
import { codexMessageProgress } from "../server/local-codex";
import { PageSectionPreviews } from "../src/agent/harness/section-preview";

const answer = {
  sections: [
    {
      name: "片段",
      css: "",
      html: "<section><h1>报名</h1><p>信息</p></section>",
    },
  ],
};
const schema = { type: "object", required: ["sections"] };
async function fixture(t: TestContext, mode: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "forma-schema-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const bin = path.join(dir, "codex");
  await writeFile(
    bin,
    "#!" +
      process.execPath +
      "\n" +
      `
  const mode=${JSON.stringify(mode)};
  if (process.argv[2]==="--version") {console.log(mode==="older"?"codex-cli 0.110.0":"codex-cli 0.171.0");process.exit()}
  const send=value=>console.log(JSON.stringify(value));
  const event=(method,extra)=>send({method,params:{threadId:"abc",turnId:"t",...extra}});
  const fs=require("node:fs");
  require("node:readline").createInterface({input:process.stdin}).on("line",line=>{
    const {id,method,params}=JSON.parse(line);
    if(!id)return;
    const response=result=>send({id,result});
    fs.appendFileSync("calls",line+"\\n");
    if(method==="initialize")response({});
    if(method==="mcpServerStatus/list")response({
      data:[{name:"local",runtimeStatus:!params.threadId||mode==="enabled"?"ready":"disabled",
        tools:mode==="tools"?{active:{}}:{}}],nextCursor:mode==="partial"?"more":null
    });
    if(method==="thread/start"){
      if(params.config.mcp_servers.local.enabled!==false)process.exit(2);
      response({thread:{id:"abc",ephemeral:true},modelProvider:"openai",approvalPolicy:"never",
        instructionSources:mode==="docs"?["private"]:[],cwd:params.cwd,sandbox:{type:"readOnly",networkAccess:mode==="network"}});
    }
    if(method==="model/list")response({data:[{model:"gpt-default",isDefault:true}]});
    if(method!=="turn/start")return;
    response({turn:{id:"t"}});
    const part=delta=>event("item/agentMessage/delta",{itemId:"m",delta});
    event("item/agentMessage/delta",{itemId:"m",threadId:"other",delta:"private"});
    event("item/reasoning/textDelta",{itemId:"m",delta:"private"});
    event("thread/tokenUsage/updated",{tokenUsage:{total:{inputTokens:81,outputTokens:29}}});
    const text=JSON.stringify(mode==="text"?{message:"完成绘制",edits:[{id:"private"}]}:${JSON.stringify(answer)});
    const i=mode==="text"?text.indexOf("绘"):text.indexOf("<p>");
    part(text.slice(0,i));
    if(mode==="incomplete")return process.exit(0);
    if(mode==="stall")return;
    if(mode==="quota") return event("error",{error:{message:"quota exceeded (internal)"},willRetry:false});
    setTimeout(()=>{
      part(text.slice(i));
      event("item/completed",{item:{type:"agentMessage",id:"m",phase:"final_answer",text}});
      event("turn/completed",{turn:{id:"t",status:"completed"}});
    },60);
  });
  `,
    { mode: 0o700 },
  );
  const log = () => readFile(path.join(dir, "calls"), "utf8");
  return { bin, dir, log };
}

test("a structured CLI returns incremental, scoped previews before the validated final object", async (t) => {
  const { bin, dir, log } = await fixture(t, "ok");
  const html: string[] = [];
  const page = new PageSectionPreviews("active", (e) => html.push(e.html));
  let previous = "";
  let usage;
  const result = await structuredCodex(
    bin,
    dir,
    schema,
    "assigned",
    new AbortController().signal,
    {
      onSnapshot(text) {
        assert.ok(text.startsWith(previous));
        page.receive(text.slice(previous.length));
        previous = text;
      },
      onUsage: (u) => {
        usage = u;
      },
    },
  );
  page.clear();
  assert.deepEqual(usage, { inputTokens: 81, outputTokens: 29 });
  assert.deepEqual(result, answer);
  assert.equal(previous, JSON.stringify(answer));
  assert.ok(html[0]?.includes("报名") && !html[0].includes("信息"));
  assert.ok(html.some((p) => p.includes("信息")));
  assert.equal(html.at(-1), "");
  const lines = (await log())
    .trim()
    .split("\n")
    .map((row) => JSON.parse(row));
  assert.equal(lines.filter((l) => l.method === "turn/start").length, 1);
  assert.deepEqual(lines.at(-1).params.outputSchema, schema);
  assert.equal(lines.at(-1).params.model, "gpt-default");
  assert.ok(!JSON.stringify(lines.slice(0, -1)).includes("assigned"));
});

test("selection chat exposes incremental public message text only", async (t) => {
  const { bin, dir } = await fixture(t, "text");
  const parts: string[] = [];
  await structuredCodex(
    bin,
    dir,
    schema,
    "assigned",
    new AbortController().signal,
    {
      onSnapshot: codexMessageProgress((text) => parts.push(text)),
    },
  );
  assert.deepEqual(parts, ["完成", "绘制"]);
});

test("no worker prompt without isolated, verified CLI capabilities", async (t) => {
  for (const mode of [
    "older",
    "enabled",
    "tools",
    "partial",
    "network",
    "docs",
  ]) {
    const { bin, dir, log } = await fixture(t, mode);
    assert.equal(
      await structuredCodex(
        bin,
        dir,
        schema,
        "assigned",
        new AbortController().signal,
        {},
      ),
      undefined,
    );
    if (mode !== "older")
      assert.doesNotMatch(await log(), /assigned|turn\/start/);
  }
});

test("interruption after dispatch never signals compatibility fallback or accepts a partial draft", async (t) => {
  for (const mode of ["incomplete", "stall", "quota"]) {
    const { bin, dir, log } = await fixture(t, mode);
    const controller = new AbortController();
    await assert.rejects(
      structuredCodex(bin, dir, schema, "assigned", controller.signal, {
        onSnapshot: () => {
          if (mode === "stall") controller.abort();
        },
      }),
      mode === "stall"
        ? /abort/i
        : mode === "quota"
          ? /使用额度/
          : /未返回完整/,
    );
    assert.equal((await log()).match(/turn\/start/g)?.length, 1);
  }
});

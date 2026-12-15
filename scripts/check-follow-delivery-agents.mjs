// Offline deterministic contract tests. No provider configuration or real models required.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
const out = "docs/evidence/2026-12-14/ui-audit/recheck/delivery";
const tmp = "tmp/ui-238/delivery",
  sample = tmp + "/tests-extra.test.ts";
for (const dir of [out, tmp]) mkdirSync(dir, { recursive: true });
const source = readFileSync("tests/agent-parallel-pages.test.ts", "utf8")
  .replaceAll('from "../', 'from "../../../')
  .replace(
    'mode: "click" | "duplicate"',
    'mode: "action" | "click" | "duplicate"',
  );
writeFileSync(
  sample,
  source +
    String.raw`
test("08.19-R04: dropping a confirmed page, changing a flow destination or leaving a blank cannot complete",async()=>{
 const f=await buttonCycle("click",[1,2,0]);
 const input=structuredClone(f.executor.planManager.plan!);
 for(const drop of [true,false]){
 const edited=structuredClone(input);
 if(drop){edited.screens.pop();edited.flows=[]}else edited.flows[0].to="s1";
 const r=await f.executor.executeTool({id:"adversarial",name:"set_design_plan",arguments:JSON.stringify({summary:"改动",screens:edited.screens.map(({key,title,width,height,role})=>({key,title,width,height,role})),flows:edited.flows})},0,f.controller.signal);
 assert.equal(r.ok,false);assert.match(String(r.error)+r.summary,/缩减/);
 assert.equal(f.executor.evaluateCompletionGate().allowStop,false)}
 await f.run();assert.equal(f.executor.evaluateCompletionGate().allowStop,true);
 const d=structuredClone(f.executor.workingDocument);const ids=f.pages().map(s=>s.artboardId!);
 const check=()=>f.executor.planManager.evaluateCompletionGate(d,ids,new Set());
 const original=d.nodes;d.nodes=original.filter(n=>n.parentId!==ids[1]);
 assert.equal(check().allowStop,false);assert.deepEqual(check().emptyArtboardIds,[ids[1]]);d.nodes=original;
 const src=d.nodes.find(n=>n.type==="button"&&!n.hidden)!;const action=src.interaction!.actions![0];const target=action.target;action.target=ids.find(id=>id!==target)!;
 assert.equal(check().allowStop,false);assert.ok(check().missingFlows.length);action.target=target;
 assert.equal(check().allowStop,true);
});
test("08.19-R05: a prewired button or branching plan leaves routing to the coordinator",async()=>{
 for(const mode of ["action","branch"]){
 const f=await buttonCycle(mode==="action"?"action":"click",[1,2,0]);
 if(mode==="action"){
 const execute=f.executor.executeTool.bind(f.executor);
 f.executor.executeTool=async(...params)=>{const r=await execute(...params);if(params[0].name==="finish_artboard"&&r.ok){
 const n=f.executor.workingDocument.nodes.find(n=>n.type==="button"&&!n.hidden)!;n.interaction={actions:[{kind:"back"}]};
 }return r}
 }
 if(mode==="branch")f.executor.planManager.plan!.flows.push({from:"s0",to:"s2",trigger:"click",sourceLabel:"其他"});
 const receipt=await f.run();assert.doesNotMatch(receipt!,/已按计划连接/);
 const buttons=f.executor.workingDocument.nodes.filter(n=>n.type==="button"&&!n.hidden);
 assert.equal(buttons.length,3);
 const actions=buttons.flatMap(n=>nodeInteractions(n).flatMap(x=>x.actions??[]));
 assert.deepEqual(actions,mode==="action"?[{kind:"back"}]:[]);assert.equal(f.executor.evaluateCompletionGate().allowStop,false)
 }
});
test("08.20-R04: pins, alternatives, unsupported bridge and inadequate allowance do not start workers",async()=>{
 for(const patch of [{pinContext:{nodeId:"card"}},{explorationCount:3},{supportsClientBridge:false},{}]){
 const f=await fixture({count:2,planOnly:true,cap:Object.keys(patch).length?4:2});Object.assign(f.ctx,patch);await f.run();assert.deepEqual(f.started,[])}
});
test("08.21-R04: retries, continuation, workers and coordinator share cap, non-generation services never consume slots",async()=>{
 const budget=new ModelRequestBudget(4),calls:string[]=[];
 const send=async (r:any)=>{calls.push(String(r));return new Response("{}")};
 const coordinator=budget.transport(send),worker=budget.transport(send,"worker");
 const post={method:"POST"};
 await coordinator("plan",post);await worker("draft",post);await worker("retry",post);
 assert.equal(budget.remaining,1);
 await send("visual");await send("image");assert.equal(budget.remaining,1);
 await coordinator("resume",post);assert.equal(budget.remaining,0);
 assert.throws(()=>coordinator("extra",post),/上限/);
 assert.deepEqual(calls,["plan","draft","retry","visual","image","resume"]);assert.equal(budget.used,4)
});
`,
);
const groups = [
  [
    "parallel",
    sample,
    "tests/agent-delivery-execution.test.ts",
    "tests/agent-confirmation.test.ts",
    "tests/agent-delivery-files.test.ts",
  ],
  [
    "quality",
    "tests/harness-v2-plan-critic.test.ts",
    "tests/typography-and-l1-qa.test.ts",
    "tests/agent-harness-ui-contracts.test.ts",
  ],
];
for (const [name, ...specs] of groups) {
  const args = [
    "--import",
    "tsx",
    "--test",
    "--test-reporter=spec",
    ...(name === "quality"
      ? [
          "--test-name-pattern=completion gate|empty-board|partial turns|exact interaction|updating a plan|declared primary|failed visual|disabled critic|overflow|clipp|hidden and empty|streamed writes|timeline keeps",
        ]
      : []),
    ...specs,
  ];
  const proc = spawnSync(process.execPath, args, {
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });
  const text = (proc.stdout + proc.stderr).replaceAll(process.cwd(), ".");
  writeFileSync(out + "/agent-" + name + ".log", text);
  console.log(name, proc.status, text.slice(-800));
  if (proc.status) process.exitCode = 1;
}
// Reuse the real SDK harness and the isolated screenshot bridge. Count image and
// critic activity on the same turn that exhausts the main-model allowance.
const original = readFileSync(
  "tests/harness-v2-plan-critic.test.ts",
  "utf8",
).replaceAll('"../', '"../../../');
const bridge = original.slice(
  original.indexOf(
    "const bridge: ClientBridgeDispatcher = {",
    original.indexOf("independent screenshot critic"),
  ),
  original.indexOf(
    "const { call, executor, events } = startExecutor({",
    original.indexOf("independent screenshot critic"),
  ),
);
const bill = tmp + "/budget.test.ts";
writeFileSync(
  bill,
  original +
    String.raw`
test("08.21-R04: SDK turn with five coordinator requests, one asset and one visual review keeps the completed board on exhaustion",async()=>{
 let captures=0,assets=0,review=0,step=0,board="";
 ` +
    bridge +
    String.raw`
 const result=await runHarnessDesignChat({
 document:emptyDoc(),selection:null,prompt:"新建首页、详情和支付三页",maxModelRequests:5,engineMode:"builtin"
 },{
 signal,providerName:"offline",adapterConfig:config,deterministicQa:l1,allowNetworkMedia:false,bridge,
 criticModelConfig:{...config,model:"isolated-vlm",protocol:"openai-chat"},
 assetResolver:async slot=>{assets++;return {kind:"placeholder",subject:slot.subject,placeholder:true}},
 fetchImpl:async (_url,init)=>{
 const body=bodyOf(init);
 if(JSON.parse(String(init?.body)).model==="isolated-vlm"){review++;return completion(JSON.stringify(critique(9)))}
 const act=(name:string,args:unknown)=>sse([toolPacket(name,args,"t"+step)],"tool_calls");
 switch(++step){
 case 1:return act("set_design_plan",plan);
 case 2:return act("create_artboard",{refId:plan.screens[0].key,name:plan.screens[0].title,...dimensions});
 case 3:board=JSON.parse(String(body.messages.at(-1)!.content)).artboardId;return act("append_html_section",{artboardId:board,sectionName:"商品",html:"<section>车厘子商品</section>"});
 case 4:return act("resolve_visual_asset",{slotRole:"product_photo",subject:"红色车厘子"});
 case 5:return act("finish_artboard",{artboardId:board});
 default:throw Error("extra request");
 }
 }
 });
 console.log({step,assets,review,captures,used:result.modelRequests,reason:result.stoppedReason,retained:result.createdRootIds?.includes(board)});
 assert.equal(step,5);assert.equal(assets,1);assert.equal(review,1);assert.equal(captures,1);assert.equal(result.modelRequests,5);assert.equal(result.stoppedReason,"request_limit");assert.ok(result.createdRootIds?.includes(board));assert.equal(result.directApplied,true);
});
`,
);
const count = spawnSync(
  process.execPath,
  [
    "--import",
    "tsx",
    "--test",
    "--test-reporter=spec",
    "--test-name-pattern=08.21-R04",
    bill,
  ],
  { encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } },
);
const report = (count.stdout + count.stderr).replaceAll(process.cwd(), ".");
writeFileSync(out + "/agent-budget.log", report);
console.log(report.slice(-800));
if (count.status) process.exitCode = 1;

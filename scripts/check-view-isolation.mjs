// Exercise the actual React lifecycle in a blank, offline browser. The bundle
// contains no editor bootstrap, local service, configuration or network mocks.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { launchQaBrowser } from "./qa-browser.mjs";

const engine = process.env.BROWSER_ENGINE || "chromium";
const { outputFiles, metafile } = await build({
  stdin: {
    loader: "tsx",
    resolveDir: process.cwd(),
    contents: `
    import {StrictMode,act} from "react";
    import {createRoot} from "react-dom/client";
    import {PrototypePlayer} from "./src/runtime/PrototypePlayer";
    import {RuntimeHostContext,useRuntimeRoute} from "./src/runtime/runtime-host";
    import {useCanvasScopeReady} from "./src/editor/agent/useCanvasScopeReady";
    import {ExternalAgentSession} from "./src/editor/ExternalAgentSession";
    import {EditorPortsContext} from "./src/editor/useEditorPort";
    import {CommandPalette} from "./src/editor/ActionMenu";
    globalThis.IS_REACT_ACT_ENVIRONMENT=true;
    async function exerciseCommandFocus(){
      const mounts=[document.createElement("div"),document.createElement("div")];
      document.body.append(...mounts);
      const roots=mounts.map(node=>createRoot(node));
      const options={get:()=>null};
      const editor={actionEligibility:{doc:{id:"one",tokens:{},nodes:[]},selection:[]}};
      for(const [i,root] of roots.entries()){
        await act(async()=>root.render(<EditorPortsContext.Provider value={{preferences:options}}>
          <CommandPalette editor={editor} close={()=>{}}/>
        </EditorPortsContext.Provider>));
        const list=mounts[i].querySelector('[role="listbox"]');
        list.style.cssText="overflow:auto;height:50px;width:280px";
        for(const item of list.querySelectorAll('[role="option"]'))item.style.display="block";
        if(i===0)mounts[i].hidden=true;
      }
      const input=mounts[1].querySelector("input");
      await act(async()=>input.dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowUp",bubbles:true,cancelable:true})));
      const list=mounts[1].querySelector('[role="listbox"]');
      const selected=list.querySelector('[aria-selected="true"]');
      const result={
        scrolled:list.scrollTop>0,
        selected:input.getAttribute("aria-activedescendant")===selected.id,
        visible:selected.getBoundingClientRect().bottom<=list.getBoundingClientRect().bottom+1,
      };
      await act(async()=>{for(const root of roots)root.unmount()});
      return result;
    }
    async function exerciseHosts(){
      const mounts=[document.createElement("div"),document.createElement("div")];
      document.body.append(...mounts);
      const [left,right]=mounts.map(node=>createRoot(node));
      const calls=[];
      let finish;
      const ports=name=>({bridge:{
        connect({document}){
          calls.push([name,"connect",document.id]);
          if(name==="left")return new Promise(resolve=>{finish=resolve});
          throw Error("Right unavailable");
        },
        async close(session){calls.push([name,"close",session.key])}
      }});
      const panel=(host,id)=><StrictMode>
        <EditorPortsContext.Provider value={host}>
          <ExternalAgentSession document={{id,revision:1,tokens:{},nodes:[]}}
            selection={null} receive={()=>{throw Error("Unexpected proposal")}}/>
        </EditorPortsContext.Provider>
      </StrictMode>;
      await act(async()=>{
        left.render(panel(ports("left"),"a"));
        right.render(panel(ports("right"),"b"));
      });
      const button=node=>node.querySelector('[aria-label="连接外部 Agent"]');
      await act(async()=>button(mounts[0]).click());
      await act(async()=>button(mounts[1]).click());
      const pending=mounts.map(node=>button(node).disabled);
      const errors=mounts.map(node=>node.querySelector('[role=alert]')?.textContent??null);
      await act(async()=>left.unmount());
      await act(async()=>finish({key:"left-session",editor:"offline"}));
      const otherAvailable=!button(mounts[1]).disabled;
      await act(async()=>right.unmount());
      return {calls,pending,errors,otherAvailable};
    }
    const screen={
      type:"frame",id:"board",name:"Board",text:"",style:{width:390,height:844},
      children:[{type:"rectangle",id:"cta",name:"CTA",text:"",style:{width:40,height:40},children:[]}]
    };
    const program={flows:[],variables:{},cssNames:{},rules:{
      cta:{requiresOnline:true,actions:[{kind:"openLink",url:"https://example.invalid/allowed"}],
           otherwise:[{kind:"openLink",url:"https://example.invalid/offline"}]}
    }};
    globalThis.exercise=async()=>{
      const mounts=[document.createElement("div"),document.createElement("div")];
      document.body.append(...mounts);
      const [first,second]=mounts.map(node=>createRoot(node));
      const live=new Set(),opens=[],notifications=[],screens=[],routes=[];
      let online=false,route="screen=first",notifyA,notifyB;
      const fakeHost={
        subscribeRoute(cb){live.add(cb);return ()=>live.delete(cb)},
        route:()=>route, online:()=>online, reducedMotion:()=>true,
        openLink:url=>opens.push(url), watchFonts:()=>()=>{}
      };
      function Route(){
        const current=useRuntimeRoute();
        return <output>{current}</output>;
      }
      function Owner({file,doc,active,assign}){
        const notify=useCanvasScopeReady(file,doc,active,()=>notifications.push(file+"-"+doc));
        assign(notify);
        return null;
      }
      const render=(show,active=true,doc="one")=>act(async()=>{
        first.render(<StrictMode><RuntimeHostContext.Provider value={fakeHost}>
          <Route/>
          <Owner file="A" doc={doc} active={active} assign={fn=>notifyA=fn}/>
          <PrototypePlayer nodes={show?[screen]:[]} program={program} start="board"/>
        </RuntimeHostContext.Provider></StrictMode>);
      });
      const currentScreen=()=>mounts[0].querySelector("[data-active-screen]")?.dataset.screen??null;
      const currentRoute=()=>mounts[0].querySelector("output")?.textContent;
      await act(async()=>second.render(<StrictMode><Owner file="B" doc="one" active assign={fn=>notifyB=fn}/></StrictMode>));
      await render(false);
      screens.push(currentScreen());routes.push(currentRoute());
      const pending=notifyA;
      pending();
      await render(true,false);
      screens.push(currentScreen());
      pending();
      notifyB();
      const click=()=>act(async()=>mounts[0].querySelector('[data-design-id="cta"]').click());
      await click();
      online=true;
      await click();
      await act(async()=>{route="screen=second";for(const cb of [...live])cb()});
      routes.push(currentRoute());
      await render(false,true,"replacement");
      screens.push(currentScreen());
      pending();
      notifyA();
      await render(true,true,"replacement");
      screens.push(currentScreen());
      const during=live.size;
      const late=notifyA;
      await act(async()=>{first.unmount();second.unmount()});
      late();notifyB();
      return {screens,routes,opens,notifications,during,after:live.size,hosts:await exerciseHosts(),commands:await exerciseCommandFocus()};
    };`,
  },
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"development"' },
  bundle: true,
  platform: "browser",
  write: false,
  metafile: true,
});
const forbidden = Object.keys(metafile.inputs).filter((file) =>
  /^(?:src\/(?:infrastructure\/|main\.)|server\/|electron\/)/.test(file),
);
assert.deepEqual(forbidden, []);
const browser = await launchQaBrowser(engine);
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1000, height: 640 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("request", (request) => errors.push(request.url()));
  await page.addScriptTag({ content: outputFiles[0].text });
  const result = await page.evaluate(() => globalThis.exercise());
  assert.deepEqual(errors, []);
  assert.deepEqual(result, {
    screens: [null, "board", null, "board"],
    routes: ["screen=first", "screen=second"],
    opens: [
      "https://example.invalid/offline",
      "https://example.invalid/allowed",
    ],
    notifications: ["A-one", "B-one", "A-replacement"],
    during: 1,
    after: 0,
    commands: { scrolled: true, selected: true, visible: true },
    hosts: {
      calls: [
        ["left", "connect", "a"],
        ["right", "connect", "b"],
        ["left", "close", "left-session"],
      ],
      pending: [true, false],
      errors: [null, "Right unavailable"],
      otherAvailable: true,
    },
  });
  console.log(
    JSON.stringify({
      engine,
      version: browser.version(),
      forbidden,
      errors,
      ...result,
    }),
  );
} finally {
  await browser.close();
}

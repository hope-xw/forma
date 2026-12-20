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
    globalThis.IS_REACT_ACT_ENVIRONMENT=true;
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
      return {screens,routes,opens,notifications,during,after:live.size};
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

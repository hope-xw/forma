// Reuse the project's release checks with isolated destinations and explicit reverse frames.
import { mkdir, writeFile, readFile, copyFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
const dir = "docs/evidence/2026-12-14/ui-audit/recheck/delivery";
const tmp = path.resolve("tmp/ui-238/delivery");
await mkdir(tmp, { recursive: true });
await mkdir(dir, { recursive: true });
const env = { ...process.env, TMPDIR: tmp };
const which = process.argv[2];
const source = async (name) =>
  (await readFile("scripts/" + name + ".mjs", "utf8"))
    .replaceAll('from "./', 'from "../../../scripts/')
    .replaceAll('from "../src/', 'from "../../../src/');
const execute = (file, env) =>
  execFileSync(process.execPath, ["--import", "tsx", file], {
    env,
    stdio: "inherit",
  });
if (which === "mobile") {
  const file = tmp + "/mobile.mjs";
  await writeFile(
    file,
    (await source("check-mobile-pilot")).replace(
      "output/playwright/mobile-pilot",
      "tmp/ui-238/delivery/mobile",
    ),
  );
  execute(file, env);
  for (const f of ["editor", "emulation", "projects"])
    await copyFile(
      tmp + "/mobile/" + f + ".json",
      dir + "/mobile-" + f + ".json",
    );
} else if (which === "motion") {
  const file = tmp + "/motion.mjs";
  const probe = (await source("check-figma-motion"))
    .replaceAll("../../../scripts/src/", "./src/")
    .replace("output/playwright/design-import", dir)
    .replace(
      "samples.push({ id, to, first, frames });",
      `
 const reverseState=await el.evaluate(n=>n.dataset.formaVariant);
 await el.click();
 const back=await el.evaluate(async el=>{
   const events=[];
   for(let i=0;i<80;i++){
    const animations=el.getAnimations({subtree:true});
    events.push({state:el.dataset.formaVariant,fill:getComputedStyle(el).backgroundColor,active:animations.length,duration:animations[0]?.effect.getTiming().duration});
    if(!animations.length)break;
    await new Promise(resolve=>requestAnimationFrame(resolve));
   } return events;
 });
 samples.push({id,to,first,frames,reverseState,back});`,
    );
  await writeFile(file, probe);
  for (const engine of process.argv.slice(3).length
    ? process.argv.slice(3)
    : ["chromium", "webkit", "firefox"]) {
    execute(file, { ...env, BROWSER_ENGINE: engine });
    const report = JSON.parse(
      await readFile(dir + "/" + engine + "/motion.json", "utf8"),
    );
    console.log(
      engine,
      report.samples.map((s) => [
        s.first.state,
        s.to,
        s.back.at(-1).state,
        s.back.length,
      ]),
    );
  }
} else if (which === "external") {
  const probe = await readFile(
    "docs/evidence/2026-12-12/delivery-reliability/probes/probe-agent-mode.mjs",
    "utf8",
  );
  const out = execFileSync(
    process.execPath,
    ["--import", "tsx", "--input-type=module"],
    {
      input: probe
        .replace(
          "const doc = parseDocument(d),",
          `
 const src="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+Xw9WAAAAAElFTkSuQmCC";
 const id="img-"+createHash("sha256").update(Buffer.from(src,"base64")).digest("hex");
 d.images={[id]:{width:1,height:1,data:"data:image/png;base64,"+src,name:"asset.png"}};
 const image=createNode("rectangle", b.id);
 image.image={assetId:id,fit:"fill",x:50,y:50,zoom:1};
 d.nodes.push(image);
 const doc = parseDocument(d),`,
        )
        .replace(
          "const actual = await board.evaluate(",
          `
 assert.equal(delivery.writeback,false);
 assert.ok(!("forma-project.json" in files));
 const el=board.locator('[data-design-id="'+ image.id +'"]');
 await el.waitFor();const png=await el.evaluate(async n=>{const target=[n,...n.querySelectorAll("*")].find(e=>e.tagName==="IMG"||getComputedStyle(e).backgroundImage.includes("data:image"));
 if(!target)return "absent"; const img=new Image();img.src=target.src||getComputedStyle(target).backgroundImage.split('"')[1];await img.decode();return img.naturalWidth;});
 assert.equal(png,1);
 const actual = await board.evaluate(`,
        )
        .replace("delivery, actual, errors", "delivery, actual, png, errors")
        .replace("/private/tmp/forma-agent-mode-font-", tmp + "/font-"),
      env,
    },
  );
  await writeFile(dir + "/agent-font.json", out);
  const more = execFileSync(
    process.execPath,
    ["scripts/check-agent-projects.mjs"],
    { env },
  );
  await writeFile(dir + "/agent-projects.json", more);
} else throw Error("Use mobile, motion or external");

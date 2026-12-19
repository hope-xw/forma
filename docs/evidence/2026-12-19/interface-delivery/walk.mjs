import { observeUiIcons } from "../../../../scripts/observe-ui-icons.mjs";
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL("./", import.meta.url)),
  items = JSON.parse(fs.readFileSync(dir + "rows.json")),
  doc = JSON.parse(fs.readFileSync(dir + "../inspector/inspector.forma.json"));
const b = await launchQaBrowser("chromium");
const p = await b.newPage({
  viewport: { width: 1440, height: 830 },
  colorScheme: "light",
});
const saveIcons = await observeUiIcons(p.context(), "walk");
p.setDefaultTimeout(5500);
const R = p.locator(".app:visible .right-panel");
const btn = (name, root = p) =>
  root.getByRole("button", { name, exact: true }).first();
const row = (id) =>
  p.locator('[data-layer-id="' + id + '"] .layer-main').first();
const wait = (ms) => p.waitForTimeout(ms || 80);
async function reveal(id) {
  if (await row(id).count()) return;
  let par = doc.nodes.find((x) => x.id === id).parentId;
  await reveal(par);
  await p
    .locator('[data-layer-id="' + par + '"] .tree-toggle')
    .first()
    .click();
}
const mult = {
  mixed: ["rectangle", "text"],
  "multi-instance": ["instance-normal", "instance-hover"],
  "multi-master": ["master-normal", "master-hover"],
  "multi-shape": ["rectangle", "ellipse", "polygon"],
  empty: [],
};
let out = [],
  problems = [];
const controls = async (root) =>
  root.evaluate((el) =>
    Array.from(
      el.querySelectorAll(
        "button,summary,select,input,textarea,[role=slider],[role=button],[role=radio]",
      ),
    )
      .filter(
        (x) =>
          x.getBoundingClientRect().width &&
          x.getBoundingClientRect().height &&
          x.getClientRects().length,
      )
      .map((x) => ({
        n:
          x.getAttribute("aria-label") ||
          x.dataset.tip ||
          x.title ||
          x.getAttribute("placeholder") ||
          x.innerText?.trim()?.slice(0, 27) ||
          x.closest("label")?.innerText?.trim()?.slice(0, 25) ||
          x.className,
        type:
          x.tagName.toLowerCase() + (x.tagName === "INPUT" ? "." + x.type : ""),
        disabled: x.matches(":disabled,[aria-disabled=true]"),
      })),
  );
try {
  await p.goto(
    new URL("/?editor=1", process.env.FORMA_URL || "http://127.0.0.1:5327/")
      .href,
  );
  await p
    .locator('[data-testid="design-file-input"]')
    .setInputFiles(dir + "../inspector/inspector.forma.json");
  await row("frame").waitFor();
  for (let [id, label] of items) {
    let rec = { id, label, expanded: [], errors: [] };
    try {
      let targets = mult[id] || [id];
      for (let [j, target] of targets.entries()) {
        await reveal(target);
        await row(target).click({ modifiers: j ? ["ControlOrMeta"] : [] });
      }
      await wait();
      let active = await p
        .locator(".layer-row.active")
        .evaluateAll((els) => els.map((e) => e.dataset.layerId).sort());
      if (active.join() != targets.sort().join())
        throw Error("选区 " + active.join());
      for (let d of await R.locator("details > summary").all()) {
        if (
          (await d.isVisible()) &&
          !(await d.evaluate((el) => el.parentNode.open))
        ) {
          let n = (await d.innerText()).slice(0, 16);
          await d.click();
          await wait(50);
          if (await d.evaluate((el) => el.parentNode.open))
            rec.expanded.push(n);
          else rec.errors.push(n + " 未展开");
        }
      }
      await wait();
      rec.design = await controls(R);
      if (id === "empty") {
        await btn("隐藏页面背景", R).click();
        await btn("显示页面背景", R).click();
        rec.action = "隐藏、恢复页面背景";
      } else if (id === "locked") {
        await btn("切换图层锁定", R).click();
        let unlocked = await R.getByLabel("不透明度", { exact: true })
          .first()
          .isEnabled();
        await btn("切换图层锁定", R).click();
        rec.action = "解锁后不透明度可编辑 " + unlocked + "，已重新锁定";
      } else {
        let n = id === "slice" ? "宽度" : "不透明度",
          x = R.getByLabel(n, { exact: true }).first();
        if (await x.isDisabled()) {
          n = "名称";
          x = R.getByLabel(n, { exact: true }).first();
        }
        if (await x.isDisabled()) {
          await btn("切换图层可见性", R).click();
          await btn("撤销").click();
          rec.action = "切换可见性再撤销";
        } else {
          let v = await x.inputValue(),
            val = n === "宽度" ? "224" : n === "名称" ? "副本" : "77.5";
          await x.fill(val);
          await x.press("Enter");
          await wait();
          let committed = await x.inputValue();
          if (committed === val) {
            await btn("撤销").click();
            await wait();
          } else rec.errors.push(n + " 提交后回读 " + committed);
          let restored = await x.inputValue();
          rec.action = n + " " + v + " → " + committed + " → 撤销 " + restored;
          if (restored !== v) rec.errors.push("撤销回读不一致");
        }
      }
      await btn("原型", R).click();
      await wait();
      rec.prototype = await controls(R);
      await btn("设计", R).click();
      await wait(45);
    } catch (e) {
      rec.errors.push(e.message.split("\n")[0]);
      console.log(id, e.message.slice(0, 200));
      if (await btn("设计", R).isVisible()) await btn("设计", R).click();
    }
    console.log(id, rec.action, rec.errors.join(";"));
    out.push(rec);
    fs.writeFileSync(dir + "walk.json", JSON.stringify(out, null, 1));
  }
} finally {
  await b.close();
  saveIcons();
}

import { observeUiIcons } from "../../../../scripts/observe-ui-icons.mjs";
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL("./", import.meta.url));
const doc = JSON.parse(
  fs.readFileSync(dir + "../inspector/inspector.forma.json"),
);
const records = JSON.parse(fs.readFileSync(dir + "walk.json"));
const base = new URL(
  "/?editor=1",
  process.env.FORMA_URL || "http://127.0.0.1:5327/",
).href;
const mult = {
  mixed: ["rectangle", "text"],
  "multi-instance": ["instance-normal", "instance-hover"],
  "multi-master": ["master-normal", "master-hover"],
  "multi-shape": ["rectangle", "ellipse", "polygon"],
  empty: [],
};
const b = await launchQaBrowser("chromium");
const key = (t, c) => t + "|" + c.type + "|" + c.n;
const queue = new Map();
for (const s of records)
  for (let tab of ["design", "prototype"])
    for (const c of s[tab])
      if (!c.disabled && !queue.has(key(tab, c)))
        queue.set(key(tab, c), { tab, id: s.id, ...c });
let path = dir + "exercise.json";
let done =
    !process.argv.includes("--fresh") && fs.existsSync(path)
      ? JSON.parse(fs.readFileSync(path))
      : [],
  jobs = [...queue.values()].filter(
    (c) =>
      !done.find(
        (a) => a.id === c.id && key(a.tab, a) === key(c.tab, c) && !a.error,
      ),
  );
done = done.filter((a) => !a.error);
console.log("total", queue.size, "left", jobs.length);
const save = () => fs.writeFileSync(path, JSON.stringify(done, null, 1));
async function run(_, index) {
  const ctx = await b.newContext({
    viewport: { width: 1440, height: 1100 },
    colorScheme: "light",
    acceptDownloads: true,
  });
  const saveIcons = await observeUiIcons(ctx, "exercise-" + index);
  await ctx.route("**/*", (r) => {
    let u = new URL(r.request().url());
    return (u.hostname === "127.0.0.1" && !u.pathname.startsWith("/api/")) ||
      ["data:", "blob:"].includes(u.protocol)
      ? r.continue()
      : r.abort();
  });
  while (jobs.length) {
    let j = jobs.shift();
    const p = await ctx.newPage();
    p.setDefaultTimeout(4000);
    let events = [];
    p.on("download", (d) => events.push("下载 " + d.suggestedFilename()));
    p.on("filechooser", (chooser) => events.push("文件选择"));
    p.on("dialog", async (d) => {
      events.push(d.message().slice(0, 50));
      await d.dismiss();
    });
    p.on("pageerror", (e) => events.push("页面错误 " + e.message.slice(0, 55)));
    const R = p.locator(".app:visible .right-panel"),
      row = (id) =>
        p.locator('[data-layer-id="' + id + '"] .layer-main').first();
    async function reveal(id) {
      if (await row(id).count()) return;
      let par = doc.nodes.find((x) => x.id === id).parentId;
      await reveal(par);
      await p
        .locator('[data-layer-id="' + par + '"] .tree-toggle')
        .first()
        .click();
    }
    try {
      await p.goto(base);
      await p
        .locator('[data-testid="design-file-input"]')
        .setInputFiles(dir + "../inspector/inspector.forma.json");
      await row("frame").waitFor();
      for (let [i, id] of (mult[j.id] || [j.id]).entries()) {
        await reveal(id);
        await row(id).click({ modifiers: i ? ["ControlOrMeta"] : [] });
      }
      if (j.tab === "prototype")
        await R.getByRole("button", { name: "原型", exact: true }).click();
      else
        for (let d of await R.locator("details>summary").all()) {
          if (
            (await d.isVisible()) &&
            !(await d.evaluate((el) => el.parentNode.open))
          )
            await d.click();
        }
      await p.waitForTimeout(80);
      const handle = await R.evaluateHandle(
        (el, j) =>
          Array.from(
            el.querySelectorAll(
              "button,summary,select,input,textarea,[role=slider],[role=button],[role=radio]",
            ),
          ).find(
            (x) =>
              !x.matches(":disabled,[aria-disabled=true]") &&
              x.getBoundingClientRect().width &&
              x.getBoundingClientRect().height &&
              x.tagName.toLowerCase() +
                (x.tagName === "INPUT" ? "." + x.type : "") ===
                j.type &&
              (x.getAttribute("aria-label") ||
                x.dataset.tip ||
                x.title ||
                x.getAttribute("placeholder") ||
                x.innerText?.trim()?.slice(0, 27) ||
                x.closest("label")?.innerText?.trim()?.slice(0, 25) ||
                x.className) === j.n,
          ) || null,
        j,
      );
      let t = handle.asElement();
      if (!t) throw Error("未找到同标签的可用控件");
      const read = async () =>
        t
          .evaluate((x) =>
            !x.isConnected
              ? "已离开该控件"
              : x.type === "checkbox"
                ? String(x.checked)
                : x.tagName === "SUMMARY"
                  ? String(x.parentElement.open)
                  : x.value ||
                    x.getAttribute("aria-pressed") ||
                    x.getAttribute("aria-expanded") ||
                    x.getAttribute("data-tip") ||
                    x.getAttribute("aria-label") ||
                    x.innerText?.trim()?.slice(0, 65) ||
                    "",
          )
          .catch(() => "(界面变化)");
      j.before = await read();
      if (j.type === "select") {
        let ops = await t.evaluate((x) =>
          [...x.options]
            .filter((v) => !v.disabled && v.value !== "mixed" && v.value !== "")
            .map((v) => ({ value: v.value, text: v.textContent })),
        );
        const alt = ops.find((o) => o.value !== j.before);
        if (alt) {
          j.action = "选择 " + alt.text;
          await t.selectOption(alt.value);
        } else {
          j.action = "检查可选值，聚焦后用方向键";
          await t.focus();
          await t.press("ArrowDown");
          await t.press("Escape");
          j.only = ops.map((x) => x.text);
        }
      } else if (["input.text", "input.number", "textarea"].includes(j.type)) {
        const v = /HEX/.test(j.n)
          ? "3476D1"
          : /名称|后缀|文本内容|文案|当前值|输入|特性|字体轴|变体|流程起点|选项|重命名/.test(
                j.n,
              )
            ? "测试项"
            : /字体/.test(j.n)
              ? "Arial"
              : /行数|列数|边数|角数/.test(j.n)
                ? "5"
                : /虚线/.test(j.n)
                  ? "4 3"
                  : j.before === "24"
                    ? "25"
                    : "24";
        await t.fill(v);
        j.action = "输入 " + v + " 后提交";
        await t.press(j.type === "textarea" ? "ControlOrMeta+Enter" : "Enter");
      } else if (j.type === "input.range") {
        j.action = "点击轨道，再按右键";
        await t.click();
        await t.press("ArrowRight");
      } else {
        j.action = j.type === "summary" ? "点折叠标题" : "点击";
        await t.scrollIntoViewIfNeeded();
        await t.hover();
        await t.click();
      }
      await p.waitForTimeout(145);
      j.after = await read();
      j.dialogs = await p
        .locator("[role=dialog]:visible,[role=alertdialog]:visible")
        .evaluateAll((ds) =>
          ds.map(
            (d) =>
              d.ariaLabel ||
              d.getAttribute("aria-label") ||
              d.innerText.slice(0, 35),
          ),
        );
    } catch (e) {
      j.error = e.message.split("\n")[0].slice(0, 95);
      console.log("MISS", j.id, j.n, j.error);
    } finally {
      j.events = events;
      done.push(j);
      save();
      if (done.length % 35 === 0) console.log("done", done.length);
      await p.close().catch(() => {});
    }
  }
  await ctx.close();
  saveIcons();
}
try {
  await Promise.all(Array.from({ length: Number(process.env.JOBS || 5) }, run));
} finally {
  await b.close();
}

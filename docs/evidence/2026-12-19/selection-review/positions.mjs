// Run from the project root against an isolated Forma preview. Never open a user's working file.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
const dir = fileURLToPath(new URL("./", import.meta.url));
const fixture = dir + "../inspector/inspector.forma.json";
const doc = JSON.parse(fs.readFileSync(fixture));
const order = JSON.parse(
  fs.readFileSync(dir + "../interface-delivery/rows.json"),
);
const keysOnly = process.env.KEYS_ONLY === "1";
const out =
  process.env.OUT || (keysOnly ? "output/position-keys" : "output/positions");
const url = new URL(
  "?editor=1",
  process.env.FORMA_URL || "http://127.0.0.1:5173",
);
if (!["localhost", "127.0.0.1"].includes(url.hostname))
  throw Error("Use an isolated local preview");
const repeat = process.env.REPEAT && new RegExp(process.env.REPEAT);
fs.mkdirSync(out, { recursive: true });
const multi = {
  empty: [],
  mixed: ["rectangle", "text"],
  "multi-instance": ["instance-normal", "instance-hover"],
  "multi-master": ["master-normal", "master-hover"],
  "multi-shape": ["rectangle", "ellipse", "polygon"],
};
const todo = [];
for (const theme of (process.env.THEMES || "light,dark").split(","))
  for (const [id, label] of order)
    for (const tab of ["design", "prototype"]) {
      const key = theme + "-" + id + "-" + tab;
      if (!new RegExp(process.env.ONLY || ".").test(key)) continue;
      const file = out + "/" + key + ".json";
      if (
        !process.env.FRESH &&
        !repeat &&
        fs.existsSync(file) &&
        (keysOnly || !JSON.parse(fs.readFileSync(file)).some((x) => x.issue))
      )
        continue;
      todo.push({ id, theme, tab, label, file, key });
    }
function inventory(el) {
  const controls = [
    ...el.querySelectorAll(
      "button,summary,select,input,textarea,[role=slider],[role=button],[role=radio],[role=checkbox],[role=switch],[role=tab],[role=combobox],[role=option],[role=link]",
    ),
  ].filter(
    (x) =>
      x.getBoundingClientRect().width &&
      x.getBoundingClientRect().height &&
      x.getClientRects().length,
  );
  const get = (x) => ({
    n:
      x.getAttribute("aria-label") ||
      x.dataset.tip ||
      x.title ||
      x.getAttribute("placeholder") ||
      x.innerText?.trim()?.slice(0, 27) ||
      x.closest("label")?.innerText?.trim()?.slice(0, 25) ||
      String(x.className),
    type: x.tagName.toLowerCase() + (x.tagName === "INPUT" ? "." + x.type : ""),
    disabled: x.matches(":disabled,[aria-disabled=true]"),
    value:
      x.type === "checkbox"
        ? String(x.checked)
        : x.tagName === "SUMMARY"
          ? String(x.parentNode.open)
          : ((x.tagName === "BUTTON" ? null : x.value) ??
            x.getAttribute("aria-pressed") ??
            x.getAttribute("aria-expanded") ??
            x.getAttribute("aria-checked") ??
            x.dataset.tip ??
            x.innerText?.trim()?.slice(0, 32) ??
            ""),
    ...(x.tagName === "SELECT"
      ? {
          options: [...x.options].map((o) => [
            o.value,
            o.textContent,
            o.disabled || o.hidden,
            o.hidden,
          ]),
        }
      : {}),
  });
  window.checkpoint = { controls, get };
  return controls.map(get);
}
function aim({ pos, n, type }) {
  const { get, controls } = window.checkpoint;
  const x = controls[pos];
  if (!x?.isConnected || get(x).n !== n || get(x).type !== type) return null;
  x.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  return x;
}
const settle = (p) =>
  p.evaluate(
    () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
const pageRoot = (p) => p.locator(".app:visible .right-panel");
async function scenario(b, task) {
  const { id, file, key, tab, theme } = task,
    targets = multi[id] || [id];
  let ctx = await b.newContext({
    viewport: { width: 1440, height: theme === "dark" ? 620 : 912 },
    colorScheme: theme,
    acceptDownloads: true,
  });
  await ctx.route("**/*", (r) => {
    const u = new URL(r.request().url());
    return (u.origin === url.origin && !u.pathname.startsWith("/api/")) ||
      ["data:", "blob:"].includes(u.protocol)
      ? r.continue()
      : r.abort();
  });
  let p,
    baseline,
    events = [],
    rows = [],
    errors = [],
    opens = 0;
  const select = async () => {
    const row = (k) =>
      p.locator('[data-layer-id="' + k + '"] .layer-main').first();
    async function reveal(k) {
      if (await row(k).count()) return;
      const par = doc.nodes.find((x) => x.id === k).parentId;
      await reveal(par);
      await p
        .locator('[data-layer-id="' + par + '"] .tree-toggle')
        .first()
        .click();
    }
    for (const [i, k] of targets.entries()) {
      await reveal(k);
      await row(k).click({ modifiers: i ? ["ControlOrMeta"] : [] });
    }
    const R = pageRoot(p);
    const btn = R.getByRole("button", {
      name: tab === "design" ? "设计" : "原型",
      exact: true,
    });
    if ((await btn.getAttribute("aria-pressed")) !== "true") await btn.click();
    await settle(p);
    if (tab === "design")
      for (const d of await R.locator("details>summary").all()) {
        if (
          (await d.isVisible()) &&
          !(await d.evaluate((e) => e.parentNode.open))
        )
          await d.click();
      }
    await settle(p);
    if (tab === "design" && id === "image") {
      const more = R.getByRole("button", { name: "高级调色", exact: true });
      if ((await more.getAttribute("aria-expanded")) !== "true")
        await more.click();
    }
    if (tab === "design" && id === "guides") {
      const guides = R.getByRole("button", {
        name: "展开网格参数",
        exact: true,
      });
      // Guide cards form an accordion. The other cards and all modes are exercised in surfaces.mjs.
      await guides.first().click();
    }
    await settle(p);
    if (
      tab === "design" &&
      (await R.locator("details[open]")
        .filter({
          has: R.page().locator("summary").filter({ hasText: "选区纯色" }),
        })
        .count())
    ) {
      await settle(p);
    }
    const active = await p
      .locator(".layer-row.active")
      .evaluateAll((es) => es.map((e) => e.dataset.layerId).sort());
    if (active.join() !== [...targets].sort().join())
      throw Error("选区偏离 " + active);
    return await R.evaluate(inventory);
  };
  async function fresh() {
    await p?.close().catch(() => {});
    p = await ctx.newPage();
    opens++;
    p.setDefaultTimeout(8500);
    p.on("pageerror", (e) => errors.push(e.message.slice(0, 130)));
    p.on("dialog", async (d) => {
      events.push(d.message().slice(0, 40));
      await d.dismiss().catch(() => {});
    });
    p.on("download", (d) => events.push("下载 " + d.suggestedFilename()));
    p.on("filechooser", () => events.push("文件选择"));
    await p.goto(url.href);
    await p.locator("[data-testid=design-file-input]").setInputFiles(fixture);
    await p.locator("[data-layer-id=frame]").first().waitFor();
    const app = p.locator(".app:visible");
    if ((await app.getAttribute("data-theme")) !== theme)
      await app
        .getByRole("button", {
          name: theme === "light" ? "切换浅色主题" : "切换深色主题",
          exact: true,
        })
        .click();
    if (theme === "dark")
      await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    return await select();
  }
  try {
    baseline = await fresh();
    const entries = [];
    for (const [pos, c] of baseline.entries()) {
      const base = {
        pos,
        n: c.n,
        type: c.type,
        before: c.value,
        disabled: c.disabled,
      };
      if (!c.disabled && c.options) {
        for (const [i, o] of c.options.entries())
          entries.push({
            ...base,
            option: i,
            want: o[0],
            choice: o[1],
            disabled: o[2],
            optionDisabled: o[2],
            hidden: o[3],
          });
      } else entries.push(base);
    }
    const signature = (a) =>
      a.map((c) => [c.type, c.n, c.disabled, c.value].join("/")).join("|");
    const start = signature(baseline);
    const restore = async () => {
      let current = await pageRoot(p).evaluate(inventory);
      if (
        current.length === baseline.length &&
        signature(current) === start &&
        (await p.locator(".layer-row.active").evaluateAll(
          (es, k) =>
            es
              .map((e) => e.dataset.layerId)
              .sort()
              .join() === k,
          [...targets].sort().join(),
        ))
      )
        return true;
      return false;
    };
    if (keysOnly) {
      // Independently rebuild the inventory on the final binary. The keys are
      // sent through the browser to the currently focused element.
      for (const z of entries) {
        if (z.disabled || !["summary", "button"].includes(z.type)) continue;
        const h = (await p.evaluateHandle(aim, z)).asElement();
        if (!h) throw Error("Missing target " + z.pos + " " + z.n);
        try {
          await h.focus();
          if (!(await h.evaluate((e) => document.activeElement === e)))
            throw Error("Focus " + z.pos + " " + z.n);
          for (const k of ["Backspace", "Delete"]) await p.keyboard.press(k);
          if (!(await h.evaluate((e) => document.activeElement === e)))
            throw Error("Lost focus " + z.pos + " " + z.n);
          rows.push([z.pos, z.n]);
        } finally {
          await h.dispose();
        }
      }
      await settle(p);
      if (errors.length || !(await restore()))
        throw Error("Unexpected selection or value change " + errors.join());
      fs.writeFileSync(file, JSON.stringify({ count: baseline.length, rows }));
      console.log("DONE", key, baseline.length, rows.length);
      return;
    }
    const baseFile = process.env.PRIOR
      ? process.env.PRIOR + "/" + key + ".json"
      : file;
    const prev =
      !process.env.FRESH && fs.existsSync(baseFile)
        ? JSON.parse(fs.readFileSync(baseFile))
        : [];
    let needsReset = false;
    for (const z of entries) {
      const saved = prev.find(
        (a) =>
          a.pos === z.pos &&
          a.n === z.n &&
          a.option === z.option &&
          a.want === z.want &&
          a.disabled === z.disabled &&
          a.before === z.before &&
          a.type === z.type &&
          !a.issue &&
          !a.rejected &&
          !(repeat && repeat.test(z.n)),
      );
      if (saved) {
        rows.push(saved);
        continue;
      }
      let h;
      try {
        if (needsReset) {
          await fresh();
          needsReset = false;
        }
        events = [];
        errors = [];
        const { n, type } = z;
        h = (await p.evaluateHandle(aim, z)).asElement();
        if (!h) throw Error("当前控件已变化");
        const xy = await h.evaluate((x) => {
          const r = x.getBoundingClientRect();
          let at = document.elementFromPoint(
            r.x + r.width / 2,
            r.y + r.height / 2,
          );
          let point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          const match = (el) =>
            x === el || x.contains(el) || el?.closest("label")?.control === x;
          for (const a of [0.18, 0.8, 0.05, 0.95]) {
            if (match(at)) break;
            point.x = r.x + r.width * a;
            at = document.elementFromPoint(point.x, point.y);
          }
          return {
            ...point,
            hit: match(at),
            cover: at?.getAttribute("aria-label") || at?.tagName,
          };
        });
        if (!xy.hit && !z.disabled) throw Error("遮挡 " + xy.cover);
        if (z.optionDisabled) {
          z.action = z.hidden ? "核对隐藏占位" : "核对禁选项";
          z.after = await h.evaluate(
            (x, i) => x.options[i].disabled || x.options[i].hidden,
            z.option,
          );
          if (!z.after) throw Error("禁选状态不符");
        } else if (z.disabled) {
          z.action = "点击禁用位置";
          if (xy.hit) await p.mouse.click(xy.x, xy.y);
          else z.action = "命中已阻止";
        } else if (type === "select") {
          z.action = "选择";
          await h.hover();
          await h.focus();
          await h.selectOption({ index: z.option });
        } else if (
          type === "input.text" ||
          type === "input.number" ||
          type === "textarea"
        ) {
          const value = /裁切倍率/.test(n)
            ? "2"
            : /字重/.test(n)
              ? "600"
              : /可变字体轴/.test(n)
                ? '"wght" 650'
                : /OpenType/.test(n)
                  ? '"liga" 1'
                  : /HEX|色值/.test(n)
                    ? "3476D1"
                    : /名称|后缀|文本内容|文案|当前值|输入|特性|字体轴|变体|流程起点|选项|重命名/.test(
                          n,
                        )
                      ? "测试项"
                      : /字体/.test(n)
                        ? "Arial"
                        : /行数|列数|边数|角数/.test(n)
                          ? "5"
                          : /虚线/.test(n)
                            ? "4 3"
                            : z.before === "24"
                              ? "25"
                              : "24";
          z.action = "改值";
          z.input = value;
          await p.mouse.click(xy.x, xy.y);
          await p.keyboard.press("ControlOrMeta+a");
          await p.keyboard.insertText(value);
          await p.keyboard.press(
            type === "textarea" ? "ControlOrMeta+Enter" : "Enter",
          );
        } else {
          z.action =
            type === "summary"
              ? "收起再展开"
              : type === "input.range"
                ? "轨道和方向键"
                : "点击";
          await p.mouse.move(xy.x, xy.y);
          await p.mouse.click(xy.x, xy.y);
          if (type === "input.range") await p.keyboard.press("ArrowRight");
        }
        if (!z.optionDisabled) {
          await settle(p);
          const snap = await h.evaluate((x) => {
            const open = [
              ...document.querySelectorAll(
                "[role=dialog],[role=alertdialog],[role=menu],[role=listbox]",
              ),
            ]
              .filter((d) => d.getBoundingClientRect().width)
              .map(
                (d) =>
                  d.getAttribute("aria-label") ||
                  d.innerText?.slice(0, 26) ||
                  d.getAttribute("role"),
              );
            return {
              open,
              focus: document.activeElement === x,
              value: x.isConnected
                ? window.checkpoint.get(x).value
                : "离开控件",
            };
          });
          z.after = snap.value;
          if (snap.open.length) z.open = snap.open;
          if (events.length) z.events = events.slice();
          if (
            z.disabled &&
            (z.before !== z.after || z.open || snap.focus || events.length)
          )
            throw Error("禁用态有响应");
          if (!z.disabled) {
            z.focus = snap.focus;
            if (type === "summary" && z.after !== "false")
              throw Error("未收起");
            if (
              type === "select" &&
              z.after !== "离开控件" &&
              z.want !== z.after
            ) {
              const message = p
                .locator(
                  ".prototype-confirm [role=status]:visible,.forma-toast-error .forma-toast-message:visible",
                )
                .last();
              z.guard = (
                await message.textContent({ timeout: 1300 }).catch(() => "")
              )?.trim();
              if (!z.guard || z.before !== z.after)
                throw Error("选项未生效且无明确反馈 " + z.choice);
              if (await p.locator(".prototype-confirm:visible").count())
                await p.keyboard.press("Escape");
            }
            if (z.open) await p.keyboard.press("Escape");
            if (n === "编辑锚点" && z.after === "true")
              await p.keyboard.press("Escape");
            await p.evaluate(() => {
              const x = document.activeElement;
              if (x && x !== document.body) x.blur();
            });
            if (type === "summary") {
              if (z.after !== "false") throw Error("收起失败");
              await h.press("Enter");
              await settle(p);
              if (!(await h.evaluate((x) => x.parentNode.open)))
                throw Error("重新展开失败");
            }
            if (!(await restore())) {
              await p.keyboard.press("ControlOrMeta+z");
              await settle(p);
              if (await restore()) z.undo = true;
              else {
                await p.keyboard.press("Escape");
                if (!(await restore())) needsReset = true;
              }
            }
            if (
              await p
                .locator(
                  "[role=dialog]:visible,[role=menu]:visible,[role=alertdialog]:visible",
                )
                .count()
            )
              needsReset = true;
            if (needsReset) z.reset = true;
          }
        }
        if (errors.length) throw Error(errors.join());
      } catch (error) {
        z.issue = error.message.split("\n")[0].slice(0, 114);
        needsReset = true;
        console.log("CHECK", key, z.pos, z.n, z.issue);
      } finally {
        await h?.dispose().catch(() => {});
        rows.push(z);
      }
    }
    fs.writeFileSync(file, JSON.stringify(rows));
    console.log(
      "DONE",
      key,
      baseline.length,
      rows.length,
      opens,
      rows.filter((z) => z.issue).length,
      Date.now(),
    );
  } finally {
    await ctx.close();
  }
}
const browser = await launchQaBrowser("chromium");
try {
  console.log("START", browser.version(), todo.length, Date.now());
  await Promise.all(
    Array.from({ length: +(process.env.JOBS || 4) }, async () => {
      while (todo.length) {
        const task = todo.shift();
        try {
          await scenario(browser, task);
        } catch (e) {
          console.log("FAIL", task.key, e.message.slice(0, 210));
        }
      }
    }),
  );
} finally {
  await browser.close();
}

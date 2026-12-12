import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { preview } from "vite";
import { launchQaBrowser } from "./qa-browser.mjs";

const base = process.env.FORMA_URL || "http://127.0.0.1:5173";
const out = path.resolve(
  process.env.WRITEBACK_OUTPUT || "output/playwright/project-writeback",
);
await fs.mkdir(out, { recursive: true });
const browser = await launchQaBrowser(process.env.BROWSER_ENGINE || "chromium"),
  servers = [];
const instanceLabel = "86f9bd4b-70f2-43f3-99bc-61a68e6c5e7a";
const toggle = "850557cb-b55e-4fcc-bb12-55f3d127c4cd";
const settings = "17b1d254-3d68-4f41-8bff-8752401574f7";
const report = { browser: browser.version(), samples: {} };
const button = (p, name) => p.getByRole("button", { name, exact: true }).last();
const menu = (p) => p.getByLabel("文件菜单", { exact: true }).last().click();
async function editor(example) {
  const ctx = await browser.newContext({
      viewport: { width: 1500, height: 1000 },
    }),
    p = await ctx.newPage();
  await p.goto(base + (example ? "/?example=" + example : "/?editor=1"));
  await p.getByLabel("文件菜单", { exact: true }).last().waitFor();
  return p;
}
async function download(p, item, file) {
  await menu(p);
  const wait = p.waitForEvent("download");
  await button(p, item).click();
  await (await wait).saveAs(file);
}
async function choose(p, item, file) {
  await menu(p);
  const wait = p.waitForEvent("filechooser");
  await button(p, item).click();
  await (await wait).setFiles(file);
}
async function review(p, file) {
  await choose(p, "从 React 工程回写设计稿…", file);
  const dlg = p.getByRole("dialog", { name: "React 工程回写" });
  try {
    await dlg.waitFor({ timeout: 15000 });
  } catch (e) {
    console.error((await p.locator("body").innerText()).slice(-3200));
    throw e;
  }
  return dlg;
}
function walk(rows, fn) {
  for (const row of rows) {
    fn(row);
    walk(row.children, fn);
  }
}
function changeProject(files, aura) {
  for (const file of Object.keys(files)) {
    let source;
    if (/^src\/Page\d+\.nodes\.json$/.test(file)) {
      const rows = JSON.parse(strFromU8(files[file]));
      let modified = false;
      walk(rows, (row) => {
        if (aura && ["mkt-logo-badge", "mkt-nav-cta"].includes(row.id)) {
          row.style.background = "#ff0000";
          modified = true;
        }
        if (aura && ["mkt-brand-name", "mkt-nav-link-0"].includes(row.id)) {
          row.style.lineHeight = row.id === "mkt-brand-name" ? 1.5 : "22px";
          modified = true;
        }
        if (aura && row.id === "mkt-mobile") {
          const c = row.children,
            i = c.findIndex((c) => c.id === "mkt-mob-card-0");
          [c[i], c[i + 1]] = [c[i + 1], c[i]];
          modified = true;
        }
        if (aura && row.id === "mkt-desktop") {
          row.gridBreakpoint = {
            rules: [{ maxWidth: 768, opacity: 0.8 }],
            hasExplicitRowGap: false,
            variable: "--forma-writeback-probe",
          };
          modified = true;
        }
        if (!aura && row.id === instanceLabel) {
          row.text = "账户设置";
          row.style.color = row.style.color.replace(
            "--mobile-color-text",
            "--mobile-color-muted",
          );
          modified = true;
        }
        if (!aura && row.id === toggle) {
          row.control.value = false;
          modified = true;
        }
      });
      if (modified) source = JSON.stringify(rows);
    } else if (aura && /^src\/Page\d+\.tsx$/.test(file)) {
      source = strFromU8(files[file]).replace(
        /("mkt-mob-cta":\s*\{[\s\S]*?"target":\s*)"ws-desktop"/,
        '$1"mkt-desktop"',
      );
    } else if (aura && file === "index.html") {
      source = strFromU8(files[file]).replace(
        "</head>",
        '<style>[data-design-id="mkt-mob-h1"]{translate:24px 0!important;color:rgb(255,73,123)!important}</style></head>',
      );
    } else if (aura && file === "src/tokens.css") {
      source = strFromU8(files[file]).replaceAll(
        "--aura-brand-primary: #7c5cff",
        "--aura-brand-primary: #654abc",
      );
    }
    if (source !== undefined) files[file] = strToU8(source);
  }
}
async function build(zip, folder) {
  const dir = path.join(out, folder);
  for (const [f, bytes] of Object.entries(unzipSync(await fs.readFile(zip)))) {
    const dest = path.join(dir, f);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, bytes);
  }
  execFileSync(
    "npm",
    [
      "install",
      "--offline",
      "--include=dev",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
    ],
    { cwd: dir, stdio: "pipe" },
  );
  execFileSync("npm", ["run", "build"], { cwd: dir, stdio: "pipe" });
  const server = await preview({
    root: dir,
    configFile: false,
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 0 },
  });
  servers.push(server);
  return "http://127.0.0.1:" + server.httpServer.address().port;
}
async function frame(page, url, id, width, height) {
  await page.setViewportSize({ width, height: Math.max(320, height) });
  await page.goto(url + "/#screen=" + id);
  const root = page.locator('[data-design-id="' + id + '"]').first();
  await root.waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
  });
  const dom = await root.evaluate((el) => {
    const origin = el.getBoundingClientRect();
    return [el, ...el.querySelectorAll("[data-design-id]")].map((n) => {
      const r = n.getBoundingClientRect(),
        s = getComputedStyle(n);
      return [
        n.dataset.designId,
        n.parentElement?.closest("[data-design-id]")?.dataset.designId,
        [r.x - origin.x, r.y - origin.y, r.width, r.height],
        s.zIndex,
        s.opacity,
        s.borderRadius,
        n.childElementCount === 0 ? n.textContent : null,
      ];
    });
  });
  return {
    dom,
    png: await root.screenshot({ animations: "disabled", scale: "css" }),
  };
}
async function pixels(page, a, b) {
  return page.evaluate(
    async ([a, b]) => {
      async function decode(data) {
        const im = new Image();
        im.src = "data:image/png;base64," + data;
        await im.decode();
        const c = document.createElement("canvas");
        c.width = im.width;
        c.height = im.height;
        const ctx = c.getContext("2d");
        ctx.drawImage(im, 0, 0);
        return [
          ctx.getImageData(0, 0, c.width, c.height).data,
          c.width,
          c.height,
        ];
      }
      const [x, w, h] = await decode(a),
        [y, w2, h2] = await decode(b);
      if (w !== w2 || h !== h2) throw Error("截图尺寸变化");
      let changed = 0,
        over16 = 0,
        max = 0;
      const differences = [];
      for (let i = 0; i < x.length; i += 4) {
        const d = Math.max(
          Math.abs(x[i] - y[i]),
          Math.abs(x[i + 1] - y[i + 1]),
          Math.abs(x[i + 2] - y[i + 2]),
          Math.abs(x[i + 3] - y[i + 3]),
        );
        if (d > 0) changed++;
        if (d > 16) {
          over16++;
          if (differences.length < 32)
            differences.push({
              x: (i / 4) % w,
              y: Math.floor(i / 4 / w),
              edited: Array.from(x.subarray(i, i + 4)),
              returned: Array.from(y.subarray(i, i + 4)),
            });
        }
        if (d > max) max = d;
      }
      return { width: w, height: h, changed, over16, max, differences };
    },
    [a.toString("base64"), b.toString("base64")],
  );
}
function nativeRows(doc) {
  return [...doc.nodes, ...doc.pages.flatMap((p) => p.nodes || [])];
}
function inventory(rows) {
  return {
    layers: rows.length,
    instances: rows.filter((n) => n.instance).length,
    vectors: rows.filter((n) => n.vector).length,
    bound: rows.filter((n) => Object.keys(n.variableBindings || {}).length)
      .length,
    actions: rows.filter((n) => n.interaction || n.interactions?.length).length,
  };
}
async function run(example) {
  const aura = example === "aura-showcase",
    e = await editor(example),
    prefix = path.join(out, example),
    original = prefix + "-original.zip",
    changed = prefix + "-edited.zip",
    saved = prefix + ".forma",
    restored = prefix + "-roundtrip.zip";
  await download(e, "导出整个文件为 React 项目…", original);
  const files = unzipSync(await fs.readFile(original)),
    doc = JSON.parse(strFromU8(files["design.forma.json"]));
  changeProject(files, aura);
  await fs.writeFile(changed, zipSync(files));
  const dlg = await review(e, changed);
  const reviewText = await dlg.innerText();
  console.log(example, reviewText);
  assert.doesNotMatch(reviewText, /与当前设计冲突|未映射的代码/);
  await dlg.getByRole("button", { name: "应用到原设计稿" }).click();
  await button(e, "撤销").click();
  const undone = await review(e, changed);
  assert.match(await undone.innerText(), /写入设计稿/);
  await undone.getByRole("button", { name: "关闭", exact: true }).click();
  await button(e, "重做").click();
  await download(e, "保存本地副本 (.forma)", saved);
  await e.context().close();
  const opened = await editor();
  await choose(opened, "打开设计文件…", saved);
  await button(
    opened,
    "选择图层 " + doc.nodes.find((n) => !n.parentId).name,
  ).waitFor({ state: "attached" });
  const again = await review(opened, changed);
  assert.match(await again.innerText(), /0 项改动/);
  assert.doesNotMatch(await again.innerText(), /与当前设计冲突/);
  await again.getByRole("button", { name: "关闭", exact: true }).click();
  await download(opened, "导出整个文件为 React 项目…", restored);
  await opened.context().close();
  const next = JSON.parse(
      strFromU8(unzipSync(await fs.readFile(restored))["design.forma.json"]),
    ),
    before = nativeRows(doc),
    after = nativeRows(next),
    by = new Map(after.map((n) => [n.id, n]));
  assert.deepEqual([...by.keys()].sort(), before.map((n) => n.id).sort());
  assert.deepEqual(doc.libraries, next.libraries);
  for (const n of before) {
    assert.equal(n.parentId, by.get(n.id).parentId);
    assert.deepEqual(n.instance, by.get(n.id).instance);
  }
  if (aura) {
    assert.equal(by.get("mkt-mob-h1").style.offsetX, 24);
    assert.equal(by.get("mkt-mob-h1").style.color.toLowerCase(), "#ff497b");
    assert.equal(
      by.get("mkt-mob-cta").interaction.actions[0].target,
      "mkt-desktop",
    );
    assert.equal(
      by.get("mkt-desktop").style.layoutBreakpoints[0].maxWidth,
      768,
    );
    assert.equal(
      next.designSystem.variables.brandPrimary.values.dark.toLowerCase(),
      "#654abc",
    );
    assert.ok(
      after.findIndex((n) => n.id === "mkt-mob-card-1") <
        after.findIndex((n) => n.id === "mkt-mob-card-0"),
    );
  } else {
    assert.equal(by.get(instanceLabel).text, "账户设置");
    assert.ok(by.get(instanceLabel).instanceOverrides.includes("text"));
    assert.equal(
      by.get(instanceLabel).variableBindings.color,
      "mobile-color-muted",
    );
    assert.equal(by.get(toggle).control.value, false);
  }
  const urls = [
      await build(changed, example + "-changed"),
      await build(restored, example + "-restored"),
    ],
    pages = [await browser.newPage(), await browser.newPage()];
  const result = {
    review: reviewText,
    original: inventory(before),
    restored: inventory(after),
    boards: [],
    nativeChanged: after
      .filter(
        (n) =>
          JSON.stringify(n) !==
          JSON.stringify(before.find((old) => old.id === n.id)),
      )
      .map((n) => n.id),
  };
  report.samples[example] = result;
  const check = async (id, width, height, extra = false) => {
    const [left, right] = await Promise.all(
      pages.map((p, i) => frame(p, urls[i], id, width, height)),
    );
    if (id === "mkt-desktop" && !extra) {
      const styles = await Promise.all(
        pages.map((p) =>
          p.evaluate(() => {
            const css = (id) =>
              getComputedStyle(
                document.querySelector('[data-design-id="' + id + '"]'),
              );
            return {
              fills: ["mkt-logo-badge", "mkt-nav-cta"].map((k) => [
                css(k).backgroundImage,
                css(k).backgroundColor,
              ]),
              heights: ["mkt-brand-name", "mkt-nav-link-0"].map(
                (k) => css(k).lineHeight,
              ),
            };
          }),
        ),
      );
      assert.deepEqual(styles[0], {
        fills: Array(2).fill(["none", "rgb(255, 0, 0)"]),
        heights: ["24px", "22px"],
      });
      assert.deepEqual(styles[1], styles[0]);
      result.editedAndReturnedStyles = styles;
    }
    const diff = left.dom.filter(
      (r, i) => JSON.stringify(r) !== JSON.stringify(right.dom[i]),
    );
    const paint = await pixels(pages[0], left.png, right.png);
    result.boards.push({
      id,
      viewport: width,
      layers: left.dom.length,
      differentDomRows: diff.length,
      otherCount: right.dom.length,
      firstDifferences: diff
        .slice(0, 3)
        .map((r) => [r, right.dom.find((o) => o[0] === r[0])]),
      paint,
      extra,
    });
    if (id === "mkt-mobile" || id === settings || paint.over16) {
      const capture = prefix + "-" + id + (extra ? "-" + width : "");
      await fs.writeFile(capture + "-edited.png", left.png);
      await fs.writeFile(capture + "-returned.png", right.png);
    }
    assert.equal(diff.length, 0);
    assert.equal(left.dom.length, right.dom.length);
    assert.ok(
      paint.over16 / (paint.width * paint.height) < 0.00006,
      "逐画板像素差超出既有正向基线",
    );
    if (extra)
      assert.equal(
        await pages[1]
          .locator('[data-design-id="' + id + '"]')
          .evaluate((n) => getComputedStyle(n).opacity),
        width <= 768 ? "0.8" : "1",
      );
  };
  for (const n of before.filter((n) => !n.parentId)) {
    await check(n.id, Math.round(n.style.width), Math.round(n.style.height));
  }
  if (aura) {
    for (const width of [375, 768, 769])
      await check("mkt-desktop", width, 900, true);
    for (const [i, p] of pages.entries()) {
      await frame(p, urls[i], "mkt-mobile", 390, 980);
      await p.locator('[data-design-id="mkt-mob-cta"]').click();
      await p.locator('[data-design-id="mkt-desktop"]').waitFor();
    }
    result.navigation = "mkt-mob-cta → mkt-desktop";
  } else {
    for (const [i, p] of pages.entries()) {
      await frame(p, urls[i], settings, 390, 844);
      const control = p
        .locator('[data-design-id="' + toggle + '"]')
        .getByRole("switch");
      assert.equal(await control.getAttribute("aria-checked"), "false");
      await control.click();
      assert.equal(await control.getAttribute("aria-checked"), "true");
    }
    result.switch = "false → true";
  }
  await Promise.all(pages.map((p) => p.close()));
  await fs.writeFile(
    path.join(out, "roundtrip.json"),
    JSON.stringify(report, null, 2),
  );
  console.log(
    example,
    result.original,
    result.boards.map((b) => [b.id, b.paint.over16, b.differentDomRows]),
  );
}
try {
  for (const ex of ["aura-showcase", "mobile-studio"]) await run(ex);
} finally {
  await browser.close();
  for (const s of servers) await s.close();
}

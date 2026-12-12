// node path/to/verify-flow.mjs <form/{before,after} | pair/{before,after} | quad/{before,after} | tea | museum | museum/{trial,mask,final}>
// Run from the built source tree. Only local copies and the verified/ outputs are written.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import assert from "node:assert/strict";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
const { chromium } = require("playwright");
const { PNG } = require("playwright-core/lib/utilsBundle");
const { unzipSync, strFromU8 } = require("fflate");
const { preview } = await import(pathToFileURL(require.resolve("vite")).href);
assert.ok(
  process.argv[2],
  "Supply a directory containing the live design, React ZIP and result.json",
);
const base = path.resolve(process.argv[2]);
const pair = path.basename(path.dirname(base)) === "pair";
const tea = path.basename(base) === "tea";
const museum =
  path.basename(base) === "museum" ||
  path.basename(path.dirname(base)) === "museum";
const [width, height] = tea ? [393, 852] : [390, 844];
const save = path.join(base, "verified");
const reads = {
  zip: path.join(
    base,
    museum
      ? "museum-react.zip"
      : tea
        ? "tea-react.zip"
        : pair
          ? "pair-react.zip"
          : "form-react.zip",
  ),
  design: path.join(
    base,
    museum
      ? "museum.forma"
      : tea
        ? "teahouse.forma"
        : pair
          ? "pair.forma"
          : "form.forma",
  ),
  run: path.join(base, "result.json"),
};
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readSources = async () =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(reads).map(async ([k, f]) => [k, await readFile(f)]),
    ),
  );
const hashSources = (inputs) =>
  Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, digest(v)]));
const local = (root) =>
  preview({
    root,
    configFile: false,
    logLevel: "silent",
    preview: { host: "127.0.0.1", port: 0 },
  });
const origin = (host) => "http://127.0.0.1:" + host.httpServer.address().port;
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).filter({ visible: true }).last();
const targetLabels = museum
  ? ["预约参观", "确认预约", "返回展览"]
  : pair
    ? ["查看详情", "返回清单"]
    : tea
      ? ["查看茶品", "加入订单", "确认下单", "返回茶单"]
      : ["下一步", "预览", "提交", "返回资料"];
// Exact PNG comparisons use one raster path across different browser windows.
// Set FORMA_FLOW_RASTER=default to replay with Chrome's default compositing.
const softwareRaster = process.env.FORMA_FLOW_RASTER !== "default";
const report = {
  raster: softwareRaster ? "software" : "default",
  version: require("./package.json").version,
  platform: process.platform,
  arch: process.arch,
  node: process.version,
  passed: false,
  issues: [],
  preview: [],
  react: [],
};
const check = (truth, error) => {
  if (!truth) report.issues.push(error);
};
const short = (msg) =>
  String(msg)
    .replaceAll(root, "<root>")
    .replaceAll(work, "<isolated>")
    .replace(/\/(?:private\/)?(?:Users|var|tmp)\/[^\s]+/g, "<local>")
    .slice(0, 450);
const work = await mkdtemp(path.join(tmpdir(), "forma-check-flow-"));
await mkdir(save, { recursive: true });
let inputs, browser;
const runNpm = (args) => {
  const started = Date.now();
  execFileSync("npm", args, {
    cwd: work,
    stdio: "pipe",
    timeout: 120000,
    env: {
      ...process.env,
      npm_config_offline: "true",
      npm_config_ignore_scripts: "true",
      npm_config_audit: "false",
      npm_config_fund: "false",
    },
  });
  return { passed: true, durationMs: Date.now() - started };
};
async function build(files) {
  const pkg = JSON.parse(strFromU8(files["package.json"]));
  assert.deepEqual(pkg.scripts, {
    dev: "vite --host 127.0.0.1",
    build: "tsc --noEmit && vite build",
  });
  assert.deepEqual(
    Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).sort(),
    [
      "@types/react",
      "@types/react-dom",
      "react",
      "react-dom",
      "typescript",
      "vite",
    ],
  );
  for (const [name, data] of Object.entries(files)) {
    if (name.endsWith("/")) continue;
    const file = path.resolve(work, name);
    assert.ok(
      file.startsWith(work + path.sep) &&
        !name.includes("\\") &&
        !name.includes("..") &&
        !name.includes("node_modules") &&
        !name.startsWith(".") &&
        !name.startsWith("vite.config"),
      "unexpected archive path",
    );
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }
  report.install = runNpm([
    "install",
    "--offline",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--include=dev",
  ]);
  report.build = runNpm(["run", "build"]);
}
function stepsFrom(doc, log) {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const board = (n) => {
    const seen = new Set();
    while (n?.parentId && !seen.has(n.id)) {
      seen.add(n.id);
      n = byId.get(n.parentId);
    }
    return n;
  };
  const screens = log.plan.screens;
  assert.equal(screens.length, targetLabels.length);
  const steps = screens.map((s, i) => {
    const frame = byId.get(s.artboardId),
      next = screens[(i + 1) % targetLabels.length].artboardId;
    assert.equal(frame?.type, "frame");
    check(
      frame.style.width === width && frame.style.height === height,
      "Unexpected design dimensions on screen " + (i + 1),
    );
    const links = doc.nodes.filter(
      (n) =>
        board(n)?.id === frame.id &&
        [n.interaction, ...(n.interactions ?? [])].some(
          (r) =>
            (r?.trigger ?? "click") === "click" &&
            r?.actions?.some((a) => a.kind === "navigate" && a.target === next),
        ),
    );
    check(links.length > 0, "Missing design link on screen " + (i + 1));
    const action =
      links.find(
        (n) =>
          n.name.includes(targetLabels[i]) || n.text?.includes(targetLabels[i]),
      ) ?? links[0];
    return {
      id: frame.id,
      name: frame.name,
      title: s.title,
      next,
      actionId: action?.id,
      label: targetLabels[i],
      actionName: action?.name,
      flow: frame.interaction?.flow,
    };
  });
  check(
    new Set(steps.map((s) => s.id)).size === targetLabels.length,
    "Repeated artboard ID",
  );
  check(Boolean(steps[0].flow), "No declared starting flow");
  return steps;
}
async function play(kind, steps) {
  const editor = kind === "preview";
  const host = await local(editor ? root : work);
  const address = origin(host);
  let page;
  try {
    page = await browser.newPage({
      viewport: editor
        ? { width: 1440 + (width % 2), height: 1170 }
        : { width, height },
      deviceScaleFactor: 1,
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(16000);
    page.on("pageerror", (e) =>
      report.issues.push(kind + " browser: " + short(e.message)),
    );
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === address || ["data:", "blob:"].includes(url.protocol))
        return route.continue();
      report.issues.push(kind + " external request blocked");
      return route.abort();
    });
    await page.goto(address + (editor ? "/?editor=1" : "/"));
    if (editor) {
      await page.locator(".editor-canvas:visible").waitFor();
      await page.getByLabel("文件菜单", { exact: true }).last().click();
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        button(page, "打开设计文件…").click(),
      ]);
      await chooser.setFiles(reads.design);
      await page.waitForURL((u) => u.searchParams.has("file"));
      await page
        .locator('[data-layer-id="' + steps[0].id + '"]')
        .first()
        .waitFor({ state: "attached" });
      await button(page, "预览").click();
      await page.getByRole("dialog", { name: "交互预览" }).waitFor();
      await page.getByLabel("缩放模式", { exact: true }).selectOption("100");
    }
    const active = (id) =>
      page
        .locator(
          '[data-active-screen][data-screen="' +
            id +
            '"] [data-design-id="' +
            id +
            '"]',
        )
        .first();
    for (const [i, step] of steps.entries()) {
      const frame = active(step.id);
      await frame.waitFor();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
      });
      const values = await frame.evaluate((n) => {
        const b = n.getBoundingClientRect();
        const rect = (e) => {
          const r = e.getBoundingClientRect();
          return [r.left - b.left, r.top - b.top, r.width, r.height].map(
            (x) => Math.round(x * 100) / 100,
          );
        };
        return {
          width: b.width,
          height: b.height,
          text: n.innerText.trim(),
          geometry: [n, ...n.querySelectorAll("[data-design-id]")].map((e) => [
            e.dataset.designId,
            ...rect(e),
          ]),
        };
      });
      const file = kind + "-" + (i + 1) + ".png";
      const png = await frame.screenshot({
        path: path.join(save, file),
        animations: "disabled",
        scale: "css",
      });
      const row = {
        name: step.name,
        id: step.id,
        width: values.width,
        height: values.height,
        visibleText: values.text,
        designLayers: values.geometry.length,
        geometrySha256: digest(JSON.stringify(values.geometry)),
        image: file,
        pngSha256: digest(png),
        pngSize: [png.readUInt32BE(16), png.readUInt32BE(20)],
      };
      report[kind].push(row);
      check(
        values.width === width && values.height === height,
        kind + " unexpected dimensions on " + step.name,
      );
      assert.ok(step.actionId, "Missing interactive layer in source");
      const hit = frame
        .locator('[data-design-id="' + step.actionId + '"]')
        .first();
      await hit.waitFor();
      row.button = await hit.evaluate((n) => {
        const r = n.getBoundingClientRect();
        return {
          text: n.innerText.trim(),
          name: n.getAttribute("data-component"),
          width: r.width,
          height: r.height,
          role: n.getAttribute("role"),
        };
      });
      check(
        (row.button.text + row.button.name).includes(step.label),
        kind + " unexpected button on " + step.name,
      );
      await hit.click();
      await active(step.next).waitFor();
      row.landed = step.next;
    }
  } catch (e) {
    if (page)
      await page
        .screenshot({ path: path.join(save, kind + "-failure.png") })
        .catch(() => {});
    report.issues.push(kind + ": " + short(e.message));
  } finally {
    await page?.close();
    await host.close();
  }
}
try {
  inputs = await readSources();
  report.sha256 = hashSources(inputs);
  const files = unzipSync(inputs.zip);
  const native = JSON.parse(
    strFromU8(unzipSync(inputs.design)["document.json"]),
  );
  const log = JSON.parse(inputs.run.toString());
  report.status = log.stoppedReason;
  report.lanes = log.lanes;
  check(
    log.stoppedReason === "completed" &&
      log.plan.screens.every((s) => s.status === "done"),
    "Generation not complete",
  );
  report.nodes = native.nodes.length;
  report.files = Object.keys(files).length;
  report.zipMatchesNative = isDeepStrictEqual(
    native,
    JSON.parse(strFromU8(files["design.forma.json"])),
  );
  check(report.zipMatchesNative, "ZIP design differs from original");
  report.steps = stepsFrom(native, log);
  try {
    await build(files);
  } catch (e) {
    report.issues.push("build: " + short(e.message));
  }
  browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    args: softwareRaster ? ["--disable-gpu-rasterization"] : undefined,
    headless: true,
  });
  report.browser = browser.version();
  await play("preview", report.steps);
  if (report.build?.passed) await play("react", report.steps);
  report.compare = await Promise.all(
    report.preview.map(async (p, i) => {
      const r = report.react[i];
      const comparison = {
        name: p.name,
        geometry: p.geometrySha256 === r?.geometrySha256,
        text: p.visibleText === r?.visibleText,
        identicalPng: p.pngSha256 === r?.pngSha256,
      };
      if (r && isDeepStrictEqual(p.pngSize, r.pngSize)) {
        const [a, b] = await Promise.all(
          [p, r].map(async (row) =>
            PNG.sync.read(await readFile(path.join(save, row.image))),
          ),
        );
        let different = 0,
          over16 = 0,
          max = 0;
        for (let j = 0; j < a.data.length; j += 4) {
          let error = 0;
          for (let k = 0; k < 4; k++)
            error = Math.max(error, Math.abs(a.data[j + k] - b.data[j + k]));
          if (error) different++;
          if (error > 16) over16++;
          max = Math.max(max, error);
        }
        comparison.pixels = {
          total: a.width * a.height,
          different,
          over16,
          max,
        };
      }
      return comparison;
    }),
  );
  check(
    report.compare.length === targetLabels.length &&
      report.compare.every(
        (r) => r.geometry && r.text && r.pixels?.different === 0,
      ),
    "Preview and React differ in geometry, text or pixels",
  );
} catch (e) {
  report.issues.push(short(e.message));
} finally {
  await browser?.close();
  await rm(work, { recursive: true, force: true });
  if (inputs) {
    report.inputsUnchanged = isDeepStrictEqual(
      report.sha256,
      hashSources(await readSources()),
    );
    check(report.inputsUnchanged, "Inputs changed during the test");
  }
  report.passed =
    !report.issues.length &&
    report.preview.length === targetLabels.length &&
    report.react.length === targetLabels.length &&
    [...report.preview, ...report.react].every((p) => p.landed);
  await writeFile(
    path.join(save, "verification.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    JSON.stringify(
      {
        passed: report.passed,
        issues: report.issues,
        clicked: [
          report.preview.filter((p) => p.landed).length,
          report.react.filter((p) => p.landed).length,
        ],
        comparison: report.compare,
      },
      null,
      2,
    ),
  );
  if (!report.passed) process.exitCode = 1;
}

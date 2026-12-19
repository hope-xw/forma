import { observeUiIcons } from "../../../../../scripts/observe-ui-icons.mjs";
import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url)),
  tmp = "output/interface-delivery/gestures";
await mkdir(tmp, { recursive: true });
const origin = "http://127.0.0.1:5341",
  doc = JSON.parse(
    await readFile(
      path.join(dir, "../../interface-review/special/special.forma.json"),
    ),
  );
doc.nodes = doc.nodes.filter((n) =>
  ["frame", "rectangle", "image", "vector"].includes(n.id),
);
doc.name = "拖动与撤销练习";
const browser = await launchQaBrowser("chromium"),
  rows = [];
async function run(id) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: "dark",
  });
  const save = await observeUiIcons(page.context(), "special-gestures-" + id);
  page.setDefaultTimeout(10000);
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    return u.origin === origin && !u.pathname.startsWith("/api/")
      ? r.continue()
      : r.abort();
  });
  const app = page.locator(".app:visible"),
    b = (name) => app.getByRole("button", { name, exact: true }),
    f = (name) => app.getByLabel(name, { exact: true }),
    click = (name) => b(name).click(),
    wait = (ms = 70) => page.waitForTimeout(ms),
    key = async (name) => {
      await page.keyboard.press(name);
      await wait();
    },
    panel = app.locator(".right-panel"),
    crop = app.locator(".image-crop-overlay"),
    surf = app.locator(".vector-surface");
  const pick = async (name) => {
    await app.locator('[data-layer-id="' + name + '"] .layer-main').click();
    await app
      .locator('.layer-row.active[data-layer-id="' + name + '"]')
      .waitFor();
    await wait();
  };
  const edit = async (name, value) => {
    await f(name).fill(String(value));
    await f(name).press("Enter");
    await wait();
  };
  const shot = async (name) => {
    await wait();
    await page.screenshot({
      path: path.join(dir, name + ".png"),
      animations: "disabled",
    });
    return name + ".png";
  };
  const note = (control, action, observed, status = "通过", shot) => {
    const r = {
      group: id === "image" ? "图像裁切手势" : "矢量编辑手势",
      control,
      action,
      observed,
      status,
      ...(shot ? { shot } : {}),
    };
    rows.push(r);
    console.log(control, action, observed, status);
  };
  const point = async (el) => {
    const rect = await el.boundingBox();
    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
  };
  const drag = async (el, dx, dy, { mod, press, held } = {}) => {
    const [x, y] = Array.isArray(el) ? el : await point(el);
    await page.mouse.move(x, y);
    if (mod) await page.keyboard.down(mod);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    await wait();
    if (held) await held();
    if (press) await key(press);
    await page.mouse.up();
    if (mod) await page.keyboard.up(mod);
    await wait();
  };
  try {
    await page.goto(origin + "/?editor=1");
    await app.locator('[data-testid="design-file-input"]').setInputFiles({
      name: "special.forma.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
    await app
      .locator('[data-layer-id="frame"] .layer-main')
      .waitFor({ timeout: 10000 });
    await app.getByRole("separator", { name: "属性栏宽度" }).press("Home");
    await pick(id);
    await key("Shift+2");
    await wait(400);
    if (id === "image") {
      const pixels = await page.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 720;
        c.height = 480;
        const ctx = c.getContext("2d");
        for (let j = 0; j < 8; j++)
          for (let i = 0; i < 12; i++) {
            ctx.fillStyle =
              "hsl(" + (185 + i * 8) + " 58% " + (22 + j * 4) + "%)";
            ctx.fillRect(i * 60, j * 60, 60, 60);
            ctx.fillStyle = "white";
            ctx.font = "16px sans-serif";
            ctx.fillText(
              String.fromCharCode(65 + j) + (i + 1),
              i * 60 + 18,
              j * 60 + 36,
            );
          }
        ctx.fillStyle = "#ffc760";
        ctx.beginPath();
        ctx.arc(360, 240, 14, 0, 2 * Math.PI);
        ctx.fill();
        return c.toDataURL().split(",")[1];
      });
      const chooser = page.waitForEvent("filechooser");
      await click("选择图像");
      await (
        await chooser
      ).setFiles({
        name: "定位格.png",
        mimeType: "image/png",
        buffer: Buffer.from(pixels, "base64"),
      });
      await panel.getByText("定位格.png").waitFor();
      await edit("裁切倍率", 2);
      await click("在画布裁切");
      await crop.waitFor();
    } else {
      await click("编辑锚点");
      await surf.waitFor();
    }
    await wait(100);
    const mod = await import("./" + id + ".mjs");
    await mod.default({
      page,
      app,
      b,
      f,
      click,
      wait,
      key,
      panel,
      crop,
      surf,
      pick,
      edit,
      shot,
      note,
      point,
      drag,
      tmp,
    });
  } catch (e) {
    await page.screenshot({ path: tmp + "/" + id + "-failed.png" });
    throw e;
  } finally {
    save();
    await page.close();
  }
}
try {
  for (const id of process.argv[2] === "vector"
    ? ["vector"]
    : ["image", "vector"])
    await run(id);
  if (!process.argv[2])
    await writeFile(
      path.join(dir, "cases.json"),
      JSON.stringify(rows, null, 2) + "\n",
    );
  const failed = rows.filter((r) => r.status !== "通过");
  console.log("Done", rows.length, browser.version());
  if (failed.length) throw Error(JSON.stringify(failed));
} finally {
  await browser.close();
}

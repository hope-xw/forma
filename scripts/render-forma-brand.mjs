// Original path artwork. All deliverables are rendered from geometry, without tracing the concept bitmap.
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  existsSync,
  readdirSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { zipSync } from "fflate";
import { launchQaBrowser } from "./qa-browser.mjs";

const root = "brand/forma",
  write = (file, data) => writeFileSync(path.join(root, file), data);
for (const dir of ["app", "web"])
  mkdirSync(path.join(root, dir), { recursive: true });
const svg = (width, height, body, title = "Forma") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}">${body}</svg>\n`;
const at = (x, y, scale, content) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${content}</g>`;
const ink = "#1b1918",
  paper = "#fffcf6";
const topEdge = "M16 57V34C16 17.43 29.43 4 46 4H126L102 36";
const face = topEdge + "H42Z";
const tail = "L35 116H15C7.7 116 3.2 110.6 5.1 102.8L16 57Z";
const lowerEdge = "C49.37 56.48 54.22 60 60 60H102L86.25 81H45.5";
const bend =
  "M48 51.2" + lowerEdge + "C37.5 81 32.5 77.5 32.5 70.4Q32.5 62.2 39.5 57Z";
const shape = topEdge + "H60C51.2 36 45.96 43.34 48 51.2" + lowerEdge + tail;
const solid = (color) => `<path fill="${color}" d="${shape}"/>`;
const paint = (dark = false) =>
  `<path fill="${dark ? "#d52037" : "#990523"}" d="M16 57L38 30H60V36C51.2 36 45.96 43.34 48 51.2L54 65L45.5 81${tail}"/><path fill="${dark ? "#ff5234" : "#ff360e"}" d="${face}"/><path fill="#ff7814" d="${bend}"/>`;
// Drawn lettering. The cut on the F repeats the 3:4 diagonal of both folds.
const letters = (color) => `<g fill="${color}" fill-rule="evenodd">
<path d="M0 84V13Q0 4 9 4H61L50.5 18H17V39H48L38 52.4H17V84Z"/>
<path d="M78 23C96.5 23 109 35.9 109 54.5S96.5 86 78 86 47 73.1 47 54.5 59.5 23 78 23ZM78 36.7C68.9 36.7 63 43.6 63 54.5S68.9 72.3 78 72.3 93 65.4 93 54.5 87.1 36.7 78 36.7Z"/>
<path d="M117 84V25H132V35C136 26.4 142.6 22.5 154 23.7V39.6C139.4 37.6 133 44.2 133 57V84Z"/>
<path d="M161 84V25H176V33C180 26.6 185.8 23 194.7 23 203.3 23 209.7 26.7 213 34 218.1 26.3 225 23 234 23 247.2 23 255 31.9 255 47V84H239V49.4C239 41.4 235.5 37.1 228.6 37.1 221.3 37.1 216 42.2 216 51.2V84H200V49.4C200 41.4 196.4 37.1 189.5 37.1 182.2 37.1 177 42.2 177 51.2V84Z"/>
<path d="M309 25H324V84H309V76C304.7 82.6 297.6 86 289.3 86 273.6 86 262 73.2 262 54.5S273.6 23 289.3 23Q302 23 309 33ZM293.2 36.7C284.1 36.7 278 43.7 278 54.5S284.1 72.3 293.2 72.3 308.7 65.5 308.7 54.5 302.3 36.7 293.2 36.7Z"/>
</g>`;
const lockup = (dark = false, mono = false) =>
  at(0, 0, 1, mono ? solid(ink) : paint(dark)) +
  at(140, 15, 1, letters(dark ? paper : ink));
const tile = `<defs><linearGradient id="p" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#f7f3eb"/></linearGradient><filter id="s" x="-15%" y="-15%" width="130%" height="135%"><feDropShadow dy="16" stdDeviation="15" flood-color="#341e12" flood-opacity=".19"/></filter></defs><path fill="url(#p)" stroke="#2c1307" stroke-opacity=".09" stroke-width="2" filter="url(#s)" d="M512 100H635C734 100 798 100 856 158S924 280 924 389V635Q924 790 858 856T635 924H389Q232 924 166 858T100 635V389Q100 232 166 166T389 100Z"/>`;
const assets = {
  mark: [132, 120, paint()],
  "mark-dark": [132, 120, paint(true)],
  "mark-mono": [132, 120, solid(ink)],
  "mark-white": [132, 120, solid("#fff")],
  wordmark: [328, 90, at(2, 0, 1, letters(ink))],
  logo: [468, 120, lockup()],
  "logo-dark": [468, 120, lockup(true)],
  "logo-mono": [468, 120, lockup(false, true)],
  "app/icon": [1024, 1024, tile + at(197, 241, 4.58, paint())],
  "web/avatar": [
    1024,
    1024,
    `<rect width="1024" height="1024" fill="${paper}"/>` +
      at(135, 185, 5.5, paint()),
  ],
  "web/favicon": [128, 128, at(-3, 4, 1, paint())],
  "web/share": [
    1200,
    630,
    `<rect width="1200" height="630" fill="${paper}"/>` +
      at(204, 213, 1.7, lockup()),
  ],
};
for (const [name, args] of Object.entries(assets))
  write(name + ".svg", svg(...args));
const browser = await launchQaBrowser("chromium");
const page = await browser.newPage();
const raster = async (name, width) => {
  const [w, h] = assets[name],
    height = Math.round((h * width) / w);
  const url = await page.evaluate(
    async ({ source, width, height }) => {
      const img = new Image();
      img.src =
        "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(source);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0, width, height);
      return c.toDataURL("image/png");
    },
    { source: svg(...assets[name]), width, height },
  );
  const png = Buffer.from(url.split(",")[1], "base64");
  assert.equal(png.readUInt32BE(16), width);
  assert.equal(png.readUInt32BE(20), height);
  return png;
};
const tmp = mkdtempSync(path.join(tmpdir(), "forma-brand-"));
try {
  for (const name of Object.keys(assets))
    write(
      name + ".png",
      await raster(
        name,
        name.startsWith("web/") || name.startsWith("app/")
          ? assets[name][0]
          : assets[name][0] * 4,
      ),
    );
  const set = path.join(tmp, "Forma.iconset");
  mkdirSync(set);
  for (const size of [16, 32, 128, 256, 512])
    for (const scale of [1, 2]) {
      const px = size * scale;
      const data = await raster("app/icon", px);
      writeFileSync(
        path.join(set, `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`),
        data,
      );
    }
  if (process.platform === "darwin") {
    execFileSync("iconutil", [
      "-c",
      "icns",
      set,
      "-o",
      root + "/app/icon.icns",
    ]);
    execFileSync("iconutil", [
      "-c",
      "iconset",
      root + "/app/icon.icns",
      "-o",
      path.join(tmp, "Roundtrip.iconset"),
    ]);
    assert.equal(readdirSync(path.join(tmp, "Roundtrip.iconset")).length, 10);
  }
  const sizes = [16, 24, 32, 48, 64, 128, 256],
    frames = [];
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let pos = header.length;
  for (const [i, size] of sizes.entries()) {
    const frame = await raster("web/favicon", size);
    write("web/favicon-" + size + ".png", frame);
    const offset = 6 + i * 16;
    header[offset] = header[offset + 1] = size % 256;
    header.writeUInt16LE(1, offset + 4);
    header.writeUInt16LE(32, offset + 6);
    header.writeUInt32LE(frame.length, offset + 8);
    header.writeUInt32LE(pos, offset + 12);
    pos += frame.length;
    frames.push(frame);
  }
  write("web/favicon.ico", Buffer.concat([header, ...frames]));
  if (existsSync(root + "/index.html")) {
    await page.setViewportSize({ width: 1200, height: 740 });
    await page.goto(new URL("../brand/forma/index.html", import.meta.url).href);
    await page.evaluate(() =>
      Promise.all(Array.from(document.images, (i) => i.decode())),
    );
    await page.locator("main").screenshot({ path: root + "/overview.png" });
  }
  const files = {};
  for (const folder of ["", "app/", "web/"])
    for (const name of readdirSync(root + "/" + folder))
      if (/\.(png|svg|icns|ico|md|html)$/.test(name))
        files["Forma/" + folder + name] = readFileSync(
          root + "/" + folder + name,
        );
  writeFileSync(
    "brand/forma-assets.zip",
    zipSync(files, { level: 6, mtime: new Date(2026, 11, 15) }),
  );
  console.log(Object.keys(files).length, "assets");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}

// Original path artwork. All deliverables are rendered from geometry, without tracing the concept bitmap.
import {
  copyFileSync,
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
for (const dir of ["app", "web", "ui"])
  mkdirSync(path.join(root, dir), { recursive: true });
const svg = (width, height, body, title = "Forma") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${title}">${body}</svg>\n`;
const at = (x, y, scale, content) =>
  `<g transform="translate(${x} ${y}) scale(${scale})">${content}</g>`;
const ink = "#141936",
  paper = "#F7F8FC",
  blue = "#2A3FFA",
  light = [blue, "#7E90F8"],
  dark = ["#FFFFFF", "#B8CEFF"],
  mono = [ink, ink],
  white = ["#FFFFFF", "#FFFFFF"];

// Each circle and quarter disk has the same area. Inset and gap are
// measured in the target viewBox so both axes snap together at small sizes.
function mark([sector, dot], size = 128, inset = 10, gap = 12) {
  const a = inset,
    b = (size - gap) / 2,
    c = size - b,
    d = size - a;
  const radius = b - a;
  const near = (a + b) / 2,
    far = size - near;
  return `<circle cx="${near}" cy="${near}" r="${radius / 2}" fill="${dot}"/>
<path fill="${sector}" d="M${c} ${b}A${radius} ${radius} 0 0 1 ${d} ${a}V${b}ZM${b} ${c}A${radius} ${radius} 0 0 1 ${a} ${d}V${c}Z"/>
<circle cx="${far}" cy="${far}" r="${radius / 2}" fill="${dot}"/>`;
}

const glyphs = [
  "M0 84V4H54V18H16V38H42V52H16V84Z",
  "M80 23C98.5 23 111 35.9 111 54.5S98.5 86 80 86 49 73.1 49 54.5 61.5 23 80 23ZM80 36.7C70.9 36.7 65 43.6 65 54.5S70.9 72.3 80 72.3 95 65.4 95 54.5 89.1 36.7 80 36.7Z",
  "M119 84V25H134V35C138 26.4 144.6 22.5 156 23.7V39.6C141.4 37.6 135 44.2 135 57V84Z",
  "M164 84V25H179V33C183 26.6 188.8 23 197.7 23 206.3 23 212.7 26.7 216 34 221.1 26.3 228 23 237 23 250.2 23 258 31.9 258 47V84H242V49.4C242 41.4 238.5 37.1 231.6 37.1 224.3 37.1 219 42.2 219 51.2V84H203V49.4C203 41.4 199.4 37.1 192.5 37.1 185.2 37.1 180 42.2 180 51.2V84Z",
  "M313 25H328V84H313V76C308.7 82.6 301.6 86 293.3 86 277.6 86 266 73.2 266 54.5S277.6 23 293.3 23Q306 23 313 33ZM297.2 36.7C288.1 36.7 282 43.7 282 54.5S288.1 72.3 297.2 72.3 312.7 65.5 312.7 54.5 306.3 36.7 297.2 36.7Z",
];
// Native glyph left edges are 0, 49, 119, 164 and 266 in the master.
function letters(color, positions) {
  return `<g fill="${color}" fill-rule="evenodd">${glyphs
    .map((d, i) => {
      const glyph = `<path d="${d}"/>`;
      return positions
        ? at(positions[i] - [0, 49, 119, 164, 266][i], 0, 1, glyph)
        : glyph;
    })
    .join("\n")}</g>`;
}
// Center the selected 96.12-unit mark on (55,55), leaving 20.94 to the F.
const lockup = (palette, type) =>
  at(-1.96, -1.96, 0.89, mark(palette)) + at(124, 10, 1, letters(type));

const outline =
  "M388 100H636C736 100 788 100 840 132C862.75 146 878 161.25 892 184C924 236 924 288 924 388V636C924 736 924 788 892 840C878 862.75 862.75 878 840 892C788 924 736 924 636 924H388C288 924 236 924 184 892C161.25 878 146 862.75 132 840C100 788 100 736 100 636V388C100 288 100 236 132 184C146 161.25 161.25 146 184 132C236 100 288 100 388 100Z";
const tile = `<defs>
  <linearGradient id="blue" x1="0.25" x2="0.65" y2="1">
    <stop stop-color="#354FFF"/><stop offset=".53" stop-color="${blue}"/><stop offset="1" stop-color="#172FD9"/>
  </linearGradient>
  <linearGradient id="edge" x1=".10" x2=".38" y2="1">
    <stop stop-color="#FFFFFF" stop-opacity=".64"/><stop offset=".24" stop-color="#FFFFFF" stop-opacity=".13"/>
    <stop offset=".7" stop-color="#081BAC" stop-opacity=".1"/><stop offset="1" stop-color="#001491" stop-opacity=".46"/>
  </linearGradient>
  <filter id="s" x="-15%" y="-15%" width="130%" height="135%">
    <feDropShadow dy="14" stdDeviation="14" flood-color="#071574" flood-opacity=".2"/>
  </filter>
</defs>
<path fill="url(#blue)" filter="url(#s)" d="${outline}"/>
<path fill="none" stroke="url(#edge)" stroke-width="9" d="${outline}"/>`;
// Keep the desktop inset. Align the mark to whole pixels in the two
// smallest ICNS frames, where a proportionally scaled gap would be <2 px.
function appIcon(px) {
  if (px === 16) return tile + at(0, 0, 64, mark(dark, 16, 3, 2));
  if (px === 32) return tile + at(0, 0, 32, mark(dark, 32, 7, 2));
  return tile + mark(dark, 1024, 234, 62);
}

const assets = {
  mark: [128, 128, mark(light)],
  "mark-dark": [128, 128, mark(dark)],
  "mark-mono": [128, 128, mark(mono)],
  "mark-white": [128, 128, mark(white)],
  wordmark: [332, 90, at(2, 0, 1, letters(ink))],
  logo: [457, 110, lockup(light, ink)],
  "logo-dark": [457, 110, lockup(dark, "#FFFFFF")],
  "logo-mono": [457, 110, lockup(mono, ink)],
  "logo-white": [457, 110, lockup(white, "#FFFFFF")],
  "app/icon": [1024, 1024, appIcon(1024)],
  "web/avatar": [
    1024,
    1024,
    `<rect width="1024" height="1024" fill="${blue}"/>` +
      at(102.4, 102.4, 6.4, mark(dark)),
  ],
  "web/favicon": [128, 128, mark(light, 128, 8, 16)],
  "web/share": [
    1200,
    630,
    `<rect width="1200" height="630" fill="${paper}"/>` +
      at(188.7, 216, 1.8, lockup(light, ink)),
  ],
};
for (const [name, palette] of Object.entries({ light, dark })) {
  const color = name === "light" ? ink : "#FFFFFF";
  // Snap glyph origins and the cross to pixel boundaries in the existing
  // toolbar (60 × 20) and workspace (92 × 30) slots.
  assets[`ui/editor-${name}`] = [
    60,
    20,
    at(1, 4, 1, mark(palette, 12, 0, 2)) +
      at(16, 4.5, 0.125, letters(color, [0, 56, 128, 176, 280])),
  ];
  assets[`ui/home-${name}`] = [
    92,
    30,
    at(1, 5, 1, mark(palette, 20, 0, 2)) +
      at(25, 6, 0.2, letters(color, [0, 50, 120, 165, 270])),
  ];
  for (const [size, inset, gap] of [
    [16, 1, 2],
    [20, 2, 2],
    [30, 2, 4],
    [32, 2, 4],
  ]) {
    assets[`ui/${name}-${size}`] = [
      size,
      size,
      mark(palette, size, inset, gap),
    ];
  }
}
for (const [name, args] of Object.entries(assets))
  write(name + ".svg", svg(...args));
const browser = await launchQaBrowser("chromium", { softwareRaster: true });
const page = await browser.newPage();
const raster = async (name, width) => {
  const [w, h, body] = assets[name],
    height = Math.round((h * width) / w);
  const drawing = name === "app/icon" && width <= 32 ? appIcon(width) : body;
  const url = await page.evaluate(
    async ({ source, width, height }) => {
      const img = new Image();
      img.src =
        "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(source);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = width;
      c.height = height;
      // Use CPU coverage antialiasing. GPU multisampling quantizes the
      // curved edges to just five alpha levels on the release machine.
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, width, height);
      return c.toDataURL("image/png");
    },
    { source: svg(w, h, drawing), width, height },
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
        name.includes("/") ? assets[name][0] : assets[name][0] * 4,
      ),
    );
  const set = path.join(tmp, "Forma.iconset");
  mkdirSync(set);
  for (const size of [16, 32, 128, 256, 512])
    for (const scale of [1, 2]) {
      const px = size * scale;
      const data = await raster("app/icon", px);
      if (size <= 32 && scale === 1) write(`app/icon-${px}.png`, data);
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
  for (const folder of ["", "app/", "web/", "ui/"])
    for (const name of readdirSync(root + "/" + folder))
      if (/\.(png|svg|icns|ico|md|html)$/.test(name))
        files["Forma/" + folder + name] = readFileSync(
          root + "/" + folder + name,
        );
  writeFileSync(
    "brand/forma-assets.zip",
    zipSync(files, { level: 6, mtime: new Date(2026, 11, 19) }),
  );
  // The release snapshot includes src, public and build, but not the brand kit.
  mkdirSync("src/editor/brand", { recursive: true });
  for (const theme of ["light", "dark"]) {
    for (const file of [
      `home-${theme}.svg`,
      `editor-${theme}.svg`,
      `${theme}-20.svg`,
    ])
      copyFileSync(
        path.join(root, "ui", file),
        path.join("src/editor/brand", file),
      );
  }
  mkdirSync("public", { recursive: true });
  copyFileSync(path.join(root, "web/favicon.svg"), "public/favicon.svg");
  // electron-builder reads build/icon.* for the app, associated files and DMG.
  // Only macOS regenerated the ICNS, so synchronize the complete set together.
  if (process.platform === "darwin") {
    mkdirSync("build", { recursive: true });
    for (const file of ["icon.svg", "icon.png", "icon.icns"]) {
      copyFileSync(path.join(root, "app", file), path.join("build", file));
    }
  }
  console.log(Object.keys(files).length, "assets");
} finally {
  await browser.close();
  rmSync(tmp, { recursive: true, force: true });
}

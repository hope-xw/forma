import { launchQaBrowser } from "../../../../../scripts/qa-browser.mjs";
import fs from "node:fs";
fs.mkdirSync("output/interface-review/prototype", { recursive: true });
const browser = await launchQaBrowser("chromium");
const p = await browser.newPage({ viewport: { width: 1480, height: 1714 } });
const dir = "docs/evidence/2026-12-19/inspector/after/";
for (const theme of ["light", "dark"]) {
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(theme + "-") && f.endsWith("-prototype.png"))
    .sort();
  const per = theme === "light" ? 10 : 15;
  for (let i = 0; i < files.length; i += per) {
    const subset = files.slice(i, i + per);
    await p.setContent(
      "<style>body{margin:0;background:#ccd;border:none;display:grid;grid-template-columns:repeat(5,max-content);gap:3px} span{display:grid;gap:1px;font:12px/16px monospace;color:black}</style>" +
        subset
          .map(
            (f, j) =>
              "<span>" +
              (i + j + 1) +
              " " +
              f.slice(theme.length + 1, -14) +
              '<img src="data:image/png;base64,' +
              fs.readFileSync(dir + f).toString("base64") +
              '"></span>',
          )
          .join(""),
    );
    await p.locator("body").screenshot({
      path:
        "output/interface-review/prototype/" + theme + (i / per + 1) + ".png",
    });
    console.log(
      i + 1,
      await p.evaluate(() => [
        document.images[0].width,
        document.images[0].height,
      ]),
    );
  }
}
await browser.close();

// Render the saved, script-free comparison offline; no external APIs are used.
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";

const browser = await chromium.launch({ channel: "chrome" });
const out = new URL("./", import.meta.url);
const metrics = {};
try {
  for (const key of ["A", "B"]) {
    const html = await readFile(new URL(key + ".html", out), "utf8");
    const page = await browser.newPage({
      viewport: { width: 900, height: 890 },
      javaScriptEnabled: false,
    });
    await page.route("**/*", (route) => route.abort());
    await page.setContent(html);
    const panels = page.locator("article");
    if ((await panels.count()) !== 2) throw Error("Expected two boards");
    metrics[key] = [];
    for (const [i, panel] of (await panels.all()).entries()) {
      await panel.screenshot({
        path: fileURLToPath(new URL(key + "-" + (i + 1) + ".png", out)),
      });
      metrics[key].push(
        await panel.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const txt = el.innerText;
          const links = [...el.querySelectorAll("a[href]")].map((a) => ({
            label: a.textContent.trim(),
            destinationExists:
              a.hash.length > 1 &&
              !!document.getElementById(decodeURIComponent(a.hash.slice(1))),
          }));
          return {
            width: r.width,
            height: r.height,
            scrollHeight: el.scrollHeight,
            visibleText: txt,
            requiredFacts: [
              "春芽绿",
              "焙香乌龙",
              "白牡丹",
              "桂花红",
              "76",
              "32",
            ].filter((t) => txt.includes(t)),
            links,
          };
        }),
      );
    }
    await page.close();
  }
  await writeFile(
    new URL("observations.json", out),
    JSON.stringify(metrics, null, 2) + "\n",
  );
} finally {
  await browser.close();
}

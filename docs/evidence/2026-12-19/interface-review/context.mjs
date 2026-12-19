import { launchQaBrowser } from "../../../../scripts/qa-browser.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const d = fileURLToPath(new URL("./", import.meta.url));
const svg = Object.fromEntries(
  JSON.parse(readFileSync(d + "icons/studies.json")).map((x) => [x.id, x.svg]),
);
const b = await launchQaBrowser("chromium");
const results = [];
try {
  for (const theme of ["light", "dark"]) {
    const p = await b.newPage({
      viewport: { width: 1440, height: 900 },
      colorScheme: theme,
    });
    p.setDefaultTimeout(5000);
    await p.goto(
      new URL(
        "/?editor=1&example=aura-showcase",
        process.env.FORMA_URL || "http://127.0.0.1:5327",
      ).href,
    );
    await p.locator("[data-layer-id=mkt-mobile] .layer-main").first().waitFor();
    let toggle = p
      .getByRole("button", {
        name: "切换" + (theme === "light" ? "浅" : "深") + "色主题",
        exact: true,
      })
      .first();
    if (await toggle.isVisible()) await toggle.click();
    await p.locator("[data-layer-id=mkt-mobile] .layer-main").first().click();
    await p.mouse.move(403, 685);
    await p.waitForTimeout(600);
    const shot = (key) =>
      p.screenshot({
        path: d + "context-" + theme + "-" + key + ".png",
        animations: "disabled",
      });
    await shot("before");
    // 在测试浏览器当前 DOM 模拟图标替换。保留真实图稿、控件、布局与状态。
    const tally = await p.evaluate((svg) => {
      let uses = [];
      const keys = {
        自由定位: "free",
        水平排列: "row",
        垂直排列: "column",
        网格布局: "grid",
        独立内边距: "padding",
        独立边描边: "sides",
        独立圆角: "corners",
        水平翻转: "flipx",
        垂直翻转: "flipy",
        "顺时针旋转 90°": "turn",
        预览: "preview",
        切换图层锁定: "open",
      };
      const byShape = {
        variable: "variable",
        sparkles: "assist",
        "rotate-cw": "angle",
        blend: "opacity",
        radius: "radius",
        space: "gap",
        "layout-grid": "style",
        "scan-line": "width",
      };
      for (let e of document.querySelectorAll("svg.lucide")) {
        const rect = e.getBoundingClientRect();
        if (!rect.width || rect.top > 900 || rect.bottom < 0) continue;
        const parent = e.closest("button");
        const role = parent?.ariaLabel || "";
        const shape = e.classList[1]?.slice(7);
        const id =
          keys[role] ||
          ((e.closest(".right-panel") ||
            ["sparkles", "variable"].includes(shape)) &&
            byShape[shape]) ||
          (parent?.matches(".header-export-btn") ? "export" : null);
        if (id) {
          const dom = new DOMParser().parseFromString(
            svg[id],
            "image/svg+xml",
          ).documentElement;
          e.replaceChildren(...dom.childNodes);
          e.setAttribute("viewBox", "0 0 16 16");
          e.style.strokeWidth = "1.4";
          uses.push({ id, role });
        }
        const n = parent?.matches(".tool-btn")
          ? 20
          : parent?.matches(".shape-disclosure,.tree-toggle")
            ? 12
            : e.closest(".layer-row,.file-page,.field-prefix")
              ? 14
              : rect.width >= 12
                ? 16
                : 12;
        e.style.width = n + "px";
        e.style.height = n + "px";
      }
      return uses;
    }, svg);
    await p.addStyleTag({
      content:
        ".inspector-ai-btn {color:var(--text-secondary, currentColor)!important;background:transparent!important;border-color:transparent!important}.inspector-ai-btn::after{display:none!important} .inspector-ai-btn{font-size:0!important;gap:0!important;padding:0!important;width:24px!important;min-width:24px!important;justify-content:center!important}.inspector-ai-btn svg{color:inherit!important}",
    });
    await p.waitForTimeout(220);
    await shot("proposal");
    results.push({ theme, changes: tally });
    await p.close();
  }
  writeFileSync(d + "context.json", JSON.stringify(results, null, 2) + "\n");
} finally {
  await b.close();
}

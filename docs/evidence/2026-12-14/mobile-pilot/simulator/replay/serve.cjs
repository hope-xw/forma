const { createServer } = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
const observe = function () {
  const get = (key) => document.querySelector('[data-design-id="' + key + '"]');
  function record(event, el) {
    const s = document.querySelector("[data-active-screen]"),
      a = document.activeElement;
    const paid = [...document.querySelectorAll("[data-design-id]")].find(
      (e) => e.textContent === "已付款" && !e.querySelector("[data-design-id]"),
    );
    let metrics;
    if (paid) {
      const r = document.createRange();
      r.selectNodeContents(paid);
      metrics = {
        lines: new Set(Array.from(r.getClientRects(), (r) => Math.round(r.top)))
          .size,
        color: getComputedStyle(paid).color,
        bg: getComputedStyle(get("Orders")).backgroundColor,
        size: getComputedStyle(paid).fontSize,
        order: get("Orders").innerText.includes("A-1024"),
      };
    }
    const vv = visualViewport;
    const evt = {
      at: Date.now(),
      event,
      screen: s?.dataset.screen,
      focus:
        a.closest("[data-design-id]")?.dataset.designId ??
        a.dataset.screen ??
        a.tagName,
      target: el?.closest?.("[data-design-id]")?.dataset.designId,
      scroll: [scrollX, scrollY],
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      visual: [vv.width, vv.height, vv.offsetTop, vv.scale],
      metrics,
      feedback: document.querySelector("output")?.textContent,
    };
    if (event === "load") {
      evt.ua = navigator.userAgent;
      evt.screenSize = [screen.width, screen.height];
      evt.font = getComputedStyle(document.documentElement).fontSize;
    }
    if (get("Name")) {
      const r = get("Name").getBoundingClientRect();
      evt.input = [r.x, r.y, r.width, r.height];
    }
    navigator.sendBeacon("/log", JSON.stringify(evt));
  }
  let timer;
  const settle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => record("settled"), 300);
  };
  window.addEventListener("load", () => {
    record("load");
    settle();
  });
  for (const type of ["touchstart", "touchend", "click", "focusin", "focusout"])
    document.addEventListener(
      type,
      (e) => {
        record(type, e.target);
        settle();
      },
      { capture: true, passive: true },
    );
  for (const el of [window, visualViewport])
    for (const type of ["resize", "scroll"]) el.addEventListener(type, settle);
  new MutationObserver(settle).observe(document.body, {
    subtree: true,
    childList: true,
  });
};
for (const [index, name] of [
  "light",
  "dark",
  "aura",
  "form",
  "original",
].entries()) {
  const root = path.resolve("output/playwright/mobile-pilot", name, "dist");
  createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const url = new URL(req.url, "http://localhost");
    if (req.method === "POST") {
      let input = "";
      for await (const part of req) input += part;
      try {
        const data = JSON.parse(input);
        if (url.pathname === "/log")
          console.log(JSON.stringify({ name, ...data }));
        if (url.pathname === "/api/feedback") {
          console.log(
            JSON.stringify({
              name,
              post: data.email === "designer@example.test",
            }),
          );
          res.statusCode = data.email === "designer@example.test" ? 201 : 422;
        }
      } catch {
        res.statusCode = 422;
      }
      return res.end();
    }
    const file = path.resolve(
      root,
      "." + (url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (
      !file.startsWith(root + path.sep) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    ) {
      res.statusCode = 404;
      return res.end();
    }
    const ext = path.extname(file);
    res.setHeader(
      "Content-Type",
      {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".svg": "image/svg+xml",
      }[ext] || "application/octet-stream",
    );
    if (ext === ".html")
      return res.end(
        fs
          .readFileSync(file, "utf8")
          .replace(
            "</body>",
            "<script>(" + observe.toString() + ")()</script></body>",
          ),
      );
    fs.createReadStream(file).pipe(res);
  }).listen(45871 + index, "127.0.0.1");
}

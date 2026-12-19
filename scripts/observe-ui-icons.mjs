// Optional observation for isolated Playwright fixtures. No screenshots, field values,
// node names or document content are transferred through the binding.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
export async function observeUiIcons(context, scenario) {
  const directory = process.env.FORMA_ICON_AUDIT;
  if (!directory) return () => {};
  const events = new Set();
  await context.exposeBinding("__reportFormaGlyphs", (_source, batch) => {
    for (const row of batch) events.add(row);
  });
  await context.addInitScript(() => {
    if (window.top !== window) return;
    const seen = new Set();
    const report = (icons, kind) => {
      const fresh = [];
      for (const icon of icons) {
        const name = icon.dataset.uiIcon;
        if (!/^[a-zA-Z0-9-]+$/.test(name)) continue;
        const area = icon.closest(".right-panel")
          ? "inspector"
          : icon.closest("[role=dialog], [role=alertdialog]")
            ? "dialog"
            : icon.closest(".workspace-home")
              ? "home"
              : icon.closest("[role=menu]")
                ? "menu"
                : icon.closest("[data-layer-id]")
                  ? "tree"
                  : "workspace";
        const key = [kind, area, name].join("/");
        if (seen.has(key)) continue;
        if (kind === "visible") {
          const box = icon.getBoundingClientRect();
          if (
            !box.width ||
            !box.height ||
            !icon.checkVisibility({
              checkOpacity: true,
              checkVisibilityCSS: true,
            })
          )
            continue;
          const over = document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          );
          if (!over || !icon.parentElement.contains(over)) continue;
        }
        seen.add(key);
        fresh.push(key);
      }
      if (fresh.length) window.__reportFormaGlyphs(fresh).catch(() => {});
    };
    const action =
      "button,a,summary,[role=button],[role=menuitem],[role=tab],[role=radio]";
    document.addEventListener(
      "click",
      (e) => {
        const target = e.target.closest(action);
        if (
          !target ||
          target.matches(":disabled,[aria-disabled=true]") ||
          !e.isTrusted
        )
          return;
        report(
          Array.from(target.querySelectorAll("svg[data-ui-icon]")).filter(
            (icon) =>
              icon.closest(action) === target &&
              icon.checkVisibility({
                checkOpacity: true,
                checkVisibilityCSS: true,
              }),
          ),
          "click",
        );
      },
      true,
    );
    let queued = false;
    function sample() {
      if (queued) return;
      queued = true;
      setTimeout(() => {
        queued = false;
        report(document.querySelectorAll("svg[data-ui-icon]"), "visible");
      }, 130);
    }
    new MutationObserver(sample).observe(document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "aria-expanded", "data-ui-icon"],
    });
    document.addEventListener("scroll", sample, true);
    document.addEventListener("pointerover", sample, true);
  });
  return () => {
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      path.join(directory, scenario + ".json"),
      JSON.stringify([...events].sort(), null, 2) + "\n",
    );
  };
}

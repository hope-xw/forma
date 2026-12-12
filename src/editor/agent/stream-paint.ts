// Animate only freshly inserted siblings, never a parent and its descendants.
// A single wrapper (common for imported sections) carries an entire subtree.
export function arrivalGroups(elements: Element[]): Element[] {
  let rows = elements;
  while (rows.length === 1 && rows[0].children.length) {
    const children = Array.from(rows[0].children);
    if (
      children.length > 36 ||
      rows[0].namespaceURI !== "http://www.w3.org/1999/xhtml"
    )
      break;
    rows = children;
  }
  return rows;
}

export function paintArrival(elements: Element[], signal?: AbortSignal) {
  if (!elements.length || signal?.aborted || document.hidden) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;
  const groups = arrivalGroups(elements).slice(0, 36);
  // Read all opacities before starting animations. Existing hidden and
  // translucent layers must never brighten beyond their authored values.
  const opacity = groups.map((el) => Number(getComputedStyle(el).opacity));
  const stagger = Math.min(24, 95 / Math.max(1, groups.length - 1));
  const running: Animation[] = [];
  groups.forEach((el, index) => {
    if (typeof el.animate !== "function" || !(opacity[index] > 0)) return;
    running.push(
      el.animate(
        [{ opacity: opacity[index] * 0.36 }, { opacity: opacity[index] }],
        {
          duration: 160,
          delay: index * stagger,
          // Keep the last opacity through the compositor handoff. WebKit
          // occasionally sampled the first frame again at the end of a fade.
          fill: "both",
          easing: "ease-out",
        },
      ),
    );
  });
  if (!running.length) return;
  const cancel = () => running.forEach((animation) => animation.cancel());
  signal?.addEventListener("abort", cancel, { once: true });
  reduced.addEventListener("change", cancel, { once: true });
  void Promise.allSettled(
    running.map(async (animation) => {
      await animation.finished;
      // Release each effect immediately so the original layer owns its
      // opacity again, even if a later sibling is still entering.
      animation.cancel();
    }),
  ).then(() => {
    signal?.removeEventListener("abort", cancel);
    reduced.removeEventListener("change", cancel);
  });
}

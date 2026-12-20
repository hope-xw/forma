import { listenRuntime } from "./runtime-host";

// Positions are expressed in the coordinate system of the parent paint,
// not the viewport. A zoomed preview and its stage need different scales.
function projection(source: HTMLElement, origin: HTMLElement) {
  const bounds = source.getBoundingClientRect();
  const relative = origin.getBoundingClientRect();
  const sx = relative.width / origin.offsetWidth || 1;
  const sy = relative.height / origin.offsetHeight || 1;
  const x = bounds.width / source.offsetWidth / sx || 1;
  const y = bounds.height / source.offsetHeight / sy || 1;
  return {
    left: (bounds.left - relative.left) / sx + "px",
    top: (bounds.top - relative.top) / sy + "px",
    transform:
      Math.abs(x - 1) + Math.abs(y - 1) < 0.0001
        ? "none"
        : "scale(" + x + "," + y + ")",
  };
}

// During a pan only the artwork transform or paint position changes. Keep the
// masked descendants intact and use a fresh projection for the moving group.
const paintKey = (element: HTMLElement) =>
  element.style.cssText.replace(
    /(?:^|;)\s*(?:transform(?:-origin)?|background-position(?:-[xy])?)\s*:[^;]*/g,
    "",
  );
type PaintCopy = {
  origin: HTMLElement;
  item: HTMLSpanElement;
  key: string;
};

// WebKit applies URL filters to an element's own paint, but accepts and then
// ignores the same URL in backdrop-filter. Supply the filter with the paint
// *below* the lens. The normal backdrop still supplies the entire interior.
// Never clone a DOM tree, read back pixels, or duplicate text, IDs or controls.
export function watchGlassArtwork(
  owner: HTMLElement,
  plane: HTMLElement,
  onPaint: (ready: boolean) => void,
) {
  const node = "[data-design-id],[data-node-id]";
  let board = owner;
  for (;;) {
    const parent = board.parentElement?.closest<HTMLElement>(node);
    if (!parent) break;
    board = parent;
  }
  const stage = board.closest<HTMLElement>("[data-glass-stage]");
  // A loose plate on the canvas can have earlier, independent roots behind it.
  const peers = board === owner ? board.parentElement : null;
  const root = stage ?? peers ?? board;
  let frame = 0;
  // An asset picker or an overview can mount many complete boards. Defer
  // artwork reads until layout has settled, and only project visible lenses.
  let visible = typeof IntersectionObserver === "undefined";
  const copies = new Map<HTMLElement, PaintCopy>();
  function paint() {
    frame = 0;
    if (!visible) return;
    const clip = plane.getBoundingClientRect();
    if (!clip.width || !clip.height) return;
    copies.clear();
    const buffer = document.createDocumentFragment();
    let remaining = 160;
    let culled = 0;
    function visit(
      source: Element,
      parent: DocumentFragment | HTMLSpanElement,
      origin: HTMLElement,
    ) {
      if (source === owner || remaining-- <= 0) return;
      if (source instanceof SVGSVGElement) {
        // Only the path primitives produced by Vector. Gradient-filled
        // paths already have a CSS mask, so skip their empty SVG passes.
        const picture = document.createElementNS(source.namespaceURI!, "svg");
        for (
          let path = source.firstElementChild;
          path && remaining > 0;
          path = path.nextElementSibling
        ) {
          remaining--;
          if (!(path instanceof SVGPathElement)) continue;
          if (
            path.getAttribute("fill") === "none" &&
            path.getAttribute("stroke") === "none"
          )
            continue;
          const part = document.createElementNS(source.namespaceURI!, "path");
          for (const key of [
            "d",
            "fill",
            "fill-rule",
            "fill-opacity",
            "stroke",
            "stroke-width",
            "stroke-opacity",
            "stroke-linecap",
            "stroke-linejoin",
            "opacity",
          ]) {
            const value = path.getAttribute(key);
            if (value && !/url\(/i.test(value)) part.setAttribute(key, value);
          }
          picture.append(part);
        }
        if (picture.childElementCount) {
          for (const key of ["viewBox", "preserveAspectRatio"]) {
            const value = source.getAttribute(key);
            if (value) picture.setAttribute(key, value);
          }
          picture.setAttribute("width", "100%");
          picture.setAttribute("height", "100%");
          picture.setAttribute("color", getComputedStyle(source).color);
          parent.append(picture);
        }
        return;
      }
      if (
        !(source instanceof HTMLElement) ||
        !source.matches("div,span,img") ||
        source.hasAttribute("data-liquid-glass")
      )
        return;
      const path = source.contains(owner);
      const bounds = source.getBoundingClientRect();
      if (
        !path &&
        (bounds.right <= clip.left ||
          bounds.bottom <= clip.top ||
          bounds.left >= clip.right ||
          bounds.top >= clip.bottom)
      ) {
        culled++;
        return;
      }
      const s = getComputedStyle(source);
      if (
        s.display === "none" ||
        s.visibility !== "visible" ||
        s.opacity === "0"
      )
        return;
      const excluded = culled;
      const item = document.createElement("span");
      const w = source.offsetWidth,
        h = source.offsetHeight;
      const image =
        source instanceof HTMLImageElement
          ? source.currentSrc || source.src
          : "";
      const fill =
        !!image ||
        s.backgroundImage !== "none" ||
        (s.backgroundColor !== "rgba(0, 0, 0, 0)" &&
          s.backgroundColor !== "transparent");
      for (
        let child = source.firstElementChild;
        child && remaining > 0;
        child = child.nextElementSibling
      ) {
        if (child === owner) break;
        visit(child, item, source);
        if (child.contains(owner)) break;
      }
      if (!fill && !item.childElementCount) return;
      Object.assign(item.style, {
        position: "absolute",
        ...projection(source, origin),
        width: w + "px",
        height: h + "px",
        transformOrigin: "0 0",
        borderRadius: s.borderRadius,
        clipPath:
          s.clipPath.startsWith("path(") || s.clipPath.startsWith("shape(")
            ? s.clipPath
            : "none",
        overflow: s.overflow,
        opacity: s.opacity,
        backgroundColor: s.backgroundColor,
        backgroundImage: image
          ? "url(" + JSON.stringify(image) + ")"
          : s.backgroundImage,
        backgroundSize: image
          ? s.objectFit === "fill"
            ? "100% 100%"
            : s.objectFit
          : s.backgroundSize,
        backgroundPosition: image ? s.objectPosition : s.backgroundPosition,
        backgroundRepeat: image ? "no-repeat" : s.backgroundRepeat,
        maskImage: s.maskImage,
        maskSize: s.maskSize,
        maskRepeat: s.maskRepeat,
        maskPosition: s.maskPosition,
        filter: path || s.filter.includes("url(") ? "none" : s.filter,
      });
      parent.append(item);
      if (
        !path &&
        !image &&
        excluded === culled &&
        (fill || source.style.transform)
      )
        copies.set(source, { item, origin, key: paintKey(source) });
    }
    if (stage) visit(stage, buffer, plane);
    else if (peers) {
      for (
        let peer = peers.firstElementChild;
        peer && peer !== owner && remaining > 0;
        peer = peer.nextElementSibling
      )
        if (peer.matches(node)) visit(peer, buffer, plane);
    } else visit(board, buffer, plane);
    // Do not draw a partial sample when the paint budget is exceeded.
    if (remaining <= 0) {
      copies.clear();
      buffer.replaceChildren();
    }
    plane.replaceChildren(buffer);
    onPaint(!!plane.childElementCount);
  }
  const schedule = () => {
    if (visible && !frame) frame = requestAnimationFrame(paint);
  };
  const observer = new MutationObserver((changes) => {
    if (frame || !visible) return;
    const moves = new Map<HTMLElement, PaintCopy>();
    for (const { target, attributeName } of changes) {
      if (
        !(target instanceof Element) ||
        target.closest("[data-liquid-glass]") ||
        (target !== owner &&
          !(
            target.compareDocumentPosition(owner) &
            Node.DOCUMENT_POSITION_FOLLOWING
          ))
      )
        continue;
      const copy = target instanceof HTMLElement && copies.get(target);
      if (
        attributeName !== "style" ||
        !copy ||
        !(target instanceof HTMLElement) ||
        paintKey(target) !== copy.key
      ) {
        schedule();
        return;
      }
      moves.set(target, copy);
    }
    for (const [source, { item, origin }] of Array.from(moves)) {
      Object.assign(item.style, projection(source, origin));
      item.style.backgroundPosition =
        getComputedStyle(source).backgroundPosition;
    }
  });
  observer.observe(root, {
    subtree: true,
    attributes: true,
    childList: true,
    attributeFilter: [
      "style",
      "class",
      "data-pattern",
      "data-glass-stage",
      "src",
      "d",
      "fill",
      "stroke",
    ],
  });
  let measured = false;
  const size = new ResizeObserver(() => {
    // The first delivery reports the initial box, which the first paint
    // already measures. Rebuilding on that delivery doubles the work.
    if (measured) schedule();
    measured = true;
  });
  size.observe(root);
  const viewport =
    typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(
          ([entry]) => {
            if (entry.isIntersecting === visible) return;
            visible = entry.isIntersecting;
            if (visible) paint();
            else {
              copies.clear();
              plane.replaceChildren();
              onPaint(false);
            }
          },
          { rootMargin: "160px" },
        )
      : undefined;
  viewport?.observe(owner);
  const releaseScroll = listenRuntime(root, "scroll", schedule, true);
  if (visible) paint();
  return () => {
    observer.disconnect();
    size.disconnect();
    viewport?.disconnect();
    releaseScroll();
    cancelAnimationFrame(frame);
    plane.replaceChildren();
  };
}

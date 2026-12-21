import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
const svgNamespace = "http://www.w3.org/2000/svg";
const thumbnailElements = new Set(
  "svg title desc defs g symbol use path rect circle ellipse line polyline polygon text tspan image linearGradient radialGradient stop clipPath mask pattern filter feGaussianBlur feOffset feFlood feComposite feMerge feMergeNode feColorMatrix feBlend".split(
    " ",
  ),
);
const thumbnailAttributes = new Set(
  "id width height x y x1 x2 y1 y2 cx cy r rx ry fx fy d points viewBox preserveAspectRatio transform opacity fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linejoin stroke-linecap stroke-dasharray stroke-dashoffset clip-path clip-rule mask maskUnits maskContentUnits gradientUnits gradientTransform spreadMethod offset stop-color stop-opacity filter filterUnits in in2 result stdDeviation dx dy flood-color flood-opacity operator mode type values font-family font-size font-weight font-style text-anchor dominant-baseline text-decoration letter-spacing textLength lengthAdjust patternUnits patternTransform".split(
    " ",
  ),
);

export function sanitizeEpisodeThumbnailSvg(
  rawSvg: string | undefined,
): string | undefined {
  if (!rawSvg || rawSvg.length > 160_000 || /<!DOCTYPE/i.test(rawSvg)) return;
  try {
    let invalid = false;
    // The XML parser tolerates stray text outside the document element. Put
    // the input in a wrapper so leading/trailing garbage is validated too.
    const source = rawSvg.trim().replace(/^<\?xml\s[^?]*\?>/, "");
    const parsed = new DOMParser({
      errorHandler: () => {
        invalid = true;
      },
    }).parseFromString(
      "<thumbnail>" + source + "</thumbnail>",
      "image/svg+xml",
    );
    let root: Element | undefined;
    for (
      let node = parsed.documentElement.firstChild;
      node;
      node = node.nextSibling
    ) {
      if (
        node.nodeType === 8 ||
        (node.nodeType === 3 && !node.nodeValue?.trim())
      )
        continue;
      if (root || node.nodeType !== 1) return;
      root = node as Element;
    }
    if (
      invalid ||
      !root ||
      root.tagName !== "svg" ||
      (root.namespaceURI && root.namespaceURI !== svgNamespace)
    )
      return;
    const clean = parsed.implementation.createDocument(
      svgNamespace,
      "svg",
      null,
    );
    // Rebuild inert drawing primitives. Stylesheets, animation, foreign namespaces
    // and external resources never cross the local thumbnail boundary.
    function copy(element: Element, target: Element) {
      for (let i = 0; i < element.attributes.length; i++) {
        const { name: key, value } = element.attributes.item(i)!;
        if (key === "href" || key === "xlink:href") {
          const fragment = /^#[\w.-]+$/.test(value);
          const raster =
            element.tagName === "image" &&
            /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]{1,8192}$/i.test(
              value,
            );
          if (fragment || raster) target.setAttribute("href", value);
        } else if (thumbnailAttributes.has(key)) {
          if (/javascript\s*:|data\s*:|[\\@;]/i.test(value)) continue;
          if (
            /(?:url|var)\s*\(|\/\*/i.test(value) &&
            !/^url\(#[\w.-]+\)$/.test(value)
          )
            continue;
          target.setAttribute(key, value);
        }
      }
      for (let child = element.firstChild; child; child = child.nextSibling) {
        if (child.nodeType === 3 || child.nodeType === 4) {
          target.appendChild(clean.createTextNode(child.nodeValue ?? ""));
        } else if (child.nodeType === 1) {
          const el = child as Element;
          if (
            !thumbnailElements.has(el.tagName) ||
            (el.namespaceURI && el.namespaceURI !== svgNamespace)
          )
            continue;
          const next = clean.createElementNS(svgNamespace, el.tagName);
          copy(el, next);
          target.appendChild(next);
        }
      }
    }
    copy(root, clean.documentElement);
    const svg = new XMLSerializer().serializeToString(clean.documentElement);
    if (svg.length <= 48_000 && new TextEncoder().encode(svg).length <= 48_000)
      return svg;
  } catch {
    // A damaged or excessively deep image must not prevent archiving the design.
  }
}

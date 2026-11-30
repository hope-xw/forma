import {
  assetHash,
  decodeBase64,
  maxEncodedAssetLength,
} from "../domain/asset-bytes";
import type { ImageAsset } from "../domain/images";
import { inspectImageBytes } from "../infrastructure/design-import/image";

/** Measure viewport visibility before exposing hidden variants to the layer compiler. */
export function measureViewportVariants(
  frame: HTMLIFrameElement,
  root: HTMLElement,
  css: string,
) {
  const thresholds = new Set([1]);
  for (const condition of css.matchAll(/@media\b([^{]+)/gi))
    for (const match of condition[1].matchAll(
      /(?:min|max)-width\s*:\s*(\d+)px/gi,
    )) {
      const width =
        Number(match[1]) + (match[0].toLowerCase().startsWith("max") ? 1 : 0);
      if (width > 1 && width <= 10000) thresholds.add(width);
    }
  const starts = [...thresholds].sort((a, b) => a - b);
  if (starts.length === 1) return;
  if (starts.length > 16) throw Error("HTML 视口区间超过 16 个");
  const els = Array.from(root.querySelectorAll<HTMLElement>("*")).filter(
    (el) => el.namespaceURI === "http://www.w3.org/1999/xhtml",
  );
  const view = root.ownerDocument.defaultView!;
  const ranges = new Map<Element, { min: number; max?: number }[]>();
  const observed = new Map<HTMLElement, string[]>();
  const original = frame.style.width;
  try {
    for (const width of starts) {
      frame.style.width = width + "px";
      for (const el of els) {
        const displays = observed.get(el) ?? [];
        displays.push(view.getComputedStyle(el).display);
        observed.set(el, displays);
      }
    }
  } finally {
    frame.style.width = original;
  }
  for (const [el, displays] of observed) {
    if (!displays.includes("none") || displays.every((d) => d === "none"))
      continue;
    const visible = [];
    for (const [i, width] of starts.entries())
      if (displays[i] !== "none")
        visible.push({
          min: i === 0 ? 0 : width,
          max: starts[i + 1] === undefined ? undefined : starts[i + 1] - 1,
        });
    ranges.set(el, visible);
    if (view.getComputedStyle(el).display === "none")
      el.style.setProperty(
        "display",
        displays.find((d) => d !== "none")!,
        "important",
      );
  }
  return ranges;
}

/** Give textual generated boxes real measurable elements in the disposable iframe. */
export function materializeGeneratedContent(root: HTMLElement, css: string) {
  if (!/::?(before|after)\b/i.test(css)) return;
  const doc = root.ownerDocument,
    view = doc.defaultView!;
  const suppress = doc.createElement("style");
  const replacements: { host: Element; before: boolean; span: HTMLElement }[] =
    [];
  for (const host of [root, ...root.querySelectorAll("*")]) {
    if (host.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
    for (const side of ["before", "after"]) {
      const cs = view.getComputedStyle(host, "::" + side);
      if (!/^"[\s\S]*"$/.test(cs.content) || cs.display === "none") continue;
      const span = doc.createElement("span");
      span.textContent = cs.content.slice(1, -1).replace(/\\(["\\])/g, "$1");
      for (const key of Array.from(cs))
        span.style.setProperty(key, cs.getPropertyValue(key));
      replacements.push({ host, before: side === "before", span });
    }
  }
  suppress.textContent = "*::before,*::after{content:none!important}";
  doc.head.append(suppress);
  for (const r of replacements)
    if (r.before) r.host.prepend(r.span);
    else r.host.append(r.span);
}
export async function localizeInlineBitmaps(
  root: HTMLElement,
  known: Record<string, ImageAsset>,
) {
  const images = { ...known },
    cached = new Map(Object.entries(known).map(([id, img]) => [img.data, id]));
  const view = root.ownerDocument.defaultView!;
  for (const el of root.querySelectorAll("*")) {
    const data =
      el.localName === "img"
        ? el.getAttribute("src")
        : view
            .getComputedStyle(el)
            .backgroundImage?.match(
              /url\(["']?(data:image\/[^"')]+)["']?\)/i,
            )?.[1];
    if (
      !data ||
      !/^data:image\/(?:png|jpeg|webp|gif);base64,/i.test(data) ||
      cached.has(data)
    )
      continue;
    if (data.length > maxEncodedAssetLength)
      throw Error("内嵌图像超出文件大小限制");
    const bytes = decodeBase64(data),
      info = inspectImageBytes(bytes);
    if (!data.startsWith("data:image/" + info.mime + ";base64,"))
      throw Error("图片编码与声明不符");
    const id = "img-" + (await assetHash(bytes));
    images[id] = {
      name: el.getAttribute("alt") || "HTML 图像",
      width: info.width,
      height: info.height,
      data,
    };
    cached.set(data, id);
  }
  return images;
}

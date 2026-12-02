import { DOMParser } from "@xmldom/xmldom";
import { z } from "zod";
import { iconToInlineSvg, searchIcons, svgHexColor } from "./icon-library";
import { pinnedAssetRequest, readLimited } from "./media-assets";
import type {
  IconResolveRequest,
  IconResolveResult,
  ResolvedIconItem,
} from "./qa/types";

const namespace = "http://www.w3.org/2000/svg";
const shapes = new Set(
  "path rect circle ellipse line polygon polyline".split(" "),
);
const containers = new Set(
  "svg g defs clipPath mask linearGradient radialGradient stop".split(" "),
);
const presentation = new Set(
  "fill stroke color opacity fill-opacity stroke-opacity stroke-width stroke-dasharray stroke-dashoffset stroke-miterlimit stroke-linecap stroke-linejoin fill-rule clip-rule clip-path mask stop-color stop-opacity".split(
    " ",
  ),
);
const attributes = new Set(
  (
    "id viewBox width height x y x1 x2 y1 y2 cx cy r rx ry fx fy d points transform " +
    "fill stroke color opacity fill-opacity stroke-opacity stroke-width stroke-dasharray stroke-dashoffset stroke-miterlimit " +
    "stroke-linecap stroke-linejoin fill-rule clip-rule clip-path mask gradientTransform gradientUnits spreadMethod " +
    "offset stop-color stop-opacity preserveAspectRatio vector-effect"
  ).split(" "),
);

export function sanitizeSvgMarkup(svg: string): string {
  if (!svg || svg.length > 2_000_000 || /<!DOCTYPE|<!ENTITY/i.test(svg))
    throw Error("SVG 声明或大小无效");
  let invalid = false;
  const doc = new DOMParser({
    errorHandler: () => {
      invalid = true;
    },
  }).parseFromString(svg, "image/svg+xml");
  const root = doc?.documentElement;
  if (
    invalid ||
    root?.tagName !== "svg" ||
    (root.namespaceURI && root.namespaceURI !== namespace)
  )
    throw Error("需要有效的 SVG 根元素");
  let visibleShapes = 0;
  function serialize(el: Element, depth: number, visible: boolean): string {
    if (depth > 64) throw Error("SVG 嵌套过深");
    const tag = el.tagName;
    if (
      (el.namespaceURI && el.namespaceURI !== namespace) ||
      (tag === "svg" && depth) ||
      (!containers.has(tag) && !shapes.has(tag))
    )
      return "";
    visible = visible && !["defs", "mask", "clipPath"].includes(tag);
    if (visible && shapes.has(tag)) visibleShapes++;
    let output = "<" + tag + (depth ? "" : ' xmlns="' + namespace + '"');
    const values = new Map<string, string>();
    for (let i = 0; i < el.attributes.length; i++) {
      const attr = el.attributes.item(i);
      if (attr && attributes.has(attr.name))
        values.set(attr.name, attr.value.trim());
    }
    for (const declaration of (el.getAttribute("style") ?? "").split(";")) {
      const index = declaration.indexOf(":");
      const name = declaration.slice(0, index).trim();
      if (index > 0 && presentation.has(name))
        values.set(name, declaration.slice(index + 1).trim());
    }
    for (const [name, value] of values) {
      // Rebuild known attributes from literals or a local paint fragment. No external CSS or URL syntax survives.
      if (
        !/^[\w \t\n\r.,%#+()\-]*$/.test(value) ||
        (/url\s*\(/i.test(value) && !/^url\(#[a-z_][\w.-]*\)$/i.test(value))
      )
        continue;
      output += ` ${name}="${value}"`;
    }
    output += ">";
    for (let child = el.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 1)
        output += serialize(child as Element, depth + 1, visible);
    }
    return output + "</" + tag + ">";
  }
  const safe = serialize(root, 0, true);
  if (!visibleShapes) throw Error("SVG 缺少可用图形");
  return safe;
}

const packs = {
  outline: ["lucide", "tabler", "mingcute", "ri", "solar"],
  duotone: ["solar", "ph", "mingcute"],
  "color-badge": ["fluent-emoji-flat", "noto", "twemoji", "streamline-emojis"],
};
type Options = {
  allowNetwork?: boolean;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
};
const cache = new Map<string, string | string[]>();
const transports = new WeakMap<typeof fetch, number>();
let nextTransport = 0;
function remember<T extends string | string[]>(key: string, value: T) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > 256) cache.delete(cache.keys().next().value!);
  return value;
}
function cached(key: string) {
  const value = cache.get(key);
  if (value !== undefined) return remember(key, value);
}
export async function resolveIconifyIcons(
  request: IconResolveRequest,
  options: Options = {},
): Promise<IconResolveResult> {
  options.signal?.throwIfAborted();
  const count = Math.min(16, Math.max(1, Math.floor(request.count || 1)));
  let local: ReturnType<typeof searchIcons> | undefined;
  const localIcons = () => (local ??= searchIcons(request.query, count));
  const fallback = () => {
    const matches = localIcons();
    const items = (matches.length ? matches : [{ name: "box" }]).map(
      ({ name }) => ({
        id: "lucide:" + name,
        name,
        source: "lucide-local" as const,
        svg: iconToInlineSvg(name, request)!,
      }),
    );
    return { items, source: items[0].source };
  };
  if (options.allowNetwork === false || !request.query.trim())
    return fallback();
  const fetcher = options.fetchImpl ?? fetch;
  if (!transports.has(fetcher)) transports.set(fetcher, ++nextTransport);
  const keyFor = (url: URL) => transports.get(fetcher) + ":" + url.href;
  const origin = "https://api.iconify.design";
  const timeout = AbortSignal.timeout(6000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;
  async function read(url: URL) {
    if (url.origin !== origin) throw Error("Iconify 地址无效");
    signal.throwIfAborted();
    const init: RequestInit = {
      redirect: "error",
      credentials: "omit",
      signal,
    };
    const res =
      fetcher === globalThis.fetch
        ? await pinnedAssetRequest(url, init)
        : await fetcher(url.href, init);
    if (res.redirected || !res.ok) {
      await res.body?.cancel();
      throw Error("Iconify 请求失败");
    }
    return (await readLimited(res, 512 * 1024)).toString("utf8");
  }
  try {
    const preferred =
      request.pack && /^[a-z0-9-]+$/.test(request.pack)
        ? [request.pack]
        : packs[request.style ?? "outline"];
    const search = new URL("/search", origin);
    search.searchParams.set(
      "query",
      /[\u3400-\u9fff]/.test(request.query) && localIcons()[0]
        ? localIcons()[0].name
        : request.query.trim(),
    );
    search.searchParams.set("prefixes", preferred.join(","));
    search.searchParams.set("limit", String(Math.max(32, count)));
    const key = keyFor(search) + ":" + (request.style ?? "outline");
    const previous = cached(key);
    let ids = Array.isArray(previous) ? previous : undefined;
    if (!ids) {
      ids = z
        .object({ icons: z.array(z.string()) })
        .parse(JSON.parse(await read(search)))
        .icons.filter(
          (id) =>
            /^[a-z0-9-]+:[a-z0-9-]+$/.test(id) &&
            preferred.includes(id.split(":")[0]),
        )
        .sort(
          (a, b) =>
            (request.style === "duotone"
              ? Number(b.includes("duotone")) - Number(a.includes("duotone"))
              : 0) ||
            preferred.indexOf(a.split(":")[0]) -
              preferred.indexOf(b.split(":")[0]),
        );
      if (ids.length) remember(key, ids);
    }
    const items: ResolvedIconItem[] = [];
    for (const id of new Set(ids.slice(0, count + 2))) {
      const [pack, name] = id.split(":");
      const url = new URL("/" + pack + "/" + name + ".svg", origin);
      const color = svgHexColor(request.color);
      if (color) url.searchParams.set("color", color);
      const size = Math.max(1, Math.min(1024, Math.round(request.size || 24)));
      url.searchParams.set("height", String(size));
      url.searchParams.set("width", String(size));
      const key = keyFor(url),
        saved = cached(key);
      try {
        const svg =
          typeof saved === "string"
            ? saved
            : remember(key, sanitizeSvgMarkup(await read(url)));
        items.push({ id, name, svg, source: "iconify" });
      } catch {
        if (signal.aborted) break;
      }
      if (items.length === count) break;
    }
    options.signal?.throwIfAborted();
    if (items.length) return { items, source: "iconify" };
  } catch {
    options.signal?.throwIfAborted();
  }
  return fallback();
}

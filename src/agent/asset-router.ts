import { createHash } from "node:crypto";
import { generateColorBadgeSvg } from "./color-svg-templates";
import { resolveIconifyIcons, sanitizeSvgMarkup } from "./iconify-client";
import {
  createProceduralBackdropAsset,
  localizeImageUrl,
  searchStockImages,
  MIN_STOCK_RELEVANCE,
} from "./media-assets";
import type { ImageAsset } from "../domain/images";
import type {
  IconResolverFn,
  VisualAssetResolverFn,
  VisualAssetResolveRequest,
  VisualAssetResolveResult,
} from "./qa/types";

interface RouterDependencies {
  usedAssetIds?: Set<string>;
  allowNetwork?: boolean;
  fetchImpl?: typeof fetch;
  generateBitmap?: (
    input: {
      prompt: string;
      aspectRatio?: VisualAssetResolveRequest["aspectRatio"];
    },
    options: { signal: AbortSignal },
  ) => Promise<{ assetId: string; asset: ImageAsset } | null>;
  generateVector?: (
    input: { prompt: string; style?: string },
    options: { signal: AbortSignal },
  ) => Promise<{ svg: string } | null>;
}

export function createVisualAssetRouter(deps: RouterDependencies = {}) {
  async function vector(prompt: string, signal: AbortSignal) {
    signal.throwIfAborted();
    try {
      const result = await deps.generateVector?.(
        { prompt, style: "vector_illustration" },
        { signal },
      );
      signal.throwIfAborted();
      if (result) return sanitizeSvgMarkup(result.svg);
    } catch {
      signal.throwIfAborted();
    }
  }
  const resolveIcon: IconResolverFn = async (request, signal) => {
    if (request.style !== "color-badge")
      return resolveIconifyIcons(request, { ...deps, signal });
    const svg = await vector(
      [
        request.query,
        "Multicolor rounded badge",
        request.color,
        request.accentColor,
      ]
        .filter(Boolean)
        .join(", "),
      signal,
    );
    if (svg)
      return {
        source: "recraft-svg",
        items: [
          {
            name: request.query,
            svg,
            source: "recraft-svg",
            id: "recraft:" + createHash("sha256").update(svg).digest("hex"),
          },
        ],
      };
    const badge = generateColorBadgeSvg({
      ...request,
      primaryColor: request.color,
    });
    return {
      source: "color-template",
      items: [
        { ...badge, id: "badge:" + badge.name, source: "color-template" },
      ],
    };
  };

  let nextPlaceholder = 0;
  type Download = ReturnType<typeof localizeImageUrl>;
  async function resolve(
    request: VisualAssetResolveRequest,
    signal: AbortSignal,
    used: Set<string>,
    pending: Map<string, Download>,
  ): Promise<VisualAssetResolveResult> {
    signal.throwIfAborted();
    const excluded = new Set(request.excludeAssetIds);
    function claim(id: string) {
      if (used.has(id) || excluded.has(id)) return false;
      used.add(id);
      return true;
    }
    const prompt = [request.subject, request.stylePrompt]
      .filter(Boolean)
      .join("\n");
    async function bitmap(): Promise<VisualAssetResolveResult | undefined> {
      try {
        const result = await deps.generateBitmap?.(
          { prompt, aspectRatio: request.aspectRatio },
          { signal },
        );
        signal.throwIfAborted();
        if (result && claim(result.assetId))
          return {
            kind: "bitmap",
            source: "aigc-bitmap",
            assetId: result.assetId,
            asset: result.asset,
          };
      } catch {
        signal.throwIfAborted();
      }
    }
    if (request.slotRole === "illustration") {
      const svg = await vector(prompt, signal);
      if (svg) return { kind: "svg", source: "recraft-svg", svg };
      return (
        (await bitmap()) ?? {
          kind: "svg",
          source: "color-template",
          svg: generateColorBadgeSvg({ query: request.subject }).svg,
        }
      );
    }
    const product =
      request.slotRole === "product_photo" ||
      request.slotRole === "hero_banner";
    if (product && request.preferAigc !== false) {
      const image = await bitmap();
      if (image) return image;
    }
    const checked = new Set<string>();
    const query = request.subject;
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(10_000)]);
    const network = {
      allowNetwork: deps.allowNetwork,
      fetchImpl: deps.fetchImpl,
      signal: deadline,
    };
    // Search the bundled catalog before contacting a stock service. Cache in-flight bytes within a batch.
    for (const remote of deps.allowNetwork === false
      ? [false]
      : [false, true]) {
      if (deadline.aborted) break;
      const candidates = await searchStockImages(query, {
        ...network,
        allowNetwork: remote,
        excludeUrls: checked,
        limit: Math.min(80, 8 + used.size + excluded.size),
      });
      for (const candidate of candidates) {
        if (deadline.aborted) break;
        if (
          candidate.relevanceScore < MIN_STOCK_RELEVANCE ||
          checked.has(candidate.url) ||
          excluded.has(candidate.id) ||
          excluded.has(candidate.url)
        )
          continue;
        checked.add(candidate.url);
        let download = pending.get(candidate.url);
        if (!download) {
          download = localizeImageUrl(candidate.url, {
            ...network,
            strict: true,
            name: candidate.title,
          });
          pending.set(candidate.url, download);
        }
        try {
          const image = await download;
          signal.throwIfAborted();
          if (claim(image.assetId))
            return {
              kind: "bitmap",
              source: "stock",
              assetId: image.assetId,
              asset: image.asset,
              url: candidate.url,
              relevanceScore: candidate.relevanceScore,
            };
        } catch {
          signal.throwIfAborted();
        }
      }
    }
    signal.throwIfAborted();
    if (!product) {
      const image = await bitmap();
      if (image) return image;
    }
    // A real local asset lets the canvas QA associate the placeholder with its image node.
    const replacement = createProceduralBackdropAsset(
      request.subject + " " + nextPlaceholder++,
      { name: "占位 · " + request.subject },
    );
    return {
      kind: "placeholder",
      source: "placeholder",
      placeholder: true,
      relevanceScore: 0,
      note: "未找到主题匹配且未使用的图片",
      ...(claim(replacement.assetId) ? replacement : {}),
    };
  }

  const resolveAsset: VisualAssetResolverFn = (request, signal) =>
    resolve(request, signal, deps.usedAssetIds ?? new Set(), new Map());
  async function resolveBatch(
    items: VisualAssetResolveRequest[],
    signal: AbortSignal,
  ) {
    signal.throwIfAborted();
    const used = deps.usedAssetIds ?? new Set<string>(),
      pending = new Map<string, Download>();
    const results: VisualAssetResolveResult[] = [];
    let next = 0;
    async function worker() {
      while (next < items.length) {
        const i = next++;
        results[i] = await resolve(items[i], signal, used, pending);
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(4, items.length) }, worker),
    );
    return results;
  }
  return { resolveIcon, resolveAsset, resolveBatch };
}

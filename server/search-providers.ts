import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";
import {
  maskImageApiKey,
  validateImageEndpoint,
} from "../src/agent/image-providers";
import { pinnedAssetRequest, readLimited } from "../src/agent/media-assets";
import type {
  FetchReferenceResponse,
  WebSearchItem,
  WebSearchResponse,
} from "../src/agent/qa/types";

const provider = z.enum(["tavily", "brave", "exa"]);
export type SearchProviderId = z.infer<typeof provider>;
export function validatePublicHttpsUrl(rawUrl: string): URL {
  return validateImageEndpoint(rawUrl, "openai-image");
}
const endpoint = z
  .string()
  .max(2048)
  .refine((raw) => {
    try {
      const url = validatePublicHttpsUrl(raw);
      return !url.search && !url.hash;
    } catch {
      return false;
    }
  }, "需要公开 HTTPS 接口地址");
const credentialSchema = z.strictObject({
  apiKey: z.string().trim().min(1).max(4096),
  baseUrl: endpoint.optional(),
});
const patchSchema = z.strictObject({
  enabled: z.boolean().optional(),
  activeProvider: provider.optional(),
  provider: credentialSchema.partial().extend({ id: provider }).optional(),
});
const configSchema = z.strictObject({
  enabled: z.boolean().default(false),
  activeProvider: provider.optional(),
  providers: z.partialRecord(provider, credentialSchema).default({}),
});
type SearchConfig = z.infer<typeof configSchema>;
export class SearchConfigStore {
  private readonly filename: string;
  constructor({
    configDir = process.env.FORMA_AGENT_CONFIG_DIR ??
      path.join(homedir(), ".forma"),
  }: { configDir?: string } = {}) {
    this.filename = path.join(configDir, "search-providers.json");
  }
  getResolvedConfig(): SearchConfig {
    try {
      return configSchema.parse(
        JSON.parse(readFileSync(this.filename, "utf8")),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        return configSchema.parse({});
      throw Error("搜索配置文件无效或不可读");
    }
  }
  getStatus() {
    const { enabled, activeProvider, providers } = this.getResolvedConfig();
    const masked = (id: SearchProviderId) => ({
      configured: !!providers[id]?.apiKey,
      maskedKey: maskImageApiKey(providers[id]?.apiKey ?? ""),
      baseUrl: providers[id]?.baseUrl,
    });
    return {
      enabled,
      activeProvider,
      presets: provider.options.map((id) => ({
        id,
        name: { tavily: "Tavily", brave: "Brave Search", exa: "Exa" }[id],
      })),
      providers: {
        tavily: masked("tavily"),
        brave: masked("brave"),
        exa: masked("exa"),
      },
    };
  }
  patch(input: unknown) {
    const { provider: entry, ...settings } = patchSchema.parse(input);
    const config = this.getResolvedConfig();
    if (entry) {
      const { id, ...fields } = entry;
      config.providers[id] = credentialSchema.parse({
        ...config.providers[id],
        ...fields,
      });
    }
    return this.save({ ...config, ...settings });
  }
  deleteProvider(rawId: string) {
    const id = provider.parse(rawId);
    const config = this.getResolvedConfig();
    delete config.providers[id];
    if (config.activeProvider === id)
      config.activeProvider = provider.options.find(
        (key) => config.providers[key],
      );
    if (!Object.keys(config.providers).length) config.enabled = false;
    return this.save(config);
  }
  updateConfig(patch: Partial<SearchConfig>) {
    const previous = this.getResolvedConfig();
    return this.save(
      configSchema.parse({
        ...previous,
        ...patch,
        providers: { ...previous.providers, ...patch.providers },
      }),
    );
  }
  private save(config: SearchConfig) {
    mkdirSync(path.dirname(this.filename), { recursive: true, mode: 0o700 });
    const temp = this.filename + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(temp, JSON.stringify(config), { flag: "wx", mode: 0o600 });
      renameSync(temp, this.filename);
    } finally {
      rmSync(temp, { force: true });
    }
    return this.getStatus();
  }
}

interface Options {
  store?: SearchConfigStore;
  config?: SearchConfig;
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}
function enabledConfig(options: Options) {
  const config = options.config
    ? configSchema.parse(options.config)
    : (options.store ?? new SearchConfigStore()).getResolvedConfig();
  if (!config.enabled) throw Error("联网搜索尚未开启");
  return config;
}
async function request(
  raw: string,
  init: RequestInit,
  options: Options,
  reference = false,
) {
  const timeout = AbortSignal.timeout(12_000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;
  let target = validatePublicHttpsUrl(raw);
  for (let hop = 0; ; hop++) {
    signal.throwIfAborted();
    const opts: RequestInit = {
      ...init,
      signal,
      credentials: "omit",
      redirect: "manual",
    };
    const response =
      options.fetchImpl && options.fetchImpl !== globalThis.fetch
        ? await options.fetchImpl(target.href, opts)
        : await pinnedAssetRequest(target, opts);
    if (response.redirected) {
      await response.body?.cancel();
      throw Error("不允许自动重定向");
    }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (hop === 3 || !location) throw Error("重定向无效或超过限制");
      const next = validatePublicHttpsUrl(new URL(location, target).href);
      if (
        !reference &&
        (next.origin !== target.origin ||
          (init.method === "POST" && ![307, 308].includes(response.status)))
      )
        throw Error("搜索接口重定向无效");
      target = next;
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw Error("联网请求 HTTP " + response.status);
    }
    return { response, url: target.href };
  }
}
const searchEndpoints = {
  tavily: ["https://api.tavily.com", "search"],
  brave: ["https://api.search.brave.com", "res/v1/web/search"],
  exa: ["https://api.exa.ai", "search"],
};
const rowSchema = z.object({
  title: z.string().nullish(),
  url: z.string(),
  content: z.string().nullish(),
  description: z.string().nullish(),
  text: z.string().nullish(),
  publishedDate: z.string().nullish(),
  published_date: z.string().nullish(),
});
export async function runWebSearch(
  query: string,
  options: Options & { maxResults?: number } = {},
): Promise<WebSearchResponse> {
  const config = enabledConfig(options);
  const id =
    config.activeProvider ??
    provider.options.find((id) => config.providers[id]);
  const profile = id && config.providers[id];
  if (!id || !profile) throw Error("尚未配置活动搜索服务");
  query = z.string().trim().min(1).max(4000).parse(query);
  const count = Math.min(20, Math.max(1, Math.floor(options.maxResults || 5)));
  const [base, route] = searchEndpoints[id];
  const url = validatePublicHttpsUrl(
    (profile.baseUrl || base).replace(/\/$/, "") + "/" + route,
  );
  const headers = new Headers({ accept: "application/json" });
  let body: string | undefined;
  if (id === "brave") {
    headers.set("X-Subscription-Token", profile.apiKey);
    url.searchParams.set("q", query);
    url.searchParams.set("count", String(count));
  } else {
    headers.set("content-type", "application/json");
    if (id === "exa") headers.set("x-api-key", profile.apiKey);
    body = JSON.stringify(
      id === "tavily"
        ? {
            api_key: profile.apiKey,
            query,
            max_results: count,
            search_depth: "basic",
          }
        : {
            query,
            numResults: count,
            contents: { text: { maxCharacters: 400 } },
          },
    );
  }
  const { response } = await request(
    url.href,
    { method: body ? "POST" : "GET", headers, body },
    options,
  );
  const payload: unknown = JSON.parse(
    (await readLimited(response, 2 * 1024 * 1024)).toString("utf8"),
  );
  const list = z.object({ results: z.array(z.unknown()) });
  const rows =
    id === "brave"
      ? (z.object({ web: list.optional() }).parse(payload).web?.results ?? [])
      : list.parse(payload).results;
  const results: WebSearchItem[] = [];
  for (const row of rows) {
    const item = rowSchema.safeParse(row).data;
    if (!item) continue;
    try {
      const url = validatePublicHttpsUrl(item.url).href;
      const date = item.publishedDate ?? item.published_date;
      results.push({
        title: cleanText(item.title || url).slice(0, 300),
        url,
        snippet: cleanText(
          item.content ?? item.description ?? item.text ?? "",
        ).slice(0, 400),
        ...(date ? { publishedDate: date } : {}),
      });
      if (results.length === count) break;
    } catch {
      /* Drop non-public references supplied by the provider. */
    }
  }
  return { query, provider: id, results };
}
function decodeEntities(text: string) {
  return text.replace(
    /&(amp|lt|gt|quot|apos|nbsp|#x[\da-f]+|#\d+);/gi,
    (_whole: string, name: string) => {
      const named: Record<string, string> = {
        amp: "&",
        lt: "<",
        gt: ">",
        quot: '"',
        apos: "'",
        nbsp: " ",
      };
      if (!name.startsWith("#")) return named[name.toLowerCase()];
      const cp =
        name[1].toLowerCase() === "x"
          ? parseInt(name.slice(2), 16)
          : Number(name.slice(1));
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : " ";
    },
  );
}
function cleanText(html: string) {
  return decodeEntities(html.replace(/<[^<>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}
const referenceLimit = 256 * 1024;
async function readReference(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("参考网页没有内容");
  const chunks: Uint8Array[] = [];
  let used = 0,
    truncated = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const part = value.subarray(0, referenceLimit - used);
      chunks.push(part);
      used += part.length;
      if (used === referenceLimit) {
        truncated =
          value.length > part.length ||
          Number(response.headers.get("content-length")) !== referenceLimit;
        await reader.cancel();
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }
  return { html: Buffer.concat(chunks, used).toString("utf8"), truncated };
}
export async function fetchReferenceSummary(
  rawUrl: string,
  options: Options = {},
): Promise<FetchReferenceResponse> {
  enabledConfig(options);
  const { response, url } = await request(
    rawUrl,
    {
      method: "GET",
      headers: { accept: "text/html,application/xhtml+xml,text/plain" },
    },
    options,
    true,
  );
  const type = response.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (
    type &&
    !["text/html", "application/xhtml+xml", "text/plain"].includes(type)
  ) {
    await response.body?.cancel();
    throw Error("参考地址须返回网页或文本");
  }
  const { html, truncated } = await readReference(response);
  const colors = new Map<string, number>();
  function collect(css: string) {
    for (const declaration of css.matchAll(
      /(?:^|[;{])\s*[-\w]+\s*:\s*([^;{}]+)/g,
    )) {
      for (const [value] of declaration[1].matchAll(
        /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])/gi,
      )) {
        const hex = value.toLowerCase();
        colors.set(hex, (colors.get(hex) ?? 0) + 1);
      }
    }
  }
  const body: string[] = [];
  let title = "",
    inHead = false,
    offset = 0;
  // Consume whole quoted attributes and raw-text elements so their contents cannot
  // become page text, a second tag or an inline CSS declaration.
  const tags =
    /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi;
  for (let tag; (tag = tags.exec(html));) {
    if (!inHead) body.push(html.slice(offset, tag.index));
    offset = tags.lastIndex;
    if (!tag[2]) continue;
    const name = tag[2].toLowerCase();
    if (name === "head") inHead = !tag[1];
    if (name === "body") inHead = false;
    if (tag[1]) continue;
    for (const attr of tag[3].matchAll(
      /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
    )) {
      if (attr[1].toLowerCase() === "style")
        collect(decodeEntities(attr[2] ?? attr[3] ?? attr[4] ?? ""));
    }
    if (!["script", "style", "title", "noscript", "template"].includes(name))
      continue;
    const end = new RegExp("</" + name + "\\s*>", "gi");
    end.lastIndex = offset;
    const closing = end.exec(html);
    const content = html.slice(offset, closing?.index ?? html.length);
    if (name === "style") collect(content);
    if (name === "title" && !title) title = cleanText(content);
    tags.lastIndex = offset = closing ? end.lastIndex : html.length;
  }
  if (!inHead) body.push(html.slice(offset));
  const text = decodeEntities(body.join(" ")).replace(/\s+/g, " ").trim();
  return {
    url,
    title: title.slice(0, 400),
    excerpt: text.slice(0, 2400),
    truncated: truncated || text.length > 2400,
    colors: [...colors]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([color]) => color),
  };
}

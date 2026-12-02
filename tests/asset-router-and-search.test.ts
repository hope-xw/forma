import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import test, { type TestContext } from "node:test";
import { AgentConfigStore } from "../server/agent-config-store";
import { inferModelCapabilities } from "../src/agent/capabilities";
import { ImageConfigStore } from "../server/image-config-store";
import {
  generateImageAsset,
  generateVectorSvg,
} from "../server/image-pipeline";
import {
  SearchConfigStore,
  fetchReferenceSummary,
  runWebSearch,
  validatePublicHttpsUrl,
  type SearchProviderId,
} from "../server/search-providers";
import { createVisualAssetRouter } from "../src/agent/asset-router";
import { generateColorBadgeSvg } from "../src/agent/color-svg-templates";
import {
  resolveIconifyIcons,
  sanitizeSvgMarkup,
} from "../src/agent/iconify-client";
import {
  findReusableImageProviderForChat,
  IMAGE_PROVIDER_PRESETS,
  listPublicImagePresets,
  type ImageProviderId,
} from "../src/agent/image-providers";
import {
  createProceduralBackdropAsset,
  MIN_STOCK_RELEVANCE,
  resolveMediaAssetsForHtml,
  searchStockImages,
} from "../src/agent/media-assets";

const png =
  "iVBORw0KGgoAAAANSUhEUgAAAA0AAAAHCAIAAABcElBNAAAAFUlEQVR4nGP0MFRkIAIwEaNoGKkDALAjAKhevskuAAAAAElFTkSuQmCC";
const bitmap = {
  assetId:
    "img-" +
    createHash("sha256").update(Buffer.from(png, "base64")).digest("hex"),
  asset: {
    name: "test",
    width: 13,
    height: 7,
    data: "data:image/png;base64," + png,
  },
};
const key = "mock-provider-key-1234";
const signal = new AbortController().signal;
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><script>alert(1)</script><path d="M0 0h20v20z" fill="#abcdff"/></svg>';
const emptyFetch: typeof fetch = async () => {
  throw Error("unexpected request");
};
function directory(t: TestContext) {
  const dir = mkdtempSync(path.join(tmpdir(), "forma-asset-router-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function profile(
  providerId: ImageProviderId,
  model = IMAGE_PROVIDER_PRESETS[providerId].models[0],
) {
  return {
    providerId,
    apiKey: key,
    model,
    baseUrl: IMAGE_PROVIDER_PRESETS[providerId].baseUrl,
  };
}

test("cold imports, stores, router and offline Lucide make zero network calls", (t) => {
  // Install the tripwires before module evaluation in a fresh Node process.
  const script = [
    'import dns from "node:dns/promises"; import http from "node:http"; import https from "node:https"; import {syncBuiltinESMExports} from "node:module";',
    'let calls=0; const forbidden=()=>{calls++;throw Error("cold network")}; globalThis.fetch=forbidden; dns.lookup=forbidden; http.request=forbidden; https.request=forbidden; syncBuiltinESMExports();',
    'const {SearchConfigStore}=await import("./server/search-providers.ts"); const {ImageConfigStore}=await import("./server/image-config-store.ts");',
    'const {createVisualAssetRouter}=await import("./src/agent/asset-router.ts");',
    'const configDir=process.argv[1]; const store=new SearchConfigStore({configDir}); if(store.getStatus().enabled) throw Error("search enabled");',
    'new ImageConfigStore({configDir}).getStatus([]); const router=createVisualAssetRouter({allowNetwork:false}); await router.resolveIcon({query:"home"},new AbortController().signal); if(calls) throw Error("unexpected networking");',
  ].join("\n");
  const dir = directory(t);
  execFileSync(process.execPath, [
    "--import",
    "tsx",
    "--input-type=module",
    "-e",
    script,
    dir,
  ]);
  assert.ok(!existsSync(path.join(dir, "search-providers.json")));
});

test("nine public presets and compatible chat keys resolve without rewriting secrets", (t) => {
  const configDir = directory(t),
    store = new ImageConfigStore({ configDir });
  assert.equal(listPublicImagePresets().length, 9);
  for (const [chatId, imageId] of Object.entries({
    gemini: "gemini-image",
    google: "gemini-image",
    qwen: "dashscope-wanx",
    dashscope: "dashscope-wanx",
    aliyun: "dashscope-wanx",
    openai: "openai-image",
    doubao: "volc-doubao",
    ark: "volc-doubao",
    volcengine: "volc-doubao",
    siliconflow: "siliconflow-image",
  })) {
    const chatProfiles = [{ providerId: chatId, apiKey: key }];
    assert.equal(findReusableImageProviderForChat(chatId), imageId);
    const p = store.resolveEffectiveProfile({ chatProfiles });
    assert.equal(p?.providerId, imageId);
    assert.equal(p?.apiKey, key);
    assert.equal(p?.reusedFromChatProvider, chatId);
    const status = store.getStatus(chatProfiles);
    assert.ok(status.configured);
    assert.deepEqual(status.reusableChatImageProviders, [imageId]);
    assert.doesNotMatch(JSON.stringify(status), new RegExp(key));
    assert.equal(
      store.resolveEffectiveProfile({ preferVector: true, chatProfiles }),
      null,
    );
  }
  const filename = path.join(configDir, "image-providers.json");
  assert.ok(!existsSync(filename));
  const chatProfiles = [
    {
      providerId: "qwen",
      apiKey: key,
      baseUrl: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    },
  ];
  assert.equal(
    store.resolveEffectiveProfile({ chatProfiles })?.baseUrl,
    "https://dashscope-intl.aliyuncs.com/api/v1",
  );
  assert.equal(
    store.resolveEffectiveProfile({
      chatProfiles: [{ ...chatProfiles[0], enabled: false }],
    }),
    null,
  );
  assert.equal(
    store.resolveEffectiveProfile({
      chatProfiles: [{ ...chatProfiles[0], baseUrl: "https://other.example" }],
    }),
    null,
  );
  store.setAutoReuseChatKey(false);
  const reopened = new ImageConfigStore({ configDir });
  assert.equal(reopened.resolveEffectiveProfile({ chatProfiles }), null);
  assert.equal(statSync(filename).mode & 0o777, 0o600);
  assert.ok(!readFileSync(filename, "utf8").includes(key));
  reopened.setAutoReuseChatKey(true);
  const vector = reopened.createProfile(profile("recraft-vector"));
  const image = reopened.createProfile(profile("gemini-image"));
  assert.equal(store.resolveEffectiveProfile({ chatProfiles })?.id, image.id);
  assert.equal(
    store.resolveEffectiveProfile({ preferVector: true, chatProfiles })?.id,
    vector.id,
  );
  assert.equal(
    store.resolveEffectiveProfile({ profileId: "invalid", chatProfiles }),
    null,
  );
});

test("the existing image-generation entry point discovers a saved chat key after restart", async (t) => {
  const configDir = directory(t);
  const chat = new AgentConfigStore({ configDir, env: {} });
  chat.createProfile({
    providerId: "qwen",
    providerName: "通义千问",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    apiKey: key,
    protocol: "openai-chat",
    selectedModel: "qwen-plus",
    models: [],
    capabilities: inferModelCapabilities("qwen", "openai-chat", "qwen-plus"),
  });
  const store = new ImageConfigStore({ configDir });
  assert.equal(store.getStatus().activeProfile?.providerId, "dashscope-wanx");
  const generated = await generateImageAsset(
    { prompt: "车厘子礼盒" },
    {
      store,
      fetchImpl: async (raw, init) => {
        assert.equal(
          new URL(String(raw)).origin,
          "https://dashscope.aliyuncs.com",
        );
        assert.equal(
          new Headers(init?.headers).get("authorization"),
          "Bearer " + key,
        );
        return Response.json({ output: { results: [{ b64_json: png }] } });
      },
    },
  );
  assert.equal(generated.assetId, bitmap.assetId);
  assert.equal(existsSync(path.join(configDir, "image-providers.json")), false);
});

test("Gemini and Imagen send the correct authenticated protocol using a reused key", async (t) => {
  const store = new ImageConfigStore({ configDir: directory(t) });
  for (const model of ["gemini-2.5-flash-image", "imagen-3.0-generate-002"]) {
    const imagen = model.startsWith("imagen");
    const result = await generateImageAsset(
      { prompt: "春日", aspectRatio: "4:3" },
      {
        ...(imagen
          ? { profile: profile("gemini-image", model) }
          : { store, chatProfiles: [{ providerId: "gemini", apiKey: key }] }),
        fetchImpl: async (raw, init) => {
          assert.equal(
            String(raw),
            profile("gemini-image").baseUrl +
              "/models/" +
              model +
              (imagen ? ":predict" : ":generateContent"),
          );
          assert.equal(init?.method, "POST");
          assert.equal(new Headers(init?.headers).get("x-goog-api-key"), key);
          assert.deepEqual(
            JSON.parse(String(init?.body)),
            imagen
              ? {
                  instances: [{ prompt: "春日" }],
                  parameters: { sampleCount: 1, aspectRatio: "4:3" },
                }
              : {
                  contents: [{ parts: [{ text: "春日" }] }],
                  generationConfig: { responseModalities: ["IMAGE"] },
                },
          );
          return Response.json(
            imagen
              ? { predictions: [{ bytesBase64Encoded: png }] }
              : {
                  candidates: [
                    {
                      content: {
                        parts: [
                          { text: "OK" },
                          { inlineData: { data: png, mimeType: "image/png" } },
                        ],
                      },
                    },
                  ],
                },
          );
        },
      },
    );
    assert.equal(result.assetId, bitmap.assetId);
    assert.equal(result.asset.data, bitmap.asset.data);
  }
});

test("Wanx handles URL and inline images, validates CDN URLs and scopes credentials", async () => {
  for (const source of [
    "https://cdn.example/item.png",
    png,
    bitmap.asset.data,
    "https://127.0.0.1/private",
  ]) {
    let calls = 0;
    const job = generateImageAsset(
      { prompt: "灯笼", width: 1280, height: 960 },
      {
        profile: profile("dashscope-wanx"),
        fetchImpl: async (raw, init) => {
          calls++;
          if (calls === 1) {
            assert.equal(
              String(raw),
              profile("dashscope-wanx").baseUrl +
                "/services/aigc/multimodal-generation/generation",
            );
            assert.equal(
              new Headers(init?.headers).get("authorization"),
              "Bearer " + key,
            );
            assert.deepEqual(JSON.parse(String(init?.body)), {
              model: "wan2.7-image-pro",
              input: {
                messages: [{ role: "user", content: [{ text: "灯笼" }] }],
              },
              parameters: { watermark: false, size: "1280*960" },
            });
            return Response.json({
              output: {
                choices: [
                  {
                    message: {
                      content: [{ text: "image" }, { image: source }],
                    },
                  },
                ],
              },
            });
          }
          assert.equal(String(raw), source);
          assert.equal(new Headers(init?.headers).get("authorization"), null);
          return new Response(Buffer.from(png, "base64"));
        },
      },
    );
    if (source.includes("127.0")) {
      await assert.rejects(job);
      assert.equal(calls, 1);
    } else assert.equal((await job).assetId, bitmap.assetId);
  }
});

test("Recraft accepts SVG text, base64 and public URL, falls back only for unsupported endpoints", async () => {
  for (const mode of ["svg", "b64_json", "url", "official"]) {
    let calls = 0;
    const result = await generateVectorSvg(
      { prompt: "red gift" },
      {
        profile: profile("recraft-vector"),
        fetchImpl: async (raw, init) => {
          calls++;
          if (String(raw).endsWith("vectors/generate")) {
            assert.deepEqual(JSON.parse(String(init?.body)), {
              prompt: "red gift",
              style: "vector_illustration",
            });
            assert.equal(
              new Headers(init?.headers).get("authorization"),
              "Bearer " + key,
            );
            if (mode === "official") return new Response(null, { status: 404 });
            return Response.json({
              data: [
                {
                  [mode]:
                    mode === "svg"
                      ? svg
                      : mode === "url"
                        ? "https://cdn.example/badge.svg"
                        : Buffer.from(svg).toString("base64"),
                },
              ],
            });
          }
          if (mode === "official") {
            assert.ok(String(raw).endsWith("images/generations"));
            assert.deepEqual(JSON.parse(String(init?.body)), {
              prompt: "red gift",
              style: "vector_illustration",
              model: "recraftv3",
              response_format: "b64_json",
            });
            return Response.json({ data: [{ svg }] });
          }
          assert.equal(new Headers(init?.headers).get("authorization"), null);
          return new Response(svg);
        },
      },
    );
    assert.deepEqual(
      [result.providerId, result.model],
      ["recraft-vector", "recraftv3"],
    );
    assert.match(result.svg, /<path/);
    assert.doesNotMatch(result.svg, /script/);
    assert.equal(calls, ["url", "official"].includes(mode) ? 2 : 1);
  }
  let calls = 0;
  await assert.rejects(
    generateVectorSvg(
      { prompt: "gift" },
      {
        profile: profile("recraft-vector"),
        fetchImpl: async () => {
          calls++;
          return new Response(null, { status: 503 });
        },
      },
    ),
  );
  assert.equal(calls, 1);
});

test("SVG sanitizer retains local gradients and drops executable and external resources", () => {
  const safe = sanitizeSvgMarkup(
    '<svg onload="unsafe()"><defs><linearGradient id="warm"><stop stop-color="#ff0"/></linearGradient></defs><foreignObject><div/></foreignObject><iframe/><object/><embed/><image href="https://external.example/image"/><g><script>evil()</script><path onclick="evil()" style="color:red" href="javascript:evil()" fill="url(#warm)" d="M0 0h1v1z"/></g></svg>',
  );
  assert.match(safe, /linearGradient/);
  assert.match(safe, /url\(#warm\)/);
  assert.doesNotMatch(
    safe,
    /script|foreignObject|iframe|object|embed|href|<image|onload|onclick|evil/,
  );
  for (const bad of [
    "<html/>",
    "<svg><g></svg>",
    "<!DOCTYPE svg><svg/>",
    "<svg><script/></svg>",
  ])
    assert.throws(() => sanitizeSvgMarkup(bad));
});

test("Iconify uses the preferred packs and cached sanitized markup, with a semantic offline fallback", async () => {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (raw, init) => {
    const url = new URL(String(raw));
    assert.equal(url.origin, "https://api.iconify.design");
    assert.equal(init?.redirect, "error");
    calls.push(url.pathname);
    if (url.pathname === "/search") {
      assert.equal(url.searchParams.get("prefixes"), "solar,ph,mingcute");
      return Response.json({
        icons: ["ph:gift", "solar:gift-duotone", "https://evil.example"],
      });
    }
    return new Response(svg);
  };
  const req = { style: "duotone" as const, query: "gift" };
  const a = await resolveIconifyIcons(req, { fetchImpl });
  assert.equal(a.items[0].id, "solar:gift-duotone");
  assert.doesNotMatch(a.items[0].svg, /script/);
  assert.deepEqual(await resolveIconifyIcons(req, { fetchImpl }), a);
  assert.deepEqual(calls, ["/search", "/solar/gift-duotone.svg"]);
  for (const network of [false, true]) {
    const local = await resolveIconifyIcons(
      { query: network ? "arbitrary unknown name" : "包裹" },
      { allowNetwork: network, fetchImpl: emptyFetch },
    );
    assert.equal(local.source, "lucide-local");
    assert.match(local.items[0].svg, /<(?:path|rect|circle)/);
    if (!network) assert.equal(local.items[0].name, "package");
  }
});

test("Chinese commerce badges have distinct editable geometry, palettes and gradient highlights", () => {
  const queries = [
    "年货礼盒",
    "补贴",
    "红包",
    "直播",
    "秒杀",
    "聚划算",
    "生鲜",
    "坚果",
    "美妆",
    "新衣",
    "支付成功",
    "领券",
    "包邮",
    "福卡",
    "全部分类",
    "空状态",
  ];
  const names = new Set<string>();
  for (const query of queries) {
    const badge = generateColorBadgeSvg({
      query,
      size: 56,
      primaryColor: "#981232",
    });
    names.add(badge.name);
    assert.match(badge.svg, /viewBox="0 0 48 48"/);
    assert.match(badge.svg, /width="56"/);
    assert.match(badge.svg, /<linearGradient/);
    assert.ok(new Set(badge.svg.match(/#[0-9a-f]{6}/gi)).size >= 4);
    assert.ok((badge.svg.match(/<(path|rect|circle) /g) ?? []).length >= 4);
    assert.match(sanitizeSvgMarkup(badge.svg), /#981232/i);
  }
  assert.equal(names.size, queries.length);
});

test("strict stock relevance scores real metadata, translates subjects and rejects misleading HTML sources", async () => {
  const products = [
    "智利车厘子 2J 礼盒",
    "稻香村京八件糕点",
    "老字号糕点礼盒",
    "抹茶千层",
    "坚果礼盒",
  ];
  for (const query of products)
    assert.deepEqual(
      await searchStockImages(query, { allowNetwork: false }),
      [],
    );
  const [beauty] = await searchStockImages("新春红韵护肤礼盒", {
    allowNetwork: false,
  });
  assert.match(beauty.title, /skincare/i);
  assert.ok(beauty.relevanceScore >= MIN_STOCK_RELEVANCE);
  for (const query of ["coffee shop", "dashboard", "portrait"]) {
    const items = await searchStockImages(query, { allowNetwork: false });
    assert.ok(items.length);
    assert.ok(
      items.every((p) => p.relevanceScore >= 0.45 && p.relevanceScore <= 1),
    );
  }
  const calls: URL[] = [];
  const matches = await searchStockImages(products[0], {
    fetchImpl: async (raw) => {
      const url = new URL(String(raw));
      calls.push(url);
      return Response.json({
        results: ["Coffee in a gift box", "Cherries in a gift box", null].map(
          (title, i) => ({
            title,
            id: "p" + i,
            width: 100,
            height: 100,
            url: "https://upload.wikimedia.org/fruit" + i,
          }),
        ),
      });
    },
  });
  assert.ok(calls.some((u) => u.searchParams.get("q")?.includes("cherries")));
  assert.deepEqual(
    matches.map((p) => p.title),
    ["Cherries in a gift box"],
  );
  const html =
    '<img src="https://images.unsplash.com/croissant" data-stock-query="稻香村京八件糕点">';
  const placeholder = await resolveMediaAssetsForHtml(html, {
    allowNetwork: false,
    fetchImpl: emptyFetch,
  });
  assert.equal(placeholder.placeholderAssetIds.length, 1);
  assert.equal(placeholder.fallbackCount, 1);
  assert.match(placeholder.html, /data-forma-placeholder="true"/);
  assert.match(placeholder.html, /data-forma-relevance-score="0"/);
  const generated = await resolveMediaAssetsForHtml(html, {
    allowNetwork: false,
    imageGenerator: async ({ prompt }) => {
      assert.equal(prompt, "稻香村京八件糕点");
      return { ...bitmap, engine: "remote-plugin" };
    },
  });
  assert.ok(generated.images[bitmap.assetId]);
  assert.equal(generated.fallbackCount, 0);
});

test("router follows slot-specific priorities, propagates cancellation and local fallbacks", async () => {
  const calls: string[] = [];
  const router = createVisualAssetRouter({
    allowNetwork: false,
    generateVector: async () => {
      calls.push("vector");
      return { svg };
    },
    generateBitmap: async () => {
      calls.push("bitmap");
      return bitmap;
    },
  });
  assert.equal(
    (await router.resolveIcon({ query: "礼盒", style: "color-badge" }, signal))
      .source,
    "recraft-svg",
  );
  assert.equal(
    (
      await router.resolveAsset(
        { slotRole: "illustration", subject: "礼盒" },
        signal,
      )
    ).source,
    "recraft-svg",
  );
  for (const slotRole of [
    "hero_banner",
    "product_photo",
    "avatar",
    "photo",
  ] as const)
    assert.equal(
      (await router.resolveAsset({ slotRole, subject: "车厘子" }, signal))
        .source,
      "aigc-bitmap",
    );
  const missing = await router.resolveAsset(
    { slotRole: "product_photo", subject: "车厘子", preferAigc: false },
    signal,
  );
  assert.equal(missing.kind, "placeholder");
  assert.equal(missing.placeholder, true);
  assert.equal(missing.relevanceScore, 0);
  assert.deepEqual(calls, [
    "vector",
    "vector",
    "bitmap",
    "bitmap",
    "bitmap",
    "bitmap",
  ]);
  const fallback = createVisualAssetRouter({
    allowNetwork: false,
    generateVector: async () => ({ svg: "<html/>" }),
    generateBitmap: async () => {
      throw Error("offline");
    },
  });
  assert.equal(
    (
      await fallback.resolveIcon(
        { query: "红包", style: "color-badge" },
        signal,
      )
    ).source,
    "color-template",
  );
  assert.equal(
    (
      await fallback.resolveAsset(
        { slotRole: "illustration", subject: "灯笼" },
        signal,
      )
    ).source,
    "color-template",
  );
  const controller = new AbortController();
  const interrupted = createVisualAssetRouter({
    generateBitmap: async () => {
      controller.abort();
      return bitmap;
    },
  });
  await assert.rejects(
    interrupted.resolveAsset(
      { slotRole: "hero_banner", subject: "海报" },
      controller.signal,
    ),
    { name: "AbortError" },
  );
});

test("batch resolves at most four concurrent slots, preserving order and unique content IDs", async () => {
  let inFlight = 0,
    peak = 0;
  const router = createVisualAssetRouter({
    allowNetwork: false,
    generateBitmap: async ({ prompt }) => {
      peak = Math.max(peak, ++inFlight);
      await wait(prompt === "车厘子" ? 5 : 1);
      inFlight--;
      return prompt === "坚果" ? createProceduralBackdropAsset("坚果") : bitmap;
    },
  });
  const subjects = [
    "车厘子",
    "坚果",
    "车厘子",
    "车厘子",
    "车厘子",
    "车厘子",
    "车厘子",
  ];
  const results = await router.resolveBatch(
    subjects.map((subject) => ({ slotRole: "product_photo", subject })),
    signal,
  );
  assert.equal(peak, 4);
  assert.equal(results[1].source, "aigc-bitmap");
  assert.equal(results.filter((r) => r.source === "aigc-bitmap").length, 2);
  assert.equal(new Set(results.map((r) => r.assetId)).size, results.length);
  const excluded = await router.resolveAsset(
    {
      slotRole: "product_photo",
      subject: "车厘子",
      excludeAssetIds: [bitmap.assetId],
    },
    signal,
  );
  assert.equal(excluded.kind, "placeholder");
});

test("stock batch reserves actual bitmap hashes across cards even when a CDN repeats bytes", async () => {
  const [first, second, third] = await searchStockImages("coffee", {
    allowNetwork: false,
    limit: 3,
  });
  const other = createProceduralBackdropAsset("other");
  const calls: string[] = [];
  const router = createVisualAssetRouter({
    fetchImpl: async (raw) => {
      calls.push(String(raw));
      return new Response(
        Buffer.from(
          String(raw) === third.url ? other.asset.data.split(",")[1] : png,
          "base64",
        ),
      );
    },
    generateBitmap: async () => {
      throw Error("stock should win");
    },
  });
  const [a, b] = await router.resolveBatch(
    [
      { slotRole: "photo", subject: "coffee" },
      { slotRole: "photo", subject: "coffee" },
    ],
    signal,
  );
  assert.equal(a.source, "stock");
  assert.equal(b.source, "stock");
  assert.notEqual(a.assetId, b.assetId);
  assert.deepEqual(calls, [first.url, second.url, third.url]);
  const excluded = await router.resolveAsset(
    {
      slotRole: "product_photo",
      subject: "coffee",
      preferAigc: false,
      excludeAssetIds: [bitmap.assetId],
    },
    signal,
  );
  assert.equal(excluded.assetId, other.assetId);
});

test("search defaults off, persists privately, masks keys and gates both outbound operations", async (t) => {
  const configDir = directory(t),
    store = new SearchConfigStore({ configDir });
  let calls = 0;
  const opts = {
    store,
    fetchImpl: async () => {
      calls++;
      return new Response("offline");
    },
  };
  assert.equal(store.getStatus().enabled, false);
  await assert.rejects(runWebSearch("query", opts), /未开启/);
  await assert.rejects(
    fetchReferenceSummary("https://example.org", opts),
    /未开启/,
  );
  assert.equal(calls, 0);
  const file = path.join(configDir, "search-providers.json");
  assert.equal(existsSync(file), false);
  store.updateConfig({
    providers: { brave: { apiKey: key } },
    activeProvider: "brave",
  });
  const reopened = new SearchConfigStore({ configDir });
  assert.equal(reopened.getStatus().enabled, false);
  assert.equal(reopened.getStatus().providers.brave.maskedKey, "••••1234");
  assert.equal(reopened.getStatus().providers.brave.configured, true);
  assert.doesNotMatch(JSON.stringify(reopened.getStatus()), new RegExp(key));
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.throws(() =>
    store.updateConfig({
      providers: { exa: { apiKey: key, baseUrl: "https://search.internal" } },
    }),
  );
});

test("Tavily, Brave and Exa use scoped credentials, clamp counts and return grounded results", async (t) => {
  const store = new SearchConfigStore({ configDir: directory(t) });
  const hosts = {
    tavily: "api.tavily.com",
    brave: "api.search.brave.com",
    exa: "api.exa.ai",
  };
  for (const id of ["tavily", "brave", "exa"] satisfies SearchProviderId[]) {
    store.updateConfig({
      enabled: true,
      activeProvider: id,
      providers: { [id]: { apiKey: key } },
    });
    const reply = await runWebSearch("绿色 design", {
      store,
      maxResults: 3,
      fetchImpl: async (raw, init) => {
        const url = new URL(String(raw)),
          headers = new Headers(init?.headers);
        assert.equal(url.hostname, hosts[id]);
        assert.ok(!url.href.includes(key));
        assert.equal(init?.redirect, "manual");
        if (id === "brave") {
          assert.equal(url.pathname, "/res/v1/web/search");
          assert.equal(init?.method, "GET");
          assert.equal(url.searchParams.get("q"), "绿色 design");
          assert.equal(url.searchParams.get("count"), "3");
          assert.equal(headers.get("X-Subscription-Token"), key);
        } else {
          assert.equal(url.pathname, "/search");
          assert.equal(init?.method, "POST");
          assert.deepEqual(
            JSON.parse(String(init?.body)),
            id === "tavily"
              ? {
                  api_key: key,
                  query: "绿色 design",
                  max_results: 3,
                  search_depth: "basic",
                }
              : {
                  query: "绿色 design",
                  numResults: 3,
                  contents: { text: { maxCharacters: 400 } },
                },
          );
          if (id === "exa") assert.equal(headers.get("x-api-key"), key);
        }
        const results = [
          { title: "private", url: "https://127.0.0.1" },
          {
            title: "Design",
            url: "https://example.org/design",
            [id === "tavily"
              ? "content"
              : id === "exa"
                ? "text"
                : "description"]: "<b>Green</b> &amp; clean.",
          },
        ];
        return Response.json(
          id === "brave" ? { web: { results } } : { results },
        );
      },
    });
    assert.equal(reply.provider, id);
    assert.deepEqual(reply.results, [
      {
        title: "Design",
        url: "https://example.org/design",
        snippet: "Green & clean.",
      },
    ]);
  }
});

test("public HTTPS validation and redirect checks reject private and credential-bearing destinations", async () => {
  for (const raw of [
    "http://example.org",
    "https://127.0.0.1",
    "https://169.254.169.254",
    "https://10.0.0.1",
    "https://[::1]",
    "https://[::ffff:c0a8:1]",
    "https://[fd00::1]",
    "https://[fe80::1]",
    "https://100.64.0.1",
    "https://012.0.0.1",
    "https://svc.local",
    "https://svc.localhost.",
    "https://svc.internal",
    "https://name:pass@example.org",
  ])
    assert.throws(() => validatePublicHttpsUrl(raw), raw);
  assert.equal(
    validatePublicHttpsUrl("https://[2606:4700:4700::1111]/").protocol,
    "https:",
  );
  const config = {
    enabled: true,
    activeProvider: "exa" as const,
    providers: { exa: { apiKey: key } },
  };
  let calls = 0;
  await assert.rejects(
    fetchReferenceSummary("https://site.example/page", {
      config,
      fetchImpl: async () => {
        calls++;
        return Response.redirect("http://10.0.0.1", 302);
      },
    }),
  );
  await assert.rejects(
    runWebSearch("test", {
      config,
      fetchImpl: async () => {
        calls++;
        return Response.redirect("https://unrelated.example/", 307);
      },
    }),
  );
  assert.equal(calls, 2);
});

test("reference summary bounds streamed bytes and text, strips active markup and ranks CSS hex colors", async () => {
  const calls: string[] = [];
  let cancelled = false;
  const snippet =
    '<html><head><title>Design &amp; color</title><style>.x{color:#ff00aa}</style></head><body><script>secret hidden #deadbe</script><p style="color:#ff00aa;background:#334455">Hello &amp; welcome!</p>';
  const result = await fetchReferenceSummary("https://site.example/start", {
    config: { enabled: true, providers: {} },
    fetchImpl: async (raw, init) => {
      assert.equal(init?.redirect, "manual");
      calls.push(String(raw));
      if (calls.length === 1)
        return new Response(null, {
          status: 302,
          headers: { location: "/next" },
        });
      return new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(Buffer.from(snippet + "x".repeat(256 * 1024)));
          },
          cancel() {
            cancelled = true;
          },
        }),
      );
    },
  });
  assert.deepEqual(calls, [
    "https://site.example/start",
    "https://site.example/next",
  ]);
  assert.equal(result.title, "Design & color");
  assert.equal(result.url, calls[1]);
  assert.deepEqual(result.colors, ["#ff00aa", "#334455"]);
  assert.equal(result.excerpt.length, 2400);
  assert.match(result.excerpt, /Hello & welcome!/);
  assert.doesNotMatch(result.excerpt, /secret|Design|script|#ff00aa/);
  assert.equal(result.truncated, true);
  assert.ok(cancelled);
});

test("private DNS answers stop the actual transport before a socket opens", async () => {
  const script = [
    'import dns from "node:dns/promises"; import https from "node:https"; import {syncBuiltinESMExports} from "node:module";',
    'import assert from "node:assert/strict"; let resolves=0, connections=0;',
    'dns.lookup=async()=>{resolves++;return [{address:"1.1.1.1",family:4},{address:"192.168.1.10",family:4}]};',
    'https.request=()=>{connections++;throw Error("unexpected connection")}; syncBuiltinESMExports();',
    'const {fetchReferenceSummary}=await import("./server/search-providers.ts");',
    'await assert.rejects(fetchReferenceSummary("https://design.example/page",{config:{enabled:true,providers:{}}}),/私有或保留/);',
    "assert.equal(resolves,1);assert.equal(connections,0);",
  ].join("\n");
  execFileSync(process.execPath, [
    "--import",
    "tsx",
    "--input-type=module",
    "-e",
    script,
  ]);
});

test("Iconify evicts stale entries and reuses a fetched icon across different searches", async () => {
  let searches = 0,
    icons = 0;
  const fetchImpl: typeof fetch = async (raw) => {
    if (new URL(String(raw)).pathname === "/search") {
      searches++;
      return Response.json({ icons: ["lucide:home"] });
    }
    icons++;
    return new Response(svg);
  };
  for (let i = 0; i < 256; i++)
    await resolveIconifyIcons({ query: "search-" + i }, { fetchImpl });
  await resolveIconifyIcons({ query: "search-255" }, { fetchImpl });
  assert.equal(searches, 256);
  await resolveIconifyIcons({ query: "search-0" }, { fetchImpl });
  assert.equal(searches, 257);
  assert.equal(icons, 1);
});

test("offline HTML replay preserves the asset IDs QA must flag", async () => {
  const first = await resolveMediaAssetsForHtml(
    '<img data-stock-query="智利车厘子">',
    { allowNetwork: false },
  );
  const replay = await resolveMediaAssetsForHtml(first.html, {
    allowNetwork: false,
  });
  assert.equal(replay.fallbackCount, 0);
  assert.deepEqual(replay.placeholderAssetIds, first.placeholderAssetIds);
  assert.match(replay.html, /data-forma-placeholder="true"/);
});

import { once } from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { crc32, deflateSync, inflateSync } from "node:zlib";
import { createHash } from "node:crypto";
import {
  IMAGE_PROVIDER_PRESETS,
  listPublicImagePresets,
  validateImageEndpoint,
  type ImageProviderId,
} from "../src/agent/image-providers";
import { ImageConfigStore } from "../server/image-config-store";
import {
  generateImageAsset,
  editImageAsset,
  removeBackgroundLocalMatting,
} from "../server/image-pipeline";
import {
  FormaToolExecutor,
  getFormaToolDefinitions,
} from "../src/agent/forma-tools";
import { createStarter } from "../src/domain/seed";
import { resolveMediaAssetsForHtml } from "../src/agent/media-assets";

function pngChunk(type: string, data: Buffer) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length);
  head.write(type, 4);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])));
  return Buffer.concat([head, data, crc]);
}
function fixture() {
  const width = 7,
    header = Buffer.alloc(13),
    raw = Buffer.alloc(width * (1 + 4 * width));
  header.writeUInt32BE(width);
  header.writeUInt32BE(width, 4);
  header[8] = 8;
  header[9] = 6;
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const center = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      raw.set(
        center && !(x === 3 && y === 3)
          ? [255, 0, 0, 255]
          : x === 1 && y === 3
            ? [220, 220, 220, 255]
            : [255, 255, 255, 255],
        y * 29 + 1 + x * 4,
      );
    }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}
const png = fixture(),
  encoded = png.toString("base64"),
  imageDataUrl = "data:image/png;base64," + encoded;
const assetId = "img-" + createHash("sha256").update(png).digest("hex");
function profile(providerId: ImageProviderId) {
  const preset = IMAGE_PROVIDER_PRESETS[providerId];
  return {
    providerId,
    baseUrl: preset.baseUrl || "http://localhost:8081",
    model: preset.models[0] ?? "custom",
    apiKey: preset.requiresKey ? "secret-key-123456" : "",
  };
}
const noNetwork: typeof fetch = async () => {
  assert.fail("unexpected network request");
};
test("nine provider contracts and literal endpoint policy", () => {
  const presets = listPublicImagePresets();
  assert.equal(presets.length, 9);
  assert.deepEqual(
    presets.filter((p) => p.supportsRemoveBg).map((p) => p.id),
    ["openai-image", "comfyui-local", "custom-image"],
  );
  for (const p of presets) {
    assert.equal(p.supportsGenerate, true);
    if (p.requiresKey)
      assert.throws(() => validateImageEndpoint("http://127.0.0.1", p.id));
    for (const host of [
      "169.254.169.254",
      "10.0.0.1",
      "172.31.0.1",
      "192.168.1.1",
      "0.0.0.0",
      "[fc00::1]",
      "[fe80::1]",
      "[::ffff:7f00:1]",
      "a:b@example.com",
    ])
      assert.throws(() => validateImageEndpoint("https://" + host, p.id));
  }
  for (const id of ["custom-image", "comfyui-local"] as const) {
    for (const host of ["127.0.0.1", "localhost", "[::1]"])
      assert.equal(
        validateImageEndpoint("http://" + host + ":8188", id).port,
        "8188",
      );
    for (const url of [
      "http://example.org",
      "http://2130706433",
      "https://localhost",
    ])
      assert.throws(() => validateImageEndpoint(url, id));
  }
});
test("store CRUD persists only private files and exposes masked keys; unconfigured calls stay offline", async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "forma-image-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = new ImageConfigStore({ configDir: dir }),
    filename = path.join(dir, "image-providers.json");
  assert.equal(store.getStatus().configured, false);
  await assert.rejects(
    generateImageAsset({ prompt: "forest" }, { store, fetchImpl: noNetwork }),
    /未配置图像生成插件/,
  );
  assert.ok(!existsSync(filename));
  const config = profile("openai-image"),
    safe = store.createProfile(config);
  assert.equal(statSync(filename).mode & 0o777, 0o600);
  assert.equal(statSync(dir).mode & 0o777, 0o700);
  assert.ok(!JSON.stringify([safe, store.getStatus()]).includes(config.apiKey));
  assert.equal(safe.maskedKey, "••••3456");
  const reopened = new ImageConfigStore({ configDir: dir });
  assert.equal(reopened.getResolvedProfile()?.apiKey, config.apiKey);
  assert.throws(() =>
    store.updateProfile(safe.id, { baseUrl: "https://10.0.0.1" }),
  );
  assert.equal(
    store.updateProfile(safe.id, { apiKey: "tiny" }).maskedKey,
    "••••",
  );
  assert.equal(reopened.getResolvedProfile(safe.id)?.apiKey, "tiny");
  store.deleteProfile(safe.id);
  assert.equal(reopened.getResolvedProfile(), null);
});
test("OpenAI-compatible generation and multipart edits return hashed localized bytes", async () => {
  for (const id of [
    "openai-image",
    "custom-image",
    "siliconflow-image",
    "volc-doubao",
  ] as const) {
    const p = profile(id);
    const result = await generateImageAsset(
      { prompt: "forest", aspectRatio: "16:9" },
      {
        profile: p,
        fetchImpl: async (url, init) => {
          assert.equal(String(url), p.baseUrl + "/images/generations");
          assert.equal(JSON.parse(String(init?.body)).prompt, "forest");
          assert.equal(init?.redirect, "error");
          return Response.json(
            id === "siliconflow-image"
              ? { images: [{ b64_json: encoded }] }
              : { data: [{ b64_json: encoded }] },
          );
        },
      },
    );
    assert.equal(result.assetId, assetId);
    assert.equal(result.asset.data, imageDataUrl);
  }
  for (const mode of ["variation", "remove_bg", "replace_bg"] as const) {
    const result = await editImageAsset(
      { mode, imageDataUrl },
      {
        profile: profile("openai-image"),
        fetchImpl: async (url, init) => {
          assert.match(String(url), /\/images\/edits$/);
          assert.ok(init?.body instanceof FormData);
          const file = init.body.get("image");
          assert.ok(file instanceof Blob);
          assert.deepEqual(Buffer.from(await file.arrayBuffer()), png);
          if (mode === "remove_bg")
            assert.equal(init.body.get("background"), "transparent");
          return Response.json({ data: [{ b64_json: encoded }] });
        },
      },
    );
    assert.equal(result.engine, "remote-plugin");
  }
});
test("custom cutout requests scope provider credentials to the base origin", async () => {
  const baseUrl = "https://images.example/v1";
  const apiKey = "cutout-test-key";
  for (const [cutoutUrl, expectedAuth] of [
    ["https://images.example:443/remove", "Bearer " + apiKey],
    ["https://cutout.example/remove", null],
    ["https://images.example:8443/remove", null],
  ] as const) {
    const result = await editImageAsset(
      { mode: "remove_bg", imageDataUrl },
      {
        profile: { ...profile("custom-image"), baseUrl, apiKey, cutoutUrl },
        fetchImpl: async (url, init) => {
          assert.equal(String(url), new URL(cutoutUrl).href);
          assert.equal(
            new Headers(init?.headers).get("authorization"),
            expectedAuth,
          );
          return Response.json({ data: [{ b64_json: encoded }] });
        },
      },
    );
    assert.equal(result.engine, "remote-plugin");
  }
});

test("Flux polls authorized host, downloads without credentials and selects Kontext for edits", async () => {
  for (const edit of [false, true]) {
    const calls: string[] = [];
    const fluxProfile = profile("bfl-flux");
    const opts = {
      profile: fluxProfile,
      fetchImpl: (async (url, init) => {
        calls.push(String(url));
        const headers = new Headers(init?.headers);
        if (calls.length === 1) {
          assert.equal(headers.get("x-key"), fluxProfile.apiKey);
          assert.equal(
            JSON.parse(String(init?.body)).input_image,
            edit ? encoded : undefined,
          );
          return Response.json({ polling_url: "https://api.eu.bfl.ai/result" });
        }
        if (calls.length === 2) return Response.json({ status: "Pending" });
        if (calls.length === 3)
          return Response.json({
            status: "Ready",
            result: { sample: "https://cdn.example.org/img" },
          });
        assert.equal(headers.has("x-key"), false);
        return new Response(new Uint8Array(png));
      }) satisfies typeof fetch,
    };
    const result = edit
      ? await editImageAsset({ imageDataUrl, mode: "replace_bg" }, opts)
      : await generateImageAsset({ prompt: "forest" }, opts);
    assert.equal(result.assetId, assetId);
    assert.equal(calls.length, 4);
    assert.ok(
      calls[0].endsWith("/" + (edit ? "flux-kontext-pro" : "flux-pro-1.1")),
    );
  }
});
test("ComfyUI uses a runnable graph, history and same-origin view for generation and edits", async () => {
  for (const mode of [
    undefined,
    "remove_bg",
    "variation",
    "replace_bg",
  ] as const) {
    const p = profile("comfyui-local"),
      calls: string[] = [];
    const opts = {
      profile: p,
      fetchImpl: (async (raw, init) => {
        const url = new URL(String(raw));
        assert.equal(url.origin, p.baseUrl);
        calls.push(url.pathname);
        switch (url.pathname) {
          case "/upload/image":
            assert.ok(init?.body instanceof FormData);
            return Response.json({ name: "input.png" });
          case "/prompt": {
            const graph = JSON.parse(String(init?.body)).prompt;
            assert.equal(graph["9"].class_type, "SaveImage");
            if (mode) assert.equal(graph["10"].inputs.image, "input.png");
            if (mode === "remove_bg" || mode === "replace_bg")
              assert.equal(graph["11"].class_type, "InspyrenetRembg");
            return Response.json({ prompt_id: "job" });
          }
          case "/history/job":
            return Response.json({
              job: { outputs: { 9: { images: [{ filename: "output.png" }] } } },
            });
          case "/view":
            assert.equal(url.searchParams.get("filename"), "output.png");
            return new Response(new Uint8Array(png));
          default:
            throw Error("unexpected path");
        }
      }) satisfies typeof fetch,
    };
    const result = mode
      ? await editImageAsset({ mode, imageDataUrl }, opts)
      : await generateImageAsset({ prompt: "forest" }, opts);
    assert.equal(result.assetId, assetId);
    assert.deepEqual(calls, [
      ...(mode ? ["/upload/image"] : []),
      "/prompt",
      "/history/job",
      "/view",
    ]);
  }
});
test("rejects unsafe download, wrong polling origin, oversized streams and mismatched input", async () => {
  for (const [id, reply] of [
    ["bfl-flux", { polling_url: "https://unrelated.example/job" }],
    ["openai-image", { data: [{ url: "http://127.0.0.1/image" }] }],
  ] as const) {
    let calls = 0;
    await assert.rejects(
      generateImageAsset(
        { prompt: "forest" },
        {
          profile: profile(id),
          fetchImpl: async () => {
            calls++;
            return Response.json(reply);
          },
        },
      ),
    );
    assert.equal(calls, 1);
  }
  let calls = 0;
  await assert.rejects(
    generateImageAsset(
      { prompt: "forest" },
      {
        profile: profile("openai-image"),
        fetchImpl: async () =>
          ++calls === 1
            ? Response.json({ data: [{ url: "https://cdn.example/image" }] })
            : new Response(new Uint8Array(12 * 1024 * 1024 + 1)),
      },
    ),
    /限制/,
  );
  for (const data of [
    imageDataUrl.replace("png", "jpeg"),
    imageDataUrl + "=",
    imageDataUrl + "\n",
  ]) {
    await assert.rejects(
      editImageAsset(
        { mode: "remove_bg", imageDataUrl: data },
        { profile: null, fetchImpl: noNetwork },
      ),
    );
  }
});
test("deterministic PNG matting clears corners, feathers boundary and preserves enclosed matching pixels", async () => {
  const out = removeBackgroundLocalMatting(png);
  assert.deepEqual(removeBackgroundLocalMatting(png), out);
  const raw = inflateSync(out.subarray(41, 41 + out.readUInt32BE(33)));
  const alpha = (x: number, y: number) => raw[y * 29 + 1 + x * 4 + 3];
  for (const [x, y] of [
    [0, 0],
    [6, 6],
    [6, 0],
    [0, 6],
  ])
    assert.equal(alpha(x, y), 0);
  assert.equal(alpha(3, 3), 255);
  assert.equal(alpha(2, 2), 255);
  assert.ok(alpha(1, 3) > 0 && alpha(1, 3) < 255);
  for (const [id, preferLocal] of [
    ["volc-doubao", false],
    ["openai-image", true],
  ] as const) {
    const result = await editImageAsset(
      { mode: "remove_bg", imageDataUrl, preferLocal },
      { profile: profile(id), fetchImpl: noNetwork },
    );
    assert.equal(result.engine, "local-alpha-matting");
    assert.equal(result.asset.data.split(",")[1], out.toString("base64"));
  }
});
test("generate_image registry and prompt images work in HTML proposals and offline stock fallback", async () => {
  const executor = new FormaToolExecutor({
    document: createStarter(),
    prompt: "forest",
    selection: null,
  });
  assert.ok(
    getFormaToolDefinitions({
      hasSkills: false,
      enableImageGeneration: true,
    }).some((t) => t.name === "generate_image"),
  );
  const asset = { name: "forest", width: 7, height: 7, data: imageDataUrl };
  let calls = 0;
  const opts = {
    imageGenerator: async () => {
      calls++;
      return { assetId, asset, engine: "remote-plugin" };
    },
    fetchImpl: noNetwork,
    allowNetworkMedia: false,
  };
  const result = await executor.executeAsync(
    "generate_image",
    { prompt: "forest" },
    opts,
  );
  assert.equal(result.assetId, assetId);
  assert.deepEqual(executor.mediaRegistry.get(assetId), asset);
  const proposed = await executor.executeAsync(
    "propose_html_design",
    {
      reply: "完成",
      name: "Forest",
      width: 390,
      height: 844,
      html:
        '<main><img data-forma-asset-id="' +
        assetId +
        '"><img data-image-prompt="forest"></main>',
    },
    opts,
  );
  assert.equal(proposed.ok, true, JSON.stringify(proposed));
  assert.equal(calls, 2);
  assert.equal(proposed.imagesLocalized, 2);
  assert.deepEqual(executor.latestHtmlDraft?.images?.[assetId], asset);
  const blueprint = await executor.executeAsync(
    "propose_design_changes",
    {
      mode: "generate",
      reply: "完成",
      artboards: [
        {
          type: "frame",
          name: "Forest",
          children: [
            { type: "image", name: "Forest photo", image: { assetId } },
          ],
        },
      ],
    },
    opts,
  );
  assert.equal(blueprint.ok, true, JSON.stringify(blueprint));
  assert.ok(
    executor.latestProposal?.transaction?.operations.some(
      (op) => op.type === "putImage" && op.id === assetId,
    ),
  );
  for (const imageGenerator of [undefined, async () => null]) {
    const stock = await executor.executeAsync(
      "generate_image",
      { prompt: "unmatched query" },
      { imageGenerator, fetchImpl: noNetwork },
    );
    assert.equal(stock.fallback, "stock-catalog");
    assert.deepEqual(stock.images, []);
    const matching = await executor.executeAsync(
      "generate_image",
      { prompt: "coffee" },
      { imageGenerator, fetchImpl: noNetwork },
    );
    assert.ok(Array.isArray(matching.images) && matching.images.length > 0);
    const fallback = await resolveMediaAssetsForHtml(
      '<img data-image-prompt="coffee">',
      { allowNetwork: false, fetchImpl: noNetwork, imageGenerator },
    );
    assert.equal(fallback.fallbackCount, 1);
  }
});

test("shared pinned transport maps out-of-range statuses to 502 and remains usable", async (t) => {
  const { createServer } = await import("node:http");

  const { pinnedAssetRequest } = await import("../src/agent/media-assets");
  const server = createServer((req, res) => {
    res.writeHead(Number(req.url?.slice(1))).end("ok");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const send = (status: number) =>
    pinnedAssetRequest(
      new URL("http://127.0.0.1:" + address.port + "/" + status),
      {},
      "custom-image",
    );
  for (const [upstream, expected] of [
    [600, 502],
    [999, 502],
    [599, 599],
    [204, 204],
  ]) {
    const response = await send(upstream);
    assert.equal(response.status, expected);
    assert.equal(response.body, null);
  }
  assert.equal(await (await send(200)).text(), "ok");
  const set = t.mock.method(Headers.prototype, "set", () => {
    throw new TypeError("invalid header");
  });
  await assert.rejects(send(200), /invalid header/);
  set.mock.restore();
  assert.equal(await (await send(200)).text(), "ok");
});

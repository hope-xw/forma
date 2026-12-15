// npm run build && node scripts/check-follow-providers.mjs
// Same-origin, isolated API. All provider traffic ends in the in-process fixture.
import { launchQaBrowser } from "./qa-browser.mjs";
import { createServer } from "node:http";
import { mkdtemp, rm, readFile, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { tsImport } from "tsx/esm/api";
import assert from "node:assert/strict";
const { createAgentRequestHandler } = await tsImport(
  "../server/agent-http.ts",
  import.meta.url,
);
const { createModelAdapter } = await tsImport(
  "../src/agent/adapters.ts",
  import.meta.url,
);
const { PROVIDER_PRESETS } = await tsImport(
  "../src/agent/provider-registry.ts",
  import.meta.url,
);
const out = "docs/evidence/2026-12-14/ui-audit/recheck/providers/";
await mkdir(out, { recursive: true });
const sandbox = await mkdtemp(join(tmpdir(), "forma-08-03-"));
const token = "qa-dummy-test-only-4830";
const requests = [],
  records = [],
  unexpectedOrigins = [];
let current,
  expired = false;
async function fixture(url, opts) {
  const { pathname, origin } = new URL(url);
  const h = new Headers(opts.headers);
  const body = opts.body ? JSON.parse(opts.body) : {};
  const auth = h.has("x-goog-api-key")
    ? "gemini-native"
    : h.has("x-api-key")
      ? "anthropic-messages"
      : h.has("authorization")
        ? "openai-chat"
        : "none";
  const answer = (data, status = 200) => {
    requests.push({
      pathname,
      method: opts.method,
      status,
      auth,
      ...(body.model ? { model: body.model } : {}),
    });
    return Response.json(data, { status });
  };
  if (origin !== current.origin) {
    unexpectedOrigins.push(origin);
    return answer({}, 502);
  }
  if (expired) return answer({}, 401);
  if (current.id === "ollama") {
    if (auth !== "none") return answer({}, 403);
    if (pathname === "/v1/models") return answer({}, 404);
    if (pathname === "/api/tags")
      return answer({
        models: [{ name: current.model }, { name: "qa-second:1b" }],
      });
    if (pathname === "/api/show")
      return answer({
        capabilities: ["vision", "tools"],
        model_info: { "qa.context_length": 65536 },
      });
  } else {
    if (current.protocol !== auth) return answer({}, 401);
    const value =
      h.get("x-goog-api-key") || h.get("x-api-key") || h.get("authorization");
    if (![token, "Bearer " + token].includes(value)) return answer({}, 401);
  }
  if (pathname.endsWith("/models")) {
    if (current.id === "doubao") return answer({}, 403);
    return answer(
      current.protocol === "gemini-native"
        ? {
            models: [
              {
                name: "models/" + current.model,
                supportedGenerationMethods: ["generateContent"],
              },
            ],
          }
        : { data: [{ id: current.model }] },
    );
  }
  if (opts.method !== "POST") return answer({}, 404);
  const reply = "ok-" + current.label;
  if (
    current.protocol === "gemini-native" &&
    pathname.endsWith("/models/" + current.model + ":generateContent") &&
    body.contents[0].parts[0].text === "ping"
  )
    return answer({ candidates: [{ content: { parts: [{ text: reply }] } }] });
  if (
    current.protocol === "anthropic-messages" &&
    pathname.endsWith("/messages") &&
    body.model === current.model &&
    JSON.stringify(body.messages).includes("ping") &&
    h.get("anthropic-version")
  )
    return answer({ content: [{ type: "text", text: reply }] });
  if (
    current.protocol === "openai-chat" &&
    pathname.endsWith("/chat/completions") &&
    body.model === current.model &&
    body.messages[0].content === "ping"
  )
    return answer({
      choices: [
        {
          message: { role: "assistant", content: reply },
          finish_reason: "stop",
        },
      ],
    });
  return answer({}, 422);
}
const handler = createAgentRequestHandler({
  configDir: sandbox,
  workspaceDir: sandbox,
  env: {},
  fetchImpl: fixture,
});
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  if (
    /^\/api\/agent\/(providers|status|detect|profiles(?:\/[\w-]+(?:\/refresh)?)?)$/.test(
      path,
    )
  )
    return handler(req, res);
  const file = path === "/" ? "index.html" : path.slice(1);
  if (/^(?:index\.html|favicon\.svg|assets\/[\w.-]+)$/.test(file)) {
    try {
      const data = await readFile(join("dist", file));
      res.writeHead(200, {
        "Content-Type":
          {
            ".js": "application/javascript",
            ".css": "text/css",
            ".html": "text/html",
            ".svg": "image/svg+xml",
          }[extname(file)] || "application/octet-stream",
      });
      res.end(data);
      return;
    } catch {}
  }
  res.writeHead(404);
  res.end();
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await launchQaBrowser("chromium");
try {
  const p = await browser.newPage({
    viewport: { width: 1480, height: 980 },
    serviceWorkers: "block",
  });
  await p.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort(),
  );
  p.setDefaultTimeout(4000);
  await p.goto(origin + "/?editor=1");
  const button = (name, root = p) =>
    root.getByRole("button", { name, exact: true });
  const modal = p.getByRole("dialog", { name: "配置 AI 模型服务" });
  const tab = (name) => modal.getByRole("tab", { name, exact: true }).click();
  async function action(method, path, click, code = 200) {
    const [res] = await Promise.all([
      p.waitForResponse(
        (r) =>
          r.url() === origin + "/api/agent/" + path &&
          r.request().method() === method,
      ),
      click(),
    ]);
    const json = await res.json();
    assert.equal(res.status(), code, json.error);
    assert(!JSON.stringify(json).includes(token));
    return json;
  }
  await button("AI 设计助手").click();
  assert.equal(handler.store.getStatus().configured, false);
  const byId = (id) => PROVIDER_PRESETS.find((e) => e.id === id);
  const order = [
    "ollama",
    "doubao",
    "anthropic",
    "gemini",
    "openai",
    "custom",
    "kimi",
    "deepseek",
    "qwen",
    "zhipu",
    "minimax",
    "openrouter",
    "siliconflow",
  ];
  assert.deepEqual([...order].sort(), PROVIDER_PRESETS.map((v) => v.id).sort());
  for (const id of order) {
    const preset = byId(id);
    for (const protocol of id === "custom"
      ? ["openai-chat", "anthropic-messages", "gemini-native"]
      : [preset.protocol]) {
      const model =
        id === "ollama"
          ? "qa-local:3b"
          : id === "doubao"
            ? "ep-20261214-qa"
            : protocol === "gemini-native"
              ? "gemini-qa-local"
              : "qa-" + id;
      const label = id === "custom" ? id + "-" + protocol : id;
      const baseUrl =
        id === "custom" ? origin + "/mock/v1" : preset.defaultBaseUrl;
      current = { id, protocol, model, label, origin: new URL(baseUrl).origin };
      const start = requests.length;
      console.log(label);
      await button("配置模型供应商").click();
      await tab("连接供应商");
      await button(preset.name, modal).click();
      const key = modal.getByLabel("API Key", { exact: true });
      if (id === "ollama") {
        assert.equal(await key.count(), 0);
        await modal.getByText("Ollama 本地模型无需 API Key").waitFor();
      } else await key.fill(token);
      if (id === "custom")
        await modal.getByLabel("自定义 Base URL").fill(baseUrl);
      await modal.locator(".agent-advanced-details summary").click();
      if (id === "doubao")
        await modal.getByPlaceholder("模型名或接入点 ID").fill(model);
      await modal.getByLabel("连接备注名称").fill(label);
      const info = await action("POST", "detect", () =>
        button("连接并获取模型", modal).click(),
      );
      assert.equal(info.protocol, protocol);
      assert.equal(info.selectedModel, model);
      assert.equal(info.providerId, id);
      await modal.locator(".agent-detect-card").waitFor();
      assert.equal(await modal.getByLabel("选用模型").inputValue(), model);
      if (id === "ollama") {
        assert.deepEqual(
          requests.slice(start).map((v) => [v.pathname, v.status]),
          [
            ["/v1/models", 404],
            ["/api/tags", 200],
            ["/api/show", 200],
            ["/api/show", 200],
          ],
        );
        assert(
          info.capabilities.supportsVision && info.capabilities.supportsTools,
        );
        assert.equal(info.capabilities.maxContextTokens, 65536);
      }
      if (id === "doubao") assert.match(info.probeNote, /限制/);
      const { profile, status } = await action("POST", "profiles", () =>
        button("保存并启用", modal).click(),
      );
      assert.equal(profile.selectedModel, model);
      assert.equal(status.activeProfileId, profile.id);
      await modal.waitFor({ state: "hidden" });
      const saved = handler.store.getResolvedProfile(profile.id);
      assert.equal(saved.protocol, protocol);
      assert.equal(saved.selectedModel, model);
      assert.equal(saved.baseUrl, baseUrl);
      assert.equal(saved.apiKey, id === "ollama" ? "" : token);
      const response = await createModelAdapter(
        { ...saved, model: saved.selectedModel },
        fixture,
      ).complete(
        { messages: [{ role: "user", text: "ping" }] },
        AbortSignal.timeout(3000),
      );
      assert.equal(response.text, "ok-" + label);
      records.push({
        service: preset.name,
        id,
        label,
        protocol,
        model,
        mode: "仅受控响应，未连接真实供应商",
        detected: info.detectedBy,
        note: info.probeNote,
        activeOnSave: true,
        capabilities:
          id === "ollama"
            ? {
                vision: info.capabilities.supportsVision,
                tools: info.capabilities.supportsTools,
                context: info.capabilities.maxContextTokens,
              }
            : undefined,
        adapterReply: response.text,
        requests: requests.slice(start),
      });
    }
  }
  await button("配置模型供应商").click();
  await tab("已保存连接");
  const cards = modal.locator(".agent-profile-card");
  const card = (name) => cards.filter({ has: button("删除连接 " + name) });
  await card("openai").waitFor();
  assert.equal(await cards.count(), records.length);
  const profileId = (name) =>
    handler.store.getStatus().profiles.find((v) => v.label === name).id;
  const activate = async (name) => {
    const id = profileId(name);
    const r = await action("PATCH", "profiles/" + id, () =>
      button("设为当前", card(name)).click(),
    );
    assert.equal(r.status.activeProfileId, id);
    await card(name).getByText("当前使用", { exact: true }).waitFor();
  };
  await activate("openai");
  const active = profileId("openai");
  current = {
    id: "openai",
    origin: new URL(byId("openai").defaultBaseUrl).origin,
  };
  expired = true;
  const before = requests.length;
  const failed = await action(
    "POST",
    "profiles/" + active + "/refresh",
    () => button("刷新模型", card("openai")).click(),
    400,
  );
  assert.match(failed.error, /401/);
  await modal.getByRole("alert").filter({ hasText: /401/ }).waitFor();
  const frames = async () =>
    p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      );
    });
  const readAlert = async () => {
    await frames();
    return modal.getByRole("alert").evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const line = r.getBoundingClientRect(),
        box = el.getBoundingClientRect();
      return {
        viewport: [innerWidth, innerHeight],
        height: box.height,
        textHeight: line.height,
        overflowY: getComputedStyle(el).overflowY,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        pastBottom: Math.round((line.bottom - box.bottom) * 10) / 10,
      };
    });
  };
  const sizes = [];
  for (const [width, height] of [
    [1480, 980],
    [1024, 640],
    [1280, 720],
    [1480, 980],
  ]) {
    await p.setViewportSize({ width, height });
    sizes.push(await readAlert());
  }
  console.log(sizes);
  await p.mouse.move(0, 0);
  await card("openai").scrollIntoViewIfNeeded();
  await modal.screenshot({
    path: out + "expired.png",
    mask: [modal.locator(".agent-profile-sub code")],
  });
  const failureRequests = requests.slice(before);
  assert(failureRequests.some((r) => r.status === 401));
  assert.equal(handler.store.getStatus().activeProfileId, active);
  await activate("ollama");
  const local = profileId("ollama");
  const modelSwitch = await action("PATCH", "profiles/" + local, () =>
    card("ollama")
      .getByLabel("切换 ollama 的模型")
      .selectOption("qa-second:1b"),
  );
  assert.equal(modelSwitch.status.activeProfile.selectedModel, "qa-second:1b");
  const remove = async (name) => {
    const id = profileId(name);
    const r = await action("DELETE", "profiles/" + id, () =>
      button("删除连接 " + name, card(name)).click(),
    );
    assert.equal(r.deleted, true);
    assert(!r.status.profiles.some((v) => v.id === id));
    await card(name).waitFor({ state: "detached" });
    return r.status;
  };
  assert.equal((await remove("openai")).activeProfileId, local);
  const after = await remove("ollama");
  assert.notEqual(after.activeProfileId, local);
  assert.equal(after.profiles.length, 13);
  assert(after.activeProfile?.label);
  await card(after.activeProfile.label)
    .getByText("当前使用", { exact: true })
    .waitFor();
  await tab("连接供应商");
  await button("OpenAI", modal).click();
  await modal.getByLabel("API Key", { exact: true }).fill(token);
  const rejected = await action(
    "POST",
    "detect",
    () => button("连接并获取模型", modal).click(),
    400,
  );
  assert.match(rejected.error, /401/);
  await modal.getByRole("alert").filter({ hasText: /401/ }).waitFor();
  const retryLayout = await readAlert();
  console.log(retryLayout);
  assert.equal(await modal.locator(".agent-detect-card").count(), 0);
  assert.equal(handler.store.getStatus().profiles.length, 13);
  // Keep the same active profile and identical expired credential while reducing list length.
  const reduced = [];
  await tab("已保存连接");
  const target = after.activeProfile.label;
  current = { id: target, origin: new URL(byId(target).defaultBaseUrl).origin };
  const deletes = after.profiles
    .map((r) => r.label)
    .filter((l) => l !== target);
  for (const name of deletes) {
    const reducedStatus = await remove(name);
    const count = reducedStatus.profiles.length;
    if (![8, 5, 4, 3, 2, 1].includes(count)) continue;
    const err = await action(
      "POST",
      "profiles/" + profileId(target) + "/refresh",
      () => button("刷新模型", card(target)).click(),
      400,
    );
    assert.match(err.error, /401/);
    await modal.getByRole("alert").filter({ hasText: /401/ }).waitFor();
    reduced.push({ count, target, message: err.error, ...(await readAlert()) });
  }
  console.log(reduced);
  const empty = await remove(target);
  assert.equal(empty.configured, false);
  assert.equal(empty.activeProfileId, null);
  assert.equal(empty.profiles.length, 0);
  assert.deepEqual(unexpectedOrigins, []);
  const clipped =
    [...sizes, ...reduced].some((s) => s.pastBottom > 1) ||
    retryLayout.pastBottom > 1;
  const result = {
    state: clipped ? "未满足" : "通过",
    ...(clipped ? { issue: "已保存连接的鉴权失败提示被裁切" } : {}),
    image: "expired.png",
    result:
      "隔离 Chrome 中 13 个预设共 15 轮探测、保存、启用，适配器均收到受控回复。Ollama 免密钥经 tags/show 回退，豆包保留接入点 ID，自定义网关覆盖三协议。模拟 OpenAI 过期刷新和重连均返回 401，可切换至本地、换模型并删除失效及当前连接。未接入真实供应商或推理进程，逐服务边界见明细。" +
      (clipped
        ? "保存 15 条连接，在 1480×980 刷新失效连接，401 提示文字底部超出提示框 " +
          sizes[0].pastBottom +
          " px，首屏阅读受阻。"
        : ""),
    proof: "scripts/check-follow-providers.mjs · providers/08.03-R05.json",
  };
  const write = (name, data) =>
    writeFile(out + name + ".json", JSON.stringify(data, null, 2) + "\n");
  await write("08.03-R05", {
    browser: browser.version(),
    fixture:
      "临时目录、同源 Agent HTTP 与生产构建，供应商通过进程内 fetchImpl 受控，无外发。适配器独立调用保存的模型，未在聊天面板发消息。",
    records,
    expired: {
      message: failed.error,
      refreshLayouts: sizes,
      retryLayout,
      requests: failureRequests,
      reconnect: rejected.error,
      canSaveAfterFailure: false,
    },
    switch: ["openai", "ollama", "qa-second:1b"],
    deleted: ["openai", "ollama"],
    remainingAfterInitialPair: after.profiles.length,
    reduced,
    remainingAfterLastDelete: empty.profiles.length,
    activeAfterDelete: after.activeProfile?.label,
  });
  await write("results", { "08.03-R05": result });
  console.log(result);
} finally {
  await browser.close();
  server.close();
  await rm(sandbox, { recursive: true, force: true });
}

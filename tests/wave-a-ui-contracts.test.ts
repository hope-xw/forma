import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { DOMParser } from "@xmldom/xmldom";
import { act, createElement, createRef, type ReactElement } from "react";
import { renderToStaticMarkup } from "./support/editor-server";
import { commitEditorOperations } from "../src/application/geometry-preview";
import {
  createNode,
  type DesignDocument,
  type DesignNode,
} from "../src/domain/document";
import { createStarter } from "../src/domain/seed";
import type { EditorController } from "../src/editor/useEditor";

const cssHook = registerHooks({
  load(url, context, next) {
    return url.endsWith(".css")
      ? { format: "module", source: "", shortCircuit: true }
      : next(url, context);
  },
});

const { StyleSlidersPopover, DEFAULT_STYLE_SLIDER_VALUES } =
  await import("../src/editor/StyleSlidersPopover");
const { DesignDirectionCard, DESIGN_DIRECTION_PRESETS } =
  await import("../src/editor/DesignDirectionCard");
const { ImageStudioSection } = await import("../src/editor/ImageStudioSection");
const { ImageProviderConfigTab, IMAGE_PROVIDER_PRESETS } =
  await import("../src/editor/ImageProviderConfigTab");
const { ExplorationBar } = await import("../src/editor/ExplorationBar");
const { ModelConfigModal } = await import("../src/editor/ModelConfigModal");
const { ImageInspector } = await import("../src/editor/ImageInspector");
cssHook.deregister();

const noop = () => {};

function assertAllInteractiveControlsAccessible(markup: string, label: string) {
  const controlTags = markup.matchAll(
    /<(button|input|select|textarea)\b([^>]*)>/gi,
  );
  let count = 0;
  for (const [, tag, attrs] of controlTags) {
    // Hidden file inputs are triggered by an accessible labeled button
    if (/\bhidden\b/i.test(attrs)) continue;
    count++;
    assert.match(
      attrs,
      /\baria-label="[^"]+"/i,
      `${label}: <${tag}> missing aria-label in ${attrs}`,
    );
    assert.match(
      attrs,
      /\bdata-tip="[^"]+"/i,
      `${label}: <${tag}> missing data-tip in ${attrs}`,
    );
    assert.match(
      attrs,
      /\bdata-tip-desc="[^"]+"/i,
      `${label}: <${tag}> missing data-tip-desc in ${attrs}`,
    );
    assert.match(
      attrs,
      /\bdata-tip-side="(top|bottom|left|right)"/i,
      `${label}: <${tag}> missing data-tip-side in ${attrs}`,
    );
  }
  assert.ok(count > 0, `${label}: expected interactive controls`);
}

test("agent-wave-a.css wraps all rules in @layer panels, has zero !important, and uses UI3 tokens", () => {
  const cssPath = path.resolve(process.cwd(), "src/editor/agent-wave-a.css");
  const css = readFileSync(cssPath, "utf8");

  assert.doesNotMatch(
    css,
    /!\s*important\b/i,
    "agent-wave-a.css must contain zero !important declarations",
  );

  const trimmed = css.trim();
  assert.ok(
    trimmed.startsWith("@layer panels {"),
    "agent-wave-a.css must open with @layer panels {",
  );
  assert.ok(
    trimmed.endsWith("}"),
    "agent-wave-a.css must close @layer panels at end of file",
  );

  // Verify brace balance closes the @layer panels block strictly at the final character
  let depth = 0;
  let closedEarly = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0 && i < trimmed.length - 1) {
        closedEarly = true;
        break;
      }
    }
  }
  assert.equal(depth, 0, "CSS braces must be balanced");
  assert.equal(
    closedEarly,
    false,
    "No CSS rules may appear outside the single @layer panels { ... } block",
  );

  for (const token of [
    "--bg-panel",
    "--bg-elevated",
    "--bg-input",
    "--text-primary",
    "--text-secondary",
    "--text-muted",
    "--border-subtle",
    "--figma-blue",
    "--figma-purple",
    "--figma-green",
    "--shadow-popover",
  ]) {
    assert.ok(
      css.includes(`var(${token}`),
      `Expected UI3 CSS variable ${token} in agent-wave-a.css`,
    );
  }
});

test("StyleSlidersPopover renders 4 sliders, 4 font mood pills, and accessible attributes", () => {
  const triggerRef = createRef<HTMLButtonElement>();

  const closedMarkup = renderToStaticMarkup(
    createElement(StyleSlidersPopover, {
      open: false,
      triggerRef,
      values: DEFAULT_STYLE_SLIDER_VALUES,
      onCommit: noop,
      onReset: noop,
      onClose: noop,
    }),
  );
  assert.equal(closedMarkup, "");

  const openMarkup = renderToStaticMarkup(
    createElement(StyleSlidersPopover, {
      open: true,
      triggerRef,
      values: {
        density: 1.15,
        radiusScale: 1.25,
        saturation: 0.9,
        primaryHueShift: -20,
        fontMood: "editorial",
      },
      targetLabel: "首页画板",
      onPreview: noop,
      onCommit: noop,
      onReset: noop,
      onClose: noop,
    }),
  );

  assert.match(openMarkup, /role="dialog"/);
  assert.match(openMarkup, /首页画板/);
  assert.match(openMarkup, /留白密度/);
  assert.match(openMarkup, /min="0\.6"[^>]*max="1\.5"[^>]*step="0\.05"/);
  assert.match(openMarkup, /圆角曲率/);
  assert.match(openMarkup, /min="0"[^>]*max="2"[^>]*step="0\.05"/);
  assert.match(openMarkup, /色彩饱和度/);
  assert.match(openMarkup, /min="0\.3"[^>]*max="1\.4"[^>]*step="0\.05"/);
  assert.match(openMarkup, /主色倾向/);
  assert.match(openMarkup, /min="-180"[^>]*max="180"[^>]*step="5"/);

  for (const moodLabel of ["现代无衬线", "衬线精排", "等宽工程", "圆润展示"]) {
    assert.ok(openMarkup.includes(moodLabel), `Missing mood pill ${moodLabel}`);
  }
  assert.match(
    openMarkup,
    /aria-checked="true"[^>]*aria-label="排版风格：衬线精排"/,
  );

  assertAllInteractiveControlsAccessible(openMarkup, "StyleSlidersPopover");
});

test("DesignDirectionCard supports collapsed pill and expanded DESIGN.md editor", () => {
  const collapsedMarkup = renderToStaticMarkup(
    createElement(DesignDirectionCard, {
      value: {
        markdown: "# DESIGN.md\n\n- 保持留白",
        presetId: "minimal-whitespace",
      },
      onSave: noop,
      onExtractFromDocument: noop,
    }),
  );
  assert.match(collapsedMarkup, /DESIGN\.md 美术指导/);
  assert.match(collapsedMarkup, /aria-expanded="false"/);
  assert.match(collapsedMarkup, /极简留白 · 2 行/);
  assert.doesNotMatch(collapsedMarkup, /<textarea/);
  assertAllInteractiveControlsAccessible(
    collapsedMarkup,
    "DesignDirectionCard(collapsed)",
  );

  const expandedMarkup = renderToStaticMarkup(
    createElement(DesignDirectionCard, {
      value: {
        markdown: DESIGN_DIRECTION_PRESETS[1].markdown,
        presetId: "dense-saas",
      },
      defaultExpanded: true,
      onSave: noop,
      onExtractFromDocument: noop,
    }),
  );
  assert.match(expandedMarkup, /aria-expanded="true"/);
  for (const preset of ["极简留白", "高密 SaaS", "暖调刊物", "深色科技"]) {
    assert.ok(expandedMarkup.includes(preset), `Missing preset chip ${preset}`);
  }
  assert.match(expandedMarkup, /<textarea/);
  assert.match(expandedMarkup, /从当前画布提取/);
  assert.match(expandedMarkup, /导入 \.md/);
  assert.match(expandedMarkup, /accept="\.md,\.txt"/);
  assert.match(expandedMarkup, /导出/);
  assert.match(expandedMarkup, /应用到文档/);
  assertAllInteractiveControlsAccessible(
    expandedMarkup,
    "DesignDirectionCard(expanded)",
  );
});

test("ImageStudioSection renders actions, aspect ratios, offline cutout availability, and unconfigured banner", () => {
  const unconfiguredWithImage = renderToStaticMarkup(
    createElement(ImageStudioSection, {
      hasImage: true,
      configured: false,
      busy: false,
      onGenerate: noop,
      onReplaceBg: noop,
      onRemoveBg: noop,
      onOpenConfig: noop,
    }),
  );
  assert.match(unconfiguredWithImage, /配置生图服务/);
  assert.match(unconfiguredWithImage, /AI 生图/);
  assert.match(unconfiguredWithImage, /换背景/);
  assert.match(unconfiguredWithImage, /去背抠图/);
  for (const ratio of ["1:1", "16:9", "9:16", "4:3"]) {
    assert.ok(
      unconfiguredWithImage.includes(`value="${ratio}"`),
      `Missing ratio ${ratio}`,
    );
  }
  // Cutout must remain enabled when hasImage=true even if !configured
  assert.match(
    unconfiguredWithImage,
    /<button[^>]*aria-label="去背抠图"[^>]*>/,
  );
  const cutoutBtn = unconfiguredWithImage.match(
    /<button[^>]*aria-label="去背抠图"[^>]*>/,
  )?.[0];
  assert.ok(cutoutBtn && !/\bdisabled\b/.test(cutoutBtn));
  assertAllInteractiveControlsAccessible(
    unconfiguredWithImage,
    "ImageStudioSection(unconfigured)",
  );

  const configuredWithNote = renderToStaticMarkup(
    createElement(ImageStudioSection, {
      hasImage: true,
      configured: true,
      busy: false,
      lastNote: "已使用本机离线前景抠图",
      onGenerate: noop,
      onReplaceBg: noop,
      onRemoveBg: noop,
      onOpenConfig: noop,
    }),
  );
  assert.doesNotMatch(configuredWithNote, /未配置云端生图插件/);
  assert.match(configuredWithNote, /已使用本机离线前景抠图/);
  assertAllInteractiveControlsAccessible(
    configuredWithNote,
    "ImageStudioSection(configured-note)",
  );

  const configuredWithError = renderToStaticMarkup(
    createElement(ImageStudioSection, {
      hasImage: true,
      configured: true,
      busy: false,
      error: "请求超时，请重试",
      onGenerate: noop,
      onReplaceBg: noop,
      onRemoveBg: noop,
      onOpenConfig: noop,
    }),
  );
  assert.match(configuredWithError, /role="alert"[^>]*>请求超时，请重试/);
  assertAllInteractiveControlsAccessible(
    configuredWithError,
    "ImageStudioSection(configured-error)",
  );
});

test("ImageProviderConfigTab renders 9 presets, masked key input, privacy notice, and saved profiles", () => {
  assert.equal(IMAGE_PROVIDER_PRESETS.length, 9);
  const markup = renderToStaticMarkup(
    createElement(ImageProviderConfigTab, {
      profiles: [
        {
          id: "img-prof-1",
          providerId: "openai-image",
          providerName: "OpenAI Images",
          label: "团队生图",
          maskedKey: "sk-••••9f2a",
          baseUrl: "https://api.openai.com/v1",
          model: "gpt-image-1",
        },
        {
          id: "img-prof-2",
          providerId: "comfyui-local",
          providerName: "本机 ComfyUI",
          maskedKey: "",
          baseUrl: "http://127.0.0.1:8188",
          model: "flux1-dev.safetensors",
        },
      ],
      activeProfileId: "img-prof-1",
      autoReuseChatKey: true,
      reusableChatImageProviders: ["openai-image"],
      onReuseChange: noop,
      onSave: noop,
      onActivate: noop,
      onTest: noop,
      onDelete: noop,
      onRefresh: noop,
    }),
  );

  assert.match(markup, /密钥仅存本机 0600 文件，不随设计稿导出/);
  for (const preset of IMAGE_PROVIDER_PRESETS) {
    assert.ok(
      markup.includes(preset.name),
      `Missing preset name ${preset.name}`,
    );
  }
  assert.match(markup, /type="password"/);
  assert.match(markup, /sk-••••9f2a/);
  assert.match(markup, /当前启用/);
  assert.match(markup, /设为当前/);
  assert.match(markup, /测试/);
  assert.match(markup, /删除/);
  assertAllInteractiveControlsAccessible(markup, "ImageProviderConfigTab");
});

test("ExplorationBar renders 3 direction tabs and adopt/keep-all/discard actions", () => {
  const emptyMarkup = renderToStaticMarkup(
    createElement(ExplorationBar, {
      directions: [],
      activeRootId: "",
      onFocusDirection: noop,
      onAdopt: noop,
      onKeepAll: noop,
      onDiscard: noop,
    }),
  );
  assert.equal(emptyMarkup, "");

  const markup = renderToStaticMarkup(
    createElement(ExplorationBar, {
      directions: [
        {
          rootId: "root-a",
          title: "极简编辑风",
          rationale: "大留白与高对比排版突出主视觉",
        },
        {
          rootId: "root-b",
          title: "高密效率风",
          rationale: "双栏卡片与即时指标面板提升信息吞吐",
        },
        {
          rootId: "root-c",
          title: "品牌表现风",
          rationale: "主色渐变容器强化首屏记忆点",
        },
      ],
      activeRootId: "root-b",
      onFocusDirection: noop,
      onAdopt: noop,
      onKeepAll: noop,
      onDiscard: noop,
    }),
  );

  assert.match(markup, /方案 A/);
  assert.match(markup, /方案 B/);
  assert.match(markup, /方案 C/);
  assert.match(markup, /极简编辑风/);
  assert.match(markup, /双栏卡片与即时指标面板提升信息吞吐/);
  assert.match(
    markup,
    /aria-selected="true"[^>]*aria-label="方案 B：高密效率风"/,
  );
  assert.match(markup, /采用选中方案/);
  assert.match(markup, /全部保留/);
  assert.match(markup, /取消方案/);
  assertAllInteractiveControlsAccessible(markup, "ExplorationBar");
});

function installGlobals(t: TestContext, values: Record<string, unknown>) {
  for (const [key, value] of Object.entries(values)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
}

async function mountDom(t: TestContext) {
  const doc = new DOMParser().parseFromString(
    "<html><body/></html>",
    "text/html",
  );
  const body = doc.getElementsByTagName("body")[0];
  const win = Object.assign(new EventTarget(), {
    document: doc,
    HTMLIFrameElement: class {},
    innerWidth: 1024,
    innerHeight: 700,
    setTimeout,
  });
  const delegated = new EventTarget();
  let active: Element | null = null;
  const create = doc.createElement.bind(doc);
  function emit(
    type: string,
    target: Element,
    more: Record<string, unknown> = {},
  ) {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, "target", { value: target });
    Object.assign(event, more);
    delegated.dispatchEvent(event);
  }
  function enhance(el: Element) {
    const nativeEvents = new EventTarget();
    const props = new Map<string, string>();
    Object.assign(el, {
      style: {
        setProperty: (k: string, v: string) => props.set(k, v),
        getPropertyValue: (k: string) => props.get(k) ?? "",
        removeProperty: (k: string) => props.delete(k),
      },
      dataset: {},
      options: [],
      value: "",
      isConnected: true,
      focus() {
        active = el;
      },
      blur() {
        active = null;
        emit("focusout", el);
      },
      click() {
        emit("click", el);
      },
      querySelectorAll: (selector: string) => {
        if (selector === '[aria-modal="true"]') {
          return Array.from(el.getElementsByTagName("*")).filter(
            (n) => n.getAttribute("aria-modal") === "true",
          );
        }
        return [];
      },
      querySelector: () => null,
      closest: () => null,
      contains: (node: Element | null) =>
        node === el ||
        Array.from(el.getElementsByTagName("*")).some((c) => c === node),
      getClientRects: () => [],
      getBoundingClientRect: () => ({
        top: 10,
        left: 10,
        bottom: 30,
        width: 50,
        height: 20,
      }),
      scrollIntoView() {},
      dispatchEvent: nativeEvents.dispatchEvent.bind(nativeEvents),
      addEventListener: nativeEvents.addEventListener.bind(nativeEvents),
      removeEventListener: nativeEvents.removeEventListener.bind(nativeEvents),
    });
    Object.defineProperties(el, {
      valueAsNumber: {
        get: () => {
          const value = (el as HTMLInputElement).value;
          return value.trim() ? Number(value) : NaN;
        },
      },
      validity: { get: () => ({ valid: true, badInput: false }) },
      parentElement: { get: () => el.parentNode },
    });
    return el;
  }
  t.mock.method(doc, "createElement", (tag: string) => enhance(create(tag)));
  const createNS = doc.createElementNS.bind(doc);
  t.mock.method(doc, "createElementNS", (ns: string, tag: string) =>
    enhance(createNS(ns, tag)),
  );
  enhance(body);
  Object.assign(body, {
    addEventListener: delegated.addEventListener.bind(delegated),
    removeEventListener: delegated.removeEventListener.bind(delegated),
  });
  Object.assign(doc, {
    body,
    oninput: null,
    querySelectorAll: (selector: string) =>
      selector === '[aria-modal="true"]'
        ? Array.from(body.getElementsByTagName("*")).filter(
            (n) => n.getAttribute("aria-modal") === "true",
          )
        : [],
    addEventListener() {},
    removeEventListener() {},
  });
  Object.defineProperty(doc, "activeElement", { get: () => active });
  Object.assign(doc.documentElement, { dataset: {} });
  const storage = new Map<string, string>();
  installGlobals(t, {
    document: doc,
    window: win,
    HTMLElement: class {},
    Element: class {},
    Node: class {},
    innerWidth: 1024,
    innerHeight: 700,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    localStorage: {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  const { createRoot } = await import("./support/editor-client");
  const root = createRoot(body);
  const all = (tag: string) =>
    Array.from(body.getElementsByTagName(tag)) as HTMLElement[];
  return {
    win,
    storage,
    all,
    show: (view: ReactElement) => act(() => root.render(view)),
    click: (el: Element) => act(() => emit("click", el)),
    select: (el: HTMLSelectElement, value: string) =>
      act(() => {
        el.value = value;
        emit("change", el);
      }),
    close: () => act(() => root.unmount()),
  };
}

function makeEditorFixture(
  node: DesignNode,
  images?: DesignDocument["images"],
) {
  const doc: DesignDocument = {
    ...createStarter(),
    nodes: [node],
    ...(images ? { images } : {}),
  };
  const historyRef = { current: { present: doc } };
  const previewRef = { current: null as DesignDocument | null };
  const operations: Parameters<EditorController["apply"]>[0][] = [];
  function apply(ops: Parameters<EditorController["apply"]>[0]) {
    historyRef.current.present = commitEditorOperations(
      historyRef.current.present,
      ops,
      historyRef.current.present.revision,
    );
    operations.push(ops);
    previewRef.current = null;
  }
  const editor = {
    doc: historyRef.current.present,
    committed: historyRef.current.present,
    historyRef,
    previewRef,
    selection: [node.id],
    selected: [node],
    setError: noop,
    attempt: (work: () => void) => work(),
    setPreview: (next: DesignDocument | null) => {
      previewRef.current = next;
    },
    apply,
    update(patch: Partial<DesignNode>, style?: Partial<DesignNode["style"]>) {
      apply([{ type: "update", id: node.id, patch, style }]);
    },
  } as unknown as EditorController;
  return { editor, operations, historyRef };
}

test("ModelConfigModal exposes 图像生成 tab, lazily fetches image-providers only on switch, and renders routing controls", async (t) => {
  const ui = await mountDom(t);
  const fetchCalls: Array<{ url: string; method: string; body?: string }> = [];
  const sampleCaps = {
    protocol: "openai-chat" as const,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    structuredOutput: "json_schema" as const,
    maxContextTokens: 128000,
    maxOutputTokens: 16384,
    temperatureMode: "normal" as const,
    tokenLimitParam: "max_tokens" as const,
    isReasoning: false,
  };
  const profileStatus = {
    configured: true,
    activeProfileId: "prof-1",
    activeProfile: null,
    profiles: [
      {
        id: "prof-1",
        providerId: "openai",
        providerName: "OpenAI",
        label: "主力模型",
        maskedKey: "sk-••••1234",
        baseUrl: "https://api.openai.com/v1",
        protocol: "openai-chat" as const,
        selectedModel: "gpt-4o",
        models: [
          {
            id: "gpt-4o-mini",
            label: "gpt-4o-mini",
            capabilities: sampleCaps,
          },
          {
            id: "gpt-4o",
            label: "gpt-4o",
            capabilities: sampleCaps,
          },
        ],
        capabilities: sampleCaps,
        routingPreference: "auto" as const,
        fastModel: "gpt-4o-mini",
        flagshipModel: "gpt-4o",
        source: "saved" as const,
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ],
  };

  installGlobals(t, {
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      fetchCalls.push({
        url,
        method,
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      if (url === "/api/agent/search-providers")
        return Response.json({
          enabled: false,
          presets: [{ id: "tavily", name: "Tavily" }],
          providers: { tavily: { configured: false, maskedKey: "" } },
        });
      if (url === "/api/agent/cli/status") return Response.json({ clis: [] });
      if (url === "/api/agent/providers") {
        return new Response(JSON.stringify({ providers: [] }), { status: 200 });
      }
      if (url === "/api/agent/status") {
        return new Response(JSON.stringify(profileStatus), { status: 200 });
      }
      if (url === "/api/agent/image-providers") {
        return new Response(
          JSON.stringify({
            configured: true,
            activeProfileId: "img-1",
            activeProfile: {
              id: "img-1",
              providerId: "openai-image",
              providerName: "OpenAI / GPT-Image",
              maskedKey: "••••9999",
              baseUrl: "https://api.openai.com/v1",
              model: "gpt-image-1",
            },
            profiles: [
              {
                id: "img-1",
                providerId: "openai-image",
                providerName: "OpenAI / GPT-Image",
                maskedKey: "••••9999",
                baseUrl: "https://api.openai.com/v1",
                model: "gpt-image-1",
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url === "/api/agent/profiles/prof-1" && method === "PATCH") {
        return new Response(
          JSON.stringify({
            profile: profileStatus.profiles[0],
            status: profileStatus,
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    },
  });

  await ui.show(
    createElement(ModelConfigModal, {
      open: true,
      onClose: noop,
      status: profileStatus,
      onStatusChange: noop,
    }),
  );
  // Wait for initial effects microtasks
  await act(async () => {
    await Promise.resolve();
  });

  const tabs = ui.all("button").filter((b) => b.getAttribute("role") === "tab");
  assert.equal(tabs.length, 4);
  assert.ok(tabs.some((b) => b.textContent?.trim() === "图像生成"));
  assert.equal(
    fetchCalls.filter((c) => c.url === "/api/agent/image-providers").length,
    0,
    "Must make 0 requests to /api/agent/image-providers on open/connect tab",
  );

  const profilesTab = tabs.find((b) => b.textContent?.trim() === "已保存连接");
  assert.ok(profilesTab);
  await ui.click(profilesTab);
  assert.equal(
    fetchCalls.filter((c) => c.url === "/api/agent/image-providers").length,
    0,
    "Must still make 0 requests to /api/agent/image-providers on profiles tab",
  );

  const routeSelect = ui
    .all("select")
    .find((s) => s.getAttribute("aria-label")?.startsWith("模型分级路由")) as
    HTMLSelectElement | undefined;
  assert.ok(routeSelect, "Expected 模型分级路由 select in ProfileCard");
  const fastSelect = ui
    .all("select")
    .find((s) => s.getAttribute("aria-label")?.startsWith("极速模型")) as
    HTMLSelectElement | undefined;
  assert.ok(fastSelect, "Expected 极速模型 select in ProfileCard");
  const flagshipSelect = ui
    .all("select")
    .find((s) => s.getAttribute("aria-label")?.startsWith("旗舰模型")) as
    HTMLSelectElement | undefined;
  assert.ok(flagshipSelect, "Expected 旗舰模型 select in ProfileCard");

  await ui.select(routeSelect, "flagship");
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  const patchCall = fetchCalls.find(
    (c) => c.url === "/api/agent/profiles/prof-1" && c.method === "PATCH",
  );
  assert.ok(patchCall);
  assert.match(patchCall.body ?? "", /"routingPreference":"flagship"/);

  // Clearing fastModel / flagshipModel back to "自动选择" ("") must send null
  await ui.select(fastSelect, "");
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  const clearFastCall = fetchCalls
    .filter(
      (c) => c.url === "/api/agent/profiles/prof-1" && c.method === "PATCH",
    )
    .at(-1);
  assert.ok(clearFastCall);
  assert.equal(clearFastCall.body, JSON.stringify({ fastModel: null }));

  await ui.select(flagshipSelect, "");
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  const clearFlagshipCall = fetchCalls
    .filter(
      (c) => c.url === "/api/agent/profiles/prof-1" && c.method === "PATCH",
    )
    .at(-1);
  assert.ok(clearFlagshipCall);
  assert.equal(clearFlagshipCall.body, JSON.stringify({ flagshipModel: null }));

  const imagesTab = tabs.find((b) => b.textContent?.trim() === "图像生成");
  assert.ok(imagesTab);
  await ui.click(imagesTab);
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
  assert.equal(
    fetchCalls.filter((c) => c.url === "/api/agent/image-providers").length,
    1,
    "Must fetch /api/agent/image-providers once after switching to 图像生成 tab",
  );
  assert.ok(
    ui.all("div").some((d) => d.textContent?.includes("gpt-image-1")),
    "Expected loaded image provider profile in 图像生成 tab",
  );
  for (const url of ["/api/agent/search-providers", "/api/agent/cli/status"])
    assert.equal(fetchCalls.filter((c) => c.url === url).length, 0);
  const searchTab = tabs.find(
    (b) => b.textContent?.trim() === "联网与本机代理",
  );
  assert.ok(searchTab);
  await ui.click(searchTab);
  for (const url of ["/api/agent/search-providers", "/api/agent/cli/status"])
    assert.equal(fetchCalls.filter((c) => c.url === url).length, 1);
  await ui.close();
});

test("ImageInspector renders ImageStudioSection with 0 fetch calls on mount and emits open-image-config", async (t) => {
  const ui = await mountDom(t);
  let fetchCount = 0;
  installGlobals(t, {
    fetch: async () => {
      fetchCount++;
      return new Response("{}", { status: 200 });
    },
  });

  const assetId = "img-asset-1";
  const nodeWithImage = {
    ...createNode("rectangle"),
    image: {
      assetId,
      fit: "cover" as const,
      zoom: 1,
      x: 50,
      y: 50,
    },
  };
  const { editor } = makeEditorFixture(nodeWithImage, {
    [assetId]: {
      name: "demo.png",
      width: 64,
      height: 64,
      data: "data:image/png;base64,AA==",
    },
  });

  await ui.show(
    createElement(ImageInspector, {
      editor,
      node: nodeWithImage,
      hideWhenEmpty: true,
    }),
  );
  assert.equal(
    fetchCount,
    0,
    "ImageInspector must trigger 0 fetch calls on mount",
  );
  assert.ok(
    ui
      .all("section")
      .some((s) => s.getAttribute("aria-label") === "AI 图像工作室"),
    "ImageInspector must render ImageStudioSection when node has an image",
  );
  assert.equal(
    ui.all("input").filter((el) => el.getAttribute("type") === "file").length,
    0,
    "hideWhenEmpty ImageInspector must add 0 file inputs",
  );

  let openedConfigCount = 0;
  ui.win.addEventListener("forma:open-image-config", () => {
    openedConfigCount++;
  });
  const cfgBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "配置生图服务");
  assert.ok(cfgBtn);
  await ui.click(cfgBtn);
  assert.equal(openedConfigCount, 1);

  // Empty node with hideWhenEmpty=true & forceShowStudio=false returns null
  const emptyNode = createNode("rectangle");
  const { editor: emptyEditor } = makeEditorFixture(emptyNode);
  await ui.show(
    createElement(ImageInspector, {
      editor: emptyEditor,
      node: emptyNode,
      hideWhenEmpty: true,
      forceShowStudio: false,
    }),
  );
  assert.equal(
    ui.all("fieldset").length,
    0,
    "hideWhenEmpty without forceShowStudio must render null on empty node",
  );

  // Empty node with hideWhenEmpty=true & forceShowStudio=true reveals studio with 0 file inputs
  await ui.show(
    createElement(ImageInspector, {
      editor: emptyEditor,
      node: emptyNode,
      hideWhenEmpty: true,
      forceShowStudio: true,
    }),
  );
  assert.ok(
    ui
      .all("section")
      .some((s) => s.getAttribute("aria-label") === "AI 图像工作室"),
    "forceShowStudio must reveal ImageStudioSection for empty node",
  );
  assert.equal(
    ui.all("input").filter((el) => el.getAttribute("type") === "file").length,
    0,
  );
  assert.equal(fetchCount, 0);
  await ui.close();
});

test("ImageInspector preserves crop/rotation/adjustments on cutout and normalizes indexed PNG via canvas when available", async (t) => {
  const ui = await mountDom(t);
  const originalCreateElement = document.createElement.bind(document);
  let drewImageToCanvas = false;
  t.mock.method(document, "createElement", (tag: string) => {
    const el = originalCreateElement(tag);
    if (tag === "canvas") {
      Object.assign(el, {
        width: 0,
        height: 0,
        getContext: (kind: string) =>
          kind === "2d"
            ? {
                drawImage: () => {
                  drewImageToCanvas = true;
                },
              }
            : null,
        toDataURL: () => "data:image/png;base64,NORMALIZED_RGBA_PNG",
      });
    }
    return el;
  });

  class MockImage {
    naturalWidth = 128;
    naturalHeight = 96;
    width = 128;
    height = 96;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_val: string) {
      queueMicrotask(() => this.onload?.());
    }
  }

  const assetId = `img-${"a".repeat(64)}`;
  const cutoutAssetId = `img-${"b".repeat(64)}`;
  const editPayloads: Array<{ mode?: string; imageDataUrl?: string }> = [];
  installGlobals(t, {
    Image: MockImage,
    fetch: async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === "/api/agent/images/edit") {
        editPayloads.push(
          JSON.parse(String(init?.body ?? "{}")) as {
            mode?: string;
            imageDataUrl?: string;
          },
        );
        return new Response(
          JSON.stringify({
            assetId: cutoutAssetId,
            asset: {
              name: "cutout.png",
              width: 128,
              height: 96,
              data: "data:image/png;base64,AQ==",
            },
            engine: "local-alpha-matting",
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    },
  });

  const nodeWithAdjustments: DesignNode = {
    ...createNode("rectangle"),
    image: {
      assetId,
      fit: "contain",
      zoom: 2.5,
      x: 25,
      y: 75,
      rotation: 90,
      brightness: 1.2,
    },
  };
  const { editor, historyRef } = makeEditorFixture(nodeWithAdjustments, {
    [assetId]: {
      name: "indexed.png",
      width: 128,
      height: 96,
      data: "data:image/png;base64,AA==",
    },
  });

  await ui.show(
    createElement(ImageInspector, {
      editor,
      node: nodeWithAdjustments,
      hideWhenEmpty: true,
    }),
  );

  const cutoutBtn = ui
    .all("button")
    .find((b) => b.getAttribute("aria-label") === "去背抠图");
  assert.ok(cutoutBtn, "Expected 去背抠图 button");
  await ui.click(cutoutBtn);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  assert.equal(
    drewImageToCanvas,
    true,
    "Must normalize PNG inputs via Image + 2D canvas when available",
  );
  assert.equal(editPayloads.length, 1);
  assert.equal(editPayloads[0].mode, "remove_bg");
  assert.equal(
    editPayloads[0].imageDataUrl,
    "data:image/png;base64,NORMALIZED_RGBA_PNG",
  );

  const updatedImage = historyRef.current.present.nodes[0].image;
  assert.deepEqual(updatedImage, {
    assetId: cutoutAssetId,
    fit: "contain",
    zoom: 2.5,
    x: 25,
    y: 75,
    rotation: 90,
    brightness: 1.2,
  });

  await ui.close();
});

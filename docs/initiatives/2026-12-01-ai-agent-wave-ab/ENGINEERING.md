# Forma AI 设计 Agent 升级（Wave A + Wave B 联合战役）工程设计

- **最近更新日期**：2026-12-02
- **状态**：已实施并验收（v0.22.0）
- **架构红线**：严格遵守 `scripts/check-architecture.mjs`：
  - `src/domain/*.ts` 零 `react` / `react-dom` / `application` / `agent` / `compiler` / `runtime` / `infrastructure` / `editor` / `server` / `electron`；
  - `src/application/*.ts` 零 `react` / `react-dom` / `editor` / `infrastructure` / `server` / `electron`；
  - `src/compiler/*.ts` 与 `src/runtime/*.ts(x)` 零 `editor` / `infrastructure` / `server` / `electron`；
  - 全仓禁止 `: any`、`@ts-ignore`、`@ts-expect-error`，且 `as any` 总数不得超过既有 `1/1`（**本课题新增 `0` 处 `as any`**）；
  - `src/editor/*.css` 全部新样式必须放入 `@layer panels { ... }`，**`0` 新增 `!important`**；
  - 严禁将模型或图像 API Key 写入设计文件（`.forma` / `.forma.json`）、`localStorage` 或 `IndexedDB`，统一由服务端 `0600` 配置文件管理，返回前端必须脱敏（`maskedKey`）；
  - 未配置模型与生图供应商时，冷启动 `0` 次 `/api/agent/*` 网络请求。

---

## 一、系统总体分层架构

```text
+-----------------------------------------------------------------------------------+
| src/editor/ (UI3 Panels, Canvas Overlays, Modals, SSE Client)                     |
|  - AgentPanel.tsx / useAgentSession.ts / CanvasAgentBar.tsx / agent-client.ts     |
|  - StyleSlidersPopover.tsx  DesignDirectionCard.tsx  ExplorationBar.tsx           |
|  - ImageStudioSection.tsx   ImageProviderConfigTab.tsx (ModelConfigModal)         |
|  - CanvasPinOverlay.tsx     CodeConnectModal.tsx     SketchReconstructModal.tsx   |
|  - agent-wave-a.css / agent-wave-b.css (@layer panels, 0 !important)              |
+-----------------------------------------------------------------------------------+
            |                                                ^
            v HTTP/SSE (/api/agent/*)                        | Pure Transactions / State
+---------------------------------------+    +--------------------------------------+
| server/ (Loopback HTTP + 0600 Stores) |    | src/application/ (Pure State/Math)   |
|  - agent-http.ts (SSE partial + CRUD) |    |  - style-sliders.ts (live preview +  |
|  - agent-config-store.ts (routing)    |    |    single-step atomic token/node tx) |
|  - image-config-store.ts (0600)       |    |  - canvas-pins.ts (pin & lasso hit   |
|  - image-pipeline.ts (BYOK + SSRF)    |    |    testing + protected guard)        |
|  - code-connect.ts (safe repo scan)   |    |  - agent-session.ts                  |
+---------------------------------------+    +--------------------------------------+
            |                                                |
            v                                                v
+-----------------------------------------------------------------------------------+
| src/agent/ (Model Routing, Streaming, Code Connect Scanner, Prototypes, Vision)   |
|  - model-routing.ts        streaming-parser.ts     adapters.ts (tool delta)       |
|  - design-engine.ts        exploration.ts          context-builder.ts             |
|  - image-providers.ts      media-assets.ts         forma-tools.ts                 |
|  - interactive-wiring.ts   html-to-forma.ts        blueprint-compiler.ts          |
|  - code-connect-scanner.ts vision-reconstruct.ts                                  |
+-----------------------------------------------------------------------------------+
            |                                                |
            v                                                v
+---------------------------------------+    +--------------------------------------+
| src/domain/ (Schema & Pure Commands)  |    | src/compiler/ & src/runtime/         |
|  - design-direction.ts (DESIGN.md)    |    |  - runtime.ts (interactive parity)   |
|  - document.ts (+designDirection)     |    |  - component-project.ts (+codeConnect|
|  - commands.ts (+setDesignDirection)  |    |    metadata/import hints)            |
|  - library-schema.ts (+codeConnect)   |    |  - PrototypePlayer.tsx               |
+---------------------------------------+    +--------------------------------------+
```

---

## 二、核心模块与精确契约

### 1. 流式渐进编译与大小模型分级路由（Track A1）
- **`src/agent/model-routing.ts`**：
  - `assessDesignTaskComplexity(ctx: DesignChatContext, preference?: "auto" | "fast" | "flagship"): TaskComplexityAssessment`
  - 返回 `{ tier: "fast" | "balanced" | "flagship", reason: string, skipTools: boolean, skipCritique: boolean, maxToolTurns: number }`。
  - `selectRoutedModel(profile, assessment)`：仅在**当前已配置供应商的 `models` 列表**内挑选适配模型（若有视觉附件或草图重构则强制过滤 `supportsVision === true`；若用户显式设置了 `fastModel` / `flagshipModel` 且可用则优先；否则按已知快速家族如 `-mini` / `-flash` / `-haiku` / `deepseek-chat` / `qwen-plus` / `glm-4-air` 匹配，找不到时安全回退 `profile.selectedModel`，绝不跨未配置厂商探测）。
- **`src/agent/streaming-parser.ts`**：
  - `IncrementalDesignStreamParser`：消费流式文本增量与流式 `toolCalls[].arguments` 增量：
    - 当模型调用 `propose_html_design` 或输出含 HTML 区块时，增量提取已闭合的顶级块（`<section>` / `<header>` / `<nav>` / `<main>` / `<article>` / `<footer>` / `[data-forma-block]`）或完整的 `artboards[i]` 对象，产出 `{ sequence, kind: "artboard" | "html-chunk" | "blueprint-edits", partialDraft?, partialEdits?, boardIndex?, directionTitle? }`；
    - 当模型输出 Blueprint JSON 时，增量解析已闭合的 `edits[]` 数组项。
- **`server/agent-http.ts` SSE 扩展**：
  - 保留既有 `event: progress`、`event: result`、`event: error`；
  - 新增 `event: partial`：携带增量节流快照（最小间隔 `180ms` + 单调 `sequence`），前端 `streamAgentChat` 通过可选回调 `onPartial` 消费并在 `useAgentSession` 中防抖驱动 `editor.setPreview(...)` 渐进上画布。

### 2. `DESIGN.md`、多方案并排探索与动态视觉风格滑块（Track A3 / A4）
- **`src/domain/design-direction.ts` & `document.ts` & `commands.ts`**：
  - `designDirectionSchema`（可选字段挂在 `DesignDocument.designDirection`）：
    - `markdown: string`（`DESIGN.md` 全文，上限 32,000 字符）
    - `presetId?: string`
    - `styleTokens?: { density: number; radiusScale: number; saturation: number; primaryHueShift: number; fontMood: "modern" | "editorial" | "mono" | "playful" }`
    - `updatedAt?: string`
  - 新增命令 `{ type: "setDesignDirection", direction: DesignDirectionSpec | null }`，纳入 `transact` 与单步撤销栈。
- **`src/application/style-sliders.ts`**：
  - `captureStyleBaseline(doc, targetRootIds?)`：捕获目标画板及关联 Token/Variable 的基准快照，使滑块来回拖动始终相对基准幂等计算、零累计漂移误差；
  - `computeStyleSliderOperations(baseline, params, options)`：
    - 返回原子 `Operation[]`（调整 `setDesignSystem` 中匹配颜色/数值变量、`putToken`、`update` 非受保护容器的 `padding/insets/gap/rowGap/radius/corners/fill/color/stroke/fontFamily`）；
    - **受保护实例守卫**：凡 `instanceAncestor(doc, node.id)` 一律禁止直接改内部子层结构与内联几何，仅通过 Token / `designSystem.variables` / 合法文本外观覆写传导。
- **`src/agent/exploration.ts`**：
  - 定义 3 套差异化探索方向模板（`editorial-minimal` / `dense-functional` / `expressive-brand`），支持单次多方向结构化生成或 3 路并发方向生成；
  - `buildExplorationAdoptionTransaction(doc, previewResult, chosenRootId)`：单步提交选中方案并丢弃其余候选画板，或「全部保留」横向 96px 间距入画布。

### 3. 多模态生图 / 改图 / 抠图插件化管线（Track A2 / A4）
- **`src/agent/image-providers.ts` & `server/image-config-store.ts`**：
  - 6 个开放插件预设：`openai-image`、`bfl-flux`、`volc-doubao`、`siliconflow-image`、`comfyui-local`、`custom-image`；
  - 凭据存于 `configDir/image-providers.json`（权限 `0o600`），所有对外响应脱敏；
  - `validateImageEndpoint(baseUrl, providerId)`：仅允许 `https:`（`comfyui-local` 与用户显式 `custom-image` 可选本机回环 `http://127.0.0.1` / `localhost`），禁止内网元数据网段（`169.254.0.0/16`、`10.*` 等 SSRF 拦截，回环仅放行本机本地推理端口）。
- **`server/image-pipeline.ts`**：
  - `generateImageFromPlugin(...)`、`editImageFromPlugin(...)`（`replace_bg` / `remove_bg` / `variation`）；
  - **本地离线抠图降级（`removeBackgroundOffline`）**：对纯色/近景背景图支持纯 Node/TS 边缘采样泛洪软羽化去背（无需外网），并在结果标明 `engine: "remote-plugin" | "local-alpha-matting"`；云端 `generate` / `replace_bg` 未配置插件时直接返回可引导错误（不发任何外网请求）；
  - 所有生成/处理后的图片字节经 `inspectImageBytes` 校验魔数与尺寸、限制 `<= 12 MiB`、以 SHA-256 生成 `img-<64hex>` 并通过 `putImage` 入库。
- **`src/agent/forma-tools.ts`**：
  - 新增 `generate_image` 工具：注入可选 `options.imageGenerator`，未配置生图插件时透明回退 `search_stock_images` 并附带诊断提示。

### 4. Prompt-to-Interactive-App（Track B1）
- **`src/agent/interactive-wiring.ts` + `src/agent/html-to-forma.ts`**：
  - 在沙盒 DOM 解析阶段读取并映射以下声明式属性：
    - `data-forma-flow="<Flow Name>"` → 标记根画板为流程入口 `interaction.flow`
    - `data-forma-var="<name>:<boolean|number|string>:<default>"` → 自动合成文档级 `designSystem.collections` 与 `variables`
    - `data-forma-nav="<targetRefId>"`、`data-forma-overlay="<targetRefId>"`、`data-forma-overlay-pos="center|bottom"`、`data-forma-transition="<type>:<dir>:<ms>"`
    - `data-forma-action="back|close|reset|toggle:<var>|set:<var>=<val>|submit:<okRef>:<failRef>"`
    - `data-forma-condition="<var>==<val>"`（支持 `==`, `!=`, `>`, `<`）
    - `data-forma-bind="<var>"`（绑定至 `control` 输入/开关/进度，以及状态驱动条件规则）
    - `data-forma-scroll="vertical|horizontal|both"`
  - `mergeHtmlArtboardResults`：跨画板解析 `refId -> rootId` 及 `varName -> variableId`，并运行 `verifyInteractivePrototype()` 对全部交互进行闭环修复与 `prototypeIssues(afterDoc)` 零断链校验，确保 `PrototypePlayer` 与 React 导出工程行为 100% 一致。

### 5. Code-to-Forma 双向代码同步（开源 Code Connect，Track B2）
- **`src/domain/library-schema.ts`**：
  - `LibraryComponent` 新增可选 `codeConnect` Zod schema（含 `framework`, `sourcePath`, `importPath`, `exportName`, `storyTitle`, `propsMap`, `variantBindings`, `snippetTemplate`, `syncedAt`, `sourceHash`）。
- **`src/agent/code-connect-scanner.ts`**：
  - 零外部编译依赖的纯 TS 静态分析器 `scanReactCodebaseToLibrary(files, options)`：
    - 解析 CSS custom properties / Tailwind `@theme` & `tailwind.config` / W3C DTCG JSON → 转为 Forma `DesignSystem`（Collections/Variables/Modes）；
    - 解析 React TSX/JSX 组件定义、Props 接口/联合类型、默认属性值、Tailwind 类名外观映射（背景/文字色/圆角/内边距/边框/阴影）与 Storybook `*.stories.tsx` 变体导出；
    - 输出合规 `ComponentLibrary`（`parseLibrary` 校验 100% 通过）+ 自动生成的 `aiGuide` + 每个组件的 `codeConnect` 元数据 + 增量同步合并函数 `mergeScannedLibrary(existing, scanned)`（保留手写 `<!-- forma:custom-notes -->` 与兼容 `id`）。
- **`server/code-connect.ts`**：
  - 安全本地文件系统扫描器：检查 `repoPath` 为真实目录、`realpathSync` 规范化、黑名单拦截系统目录与隐藏凭据目录（`.git` / `.ssh` / `/etc` / `/System` / `/usr` 等）、拒绝逃逸出 `repoPath` 的软链、限制扫描深度与单文件 512 KiB / 总量 500 文件，同时支持前端直接传 `files[]`。
- **`src/compiler/component-project.ts`**：
  - 导出 React 工程时，若组件含 `codeConnect`，在生成组件头注释及可选 `code-connect.json` 清单中保留代码映射信息，支持双向对照。

### 6. 截图/手绘草图逆向重构 + 画布 Pin 局部批改（Track B3）
- **`src/application/canvas-pins.ts`**：
  - `hitTestCanvasPin(doc, worldPoint, bounds, selectionPolicy)`：通过几何与树结构命中精确可编辑图层（若落在受保护实例内部，自动定位外围最近可编辑容器或实例根并记录 `protectedInstanceRootId` + `hitPath` 面包屑）；
  - `collectNodesInLasso(doc, lassoRectOrPoints, bounds)`：计算圈选框/自由套索命中的同页图层集合，过滤锁定与跨实例冲突；
  - `buildPinPatchContext(doc, pins, region)`：生成注入 `AgentChatRequest` 的紧凑结构化上下文。
- **`src/agent/vision-reconstruct.ts`**：
  - `buildVisionReconstructRequest(doc, targetLibraryId, attachment, options)`：组装目标库 `LibraryManifest` 摘要（含 `page` / `block` / `component` 资产清单与 `<div data-forma-component>` 语法提示）+ `DESIGN.md` + 严格组件实例还原约束；
  - 严格检查模型 `supportsVision`，未启用视觉模型时不发送虚假请求、明确引导切换支持识图的模型。

---

## 三、降级与安全边界汇总

| 能力 | 未配置外部 Key / 离线态表现 | 安全边界 |
| --- | --- | --- |
| AI 路由与流式生成 | `0` 次 `/api/agent/*` 请求，手动编辑与导出 100% 可用 | 模型变更仍须经 `parseDocument` + `transact` + 预览采纳/撤销 |
| 风格滑块 & `DESIGN.md` | **100% 离线原生可用**，无需任何 AI 模型 | 保护组件实例内部结构，松手单步原子提交 `⌘Z` 可撤 |
| BYOK 生图 / 改图 / 抠图 | `0` 次外网请求；保留 44 张内置摄影；去背支持本地前景抠图选项 | 密钥仅存 `0600` 文件；SSRF URL 校验 + 魔数/尺寸校验 + `<= 12 MiB` |
| Prompt-to-Interactive-App | 已生成画板可在离线 `PrototypePlayer` 与 React 导出完整运行 | `prototypeIssues` 校验 0 悬空目标与非法链接；`openLink` 限 `https?://` |
| Code-to-Forma | **100% 本地扫描分析**，不上传代码到任何第三方模型 | 路径穿越/软链逃逸/敏感目录严格拒绝；文件数与字节上限保护 |
| 画布 Pin & 截图逆向重构 | Pin 坐标命中与圈选纯本地完成；重构在缺少视觉模型时诚实提示 | Pin/圈选不越过当前选区/保护实例边界；不执行任何不可信代码 |

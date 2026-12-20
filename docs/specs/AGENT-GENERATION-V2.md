# Forma Agent 生成引擎 V2 规格（现代视觉资产、HTML-to-Forma 编译与视觉自审）

- **最近更新日期**：2026-12-21
- **状态**：已实施并验收。多页预算和续画见 [v0.24.1 实测](../evidence/2026-12-03/agent-progress/REPORT.md)。
- **关联源码**：
  - Design Agent Harness 核心与增量直落工具：[types.ts](../../src/agent/harness/types.ts)、[agent-loop.ts](../../src/agent/harness/agent-loop.ts)、[loop-guard.ts](../../src/agent/harness/loop-guard.ts)、[context-manager.ts](../../src/agent/harness/context-manager.ts)、[skill-loader.ts](../../src/agent/harness/skill-loader.ts)、[canvas-tools.ts](../../src/agent/harness/canvas-tools.ts)、[index.ts](../../src/agent/harness/index.ts)、[agent-bridge.ts](../../server/agent-bridge.ts)
  - 单步撤销检查点与多轮持久化：[agent-turn-history.ts](../../src/application/agent-turn-history.ts)、[agent-session-store.ts](../../src/infrastructure/agent-session-store.ts)、[AgentTimeline.tsx](../../src/editor/agent/AgentTimeline.tsx)、[SessionSwitcher.tsx](../../src/editor/agent/SessionSwitcher.tsx)、[CanvasWorkingHud.tsx](../../src/editor/CanvasWorkingHud.tsx)
  - 矢量图标库：[icon-library.ts](../../src/agent/icon-library.ts)（369 枚零 React 依赖 Lucide 矢量图标）
  - 摄影媒体资产管线：[media-assets.ts](../../src/agent/media-assets.ts)（44 张经核验精选摄影目录 + Openverse/Wikimedia/Unsplash/Pexels 扩展 + SSRF 安全本地化与离线 PNG 兜底）
  - 流式渐进编译与分级路由：[model-routing.ts](../../src/agent/model-routing.ts)、[streaming-parser.ts](../../src/agent/streaming-parser.ts)、[adapters.ts](../../src/agent/adapters.ts)、[design-engine.ts](../../src/agent/design-engine.ts)
  - 多方案探索、`DESIGN.md` 与动态风格滑块：[design-direction.ts](../../src/domain/design-direction.ts)、[style-sliders.ts](../../src/application/style-sliders.ts)、[exploration.ts](../../src/agent/exploration.ts)、[StyleSlidersPopover.tsx](../../src/editor/StyleSlidersPopover.tsx)、[DesignDirectionCard.tsx](../../src/editor/DesignDirectionCard.tsx)、[ExplorationBar.tsx](../../src/editor/ExplorationBar.tsx)
  - 多模态生图 / 改图 / 抠图 BYOK 管线：[image-providers.ts](../../src/agent/image-providers.ts)、[image-config-store.ts](../../server/image-config-store.ts)、[image-pipeline.ts](../../server/image-pipeline.ts)、[ImageStudioSection.tsx](../../src/editor/ImageStudioSection.tsx)、[ImageProviderConfigTab.tsx](../../src/editor/ImageProviderConfigTab.tsx)
  - 声明式活原型装配：[interactive-wiring.ts](../../src/agent/interactive-wiring.ts)、[html-to-forma.ts](../../src/agent/html-to-forma.ts)、[blueprint-compiler.ts](../../src/agent/blueprint-compiler.ts)、[html-forma-sandbox.ts](../../src/infrastructure/html-forma-sandbox.ts)、[PrototypePlayer.tsx](../../src/runtime/PrototypePlayer.tsx)、[runtime.ts](../../src/compiler/runtime.ts)
  - 截图/草图逆向重构与画布 Pin 局改：[vision-reconstruct.ts](../../src/agent/vision-reconstruct.ts)、[canvas-pins.ts](../../src/application/canvas-pins.ts)、[CanvasPinOverlay.tsx](../../src/editor/CanvasPinOverlay.tsx)、[SketchReconstructModal.tsx](../../src/editor/SketchReconstructModal.tsx)
  - 编辑器界面与服务端：[AgentPanel.tsx](../../src/editor/AgentPanel.tsx)、[CanvasAgentBar.tsx](../../src/editor/CanvasAgentBar.tsx)、[agent-client.ts](../../src/infrastructure/agent-client.ts)、[agent-http.ts](../../server/agent-http.ts)
- **验收方式**：`tests/agent-streaming-routing.test.ts`、`tests/image-pipeline.test.ts`、`tests/design-direction-sliders.test.ts`、`tests/interactive-app-wiring.test.ts`、`tests/canvas-pins-and-reconstruct.test.ts`、`tests/wave-a-ui-contracts.test.ts`、`tests/wave-b-ui-contracts.test.ts`、`tests/agent-http-integration.test.ts`、`npm run test:browser -- agent-wave-ab agent-canvas-chat`、`npm run test:exports -- agent-wave-ab` 及 [Wave A + Wave B 验收报告](../evidence/2026-12-01/ai-wave-ab/REPORT.md)。

**0.25.0 生效的多页行为**见[多页设计任务的执行与交付](AGENT-DESIGN-DELIVERY.md)。下文早期版本中的步数终止与连接描述仅用于历史对照。

---

## 一、双引擎职责边界

| 场景 | 推荐引擎 | 核心输出 |
| --- | --- | --- |
| **整屏新建 / 灵感探索 / 复杂现代视觉重设计** | **HTML/CSS-to-Forma（`propose_html_design`）** | 安全 HTML/CSS + 本地化摄影图 + Lucide 矢量图标 → 零脚本沙盒 DOM 真实排版 → 1:1 编译为可编辑原生 Forma `Transaction` |
| **选中画板局部精修 / 组件实例覆写 / 变量绑定** | **Forma Blueprint（`propose_design_changes`）** | 原子 `edits`/`artboards` 事务，支持 `type: "icon"`、`type: "image"`、组件按名/变体覆写与选区隔离 |

## 二、视觉资产与材质契约

1. **内置语义矢量图标（`search_icons` / `type: "icon"` / `data-icon="..."`）**：
   - 内置 240+ Lucide 24×24 矢量图标，支持中英文同义词映射；编译为原生可编辑 `vector` 图层（统一 `strokeLinecap: "round"`、`strokeLinejoin: "round"`）。
2. **安全摄影配图（`search_stock_images` / `type: "image"` / `data-stock-query`）**：
   - 仅允许 `https:` 且命中受控白名单域名（如 `images.unsplash.com`、`images.pexels.com`、`upload.wikimedia.org`），单图 ≤ 1.5 MiB、超时 ≤ 10s、魔数与宽高解析后以 SHA-256 生成 `img-<64hex>` 资产 ID，经 `putImage` 本地化写入文档；离线自动降级为高质感程序化纹理位图。
3. **现代材质原语**：
   - 蓝图与 HTML-to-Forma 均完整支持 `backdropBlur` / `backdropSaturation` / `backdropBrightness`（毛玻璃）、`cornerSmoothing`（超椭圆圆角）、多层阴影（含 `inset` 顶部 1px 高光边）、多色标线性/径向渐变、`strokeSides` 单边描边与内联 `<svg>` 矢量图表。

## 三、多模态视觉自审闭环（`POST /api/agent/critique`）

- 当模型声明 `capabilities.supportsVision === true` 且用户启用「视觉自审精修」时：
  1. 初稿编译为原生画板后，浏览器端调用 `exportNodeAsRaster()`（或评测端 Chromium 截图）生成真实渲染 PNG；
  2. 将渲染图回传 `POST /api/agent/critique`，由模型对照设计总监清单（视觉层级、留白韵律、贴边与溢出、图文对比度、图标与配图协调性）输出 1 轮定向精修提案；
  3. 不支持视觉的模型或关闭开关时自动跳过，零报错。

## 四、安全红线

- HTML 消毒强制剥离 `<script>`、`<iframe>`、`<object>`、`<embed>`、`on*=`、`javascript:`、`@import url(...)`；
- 浏览器排版沙盒固定为 `<iframe sandbox="allow-same-origin">`，永不授予 `allow-scripts`；
- 摄影下载器严禁访问 `localhost`、环回地址、内网 IP 与非白名单域名；
- 最终输出必须通过 `parseDocument` 与 `transact` 校验，并进入既有的「画布预览 HUD → 人工采纳 → 单步撤销」闭环。

---

## 五、Wave A & Wave B 核心升级（`v0.22.0`，已实施并验收）

### 5.1 流式渐进上画布与大小模型分级路由
- **确定性复杂度路由（`assessDesignTaskComplexity` / `selectRoutedModel`）**：综合选区状态、指令意图、附件与探索数输出 `fast` / `balanced` / `flagship`。单选局部改字或单属性微调自动走 `fast` 单发快路径（跳过多轮工具与重视觉自审，优先选用同供应商快速模型或已配置 `fastModel`）；多屏新建、3 方案探索、视觉重构与范围确认走 `flagship`。SSE 新增 `event: route` 告知前端所选档位与模型。
- **渐进流式上画布（`IncrementalDesignStreamParser` + SSE `event: partial`）**：实时增量扫描三协议（OpenAI / Anthropic / Gemini）流式 tool-call `propose_html_design` 参数与 HTML 块，每当首个完整画板或块闭合即经 SSE 推送 `event: partial`，客户端以严格单调序列号驱动无脚本沙盒（`sandbox="allow-same-origin"`）编译并通过 `setLocalPreview` 实时上画布；取消、切 Tab、切页或版本变化立即清空流式预览，不留脏节点。

### 5.2 `DESIGN.md` 美术指导、3 方案并排探索与画布动态视觉风格滑块
- **文档级 `DESIGN.md`**：`DesignDocument` 新增向后兼容可选字段 `designDirection` 与原子事务 `setDesignDirection`（支持 `⌘Z` 单步撤销）。左侧 AI 面板集成可折叠 [DesignDirectionCard.tsx](../../src/editor/DesignDirectionCard.tsx)（内置预设、从当前画布提取、导入/导出 `.md`），自动注入每轮生成上下文。
- **3 方案并排探索（`1 Prompt → 3 方向`）**：开启「3方案」后同时生成 3 套差异化方向画板，采纳后弹出画布顶部悬浮 [ExplorationBar.tsx](../../src/editor/ExplorationBar.tsx)（`方案 A/B/C` 聚焦对比、`采用选中方案` 原子移除未选候选、`全部保留`、`取消方案`），全程支持单步撤销且保留视觉自审后的探索标记。
- **画布动态视觉风格滑块（[StyleSlidersPopover.tsx](../../src/editor/StyleSlidersPopover.tsx) + [style-sliders.ts](../../src/application/style-sliders.ts)）**：支持实时调节 `留白密度`（`0.6×–1.5×`）、`圆角曲率`（`0–2.0×`）、`色彩饱和度`（`0.3×–1.4×`）、`主色倾向`（`-180°–+180°`）与 `排版风格`（`modern` / `editorial` / `mono` / `playful`）。基于非叠加基线（`captureStyleBaseline`）连续调参不发生倍乘漂移，联动 `designSystem.variables` / `tokens` 且严格保护组件实例结构，拖动实时走局部预览、`pointercancel` 回滚、松手/应用原子提交单步撤销，重置恢复初始基线且 `Escape` 随时关闭。

### 5.3 BYOK 多模态生图 / 改图 / 抠图插件管线
- 内置 6 类插件预设：`openai-image`、`bfl-flux`、`volc-doubao`、`siliconflow-image`、`comfyui-local`（免 Key 本机回环）、`custom-image`（OpenAI 兼容接口 + 可选独立抠图 URL，跨域隔离 Bearer Key）。凭据独立存储于本机 `0600` 文件 `~/.forma/image-providers.json`，前端全脱敏且冷启动 `0` 次请求。
- 右栏「图像填充」接入 [ImageStudioSection.tsx](../../src/editor/ImageStudioSection.tsx) 支持「AI 生图 / 换背景 / 去背抠图」，去背抠图在未配置云端插件时自动降级为纯本机 8 位 PNG 前景边缘抠图（保留原图层裁切、旋转与调色参数），并同步暴露给 Agent 工具 `generate_image`。

### 5.4 Prompt-to-Interactive-App（生成即活原型）
- [interactive-wiring.ts](../../src/agent/interactive-wiring.ts) 在 HTML/Blueprint 阶段解析 `data-forma-flow`、`data-forma-ref`、`data-forma-nav`、`data-forma-overlay`、`data-forma-overlay-pos`、`data-forma-action`（`navigate` / `overlay` / `back` / `close` / `reset` / `set` / `toggle` / `submit`）、`data-forma-else`、`data-forma-condition`、`data-forma-var` / `data-forma-vars`、`data-forma-bind` / `data-forma-bind-text` / `data-forma-bind-visible`、`data-forma-transition` 与 `data-forma-scroll`。
- 自动跨板解析 `ref:` / `var:` 符号、合成 `designSystem.variables` 并执行断链校验；采纳后可在 AI 面板直接点击「点击试玩活原型」进入 [PrototypePlayer.tsx](../../src/runtime/PrototypePlayer.tsx)，且与导出 React 工程（[runtime.ts](../../src/compiler/runtime.ts)）保持行为 100% 一致（含节点局部模式帧与显式表单控件状态同步）。

### 5.5 截图 / 草图逆向组件重构与画布 Pin 局部批改
- **画布图钉局改（Touch Edit）**：[CanvasPinOverlay.tsx](../../src/editor/CanvasPinOverlay.tsx) + [canvas-pins.ts](../../src/application/canvas-pins.ts) 支持点击钉图钉或拖拽框选区域（单批上限 `24` 枚图钉、单条 `1000` 字，发送前校验失败保留草稿不误清），将精确命中 `targetNodeId` 与区域边界经 `pinContext` 注入系统提示与工具模式 JSON 上下文，严格限定选区与受保护实例边界。
- **截图 / 草图逆向重构**：[SketchReconstructModal.tsx](../../src/editor/SketchReconstructModal.tsx) + [vision-reconstruct.ts](../../src/agent/vision-reconstruct.ts) 支持拖拽、粘贴、上传或画布位图右键一键预载参考图，选择「竞品截图高保真重构 / 白板草图语义成稿」、目标组件库与映射严格度（`strict-library` / `hybrid-native`），引导视觉模型调用 `search_components` 并以 `<div data-forma-component>` 产出 100% 可编辑原生图层与受保护 `Instance`（未配置视觉模型时诚实提示，启用本机 Codex 时显式走配置好的视觉网关）。

---

## 六、Design Agent Harness 架构升级（`v0.23.0`，已实施并验收）

为根治 `v0.22.0` 中 `deepseek-flash` 等模型长流输出时出现的「无限循环进度提示 + 空白画布空等 + 末尾强制采纳」痛点，内置 AI 全面升级为 **Design Agent Harness** 模式（对标 Paper / Pencil 实时增量落画布体验，保持与外部 11 工具 MCP 公共契约及 `local-codex` 审阅锁完全兼容）：

### 6.1 增量直落画布工具与双向回环沙盒 Bridge
- **8 项增量工具（[canvas-tools.ts](../../src/agent/harness/canvas-tools.ts)）**：`create_artboard`（唯一匹配空白画板时原地复用，如居中空 `iPhone 16`；否则安全落位旁侧并自动平滑跟焦）、`append_html_section`（按 4–6 个语义区块逐段调用浏览器无脚本沙盒 `compileHtmlSectionInBrowser` 实时落画布并回传实测高度 / `remainingHeight` / 溢出告警）、`mutate_nodes`（原位增改删与组件实例安全更新）、`set_design_tokens`、`wire_prototype`、`inspect_layout`、`capture_screenshot`（视觉模型自主按需看图自查，取代旧版阻塞式生成后 `/api/agent/critique`）与 `finish_artboard`。
- **服务端保序双向回环 Bridge（[agent-bridge.ts](../../server/agent-bridge.ts) + `POST /api/agent/harness/tool-result`）**：单次运行绑定随机高熵 `bridgeToken`（`X-Forma-Bridge-Token` 常量时间比对 + 回环 `Host`/`Origin` 校验，桌面端 `electron/main.mjs` 显式透传与白名单放行）；服务端收到浏览器沙盒编译结果并校验通过后统一经 SSE 下发 `event: canvas_op`，确保服务端与浏览器文档树及截图顺序严格一致。
- **反死循环与传输护栏（[loop-guard.ts](../../src/agent/harness/loop-guard.ts) + [adapters.ts](../../src/agent/adapters.ts)）**：全三协议（OpenAI `reasoning_content` / Anthropic `thinking_delta` / Gemini `thought`）原生流式思考文本与 DeepSeek DSML 实时抽取；单步空闲超时保护（`idleTimeoutMs` + `AdapterIdleTimeoutError`）、8 秒 SSE `: keepalive` 心跳、3 档反死循环检测（连续重复工具调用 / 无进展步骤 / 上限步数）及 `supportsTools === false` 或首步 HTTP 400 自动降级。图片本地化改为有界并发（并发 4、单图默认 5s 超时）。

### 6.2 Direct-to-Canvas 与单步撤销检查点（`TurnCheckpoint`）
- 内置 AI 默认取消生成完毕后的强制「采纳到画布 / 应用到画布」弹窗与预览锁定；每完成一个语义区块立即成为真实可点击编辑的原生图层。
- 整轮所有增量 `canvas_op` 通过 [agent-turn-history.ts](../../src/application/agent-turn-history.ts) 合并为 **1 条 `⌘Z` 撤销历史**，并在最新回复头部与回执条提供一键「撤回本轮」按钮；中途手动撤销、切稿或停止生成时自动回滚或保留已完成区块并附可撤销检查点。外部非信任 MCP/A2A 审阅模式与 `local-codex` 继续保留原有 `pendingProposal` 审阅锁。

### 6.3 透明时间轴、蓝点施工 HUD、多轮上下文压缩与 Skill 三层披露
- **透明执行 UI**：[AgentTimeline.tsx](../../src/editor/agent/AgentTimeline.tsx) 实时展示可折叠流式思考抽屉与每个工具/落画布步骤的耗时、状态与「定位图层」按钮；[CanvasWorkingHud.tsx](../../src/editor/CanvasWorkingHud.tsx) 在施工画板上方渲染 Paper 风格蓝色动态圆点状态条（避让 `ArtboardLabel`）与剩余区域骨架占位条及停止按钮。
- **上下文工程与持久化多轮对话（[context-manager.ts](../../src/agent/harness/context-manager.ts) + [agent-session-store.ts](../../src/infrastructure/agent-session-store.ts)）**：按文件持久化多会话于独立 IndexedDB（`forma-agent-sessions-v1`，多窗口写入按轮次 ID 合并防覆盖），支持 [SessionSwitcher.tsx](../../src/editor/agent/SessionSwitcher.tsx) 切换/新建/删除/手动整理上下文；每轮自动附带 `Node Ledger` 与 `ManualEditDiff`（保护设计师手改图层），并在上下文达到 `60%` / `78%` 预算时自动执行工具观测折叠与有界摘要压缩（≤ 11.8K 字符、≤ 24 条最近节点账本）。
- **Skill 三层渐进式披露（[skill-loader.ts](../../src/agent/harness/skill-loader.ts)）**：移除底部常驻「本轮技能」勾选抽屉，L1 紧凑目录随动态状态注入，L2 正文按需激活（修复旧版 `buildFormaSkillAdaptationNote` 中禁止 HTML 输出与 HTML-First 工具的冲突），L3 参考文档按需分页检索/读取并在超预算时淘汰最旧 L3 片段。

### 多页预算、中断与续画（v0.24.1）

- 内置 Harness 按模型工具轮次计算预算。普通单页 48 轮，选区编辑 24 轮，三方向探索 60 轮。显式单页预算优先。单选无子层的根 frame 取得 48 轮。声明两页以上后，安全上限取显式预算与 `min(200, max(80, 30 × 页数))` 中的较大值。距上限还剩三轮时提醒收尾。
- 同轮内的任意画布变更或成功的 `set_design_plan`、`finish_artboard`、`wire_prototype`、`set_design_tokens` 清零停滞计数。连续五个工具轮次都无进展时发出引导，八轮时停止并记录 `doom_loop`。连续三次工具失败或同一签名失败三次的保护继续独立生效。
- 已完成页需要 `status === "done" && qaPass !== false`。最新有效轮次有未完成页，或以 `step_budget / idle_timeout / doom_loop / aborted` 停止时，面板在空闲后展示琥珀色状态。点击「继续完成剩余页面」立即带原计划、画板 ID 与节点账本提交；多页续画清空请求中的选区。已有可撤销检查点时可撤回本轮；刷新后仍可续画。

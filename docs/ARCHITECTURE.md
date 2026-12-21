# 设计平台架构与实现约定

最近更新日期 2026-12-21 · 状态 已实施并验收（[核验范围](evidence/2026-12-21/dependency-isolation/README.md)） · 关联源码 [装配](../src/main.tsx)、[持久化](../src/infrastructure/workspace-persistence.ts)、[领域](../src/domain/)、[协议](../src/contracts/)、[构建检查](../scripts/check-built-dependencies.mjs)

**2026-12-21 · 依赖与属性栏**　[存储和模块依赖](#存储和模块依赖)已消除文件、记忆、组件库的互引。属性面板根据[领域规则](../src/domain/effects.ts)列出有效效果，经[控制器](../src/editor/useEffectInspector.ts)与共享文档事务更新。底色、描边、效果的隐藏状态与值分离。[交互及兼容性](initiatives/2026-12-21-effect-inspector/ENGINEERING.md)

**2026-12-21 · 菜单与规则扩展**　[共享清单](../shared/menu-catalog.json)供 Web 和 Electron 直接读取，Vite 保留原有的 dist 副本。Electron 仅持有系统角色、菜单状态与请求编号。活动工作台和编辑器核对上下文并调用已有操作。插件以严格 JSON 声明参数，[领域规则](../src/domain/plugin-rules.ts)只收本次的尺寸或名称和临时句柄。[应用层](../src/application/plugins.ts)审查选区和资源导出影响，宿主在共同事务进入历史前执行 validateResult。授权、最近命令和运行会话不进入设计稿或交付工程。详见[规格](specs/MENUS-AND-PLUGINS.md)。

**2026-12-20 · 圆角类型（已实施并验收，Web 范围）**　[可选样式字段](../src/domain/node.ts) `cornerCurve` 为 `circular | continuous | squircle | custom`。缺省时，正的 `cornerSmoothing` 沿用已有平滑算法，其他值用圆弧。[几何模块](../src/domain/smooth-corners.ts)依据边长、四角半径和类型生成控制点，[描边模块](../src/domain/stroke-geometry.ts)负责轮廓、描边和普通阴影。向量化、画板缩略图、开发模式、SVG 与玻璃光照共用同一形状定义。

[绘制计划](../src/compiler/corner-paint.ts)只在需要分开绘制底面和内容，或需要跟随容器尺寸、断点和半径变量时生成。[画布与运行时](../src/runtime/CornerSurface.tsx)调用[几何计算](../src/runtime/corner-surface.ts)按需重算背景轮廓、蒙版、描边和透镜，独立 React 工程携带相同的几何模块。普通静态圆角走轻量分支。旧文档不做批量改写。[字段、兼容性及浏览器差异](initiatives/2026-12-20-ios-corner-styles/ENGINEERING.md)

**2026-12-20 · 移动设计系统与液态玻璃。** [文档字段](../src/domain/node.ts)中的可选 `style.liquidGlass` 包含可见性及 0–100 的透光、折射、高光参数。它参与效果样式、实例覆盖和原生文件读写。旧版 Forma Mobile r2 从保存的组件来源识别原有玻璃层，不重写用户文件。图层的底色、变量、模糊和子节点保持独立。[材质编译](../src/compiler/liquid-glass.ts)生成形状与颜色描述，画布和完整 React 工程共用 [FormaRuntime](../src/runtime/FormaRuntime.tsx)。[SVG 导出](../src/compiler/liquid-glass-svg.ts)复用法线、高光和扩散遮罩，仅引用导出范围内更早的绘制内容。折射贴图属于临时渲染缓存，不进入文档或组件快照。

[玻璃几何](../src/runtime/glass-lens.ts)生成法线、反光与扩散遮罩。[控制器](../src/runtime/useLiquidGlass.ts)管理指针与测量，[视图](../src/runtime/LiquidGlass.tsx)绘制材质，透光调节只改变一层底色的浓度。Chromium 通常直接过滤背景。带连续圆角裁剪的控件在原尺寸由外框取样，缩小后使用局部投影。WebKit 对下层装饰底图使用[局部投影](../src/runtime/glass-artwork.ts)，以普通滤镜弯折边缘，中心保留容器背景模糊。取样限于可见区域附近。取样节点不带设计 ID、文本和可交互内容。连续圆角的裁剪与反光共享同一条曲线。SVG 以取样窗口筛选之前的绘制，避免递归展开整棵图层树。这些模块均随 React 工程交付，加入[工程更新清单](../src/compiler/runtime-sources.ts)。[主屏和月历的实现](initiatives/2026-12-20-ios-glass-reference/ENGINEERING.md) · [WebKit 实现与边界](initiatives/2026-12-20-safari-glass/ENGINEERING.md) · [工程契约](initiatives/2026-12-20-liquid-glass/ENGINEERING.md) · [移动库](MOBILE-LIBRARY.md)

**2026-12-19 · 编辑器与导出控件**　编辑器图标由 [icons.tsx](../src/editor/icons.tsx) 统一绘制，独立于画布素材。文档保留原值与稳定 ID。[runtimeControl](../src/compiler/runtime.ts) 比对控件与源变体，只给运行时数据添加 `initialOverride` 和 `optionsOverride`，由 [FormaRuntime](../src/runtime/FormaRuntime.tsx) 还原初始状态。原型计时器按时长合并，[prototype-machine](../src/runtime/prototype-machine.ts) 限定到期规则，预览和 React 工程共用。[验收](evidence/2026-12-19/interface-delivery/README.md)

**2026-12-15 · 依赖检查与会话隔离。** `npm run lint:arch` 检查源码分层，`node scripts/report-dependencies.mjs` 输出直接依赖与静态循环。应用会话只读取[历史记录标识](../src/agent/episode-identity.ts)，会话存储使用[独立 IndexedDB 操作](../src/infrastructure/indexed-db.ts)。服务与浏览器共用[图片头检查](../src/domain/image-bytes.ts)。服务端 HTML 清洗接收当前调用的模板，保留浏览器入口。[依赖契约与复跑](initiatives/2026-12-15-code-health/ENGINEERING.md) · [已知互引与后续](initiatives/2026-12-15-code-health/TASKS.md)

**2026-12-12 · 0.29.0 同时起稿与视觉复核**　[页面调度器](../src/agent/harness/parallel-pages.ts)允许空白稿的 2 至 4 页在建立计划后各自请求模型。超出上限仍由已完成的实际画板提供参考。分支仅生成隔离草稿，分派、收稿、文档版本校验和原型连接共用主任务执行器。[本机结构化增量](../server/structured-codex.ts)只向上层交付隔离会话的文本快照与用量。画布的临时层及视角跟随不修改设计文档。[具体协议](AGENT-PROTOCOL.md)

[HTML 转换](../src/agent/html-to-forma.ts)根据同轴实际间隙决定保留原生自动布局或使用测量位置。[多边形几何](../src/domain/artwork.ts)由 SVG、静态图、AI 复核和设计检查共用，交互命中规则独立。组件状态新增可选 `motion`。读入和编译均限于已映射预设，预览与独立 React 共用 [FormaRuntime](../src/runtime/FormaRuntime.tsx)。[覆盖与边界](evidence/2026-12-12/observed-workflows/SUMMARY.md)

**2026-12-12 · 多页生成与组件状态**　页面调度器负责隔离起稿并按文档修订顺序写入，临时预览及文字帧进度不进文档。内置引擎与托管 Codex 复用调度。[导入的组件交互](specs/DESIGN-FILE-IMPORT.md)使用可选 `interaction.variantChange`，记录 `trigger` 和 `from/to` 的库、组件及变体 ID。编译器按模板解析外观差异，预览与 React 共享运行时，工程回写保留原型元数据。原文件无此字段时沿用旧行为。

**2026-12-12 · 检查与交付一致性**　编辑模式控制到文档事务层，开发检查对切页使用临时状态。局改按请求确定目标，并将正式结果与原始文档对照。回写使用工程基线、当前稿、开发改动三方合并。外部 Agent 与界面复用 React 生成器。Node 从运行时目录读取播放器源码，桌面端构建由 `scripts/build-agent.mjs` 内嵌同一份源码，安装后无需本地仓库。[详细约定](specs/DELIVERY-RELIABILITY.md)

**2026-12-11 · 流式绘制。** 工具参数经增量解析、权限检查与内容过滤，进入仅服务本轮的预览仓库。隔离排版由画布订阅，每个区块复用一个无脚本 iframe。正式写入继续经过文档事务。托管 Codex 使用按轮次隔离的临时只读进程，发送需求前校验握手，交付检查独立执行。[工程边界](initiatives/2026-12-11-live-generation/ENGINEERING.md)

**0.25.0 · 交付检查与双页生成。** 内置与托管 CLI 共享实际文档完成检查，技术性换轮保留执行器与画板 ID。内置以隔离的并行草稿生成两页，经同一个画布执行器串行写入。编辑器从已提交文档生成可下载快照。[操作契约](specs/AGENT-DESIGN-DELIVERY.md) · [实现边界](initiatives/2026-12-11-agent-delivery/ENGINEERING.md)。

**2026-12-02 · 0.23.0 Forma AI Design Agent Harness 架构升级。** 在 `src/agent/harness/` 新增纯逻辑 Harness 子系统：[types.ts](../src/agent/harness/types.ts)、[agent-loop.ts](../src/agent/harness/agent-loop.ts)（多步流式代理循环与反死循环）、[loop-guard.ts](../src/agent/harness/loop-guard.ts)、[context-manager.ts](../src/agent/harness/context-manager.ts)（静动态分层提示词、工具观测折叠、三档上下文预算自动压缩、`Node Ledger` 与 `ManualEditDiff`，并将不可信历史记忆隔离至用户消息）、[skill-loader.ts](../src/agent/harness/skill-loader.ts)（L1/L2/L3 三层按需披露与淘汰）、[canvas-tools.ts](../src/agent/harness/canvas-tools.ts)（8 项增量直落画布工具与安全选区守卫）与 [index.ts](../src/agent/harness/index.ts)（含非工具模型与首步 HTTP 400 自动降级）。在 `src/domain/library.ts` 为 `planSwitchInstance` 补齐无碰撞确定性 UUID 子层派生，保证跨桥实例插槽替换两端 ID 严格一致。在 `src/application/` 新增零 React/DOM 的单步撤销检查点与手动差异引擎 [agent-turn-history.ts](../src/application/agent-turn-history.ts)，在 `src/infrastructure/` 新增独立多会话 IndexedDB 持久仓 [agent-session-store.ts](../src/infrastructure/agent-session-store.ts)（`forma-agent-sessions-v1`，多窗口按轮次合并）。在 `server/` 新增双向回环工具桥 [agent-bridge.ts](../server/agent-bridge.ts) 并接入 [agent-http.ts](../server/agent-http.ts) 与 [electron/main.mjs](../electron/main.mjs)（`X-Forma-Bridge-Token` 透传与 `harness/tool-result` 放行）。在 `src/editor/` 新增全 `@layer panels`（`0` 新增 `!important`）样式表 [agent-harness.css](../src/editor/agent-harness.css)、[AgentTimeline.tsx](../src/editor/agent/AgentTimeline.tsx)、[SessionSwitcher.tsx](../src/editor/agent/SessionSwitcher.tsx)、[CanvasWorkingHud.tsx](../src/editor/CanvasWorkingHud.tsx) 与 `compileHtmlSectionInBrowser`；全仓 `npm run lint:arch` 持续保持 `0` 违规、`as any: 1/1`、`CSS !important: 3/25`。[课题文档](initiatives/2026-12-02-design-agent-harness/PRD.md)

**2026-12-02 · 0.22.0 Forma AI 设计 Agent 升级（Wave A + Wave B）。** 在 `src/domain/` 保持零 React/基础设施依赖的前提下新增可选文档字段 `designDirection`（[design-direction.ts](../src/domain/design-direction.ts)）、原子事务 `setDesignDirection`（[commands.ts](../src/domain/commands.ts)）与 `LibraryComponent.codeConnect`（[library-schema.ts](../src/domain/library-schema.ts)），向后兼容全部历史 `.forma` / `.forma.json` 与 `forma/library` 文件。在 `src/application/` 新增纯计算模块 [style-sliders.ts](../src/application/style-sliders.ts)（非叠加基线风格调参、联动 Token 且严格保护组件实例结构）与 [canvas-pins.ts](../src/application/canvas-pins.ts)（图钉命中解析与批量约束校验）。在 `src/agent/` 新增大小模型复杂度分级路由 [model-routing.ts](../src/agent/model-routing.ts)、增量流式解析器 [streaming-parser.ts](../src/agent/streaming-parser.ts)、多方案探索布局与原子采纳 [exploration.ts](../src/agent/exploration.ts)、6 家 BYOK 生图插件预设 [image-providers.ts](../src/agent/image-providers.ts)、声明式活原型装配引擎 [interactive-wiring.ts](../src/agent/interactive-wiring.ts)、零外部编译依赖 React/Tailwind/Storybook 静态扫描器 [code-connect-scanner.ts](../src/agent/code-connect-scanner.ts) 与截图/草图组件逆向重构提示编排 [vision-reconstruct.ts](../src/agent/vision-reconstruct.ts)。在 `server/` 新增 `0600` 图像凭据仓 [image-config-store.ts](../server/image-config-store.ts)、SSRF 安全生图/改图/本地 PNG 抠图管线 [image-pipeline.ts](../server/image-pipeline.ts) 与安全本机代码库读取器 [code-connect.ts](../server/code-connect.ts)（拦截敏感系统/凭据目录及符号链接逃逸，上限 `15,000` 条目）。在 `src/compiler/` 与 `src/runtime/` 同步 [component-project.ts](../src/compiler/component-project.ts)（输出 `src/code-connect.json` 并在 [project-revision.ts](../src/infrastructure/project-revision.ts) 清单登记）与 [runtime.ts](../src/compiler/runtime.ts) / [PrototypePlayer.tsx](../src/runtime/PrototypePlayer.tsx) 活原型节点模式与表单控件同步。编辑器新增全部 `@layer panels`（`0` 新增 `!important`）样式表 [agent-wave-a.css](../src/editor/agent-wave-a.css) / [agent-wave-b.css](../src/editor/agent-wave-b.css) 及对应 UI3 组件；全仓 `npm run lint:arch` 保持 `0` 违规、`as any: 1/1`、`CSS !important: 3/25`。[课题文档](initiatives/2026-12-01-ai-agent-wave-ab/PRD.md)

本机 Codex 的多画板生成使用 [codex-flow.ts](../src/agent/codex-flow.ts) 校验有向图并编译原生文档事务。局部改稿继续应用于选区，原型与导出共用 [prototype-machine.ts](../src/runtime/prototype-machine.ts) 执行联网条件和备用动作。

**2026-11-30 · React 工程回写。** 文件菜单把 ZIP 交给 `src/infrastructure/project-writeback.ts`。它校验清单与附稿，按图层 ID 比对开发源码和当前文档，在内存中生成跨页事务，确认后作为一条历史提交。原生样式新增布局偏移、叠放顺序、四边描边、裁切与视口可见区间，均为可选字段。画布和工程共用视口可见性及复选框渲染。[工程协议](specs/REACT-PROJECT-UPDATES.md)

**2026-11-27 增量（画布一线手感升级 Phase 1：零 React 相机频道、空间索引、画布圆角/自动布局直操、Canvas2D HUD 与画布小地图）**　在 `src/domain/` 扩展缩放域至 `2%–6400%`（[geometry.ts](../src/domain/geometry.ts)：`MIN_ZOOM = 0.02`、`MAX_ZOOM = 64` 及带 `start/end/kind` 起止截线的增强 `SnapGuide`），并新增零 React/DOM 的统一网格桶空间索引 [spatial-index.ts](../src/domain/spatial-index.ts)（大物体溢出表 + 根节点独立索引 + `WeakMap` 场景缓存，10,000 层节点点命中 `184 → 4.50 µs`、最小容器命中 `229 → 4.87 µs`、视口可见根查询 `69.6 → 1.37 µs`）。在 `src/application/` 新增零 React 高频相机频道 [canvas-camera.ts](../src/application/canvas-camera.ts)（`CameraChannel` 60–120Hz `rAF` 同步直驱 DOM/Canvas + 72ms 停稳防抖回写 React、平滑触控板 pinch 与鼠标滚轮缩放曲线）、画布直操几何与原子事务构造器 [canvas-handles.ts](../src/application/canvas-handles.ts)（均匀/单角圆角与单边/对称/四边自动布局 Padding 及 Gap，严格遵循组件实例、锁定、`space-between`、容器断点与变量绑定插入序语义）及小地图坐标投影 [minimap-layout.ts](../src/application/minimap-layout.ts)，并扩充 [geometry-preview.ts](../src/application/geometry-preview.ts) 使圆角/内边距/间距拖拽预览在 8,320 层复杂稿走微秒级快路径（`0.030 ms` P95，零全表解析）。在 `src/editor/` 新增单层高 DPI Canvas2D 覆盖层 [CanvasOverlayHud.tsx](../src/editor/CanvasOverlayHud.tsx)（高倍像素网格、增强吸附红线与 `Alt`/DevMode 旋转包围盒测距）、四角圆角直操 [CornerRadiusHandles.tsx](../src/editor/CornerRadiusHandles.tsx)、自动布局粉色直操 [AutoLayoutHandles.tsx](../src/editor/AutoLayoutHandles.tsx)、右下角玻璃态画布小地图 [CanvasMinimap.tsx](../src/editor/CanvasMinimap.tsx)（`⇧M`，单页 `>= 6` 根画板且画布可视尺寸 `>= 1080×540` 自动温和展开）与纯 `@layer panels` 零 `!important` 样式表 [canvas-feel.css](../src/editor/canvas-feel.css)，无缝接入 [Canvas.tsx](../src/editor/Canvas.tsx)、[CanvasRulers.tsx](../src/editor/CanvasRulers.tsx)、[VectorEditor.tsx](../src/editor/VectorEditor.tsx)（同步直播世界矩阵消除缩放漂移）与 [ViewOptionsMenu.tsx](../src/editor/ViewOptionsMenu.tsx)。[课题文档](initiatives/2026-11-27-canvas-pro-feel-phase1/PRD.md) · [控件规格](specs/EDITOR-UI-CONTROLS.md#0160-画布一线手感直操与百屏小地图入口)

**2026-11-27 增量（零配置本机 MCP Streamable HTTP 与标准 A2A Design Agent 运行时）**　在 `server/` 新增纯 Node 零 DOM 的共享运行时能力层 [runtime-capabilities.ts](../server/runtime-capabilities.ts)（多 Tab 列表、SVG 画板出图、真实 React/TSX/Tokens 导出、高阶 AI 设计委派）、共用 11 工具注册工厂 [mcp-tools.ts](../server/mcp-tools.ts)、基于 `@modelcontextprotocol/server` v2.4.0 的 Streamable HTTP 适配器 [mcp-http.ts](../server/mcp-http.ts)（`/mcp`）以及标准 Linux Foundation A2A Server [a2a-protocol.ts](../server/a2a-protocol.ts) / [a2a-server.ts](../server/a2a-server.ts)（`/.well-known/agent-card.json` 与 `/api/a2a` JSON-RPC 2.0 + SSE）；升级 [agent-sessions.ts](../server/agent-sessions.ts) 为跨 Tab 持久化工作区同步桥（`PUT /sync`、`proposal/ack`、只读与审阅/信任自动落画布策略、实时连接客户端遥测与编辑器任务确认/拒绝回调），统一接入 [agent-http.ts](../server/agent-http.ts)、[vite.config.ts](../vite.config.ts) 与 [electron/main.mjs](../electron/main.mjs)（桌面端自动注入 `endpointBase` 消除 `npm run mcp` 源码依赖）。前端新增零 React 应用层 [external-bridge.ts](../src/application/external-bridge.ts) 与顶栏轻量收件箱 [AgentInboxPopover.tsx](../src/editor/AgentInboxPopover.tsx)（`@layer panels`，0 `!important`），支持「外部 A2A 任务进入 `input-required` → 设计师画布应用并自由修改 → 确认回传最新编译产物」人机协同闭环以及受信任自动落画布 + 单步 `⌘Z` 撤销。[课题文档](initiatives/2026-11-27-mcp-a2a-design-agent-runtime/PRD.md) · [协议契约](AGENT-PROTOCOL.md)

**2026-11-27 增量（Figma 风格单窗口多文件顶部 Tab 工作台与 macOS 融合标题栏）**　在 `src/application/` 新增零 React/DOM 依赖的多文件 Tab 状态机 [workspace-tabs.ts](../src/application/workspace-tabs.ts)（支持固定首位工作台首页 Tab `⌂`、按 `id`/`fileKey`/`nativePath` 严格去重、最多 24 个 Tab 淘汰策略、10 项已关闭 Tab 恢复栈、拖拽重排、URL 编解码与 Zod 校验的 `localStorage["forma.workspace-tabs.v1"]` 会话持久化）；顶层入口 [main.tsx](../src/main.tsx) 统一挂载 [WorkspaceShell.tsx](../src/editor/WorkspaceShell.tsx) 与 36px [WorkspaceTabBar.tsx](../src/editor/WorkspaceTabBar.tsx)（`@layer panels`，0 `!important`），将**工作台首页、左上角 `Forma ▾ → 最近打开 ▸` 子菜单（[RecentFilesSubmenu.tsx](../src/editor/RecentFilesSubmenu.tsx)）、本地打开/双击/拖放、编辑器内 `+ 新建` / `FileBrowser` / 内置样例 / 外部导入**全部收口至统一 Tab 调度器并双向同步 History API。多 Tab 生命周期采用「单活 + 视图快照（当前页、选区、`views` 相机映射）+ 卸载前强制 `flushSave()` + AI 流式/MCP 配对后台 `hidden` 保活池」策略，既防多份万层文档常驻 DOM 造成内存暴涨，又保证切稿不丢编辑、不中断长任务且非活跃保活 Tab 自动屏蔽全局快捷键与剪贴板事件；Electron 桌面端（[electron/main.mjs](../electron/main.mjs)、[electron/preload.cjs](../electron/preload.cjs)）在 macOS 启用 `titleBarStyle: "hiddenInset"`（`trafficLightPosition: { x: 14, y: 11 }`）与 36px Tab 栏左侧拖拽区自然融合，并将系统 `open-file` / `⌘O` 以 FIFO 队列与 `forma:open-file-in-tab` IPC 路由至当前活跃窗口新 Tab，支持原生菜单 `⌘T`/`⌘N`/`⌘W`/`⇧⌘T` 与 `openInNewWindow`/`closeCurrentWindow` 受控 IPC。[课题文档](initiatives/2026-11-27-multi-tab-workspace/PRD.md)

**2026-11-27 增量（全屏工作台首页、原生 `.forma` ZIP 容器格式、桌面直接保存与 AI 工作流净化）**　将默认启动路由（`/`）从直接新建空白画布升级为独立懒加载的全屏工作台首页（[WorkspaceHomeShell.tsx](../src/editor/WorkspaceHomeShell.tsx)、[WorkspaceHome.tsx](../src/editor/WorkspaceHome.tsx)，生产块 `19.97 kB` gzip `7.41 kB`，主入口 `index-*.js` 进一步瘦身至 `376.01 kB` gzip `133.06 kB`），支持最近打开/全部文件/未归类草稿/项目空间管理、强视觉「+ 新建设计」主按钮与四类快速起稿卡片；带 `?file=` / `?example=` / `?editor=1` 深链及 macOS `open-file` 仍直达编辑器，编辑器顶栏提供「工作台」返回入口与显式「+ 新建」按钮。新增原生单后缀 `.forma` ZIP 容器编解码器 [forma-package.ts](../src/infrastructure/forma-package.ts)（`forma/package` v1，包含 `manifest.json`、`document.json` 或超大稿 `document.parts.ndjson`、`preview.svg` 与原始二进制 `assets/images/*`、`assets/fonts/*` 去 Base64 膨胀；兼容读取历史 `.forma.json`）；桌面端（[electron/main.mjs](../electron/main.mjs)、[electron/preload.cjs](../electron/preload.cjs)）支持绑定 `.forma` 路径实现 `⌘S` 原子覆写与 `⇧⌘S` 原生另存为，并提供 `hasConfiguredAgent()` 本地配置零网络磁盘探测；结合非敏感 `localStorage["forma.agent.configured-hint"]` 标记修复跨文件/刷新/重启模型连接丢失缺陷（干净环境仍保持 `0` 次 `/api/agent/*` 请求）；同时彻底移除 AI 输入区「创作设置」浮层、底层生成引擎切换与视觉优化手动开关，将外部 MCP 配对与高级 JSON 事务抽离至独立保活弹窗 [IntegrationsModal.tsx](../src/editor/IntegrationsModal.tsx)。[课题文档](initiatives/2026-11-26-workspace-home-forma-format-ai-flow/PRD.md)

**2026-11-26 增量（全栈架构边界自动门禁、CSS `@layer` 治理、首屏分包与设计师体验升级）**　完成 `domain` / `application` / `compiler` / `runtime` 四层反向依赖清零：纯领域规则迁回 [library-intelligence.ts](../src/domain/library-intelligence.ts)、`OFFICIAL_BUILTIN_LIBRARY_IDS`（[library-schema.ts](../src/domain/library-schema.ts)）与 [document-parts.ts](../src/domain/document-parts.ts)；纯 SVG 序列化下沉至 [svg-export.ts](../src/compiler/svg-export.ts)（通过纯回调 `configureSvgTextWidth` 由 [static-export.ts](../src/infrastructure/static-export.ts) 注入浏览器画布测宽，零 DOM 依赖）；AI 会话范围校验、提案组装与记忆归档元数据下沉至零 React 依赖的 [agent-session.ts](../src/application/agent-session.ts) 与 [useAgentSession.ts](../src/editor/agent/useAgentSession.ts)，将 [AgentPanel.tsx](../src/editor/AgentPanel.tsx) 拆解瘦身至 674 行。新增静态边界与代码洁净度门禁 `npm run lint:arch`（[check-architecture.mjs](../scripts/check-architecture.mjs) 与 [architecture-boundaries.test.ts](../tests/architecture-boundaries.test.ts)），强制校验分层单向依赖、`as any` 与 CSS `!important` 预算。编辑器样式全面纳入 5 级 CSS Cascade Layers（[layers.css](../src/editor/layers.css)：`@layer legacy, design-system, ui3, panels, overrides;`），全仓 `!important` 从 223 处降至 3 处；工作台接入分层 [ErrorBoundary.tsx](../src/editor/ErrorBoundary.tsx)（支持画布/顶层一键导出 `.forma.json` 防丢稿备份）、空画布引导卡 [CanvasWelcomeOverlay.tsx](../src/editor/CanvasWelcomeOverlay.tsx)、桌面/Web 区分保存文案与全中文画板预设 [ux-copy.ts](../src/editor/ux-copy.ts)；并通过 12 个重型弹窗/面板 `React.lazy`、`catalog` / `icon-library` / `export-project` 动态 `import()` 与 [vite.config.ts](../vite.config.ts) vendor `manualChunks` 将主入口 `index-*.js` 从 2,200.5 kB 降至 1,028.5 kB（`-53.3%`）。[课题文档](initiatives/2026-11-26-engineering-ux-balance/PRD.md) · [AI 面板重构课题](initiatives/2026-11-26-ai-panel-ux-redesign/PRD.md)

**2026-11-26 增量（Forma AI Stage 2 · 轻量项目空间、历史需求记忆与衍生模块回流）**　新增独立项目记忆持久层 `forma-project-memory-v1`（[project-memory-store.ts](../src/infrastructure/project-memory-store.ts)），承载 `projects`、`assignments`、`episodes` 与 `tombstones` 四表（未变更 `forma-studio` 库结构），默认以 `file:<fileKey>` 隔离未归类草稿并在归入项目后自动随迁至 `proj:<projectId>`；工作区组件库仓 `forma-workspace-libraries-v1` 升至 v2 拆分独立 `fences` 对象仓以保留任意前缀的自定义库并记录紧凑提交回执（`__applied_cat__:<commitId>`）。[storage.ts](../src/infrastructure/storage.ts) 新增每文件 `lifetimeToken`、单调 `replacementEpoch`（整稿导入、页面样例重载、失败恢复与跨替换边界 Undo/Redo 均递增）及与文档写入/删除串行化的 2PC 提交授权协调器（`authorizeFileCommit` / `isFileCommitAuthorized` / `acknowledgeFileCommit`），确保多标签并发与离线重连下档案归档、受保护删改与组件库沉淀的原子性与一致性。[project-memory.ts](../src/agent/project-memory.ts) 提供确定性 CJK+Latin 混合召回（`rankProjectEpisodes`）、全资源覆盖的 `v2:` 指纹与 `captureId` 实例标识，[library-promotion.ts](../src/domain/library-promotion.ts) 实现衍生模块回流、官方只读库保护、依赖归并与 `aiGuide` 增量刷新；[forma-tools.ts](../src/agent/forma-tools.ts) 新增只读工具 `search_project_episodes` / `get_episode_details`。[长期规格](specs/FORMA-AI-LIBRARY-AND-MEMORY.md)

**2026-11-25 增量（Forma AI Stage 1 · 组件库智能理解与混合装配）**　`forma/library` v1 组件项新增可选 `assetTier`（`page` / `block` / `component`）与 `aiHints`，库顶层新增可选 `aiGuide`（离线 Manifest 与增量 Playbook Markdown）；`putLibrary` 先归并依赖再比对已用组件结构，允许更新非结构性 AI 标注且继续保护组件模板与变量绑定不漂移。`instance.slots` 与 `slotProperties` 在事务与校验层使用无原型字典以安全往返特殊模板键。HTML-to-Forma 沙盒支持 `[data-forma-component]` 按真实变体尺寸水合并原地实例化受保护 `Instance` 与新造图层库 Token 吸附，节点使用 UUID 防止跨页碰撞；Blueprint 支持 `adapt` 外框显式 `detachInstance` 派生与多画板主/异常矩阵排布。`DesignChatContext` 预埋可选 `targetLibraryId`、`confirmedScope`、`selectionCount` 与三维 `memoryScope`（`{ projectId?, libraryId?, userId? }`）。Electron 桌面协议默认仅连自身托管 `localAgent` 并将非 5174 随机端口前缀编码入桌面 `FORMA_SESSION` 供 `server/mcp.ts` 零配置配对。[长期规格](specs/FORMA-AI-LIBRARY-AND-MEMORY.md)

**0.8.3 · 外部设计数据**　Sketch 的可选 `sourceTextLayout` 记录嵌入字体排版后的 Unicode、各行字符位置与基线。Figma 可选 `sourceTextShape` 保留原始字形轮廓和度量键。原文始终在文本节点上，编辑正文或度量、宽高会使原排版失效。叠加纯色填充与描边（`paints`、`strokePaints`）可分别以 `colorVariableId`、`opacityVariableId` 引用颜色及数值变量。文档解析、模式切换、组件库子集和工程编译使用相同的源 ID。Figma 组件插槽用独立辅助定义表示。当前变体的替换写入 `instance.slots`，未暴露槽的变体通过可选 `slotProperties` 保留源属性和组件引用。连续圆角通过 `cornerSmoothingModel` 指明源边界规则。后续兄弟蒙版保有原父子层级。源端绘图只供核对，运行时从文档计算外观。[格式及复验](specs/DESIGN-FILE-IMPORT.md) 对已归档的 Figma 样式保留可选 `sourceArchived`，旧节点仍按样式 ID 取色。渐变每层可保存 2–64 个独立色标；非线性源渐变的 `paintTransform` 记录从对象归一化坐标到颜料空间的仿射矩阵。

Figma 玻璃层在 `style.figmaGlass` 保存原始光学参数。源码场景仍有 Section 或组件集时逐层求出直达面和折射采样面，取出控件单独显示时使用 `glassEnvironment`，透明背景另有可选的 `glassSampleEnvironment`。普通不透明底色的两路相同。源归档中的形状、颜色和阴影保持独立，浏览器根据实时尺寸、设备像素比和源高斯宽度生成圆角纯色背板的覆盖遮罩。未提供字段的历史文档沿用单一环境。[折射范围与验收](specs/DESIGN-FILE-IMPORT.md)


**源材质与复合路径**　`src/compiler/material-composite.ts` 共享纯色材质的逐层合成和独立图形阴影。布尔组可用 `booleanOperation: "compound"`，以可选 `compoundWindingRule` 保留填充规则；其子层上可选的 `operandOperation` 指定此层相对下方轮廓的布尔运算。节点 ID 和子树保持可编辑。画布、原型、静态图和 React 通过 `booleanVector` 对当前子层的尺寸与可见性求值。[材质与复合路径验收](specs/DESIGN-FILE-IMPORT.md#键盘与警告框的材质阴影和复合路径)

**0.8.1 · 大型组件库**　导入 Worker 保有完整源文档，向主线程返回计数和可定位说明。确认后在同一 Worker 中写入 IndexedDB，写入成功才转到新文件。桌面使用限定到发起窗口的文件句柄按块交付。同一媒体在文档、组件库和前一版快照间复用。大页面的 React 工程把节点树写入按页面装载的 JSON，ZIP 分块输出。[读写协议](specs/LARGE-DESIGN-STORAGE.md) · [导入规格](specs/DESIGN-FILE-IMPORT.md)

**0.8.0 · 离线设计稿迁移**　`src/infrastructure/design-import/` 在可终止的 Web Worker 中识别文件、读取 Sketch JSON 或解释 Figma 内嵌 Kiwi schema、验证资源并生成原生文档。两个适配器输出同一 `ExternalDesignImport` 契约。编辑器在 `parseDocument` 校验和用户确认后通过 `createLocalFile` 写入独立文件；桌面把系统打开的原文件字节交给相同流程。schemaVersion 1 可选保存 `importReport`（文件名、格式、SHA-256、源记录数和定位信息）、显式实例覆盖、单色文字原始字形和度量键、独立的共享描边槽、可选 `strokeInLayout: false`（用于 Figma 不参与布局的画板描边）、图片填充透明度、四边内距/描边与四角变量绑定。既有文件可省略这些字段。画布、预览及 React 工程共用显示值；导出的 CSS 保留可表达的变量引用。主件更新沿变更节点和受影响实例传播，保留等于默认值的显式覆盖。[兼容清单和样本](specs/DESIGN-FILE-IMPORT.md)

**2026-11-22 增量（61 面板与多模型画布 Agent）**　schemaVersion 1 新增可选节点类型 `section`（仅允许位于页面根级或嵌套于 `section`，导出与运行时透明解包）与 `slice`（仅作静态与批量切片导出，不进入原型与 React 输出）；节点新增可选 `devStatus`、`exportSettings`、`annotations`、`interactions`；样式新增可选 `layoutGuides`、`cornerSmoothing` 及 `angular`/`diamond` 渐变；文档与页面新增可选 `comments` 与轻量 `setComments` 事务；图像填充新增 `rotation` 及 `exposure`/`temperature`/`tint`/`highlights`/`shadows`；变量新增 `platformCodeSyntax`；原型新增 `smart-animate`。旧文件完全兼容。模型接入扩展为 13 家供应商自动识别与三协议适配，凭证由本机 `0600` 配置文件（`server/agent-config-store.ts`）管理，不进入设计文件与浏览器存储。[规格文档](specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md)

**0.6.4**　`image.fit` 支持 `tile`，可选 `tileScale` 为 0.1–8 倍，`brightness`、`contrast`、`saturation` 为 0–2。缺省倍率和调色均为 1。裁切和平铺保留各自的倍率，共用焦点。所有调整存于图层，对同一素材的其他引用独立；素材 ID 和原图字节保持稳定。文档事务及历史复制资源元数据，复用不可变的编码字符串。运行时和静态 SVG 共用图像绘制参数；位图蒙版沿用源图的透明度和调色结果。[编辑及交付规格](specs/PROFESSIONAL-EDITING.md#位图填充与裁切)

**0.6.1**　schemaVersion 1 新增可选文件字段 `colorProfile` 和 `exportColorProfile`，取值为 `srgb` 或 `display-p3`。省略前者时按 sRGB 解释原有六位 HEX；省略后者时 React 工程使用文件色域。指定与转换均作为一次文档修改，可撤销。转换图层时保留变量和样式定义的通道数值。选择其他导出色域时单独换算交付工程的颜色，ZIP 中附带可重开的原生稿。导入的图像保留原始编码。[双端验收](specs/EDITOR-PANEL-ACCEPTANCE.md)

**0.6.0**　可编辑矢量每个路径的可选 `junctions` 用 `{contour, anchor, id}` 记录共用锚点，索引从 0 计。区域形状和填色仍由各路径的 SVG 与绘制属性表达。组件集使用带 `componentSet: {libraryId, componentId}` 的画布组。库的主件、变体与实例沿用原 ID。旧文件的字段均可省略，`schemaVersion` 为 1。[专业编辑规格](specs/PROFESSIONAL-EDITING.md)

**0.5.0**　设计文档版本仍为 1。可选的 `layoutBreakpoints[].fill/radius/opacity` 由画布与播放器共享解析；存储不透明度为 0–1。公开属性使用稳定 ID 和目标模板键，`previousNames` 保存改名前的工程参数，现名优先。整文件工程可由业务路由传入稳定画板 ID。[工程更新](specs/REACT-PROJECT-UPDATES.md)

**0.4.0**　schemaVersion 1 增加可选网格轨道、子层起始单元格、蒙版模式、字体资源和公开组件属性。缺省字段沿用原有几何、矢量蒙版与系统字体。`layoutBreakpoints` 按容器自身宽度从宽到窄继承。嵌套实例的替换引用写入 `instance.slots`，自定义组件集沿用首个主件引用，追加变体通过 `masterNodeId` 标记各自可编辑的源图层。模板通过可选 `nestedPath` 记录各级稳定键，分别匹配外层和内层覆盖。旧的两层制品仍可使用 `nestedKey`。已公开属性按外层稳定目标映射，导出的 React 工程自带字体资源。发布服务使用同一组件库校验器，通过修订和 ETag 防止覆盖较新的发布。 [规格与操作入口](specs/PROFESSIONAL-EDITING.md)


2026-11-20。状态：已确认产品方向；架构逐项通过实现验证。当前进度见[编辑器验收](EDITOR-ACCEPTANCE.md)。

## 已确认的产品合同

- 面向设计师，支持 Agent 原生生成、全手动创作、设计系统复用、设计到代码交付。
- 交付 React + TypeScript，保留布局、组件、Token、资源及明确声明的交互。业务接口由开发接入。
- 首个可验收产品同时覆盖 Web、移动 Web/H5；不要求原生移动代码。
- 复杂原型包括多流程、浮层、滚动、交互组件、变量、条件分支、多动作；不要求真实业务 API 和时间轴动画。
- 现阶段不要求企业内网运行，允许使用开源技术。后续私有化要能替换模型、存储、身份与基础设施。
- PDF 是研究输入，其中的套餐、产品限制、推荐排期及“不能部署完整开源套件”不自动成为本项目要求。

## 架构依赖方向

### 编辑器、事件与宿主（2026-12-21）

[主入口](../src/main.tsx)把 [11 组服务接口](../src/application/ports/editor.ts)的[浏览器实现](../src/infrastructure/browser-ports.ts)注入当前 React 根。缺少提供者时明确报错。独立渲染、测试和嵌入环境可注入自己的实现。运行时、协议、文件格式与 React 工程的对外入口保持兼容。

| 调用者 | 允许依赖 | 由谁处理副作用 |
| --- | --- | --- |
| `src/editor/**/*.tsx` | 视图、样式、受控输入、只读派生、控制器返回的动作和引用 | React 负责元素绑定。传播、默认行为、焦点、手势与表单校验交给[事件绑定](../src/editor/react-events.ts)和对应的 `use*.ts` |
| 编辑控制器 | 应用规则、领域、纯转换、按需获取的服务接口 | [原生监听](../src/editor/events.ts)成对释放，拖动松手提交。文件、导入、网络、剪贴板、桌面 IPC 由适配器执行 |
| 服务和应用 | 文档、结构化参数、带类型的回调、取消信号 | 不反向依赖编辑器。存储提交原子性和错误类型由已有实现维持 |
| 独立渲染 | `src/runtime/`、外部库及独立的 `domain/smooth-corners.ts`、`domain/stroke-geometry.ts` | [宿主接口](../src/runtime/runtime-host.ts)负责导航、链接、字体和动态效果偏好。[尺寸与矢量测量](../src/runtime/runtime-layout.ts)使用 `data-forma-viewport`，兼容旧版内联缩放。编译器可复用数据模型、几何纯函数与文件清单，不引入编辑器、服务实现或 React 控制器 |

跨文件消息由具体的文档会话持有。[组件库检查](../src/application/library-checks.ts)由[订阅控制器](../src/editor/useLibraryChecks.ts)按文档建立，重新检查、改订、移除和卸载时取消相应请求，即使服务忽略取消信号也会丢弃迟到的结果。[画布助手](../src/editor/selection-anchor.ts)只订阅该文件的选区位置与可用高度，后打开也能获得最新值。原生指针事件的取消、指针丢失、失焦和卸载均须释放。用户可见的选区、画布和弹窗焦点以当前文档及活动标签为准。工具快捷键调用当前文件注册的 `CanvasApi.focus()`，画布卸载时移除该接口。[命令搜索](../src/editor/useActionMenu.ts)在本面板内滚动到选项。编辑器和独立运行时禁止直接从全局 `document` 查找某一实例的控件。

执行 `npm run lint:arch` 核查路径、类型来源、动作及事件所有权，执行 `node scripts/check-renderer-isolation.mjs` 分别打包编辑器、预览运行时和编译器。二者均通过才满足源码边界。静态规则不能证明异步时序正确，仍需[实际操作验证](initiatives/2026-12-20-view-separation/ENGINEERING.md)。本约定允许 React 绑定、DOM 测量、显示状态和共享数据模型。原存储互引的复核结果见下节。

### 存储和模块依赖

[文件入口](../src/infrastructure/storage.ts)与[项目记忆入口](../src/infrastructure/project-memory-store.ts)调用[工作台持久化装配](../src/infrastructure/workspace-persistence.ts)。文件归属变更在文件锁内先检查待清理项和生命周期，再进入项目记忆事务。恢复服务只能调用清理旧记录和确认新生命周期两个命令。读取收据、围栏与重放日志直接查询[文件记录](../src/infrastructure/file-ledger.ts)，不会启动恢复，也不加载编辑器。库发布、删除与旧版恢复共用同一份文件身份检查。旧入口、存储键、代次、数据库版本保持兼容。

| 模块 | 依赖方向 |
| --- | --- |
| [协议](../src/contracts/)、[设计系统](../src/design-system/) | 各自只向领域取数。模型和会话协议可由编辑器、应用或 Agent 引用，组件样例不加载 Agent |
| [领域](../src/domain/)、[公共资源](../shared/) | 领域包含持久数据与校验、项目记忆、选区与操作规则。共享字体和菜单不依赖桌面实现 |
| [应用](../src/application/)、[编译](../src/compiler/)、[独立运行时](../src/runtime/) | 应用依赖领域与协议。编译可用协议、领域和运行时。运行时只复用独立的圆角和描边几何 |
| 浏览器、服务端、Electron | [浏览器装配](../src/main.tsx)提供服务实现。服务端组合 Agent、领域和编译。Electron 使用共享资源与两项构建后的本机服务，不能导入编辑器或任意服务源码 |

[源码检查](../scripts/check-architecture.mjs)和[依赖报告](../scripts/report-dependencies.mjs)共用解析器。前者拒绝直接及经中转文件的越层路径、类型回路、运行时回路、层间互引与不透明的模块加载。后者加 `--product` 只统计产品，不加则含构建与验收脚本。资源文本和宿主加载分别标记。[生产分包](../scripts/production-chunks.ts)按首次需要模块的加载层次分配共享代码。`npm run build` 检查实发主线程和 Worker 文件，避免打包再次制造动态回路。单向契约与运行期回调仍然存在，数据与时序要用[旧库、多窗口和真实编辑检查](evidence/2026-12-21/dependency-isolation/README.md)验证。

### 数据依赖

持久化适配器实现 Repository 接口。代码编译器读取有效文档，不能改变文档。 大型原生文件按记录流式读写，IndexedDB 以事务保留两代图层分片和它们共同引用的媒体。详见[大型设计文件的资源、保存与恢复](specs/LARGE-DESIGN-STORAGE.md)。
UI 选择、缩放、拖动预览等会话状态不进入设计文件；组件、变量、交互关系必须进入设计文件。

| 层 | 当前路径 | 职责和限制 |
| --- | --- | --- |
| 领域 | src/domain | 原生节点、层级不变量、版本、事务；不引用 React、DOM、HTTP 或存储 |
| 应用 | src/application | 文档修改与历史、输入规则、服务契约及无界面操作 |
| 基础设施 | src/infrastructure | 持久化、文件、HTTP、Worker、剪贴板、桌面宿主和服务实现 |
| 编辑器 | src/editor | 视图渲染与输入绑定，控制器处理事件、命令和生命周期 |
| 编译 | src/compiler | 文档到 React/TypeScript、布局、变量、资源与声明式交互；全量生产验收进行中 |

采用 TypeScript 严格类型。运行时输入通过 Zod 校验，不能用类型断言替代外部输入校验。依赖版本以 package-lock.json 为准。当前采用 React 编辑器与 DOM 布局渲染；矢量使用 SVG，布尔曲线由 Paper.js 计算。是否引入 Canvas/WebGL 必须依据文件规模基准，不能以技术名称代替性能证据。

## 文档演进

当前 schemaVersion=1，保留稳定 ID、父子引用和绘制顺序。可选字段承载多页、组件库、变体覆盖、资源、主题别名、富文本、原型和布局规则。

0.2.1 在子层新增可选整数 `style.columnSpan`（1–64）。缺省跨度为 1；固定列按父网格列数截断有效跨度，剩余列不足时整项换行。自动列模式忽略此字段但保留原值。几何、Hug、预览与导出按同一规则计算。旧文件沿用原布局；旧客户端重新保存新稿可能丢失它不认识的字段。

组件实例必须保存主件 ID、发布版本和覆盖路径；渲染可展开，存储不得默默展开。Token 保存引用，导出为 CSS variables；别名需要类型与循环检测。父级布局模式与孩子尺寸规则需联合校验。

## 修改和恢复

手动入口与 Agent 入口共享事务。事务包含 baseRevision 和 operations；基准过期则拒绝。原生基础设计系统及 React 同步组件实现由用户确认。当前单文档事务全成或全败，历史最多保留 100 次本地操作。撤销产生新 revision，防止旧 Agent 请求重新变成有效。

当前版本按整文档 revision 拒绝冲突，未提供多人合并；未来协作必须增加服务端串行提交、幂等 transactionId、操作日志、细粒度 precondition 与冲突 UI，再评估 CRDT。取消 Agent 应丢弃未提交批次，已提交批次可定位撤销。现已提供服务端生成和取消：取消中止请求，结果先预览、再应用；跨用户任务与持久化任务队列尚未实现。

## 渲染与代码语义

布局解析应成为画布和导出共同消费的确定性中间表示。编辑器装饰、选框、辅助线和视口变换不能输出到业务页面。

生产导出分阶段：文档校验 → 组件/变量解析 → 布局与交互 IR → React AST → 格式化 → 工程包 → 独立安装、类型检查、浏览器对照。生成区域与开发业务扩展分开，后续设计变更不能覆盖手写逻辑。

画布几何、共享 nodeCss 与独立工程覆盖约束、网格及响应式画板。预览和工程共享原型运行时，可播放导航、浮层、条件与多动作。0.3.0 在网格容器的实际宽度达到阈值时应用窄屏列数与间距。节点可以指定跨行，容器可指定行高。色标引用、网格样式与跨文件库修订由文档事务校验。工程更新使用逐文件摘要核对生成区，业务入口和扩展文件由开发维护。[工程更新协议](specs/REACT-PROJECT-UPDATES.md)。

## Agent 接入

内置自然语言：ProviderAdapter 负责模型请求，应用服务负责上下文裁剪、组件检索、预算、取消、校验与提交。模型只能返回声明式操作，不执行模型产生的任意 JS。

外部 Agent 经本机配对会话使用 MCP 工具 read_design、list_components、propose_design。应用和撤销由设计者在编辑器操作；文件、选区或版本改变时需重新核验。[实际事务协议](AGENT-PROTOCOL.md)

凭证由服务端环境或 secret store 管理，不进入设计文件、不放浏览器持久化。已确认使用可配置 OpenAI 兼容 API；具体模型端点、模型 ID 和密钥待本地配置；不能用固定模板伪装真实 AI 生成。

## 私有化替换点

| 接口 | 本地开发 | 后续替换 |
| --- | --- | --- |
| DocumentRepository | 浏览器存储 | HTTP + PostgreSQL 文档/操作日志 |
| AssetStore | 待实现 | S3 兼容对象存储 / 企业文件服务 |
| ModelProvider | 待配置 | 云模型 / 企业模型网关 / 本地推理 |
| IdentityProvider | 当前单用户本地 | OIDC / 企业 SSO |
| JobQueue | 待实现 | 单进程 worker / Redis 队列 |
| TelemetrySink | 待实现 | 企业日志与审计系统 |

不依赖特定托管平台作为领域运行前提。私有化替换需契约测试和备份恢复演练，不能只改 URL 即宣称完成。

## UI 规范

布局：全局文件栏、左侧工作域导航、图层/资源/Agent 面板、中央画布、上下文属性面板。使用统一选区，模式切换保留文件与位置。多选必须显示 Mixed，不得隐式抹平差异。拖动与属性输入使用同一命令；布局流内重排与自由定位分开处理。

编辑工具采用紧凑中性色面板，紫色表达选区/组件/主要操作；错误消息不只依赖颜色。控件提供可访问名称、键盘焦点和禁用态。中文 IME、文本编辑退出、浮层焦点恢复、画布快捷键与输入框冲突分别验收。

当前编辑器针对桌面创作环境；“移动端支持”指设计并交付移动 H5，不默认承诺手机浏览器完成全套设计创作。

## 当前验证来源

用户确认的决定见交接文档，PDF 目录用于研究对照。技术文档复核：
- https://react.dev/learn/typescript
- https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout
- https://github.com/modelcontextprotocol/modelcontextprotocol （SDK 版本由 package-lock.json 锁定）

第三方产品的最新价格和能力未逐项重新实测，不能将 PDF 的文档确认状态转换成我方完成状态。

## 手动编辑内核增量

当前新增 Group 与 Ellipse 原生节点；Group 边界随子层更新，与固定 Frame 分离。视口状态独立于文档；拖拽/缩放仅产生预览，释放时一次事务提交；取消不写入存储。文档事务、历史和 UI 选区分别管理，撤销/重做恢复选区。剪贴板使用独立版本化协议，复制完整子树和稳定引用，粘贴创建新 ID 并处理跨文档 Token 冲突。详见 CANVAS-COVERAGE.md。

## 组件库与交付增量

文档新增可选 libraries 快照，保持旧 schemaVersion 1 文件兼容。实例引用 library/component/variant，展开为可编辑原生图层；templateKey 用于跨变体匹配和保留覆盖。已使用的组件定义不允许原地变更。预览与导出使用同一份 FormaRuntime，导出工程没有对编辑器内部模块的依赖。完整说明见 MOBILE-LIBRARY.md。

## 0.17.0 画布一线手感 Phase 2 增量

- **画板标题统一交互与同步提案保护**：`src/editor/ArtboardLabel.tsx` 将页面根画板、分区（`.section-title-pill`）、组件集、主组件、组件实例及分区内直接子画板收口为统一屏幕空间覆盖层，与 `Canvas.tsx` 共用 `beginNodeDrag`（含吸附、Shift 轴锁、Alt 复制含嵌套组件集克隆、分区几何归属与单步撤销），支持原位 IME 安全重命名；`useEditor.ts` 暴露同步 `previewRef`，`Canvas.tsx`、`CornerRadiusHandles.tsx`、`GridHandles.tsx` 与 `VectorEditor.tsx` 均在发布与提交前校验同步预览归属，确保外部 AI 提案在 React 重渲染前也不会被本地拖拽或改名误清。
- **远景多画板智能 LOD 缓存**：`src/application/board-lod.ts`（零 React/DOM）提供 `0.38/0.42` 滞回缩放判定、活 DOM 白名单、保守图形保活校验（布尔/蒙版/混合/阴影/半透明叠加/未裁剪溢出大路径保持活 DOM）、分支签名及 `48 MiB / 180` 项 LRU；`src/editor/board-tile-cache.ts` 与 `BoardLodTile.tsx` 提供 4 ms/帧分帧 Canvas2D 结构化绘制、Display P3 独立画布切换与点击/悬停/放大瞬切活 DOM。
- **高级矢量编辑与原地轮廓化**：`src/domain/vector-path.ts` 新增多锚点框选、批量操控与 `bendSegment` 三次贝塞尔反解；`src/domain/vector-outline.ts` 与 `src/infrastructure/text-outline.ts` 通过原地 `convertToVector` 事务保留节点稳定 ID、图层序与入站引用，支持描边轮廓化（含虚线百分比、圆角与对齐）及基于 `sourceTextShape` / `doc.fonts`（`harfbuzzjs` `glyphToPath`）的真实字形轮廓化，同时保持 O(1) 级属性栏预检与全 Unicode RTL/Bidi 保护。

## 0.18.0 右侧属性面板治理、系统字体转轮廓与 UI3 轻提示增量

- **系统与全格式字体文字转轮廓**：新增纯 Node 零依赖系统字体索引与单面提取模块 `electron/system-fonts.mjs`（受控 OS 字体目录、48 MiB 预算与最大双并发信号量、单面 TTC 规范化提取同时兼容 `harfbuzzjs` 与 `opentype.js`、零外网请求），桌面端经 `electron/main.mjs` + `preload.cjs` IPC 暴露，开发与预览经 `vite.config.ts` 仅限本机回环（含 `[::1]`）的 `/api/system-fonts/resolve` 暴露，纯浏览器环境回退 `queryLocalFonts()`；`src/infrastructure/font-import.ts` 支持 `TTF / OTF / TTC / OTC / WOFF1` 及按需懒加载 `WOFF2`（独立 `decompress-*.js` 分包不增大主入口），并提供按持有者计数的 `retainDocumentFonts` / `releaseDocumentFonts`；`src/infrastructure/text-outline.ts` 按 CSS 字体栈顺序实现中英混排逐字回退、UAX #14 换行、连字溯源拆分与规范绕向归一化。
- **视口自适应弹层与 UI3 顶部轻提示体系**：新增 `src/editor/useAnchoredPopover.ts`（`ResizeObserver` + 窗口缩放/面板滚动重算 + ≥ 12px 视口安全边距 + 活跃 Tab `PopoverSurfaceContext` 与文档会话 `PopoverDocumentSessionContext` 失活收口 + 计算可见性安全焦点恢复）与 `src/editor/ToastHost.tsx`（画布顶部居中、自动避让弹层/工具栏/面板/小地图、支持 `info`/`success`/`warning`/`error` 语义与悬停/聚焦暂停计时），接入全部 5 类右栏弹层与全局提示队列；新增 CSS 全部归入 `@layer panels`（0 `!important`），并在 `.editor-canvas` 启用 `overflow: clip` 消除 Chromium 矢量编辑 4px 滚动漂移。
- **右栏全量 20 组件治理、精确描边并集与分片存储代次加固**：`useDocument.ts` / `useEditor.ts` / `SmartHandles.tsx` / `Inspector.tsx` 区分本地与外部 AI 提案预览所有权并加固异步轮廓化与同 ID 替换会话保护；`node.ts` 与 `scale-tool.ts` 统一独立边描边上限至 `100px`；`vector-outline.ts` 引入精确 Paper.js 拓扑并集、106-bit 双双精度/精确十进制游标弧线求解与 OBB 分离轴分量分组（600 条分散折线由 26.05s 降至 ~10ms）；`storage.ts` / `storage-parts.ts` 加固加载失败替换基线、按 `(id, data)` 隔离且事务外执行的加密资产核验、活跃代次零孤儿清理与可读分区单调代次分配。

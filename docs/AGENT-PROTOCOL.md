# Agent 事务协议、Design Agent Harness、零配置 MCP HTTP 与 A2A 运行时

## 2026-12-21 · 文件内的画布对话与 React 运行时

- [Agent 客户端](../src/infrastructure/agent-client.ts)和[外部会话](../src/infrastructure/external-session.ts)通过 [Agent](../src/application/ports/agent.ts) 与 [Bridge](../src/application/ports/bridge.ts) 接口接入。认证、ETag、旧版同步回退和中止处理留在适配器。请求与事务协议不变。
- 规划完成时，[会话回调](../src/editor/agent/useCanvasScopeReady.ts)仅在同一文件、同一文档、当前活动标签、画布对话仍打开且文件仍有效时唤起完整对话。换文件、关闭和卸载后，旧通知不得影响新视图。宿主提供的图片配置入口继续由活动页接收。
- MCP 与 A2A 的 `delivery.requiredFiles` 使用[共享清单](../src/compiler/runtime-sources.ts)。完整工程内含依赖，该数组为空。普通片段需要 13 个文件，包括 `src/FormaRuntime.tsx`、`src/LiquidGlass.tsx`、`src/CornerSurface.tsx`、`domain/smooth-corners.ts`、`domain/stroke-geometry.ts`、`src/glass-artwork.ts`、`src/runtime-model.ts`、`src/runtime-controls.ts`、`src/runtime-host.ts`、`src/runtime-layout.ts`、`src/corner-surface.ts`、`src/glass-lens.ts`、`src/useLiquidGlass.ts`。带原型的片段再加 `src/PrototypePlayer.tsx`、`src/usePrototypePlayer.ts`、`src/prototype-machine.ts`，合计 16 个文件。旧工程升级沿用逐文件冲突处理，遇到同名开发文件须保留选择权。

**2026-12-20 · 圆角（已实施并验收，Web 范围）**　[蓝图样式校验](../src/agent/blueprint-compiler.ts)接受 `cornerCurve` 四个枚举值 `circular`、`continuous`、`squircle`、`custom`。iOS 画板、矩形或按钮可设置 `{ "radius": 24, "cornerCurve": "continuous" }`。自定义平滑度 `cornerSmoothing` 为 0–1。未知类型不会进入补丁。[HTML 导入](../src/agent/html-to-forma.ts)优先读取有效的 `data-corner-curve`，也识别 `data-squircle`、CSS `squircle` 和 `superellipse(2)`。

## 2026-12-12 · 0.29.0 本机结构化输出与同时起稿

- [本机结构化任务](../server/structured-codex.ts)在存在 `onSnapshot` 且本机 `codex-cli` 版本 ≥ 0.171 时尝试只读、临时的 app-server 会话。8 秒内完成握手与隔离检查，读取限额为单行 2 Mi 个码元、累计行内容 32 MiB、正文 2 Mi 个码元，调用总上限 175 秒。只消费本轮回答事件，收到正文后更新空闲超时。`turn/start` 发出后不再降级重发。输出完整时仍校验 JSON。普通提案仅提取公开 `message`，页面分支只产出过滤过的 `section_preview`。取消或结束清空对应临时层。
- [协调器](../server/agent-http.ts)在托管 Codex 的 MCP 队列内处理成功的 `set_design_plan`（页数在并行上限内，空白稿最多 4 页）及 `finish_artboard`。`afterPageTool` 等待分支，本次有结果才返回 `parallelPages` 文字回执，设定计划时同时覆盖为最新 `plan`。模型不能从回执猜测文档版本。并发上限、候选筛选、预留主任务请求和部分失败参见[执行规格](specs/AGENT-DESIGN-DELIVERY.md)。
- 2 至 4 屏同时起稿并全部通过检查，各自有唯一匹配按钮且显式点击计划构成覆盖全部页面的单一循环时，由主任务通过一次 `wire_prototype` 写入。分支没有接线权限。报名联系人冲突回执仅标识图层，不回传姓名或电话。[定位规则](../src/agent/qa/confirmation-fields.ts)
- `mutate_nodes` 单批至多 25 项，`create`、`update`、`remove` 按原事务提交。对本轮草稿中新增的 `clipPolygon` 图形，若 `abs(newW × H − newH × W) > max(W, H)`，须同时提供完整裁剪路径，否则拒绝整批。手工编辑不受此约束。存在可见交集的绝对定位、无子层的纯装饰多边形或旋转色块使用裁剪容器时，不因其包围框超出右、下边界而触发 `card_bottom_clip`。交互、文字、图片、实例与有子层的框继续校验。[验收](evidence/2026-12-12/observed-workflows/SUMMARY.md)

**2026-12-12 · 多 Agent 与流式预览**　内部聊天请求保留 `parallelPages`，可选 `parallelPageLimit` 只接受整数 2、3、4。缺省上限为 2。控制事件 `working_state.tasks` 的 `lane` 取 1–4，阶段为 `preparing`、`applying`、`checking`。仅准备阶段可独立取消。内置协调器与托管 Codex 共用调度器，后者在 MCP 队列内等待分支收稿，`finish_artboard` 的 `parallelPages` 返回文本回执。警告可附 `title`。区块仅在过滤后展示，完成时刷新已显示片段，最终写入仍由受控事务执行。见[任务交付](specs/AGENT-DESIGN-DELIVERY.md)。

**2026-12-12 · 局改范围和外部交付**　编辑器的内部请求传递稳定的 `selectionIds`，与单选、计数及图钉核对。执行器和正式提交都会检查变更范围。MCP / A2A 导出增加 `delivery.kind`、`host`、`requiredFiles` 和 `writeback`。默认结果含可构建入口，关闭组件或 Token 即返回需宿主的源码片段。详细规则见[检查与交付一致性](specs/DELIVERY-RELIABILITY.md)。

**2026-12-11 · 流式反馈。** 内部 SSE 的 `text_delta {step, delta, discardStep?}` 只传公开文字，撤回标记只清当前未通过的步骤。新增 `section_preview {id, artboardId, html, css?, sectionName?, replaceNodeId?}`。同一 ID 的非空 HTML 是最新可安全预览的完整前缀，空字符串终止该 ID，轮次终止时全部失效。它没有操作、修订号和交付语义。文档修改仍只能通过正式事务。[规格](specs/AGENT-LIVE-GENERATION.md)

**0.25.0 · 内部聊天协议。** 内置请求支持 `parallelPages` 与 `maxModelRequests`；`working_state.tasks` 可携带分支标识、画板、页名、通道和准备/应用阶段。停止单一草稿的回环请求绑定当前 run、bridge token 与 taskId。计划支持来源按钮 `sourceLabel`、文件种类 `deliverables`、逐屏 `visualReview`。结果卡按提交版本保存，未修改外部配对 MCP 的授权及提案协议。[设计交付规格](specs/AGENT-DESIGN-DELIVERY.md)。

**0.23.0 · Design Agent Harness 协议与双向回环 Bridge。** `POST /api/agent/chat` 新增可选 `harnessMode: true`、`supportsClientBridge`、`bridgeRunId`、`sessionId`、`sessionSummary`、`nodeLedger`、`manualEditDiff`、`pinnedSkillIds`、`excludedSkillIds`、`forceCompact`；开启 `harnessMode` 且请求 SSE 时输出 8 秒 `: keepalive` 心跳与 10 类细粒度事件（`harness_init`、`thought_delta`、`text_delta`、`tool_start`、`tool_result`、`canvas_op`、`bridge_request`、`working_state`、`compaction`、`skill_activated`）及终态 `result`。新增本机回环回调端点 `POST /api/agent/harness/tool-result`（校验回环 `Host`/`Origin` 与常量时间比对 `X-Forma-Bridge-Token`，Electron `forma://app` 协议已显式放行与透传），用于在 `append_html_section` 与 `capture_screenshot` 期间安全往返浏览器无脚本排版沙盒；服务端校验接受后统一发射有序 `canvas_op` 实现 Direct-to-Canvas 与单步 `TurnCheckpoint` 撤销。既有 11 工具外部 MCP 公共契约、A2A 人机协同审阅锁与 `local-codex` 提案确认流程保持 100% 兼容。[课题工程设计](initiatives/2026-12-02-design-agent-harness/ENGINEERING.md) · [生成引擎规格](specs/AGENT-GENERATION-V2.md#六design-agent-harness-架构升级v0230已实施并验收)

**0.22.0 · Forma AI Wave A + Wave B 协议扩展。** `POST /api/agent/chat` 扩展支持 `designDirection`、`explorationCount`（`1 | 3`）、`routingPreference`（`auto | fast | flagship`）与 `pinContext`（图钉坐标、`targetNodeId`、`regionBounds`；在工具模式与单发模式均结构化注入），SSE 响应新增 `event: route`（路由档位与选用模型）及 `event: partial`（三协议流式 tool-call 增量解析画板实时推送）。服务端新增回环安全路由：`/api/agent/image-providers*`（6 家 BYOK 生图插件 `0600` 本地凭据管理）、`/api/agent/image/generate`、`/api/agent/image/edit`（含纯本机 PNG 前景边缘抠图兜底）与 `/api/agent/code-connect/scan`（本机安全仓库路径与文件直传静态扫描）；原生工具新增 `generate_image`。模型与生图网关留空时冷启动保持 `0` 次 `/api/agent/*` 请求。[生成引擎规格](specs/AGENT-GENERATION-V2.md) · [模型与路由规格](specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md)

**0.21.0 · 无选区流程提案。** 在当前页无选区时，CLI 输出画板、数据行与动作。宿主校验目标与可达性，将画板、组件实例和变量编译为一次带基线版本的文档事务；单选沿用局部改稿协议。联网检查在点击时读取，两个播放器共用成功和备用动作。[画布协议](specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md#本机-codex-生成流程0210)

**0.20.0 · 编辑器内本机 Codex。** 从两处 AI 输入选择「本机 Codex」后，编辑器将当前文档和选区交给内置回环服务。服务裁取选区再请求 CLI，返回受限字段的常规文档事务。用户按「采纳到画布」后提交，撤销与保存沿用手动编辑流程。[接口与可改字段](specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md#本机-codex-选区改稿0200)

**2026-11-27 增量（零配置本机 MCP Streamable HTTP、11 工具设计运行时与标准 A2A 人机协同 Server）**　外部工具集成升级为持久化跨 Tab 工作区连接桥（[server/agent-sessions.ts](../server/agent-sessions.ts) `PUT /api/agent/sessions/sync`、`POST /proposal/ack`、2 小时滑动保活，应用或丢弃单次提案不断链）：
- **零配置 MCP Streamable HTTP（`/mcp`）与共用 11 工具注册表**：[server/mcp-http.ts](../server/mcp-http.ts)、[server/mcp-tools.ts](../server/mcp-tools.ts) 与 [server/mcp.ts](../server/mcp.ts) 基于 `@modelcontextprotocol/server` v2.4.0 共用同一工具工厂，桌面安装包无需源码目录即可直接提供 `http://127.0.0.1:<port>/mcp`（强制回环 Host、Origin 校验与 `Authorization: Bearer <token>`）。工具集由 7 项扩展至 **11 项**：既有 7 项（`read_design`、`list_components`、`search_nodes`、`get_node_details`、`get_design_system`、`lint_design`、`propose_design`）+ 新增 4 项运行时能力（[server/runtime-capabilities.ts](../server/runtime-capabilities.ts)）：`list_open_tabs`、`render_artboard_preview`（纯 Node 离线 SVG 出图）、`export_react_code`（真实 Forma 编译器输出 React/TSX/CSS Tokens）、`delegate_design_task`（委派内置 Design Agent）。
- **标准 A2A（Agent2Agent）Server 与画布人机协同**：[server/a2a-protocol.ts](../server/a2a-protocol.ts) 与 [server/a2a-server.ts](../server/a2a-server.ts) 暴露 `GET /.well-known/agent-card.json` 与 `POST /api/a2a` JSON-RPC 2.0 / SSE（`message/send`、`message/stream`、`tasks/get`、`tasks/cancel`、`tasks/list`、`tasks/resubscribe`），声明 `generate_ui`、`refine_artboard`、`audit_design_system`、`design_to_react` 4 大技能；`audit_design_system` 与 `design_to_react` 零模型完全离线可用，写画布任务默认进入 `input-required` 并推送至顶栏轻量 **外部 Agent 任务收件箱**（[AgentInboxPopover.tsx](../src/editor/AgentInboxPopover.tsx)），支持设计师在活画布应用、自由修改图层后再点击「确认并回传产物」，实时编译最新画布的 SVG 预览图与 React/TS 代码回传上游。
- **权限与审批策略**：在产品化连接中心（[IntegrationsModal.tsx](../src/editor/IntegrationsModal.tsx)、[ExternalAgentSession.tsx](../src/editor/ExternalAgentSession.tsx)、[external-bridge.ts](../src/application/external-bridge.ts)）提供一键复制 Claude Code / Cursor / Codex / A2A 接入配置、实时客户端状态、**只读 / 允许写入**开关及 **默认提案审阅（推荐） / 受信任会话自动落画布（支持 `⌘Z` 单步撤销）** 策略切换。未开启外部连接时冷启动严格保持 `0` 次 `/api/agent/*` 请求。复验入口：`npm run test:browser -- mcp-agent-runtime mcp`。[课题文档](initiatives/2026-11-27-mcp-a2a-design-agent-runtime/PRD.md)

最近更新 2026-11-27。除既有的 [HTTP 配对服务](../server/index.ts)与升级版 11 工具 [MCP stdio 入口](../server/mcp.ts) 外，内置多模型接入已升级为「先选供应商再填 Key」显式流程、五层模型能力解析管道（实时 `/models` 元数据 + 内置目录 + 用户覆写），以及基于三协议原生 Function Calling 的多轮设计工具循环与 `SKILL.md` 开放标准第三方 Skill 引擎。详见[多模型配置、能力识别与画布对话设计规格](specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md)与[Forma Agent 原生工具调用与第三方 Skill 生态规格](specs/AGENT-TOOLS-AND-SKILLS.md)。

画布工具调用在事务通过选区校验后保留同一份影子文档。模型可用成功回执的 `createdRootIds` 继续查询图层，并按 `lintSummary` 决定是否复查。设计师采纳后才写入画布。[影子提案及回执字段](specs/AGENT-TOOLS-AND-SKILLS.md)

Web 开发/预览服务（[vite.config.ts](../vite.config.ts)）与 Electron 桌面端（[electron/main.mjs](../electron/main.mjs)）均内置回环 `/api/agent/*` 路由（存在兼容的独立 `npm run dev:agent` 监听时优先转发），密钥仅保存于本机 `0600` 配置文件且响应全脱敏。未配置任何模型时，手动设计与外部 MCP 配对仍保持零外部模型请求。

0.5.1 安装版与网页版均可使用本机可选 Agent 服务（`npm run dev:agent`）。桌面编辑器将状态、生成、会话与提案请求发往环回地址，默认端口 5174；服务识别 `forma://app` 来源。显式设置 `DEV_ORIGINS` 时须包含实际使用的编辑器来源。网关留空仍可进行外部配对、审阅、应用及撤销。

复验时启动 Web 编辑器及 `npm run dev:agent`，执行 `npm run test:browser -- mcp`。此项检查真实 stdio 握手、限定范围、提案、应用和撤销。

从 Agent 面板导出上下文取得 document 和 selection。请求提供最新 document.revision，以 operations 数组执行原子事务。失败时整个文档保持原状。

```json
{
  "baseRevision": 0,
  "operations": [
    {"type":"update","id":"读取到的节点 ID","patch":{"text":"新标题"},"style":{"fontSize":28}}
  ]
}
```

支持 create(node)、update(id, patch, style)、move(id, parentId)、remove(id)。完整输入模型在 src/domain/commands.ts。create 必须传完整合法节点，不能依赖未定义默认值。

Agent 提案已强制限定选区及后代，拒绝范围外增改删及移动；尚未校验生产身份、幂等请求或记录作者；因此不能直接开放成网络写入 API。后续服务层必须补齐 documentId、transactionId、actor、允许范围、权限与幂等校验，再开放生产级远程写入服务。

锁定节点不允许修改，可显式解除锁定。当前普通节点 locked 不代表安全权限；它只是编辑约束。删除容器包含锁定子层时整体拒绝。

## 组件库调用

在资源面板点击“供 Agent 使用”后，可提交以下操作。ID 从 componentCatalog 读取，position 是文档世界坐标。实例化在事务内展开为原生节点，同一事务只增加一次 revision；选区内任务仍禁止在选区外创建实例。

```json
{"type":"insertComponent","libraryId":"forma-mobile-v1","componentId":"toggle","variantId":"Light-On-Default","parentId":"当前选区 Frame ID","position":{"x":80,"y":120}}
```

发送给兼容模型的上下文使用 componentCatalog 代替完整库模板，以降低上下文大小。服务端保留原库做解析和校验。putLibrary 为文档级操作，选区任务不得修改全局库。模型端点未配置时不声称已实测自然语言生成。

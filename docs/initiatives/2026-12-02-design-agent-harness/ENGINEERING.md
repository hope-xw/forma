# Forma Design Agent Harness 工程设计与接口契约

- **最近更新日期**：2026-12-02
- **状态**：已立项实施中
- **核心共享类型源码**：[src/agent/harness/types.ts](../../../src/agent/harness/types.ts)

---

## 一、系统分层与架构边界

严格遵循 `scripts/check-architecture.mjs` 的单向依赖规则：

- `src/domain/`：不修改 schemaVersion 1 格式，保持零 React/DOM/HTTP 依赖。
- `src/application/agent-turn-history.ts`：纯 TypeScript，零 React/DOM；管理 `TurnCheckpoint` 事务归并与 `ManualEditDiff` 差异摘要。
- `src/agent/harness/`：零 React/DOM（可被 Node 服务端与纯单测直接运行）；承载 `types.ts`、`loop-guard.ts`、`context-manager.ts`、`skill-loader.ts`、`agent-loop.ts`、`canvas-tools.ts`。
- `src/infrastructure/agent-session-store.ts`：浏览器 IndexedDB 持久化（`forma-agent-sessions-v1`，带内存回退供无 IndexedDB 环境与单测使用）。
- `server/agent-bridge.ts` & `server/agent-http.ts`：本机回环 SSE 事件流 + `POST /api/agent/harness/tool-result` 双向桥接端点。
- `src/editor/`：薄视图层与浏览器沙盒编译层，新增样式全部归入 `src/editor/agent-harness.css` 的 `@layer panels`（`0` `!important`）。

---

## 二、SSE 事件协议与双向回环 Bridge 契约

### 1. 请求扩展（`POST /api/agent/chat`）

向后兼容原有 `chatRequestSchema`，新增可选字段：

```ts
{
  harnessMode?: boolean;               // true 时启用 Design Agent Harness 渐进模式
  bridgeRunId?: string;                // 前端生成的本次运行标识（用于关联 tool-result）
  supportsClientBridge?: boolean;      // true 表示浏览器可响应 bridge_request（HTML区块编译/实时截图）
  sessionId?: string;                  // 持久会话 ID
  sessionSummary?: string;             // 已压缩的早期会话摘要（Auto-Compaction）
  nodeLedger?: HarnessNodeLedgerEntry[]; // 本会话近期创建/修改的画板与区块 ID 账本
  manualEditDiff?: ManualEditSummary[];  // 自上轮结束以来的设计师手改摘要
  pinnedSkillIds?: string[];           // 用户显式 @点名 置顶的 Skill ID
  excludedSkillIds?: string[];         // 用户显式排除的 Skill ID
}
```

### 2. 服务端 SSE 事件流（`text/event-stream`）

所有事件使用标准 `event: <type>\ndata: <JSON>\n\n`，且每 8 秒无数据时发送 `: keepalive\n\n`：

| Event 名 | 载荷类型（见 `types.ts`） | 语义 |
|---|---|---|
| `harness_init` | `{ runId, bridgeToken, routeInfo, sessionId }` | 运行启动，下发本轮一次性 32 字节 hex `bridgeToken`（仅限本轮回环 `POST /api/agent/harness/tool-result` 鉴权）与模型路由信息 |
| `thought_delta` | `{ step, delta }` | 推理模型思考增量（DeepSeek `reasoning_content` 等，150ms 节流） |
| `text_delta` | `{ step, delta }` | 助手正文回复增量 |
| `tool_start` | `{ step, callId, name, label, targetSummary? }` | 真实工具开始执行 |
| `tool_result` | `{ step, callId, name, label, status, summary, durationMs, error? }` | 真实工具执行完成/警告/失败 |
| `canvas_op` | `{ step, opId, operations, createdNodeIds?, focusNodeIds?, workingArtboardId?, sectionLabel?, sectionProgress? }` | 纯领域工具已校验的原子 `Operation[]`，浏览器收到即通过 `applyAgentTurnStep` **实时直写画布** |
| `bridge_request` | `{ runId, callId, kind: "compile_html_section" \| "capture_screenshot", payload }` | 服务端请求浏览器执行沙盒区块编译或实时 PNG 截图并回传结果 |
| `working_state` | `{ activeArtboardIds, currentLabel?, completedSections, estimatedSections? }` | 驱动画布 `CanvasWorkingHud`（蓝点工作条 + 骨架占位） |
| `compaction` | `{ reason, removedTurns, summary, estimatedTokensBefore, estimatedTokensAfter }` | 通知前端本轮前/中已触发上下文自动压缩并保存最新 `sessionSummary` |
| `skill_activated` | `{ skillId, skillName, tier: 2 \| 3, reason? }` | Skill 渐进激活通知，时间轴展示技能徽章 |
| `result` | `HarnessChatResult`（兼容 `AgentChatResult`） | 本轮最终结果（含 `directApplied`, `turnStats`, `nodeLedger`, `sessionSummary`, `timeline`, `scopeProposal?`, `reply`, `summary`） |
| `error` | `{ error, recoverable?, keptCanvasProgress? }` | 异常中止，明确告知是否已保留已完成区块 |

### 3. 浏览器回传接口（`POST /api/agent/harness/tool-result`）

- 严格回环 Origin/Host 校验 + Header `X-Forma-Bridge-Token: <bridgeToken>` 恒定时间比对。
- 请求体：`{ runId, callId, ok, data?, error? }`。
- 服务端 `server/agent-bridge.ts` 持有 `Map<callId, PendingBridgeCall>`，单次桥接超时 `25_000ms` 并联动 `AbortSignal` 立即释放，杜绝内存泄漏。
- 当 `kind === "compile_html_section"`：
  1. 浏览器收到 `payload: { artboardId, sectionName, html, css, images, replaceNodeId?, targetLibraryId?, snapLibraryTokens? }`；
  2. 调用 `compileHtmlSectionInBrowser` 在无脚本 CSP 沙盒 iframe 中渲染并编译为原生 `Operation[]`；
  3. 立即通过 `applyAgentTurnStep(operations)` **直落活画布**，获取最新 `doc`、新区块的实测 `width/height/bottomY`、画板总高与 `remainingHeight`、以及快速 `inspectLayout` 告警；
  4. 回传 `{ ok: true, data: { sectionNodeId, createdNodeIds, nodeCount, measuredHeight, artboardHeight, remainingHeight, layoutWarnings, operationsApplied } }`；
  5. 服务端用同一组 `operationsApplied` 同步更新内存中的 `workingDocument`，保证下一轮工具读到完全一致的节点树！

---

## 三、核心算法与安全边界

### 1. TurnCheckpoint 单步合并撤销（`src/application/agent-turn-history.ts`）

- 开始一轮对话时记录 `checkpoint = { turnId, baseDoc: history.present, basePast: history.past, stepCount: 0, allOperations: [] }`。
- 每次收到 `canvas_op` 或完成 `compile_html_section` 时：
  - 基于当前 live `present` 执行 `commitEditorOperations`，更新 `history.present = nextDoc`，但**保持 `history.past = checkpoint.basePast`（暂不向 past 栈塞入中间半成品快照）**。
  - 若用户在施工中点击 `⌘Z` 或「撤回本轮」：直接中止请求并把 `present` 恢复为 `{ ...cloneDocument(baseDoc), revision: current.revision + 1 }`。
  - 轮次结束（`finishTurn`）：若 `stepCount > 0`，将 `history` 固化为 `{ past: [...basePast.slice(-99), baseDoc], present: finalDoc, future: [] }`——**整轮所有 5–10 个渐进区块在 Undo 栈里恰好是干净的 1 步**！

### 2. 三层上下文管理与自动压缩（`src/agent/harness/context-manager.ts`）

- **估算模型**：CJK 字符按 `~1.3 chars/token`、ASCII 按 `~3.8 chars/token` 确定性估算（零外部 tokenizer 依赖）。
- **预算水位**：`budget = Math.max(8_000, Math.min(capabilities.maxContextTokens - reserveOutput, 180_000))`。
  - `>= 60%`：启动 **Observation Masking**，保留最近 2 轮完整工具回执，更早的大回执（> 400 字符）折叠为单行结构化摘要（保留节点 ID / 组件 ID / 统计计数）。
  - `>= 78%`：启动 **Auto-Compaction**，将早期对话轮次摘要为结构化 `sessionSummary`（若模型支持则调用单次轻量摘要，失败则降级为确定性结构摘要，绝不阻断主流程）。

### 3. 防卡死与安全边界

- **单轮 LLM 空闲超时**：`45_000ms` 无新字节即 Abort；`AbortSignal` 全链路透传至 `fetch`、图片并行下载与客户端 Bridge。
- **图片并行本地化**：`resolveMediaAssetsForHtml` 改为并发度 `4`、单图超时 `4_000ms`、失败即优雅回退至本地内置图/程序化占位，杜绝 120s 串行挂起。
- **死循环熔断（`loop-guard.ts`）**：
  - 标准化工具参数签名哈希，连续 2 次相同失败签名触发纠偏提示；
  - 连续 3 次工具失败且画布无任何写进展触发熔断，保留已完成画布内容并向设计师汇报清晰原因。
- **安全红线不变**：无任意 JS 执行、沙盒 iframe 严格 CSP（`script-src 'none'`）、SSRF 白名单校验、密钥仅存 `0600` 文件且脱敏、冷启动无配置 `0` 外网请求、组件受保护实例未经显式 `detachInstance` 不得破坏内部结构。

---

## 四、测试矩阵

| 层级 | 测试文件 | 核心覆盖 |
|---|---|---|
| Harness 内核单测 | `tests/agent-harness-core.test.ts` | ReAct 循环、流式 `reasoning_content`、流式 DSML 恢复、45s 空闲超时、死循环熔断、上下文 Observation Masking 与 Auto-Compaction、Skill L1/L2/L3 与适配文案修复、并行图片本地化 |
| 工具与 Bridge 集成测试 | `tests/agent-harness-bridge.test.ts` | `create_artboard` 空画板承接、`append_html_section` 双向 Bridge 往返与鉴权拦截（无/错 token 403）、`mutate_nodes` 25 ops 限流与实例保护、`inspect_layout`、`finish_artboard`、无头模式兼容回退 |
| 状态机与持久化单测 | `tests/agent-turn-history.test.ts`、`tests/agent-session-store.test.ts` | TurnCheckpoint 多步合并单步 Undo、取消保留/回滚、`ManualEditDiff` 精准识别、多会话持久化与切换恢复 |
| UI 契约单测 | `tests/agent-harness-ui-contracts.test.ts` | `AgentTimeline` 真实工具步骤渲染、`CanvasWorkingHud` 坐标与状态、无强制采纳按钮契约、CSS `@layer panels` 守卫 |
| Chromium 浏览器 E2E | `scripts/check-agent-harness.browser.js` + 既有回归 | 空 `iPhone 16` 渐进长出 3 区块直落画布、蓝点工作条、无需采纳直接选中拖拽、`⌘Z` 一次撤回整轮、手改后多轮追改、上下文压缩、Skill 徽章、导出 React 工程独立构建运行 |

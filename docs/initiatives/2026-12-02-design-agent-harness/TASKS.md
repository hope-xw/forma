# Forma Design Agent Harness 任务清单与并行施工台账

- **课题目录**：`docs/initiatives/2026-12-02-design-agent-harness/`
- **管理模式**：主控负责架构契约、任务分发、主干集成、务实 Code Review 裁决与实机验收；4 路 Codex CLI 并行实施，只读 Codex CLI 独立 Code Review。

---

## 一、并行施工文件所有权矩阵（严格零冲突）

| 路线 | 执行者 | 独占文件（严禁跨界修改） |
|---|---|---|
| **共享契约（前置）** | 主控 | `src/agent/harness/types.ts`、`docs/initiatives/2026-12-02-design-agent-harness/*`、`docs/initiatives/README.md` |
| **Track 1 · Harness 核心 + 上下文 + Skill + 传输** | Codex CLI #1 | `src/agent/harness/loop-guard.ts`、`src/agent/harness/context-manager.ts`、`src/agent/harness/skill-loader.ts`、`src/agent/harness/agent-loop.ts`、`src/agent/adapters.ts`、`src/agent/skills.ts`、`src/agent/media-assets.ts`、`tests/agent-harness-core.test.ts` |
| **Track 2 · 渐进画布工具 + 双向回环 Bridge + HTTP SSE** | Codex CLI #2 | `src/agent/harness/canvas-tools.ts`、`src/agent/harness/index.ts`、`server/agent-bridge.ts`、`server/agent-http.ts`、`tests/agent-harness-bridge.test.ts` |
| **Track 3 · TurnCheckpoint 单步撤销 + 沙盒区块编译 + 会话持久化 + Client** | Codex CLI #3 | `src/application/agent-turn-history.ts`、`src/infrastructure/agent-session-store.ts`、`src/editor/html-forma-sandbox.ts`、`src/editor/agent-client.ts`、`src/editor/useDocument.ts`、`tests/agent-turn-history.test.ts`、`tests/agent-session-store.test.ts` |
| **Track 4 · 透明时间轴 + 施工 HUD + Direct-to-Canvas 面板重构** | Codex CLI #4 | `src/editor/agent/AgentTimeline.tsx`、`src/editor/agent/SessionSwitcher.tsx`、`src/editor/CanvasWorkingHud.tsx`、`src/editor/agent-harness.css`、`src/editor/agent/ChatMessageItem.tsx`、`src/editor/agent/useAgentSession.ts`、`src/editor/AgentPanel.tsx`、`tests/agent-harness-ui-contracts.test.ts` |
| **主干集成胶水** | 主控 | `src/editor/App.tsx`、`src/editor/Canvas.tsx`、`src/editor/ArtboardLabel.tsx`、`scripts/check-agent-harness.browser.js` 及既有受影响 E2E 更新 |

---

## 二、分阶段 WBS 与勾选进度

### 阶段 0 · 建档与共享契约
- [x] 创建 `PRD.md`、`ENGINEERING.md`、`TASKS.md` 并登记 `docs/initiatives/README.md`
- [x] 创建共享契约 `src/agent/harness/types.ts` 并通过 `tsc --noEmit` & `lint:arch`

### 阶段 1 · 四路 Codex CLI 并行施工
- [x] **Track 1**：Harness 核心（`agent-loop`、`loop-guard`、`context-manager`、`skill-loader`）+ 流式 `reasoning_content`/DSML + 并行图片本地化 + 修复 Skill HTML 冲突 + `tests/agent-harness-core.test.ts`
- [x] **Track 2**：增量画布工具（`create_artboard`、`append_html_section`、`mutate_nodes`、`set_design_tokens`、`wire_prototype`、`inspect_layout`、`capture_screenshot`、`finish_artboard`）+ `server/agent-bridge.ts` + `server/agent-http.ts` 接入 + `tests/agent-harness-bridge.test.ts`
- [x] **Track 3**：`agent-turn-history.ts` + `agent-session-store.ts` + `compileHtmlSectionInBrowser` + `agent-client.ts` Harness SSE/Bridge + `useDocument.ts` TurnCheckpoint 接口 + 专项单测
- [x] **Track 4**：`AgentTimeline.tsx` + `SessionSwitcher.tsx` + `CanvasWorkingHud.tsx` + `agent-harness.css` + `useAgentSession.ts` Direct-to-Canvas 重构 + `AgentPanel.tsx` & `ChatMessageItem.tsx` + UI 契约单测

### 阶段 2 · 主干集成与门禁验证
- [x] 接线 `src/editor/App.tsx`、`src/editor/Canvas.tsx`（TurnCheckpoint、WorkingHud、自动视口跟进）
- [x] 运行 `npm test`、`npm run lint:arch`、`npm run format:check`、`npm run build`、`npm run desktop:agent`、`npm run desktop:service` 全部绿灯

### 阶段 3 · 独立 Codex CLI Code Review（务实裁决）
- [x] 启动只读 Codex CLI 全面审阅变更，逐条核验合理性（Round 1 发现并修复 9 项真实 P1 缺陷含桌面端 `electron/main.mjs` 路由/头透传；Round 2 验证 8/9 清零并对前向未建板引用作 ADR-04 务实裁决）
- [x] 复验全仓单测（1,696/1,697 通过，0 失败，1 跳过）与架构/构建门禁（`lint:arch` 0 违规）

### 阶段 4 · 浏览器真实验收、实拍与发版
- [x] 新增并跑通 `agent-harness` Chromium E2E + 13 项既有核心浏览器回归（14/14 通过）+ `npm run test:exports -- agent-harness agent-wave-ab agent-canvas-chat`（3/3 通过）
- [x] 采集深浅双主题 2× Retina 实拍截图并人工复核（实测发现并即时修复 `CanvasWorkingHud` 与 `ArtboardLabel` 顶部重叠及左栏顶栏挤压 2 项视觉细节）
- [x] 同步长期规格文档、`docs/HANDOFF.md`、`docs/EDITOR-ACCEPTANCE.md`、`docs/ARCHITECTURE.md` 与 `docs/evidence/2026-12-02/agent-harness/REPORT.md`
- [x] 按 `npm run release:assess` / `release:run` 构建新版本桌面包（`Forma-0.23.0-arm64.dmg` `126,186,319` 字节）、只读挂载 DMG 实机验签并发布 GitHub Release

---

## 三、关键决策日志（ADR）

- **ADR-01（增量工具替代单体正则流式解析）**：放弃把渐进体验押注于在 20KB 单体 JSON 流里切分半开 HTML，改为 Paper/Pencil 式增量原子写画布工具（`create_artboard` → `append_html_section` / `mutate_nodes` → `finish_artboard`）+ 浏览器沙盒回环 Bridge，每 3–5 秒落地真实可编辑区块并回传实测高度。
- **ADR-02（内置 AI 默认 Direct-to-Canvas + 单步撤销）**：内置对话创作直接实时写画布，整轮合并为 1 条 `⌘Z` 撤销历史并附带「撤回本轮」快捷按钮；仅外部非信任 MCP/A2A 审阅模式与 `local-codex` 保留 `pendingProposal` 审阅锁。
- **ADR-03（MCP 11 工具公共契约零破坏）**：保持 `server/mcp-tools.ts` 对外暴露的 11 工具名称与契约稳定，确保现有外部 MCP 客户端与 `mcp-http-runtime.test.ts` 100% 兼容。
- **ADR-04（跨板前向引用务实裁决）**：Round 2 Review 指出在目标画板尚未创建前于源画板写入 `data-forma-nav="ref"` 会被 `verifyInteractiveFlowTransaction` 清洗。为避免在活文档中保存悬空断链并避免跨 5 层引入延迟补丁状态机，采纳务实方案：保留已建画板的 `artboardRefMap` 解析，并在 Harness 系统提示词引导多屏流程先创建目标画板（与 Paper 实践一致）或事后用 `wire_prototype` 联线。

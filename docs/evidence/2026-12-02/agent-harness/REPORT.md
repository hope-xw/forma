# Forma v0.23.0 Design Agent Harness 实测验收报告与 2× Retina 实拍

- **测试日期**：2026-12-02
- **目标版本**：`0.23.0`（在 `0.22.0` 基线上演进）
- **运行环境**：macOS Apple Silicon（`arm64`）、Node `25.8.0`、Playwright Chromium（生产 `vite preview`，`1460×960` 2× Retina DPR）
- **关联课题**：[PRD.md](../../../initiatives/2026-12-02-design-agent-harness/PRD.md) · [ENGINEERING.md](../../../initiatives/2026-12-02-design-agent-harness/ENGINEERING.md) · [TASKS.md](../../../initiatives/2026-12-02-design-agent-harness/TASKS.md)

---

## 一、核心痛点根治与设计师体验验证矩阵

| 验收项 | 改造前（`v0.22.0` 反馈截图） | 改造后（`v0.23.0` 实测结果） | 证据 |
| --- | --- | --- | --- |
| **冷启动零联网** | 未配置网关不请求模型 | `coldAgentRequests: 0`（工作台启动及新建移动端画板均为 0 次 `/api/agent/*` 请求） | `agent-harness` E2E |
| **居中空 `iPhone 16` 原地复用** | 空等且可能旁侧重复建板 | 自动识别唯一匹配空 `iPhone 16`（`393×852`）原地复用（`reusedEmptyIphone16: true`） | [图 01](01-harness-progressive-live-light.png) |
| **渐进式实时上画布** | 反复循环 `正在理解当前画布与设计规范… ↔ 正在绘制可编辑界面…` 且画布全白 | 逐区块调用 `append_html_section` 经无脚本沙盒编译实时落地：第 1 区块「顶部搜索与金刚导航」已可见渲染时，第 2 区块尚未开始，循环套话计数为 `0`（`midStreamProgressiveObserved: true`） | [图 01](01-harness-progressive-live-light.png) |
| **Paper 风格施工 HUD + 透明时间轴** | 仅黑盒进度列表 | 画板上方悬浮 6 蓝点动画条 `Forma AI · 已绘制：顶部搜索与金刚导航 (1/3)`（避让 `ArtboardLabel` 零重叠）+ 剩余高度骨架条 + 左侧可展开思考抽屉与工具耗时明细 | [图 01](01-harness-progressive-live-light.png) |
| **Direct-to-Canvas（去除强制采纳门禁）** | 结束必须点「采纳到画布 / 应用到画布」 | 完成后直接落画布、所有 46 图层即时可点选编辑，无 `.proposal` / `.canvas-agent-hud`（`noLegacyAcceptGate: true`） | [图 02](02-harness-direct-completed-light.png) |
| **单步 `⌘Z` 撤销与「撤回本轮」** | 多步增量会打散撤销栈 | 整轮 `create_artboard` + 3 次 `append_html_section` 合并为 1 条历史：`⌘Z` 一次还原空白 `iPhone 16`，`⇧⌘Z` 一次恢复全部 3 区块（`singleStepUndoAndRedoVerified: true`） | `agent-harness` E2E |
| **手改保护（`ManualEditDiff` + `Node Ledger`）与多轮持久化** | 刷新丢会话，续改易覆盖手改 | 双击手改「淘宝精选 → 淘宝严选旗舰」后发起第 2 轮改稿，服务端确认收到 `Node Ledger` 与 `ManualEditDiff`，`mutate_nodes` 仅更新补贴标题为「12.12 狂欢补贴 · 官方直降」并完整保留手改；刷新页面后从 IndexedDB（`forma-agent-sessions-v1`）完整恢复两轮对话与时间轴（`turn2ManualDiffPreserved: true`、`reloadSessionPersisted: true`） | [图 03](03-harness-multiturn-dark.png) |
| **Skill 三层按需披露** | 底部常驻「本轮技能」抽屉且旧提示词禁止输出 HTML | 底部常驻抽屉已移除（`noPermanentSkillDrawer: true`），L1 紧凑目录注入、L2 `activate_skill("forma-design-system-craft")` 按需激活 | [图 01](01-harness-progressive-live-light.png) |
| **独立 React + TypeScript 导出** | 需额外确认再导出 | 界面一键导出 `output/playwright/agent-harness-check.zip`（`35,826` 字节），经 `verify-exports.mjs` 独立 `npm install` + `tsc` + `vite build` + Chromium 渲染通过 | `test:exports` |

---

## 二、2× Retina 实拍截图复核

### 1. 浅色主题 · 渐进式逐区块绘制中（第 1 区块已落画布 + 施工蓝点 HUD + 骨架占位 + 左侧实时时间轴）
![Live Progressive Generation Light](01-harness-progressive-live-light.png)

### 2. 浅色主题 · Direct-to-Canvas 完成态（空 `iPhone 16` 原地成稿、无强制采纳弹窗、含「已写入画布」与「撤回本轮」）
![Direct-to-Canvas Completed Light](02-harness-direct-completed-light.png)

### 3. 深色主题 · 多轮手改保护 + 刷新恢复持久化对话 + 展开工具时间轴（零横向溢出）
![Multi-turn Persisted Dark](03-harness-multiturn-dark.png)

---

## 三、独立 Codex CLI Code Review 务实裁决记录

- **Round 1（只读 Codex CLI 全面审阅）**：共发现 9 项真实高价值缺陷（含 Electron `forma://app` 桌面端 `X-Forma-Bridge-Token` 透传与 `harness/tool-result` 路由白名单、`planSwitchInstance` 确定性子层 ID、选区模式下空画板复用越权守卫、非工具模型/首步 HTTP 400 自动降级、`artboardRefMap` 跨板导航引用、`free` 布局 `replaceNodeId` 位置与次序保留、服务端有序发射 `canvas_op` 消除 25s 超时孤儿区块与截图竞态、多窗口会话按轮次 ID 合并、`context-manager` 摘要与账本长度封顶），**9 / 9 全部修复并补充 6 项回归单测**。
- **Round 2（只读 Codex CLI 复验）**：8 / 9 修复 100% 验证通过；仅余 #5 跨板前向引用场景（在目标画板创建前于源画板写 `data-forma-nav="detail"`）——务实裁决：**不在活文档中暂存悬空未解析链接**，改为在 Harness 系统提示词明确指引多屏先 `create_artboard` 再填区块或事后用 `wire_prototype` 联线（与 Paper 实际多屏创建顺序一致），同时保留已建画板的 `artboardRefMap` 解析能力。

---

## 四、自动化测试与门禁汇总

- **架构与构建门禁**：`npm run format:check`、`npm run lint:arch`（`Architecture PASS (0 violations)`、`as any: 1/1`、`CSS !important: 3/25`）、`npm run build`、`npm run desktop:service`、`npm run desktop:agent` 全部通过。
- **全仓单元测试（`npm test`）**：`1,697` 项中 **`1,696` 通过、`0` 失败、`1` 跳过**（跳过项需浏览器原生 IndexedDB；较 `v0.22.0` 净增 **+51 项** Harness 核心/Bridge/撤销/持久化/UI 契约单测）。
- **Chromium 生产预览 E2E（14 / 14 全部通过）**：`agent-harness`、`agent-wave-ab`、`agent-canvas-chat`、`mcp-agent-runtime`（11 MCP 工具 + A2A 审批/自动落画布）、`local-codex`（保留审阅采纳）、`optional-gateway`、`workspace-home`、`multi-tab`、`editor-panels`、`assets-libraries`、`library-tokens`、`inspector-ux`、`prototype`、`release-notes`。
- **独立导出 React 工程验证（`npm run test:exports`）**：`agent-harness`、`agent-wave-ab`、`agent-canvas-chat` **3 / 3 独立安装、构建与 Chromium 实点/实测渲染通过**。

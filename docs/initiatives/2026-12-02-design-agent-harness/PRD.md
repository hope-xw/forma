# Forma Design Agent Harness 与真实渐进式画布生成 PRD

- **最近更新日期**：2026-12-02
- **状态**：已实施并验收（v0.23.0）
- **目标版本**：`0.23.0`（在 `v0.22.0` 基线上演进）
- **关联长期规格**：
  - [AGENT-GENERATION-V2.md](../../specs/AGENT-GENERATION-V2.md)
  - [AGENT-PROVIDER-AND-CANVAS-CHAT.md](../../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md)
  - [AGENT-TOOLS-AND-SKILLS.md](../../specs/AGENT-TOOLS-AND-SKILLS.md)
  - [AGENT-PROTOCOL.md](../../AGENT-PROTOCOL.md)
  - [FORMA-AI-LIBRARY-AND-MEMORY.md](../../specs/FORMA-AI-LIBRARY-AND-MEMORY.md)

---

## 一、背景与已证实痛点（基于 `v0.22.0` 实机截图与源码核查）

在 `v0.22.0` 实机使用 `deepseek-flash` 执行「设计一个淘宝移动端首页」时暴露出 7 项核心体验与架构缺陷：

1. **假进度循环（鬼打墙）**：`useAgentSession.ts` 用 `FIXED_PROGRESS_LABELS[stage]` 覆盖了服务端所有真实工具文案并截断保留 6 行，导致界面反复交替显示「正在理解当前画布与设计规范… ↔ 正在绘制可编辑界面…」，用户完全不知道 Agent 正在做什么或是否出错。
2. **思考黑盒与疑似卡死**：`deepseek-flash` 等推理模型的 `reasoning_content` 无任何流式回调；总超时 240s 且无单轮空闲超时与死循环熔断；图片本地化串行阻塞（最坏 120s）；`propose_html_design` 校验失败（如图片超限 `maxHtmlImages`）时整页重写且错误对用户不可见。
3. **渐进式生成实机哑火**：依赖在单个巨型 `propose_html_design` JSON 流中靠正则切分 `html-chunk`，但 DeepSeek 泄漏的 `<｜DSML｜invoke>` 仅在流尾解析、`HtmlBoundaries` 在存在外层 `<div class="page">` 时深度恒 `>= 2` 从不触发、`previewCss()` 遇到任何 `/* */` 注释即清空全量 CSS。
4. **空白画板视口错位**：画布中央已有空 `iPhone 16` 画板时，新画板默认被放到右侧 `maxRight + 80px`（视口之外），既不复用空画板也不自动定位视口。
5. **结尾强制点「采纳 / 应用到画布」反直觉**：内置 AI 套用了外部不可信 MCP 的 `pendingProposal` 审批锁，画布在生成前后被只读预览锁死，改画布即报提案过期，必须多点一次「应用到画布」才能编辑。
6. **无真正的 Agent Harness 与多轮上下文管理**：`useAgentSession.ts`（2,330 行）耦合会话、编译、自审与记忆；历史仅做 `slice(-8)` 裸文本截断且刷新易失；无 Token 预算账本、Tool 回执剪枝与自动上下文压缩；Agent 无法感知设计师上轮之后的手改增量，也不记得上轮创建的画板/区块 ID。
7. **Skill 渐进披露不完整且文案冲突**：`src/agent/skills.ts` 适配注仍写死禁止输出 HTML，与 HTML-First 引擎直接冲突；底部常驻手选复选框而非 L1/L2/L3 按需渐进披露。

---

## 二、产品目标（对标 Paper + Pencil + Google Stitch + Anthropic Agent Harness）

1. **真实渐进式直落画布（Direct-to-Canvas Progressive Generation）**：
   - 将单次巨型 JSON 输出拆分为增量原子画布工具：`create_artboard`（支持智能复用唯一空白画板，1–2 秒内画板即亮起施工态）→ `append_html_section`（按业务区块逐段编译直落画布，每块 3–5 秒真实可见并返回实测像素高度与剩余空间）→ `mutate_nodes`（单批 ≤ 25 ops 精准微调）→ `inspect_layout` / 按需 `capture_screenshot` 环内自检 → `finish_artboard` 收口。
   - **彻底移除内置 AI 的强制「采纳 / 应用到画布」流程**：全部增量写入实时落盘为正式可编辑图层，整轮自动通过 `TurnCheckpoint` 合并为 **1 条 `⌘Z` 撤销记录**（并附带轻量「撤回本轮」按钮）。仅外部非信任 MCP/A2A 审阅模式与 `local-codex` 保持审阅预览。
   - 画布渲染对标 Paper 的 `CanvasWorkingHud`：活跃施工画板顶部显示蓝色点阵工作条、新落盘区块柔光提示、底部未完成区域轻量骨架占位，并自动平滑跟随视口。
2. **Design Agent Harness 核心架构**：
   - **AgentLoop + LoopGuard**：三通道实时流式传输（`thought_delta` 思考流、`text_delta` 正文流、`tool_start`/`tool_result` 真实工具卡片），流式 DSML 实时恢复，45s 单轮空闲超时、8s SSE 保活心跳、死循环检测熔断（同签名连续 2 次失败纠偏、3 次无进展优雅中止并保留已完成区块）、动态步数软预算收口。
   - **ContextManager + 持久化多轮对话**：三区 Prompt（Prompt-Cache 友好静态前缀 + 工作态含 `Node Ledger` 与 `ManualEditDiff` 手改感知 + 对话流）；动态水位线实现 **Observation Masking（60%–75%）** 与 **Auto-Compaction 自动摘要压缩（>78%）** + 手动「整理上下文」；按 `fileKey` 持久化至 IndexedDB（`forma-agent-sessions-v1`），支持多会话列表切换与刷新恢复。
   - **Skill 3-Tier 渐进式披露**：L1 极轻目录常驻并标注自动建议项 → L2 按需 `activate_skill` 载入正文并显示激活徽章（修复禁止 HTML 冲突文案）→ L3 按需检索/读取 `references/`、`data/`、`themes/` 并在剪枝层自动回收；移除底部臃肿的常驻「本轮技能」栏，改入 `@` 快捷点名/置顶。
3. **透明可观测的 Agent 时间轴**：
   - 实时可折叠思考过程、逐条真实工具卡片（中文动词 + 目标摘要 + 耗时 + 成败/报错提示）、上下文压缩与路由徽章，彻底根除假进度复读。

---

## 三、明确非目标 / 边界

1. **不变更外部 MCP 11 工具公共契约**：保留 `server/mcp-tools.ts` 既有 11 工具名称与参数兼容，避免破坏 `mcp-http-runtime.test.ts` 与已连接外部客户端；新增内部增量工具通过 Harness 专属通道运行。
2. **不新增运行时重型依赖与外网静默请求**：保持冷启动未配置模型时 `0` 次 `/api/agent/*` 请求；所有桥接请求严格限定回环 `127.0.0.1` + 一次性 CSPRNG `bridgeToken` 鉴权。
3. **不改变 `.forma` / `.forma.json` schemaVersion 1 兼容性**：施工态 HUD（蓝点条、骨架）与多轮会话均属临时 UI / 独立 IndexedDB 状态，绝不污染设计文档与 React 导出产物。
4. **生成中途插话队列（Mid-Generation Steering）**：本轮预留会话状态机扩展位，优先打磨「渐进直落画布 + 随时停止保留/撤回 + 多轮无缝追改」主闭环。

---

## 四、验收标准（DoD）

1. **架构与代码洁净门禁**：`npm run format:check`、`npm run lint:arch`（`0` 违规、`as any <= 1`、新增 CSS 全入 `@layer panels` 且 `0` 新增 `!important`）、`npm run build`、`npm run desktop:service`、`npm run desktop:agent` 全部通过。
2. **全仓单测 0 失败**：新增覆盖 Harness Loop / 死循环熔断 / 流式思考与 DSML / 并行图片本地化 / 上下文剪枝与自动压缩 / Skill L1-L3 / 双向 Bridge / TurnCheckpoint 单步撤销 / IndexedDB 多轮会话 / UI 契约的专项单测。
3. **真实 Chromium E2E 与导出验证**：
   - 新增 `agent-harness` E2E 验证：空 `iPhone 16` 画板承接 + 蓝点施工 HUD + 3 个区块渐进直落画布 + 无需点采纳直接可编辑 + `⌘Z` 一次撤回整轮 + 手改文案后多轮追改不覆盖手改 + 上下文压缩 + Skill 渐进激活 + 界面导出 React ZIP 独立安装构建运行。
   - 既有核心浏览器回归（含 `agent-canvas-chat`、`agent-wave-ab`、`mcp-agent-runtime`、`optional-gateway`、`local-codex` 等）全部通过。
4. **务实独立 Codex Code Review**：经 1–2 轮只读 Codex CLI 审查并由主控按合理性裁决闭环（修复全部真实 Bug / 竞态 / 安全 / 撤销缺陷，驳回无意义理论构造）。
5. **实拍与发版**：双主题 2× Retina 实拍人工复核，并按 `release:assess` / `release:run` 与 GitHub 发布规则完成桌面端打包、DMG 只读挂载实机验签及 Release 发布。

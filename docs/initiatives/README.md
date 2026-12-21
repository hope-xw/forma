# Forma 课题目录规范与台账（`docs/initiatives/`）

本目录承载 Forma 每个中大型需求、架构升级或专项攻关的**全生命周期课题文档**。即使施工由多路 AI 协同完成，任何跨模块变更都必须先立项落盘需求、工程边界与任务清单，再动代码，确保每一阶段可追溯、可交接、可审计。

## 一、目录结构与必备文档

每个新课题按日期与英文短横线命名建立独立目录：`docs/initiatives/<YYYY-MM-DD>-<slug>/`，必须包含以下三份核心文档：

```text
docs/initiatives/<YYYY-MM-DD>-<slug>/
├── PRD.md           # 需求文档：背景与痛点证据、目标与非目标、业界对标、验收标准与产品边界
├── ENGINEERING.md   # 工程设计：系统架构图、模块划分、精确类型/接口契约、安全与降级边界、测试矩阵
└── TASKS.md         # 任务清单：分期 WBS、并行施工文件所有权、逐项 DoD、进度勾选与关键决策日志（ADR）
```

### 与仓库其他文档的分工边界

| 目录 | 定位 | 维护规则 |
| --- | --- | --- |
| `docs/initiatives/<date>-<slug>/` | **课题级项目管理与过程真相源**（为什么做、怎么拆、做到哪一步、哪些明确不做） | 开工前建档，施工中实时勾选 `TASKS.md`，结项标记状态并链接证据 |
| `docs/specs/` | **长期生效的产品与交互规格（SSOT）** | 课题确认并落地后，将长期生效的协议、UI 规范沉淀至 `docs/specs/` 并登记索引 |
| `docs/evidence/<date>/` | **客观实测产物与基准数据**（`.forma.json`、对比截图、性能 JSON、评测报告） | 每次实拍与回归验收独立归档，不覆写历史基线 |
| `docs/EDITOR-ACCEPTANCE.md`、`docs/HANDOFF.md` | **跨课题验收总账与交接入口** | 课题里程碑验收通过后同步摘要与边界 |

## 二、课题推进硬约束

1. **先立档再施工**：不得跳过 `PRD.md`、`ENGINEERING.md`、`TASKS.md` 直接大面积改代码。
2. **明确写清「非目标」与「边界」**：每份 `PRD.md` 必须单列「明确不做 / 下期范围」，每份 `ENGINEERING.md` 必须写清安全红线（如 SSRF、无脚本沙盒、零静默联网、密钥保护）与降级策略。
3. **并行施工零文件冲突**：多路 Agent/Codex 并行开发前，必须在 `TASKS.md` 写明各路独占文件所有权，集成阶段统一联调与回归。
4. **交付必须用客观实测说话**：涉及渲染、审美或交互质量升级的课题，必须保留改造前后同题对比证据。

---

## 三、课题台账索引

| 课题目录 | 状态 | 启动日期 | 核心目标 | 关联长期规格 |
| --- | --- | --- | --- | --- |
| [2026-12-21-menu-plugins](2026-12-21-menu-plugins/PRD.md) | 已实施并验收 | 2026-12-21 | Mac 顶部菜单、跨端命令搜索及两种本机规则插件 | [工程](2026-12-21-menu-plugins/ENGINEERING.md) · [任务](2026-12-21-menu-plugins/TASKS.md) |
| [2026-12-21-effect-inspector](2026-12-21-effect-inspector/PRD.md) | 已实施并验收 | 2026-12-21 | 效果列表、类型切换与属性面板交互复查 | [工程](2026-12-21-effect-inspector/ENGINEERING.md) · [任务](2026-12-21-effect-inspector/TASKS.md) · [实测](../evidence/2026-12-21/effect-inspector/README.md) |
| [2026-12-21-dependency-isolation](2026-12-21-dependency-isolation/PRD.md) | 已实施并验收 | 2026-12-21 | 存储、跨层依赖及直接与间接循环治理 | [工程](2026-12-21-dependency-isolation/ENGINEERING.md) · [任务](2026-12-21-dependency-isolation/TASKS.md) · [实测](../evidence/2026-12-21/dependency-isolation/README.md) |
| [2026-12-20-view-separation](2026-12-20-view-separation/PRD.md) | 已实施并验收 | 2026-12-21 | 视图、事件、文档事务与服务解耦 | [工程](2026-12-20-view-separation/ENGINEERING.md) · [任务](2026-12-20-view-separation/TASKS.md) · [实测](../evidence/2026-12-20/view-separation/README.md) |
| [2026-12-20-ios-corner-styles](2026-12-20-ios-corner-styles/PRD.md) | 已实施并验收（Web 实测范围） | 2026-12-20 | 在属性面板切换常规、iOS 连续、超椭圆与自定义圆角，统一移动库、玻璃和导出轮廓 | [工程设计](2026-12-20-ios-corner-styles/ENGINEERING.md) · [任务](2026-12-20-ios-corner-styles/TASKS.md) |
| [2026-12-20-ios-glass-reference](2026-12-20-ios-glass-reference/PRD.md) | 已实施并验收（Web 实测范围） | 2026-12-20 | 用手机月历和主屏校准移动玻璃与可编辑样例 | [工程设计](2026-12-20-ios-glass-reference/ENGINEERING.md) · [任务](2026-12-20-ios-glass-reference/TASKS.md) |
| [2026-12-20-safari-glass](2026-12-20-safari-glass/PRD.md) | 已实施并验收（Web 实测范围） | 2026-12-20 | Safari 玻璃的背景位移、明暗与局部反光 | [工程设计](2026-12-20-safari-glass/ENGINEERING.md) · [任务](2026-12-20-safari-glass/TASKS.md) |
| [2026-12-20-liquid-glass](2026-12-20-liquid-glass/PRD.md) | 已实施并验收（Web 实测范围） | 2026-12-20 | 移动端玻璃材质、真实背景折射、明暗示例与工程交付 | [工程设计](2026-12-20-liquid-glass/ENGINEERING.md) |
| [2026-12-19-mobile-library](2026-12-19-mobile-library/PRD.md) | 已实施并验收（Web 实测范围） | 2026-12-19 | 默认资源库、设备筛选、原生图层与 20 套明暗页面 | [移动库](../MOBILE-LIBRARY.md) |
| [2026-12-19-agent-experience](2026-12-19-agent-experience/PRD.md) | 已实施并验收 | 2026-12-19 | 选区改稿、对话与流式等待 | [任务](2026-12-19-agent-experience/TASKS.md) |
| [2026-12-19-selection-review](2026-12-19-selection-review/PRD.md) | 已实施并验收 | 2026-12-19 | 双主题逐选区操作、安全编辑、品牌与状态色 | [进度](2026-12-19-selection-review/TASKS.md) |
| [2026-12-19-interface-review](2026-12-19-interface-review/PRD.md) | 已实施并验收 | 2026-12-19 | 防误改、原型与控件编辑、全局线面图标 | [进度](2026-12-19-interface-review/TASKS.md) |
| [2026-12-19-inspector](2026-12-19-inspector/PRD.md) | 已实施并验收（v0.31.0） | 2026-12-19 | 设计与原型属性栏逐类检查、窄栏和键盘编辑 | [控件规范](../specs/INSPECTOR-CONTROLS.md) |
| [2026-12-15-forma-product](2026-12-15-forma-product/PRD.md) | P0、改版对照首版已验，独立试用待补 | 2026-12-15 | [改版对照](2026-12-15-forma-product/index.html) · [124 模块与 609 条](../evidence/2026-12-15/product-review/ledger/index.html) · [品牌](../../brand/forma/index.html) | [排期与验收](2026-12-15-forma-product/TASKS.md) · [技术边界](2026-12-15-forma-product/ENGINEERING.md) |
| [2026-12-15-code-health](2026-12-15-code-health/PRD.md) | 首轮清理已复验，随 0.30.0 集成 | 2026-12-15 | [依赖、基础接口与工程检查](../evidence/2026-12-15/code-health/REPORT.md) | [架构](../ARCHITECTURE.md) · [任务与结果](2026-12-15-code-health/TASKS.md) |
| [2026-12-14-ui-audit](2026-12-14-ui-audit/PRD.md) | 已复核 238 条，10 条待补外部证据，方案草案 | 2026-12-14 | [123 个模块、604 条需求](../specs/ui/README.md) · [用户实拍](../evidence/2026-12-14/ui-audit/index.html) · [38 项优化](2026-12-14-ui-audit/PLAN.md) · [复验](../evidence/2026-12-14/ui-audit/recheck/README.md) | [分组索引](../specs/ui/README.md) · [任务与决定](2026-12-14-ui-audit/TASKS.md) |
| [2026-12-12-observed-workflows](2026-12-12-observed-workflows/PRD.md) | 已实施并验收 | 2026-12-12 | 2 至 4 页同时绘制、本机增量、海报截取与预览稳定、Figma 开关和变量 | [0.29.0 任务记录](2026-12-12-observed-workflows/TASKS.md) |
| [2026-12-12-streaming-and-parallel](2026-12-12-streaming-and-parallel/PRD.md) | 已实施并验收 | 2026-12-12 | 连贯对话、画布分段、多 Agent 调度及改版验证 | [AI 生成](../specs/AGENT-LIVE-GENERATION.md) |
| [2026-12-12-delivery-reliability](2026-12-12-delivery-reliability/PRD.md) | 0.27.0 首期已验收，扩大试点待测 | 2026-12-12 | [16 项工作流与 14 组问题](../evidence/2026-12-12/project-audit/REPORT.md)，防误改、回写保真与二次改版试点 | [React 工程](../specs/REACT-PROJECT-UPDATES.md) · [多页交付](../specs/AGENT-DESIGN-DELIVERY.md) |
| [2026-12-11-live-generation](2026-12-11-live-generation/PRD.md) | 已实施并验收 | 2026-12-11 | 对话、区块参数、并行草稿与真实 CLI 增量 | [流式生成](../specs/AGENT-LIVE-GENERATION.md) |
| [2026-12-11-agent-delivery](2026-12-11-agent-delivery/PRD.md) | 已实施并验收（0.25.0 首期，双页分工可选） | 2026-12-11 | 按设计交付结果续做、多 Agent 分工与画布反馈、开源技能和视觉质量盲评 | [Agent 生成引擎](../specs/AGENT-GENERATION-V2.md) |
| [2026-12-03-agent-progress](2026-12-03-agent-progress/PRD.md) | v0.24.1 缺陷修复 | 2026-12-03 | 选中空画板时的多页预算、停滞检测与中断续画 | [Agent 生成引擎](../specs/AGENT-GENERATION-V2.md) |
| [2026-12-02-design-agent-delivery-v2](2026-12-02-design-agent-delivery-v2/PRD.md) | 已实施并验收（v0.24.0） | 2026-12-02 | Forma Design Agent v2 交付级架构升级：Vercel AI SDK 内置引擎 + OpenDesign 范式本机 CLI（Claude Code / Codex / OpenCode / dsh）托管双轨 Harness、零孤儿折行全链路修复、多页 DesignTaskPlan 完工硬门禁、四层视觉资产路由（Iconify / Recraft SVG / Gemini Nano Banana & 通义万相 & 同厂商 Key 复用 / 严选图库）、可控联网搜索与 L1/L2 强制质检返工闭环 | [AGENT-GENERATION-V2.md](../specs/AGENT-GENERATION-V2.md) · [AGENT-PROVIDER-AND-CANVAS-CHAT.md](../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) · [AGENT-TOOLS-AND-SKILLS.md](../specs/AGENT-TOOLS-AND-SKILLS.md) |
| [2026-12-02-design-agent-harness](2026-12-02-design-agent-harness/PRD.md) | 已实施并验收（v0.23.0） | 2026-12-02 | Forma AI 升级为 Design Agent Harness 架构：增量直落画布工具 + 双向回环沙盒 Bridge + TurnCheckpoint 单步撤销（取消内置强制采纳）+ 透明思考/工具实时时间轴 + 画布蓝点施工 HUD + 三层上下文自动压缩/持久化多轮对话 + Skill L1/L2/L3 渐进式披露 | [AGENT-GENERATION-V2.md](../specs/AGENT-GENERATION-V2.md) · [AGENT-PROVIDER-AND-CANVAS-CHAT.md](../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) · [AGENT-TOOLS-AND-SKILLS.md](../specs/AGENT-TOOLS-AND-SKILLS.md) |
| [2026-12-01-ai-agent-wave-ab](2026-12-01-ai-agent-wave-ab/PRD.md) | 已实施并验收（v0.22.0） | 2026-12-01 | Forma AI 设计 Agent 全面升级：流式渐进上画布与大小模型路由、多方案探索 + `DESIGN.md` + 动态视觉滑块、BYOK 生图/抠图插件、Prompt-to-Interactive-App 活原型、Code-to-Forma 开源 Code Connect 与画布 Pin/草图逆向重构 | [AGENT-GENERATION-V2.md](../specs/AGENT-GENERATION-V2.md) · [AGENT-PROVIDER-AND-CANVAS-CHAT.md](../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) · [FORMA-AI-LIBRARY-AND-MEMORY.md](../specs/FORMA-AI-LIBRARY-AND-MEMORY.md) |
| [2026-11-30-codex-order-flow](2026-11-30-codex-order-flow/PRD.md) | 已实施并验收 | 2026-11-30 | 生成订单流程并在手改后独立迭代浮层 | [AI 面板](../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) |
| [2026-11-30-local-codex-edits](2026-11-30-local-codex-edits/PRD.md) | 已实施并验收 | 2026-11-30 | 在现有 AI 输入区使用本机 Codex 修改选区、预览采纳并交付 React | [AI 面板](../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) |
| [2026-11-30-react-design-writeback](2026-11-30-react-design-writeback/PRD.md) | 已实施并验收 | 2026-11-30 | React 工程回写原设计稿、HTML 转层与双向保真验收 | [React 工程](../specs/REACT-PROJECT-UPDATES.md) |
| [2026-11-24-ai-generation-v2](2026-11-24-ai-generation-v2/PRD.md) | 已实施并验收（Wave 1） | 2026-11-24 | 跨越 AI UI 生成代差：真实摄影配图（44 张核验精选 + 安全本地化）+ 369 枚本地 Lucide 矢量图标 + 现代材质解锁 + HTML/CSS-to-Forma 双引擎编译 + 多模态视觉自审闭环 | [AGENT-GENERATION-V2.md](../specs/AGENT-GENERATION-V2.md) · [AGENT-TOOLS-AND-SKILLS.md](../specs/AGENT-TOOLS-AND-SKILLS.md) |
| [2026-11-25-assets-and-library-manager](2026-11-25-assets-and-library-manager/PRD.md) | 已实施并验收 | 2026-11-25 | 资源面板 UI3 一致性重构 + 组件库管理中心（官方 4 大体系 98 组件 / 686 变体 / 10 模板按文件启停、文档主组件打包、`.fig`/`.sketch` 离线提取建库、安全卸载与 AI 联动） | [COMPONENT-LIBRARY-MANAGEMENT.md](../specs/COMPONENT-LIBRARY-MANAGEMENT.md) · [EDITOR-UI-CONTROLS.md](../specs/EDITOR-UI-CONTROLS.md) |
| [2026-11-25-forma-ai-library-intelligence](2026-11-25-forma-ai-library-intelligence/PRD.md) | 已实施并验收（Stage 1） | 2026-11-25 | Forma AI 组件库智能理解与混合装配：活体三级资产（Page/Block/Component）+ 离线/增量 AI 说明书、HTML 插槽化原装实例混编与 Token 吸附、Blueprint 模块派生、多画板主/异常矩阵与前置收口一镜到底生成（预留三维记忆契约） | [FORMA-AI-LIBRARY-AND-MEMORY.md](../specs/FORMA-AI-LIBRARY-AND-MEMORY.md) · [AGENT-TOOLS-AND-SKILLS.md](../specs/AGENT-TOOLS-AND-SKILLS.md) |
| [2026-11-25-release-governance-pipeline](2026-11-25-release-governance-pipeline/PRD.md) | 已实施并验收 | 2026-11-25 | 版本分级判定规则（`none`/`patch`/`minor`/`major` + 同步桌面打包门禁）与自动化发版/只读挂载 DMG 验收流水线，并落地 `v0.10.0` 实测发版 | [VERSIONING-AND-DESKTOP.md](../specs/VERSIONING-AND-DESKTOP.md) |
| [2026-11-25-forma-ai-stage2-project-memory](2026-11-25-forma-ai-stage2-project-memory/PRD.md) | 已实施并验收（Stage 2） | 2026-11-25 | Forma AI Stage 2：轻量项目空间（多稿共享 + 草稿单稿兜底）、项目级《历史需求档案（Episode）》离线沉淀与中英混合召回、`@历史需求` 引用与衍生模块一键回流组件库（自动刷新 AI 说明书） | [FORMA-AI-LIBRARY-AND-MEMORY.md](../specs/FORMA-AI-LIBRARY-AND-MEMORY.md) · [AGENT-TOOLS-AND-SKILLS.md](../specs/AGENT-TOOLS-AND-SKILLS.md) |
| [2026-11-26-ai-panel-ux-redesign](2026-11-26-ai-panel-ux-redesign/PRD.md) | 已实施并验收 | 2026-11-26 | Forma AI 对话面板用户体验重构与模块化拆解：从工程参数面板转为满高设计师对话工作区、渐进式披露高级偏好与 MCP 接入、去除重复提示与内部术语、拆分 `AgentPanel` 单体并打磨 `CanvasAgentBar` | [AGENT-PROVIDER-AND-CANVAS-CHAT.md](../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) · [FORMA-AI-LIBRARY-AND-MEMORY.md](../specs/FORMA-AI-LIBRARY-AND-MEMORY.md) |
| [2026-11-26-engineering-ux-balance](2026-11-26-engineering-ux-balance/PRD.md) | 已实施并验收 | 2026-11-26 | P0/P1/P2 全栈工程与体验平衡升级：分层 ErrorBoundary 与防丢稿导出、桌面/Web 文案与左栏导航分组、架构边界归位与 `lint:arch` 门禁、AI 应用层下沉与首屏分包瘦身、CSS `@layer` 治理与空画布引导体验 | [ARCHITECTURE.md](../ARCHITECTURE.md) · [EDITOR-UI-CONTROLS.md](../specs/EDITOR-UI-CONTROLS.md) |
| [2026-11-26-workspace-home-forma-format-ai-flow](2026-11-26-workspace-home-forma-format-ai-flow/PRD.md) | 已实施并验收 | 2026-11-26 | 用户路径与产品体验全面升级：默认全屏工作台首页与强「+ 新建设计」入口、原生 `.forma` ZIP 容器格式与桌面端 `⌘S` 直接保存、修复跨文件/重启模型连接丢失、移除「创作设置」浮层并抽离独立 MCP 集成弹窗 | [VERSIONING-AND-DESKTOP.md](../specs/VERSIONING-AND-DESKTOP.md) · [AGENT-PROVIDER-AND-CANVAS-CHAT.md](../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) |
| [2026-11-27-multi-tab-workspace](2026-11-27-multi-tab-workspace/PRD.md) | 已实施并验收 | 2026-11-27 | 参考 Figma 单窗口多文件顶部 Tab 工作台：固定工作台首页 Tab + 多设计稿 Tab、打通首页/左上角「最近打开」/本地打开与双击/编辑器新建四触点、视图快照恢复与 AI/MCP 保活、macOS Electron `hiddenInset` 标题栏融合 | [ARCHITECTURE.md](../ARCHITECTURE.md) · [VERSIONING-AND-DESKTOP.md](../specs/VERSIONING-AND-DESKTOP.md) |
| [2026-11-27-mcp-a2a-design-agent-runtime](2026-11-27-mcp-a2a-design-agent-runtime/PRD.md) | 已实施并验收 | 2026-11-27 | 桌面零配置本机 MCP Streamable HTTP（11 工具含多 Tab、画板出图、React 导出与任务委派）+ 标准 A2A（Agent2Agent）Server、画布任务收件箱人机协同（`input-required`）与可切换审批策略 | [AGENT-PROTOCOL.md](../AGENT-PROTOCOL.md) · [ARCHITECTURE.md](../ARCHITECTURE.md) · [VERSIONING-AND-DESKTOP.md](../specs/VERSIONING-AND-DESKTOP.md) |
| [2026-11-27-canvas-pro-feel-phase1](2026-11-27-canvas-pro-feel-phase1/PRD.md) | 已实施并验收（Phase 1） | 2026-11-27 | 画布一线手感升级 Phase 1：零 React 高频相机频道与空间索引、`2%–6400%` 宽域缩放、画布四角圆角直拖与自动布局粉色 Padding/Gap 直操、单层高 DPI Canvas2D HUD 与百屏画布小地图（`⇧M`） | [ARCHITECTURE.md](../ARCHITECTURE.md) · [EDITOR-UI-CONTROLS.md](../specs/EDITOR-UI-CONTROLS.md) |
| [2026-11-27-canvas-pro-feel-phase2](2026-11-27-canvas-pro-feel-phase2/PRD.md) | 已实施并验收（Phase 2 · v0.17.0） | 2026-11-27 | 画布一线手感升级 Phase 2：画板/分区标题拖拽与原位改名加固、对齐图标语义与行为校正、50–150 屏远景智能缩略缓存动静切换（LOD）、高级矢量多锚点框选/Bend 弯曲与描边/文字转轮廓（`⇧⌘O`） | [ARCHITECTURE.md](../ARCHITECTURE.md) · [EDITOR-UI-CONTROLS.md](../specs/EDITOR-UI-CONTROLS.md) |
| [2026-11-28-inspector-ux-fonts-toast-polish](2026-11-28-inspector-ux-fonts-toast-polish/PRD.md) | 已实施并验收（v0.18.0） | 2026-11-28 | 右侧属性面板全面治理、系统与全格式字体文字转轮廓（含中英混排自动回退）、视口自适应弹层引擎与标准 UI3 顶部轻提示体系 | [ARCHITECTURE.md](../ARCHITECTURE.md) · [EDITOR-UI-CONTROLS.md](../specs/EDITOR-UI-CONTROLS.md) |

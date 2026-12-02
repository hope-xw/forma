# Forma AI 设计 Agent 升级（Wave A + Wave B 联合战役）PRD

- **最近更新日期**：2026-12-02
- **状态**：已实施并验收（v0.22.0）
- **目标版本**：`0.22.0`（在当前 `v0.21.0` 基线上演进）
- **实测验收报告**：[Wave A + Wave B 实测验收报告](../../evidence/2026-12-01/ai-wave-ab/REPORT.md)
- **对标与战略依据**：[Forma 深度对标与战略分析报告（2026）](/Users/bighope/.gemini/antigravity/brain/bffbee2b-2243-4604-81df-24f0325a9efd/forma_benchmark_and_strategy_2026.md)
- **前置已实施规格**：
  - [AGENT-GENERATION-V2.md](../../specs/AGENT-GENERATION-V2.md)
  - [FORMA-AI-LIBRARY-AND-MEMORY.md](../../specs/FORMA-AI-LIBRARY-AND-MEMORY.md)
  - [AGENT-PROVIDER-AND-CANVAS-CHAT.md](../../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md)
  - [AGENT-PROTOCOL.md](../../AGENT-PROTOCOL.md)

---

## 一、背景与真实痛点（从 `v0.21.0` 基线出发）

截至 `v0.21.0`，Forma 已具备 61 个专业面板、4 套内置离线设计体系（98 组件 / 686 变体 / 10 模板）、`.fig`/`.sketch` 高保真离线导入、React 双向回写、`local-codex` 选区改稿与订单可点击流程、MCP Streamable HTTP（11 工具）+ A2A Server（4 技能）以及项目级历史需求档案。但与 2026 一线 AI 设计工具（Claude Design、Figma Make + Code Connect、Lovart、Google Stitch）对标，仍存在 6 项制约“第一眼惊艳度”与“核心工程护城河”的显著代差：

1. **生成静默等待过长、局部与整屏无分级路由（Wave A-1）**：当前 `runDesignChat` 无论简单改字还是多屏构建均经历完整重型链路，且只在 SSE 返回字符数进度，完整 JSON/HTML 就绪前画布全程静默，心理等待感高达 47s–180s。
2. **缺少多方案并发散、显式美术指导与实时风格调参（Wave A-2）**：设计师极少在第一轮确定唯一方向；目前缺少 `1 Prompt → 3 方向画板` 并排对比采纳、文档级可编辑 `DESIGN.md` 美术指导卡，以及对标 Claude Design 的实时风格滑块（留白密度、圆角、色彩饱和度/主色倾向、排版风格，联动 Token 与受保护组件并支持单步撤销）。
3. **缺少开放的多模态生图 / 改图 / 抠图插件闭环（Wave A-3）**：仅有 44 张内置摄影目录与白名单图库搜索，面对电商/品牌/活动页缺少按画布框一键 AI 生图、换背景、去背抠图能力。
4. **通用 AI 生成仍偏静态，未自动打通完整可点活原型（Wave B-1）**：虽已具备 `PrototypePlayer`、`prototype-machine.ts` 与 `codex-flow.ts` 单流程能力，但常规 HTML-First / Blueprint 生成尚缺少声明式状态变量合成、Tab/开关/输入框联动与跨屏跳转/浮层自动装配检验。
5. **缺少 Code-to-Forma 反向代码同步（开源 Code Connect）（Wave B-2）**：当前只有 `Forma → React` 导出及导出工程回写，缺少反向扫描本地任意 React / Tailwind / Storybook 仓库提取真实组件、Props/变体、Token 并沉淀为带 `codeConnect` 映射与 `aiGuide` 的 Forma 组件库能力。
6. **缺少画布 Pin/圈选局部批改与截图/草图逆向组件重构（Wave B-3）**：对比 Lovart Touch Edit，缺少画布钉图钉（Pin）与自由圈选定向改局部的手势，也缺少将竞品截图或白板草图按目标企业组件库 100% 逆向重构为可编辑受保护原生组件与图层的闭环。

---

## 二、联合战役目标（Wave A + Wave B 全范围）

### Wave A · 追齐“第一眼惊艳度与体感”
1. **A1 · 流式渐进上画布 + 大小模型分级路由**
   - 根据选区状态、指令意图、附件需求做确定性分级路由（`fast` / `balanced` / `flagship`）；
   - 局部改字、微调间距/圆角/配色走快路径（在同供应商内自动选用已支持的快速非重推理模型并跳过冗余多轮工具探测与重视觉自审，目标端到端 `< 5s` 响应能力）；
   - 整屏与多屏生成通过 SSE `event: partial` 实时解析流式 tool-call / HTML 块与已就绪画板，边生成边驱动浏览器沙盒渐进编译上画布预览（带防抖与单调序守卫，取消不留脏数据）。
2. **A2 · 多方案并排探索 + `DESIGN.md` 美术指导卡 + 画布动态视觉风格滑块**
   - 文档原生支持可选 `designDirection`（兼容全部历史 `.forma` / `.forma.json` 文档）与可撤销事务 `setDesignDirection`；
   - AI 侧栏提供可折叠编辑/导入/导出/从画布提取的 `DESIGN.md` 美术指导卡，并自动注入上下文；
   - 支持开启「3 方案并排探索」（`1 Prompt → 3 方向画板` 并排呈现 + 画布悬浮方案选择条「采用此方案 / 全部保留 / 取消」）；
   - 新增对标 Claude Design 的画布实时动态视觉风格滑块浮层（留白密度 `0.6×–1.5×`、圆角曲率 `0–2.0×`、色彩饱和度 `0.3×–1.4×` 与主色倾向 `-180°–+180°`、排版风格 `modern / editorial / mono / playful`），拖动实时走 `setLocalPreview`，松手/应用单步原子提交并联动 `designSystem.variables` / `tokens` 且严格保护组件实例结构。
3. **A3 · 多模态生图 / 改图 / 抠图插件化管线**
   - 开放 BYOK 生图供应商插件架构：`openai-image`（OpenAI / GPT-Image）、`bfl-flux`（Flux/BFL）、`volc-doubao`（豆包/火山方舟）、`siliconflow-image`（硅基流动）、`comfyui-local`（本机 ComfyUI，免 Key）、`custom-image`（自定义兼容生图/抠图接口）；
   - 密钥仅存本机 `0600` 文件 `~/.forma/image-providers.json`，严禁进入设计文档与浏览器持久化；
   - 未配置生图插件时，冷启动 `0` 外网请求，保留 44 张内置摄影与图库检索；去背抠图额外支持纯本地无外网前景 Alpha 抠图兜底或外部抠图端点，并在 UI 清晰标识；
   - 选中画布图框/矩形在右栏「图像填充」与上下文操作可直接发起 AI 生图、换背景、去背抠图，全部通过 `putImage` + `update` 原子写入并支持 `⌘Z` 单步撤销。

### Wave B · 拉大不可替代护城河
4. **B1 · Prompt-to-Interactive-App（生成即活原型）**
   - 扩展 HTML-to-Forma 与 Blueprint 协议，支持声明式交互与状态变量属性（`data-forma-flow`、`data-forma-nav`、`data-forma-overlay`、`data-forma-action`、`data-forma-bind`、`data-forma-var`、`data-forma-condition`、`data-forma-scroll`、`data-forma-transition`）；
   - 跨画板自动解析 `refId` 与合成 `designSystem.variables`、校验 0 断链（`prototypeIssues`），并确保生成后直接进入 `PrototypePlayer` 可点击演示、状态变量可切换，且 100% 同步到 React 导出工程。
5. **B2 · Code-to-Forma 双向代码同步（开源 Code Connect）**
   - 扩展 `LibraryComponent` 可选 `codeConnect` 契约（向后兼容）；
   - 实现零外部编译依赖的纯 TypeScript React / TSX / CSS / Tailwind / Storybook 静态分析器，自动提取组件名、导出符号、Props 联合类型变体、Story 变体预设与设计 Token，生成可安装可发布的 Forma 原生 `ComponentLibrary` + `aiGuide` 说明书，并支持保留自定义备注的增量刷新；
   - 支持本地仓库路径安全扫描（严格路径规范化与敏感系统目录拦截）及浏览器目录文件直传，并在组件库管理中心、DevMode 与 React 导出中展示与保留 `Code Connect` 映射。
6. **B3 · 截图 / 手绘草图 → 目标组件库逆向重构 + 画布 Pin 局部批改**
   - 对标 Lovart Touch Edit：画布工具栏与快捷键提供「画布图钉批改（Touch Edit）」模式，支持在任意画板位置钉 1–5 个 numbered Pin 或拖拽自由圈选/框选局部区域，点击即在锚定气泡中针对命中图层及后代发起定向批改（支持可选局部截图裁切注入，严格遵守组件实例保护）；
   - 支持在 AI 面板「截图/草图重构」及画布已有位图图层右键菜单发起「逆向重构为目标组件库原生画板」，读取目标组件库 `LibraryManifest`（Page/Block/Component 层级、变体与 Token），要求具备视觉能力的模型输出 100% 可编辑原生图层与受保护 `Instance`（未配置视觉模型时诚实提示，不伪造结果）。

---

## 三、明确非目标 / 边界

1. **不做云端托管 SaaS 计费与多人 CRDT 实时协作**：保持 Forma 本地优先与 BYOK 零抽成架构，凭据不出本机（`0600` 文件）。
2. **不做重型桌面端本地生图模型权重下载**：本地 ComfyUI 仅作为可选本机回环接口插件接入；未启动本地服务且未配云端 Key 时绝不静默发请求。
3. **不在运行时引入重量级第三方 AST 编译器（如 Babel / `typescript` 整包进浏览器/打包体积）**：`Code-to-Forma` 扫描器采用零运行时依赖的轻量化精确 TSX/CSS/Tailwind 解析引擎，同时兼顾 Electron 打包体积与浏览器可用性。
4. **Stage 3 跨文件个人品味自学习与外部 MCP Client（连飞书/Notion）**：留待后续 Wave C 推进，不列入本轮范围。

---

## 四、验收标准（DoD）

1. **架构与代码洁净门禁**：
   - `npm run format:check` 通过；
   - `npm run lint:arch` 通过（`0` 违规，`as any <= 1`，新增 CSS 全入 `@layer panels` 且 `0` 新增 `!important`）；
   - `npm run build`、`npm run desktop:service`、`npm run desktop:agent` 全过。
2. **务实独立 Code Review**：
   - 经独立只读 Codex CLI 复审并由主控裁决闭环（修复全部真实 Bug / 安全 / 数据完整性 / 架构违规 / 撤销导出缺陷；理论极端构造按事实驳回并留档理由），1–2 轮务实收口。
3. **全链路实测**：
   - 全仓单测 0 失败（覆盖流式分块与分级路由、BYOK 生图/抠图、Style Sliders & `DESIGN.md` & 3 方案探索、活原型编译与变量交互、Code-to-Forma 扫描与增量合并、画布 Pin 命中与草图重构）；
   - 真实 Chromium 浏览器 E2E 覆盖现有核心用例及 Wave A + Wave B 新增全流程（含冷启动无密钥 0 次 `/api/agent/*` 请求、模拟 SSE 流式分块渐进预览、3 方案采纳、风格滑块单步撤销、生图/抠图模拟管线、活原型交互、Code-to-Forma 扫描入库、Pin 局部批改）；
   - `npm run test:exports` 独立目录安装、类型检查、构建并运行界面导出 React 工程（验证活原型状态与样式滑块 Token 一致性）；
   - 采集深浅双主题 2× Retina 实拍截图逐张人工复核；
   - 按 `npm run release:assess` / `release:run` 完成版本升级（`0.22.0`）与 macOS 桌面端 DMG 只读挂载实机验收。

# TASKS：Forma Design Agent v2 实施任务书与并行分工

> **课题**：`2026-12-02-design-agent-delivery-v2`（目标版本 `v0.24.0`）  
> **调度模式**：Antigravity 统筹架构/联调/验收 + 多路 Codex CLI 零冲突并行实施 + 独立只读 Codex CLI 务实复审

---

## Wave 0：立项与依赖准备

- [x] 安装 Vercel AI SDK 依赖（`ai@^7.0.187`、`@ai-sdk/openai-compatible`、`@ai-sdk/anthropic`、`@ai-sdk/google`）
- [x] 创建课题三件套 `PRD.md`、`ENGINEERING.md`、`TASKS.md` 并登记 `docs/initiatives/README.md`

---

## Wave 1：4 路零文件冲突 Codex CLI 并行实施

### Track 1：零孤儿折行全链路修复 + L1 确定性硬检
- **独占文件**：`src/domain/document.ts`、`src/editor/html-forma-sandbox.ts`、`src/agent/html-to-forma.ts`、`src/compiler/react.ts`、`src/agent/qa/deterministic-qa.ts`、`tests/typography-and-l1-qa.test.ts`
- [x] 对齐沙盒基准字体栈与 `font-synthesis: none`，补充 `.whitespace-nowrap` / `.truncate` / `.line-clamp-*`
- [x] 修复 `html-to-forma.ts`：`textHug` 优先于 `absolute`/`free` 返回、阻止 `fill` 覆写单行 `hug`、按钮真实 `insets` + `textHug`、定宽单行 `+2px`/`Math.ceil` 缓冲
- [x] `NodeStyle.textWrap?: "wrap" | "nowrap"` 与 `compiler/react.ts` 按钮内边距及 `whiteSpace: "nowrap"` 全链路一致
- [x] 实现 `src/agent/qa/deterministic-qa.ts`（L1 空板/折行/溢出/重叠/重图/对比度/断链硬检）
- [x] 补齐 `tests/typography-and-l1-qa.test.ts` 并通过 `npx tsx --test`（16/16 + Chrome 158 61%/65% 实测 + 306/306 回归）

### Track 2：Vercel AI SDK 内置 Harness + 多页完工门禁 + L2 独立 Critic
- **独占文件**：`src/agent/harness/types.ts`、`src/agent/harness/ai-sdk-model.ts`、`src/agent/harness/design-plan.ts`、`src/agent/harness/loop-guard.ts`、`src/agent/harness/agent-loop.ts`、`src/agent/harness/canvas-tools.ts`、`src/agent/harness/index.ts`、`src/agent/qa/visual-critic.ts`、`tests/harness-v2-plan-critic.test.ts`
- [x] 实现 `ai-sdk-model.ts`（多协议构建 + DeepSeek DSML 恢复中间件 + 思考流透传）
- [x] 实现 `design-plan.ts`（`DesignTaskPlan`、动态按屏预算、屏间历史压缩、空板拦截 Completion Gate）
- [x] 实现 `visual-critic.ts`（独立只读 VLM 设计总监 5 维评分 + 定向返工，单板上限 2 轮）
- [x] 改造 `agent-loop.ts`、`canvas-tools.ts`、`index.ts` 接入 AI SDK 运行时、L1+L2 质检与可插拔资产/联网回调
- [x] 补齐 `tests/harness-v2-plan-critic.test.ts` 并通过（16/16 + 40/40 原 Harness 回归）

### Track 3：OpenDesign 范式本机 CLI 托管与增量 `/mcp/harness`
- **独占文件**：`server/mcp-harness-tools.ts`、`server/managed-harness.ts`、`server/mcp-http.ts`、`tests/managed-harness.test.ts`
- [x] 实现 `server/mcp-harness-tools.ts`（会话级隔离的增量画布 + 资产 + 质检 MCP Server，保持 `/mcp` 11 工具 0 变更）
- [x] 实现 `server/managed-harness.ts`（`claude` / `codex` / `opencode` / `dsh` 自动探测、零泄露临时配置、NDJSON 流桥接至 `HarnessStreamEvent`、Abort 清理）
- [x] 在 `server/mcp-http.ts` 导出受管 `/mcp/harness` 路由处理工厂
- [x] 补齐 `tests/managed-harness.test.ts` 并通过（22/22 + 11/11 公共 `/mcp` 回归 + 真实 Codex/OpenCode 连通）

### Track 4：四层视觉资产路由 + 新生图/SVG 协议 + 同厂商 Key 复用 + 可控联网搜索
- **独占文件**：`src/agent/image-providers.ts`、`src/agent/iconify-client.ts`、`src/agent/color-svg-templates.ts`、`src/agent/asset-router.ts`、`src/agent/media-assets.ts`、`server/image-config-store.ts`、`server/image-pipeline.ts`、`server/search-providers.ts`、`tests/asset-router-and-search.test.ts`
- [x] 扩展 `image-providers.ts` 与 `image-pipeline.ts`：新增 `gemini-image`（Nano Banana）、`dashscope-wanx`（通义万相）、`recraft-vector`（原生 SVG）及同厂商对话 Key 自动复用
- [x] 实现 `iconify-client.ts`（白名单 + 缓存 + SVG 清洗 + Lucide 降级）与 `color-svg-templates.ts`（多色矢量徽章/金刚区模板）
- [x] 实现 `asset-router.ts` 四层路由 + 升级 `media-assets.ts` 相关性门槛（`>= 0.45`，废除无关咖啡/面包兜底）
- [x] 实现 `server/search-providers.ts`（`0600` 存储 + SSRF 防护的 Tavily / Brave / Exa，默认关闭零冷启动联网）
- [x] 补齐 `tests/asset-router-and-search.test.ts` 并通过（20/20 + 17/17 图库回归 + Chrome 158 16 种多色矢量验证）

---

## Wave 2：联调、Track 5 UI 与门禁验收

- [x] **Track 5（服务端联调 + 编辑器 UI）**：`server/agent-http.ts`、`src/editor/agent-client.ts`、`src/editor/agent/DesignPlanBar.tsx`、`src/editor/agent/AgentTimeline.tsx`、`src/editor/agent/useAgentSession.ts`、`src/editor/AgentPanel.tsx`、`src/editor/ModelConfigModal.tsx`、`src/editor/agent-harness.css`
- [x] 全量本地门禁：`npm test`、`npm run lint:arch`、`npm run format:check`、`npm run build`、`npm run desktop:agent`
  - [Track 5 的浏览器、桌面协议、构建与兼容性实测](../../evidence/2026-12-02/agent-wave2-integration/REPORT.md)。真实浏览器沙盒执行 CLI 工具调用，双屏一次撤销，包含模拟视觉评审和搜索返回。课题级真实三屏设计评审另行记录。
- [x] 独立评审列出的 12 项 P0/P1 缺陷修复并回归，见下方验收记录。
- [x] 浏览器全量 E2E（65/65 通过）+ `npm run test:exports`（41/41 导出工程通过）+ 真实本机 Codex CLI 0.171.0 淘宝年货节 3 屏流（`3/3` 完工、`0` 孤儿折行、L1+截屏自主返工至 `P0:0/P1:0`、活原型连通、`189→1→189` 单步撤销、导出 ZIP 独立构建 471ms 通过）2× Retina 截图验收（[三屏实机报告](../../evidence/2026-12-02/live-3screen-acceptance/REPORT.md)）
- [x] 沉淀规格与验收记录（`docs/specs/`、`EDITOR-ACCEPTANCE.md`、`HANDOFF.md`、`CHANGELOG.md`、`release-notes.ts`）
- [x] 打包 `v0.24.0` macOS DMG + 只读挂载实机验签 + GitHub Release 发布（`deliver-github.py --publish`）

---

## 决策日志（ADR）

- **ADR-1（2026-12-02）**：内置引擎采用已安装的 **Vercel AI SDK (`ai@^7`)** 替换手写循环，原生兼容 Forma 既有 `zod@^4`，同时并轨采用 **OpenDesign 范式本机 CLI 托管**，兼顾开箱即用与强订阅用户上限。
- **ADR-2（2026-12-02）**：对外公开 `/mcp` 11 工具公共契约 100% 冻结不动，本机 CLI 受管直落工具隔离在 `/mcp/harness` 并使用每轮一次性 Bearer Token，兼顾向后兼容与最小权限。
- **ADR-3（2026-12-02）**：图库相关性阈值低于 `0.45` 坚决禁止落入无关咖啡/面包兜底，改为升级 AIGC 生图或返回带 `placeholder` 标记供质检捕获。
- **ADR-4（2026-12-02）**：实机联调 Codex CLI 0.171.0 捕获 MCP 工具默认被 `approval_policy=never` 阻断与逐个查图标耗时过长问题，通过 `-s read-only` + `-c mcp_servers.forma.default_tools_approval_mode="approve"` + `-c model_reasoning_effort="medium"` + `resolve_icon(items)` 批量解析与 10 分钟多页超时彻底打通真机 3 屏交付。

### 独立评审修复验收（2026-12-02）
- [x] 受管 CLI 权限、环境和标准输入；开发代理同源路由；视觉评审仅使用当前配置；异常上游状态。
- [x] CLI 完工提示、截图与三方案交付；素材四路批处理及整轮去重；兼容网关 JSON、Anthropic 自定义路径及空输出。
- [x] 全宽 CTA、按钮内边距、有效内容覆盖和跨屏原型检查。
- [x] 每项定向回归及 format、format:check、lint:arch、build、desktop:agent、test 门禁。

macOS arm64 工作区实测通过，全部命令、测试计数和浏览器范围见[验收总账](../../EDITOR-ACCEPTANCE.md#2026-12-02--design-agent-v2-独立评审修复)。整仓发版评估建议 0.24.0 并同步打包，发布步骤归入上方尚未完成的三屏里程碑。

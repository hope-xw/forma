# PRD：Forma Design Agent v2 — 交付级多页设计代理与开源双轨 Harness 升级

- **最近更新日期**：2026-12-02
- **状态**：已实施并验收（v0.24.0）
- **关联源码**：`src/agent/harness/`、`src/agent/qa/`、`src/agent/asset-router.ts`、`src/agent/html-to-forma.ts`、`src/compiler/react.ts`、`server/managed-harness.ts`、`server/mcp-harness-tools.ts`、`server/search-providers.ts`、`src/editor/AgentPanel.tsx`

---

## 1. 背景与实测问题证据

`v0.23.0` 完成了内置 AI 向 Direct-to-Canvas 渐进式生成、单步 `⌘Z`、透明时间线与多轮会话的升级。但在真实桌面端（`deepseek-flash`）执行中文电商「淘宝年货节」单页及 3 页流程时，实机验收暴露了 5 类决定能否交付商用设计稿的关键缺陷：

1. **空间充足却出现大量单字孤儿折行**：如 `888元红\n包`、`年货礼\n盒`、`春节包\n邮`、`食品生\n鲜`、`坚果零\n食`、`立减\n140`。经逐行代码排查，由 5 个叠加原因导致（沙盒缺 `Inter/PingFang SC` 与 `font-synthesis: none`、`sizing()` 将单行 `hug` 覆写回 `fill`、`absolute`/`free` 跳过 `hug`、`button` 硬编码 `padding: 8` 挤爆紧凑胶囊、丢弃 `white-space: nowrap` 且定宽零亚像素余量）。
2. **多页任务只做完 1 页就提前停止**：规划了 3 块画板（`年货节主会场`、`年货商品详情`、`支付成功`），但因硬编码 `maxSteps = 16`、第 14 步提前注入软收尾消息、且无空画板完工门禁，后 2 页全部留白。
3. **图文错配与视觉资产模型缺口**：中文电商商品（车厘子、稻香村糕点、抹茶千层）因图库低命中兜底而配成西餐咖啡与牛角包；彩绘金刚区图标仅有单色 Lucide 细线；缺少 Gemini Nano Banana（`gemini-2.5-flash-image`）、通义万相（`wan2.7-image`）与 Recraft 原生 SVG 模型，且未自动复用同厂商对话 API Key。
4. **缺少可控联网参考**：面对特定品牌、节日营销机制与真实商品信息时无法联网检索参考。
5. **缺少强制设计质检闭环且底层 Harness 手写过重**：生成结束无强制排版硬检与独立 VLM Critic 审稿返工；手写多协议循环维护重且未复用成熟开源方案与本机强力 CLI 代理（OpenDesign 范式）。

---

## 2. 产品目标

1. **开源双轨 Harness 架构**：
   - **Track A（内置默认轨）**：将内置 Agent 循环与多协议调用迁移至成熟开源 **Vercel AI SDK（`ai@^7` + `@ai-sdk/openai-compatible` / `@ai-sdk/anthropic` / `@ai-sdk/google`）**，保留 DeepSeek DSML 兼容中间件、动态 Skill 注入与跨屏上下文压缩。
   - **Track B（OpenDesign 范式本机 CLI 托管轨）**：扩展本机 CLI 能力支持自动探测并托管 **Claude Code / Codex CLI / OpenCode / DeepSeek `dsh`**，通过会话级回环 `/mcp/harness` 直接实时绘制多页画布并流式回传时间线与单步 `⌘Z`。
2. **零单字孤儿折行**：全链路修复沙盒、编译、画布与 React 导出中的字体测量、按钮内边距、`hug` 保持、`textWrap: "nowrap"` 与亚像素缓冲。
3. **多页 100% 完工保证**：引入显式 `DesignTaskPlan`、动态按屏步数预算、屏间上下文自动瘦身，以及拦截空白/未过检画板的硬性 Completion Gate。
4. **四层视觉资产路由 + 默认关闭的可控联网搜索**：
   - Tier 1 UI 图标：**Iconify API**（20w+）+ 离线 369 Lucide 回退；
   - Tier 2 彩色专题图标/插画：**Recraft 原生 SVG** + 高精多色矢量模板回退；
   - Tier 3 主视觉/商品图：补齐 **Gemini Nano Banana / 通义万相 / 豆包 Seedream / Flux / GPT-Image** + **同厂商对话 Key 自动复用**；
   - Tier 4 通用图库：引入严格相关性阈值（`< 0.45` 拦截，彻底废除无关咖啡/面包盲兜底）；
   - 联网参考：默认关闭（0 冷启动联网），支持开关 + BYOK（Tavily / Brave / Exa）或本机 CLI 原生联网。
5. **两级强制质检与自动返工闭环**：
   - **L1 程序硬检（0ms 必跑）**：空板、单字孤儿折行、溢出裁切、元素重叠、重复配图、破损占位、对比度与断链；P0 拒绝 `finish_artboard`。
   - **L2 独立设计总监 VLM Critic（最多局部返工 2 轮）**：隔离上下文审图评分（5 维度 1–10 分），输出定向区块级/换图级修复指令。

---

## 3. 明确不做 / 本期非目标

- 不引入需要云端账号登录或托管计费的中转服务（全部模型、生图、联网 Key 均由用户 BYOK 或本机 CLI 托管，本机 `0600` 隔离）。
- 不改动对外公开的 `/mcp` 11 工具公共契约（受管增量画布工具挂载于独立会话隔离路径 `/mcp/harness`）。
- 不做无限轮次质检返工（单画板 L2 Critic 严格上限 2 轮，防耗时与费用失控）。
- 不在无联网开关授权时主动发起任何外部搜索请求。

---

## 4. 验收标准（DoD）

| 验收项 | 量化门槛 |
| --- | --- |
| 文本排版零孤儿折行 | 复现「淘宝年货节」卡片/紧凑胶囊/图上叠字在 `50%/61%/65%/100%` 缩放下 **0 处意外单字折行**，React 导出与画布一致 |
| 多页完工率 | 3 屏流任务通过 Completion Gate 保障 **3/3 画板全部填充完整 + 原型连线有效**，空板禁止结案 |
| 资产路由与相关性 | 低相关性中文电商检索不再返回咖啡/面包；Iconify/Recraft/Gemini/万相协议与同厂商 Key 复用测试全绿；离线 Lucide/多色矢量降级可用 |
| 质检返工闭环 | L1 硬检在空板/折行/溢出/重图下 100% 拦截；L2 Critic 检出 P0 后触发局部 `replace_section` 并在 2 轮上限收口 |
| 开源双轨 Harness | Track A 由 Vercel AI SDK 驱动且通过 `desktop:agent` esbuild 打包；Track B 本机探测到 `codex`/`opencode` 并验证受管 MCP 事件流与单步 `⌘Z` |
| 工程与发布门禁 | `npm test`、`npm run lint:arch`（0 违规）、`npm run format:check`、`npm run build`、全量 Chromium E2E、`npm run test:exports`、macOS 只读挂载 DMG 验签与 GitHub `v0.24.0` 发布全绿 |

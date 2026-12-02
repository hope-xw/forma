# ENGINEERING：Forma Design Agent v2 技术架构与接口契约

- **最近更新日期**：2026-12-02
- **状态**：已实施并验收（v0.24.0）
- **关联文档**：[PRD.md](PRD.md) · [TASKS.md](TASKS.md) · [ARCHITECTURE.md](../../ARCHITECTURE.md)

---

## 1. 分层架构与开源边界

- **开源依赖层（已安装）**：`ai@^7.0.187`、`@ai-sdk/openai-compatible@^3.0.98`、`@ai-sdk/anthropic@^4.0.113`、`@ai-sdk/google@^4.0.130`、`@modelcontextprotocol/server@^2.4.0`、`zod@^4.0.0`。
- **Forma 核心领域层（自主掌控）**：文档 Schema、HTML→原生图层编译沙盒、四层视觉资产路由、L1/L2 设计质检、Direct-to-Canvas Bridge 与 TurnCheckpoint 单步撤销。
- **架构边界守恒**：`src/domain` 不反向导入 `agent/editor/server/compiler`；全仓 `as any <= 1`、`CSS !important <= 25`、`npm run lint:arch` 0 违规。

---

## 2. 模块设计与接口契约

### 2.1 排版零孤儿折行全链路修复

1. **`src/domain/document.ts`**：`NodeStyle` 与 `nodeStyleSchema` 新增可选 `textWrap?: "wrap" | "nowrap"`（缺省 `"wrap"`，兼容旧文件）。
2. **`src/editor/html-forma-sandbox.ts`**：
   - 将基准样式对齐主画布：`body { font: 16px/1.5 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; font-synthesis: none; color: #111827; }`。
   - 增加实用类：`.whitespace-nowrap`、`.truncate`、`.line-clamp-1`、`.line-clamp-2`、`.line-clamp-3`。
3. **`src/agent/html-to-forma.ts`**：
   - `typography(cs)` 识别 `cs.whiteSpace === "nowrap"` → `textWrap: "nowrap"`。
   - `sizing(node, parent, cs, textHug)`：
     - 若 `textHug || node.style.textWrap === "nowrap"`，优先写入 `s.widthMode = "hug"`（不再被 `if (s.absolutePosition) return` 或 `if (p.layout === "free") return` 阻断）。
     - 若已设 `textHug`，阻止 `Math.abs(s.width - innerWidth) < 0.65` 将其覆写为 `"fill"`（仅当 `flexGrow > 0` 时才允许 `"fill"`）。
   - `visit()` 对 `type === "button"` 同样执行 `textBounds` 测量：单行无固定宽度约束的胶囊按钮启用 `textHug`，并真实写入测得的 `insets`（而非丢失 padding）。
   - 定宽单行文本（`range?.lines === 1 && node.style.widthMode === "fixed"`）宽度取 `Math.ceil(measured.width) + 2`（不超过父容器可用宽度），消除缩放亚像素取整折行。
4. **`src/compiler/react.ts`**：
   - 按钮内边距：`node.type === "button"` 优先采用 `s.insets` / `s.padding !== undefined ? s.padding : 8`（仅未设置时回退 8px）。
   - 折行规则：当 `s.textWrap === "nowrap"` 或（`(node.type === "text" || node.type === "button") && s.widthMode === "hug" && !node.text?.includes("\n")`）时输出 `whiteSpace: "nowrap"`，否则维持 `whiteSpace: "pre-wrap"`。

### 2.2 Track A：Vercel AI SDK 内置 Harness + 多页完工门禁 + L2 Critic

- **`src/agent/harness/ai-sdk-model.ts`**：
  - `createAiSdkLanguageModel(config, fetchImpl)` 按协议构造 `createOpenAICompatible` / `createAnthropic` / `createGoogleGenerativeAI` 语言模型。
  - `createDsmlRecoveryMiddleware()` 通过 `wrapLanguageModel` 在 OpenAI-Compatible 流式与非流式输出中拦截泄漏的 `<｜DSML｜invoke>` 标记并恢复为标准 `tool-call` 块，避免 DeepSeek 非标输出卡死。
- **`src/agent/harness/design-plan.ts`**：
  - `DesignTaskPlan`：`screens: DesignPlanScreen[]`（`key`, `title`, `width`, `height`, `role`, `status: "pending" | "in_progress" | "qa_failed" | "done"`, `artboardId?`, `qaScore?`, `repairRounds`）、`flows: { from, to, trigger }[]`。
  - `computeDynamicStepBudget(plan, hasSelection, explorationCount)`：有选区 `10`；多屏计划 `Math.min(56, 10 + 12 * plan.screens.length)`；默认单屏 `22`。
  - `evaluateCompletionGate(state)`：若存在空画板（子图层 `=== 0`）或计划中仍有 `pending / in_progress / qa_failed` 屏，返回 `{ allowStop: false, reason, reminderMessage }`。
  - `compactCompletedArtboardHistory(messages, artboardId, summary)`：画板完成后把历史中该画板的大段 HTML 工具调用参数替换为紧凑摘要。
- **`src/agent/qa/deterministic-qa.ts`（L1 确定性硬检）**：
  - `runDeterministicArtboardQa(doc, artboardId, context)` 检查：
    1. 空画板/过空（`P0`）；
    2. 文本孤儿折行与裁切风险（估算字宽/定宽无余量/高度不足导致溢出，`P0`）；
    3. 卡片底部裁剪与兄弟节点实质重叠（IoU > 0.15 且非叠层背景，`P0`）；
    4. 同一 `assetId` 单屏重复使用 >= 3 次或未解析 `placeholder`（`P0/P1`）；
    5. WCAG 对比度（`P1`）与无效原型目标节点（`P0`）。
- **`src/agent/qa/visual-critic.ts`（L2 独立 VLM Critic）**：
  - `runVisualDesignCritic({ model, screenshotDataUrl, artboardName, userPrompt, expectedCopy, l1Report, signal })`：发起独立只读 `generateText` 调用（无生成上下文防自吹），返回结构化 `VisualCriticReport`（5 维 1–10 评分、总分 `overallScore`、`pass`、`p0Defects[]`）。
  - 单画板返工上限 `MAX_CRITIC_REPAIR_ROUNDS = 2`。

### 2.3 Track B：OpenDesign 范式本机 CLI 托管与增量 MCP

- **`server/mcp-harness-tools.ts`**：
  - 提供 `createHarnessMcpServer(executor, options)`，把当前活跃运行会话的增量直落工具（`set_design_plan`, `create_artboard`, `append_html_section`, `mutate_nodes`, `set_design_tokens`, `wire_prototype`, `inspect_layout`, `capture_screenshot`, `finish_artboard`, `resolve_icon`, `resolve_visual_asset`, `web_search`）封装为独立 MCP Server。
  - 挂载在独立路径 `/mcp/harness`（仅本机回环 + 每轮随机 32 字节一次性 Bearer Token，运行结束立即销毁会话）。**对外 `/mcp` 11 工具完全不受影响。**
- **`server/managed-harness.ts`**：
  - `detectManagedClis()` 探测本机可用 CLI（`claude`, `codex`, `opencode`, `dsh`）与版本。
  - `runManagedCliHarness(options)`：
    1. 向 `harnessMcpRegistry` 注册本轮临时会话（绑定当前 `CanvasToolExecutor` 与 `ClientBridgeDispatcher`）；
    2. 按 CLI 类型写入临时 MCP 配置（`codex` 通过 `-c mcp_servers.forma.url=...` + `bearer_token_env_var=FORMA_HARNESS_TOKEN` 环境变量传令牌，不把明文令牌放进命令行参数；`claude` 写入 `0600` 临时 `--mcp-config` JSON；`opencode` 写入 `0600` 临时配置）；
    3. `spawn` 子进程，实时解析 NDJSON 事件流映射为标准 `HarnessStreamEvent`（`thought_delta`, `tool_start`, `tool_result`, `text_delta`）；
    4. `CanvasToolExecutor` 在每次 MCP 工具调用时直接推送 `canvas_op` / `working_state` / `plan_updated` / `qa_result` 给编辑器，保持与 Track A 100% 相同的实时画布渲染与单步 `⌘Z` 体验；
    5. 结束或 Abort 时强制 SIGTERM/SIGKILL 清理子进程、注销临时令牌并删除临时配置目录。

### 2.4 四层视觉资产路由与可控联网搜索

- **新增 Image Providers（`src/agent/image-providers.ts` & `server/image-pipeline.ts`）**：
  - `"gemini-image"`：`https://generativelanguage.googleapis.com/v1beta`，模型 `gemini-2.5-flash-image`、`imagen-3.0-generate-002`，可自动复用 `google` / `gemini` 对话配置 Key。
  - `"dashscope-wanx"`：`https://dashscope.aliyuncs.com/api/v1`，模型 `wan2.7-image-pro`、`wan2.6-t2i`，可自动复用 `qwen` / `dashscope` 对话配置 Key。
  - `"recraft-vector"`：`https://api.recraft.ai/v1`，模型 `recraftv3`（`POST /v1/vectors/generate` 返回安全清洗后的原生 `<svg>`）。
  - 同厂商自动复用策略：当图像配置未显式单独填写 Key 且开启 `autoReuseChatKey`（默认 `true`）时，自动匹配当前已配置且兼容的对话连接 Key（OpenAI / Gemini / 豆包 / 通义 / 硅基流动）。
- **四层资产路由器（`src/agent/asset-router.ts`）**：
  - Tier 1：`src/agent/iconify-client.ts`（白名单 `api.iconify.design`，LRU 缓存，安全清洗 SVG；离线/失败自动降级本地 369 Lucide）。
  - Tier 2：`recraft-vector` → 失败/未配自动降级 `src/agent/color-svg-templates.ts`（高精多色分层矢量图标/徽章模板）。
  - Tier 3：AIGC 生图并发批处理 + `assetId` 去重。
  - Tier 4：`src/agent/media-assets.ts` 新增相关性分数门槛 `MIN_STOCK_RELEVANCE = 0.45`，移除无关咖啡/牛角包盲兜底，低相关性时自动升级 Tier 3 或返回带 `placeholder: true` 标记的主题卡。
- **可控联网搜索（`server/search-providers.ts`）**：
  - 独立配置 `~/.forma/search-providers.json`（`0600` 权限），支持 `tavily`、`brave`、`exa`；默认未开启且冷启动 `0` 请求。
  - 所有出站域名走 `validatePublicHttpsUrl` SSRF 校验（禁止私有网段、回环、元数据地址与重定向绕过）。

---

## 3. 安全与兼容性红线

1. 任何新协议与搜索/生图请求必须遵守 SSRF 校验，绝不将 API Key 写入 `.forma` 文档、日志或 CLI 命令行参数（CLI 令牌仅通过子进程环境变量或 `0600` 临时文件传递并在 `finally` 立即清除）。
2. `esbuild` 打包 `npm run desktop:agent` 必须零报错，确认 `ai` 及 `@ai-sdk/*` 纯 ESM 正常打入 `out-electron/agent-service.mjs`。
3. 所有旧版单测（1,696+ 项）与现有 `/mcp` 11 工具测试保持 100% 通过。

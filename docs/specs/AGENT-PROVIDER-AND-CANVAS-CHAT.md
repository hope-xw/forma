# Forma 多模型配置、能力识别与画布对话设计规格

- **最近更新日期**：2026-12-21
- **状态**：已实施并验收（v2.4：Design Agent Harness 实时流式架构、Direct-to-Canvas 单步撤销、透明时间轴与施工 HUD、多会话持久化与自动压缩；单测 + HTTP/Bridge 集成测试 + 生产构建 + 真实浏览器端到端验收）
- **关联源码**：
  - Design Agent Harness：[src/agent/harness/](../../src/agent/harness/index.ts)、[agent-bridge.ts](../../server/agent-bridge.ts)、[agent-turn-history.ts](../../src/application/agent-turn-history.ts)、[agent-session-store.ts](../../src/infrastructure/agent-session-store.ts)
  - 后端供应商与能力真相源：[provider-registry.ts](../../src/agent/provider-registry.ts)、[model-catalog.ts](../../src/agent/model-catalog.ts)、[capabilities.ts](../../src/agent/capabilities.ts)、[adapters.ts](../../src/agent/adapters.ts)
  - 工具调用与蓝图引擎：[forma-tools.ts](../../src/agent/forma-tools.ts)、[context-builder.ts](../../src/agent/context-builder.ts)、[blueprint-compiler.ts](../../src/agent/blueprint-compiler.ts)、[design-engine.ts](../../src/agent/design-engine.ts)
  - 第三方技能与本地安全存储：[skills.ts](../../src/agent/skills.ts)、[skill-registry.ts](../../server/skill-registry.ts)、[agent-config-store.ts](../../server/agent-config-store.ts)、[agent-http.ts](../../server/agent-http.ts)、[agent-service.ts](../../server/agent-service.ts)
  - 编辑器界面：[ModelConfigModal.tsx](../../src/editor/ModelConfigModal.tsx)（`08.03`）、[SkillsModal.tsx](../../src/editor/SkillsModal.tsx)、[IntegrationsModal.tsx](../../src/editor/IntegrationsModal.tsx)、[CanvasAgentBar.tsx](../../src/editor/CanvasAgentBar.tsx)（`08.04`）、[AgentPanel.tsx](../../src/editor/AgentPanel.tsx)（`08.01`–`08.02`）及子模块 [src/editor/agent/](../../src/editor/agent/agent-copy.ts)、[agent-client.ts](../../src/infrastructure/agent-client.ts)
- **相关规格**：[Forma Agent 原生工具调用与第三方 Skill 生态规格](AGENT-TOOLS-AND-SKILLS.md) · [Agent 事务协议](../AGENT-PROTOCOL.md)
- **验收脚本**：[tests/agent-providers.test.ts](../../tests/agent-providers.test.ts)、[tests/agent-blueprint.test.ts](../../tests/agent-blueprint.test.ts)、[tests/agent-tools.test.ts](../../tests/agent-tools.test.ts)、[tests/agent-skills.test.ts](../../tests/agent-skills.test.ts)、[scripts/check-agent-canvas-chat.browser.js](../../scripts/check-agent-canvas-chat.browser.js)

## 0.35.0 画布助手的文件边界

[画布助手](../../src/editor/useCanvasAgentBar.ts)仅监听当前文件的[选区位置](../../src/editor/selection-anchor.ts)。文件切换、重开和卸载均释放订阅。画布在选区、窗口高度或稳定缩放改变后更新位置。助手高度随输入和进度变化后独立重测。优先在选区下方留出助手高度加 8 px，底部另保留 72 px。上方另保留 44 px。下方不足、上方充足时停靠顶部。两侧均不足时，选区高度达到画布一半则停靠底部保留标题入口，其他情况取剩余空间较大一侧。接近全屏的选区仍可能与助手部分重叠。

[规划完成回调](../../src/editor/agent/useCanvasScopeReady.ts)仅在发起请求的文件、文档与活动画布对话仍然有效时打开完整对话。验收使用 `agent-selection`、`agent-canvas-chat` 和 `scripts/check-view-isolation.mjs`，核对小选区避让、大画板顶部文本可双击、切换文件后的迟到通知和卸载清理。使用模拟响应的结果只覆盖客户端交互。

## 托管 Codex CLI 与多页绘制（2026-12-12）

选择托管 CLI 后，面板和快捷栏都可以在未配网关时发送纯文字。选择「本机 Codex」仍走单独的提案与采纳流程。托管 Codex 在本机 CLI 支持 stdio 时读取公开正文，工具按实际到达方式更新。若继承的第一方 GPT 型号在完整账户模型列表中缺失、账户明确给出可用默认项，发出本轮需求前切到该默认项并在时间线提示。显式型号与其他供应商不改，不修改本机配置。列表报错、无默认或未取完时保留原型号。已派发的轮次不因模型错误自动重发。

开启多 Agent 时，托管 Codex 的子页走独立临时只读 Codex 默认会话，禁用 shell、插件、应用、搜索与多代理工具，不附带编辑器令牌。额度由 CLI 账户决定。主会话与子会话的型号或推理档位可能不同。无附件的单方案多页条件见[分工规则](AGENT-DESIGN-DELIVERY.md)。

**0.25.0 生效的多页行为**见[多页设计任务的执行与交付](AGENT-DESIGN-DELIVERY.md)。下文早期版本中的步数终止与连接描述仅用于历史对照。

---

## 受管 CLI 与视觉评审（2026-12-02 工作区）

- 每轮 CLI 从标准输入接收对话。Claude 使用 `dontAsk`、本轮的 Forma MCP 配置和工具白名单。原生网页工具需要本轮开启联网参考。运行及版本探测使用同一环境变量白名单。
- 内置视觉评审只使用当前对话配置的模型和服务地址。所选模型支持视觉，或设计师显式指定该服务上的评审模型时，才可发送评审截图。受管 CLI 可通过自己的 MCP 会话显式调用 `capture_screenshot`。Claude、Codex 和 OpenCode 收到 JSON 元数据及 PNG 图像。
- Vite 在代理聊天及私有 MCP 前要求 `GET /api/agent/providers` 返回 HTTP 200 且 `providers` 为数组。已在内置服务注册的 MCP 和画布回传凭据固定交给该服务，直至该轮结束。
- CLI 正常退出后仍检查空画板、待质检屏幕和计划流程。有缺项时，返回 `stoppedReason: "step_budget"`，时间轴、回复和摘要列出待完成工作。0.25.0 按每条计划连接核对方向、触发及可选来源按钮。未直写画布的三方案通过提案返回编辑器。
- 同一轮素材请求共享已用资源 ID，每批最多同时处理 4 个槽位。L1 使用裁剪后可见内容的矩形并集衡量覆盖率。宽高均达到 200px 且已有子层的画板，覆盖不足 20% 时报告 `underfilled_artboard`。

## 本机 Codex 生成流程（0.21.0）

清空选区后，在 AI 输入区选择「本机 Codex」并描述流程。Codex 可返回答复，或生成最多 10 块可编辑画板的一笔提案。第一块是入口。按钮支持跳转、居中打开浮层、关闭浮层、按联网状态提交。带「需要联网」的点击动作在离线时执行备用动作；编辑器预览和导出的 React 共用此判断。示例订单的取消状态在当前原型会话中生效。

采纳后，可从图层面板手改各页，再单选其中一个浮层迭代。当前文件、页面、选区或版本变化会使过期提案失效。生成的按钮和标签引用组件库，配色引用可在检查器中查看的设计变量。[流程编译](../../src/agent/codex-flow.ts) · [真实订单操作](../../scripts/check-codex-order-flow.mjs)

## 本机 Codex 选区改稿（0.20.0）

AI 设计助手和画布快捷输入区共用「设计助手来源」。选「本机 Codex」，单选当前页的图层或容器后输入需求。来源为当前编辑器的会话选项。用户发送后，Forma 调用本机已经登录的 Codex CLI，由该账号访问模型。Forma 的模型服务配置可以留空。0.21.0 起，清空选区可生成新流程；多选时禁用发送。

| 操作 | 允许的结果 |
| --- | --- |
| 改文案或图层名 | 分别写入 `text` 或 `name`。容器按钮可以同时改文字子层和容器的点击动作。 |
| 改点击跳转 | 将 `navigateTo` 映射为原型的单个 `navigate` 动作，支持同文件跨页目标画板，保留悬停、延时事件。已有条件或复合点击动作时提示原因。 |
| 改字号、圆角、间距 | 字号 1–500，圆角 0–10000，自动布局间距 −1000–1000。字段已绑定变量时提示到属性栏处理。 |
| 查看与采纳 | 画布「查看改动」展示图层、字段与前后值。「采纳到画布」产生一笔撤销记录。「丢弃」保留原稿。停止生成、切换选区或文件时，旧提案不能写入新上下文。 |

回环接口 `POST /api/agent/local-codex/chat` 使用内置服务。模型输入为需求、选区树的相关字段和文档内目标画板的 ID 与名称。宿主限制最多 64 条修改，按 revision 校验整笔事务。CLI 缺失、登录或用量错误在当前会话中反馈。验收覆盖真实模型、受控的异步取消以及保存重开后的独立 React 工程。[实现](../../server/local-codex.ts) · [浏览器用例](../../scripts/check-local-codex.browser.js) · [交付记录](../evidence/2026-11-30/local-codex/browser.json)

## 一、设计目标与核心修正（v2 变更原因）

v1 在真实 DeepSeek API Key 接入实测中暴露出两类根本性架构问题，v2 对此进行彻底重构：

1. **交互颠倒与不精准 Key 匹配问题（已废除）**：
   - v1 默认进入「自动识别模式」，将 API Key 输入框置于供应商列表之上，并对通用 `sk-` 前缀同时高亮 5–6 家无关供应商；后台甚至在 `"auto"` 模式下将用户密钥并发发往多个无关第三方厂商 `/models` 端点探测。
   - **安全与体验定论**：业界多数主流模型商（OpenAI、DeepSeek、Kimi、通义千问、硅基流动、MiniMax 及常见兼容代理）共享 `sk-` 前缀，无法通过密钥字符串精准反推供应商；向无关厂商广播用户密钥更存在严重凭证泄露风险。
   - **v2 规范**：遵循业界主流工具（Cursor / Cline / Cherry Studio / OpenCode）共识，采用**「Step 1 先选供应商 → Step 2 填写该供应商 API Key（及自定义地址）→ Step 3 连接探测并查看真实模型与能力 → Step 4 选定模型保存启用」**的显式顺序；彻底移除多供应商并发盲扫与通用 `sk-` 卡片高亮。
2. **上游模型元数据被丢弃 + 硬编码能力表过时问题（已重构）**：
   - v1 的 `parseOpenAIModelsBody()` 仅抽取了 `item.id`，丢弃了上游 `/models` 响应自带的 `context_window`、`max_output_tokens`、`input_modalities`、`architecture`、`supported_parameters` 等真实元数据；随后回落到 2024 年旧硬编码（如所有 `deepseek*` 写死 64K 且未纳入视觉白名单），导致真实 DeepSeek `deepseek-flash`（实际 1M 上下文、384K 输出、原生支持图像输入）被误标为「仅文本 · 上下文 64K」并禁用参考图上传。
   - **v2 规范**：建立**五层优先级模型能力真相源**（用户覆写 > 上游接口实时元数据 > 内置 2026 模型目录 > 保守家族推断 > 运行时自愈降级），在界面明确标注能力来源，并支持已保存连接一键刷新与手动能力覆写。

---

## 二、内置 13 家主流供应商与显式接入协议

### 2.1 供应商预设清单

| ID | 供应商 | 区域线路回退（仅限于用户已选定的同一厂商内） | 底层协议 | 专属高置信度密钥前缀 |
| --- | --- | --- | --- | --- |
| `openai` | OpenAI | `https://api.openai.com/v1` | `openai-chat` | `sk-proj-` / `sk-svcacct-` |
| `anthropic` | Claude / Anthropic | `https://api.anthropic.com/v1` | `anthropic-messages` | `sk-ant-` |
| `gemini` | Google Gemini | `https://generativelanguage.googleapis.com/v1beta` | `gemini-native` | `AIza...` |
| `openrouter` | OpenRouter | `https://openrouter.ai/api/v1` | `openai-chat` | `sk-or-v1-` |
| `deepseek` | DeepSeek | `https://api.deepseek.com/v1` | `openai-chat` | 无专属（通用 `sk-`） |
| `kimi` | Kimi / 月之暗面 | `.cn/v1` → `.ai/v1` | `openai-chat` | 无专属（通用 `sk-`） |
| `qwen` | 通义千问 / DashScope | 国内兼容端点 → 国际端点 | `openai-chat` | 无专属（通用 `sk-`） |
| `zhipu` | 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `openai-chat` | `32位hex.secret` |
| `minimax` | MiniMax | `api.minimaxi.com/v1` → `api.minimax.io/v1` | `openai-chat` | 无专属 |
| `doubao` | 豆包 / 火山方舟 Ark | `https://ark.cn-beijing.volces.com/api/v3` | `openai-chat` | 无专属（常配合接入点 ID） |
| `siliconflow` | 硅基流动 SiliconFlow | `.cn/v1` → `.com/v1` | `openai-chat` | 无专属（通用 `sk-`） |
| `ollama` | Ollama 本地模型 | `http://127.0.0.1:11434/v1`（回退 `/api/tags` + `/api/show`） | `openai-chat` | 免 Key |
| `custom` | 自定义兼容网关 | 用户填写 Base URL，探测 OpenAI / Anthropic / Gemini 协议 | `auto` | 可选 |

### 2.2 密钥识别安全与交互规则（硬性约束）

1. **先选供应商，后填凭证**：`ModelConfigModal` 顶部主区为「第一步：选择模型供应商」，选中某一供应商卡片后才在其下方展示「第二步：填写 `<供应商>` 连接信息」。默认选中首个或当前未配置时的引导态，**不存在 `"auto"` 盲猜模式**。
2. **禁止多厂商并发盲扫**：`probeProvider()` 必须要求明确的 `providerId`（或显式 `baseUrl`）。当调用方传入无效的 `"auto"` 且未提供 `baseUrl` 时：
   - 仅当 `detectProviderFromKey(apiKey)` 返回 `confidence === "high"`（5 种唯一前缀之一）时，允许向**唯一对应厂商**探测；
   - 对通用 `sk-` 或其他无法唯一确定的密钥，**严禁向多个无关第三方发送请求**，直接返回明确错误提示请先选择模型供应商。
3. **禁止模糊猜测高亮**：`detectProviderFromKey()` 对通用 `sk-`、JWT、UUID 均返回 `{ providerId: null, confidence: "none", candidates: [] }`。界面不得对任何未选中的供应商卡片渲染绿色“推荐/猜测”边框。
4. **高置信度冲突善意提示（非强制跳转）**：若用户已选定供应商 A（非 `custom`），粘贴了 100% 属于供应商 B 的高置信度专属前缀（例如在 DeepSeek 下粘贴 `sk-ant-...`），在输入框下方显示一条非阻塞提示（“该密钥前缀通常属于 Claude / Anthropic”）并附「切换为 Claude」按钮，由用户主动点击决定，绝不静默篡改用户选择。
5. **自定义模型 ID 支持**：在高级选项及探测结果卡片中允许输入自定义模型 ID（解决火山方舟 `ep-xxxx` 接入点、刚上线新模型或关闭 `/models` 接口的企业网关场景）。

---

## 三、五层模型能力解析管道（Capability Resolution Pipeline）

### 3.1 `ModelCapabilities` 契约

```ts
export type CapabilitySource =
  | "user-override"
  | "provider-api"
  | "builtin-catalog"
  | "heuristic";

export interface ModelCapabilityOverrides {
  supportsVision?: boolean;
  supportsTools?: boolean;
  isReasoning?: boolean;
  maxContextTokens?: number;
  maxOutputTokens?: number;
  structuredOutput?: StructuredOutputMode;
}

export interface ModelCapabilities {
  protocol: ProviderProtocol;
  structuredOutput: StructuredOutputMode;
  supportsVision: boolean;
  supportsTools: boolean;
  supportsStreaming: boolean;
  isReasoning: boolean;
  maxContextTokens: number;
  maxOutputTokens: number;
  temperatureMode: "normal" | "fixed_one" | "omit";
  tokenLimitParam: "max_tokens" | "max_completion_tokens";
  capabilitySource?: CapabilitySource;
  visionKnown?: boolean;
  contextKnown?: boolean;
}
```

### 3.2 五层优先级合并规则

1. **Layer 1 · 用户手动覆写（`user-override`）**：用户在「已保存连接」或探测结果面板手动调整的视觉/工具调用/上下文窗口/输出上限开关，优先级最高，刷新模型列表时保留不被覆盖，支持一键清除恢复自动检测。
2. **Layer 2 · 上游接口实时元数据（`provider-api`）**：连接探测时完整解析上游响应字段，绝不丢弃：
   - **DeepSeek / OpenAI 扩展 `/models`**：`name` / `display_name`、`context_window` / `context_length` / `max_context_length` / `max_input_tokens`、`max_output_tokens` / `max_completion_tokens`、`input_modalities`（含 `"image"` → `supportsVision = true`）、`modalities`、`capabilities.vision` / `capabilities.tools` / `capabilities.reasoning`。
   - **OpenRouter `/api/v1/models`**：`name`、`context_length`、`top_provider.max_completion_tokens`、`architecture.input_modalities`、`architecture.modality`（含 `image` → 视觉）、`supported_parameters`（含 `tools` / `reasoning` / `structured_outputs`）。
   - **Google Gemini `/v1beta/models`**：`displayName`、`inputTokenLimit`、`outputTokenLimit`、`supportedGenerationMethods`。
   - **Anthropic `/v1/models`**：`display_name` 及可选 token/capability 字段。
   - **Ollama `/api/tags` + `/api/show`**：对本地模型补充读取 `model_info.*.context_length` 与 `capabilities`（`vision`、`tools`、`thinking`）。
3. **Layer 3 · 内置 2026 模型规格目录（`builtin-catalog`，`src/agent/model-catalog.ts`）**：
   - 当上游 `/models` 仅返回 `id`（如 OpenAI 标准 `/v1/models`）或缺少部分字段时，按规范化模型 ID 精确/前缀查表补全。
   - 示例权威基线（2026）：
     - `deepseek-flash`（DeepSeek-V4.1-Flash）：`maxContextTokens: 1_000_000`, `maxOutputTokens: 65_536`（API 上限 384K，单次设计输出安全上限按需可调）, `supportsVision: true`, `supportsTools: true`, `isReasoning: true`, `temperatureMode: "omit"`
     - `deepseek-v4-pro`：`maxContextTokens: 1_000_000`, `maxOutputTokens: 65_536`, `supportsVision: false`, `supportsTools: true`, `isReasoning: true`, `temperatureMode: "omit"`
     - `deepseek-chat`：`maxContextTokens: 128_000`, `maxOutputTokens: 8_192`, `supportsVision: false`, `supportsTools: true`, `isReasoning: false`
     - `deepseek-reasoner`：`maxContextTokens: 128_000`, `maxOutputTokens: 32_768`, `supportsVision: false`, `supportsTools: true`, `isReasoning: true`, `temperatureMode: "omit"`
     - OpenAI `gpt-5*` / `gpt-4.1*` / `gpt-4o*` / `o3*` / `o4*`、Anthropic `claude-*`（含 4.x/5.x）、Gemini `gemini-2.5/3/4*`、Kimi `kimi-k2.5/k2*`、Qwen `qwen3*/qwen-vl*`、GLM `glm-4.5*/glm-5*`、MiniMax `MiniMax-M1/M2*`、Doubao `doubao-seed*` 全部更新至最新准确规格。
   - 预留 `importModelsDevSnapshot()` 解析器，支持后续离线导入或按需同步 `models.dev` JSON 目录（默认零外联请求）。
4. **Layer 4 · 保守家族启发式推断（`heuristic`）**：仅对目录和接口均未覆盖的未知模型生效，显式标记 `capabilitySource: "heuristic"`、`visionKnown: false`、`contextKnown: false`。界面展示「估算上下文 / 未声明视觉（可手动开启）」而非武断标成「仅文本 · 64K」。
5. **Layer 5 · 运行时自适应降级**：请求期间遇到 HTTP 400 不支持 `tools`、`json_schema`、`json_object` 或特定 `temperature` 参数时，自动按降级链重试一次并保持可用。

### 3.3 旧本地配置自动热升级

- `AgentConfigStore` 读取已有 `~/.forma/agent-profiles.json` 时，对缺少 `capabilitySource` 或仍为旧版启发式快照的已保存模型，若在 `builtin-catalog` 中存在精确条目（如用户已保存的 `deepseek-flash`），在内存中自动合并最新目录能力（保留用户已设覆写），确保用户升级后无需删库重配即可立即恢复 1M 上下文与视觉能力，同时可在 UI 点击「刷新模型」重新从厂商 `/models` 拉取最新实时元数据。

---

## 四、本地安全 REST API 契约（`/api/agent/*`）

Web 开发/预览服务（[vite.config.ts](../../vite.config.ts)）与 Electron 桌面端（[electron/main.mjs](../../electron/main.mjs)）继续共用同一回环 `/api/agent/*` 路由，未配置模型时编辑与导出保持 0 外部请求；密钥仅存于本机 `0600` 配置文件且响应全脱敏。

| 端点 | 方法 | 作用 |
| --- | --- | --- |
| `/api/agent/providers` | `GET` | 返回内置 13 家供应商元数据 |
| `/api/agent/status` | `GET` | 返回 `{ configured, activeProfileId, activeProfile, profiles }`（密钥脱敏，含能力来源与覆写信息） |
| `/api/agent/detect` | `POST` | 针对显式 `providerId`（或自定义 `baseUrl`）连接探测，返回含真实元数据的模型列表与能力画像 |
| `/api/agent/profiles` | `POST` | 保存连接配置到本地 `0600` 文件并设为当前启用（支持 `capabilityOverrides`） |
| `/api/agent/profiles/:id` | `PATCH` / `DELETE` | 切换模型/激活连接、保存 `capabilityOverrides`、更新凭证或删除连接 |
| `/api/agent/profiles/:id/refresh` | `POST` | 重新向该连接对应供应商拉取最新 `/models` 列表与实时元数据，保留用户手动覆写 |
| `/api/agent/skills` | `GET` | 列出已发现的全部本地与第三方 `SKILL.md` 技能、启用状态与扫描源配置 |
| `/api/agent/skills/rescan` | `POST` | 重新扫描本地及已开启的外部标准技能目录 |
| `/api/agent/skills/import` | `POST` | 导入第三方 `SKILL.md`（支持粘贴内容或安全导入本地目录至 `~/.forma/skills/`） |
| `/api/agent/skills/:id` | `PATCH` / `DELETE` | 启停技能、切换扫描外部开放目录或删除已导入技能 |
| `/api/agent/chat` | `POST` | 多轮画布对话与原生 Tool-Calling 设计引擎（支持 SSE 推送 `route` 分级路由、`partial` 增量预览、工具/技能调用进度与结果 `toolTrace`、`activatedSkills`；支持 `designDirection`、`explorationCount`、`routingPreference`、`pinContext`） |
| `/api/agent/image-providers` | `GET` / `POST` | 列出内置 6 类生图预设与已保存生图连接（脱敏），或新增保存至本机 `0600` 文件 `~/.forma/image-providers.json` |
| `/api/agent/image-providers/:id` | `PATCH` / `DELETE` | 切换启用生图连接、更新模型/地址/凭据或删除连接 |
| `/api/agent/image-providers/:id/test` | `POST` | 对已保存生图连接执行安全连通性探测（脱敏错误） |
| `/api/agent/image/generate` | `POST` | 通过启用 BYOK 生图插件生成受控尺寸位图并回传 SHA-256 资产元数据 |
| `/api/agent/image/edit` | `POST` | 执行换背景（`replace_bg`）、变体或去背抠图（`remove_bg`，未配置云端插件时自动降级本机离线前景边缘抠图） |
| `/api/agent/code-connect/scan` | `POST` | 安全扫描本机 React / Tailwind / Storybook 仓库路径或浏览器直传源码文件，输出带 `codeConnect` 与 `aiGuide` 的 `ComponentLibrary` |
| `/api/agent/generate` | `POST` | 兼容原有单轮事务生成接口 |
| `/api/agent/sessions*` | `POST` / `GET` / `DELETE` | 外部 MCP 配对会话接口（扩展查询端点，向后兼容旧 3 端点） |

### 4.1 大小模型分级路由与生图插件配置（`v0.22.0`）

- **分级路由持久化（`AgentProfile` 扩展）**：每个已保存模型连接支持在「已保存连接」标签页独立配置 `routingPreference`（`auto` / `fast` / `flagship`）、`fastModel` 与 `flagshipModel`（支持传 `null` 清除恢复自动选择）。AI 侧栏与画布对话输入栏默认显示「遵循配置」，并可按单轮对话临时覆盖路由策略。
- **图像生成标签页（[ImageProviderConfigTab.tsx](../../src/editor/ImageProviderConfigTab.tsx)）**：在 [ModelConfigModal.tsx](../../src/editor/ModelConfigModal.tsx) 中新增第 3 个懒加载标签页「图像生成」，仅在用户切换至该页签时请求 `/api/agent/image-providers`（保持冷启动 `0` 请求），支持 6 家预设选择、自定义端点与独立抠图 URL、脱敏状态展示、连通性测试与一键启停/删除。

---

## 五、画布原生对话与侧栏设计师工作区闭环

[对照截图、录屏与验收边界](../evidence/2026-12-19/agent-experience/README.md) · [实时反馈](AGENT-LIVE-GENERATION.md) · [操作与键盘](EDITOR-UI-CONTROLS.md#设计助手的引擎联网参考与多页计划)

- 选中可编辑图层后点「AI 改稿」，也可以右击「用 AI 优化选区」、点右侧属性栏的星形按钮或按 `⌘↵` / `Ctrl+Enter`。画布快捷栏显示当前对象或选中数量。按钮、文本、画板等使用不同的建议。点击建议仅填入文字，已有正文后换行追加，确认发送才调用模型。左栏「助手」打开完整会话。
- 快捷栏可展开到侧栏，焦点跟随输入。带正文、引用、图片或显式路由的草稿按接收结果转交，侧栏已有草稿或有待审提案时不覆盖。空输入可以返回侧栏继续编辑。快捷栏中途关闭不等于停止生成。
- 侧栏顶栏提供历史、新建、设计记忆、设计技能和模型设置。长对话可在历史列表内整理上下文。中间独立滚动，自己发出的消息靠右，助手正文靠左，过程明细按需查看，完成态保留复制、可用的预览与交付操作。底部输入框用 `Enter` 发送、`Shift+Enter` 换行，输入法组字不发送。
- 「+」可选择参考图、截图重构、联网、多 Agent、目标组件库、三方案探索和路由。按能力与当前选区启用各项。视觉参考图由 `capabilities.supportsVision` 控制，上限 3 张。「@」打开设计元素与历史需求引用，和「+」互斥。「选择设计引擎」管理内置和托管 CLI。已连接内置模型时直接切换模型，来源选择收至「+」。本机 Codex 不接收引用和附件，切换后已有的标签仍可移除，移除或切回原来源后才能发送。
- 激活配置后使用非敏感标记 `forma.agent.configured-hint`，桌面端可用 `window.formaDesktop.hasConfiguredAgent()` 探测。新环境未配置时打开编辑器不会自动请求 Agent。外部 MCP 和高级事务仍在主菜单「外部工具集成（MCP）…」中。
- 内置工具或托管 CLI 的直绘结果可「撤回本轮」。本机 Codex 改稿提案先在画布查看与采纳，也可丢弃。切到其他设计页时关闭上一页的提案预览和操作栏。返回原页保留原有内容，不重发指令。见[工具与事务](AGENT-TOOLS-AND-SKILLS.md)。

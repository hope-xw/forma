# Design Agent v2 · Track 5 联调验收

2026-12-02，工作区版本 `0.23.0`。环境为 macOS 27.2.1 arm64、Node 25.8.0、Chromium 158.0.8127.89 和 Electron 45.4.1。

## 设计师操作

| 从界面执行的操作 | 观察结果 |
| --- | --- |
| 在全新配置中，从首页新建移动文档，打开 AI 设计助手 | 生产 Web 与 Electron 各记录到 **0 次** `/api/agent/*` 请求。Web 首次展开引擎选择器仅触发一次 `/api/agent/cli/status`。 |
| 在内置模式开启「联网参考」，进入「联网与本机代理」 | 缺少搜索配置时显示设置提示。Web 中保存并启用 Tavily，刷新 CLI 安装状态。Electron 中保存、回读和删除 Exa 凭据。客户端仅收到掩码。 |
| 在生图设置查看供应商并切换「自动复用同厂商对话 API Key」 | 显示 9 个预设，包含 Gemini、通义万相和 Recraft SVG。HTTP 集成测试验证已有 OpenAI 对话配置可直接供生图使用，关闭复用后不再被选用，再开启能恢复。 |
| 在没有 Forma 对话 Key 的文档中选「Codex CLI」，要求绘制主会场、商品详情两张画板 | 受控 CLI 通过已鉴权的私有 MCP 调用真实工具。浏览器沙盒编译 HTML 并写入画布，计划变为 **2/2**。点击有画板的计划项可定位，计划栏可以收起。两张画板的 L1 报告均通过，各有 0 个 P0、0 个 P1。 |
| 在同一场景设置视觉模型，触发一次返工 | 视觉服务收到了实际画板 PNG。受控评分先给主会场 6.0 分，返工后 9.0 分，商品详情 9.0 分。时间轴显示返工与通过状态，保存重开后仍有 6 条 QA 和 1 条搜索记录。 |
| 对双屏结果按一次 `⌘Z`，再按 `⇧⌘Z`，等自动保存后刷新页面 | 画布节点数 **11 → 1 → 11**，刷新后仍为 11。双屏计划、时间轴、CLI 选择和联网偏好均可恢复。 |
| 在 Electron 的 `forma://app` 从相同入口绘制双屏，保持联网参考关闭 | 本机服务收到两次浏览器编译回传。CLI 工具清单中没有 `web_search`。计划变为 2/2，单次撤销将 11 个节点恢复为 1 个。 |

短窗口实测为 1200 × 600，覆盖浅、深两种主题。打开引擎菜单时测量了四边与视口的位置。[浅色引擎菜单](engine-light.png) · [深色计划与质检](plan-dark.png)

## 接口与兼容性

- 私有 `/mcp/harness` 通过会话令牌连接执行器。HTTP 测试覆盖非回环 Host、非回环对端、缺少私有令牌和外部来源的托管请求。公开 `/mcp` 实测列出 **11** 个工具。
- 内置引擎在服务配置与本轮开关均开启时提供 `web_search` 和 `fetch_reference`。HTTP 测试覆盖两个开关的组合、无效更新、删除单个供应商、保留其他凭据和配置文件权限 `0600`。
- 旧文档按钮保存了 `padding: 16` 时，React 输出仍为 8 px。HTML 按钮保存四向内边距后输出 `2px 6px 2px 6px`，显式四向 0 也保留。库存图片查询 `coffee` 有匹配，无关查询返回空结果。

对应回归用例见 [HTTP 集成](../../../../tests/agent-http-integration.test.ts)、[图像管线](../../../../tests/image-pipeline.test.ts)和[按钮导出](../../../../tests/typography-and-l1-qa.test.ts)。

## 构建与回归

| 检查 | 结果 |
| --- | --- |
| `npm run format`、`npm run format:check` | 仓库格式通过 |
| `npm run lint:arch` | 0 项违规，全仓 `as any` 1/1，CSS `!important` 3/25 |
| `npm run build` | 严格 TypeScript 和 Vite 生产构建通过 |
| `npm run desktop:agent` | esbuild 生成 5,871,279 字节的 `out-electron/agent-service.mjs`，已用于实际桌面协议测试 |
| `npm test` | 共 1,776 项，1,775 项通过，0 项失败。Node 缺少原生 IndexedDB 的 1 项在 Chromium 执行了同一用例的 14 个断言，全部通过 |
| 浏览器回归 | `optional-gateway`、`mcp-agent-runtime`、`agent-harness`、`local-codex`、`agent-wave-ab`、`agent-canvas-chat` 六组通过 |
| `npm run test:exports -- agent-harness agent-wave-ab agent-canvas-chat` | 三个由界面导出的 ZIP 均在独立目录完成安装、构建和浏览器运行 |

一轮与浏览器并行的全仓测试中，万段离屏圆弧的冷扫描为 12.274 ms，超过原有 12 ms 上限。结束浏览器任务后完整重跑 `npm test`，同一检查为 1.647 ms，测试上限保持原值。

CLI、搜索结果与视觉评分使用隔离配置中的测试进程或受控响应。HTTP、MCP、SSE、浏览器 HTML 编译、画板截图、撤销、存储和桌面协议均执行实际实现。以上两屏样例覆盖联调流程，真实供应商的三屏设计质量、只读挂载 DMG 和公开发布另记于[课题任务清单](../../../initiatives/2026-12-02-design-agent-delivery-v2/TASKS.md)。`npm run release:assess` 建议完整课题升至 `0.24.0` 并打包。

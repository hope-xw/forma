# Forma AI 设计 Agent 升级（Wave A + Wave B）实测验收报告

- **验证日期**：2026-12-01 ~ 2026-12-02
- **目标版本**：Forma **`0.22.0`**（基线 `0.21.0`）
- **实测环境**：macOS Apple Silicon（`arm64`）、Node `25.8.0`、Electron `45.4.1`、Playwright Chromium（生产 `vite preview`，`1460×960` 2× Retina `deviceScaleFactor: 2`）
- **课题文档**：[PRD.md](../../../initiatives/2026-12-01-ai-agent-wave-ab/PRD.md) · [ENGINEERING.md](../../../initiatives/2026-12-01-ai-agent-wave-ab/ENGINEERING.md) · [TASKS.md](../../../initiatives/2026-12-01-ai-agent-wave-ab/TASKS.md)

---

## 一、全链路门禁与自动化测试结论

| 验证项 | 命令 / 对象 | 实测结果 |
| --- | --- | --- |
| 代码格式门禁 | `npm run format:check` | **PASS**（All matched files use Prettier code style） |
| 架构边界门禁 | `npm run lint:arch` | **PASS**（`0 violations`、`as any: 1/1`、`CSS !important: 3/25`） |
| 生产构建 | `npm run build` | **PASS**（`tsc --noEmit && vite build`，主入口 `dist/assets/index-*.js` `388.66 kB` gzip `138.09 kB`） |
| 全仓单元测试 | `npm test`（82 个测试文件） | **PASS**（**`1,646` 项：`1,645` 通过、`0` 失败、`1` 跳过**需浏览器原生 IndexedDB；含 7 组 Wave A/B 专项测试） |
| 桌面端打包与只读 DMG 实机验收 | `npm run release:run`（`v0.22.0`） | **PASS**（[desktop-0.22.0.json](../../2026-12-02/desktop-0.22.0.json)：`Forma-0.22.0-arm64.dmg` `126,151,607` 字节、`Forma-0.22.0-arm64.zip` `121,691,451` 字节、`codesign --verify --deep --strict`、`app.asar` 62 文件 + 双内置服务逐字节一致、双主题 27 版日志与 `shared-paint.fig` 原生 `open-file` 实机通过） |
| Wave A + Wave B 浏览器 E2E | `npm run test:browser -- agent-wave-ab` | **PASS**（10 步全链路通过，详见下表） |
| 既有核心浏览器 E2E 回归 | `agent-canvas-chat` + 11 项核心回归 | **12 / 12 PASS**（含 `optional-gateway`、`local-codex`、`assets-libraries`、`library-tokens`、`inspector-ux`、`prototype`、`editor-panels`、`mcp-agent-runtime`、`multi-tab`、`workspace-home`、`release-notes`、`agent-canvas-chat`） |
| 独立导出 React 工程验证 | `npm run test:exports -- agent-canvas-chat agent-wave-ab` | **2 / 2 PASS**（独立目录 `npm install` + `npm run build` + Playwright Chromium 运行点击跳转与 `src/code-connect.json` 校验均 0 报错） |

### `agent-wave-ab` 浏览器 E2E 逐项指标

- `coldAgentRequests`: **`0`**（模型与生图网关均未配置时冷启动零 `/api/agent/*` 网络请求）
- `offlineCutoutVerified`: **`true`**（无生图 Key 时对已导入 PNG 执行纯本地离线去背抠图并产出透明通道结果）
- `imageGeneratedVerified`: **`true`**（配置回环模拟生图插件后选中图框生成新图像并原子写入，密钥绝不落入文档/前端存储）
- `designDirectionAppliedAndUndone`: **`true`**（编辑文档级 `DESIGN.md` 美术指导卡、`⌘Z` 单步撤销恢复并随对话上下文下发）
- `streamingPartialCount`: **`2`**，`streamingPreviewObserved`: **`true`**（SSE `event: partial` 在流结束前即驱动沙盒渐进渲染预览画板至画布，HUD 与后续屏实时刷新）
- `interactivePrototypeVerified`: **`true`**（生成结果自带声明式跳转连线，应用后直入「点击试玩活原型」点通 `查看详情 → 详情屏 → 返回列表`）
- `fastRoutingModelUsed`: **`"wave-mini"`**（选中单层发起简单改字请求自动命中同供应商 `fast` 路由模型，单轮收口）
- `explorationVerified`: **`true`**（1 Prompt 并发出 3 方向方案画板，`ExplorationBar` 无裁切切换并采纳「方案 C · 暖陶咖啡」）
- `slidersNonCompoundingVerified`: **`true`**（画布动态视觉风格滑块连续拖动/重置基准不倍乘漂移，`Escape` 正常关闭，单步撤销恢复原样）
- `codeConnectScannedComponents`: **`2`**，`devModeCodeConnectVerified`: **`true`**（扫描本地 React/TSX/Storybook 样例提取 `@acme/ui` 的 `Badge` / `ActionCard` 入库，DevMode 展示 `Code Connect 源码映射` 与 CSS 变量）
- `pinContextVerified`: **`true`**（画布 Touch Edit 钉图钉 `#1` 命中受保护组件并携带结构化 `pinContext` 提交局改，气泡与底部操作栏零遮挡）
- `sketchReconstructVerified`: **`true`**（上传竞品截图/草图并绑定目标组件库，经视觉模型重构为原生受保护组件实例 `.layer-row[data-instance-state="protected-instance"]`）
- `darkThemeContrastChecked`: **`true`**（深色主题下所有新增 Wave A/B 控件对比度达标）
- `exportZipBytes`: **`59,682`**（从「文件菜单 → 导出整个文件为 React 项目…」产出 ZIP，独立 `npm install && npm run build` 后 Playwright 验证 `src/code-connect.json` 含 `@acme/ui` 且点击 `查看详情 → 耶加雪菲详情页 → 返回列表 → 精品咖啡豆精选` 全通）

---

## 二、深浅双主题 2× Retina 实拍核验（人工逐张复核）

| 截图 | 主题 / 分辨率 | 核验内容与结论 |
| --- | --- | --- |
| [01-wave-a-streaming-interactive-light.png](01-wave-a-streaming-interactive-light.png) | 浅色 · 2× Retina | 流式渐进编译生成双屏活原型画板、`DESIGN.md` 美术指导卡与原型连线完整清晰，无闪烁半过渡态 |
| [02-wave-a-exploration-sliders-light.png](02-wave-a-exploration-sliders-light.png) | 浅色 · 2× Retina | 3 方案并排探索悬浮栏 `ExplorationBar` 全部标签无裁切、动态风格滑块浮层 `StyleSlidersPopover` 排版对齐 |
| [03-wave-b-devmode-codeconnect-dark.png](03-wave-b-devmode-codeconnect-dark.png) | 深色 · 2× Retina | Code-to-Forma 扫描生成的 `Badge` / `ActionCard` 受保护实例与右栏 DevMode `Code Connect 源码映射` 清晰高对比 |
| [04-wave-b-pins-reconstruct-dark.png](04-wave-b-pins-reconstruct-dark.png) | 深色 · 2× Retina | Touch Edit 画布图钉 `#1 · main` 批改气泡（零提示遮挡按钮）、悬浮汇总药丸与草图逆向重构受保护组件实例状态完整 |

---

## 三、真实 E2E 期间暴露并闭环修复的 6 项真实缺陷

1. **`StyleSlidersPopover` 重置后 `Escape` 失效**：点击「重置风格滑块」使按钮变灰后 Chromium 将焦点退回 `document.body`，导致容器级 `onKeyDown` 收不到 `Escape`。修复为在早返回之前挂载 `window` 级 `Escape` 监听并在重置后将焦点归还弹层容器（[StyleSlidersPopover.tsx](../../../../src/editor/StyleSlidersPopover.tsx)）。
2. **`ExplorationBar` 在 1460px 画布左端标签被裁切**：调整 `.wave-exploration-tab` 弹性收缩与内边距规则，复拍确认全部 3 方案标签完整可见（[agent-wave-a.css](../../../../src/editor/agent-wave-a.css)）。
3. **`CanvasPinOverlay` 输入框提示浮层遮挡底部按钮**：移除批改 `<textarea>` 的 `title`/`data-tip*` 悬停提示，保留 `aria-label` 与 `placeholder`，复拍确认气泡底部按钮无遮挡（[CanvasPinOverlay.tsx](../../../../src/editor/CanvasPinOverlay.tsx)）。
4. **`design-engine.ts` `toolMode` 精简上下文遗漏 `pinContext` / `explorationCount` / `hasDesignDirection`**：补齐 `contextPayload` 字段透传，确保工具模式下 Pin 批改与 3 方案指令完整送达模型（[design-engine.ts](../../../../src/agent/design-engine.ts)）。
5. **含 Code Connect 组件库的文档导出 React ZIP 抛出 `未登记的生成文件：src/code-connect.json`（P0）**：在 `project-revision.ts` `generatedPath` 白名单加入 `code-connect.json`，补充回归单测并通过真实导出工程构建与浏览器实测（[project-revision.ts](../../../../src/infrastructure/project-revision.ts)、[code-connect-scanner.test.ts](../../../../tests/code-connect-scanner.test.ts)）。
6. **`1280×650` 窄栏长组件库名导致 `.agent-composer` 横向溢出**：为 `.agent-composer-lib-pill` 与 `<select>` 补充最大宽度截断与提交区弹性收敛，`agent-canvas-chat` 窄窗溢出断言复测通过（[agent-wave-a.css](../../../../src/editor/agent-wave-a.css)）。

---

## 四、明确边界

- 浏览器 E2E 与导出工程验证在 macOS Apple Silicon（`arm64`）Chromium 执行，Firefox / WebKit 跨引擎复测待按需补跑；
- 真实外部云端生图/视觉模型（OpenAI / Flux / 豆包 / ComfyUI）需用户按 BYOK 填入自有凭据或启动本地 ComfyUI，本验收使用严格协议同构的本地回环模拟网关与离线降级路径验证零外网泄露与全链路正确性；
- Stage 3 跨文件个人品味自学习与外部 MCP Client（连飞书/Notion）按 PRD 明确范围留待后续 Wave C 推进。

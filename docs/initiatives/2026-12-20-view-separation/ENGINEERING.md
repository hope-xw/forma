# 视图边界与依赖方向

- **最近更新日期** 2026-12-21
- **状态**：已实施并验收
- **关联源码** `scripts/check-architecture.mjs`、`src/editor/`、`src/application/`、`src/infrastructure/`、`src/main.tsx`、`src/runtime/`

## 起点与方向

```text
入口组装 → 浏览器及桌面适配器 → 存储、网络、文件、剪贴板、Worker
    ↓              ↓
视图 → 交互控制器 → 类型化服务接口
          ↓
       应用事务 → 领域模型
预览及导出工程 → 共享原型状态机
```

1. 视图负责样式、呈现和 React 输入绑定。浏览器订阅由交互适配器创建，返回 `() => void` 清理，捕获、被动监听、手势取消和失活切页要保持。编辑器内跨组件通知用类型化通道或直接回调，避免字符串事件连接不相关的视图。
2. 交互控制器依赖接口，服务实现由入口组装。抽离工作台、画布、快捷键、属性编辑、文件及 AI 事件与服务编排。分离接口和宿主环境，支持替换依赖，禁止视图或控制器直接导入基础设施，禁止服务通过视图读取状态。保留运行时惰性加载和独立 Worker 入口。
3. 组件写入遵循现有 `Operation[]`、历史和文档版本协议。预览保持独立，编辑模式和文件生命周期校验继续生效。原型交付代码不依赖编辑器、新的服务容器或服务端。
4. 扩展现有 AST 门禁，保持 `checkArchitecture(rootDir, {checkCss?})` 和 CLI。分别核对运行时、类型、延迟加载、重导出、浏览器 API 与构建产物，配违规及合法夹具。静态计数单独报告。

## 安全与降级

保留 URL、凭据、版本冲突校验和本机授权边界，不扩大外部 Agent 的权限，不自动开启联网，不记录密钥或用户数据。导入继续使用 Worker、Zod、无脚本预览与原始文件大小限制。存储不可用时沿用既有降级和手动恢复。事件清理覆盖订阅失效、手势取消、跨页、卸载和重挂载。测试使用隔离的配置、浏览器与临时文件目录。

## 验证矩阵

类型与分层、反例、替身注入和事件清理。运行 `npm test`、`npm run lint:arch`、`npm run format:check`、`npm run build`。生产预览运行默认浏览器用例及 layer-tree、complex，使用新下载件运行 `npm run test:exports`。按实际改动运行 `npm run release:assess`。保留未覆盖边界与可重复命令。

## 改造后的接口和迁移位置

- `src/main.tsx` 组装工作台、恢复动作与浏览器接口。`src/application/ports/editor.ts` 列出 files、assets、delivery、libraries、memory、host、preferences、agent、sessions、bridge、sandbox。测试分别替换同一页面两个根的宿主，不需要模块拦截。
- 文件、设计导入和库处理迁至 `src/infrastructure/{file-actions,import-jobs,library-files}.ts`。包括默认配色、创建标签、原生文件与库下载。桌面环境识别在 `browser-host.ts`。当前项目中这些原编辑器内部路径不再提供实现，应用契约、桌面 IPC、文件版本和旧工程校验沿用。
- 模型请求、草稿撤销、HTML 沙箱、测量、流式绘制、重载标记分别在 `src/infrastructure/{agent-client,html-forma-sandbox,html-draft-layout,stream-paint,preferences}.ts`。类型在 `src/application/ports/`。交付文件处理在 `src/application/delivery-files.ts`。工程记忆函数在 `src/editor/agent/useEpisodeArchive.ts`，调用时显式提供所需能力。画板预设在 `src/editor/FramePresets.tsx`。录制与回放在 `src/editor/usePreviewFlow.ts`。
- 视图通过 `onClick={...}` 等属性绑定动作，允许把值、当前行或指针事件传给动作。事件传播与焦点在 `react-events.ts` 和对应控制器，订阅在 `events.ts`。按键输入由 `canvas-input.ts` 和 `application/editor-shortcuts.ts` 解释。拖动由 `usePointerSession.ts` 与编辑会话共同控制。
- `src/editor/selection-anchor.ts` 每份文档持有独立的垂直选区位置，使用画布 CSS 像素。滚动或缩放稳定、改变选区以及改变窗口尺寸时更新。助手测量自己的内容，不读相邻画布或其样式。底部预留 72 px，顶部预留 44 px，额外间距 8 px。两侧均不足且选区高度达到画布一半时放在底部，保留标题区域。其他情况取空间较大的一侧。高于可用区域的稿件仍可能与浮层部分重叠。
- 预览与独立 React 包共享 `src/compiler/runtime-sources.ts` 文件清单。普通运行时包含 13 个源文件，含原型时为 16 个。保留自包含渲染器字符串与 0.35.0 的 6 文件输入。对比 0.35.0 的原型工程增加 8 个文件，对比 0.34.0 增加 13 个文件。开发者同名文件按冲突处理。
- 玻璃组件将法线和光照计算交给 `glass-lens.ts`，指针、偏好和尺寸变化由 `useLiquidGlass.ts` 处理。独立运行时只与领域层共用 `smooth-corners.ts`、`stroke-geometry.ts` 两个无服务依赖的几何模块。
- 快捷键经 `CanvasApi.focus()` 操作同一编辑会话的画布引用，卸载时释放接口。命令面板只在自己挂载的对话框里找选项。全局 `document.querySelector`、`querySelectorAll`、`getElementById` 等查询由 `dom-owner` 规则拦截，局部引用、模态堆栈和门户测量保留。双根、后台标签和两个命令面板的测试验证实际焦点和滚动。
- 组件库检查的取消由 `src/application/library-checks.ts` 统一管理。每次挂载和文档切换都创建独立的检查队列。再次检查同一个库、修改或撤销订阅、视图卸载都会使旧响应失效。

## 执行边界

无向依赖、所有模块可随意互换、全仓库没有循环引用均不属于本项目的分层结论。视图需要 React、DOM、颜色和排版规则以及只读模型。控制器可以调用明确的动作和宿主接口。宿主绑定由入口组装，独立原型在浏览器有默认实现。脚本、例外、剩余存储互引和运行结果见[验证记录](../../evidence/2026-12-20/view-separation/README.md)。

### 浏览器回归中的宿主

浏览器测试的 Agent 流程需要创建、切换和删除测试连接。测试入口独立创建临时工作目录与仅限本机的服务，使用正式 Agent 和库处理函数。页面与静态资源仍来自调用者指定的本机前端。配置、技能、MCP、模型、库写入都不借用开发会话。测试结束或异常退出时关闭连接、回收目录。实测时核对前端接到的请求和隔离目录外的哨兵文件，测试数据不得进入发布凭据或交付物。

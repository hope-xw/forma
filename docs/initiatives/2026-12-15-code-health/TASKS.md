# 工作进度、文件归属与决策

最近更新 2026-12-15 ｜ 状态 已实施并验收（第一轮） ｜ 关联源码 [40 个代码、脚本与测试文件](../../evidence/2026-12-15/code-health/code.json)

## 第一轮

已完成[审查与实测](../../evidence/2026-12-15/code-health/REPORT.md)。最终全仓 1,938 项通过、0 失败、2 跳过。架构检查、格式、生产构建、11 个浏览器场景和 6 个独立导出工程通过。27 个既有运行时文件的 274 个原导出名称全部保留。

- [x] 阅读交接、架构、验收和课题规范，记录起点 5cc2a94、工作区 0.29.1 和既有改动，建立 [需求](PRD.md) 与 [工程设计](ENGINEERING.md)。
- [x] 留存修改前的检查、测试和构建结果。盘点直接依赖、循环与非静态入口。
- [x] 根据复现证据排序，选择行为等价的清理项，先加入回归用例。
- [x] 实施底层清理与静态检查，验证接口和边界。
- [x] 完成回归、格式、构建、发布评估，归档前后结论及按模块拆分的后续事项。

## 所有权与决策

- 代码治理主线负责本目录、对应新证据、`scripts/check-architecture.mjs`、`tests/architecture-boundaries.test.ts`。
- 三路先并行只读复核，分别负责领域与应用、基础设施与编译运行、Agent 与服务和桌面。主线复核编辑器和工程脚本，确定文件归属后分工实施，最后统一验证。
- 2026-12-15 既有改动含 package、运行时、测试脚本及多个文档。保留原状，产品与品牌线独立登记索引。本轮不提交、不升版、不发包。

## 复核后确定的施工范围

- [x] 领域线独占 `src/domain/{color,color-profile,design-lint}.ts`、`src/application/style-sliders.ts`、`src/agent/qa/deterministic-qa.ts`、`tests/color-math.test.ts`。统一 8 位色彩运算，区分精确检查与显示舍入。
- [x] 服务线负责 `src/agent/{html-to-forma,forma-tools,harness/canvas-tools}.ts` 和 `tests/agent-harness-bridge.test.ts`，复用 `tests/agent-tools.test.ts` 验证。两个工具入口不再改写宿主 document，保留模板清洗结果。
- [x] 存储线独占 `src/infrastructure/{indexed-db,storage-parts,project-memory-store,agent-session-store,library-catalog-store}.ts` 及 `tests/indexed-db.test.ts`。合并通用异步包装，保留不同错误和事务时序。项目文件删除与跨库提交协议暂不改动。
- [x] 集成线负责依赖检查、会话引用及库查找，独占 `src/application/agent-session.ts`、`src/agent/{project-memory,episode-identity}.ts`、`src/domain/library-lookup.ts`、`src/editor/file-actions.ts`、`tests/agent-session-application.test.ts` 和上述工程检查文件。验证 Web 与 Node 使用路径。

- [x] 集成线补充经复核的边界清理，独占 `src/domain/{image-bytes,document,design-system}.ts`、`src/infrastructure/{design-import/image,verified-asset}.ts`、`src/agent/media-assets.ts`、`src/editor/html-draft-layout.ts`、`server/image-pipeline.ts`、`tests/design-archive.test.ts`、`scripts/report-dependencies.mjs`。移除服务对浏览器导入适配器的依赖，将跨模块补写的类型放回定义处。

### 2026-12-15 修改前

- 原 `lint:arch` 通过，0 条违规、0 个 as any、3/25 个 !important。格式、tsc 与 Vite 生产构建通过，默认发布评估 none。
- 源码字面量导入图有一对静态互引，位于文件存储和项目记忆存储。暂不改变文件删除和恢复时序。
- 两个 Node HTML 用例正常运行通过，在锁定全局 document 后都报 Cannot redefine property。独立 esbuild 浏览器入口探针中，应用会话引入 54 个项目文件，存储会话引入 21 个。两者都只需很小的子集。

### 2026-12-15 集成前复验

- 原有测试 1,922 通过、2 跳过。新增架构用例前测 3 项失败，原 6 项通过。修改后 9 项通过。
- HTML 全局属性锁定复测、色彩 256 通道对照、IndexedDB 默认及自定义错误回归已通过。应用会话只引用独立的历史记录标识函数，服务与编辑器从领域层读取图片尺寸。
- [x] 集成线继续清理 `src/infrastructure/{native-document,image-import,design-import/worker,design-import/library-extract-worker}.ts`。Vite 证实同一文件重复静态与动态载入 forma-package，另有 3 段手写 SHA-256 转十六进制。保留验证顺序、摘要与历史格式，复测导入与重开。

### 2026-12-15 集成回归

- [x] 最终架构 10/10。补上目录导入与 `import type = require`，测试区分混合导入和纯类型。补充收尾修复前已核对 26 个既有运行时文件的 267 个导出名称。
- [x] [生产浏览器与导出](../../evidence/2026-12-15/code-health/browser.json) 共 11 个场景与 6 个独立 React 工程通过。[两个 Worker](../../evidence/2026-12-15/code-health/workers.json) 复测原始与合成样本，保存刷新后的摘要一致。
- [x] 首轮全仓 1,936 通过、2 跳过，类型与生产构建通过。共用工作区格式检查一度受并行脚本影响，本线 38 个文件检查及隔离快照通过，共用目录重跑也已通过。
- [x] 补测架构规则后的第二次全仓运行出现一次 `finish_artboard` 队列测试失败，独立运行成对用例 8 轮 16/16 通过。已定位并修复，见下文。

### 2026-12-15 补充处理 · 托管进程收尾

- [x] 失败栈定位到 `server/managed-harness.ts` 的 stopProcess。成功发送 SIGTERM 后调用 `process.kill(-pid, 0)` 检查进程组时抛出 EPERM。独立启动 80 个测试用 sleep 进程逐一验证，1 次即时查询返回 EPERM，20 ms 后 ESRCH，另 79 次即时查询可见。
- [x] 集成线修改 `server/managed-harness.ts` 与 `tests/managed-harness.test.ts`。仅 macOS 在成功发送终止请求后的只读存活检查允许重试一次。保留原 400 ms 宽限、20 ms 间隔，持续错误与实际信号异常继续上抛。
- [x] [回归统计](../../evidence/2026-12-15/code-health/checks.json)记录了两项稳定复现的测试从全失败到全通过。含队列、凭证注销和进程回收的托管 CLI 回归 45 项通过、1 项跳过。随后重跑完整测试、架构检查、格式、构建、浏览器、独立工程与发布评估。

## 分模块审查与下一轮关闭条件

本表按影响排优先级。P1 涉及文件一致性、接口隔离或交付兼容，P2 涉及模块拆分与维护成本。下列事项均未计入本轮已解决数。

| 优先级与模块 | 本次证据 | 下一步和通过条件 |
| --- | --- | --- |
| P1 · 基础设施 | `storage.ts` 和 `project-memory-store.ts` 是静态图中唯一互引组。另有 `library-catalog-store.ts` 按需加载两者。调用涉及文件生存期、删除意图与项目记忆清理。 | 先覆盖多窗口同时删除和写入、撤销删除、换稿、半途断电后重开、配额不足，再把生存期检查与提交决定移到独立事务模块。静态图无该组，旧文件拒绝过期写入，失败清理可重复执行。不可仅改 dynamic import 来消除统计。 |
| P1 · server | `agent-service.ts` 的 `agentServer(options)` 只转发部分 `AgentHttpOptions`。底层 `agent-http.ts` 也读取 imageStore、skillRegistry、workspaceDir。 | 先在临时目录用两个独立服务实例验证配置与目录隔离。确认选项应在何处生效，再统一转发或收窄内部契约。校验桌面本机服务与独立服务默认来源未变。 |
| P1 · 编译与运行 | `compiler/react.ts`、`compiler/runtime.ts` 各自处理 Section 祖先。前者仍使用 FormaRuntime 的矢量函数。编译器对 runtime 的 9 条引用中 8 条为纯类型。导出器还读取 4 份运行时原文。 | 为嵌套 Section、父级隐藏、坐标和模式继承建立同稿画布、预览、整文件与选区工程对照，保留 hidden 缺省语义和玻璃效果。通过后只抽出纯遍历。同步验证开发者改版回写不丢自有内容。 |
| P2 · Agent 与应用 | `project-memory.ts` 为生成缩略图仍引用 `static-export.ts`，后者加载时会注册画布测宽。这条依赖并未进入会话标识入口。 | 用同一份含中英文换行的文档对照浏览器缩略图和无 DOM 序列化，再显式注入测宽器。前后行数、SVG 及旧记录身份一致时再移除该依赖。 |
| P2 · 领域 | `boolean-shapes.ts` 与 `vector-outline.ts` 各持有 PaperScope 缓存。仅初始化外形相似。 | 交错执行布尔运算、描边轮廓化及异常恢复，断言路径、层序、撤销和对象释放。证明无共享状态污染后再决定是否抽工厂。 |
| P2 · 编辑器 | `App.tsx` 4,332 行，`Inspector.tsx` 3,769 行，`agent/useAgentSession.ts` 3,574 行。三个服务端类型引用在 `agent-client.ts`，均无运行时导入。 | 先分离会话恢复、选区失效、跨文件提案撤销的纯判断和 DTO。以快速切页、短窗口溢出、修改期间切换文件、持久化失败后恢复为回归条件。行数只用于定位。 |
| P2 · Electron 与字体 | `text-outline.ts` 从 `electron/system-fonts.mjs` 使用 parseFontFamilies。字体集合 cmap 处理在桌面与浏览器各有一份。 | 对照引号、系统别名、TTC/OTC、多语言回退，先将纯解析移到双方可打包的文件，再核对声明、原导出与 ASAR 清单。桌面安装后验证无源码目录也能转轮廓。 |
| P2 · 工程脚本 | 依赖图之外还有 Vite Worker、`scripts/build-agent.mjs` 内嵌原文、`scripts/release/` 的 TS→Python 交付流程。只有字面量导入可由本轮脚本识别。 | 从 package 脚本、测试运行器、交付流程及文档命令建立入口清单。每个疑似孤立脚本须确认没有动态调度、独立 CLI 使用或历史复验责任，建立等价替代后再退役。 |

## 发布边界

[发布评估](../../evidence/2026-12-15/code-health/release.json)按共享工作区规模默认建议 minor。38 个内部清理文件指定 `internal-refactor` 为 none。收尾修复单独 2 个文件及本线合计 40 个文件指定 `bugfix` 均建议 patch 0.29.2 并打桌面包。本轮为独立代码审查，当前工作区仍为 0.29.1。服务端修复的升版与同步打包仍未完成。本线未改版本、安装包、历史 UI 验收档案或课题索引。

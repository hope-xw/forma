# Forma AI 设计 Agent 升级（Wave A + Wave B 联合战役）任务清单

- **课题状态**：已实施并验收（v0.22.0）
- **最后更新**：2026-12-02
- **并行分工原则**：同一波次内各 Track 拥有**严格互不重叠的文件所有权**，禁止越界修改他人文件；每波结束由主控统一集成联调，并交由独立只读 Codex CLI 做务实评审，再由主控裁决闭环。

---

## Phase 0：盘点与立项建档（主控）
- [x] 盘点 `v0.21.0` 代码基线（`src/agent/`、`server/`、`src/editor/`、`src/compiler/`、`src/runtime/`）并验证基线单测 / `lint:arch` / `format:check` 全绿
- [x] 创建课题文档 `PRD.md`、`ENGINEERING.md`、`TASKS.md` 并登记 `docs/initiatives/README.md`

---

## Phase 1 · Wave A 并行施工（第一眼惊艳度与体感）

### Track A1 [Codex CLI · workspace-write]：流式渐进编译 + 大小模型分级路由
- **独占文件**：
  - `src/agent/model-routing.ts` (新建)
  - `src/agent/streaming-parser.ts` (新建)
  - `src/agent/adapters.ts`
  - `src/agent/design-engine.ts`
  - `server/agent-config-store.ts`
  - `tests/agent-streaming-routing.test.ts` (新建)
- [x] 完成 `assessDesignTaskComplexity` 与同供应商内 `selectRoutedModel` 分级路由（快路径跳过冗长工具/自审，视觉附件强约束 `supportsVision`）
- [x] 升级 `adapters.ts` 流式解析，实时向外发射文本与 `toolCalls[].arguments` 增量
- [x] 实现 `IncrementalDesignStreamParser` 增量提取已闭合 HTML 块 / `artboards[]` / `edits[]` 并通过 `onPartial` 回调发出
- [x] 扩展 `agent-config-store.ts` 支持可选 `routingPreference` / `fastModel` / `flagshipModel`（向后兼容历史配置）
- [x] 完成 `tests/agent-streaming-routing.test.ts` 单测验证

### Track A2 [Codex CLI · workspace-write]：多模态生图 / 改图 / 抠图插件化管线
- **独占文件**：
  - `src/agent/image-providers.ts` (新建)
  - `server/image-config-store.ts` (新建)
  - `server/image-pipeline.ts` (新建)
  - `src/agent/media-assets.ts`
  - `src/agent/forma-tools.ts`
  - `tests/image-pipeline.test.ts` (新建)
- [x] 建立 BYOK 图像供应商插件注册表（`openai-image`、`bfl-flux`、`volc-doubao`、`siliconflow-image`、`comfyui-local`、`custom-image`）与 SSRF URL 防护
- [x] 建立 `0600` 凭据仓 `~/.forma/image-providers.json`（全脱敏返回、零明文泄漏）
- [x] 实现生图、换背景、去背抠图执行管线（含魔数/大小校验、`img-<sha256>` 入库、本地离线前景抠图降级、未配置零外网）
- [x] 在 `forma-tools.ts` 新增 `generate_image` 工具（通过回调注入 `imageGenerator` 保持 `src/agent/` 零 `server/` 依赖，未配置优雅回退 `search_stock_images`）
- [x] 完成 `tests/image-pipeline.test.ts` 单测验证

### Track A3 [Gemini 4 Hydrogen · flash]：`DESIGN.md` 美术指导卡 + 多方案并排探索 + 视觉风格滑块纯引擎
- **独占文件**：
  - `src/domain/design-direction.ts` (新建)
  - `src/domain/document.ts`
  - `src/domain/commands.ts`
  - `src/application/style-sliders.ts` (新建)
  - `src/agent/exploration.ts` (新建)
  - `src/agent/context-builder.ts`
  - `tests/design-direction-sliders.test.ts` (新建)
- [x] 新增 `designDirectionSchema` 与 `DESIGN.md` 解析/生成工具，接入 `documentSchema` 与可撤销 `setDesignDirection` 事务
- [x] 实现零 React/DOM 的 `src/application/style-sliders.ts`（留白密度 / 圆角曲率 / 饱和度与主色倾向 / 排版风格，基准捕获防漂移，联动变量与受保护实例）
- [x] 实现 `src/agent/exploration.ts`（3 方向探索策略、侧边排布、单方案采纳/保留全部事务构造）并接入 `context-builder.ts`
- [x] 完成 `tests/design-direction-sliders.test.ts` 单测验证（确保 `lint:arch` 0 违规）

### Track A4 [Gemini 4 Hydrogen · flash]：Wave A 编辑器 UI 组件与 `@layer panels` 样式
- **独占文件**：
  - `src/editor/StyleSlidersPopover.tsx` (新建)
  - `src/editor/DesignDirectionCard.tsx` (新建)
  - `src/editor/ImageStudioSection.tsx` (新建)
  - `src/editor/ImageProviderConfigTab.tsx` (新建)
  - `src/editor/ExplorationBar.tsx` (新建)
  - `src/editor/agent-wave-a.css` (新建)
  - `tests/wave-a-ui-contracts.test.ts` (新建)
- [x] 实现 UI3 视觉风格滑块浮层、可折叠 `DESIGN.md` 指导卡、生图/换背景/抠图控件、图像供应商配置页、3 方案画布切换条
- [x] 全部样式入 `@layer panels`、0 `!important`、完整 `aria-label` 与 `data-tip`、`useAnchoredPopover` 视口自适应
- [x] 完成 `tests/wave-a-ui-contracts.test.ts` 验证

### Track A5 [主控集成 + 务实评审]：Wave A 联调与评审关口
- [x] 联调接入 `server/agent-http.ts`、`electron/main.mjs`、`src/editor/agent-client.ts`、`useAgentSession.ts`、`AgentPanel.tsx`、`CanvasAgentBar.tsx`、`ModelConfigModal.tsx`、`ImageInspector.tsx`、`Canvas.tsx`、`App.tsx`
- [x] 执行独立只读 Codex CLI Code Review 并按务实裁决规则完成 1 轮修复收口（12 项实Bug全修：滑块二次不倍乘与真还原、跨域 cutout 隔离凭据、图像竞态锁与保留裁切、`pointercancel` 回滚、未变属性不写 `styleOverrides`、切页停流式预览、自审保留 3 方案、遵循 Profile 路由、Electron `path.relative` 边界、`null` 清空模型覆写、索引 PNG 标准化、删除探索画板态同步）
- [x] 运行 Wave A 全量单测、`lint:arch`、`format:check`、`build`、`desktop:agent` 与 HTTP 集成验证

---

## Phase 2 · Wave B 并行施工（护城河能力）

### Track B1 [Codex CLI · workspace-write]：Prompt-to-Interactive-App（生成即活原型）
- **独占文件**：
  - `src/agent/interactive-wiring.ts` (新建)
  - `src/agent/html-to-forma.ts`
  - `src/agent/blueprint-compiler.ts`
  - `src/runtime/PrototypePlayer.tsx`
  - `src/compiler/runtime.ts`
  - `tests/interactive-app-wiring.test.ts` (新建)
- [x] 实现 `data-forma-flow / nav / overlay / action / bind / var / condition / scroll / transition` 解析与状态变量自动合成
- [x] 在 `mergeHtmlArtboardResults`、`compileRenderedDomToForma` 与 `blueprint-compiler.ts` 完成跨画板 ID/变量重映射与 `prototypeIssues` 零断链校验
- [x] 确保 `PrototypePlayer.tsx`、`FormaRuntime.tsx` 与 `compiler/runtime.ts` React 导出在节点局部模式、变量绑定、显式控件动作与条件跳转上 100% 一致
- [x] 完成 `tests/interactive-app-wiring.test.ts` 单测验证

### Track B2 [Codex CLI · workspace-write]：Code-to-Forma 双向代码同步（开源 Code Connect）
- **独占文件**：
  - `src/domain/library-schema.ts`
  - `src/agent/code-connect-scanner.ts` (新建)
  - `server/code-connect.ts` (新建)
  - `src/compiler/component-project.ts`
  - `tests/code-connect-scanner.test.ts` (新建)
- [x] 扩展 `LibraryComponent.codeConnect` 可选 schema
- [x] 实现零外部编译依赖纯 TS React/TSX/Tailwind/Storybook/Token 静态分析器，自动生成合规 `ComponentLibrary` + `aiGuide` 与按 `sourcePath` 增量保留同步
- [x] 实现安全本地目录扫描器 `server/code-connect.ts`（防路径穿越/macOS 大小写不敏感敏感目录绕过/软链逃逸/`15,000` 遍历上限 DoS）
- [x] 在 `component-project.ts` 保留导出工程中的 `codeConnect` 映射线索（兼容具名与 `default` 默认导出）
- [x] 完成 `tests/code-connect-scanner.test.ts` 单测验证

### Track B3 [Gemini 4 Hydrogen · flash]：截图/草图逆向重构 + 画布 Pin 局部批改（Touch Edit）
- **独占文件**：
  - `src/application/canvas-pins.ts` (新建)
  - `src/agent/vision-reconstruct.ts` (新建)
  - `src/editor/CanvasPinOverlay.tsx` (新建)
  - `src/editor/CodeConnectModal.tsx` (新建)
  - `src/editor/SketchReconstructModal.tsx` (新建)
  - `src/editor/agent-wave-b.css` (新建)
  - `tests/canvas-pins-and-reconstruct.test.ts` (新建)
- [x] 实现画布 Pin 命中测试、显式选中节点归属、多图钉与套索圈选纯应用层（含 `<=24` 图钉与 `<=1000` 字配额校验）
- [x] 实现截图/草图 → 目标企业组件库 `LibraryManifest` 逆向重构提示编排与视觉能力守卫
- [x] 实现画布 Pin 悬浮气泡、圈选高亮、Code Connect 同步弹窗（前置字节限额校验）与草图逆向重构弹窗（`@layer panels`，0 `!important`）
- [x] 完成 `tests/canvas-pins-and-reconstruct.test.ts` 单测验证

### Track B4 [主控集成 + 务实评审]：Wave B 联调与评审关口
- [x] 联调接入 `context-builder.ts`、`server/agent-http.ts`、`electron/main.mjs`、`agent-client.ts`、`LibraryManagerModal.tsx`、`DevModePanel.tsx`、`ContextMenu.tsx`、`Canvas.tsx`、`AgentPanel.tsx`、`useAgentSession.ts`、`App.tsx`
- [x] 独立只读 Codex CLI Code Review 并务实裁决收口（13 项实 Bug/安全加固全部修复：单画板 `data-forma-ref` 引用解析、增量局部扫描保留、节点局部模式首帧保留、`control` 动作同步、macOS 大小写及 inode 敏感目录校验、文件配额与 15k 遍历上限、Pin 提交校验前保留、重构强制走网关、右键图钉指定节点、右键位图预加载等；驳回 `worker_threads` 扫描器改动与 60fps 相机平移期间 Pin 同步重渲染两项 Won't Fix，详见 ADR-5）

---

## Phase 3：全链路验收、实拍核验与 `v0.22.0` 桌面打包发布
- [x] 新增并跑通 Wave A + Wave B 真实 Chromium E2E（`agent-wave-ab` 10 步全链路 + `agent-canvas-chat` 等 12 项既有核心浏览器回归 12/12 通过，发现并闭环修复 6 项真实 E2E 缺陷）
- [x] 运行 `npm run test:exports -- agent-canvas-chat agent-wave-ab` 在独立目录安装、构建并验证导出的 React 工程运行（`2/2 PASS`，含 `src/code-connect.json` 与活原型点击跳转）
- [x] 采集深浅双主题 2× Retina 实拍截图 4 张（[docs/evidence/2026-12-01/ai-wave-ab/REPORT.md](../../evidence/2026-12-01/ai-wave-ab/REPORT.md)）并逐张人工复核
- [x] 同步更新 `docs/specs/`、`docs/ARCHITECTURE.md`、`docs/AGENT-PROTOCOL.md`、`docs/EDITOR-ACCEPTANCE.md`、`docs/HANDOFF.md`（`CHANGELOG.md` 与 `release-notes.ts` 由 `release:run` 自动写入）
- [x] 运行 `npm run release:assess` 与 `npm run release:run` 发布 **`v0.22.0`** 并完成 DMG 只读挂载实机验收（[desktop-0.22.0.json](../../evidence/2026-12-02/desktop-0.22.0.json)，全仓单测 `1,645/1,646` 通过 / 0 失败 / 1 跳过、`Forma-0.22.0-arm64.dmg` `126,151,607` 字节）

---

## 关键决策日志（ADR）
- **ADR-1（真实基线确认）**：当前仓库实际基线为 `v0.21.0`（含 `0.19.x` React 工程回写与 `0.20–0.21` 本机 Codex 局部改稿/订单流），本课题在 `0.21.0` 上以向后兼容方式累加推进至 `0.22.0`。
- **ADR-2（零运行时 `typescript` 依赖的 Code Connect 扫描）**：`package.json` 中 `typescript` 仅在 `devDependencies`，故 `code-connect-scanner.ts` 采用零外部编译依赖的纯 TS 静态扫描器，确保 Electron `agent-service.mjs` 与浏览器端均零报错运行。
- **ADR-3（路由严格不出本机已配置供应商）**：大小模型分级路由仅在当前已配置连接或同一厂商快速模型中切换，绝不向无关第三方猜测或泄露 API Key。
- **ADR-4（沙盒测试分工）**：本地跑常规单测留在沙盒内；涉及绑定 TCP 回环端口与 `python3`/`git` 的 `release-pipeline` 与 `mcp-http-runtime` 测试单独在受控命令确认模式下执行。
- **ADR-5（Wave B Review 裁决 Won't Fix 归档）**：① `server/code-connect.ts` 保留同步遍历 + `15,000` 条目硬上限与前置忽略过滤，拒绝引入 `worker_threads` 以规避 Electron ASAR 打包内子线程模块解析风险；② `CanvasPinOverlay` 保留依托静态选区与视图定态投影，避免 60fps 相机拖拽期间额外高频叠加层重排损耗百屏流畅度。

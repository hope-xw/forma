# Forma 产品与交互规格目录（`docs/specs/`）

本目录用于沉淀 Forma 长期生效的产品交互规格、UI 控件规范、功能入口台账、快捷键约定与界面协议，作为设计与开发共同遵循的**单一事实来源（SSOT）**，确保所有已确认规则有据可查、可对照源码核验。

## 规格索引

[06.07 改版对照](FLOW-COMPARISON.md) · [五项 P0 验收](../evidence/2026-12-15/p0/README.md) · [最新编号索引](../evidence/2026-12-15/product-review/ledger/index.html)

| 文档 | 状态 | 最近更新 | 覆盖范围 | 核心实现路径 |
| --- | --- | --- | --- | --- |
| [菜单、命令搜索与本机规则插件](MENUS-AND-PLUGINS.md) | 已实施并验收（首期） | 2026-12-21 | Mac 原生菜单、Web 导航、快捷键、规则权限和一次撤销 | menu-catalog.json、useEditorCommands、usePlugins、electron/menu.mjs |
| [效果与绘制行](EDITOR-UI-CONTROLS.md#效果与绘制行) | 已实施并验收（见实测范围） | 2026-12-21 | 添加与切换五种效果，显隐、重排、浮窗和多选，填充与描边的行内编辑 | `src/editor/EffectInspector.tsx`、`src/editor/PaintStack.tsx` |
| [外观面板的圆角类型](EDITOR-UI-CONTROLS.md#圆角类型) | 已实施并验收（Web 实测范围） | 2026-12-21 | 常规、iOS 连续、超椭圆、自定义、混选与工程交付 | `src/editor/CornerCurvePicker.tsx`、`src/domain/smooth-corners.ts`、`src/runtime/CornerSurface.tsx` |
| [Forma Mobile 设备、材质与模板](../MOBILE-LIBRARY.md) | 已实施并验收（Web 实测范围） | 2026-12-20 | iOS / iPadOS 组件分类、WebKit 与 Chromium 玻璃效果、页面搜索与放大预览、明暗变体、实例属性 | `src/design-system/mobile.ts`、`src/editor/AssetsPanel.tsx` |
| [设计与原型属性栏](INSPECTOR-CONTROLS.md) | 已实施并验收 | 2026-12-19 | 逐选区验收、键盘与拖动防误改、控件、原型草稿、导出尺寸、层级与窄栏 | Inspector、PrototypeInspector、inspector-controls.css |
| [UI 验收复审对照](../evidence/2026-12-15/product-review/ledger/index.html) | 草案（校正建议） | 2026-12-15 | 保留原 604 条的当日结论，5 项调整、新增 08.06-R04 单列。[证据](../evidence/2026-12-15/product-review/README.md) · [优化排期](../initiatives/2026-12-15-forma-product/TASKS.md) | `src/editor/`、`src/application/`、`scripts/check-forma-review-index.py` |
| [UI 模块、需求与验收状态](ui/README.md) | 草案（逐条列示实测） | 2026-12-14 | 8 组、123 个模块、604 条需求。551 通过、43 未满足、10 待验。[第二轮 238 条](../evidence/2026-12-14/ui-audit/recheck/README.md)。[离线实拍与问题](../evidence/2026-12-14/ui-audit/index.html) | `src/editor/`、`src/runtime/`、`src/compiler/`、`electron/` |
| [检查、局部改稿与工程交付的一致性](DELIVERY-RELIABILITY.md) | 已实施并验收（指定样本） | 2026-12-14 | 开发模式只读、选区保护、颜色绑定、回写、移动原型滚动与输入、外部 React 源码 | `src/runtime/`、`src/editor/`、`src/agent/`、`src/infrastructure/`、`server/` |
| [Sketch 与 Figma 设计文件导入](DESIGN-FILE-IMPORT.md) | 已实施并验收（实测范围） | 2026-12-12 | 本地原生文件导入、Figma 组件状态与开关动效、换行间距和图标变量、Apple 两份原稿的结构核对及 1× 源端渲染验收 | `src/domain/`、`src/infrastructure/`、`src/editor/`、`electron/` |
| [Forma 与 Figma 功能面板编号及用户验收](EDITOR-PANEL-ACCEPTANCE.md) | 已实施并验收（历史范围） | 2026-12-14 | 61 个原始面板编号（新增 03.08–03.11、04.20–04.22、06.04、07.04、08.03–08.04）、Figma 对应入口、既有 50 面板深度对齐、实测截图及能力边界 | `src/editor/`、`src/runtime/`、`src/compiler/`、`electron/` |
| [多模型配置、能力识别与画布对话设计规格](AGENT-PROVIDER-AND-CANVAS-CHAT.md) | 已实施并验收（含受管 CLI 工作区回归） | 2026-12-21 | 文件内通知与缩放避让、选区就地改稿、对话转交、13 家主流供应商显式接入、五层模型能力真相源、大小模型分级路由配置、BYOK 图像生成插件页签、SSE 流式 `partial`/`route`、Code Connect 扫描路由、受管 CLI 权限和完工门禁、视觉评审配置边界，以及本机 Codex 无选区生成流程、单选改稿与采纳 | `src/agent/`、`server/`、`src/editor/ModelConfigModal.tsx`、`src/editor/ImageProviderConfigTab.tsx`、`src/editor/CanvasAgentBar.tsx`、`src/editor/AgentPanel.tsx` |
| [Forma Agent 原生工具调用与第三方 Skill 生态规格](AGENT-TOOLS-AND-SKILLS.md) | 已实施并验收（Phase 1） | 2026-11-24 | 三协议原生 Function Calling 闭环、原生工具、蓝图自动布局、影子提案查询与体检回执、组件覆写与非静默诊断、`agentskills.io` `SKILL.md` 开放标准三层渐进式披露、7 工具外部 MCP Server 与 Phase 2 MCP Client 蓝图 | `src/agent/adapters.ts`、`src/agent/forma-tools.ts`、`src/agent/skills.ts`、`server/skill-registry.ts`、`server/mcp.ts`、`src/editor/SkillsModal.tsx` |
| [AI 对话与画布实时生成](AGENT-LIVE-GENERATION.md) | 已实施并验收 | 2026-12-19 | 分段等待、思考与工具状态，按帧显示正文、本机结构化增量、并行草稿与画布跟随、停止与引擎边界 | `src/agent/harness/`、`src/editor/`、`server/managed-harness.ts` |
| [多页设计任务的执行与交付](AGENT-DESIGN-DELIVERY.md) | 首期已实施并验收 | 2026-12-12 | 自动续做、空白稿同时出图及两屏双向连线、2 至 4 路起稿与停止、请求上限、视觉复核和结果卡 | `src/agent/harness/`、`src/editor/agent/`、`server/` |
| [Forma Agent 生成引擎 V2 规格](AGENT-GENERATION-V2.md) | 已实施并验收（Wave 1 + Wave A & Wave B，v0.22.0） | 2026-12-21 | 369 枚 Lucide 矢量图标、安全摄影管线、HTML/CSS-to-Forma 沙盒与视觉自审、流式渐进上画布与大小模型分级路由、`DESIGN.md` 美术指导、3 方案探索、画布动态风格滑块、BYOK 生图/改图/抠图、Prompt-to-Interactive-App 活原型装配、画布 Touch Edit Pin 与截图/草图逆向重构 | `src/agent/`、`src/application/style-sliders.ts`、`src/application/canvas-pins.ts`、`server/image-pipeline.ts`、`src/editor/` |
| [Forma AI 组件库智能理解、混合装配与三维设计记忆规格](FORMA-AI-LIBRARY-AND-MEMORY.md) | 已实施并验收（Stage 1 & Stage 2 + Code Connect） | 2026-12-21 | 活体组件库三级分层、离线硬契约与增量 AI 说明书、HTML 插槽化原装实例混编与 Token 吸附、Blueprint 模块派生、项目空间历史需求档案、衍生模块回流，以及 Code-to-Forma 开源 Code Connect 双向同步与 `src/code-connect.json` 导出 | `src/agent/library-intelligence.ts`、`src/agent/code-connect-scanner.ts`、`server/code-connect.ts`、`src/editor/CodeConnectModal.tsx`、`src/editor/DevModePanel.tsx`、`src/compiler/component-project.ts` |
| [专业编辑与组件库发布](PROFESSIONAL-EDITING.md) | 已实施并验收 | 2026-11-21 | 文本图层原位编辑、位图裁切与调色、分支矢量、画布组件集、网格轨道与指定单元格、位图蒙版、文件字体、实例属性、跨文件发布、属性更名、容器外观断点和修订审阅 | `src/domain/`、`src/editor/`、`server/library-service.ts` |
| [组件库管理与内置多体系规范](COMPONENT-LIBRARY-MANAGEMENT.md) | 已实施并验收 | 2026-12-20 | 四大内置设计体系（iOS 与 iPadOS / Material Design 3 / Ant Design 5 / shadcn/ui，共 154 类组件 / 1,062 变体 / 26 模板）、资源面板 UI3 重构、组件库管理中心按文件启停、文档打包建库、`.fig`/`.sketch` 离线提取与安全卸载 | `src/design-system/`、`src/domain/library-packaging.ts`、`src/infrastructure/library-catalog-store.ts`、`src/editor/AssetsPanel.tsx`、`src/editor/LibraryManagerModal.tsx` |
| [设计师操作与 Figma 能力对照](EDITOR-PARITY-PLAN.md) | 草案 | 2026-11-21 | 按选区和任务核对、近期缺口、样例与关闭条件 | `src/editor/`、`src/domain/`、`src/compiler/` |
| [React 工程与改版更新](REACT-PROJECT-UPDATES.md) | 已实施并验收 | 2026-12-12 | 首次交付、独立组件、工程回写原稿、再次导出与冲突 | `src/compiler/`、`src/infrastructure/project-revision.ts` |
| [编辑器功能入口、图标按钮与悬停提示规格](EDITOR-UI-CONTROLS.md) | 已实施并验收（按条目） | 2026-12-21 | 多文件焦点与命令面板滚动、⌃G 与 ⌘G、圆角类型、液态玻璃、移动页面设备筛选及预览、标识与主题配色、线面图标、状态语义、AI 改稿与输入工具、设计助手引擎与多 Agent、短窗口停止与换行间距绑定、组件状态、多页计划与质检时间线、文件菜单版本日志、位图裁切、原型触摸与键盘输入、自动布局与画布直操、Wave A/B 风格滑块 / `DESIGN.md` / 多方案探索条 / AI 图像工作室 / Touch Edit Pin / 草图重构 / Code Connect 入口台账及全局 `TooltipHost` 协议 | `src/editor/TooltipHost.tsx`、`src/editor/design-system.css`、`src/editor/agent-wave-a.css`、`src/editor/agent-wave-b.css` 及各编辑面板组件 |
| [产品版本号规范与 Electron 桌面客户端架构规格](VERSIONING-AND-DESKTOP.md) | 已实施并验收 | 2026-12-19 | 蓝色几何标志与桌面图标同步、逐版项目日志、重要版本的产品摘要与补丁归并、四档版本升级与同步打包判定规则、自动化发版与只读挂载 DMG 验收流水线、`package.json` 单一版本源、Electron 架构与 `forma://app/` 协议、原生菜单防冲突策略 | `package.json`、`vite.config.ts`、`electron/main.mjs`、`electron/preload.cjs`、`scripts/release/` |
| [大型设计文件的资源、保存与恢复](LARGE-DESIGN-STORAGE.md) | 已实施并验收 | 2026-11-23 | SHA 资源、嵌入字体、流式原生文件、IndexedDB v3 分块与恢复 | `src/infrastructure/native-document.ts`、`src/infrastructure/storage*.ts` |

## 目录边界

- **`docs/specs/`**：长期生效的交互、UI、快捷键、控件与功能入口规格。
- **`docs/*.md`（根目录）**：架构约束（`ARCHITECTURE.md`）、子系统说明（`DESIGN-SYSTEM.md`、`MOBILE-LIBRARY.md`、`CANVAS-COVERAGE.md`、`AGENT-PROTOCOL.md`）、交接与实测验收（`HANDOFF.md`、`EDITOR-ACCEPTANCE.md`）。
- **`docs/requirements/`**：外部调研与原始研究目录（参考输入，不自动等同于已确认规格）。

## 编写与维护规则

1. **命名规范**：规格文件采用大写短横线英文名（`UPPER-KEBAB-CASE.md`），新建文件须同步登记到上表。
2. **必备元信息**：文档顶部注明**最近更新日期**、**状态**（`草案` / `已实施并验收` / `已废弃`）、**关联源码路径**与**验收方式**。
3. **代码同源**：规格中的属性名、像素尺寸、时序数值、色值、快捷键和禁用态说明须与代码一致；变更交互或控件行为时，在同一次任务中同步更新对应规格文档。
4. **实事求是**：涉及与 Figma 对齐的条目，明确区分「已实现」与「当前边界」，不得将计划中的能力写成已验收状态。

[多页设计的步数预算、停滞检测与续画](AGENT-GENERATION-V2.md#多页预算中断与续画v0241) 规定中断提示、完成页数和续画请求。

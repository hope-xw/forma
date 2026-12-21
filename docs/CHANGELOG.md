# Forma 版本更新日志

本文按发版时间倒序记录每个版本的完整更新内容、问题修复与兼容说明。产品内「版本日志」面板会展示面向设计师的精简摘要，日常小修补会归并到下一次重要更新中统一呈现。详细维护规范见[发布与归并规则](specs/VERSIONING-AND-DESKTOP.md#4-文件菜单里的版本日志)。

## 0.38.0 · 2026-12-21

- 效果区只列已添加的效果。加号和设置标题共用五种类型，支持单项显隐、移除、改值和撤销。阴影可以拖动或用 ⌥ ↑ / ↓ 排序。
- 填充、描边和渐变改用紧凑行与浮窗。保留变量、样式和隐藏状态，修复连续操作时焦点丢失导致的误删。
- 修复圆角类型文字压线、标题栏下方空隙和窄窗口菜单裁剪。修复 WebKit 玻璃取样、原生滑块和取消预览时的错位。
- 拆开文件存储、项目记忆和组件库的循环引用。分离领域、Agent、设计系统与宿主依赖，增加间接越层和生产分包回路检查。

## 0.37.0 · 2026-12-21

- 重排 Mac 原生菜单。窗口内 Forma 菜单与 ⌘K 可按分类查找组件库、原型预览、开发检查、React 导出和回写。
- 新增本机规则插件。内置尺寸检查与名称前缀，支持安装、授权、更新、停用和卸载。插件只处理选中的图层，无脚本和联网权限。
- 修正多文件、弹窗和输入框之间的命令焦点。改名确认前复核选区和授权，整批改名只需撤销一次。

## 0.36.0 · 2026-12-21

- 在 Mac 上用 ⌃G 切换布局参考网格，用 ⌘G 编组。切换文件时，后台标签不再接管滚轮和工具焦点。
- 画布助手按文件接收选区位置与会话通知，切换文档后忽略旧会话回调。组件库更换或取消订阅后丢弃过期结果。
- 原型画板缺失后可以恢复播放。预览和 React 工程共用原型交互、圆角及液态玻璃，片段交付列明所需依赖。
- 分离界面、事件控制和文件、网络、存储等服务，增加依赖、独立构建和多窗口回归检查。

## 0.35.0 · 2026-12-20

- 从 112 类组件、764 个变体和 23 套明暗页面起稿。在主屏、月历和工作空间中调节玻璃，预览后可交付为 React 工程。
- 在组件分类和页面筛选中选择「液态玻璃」。拖动流光或条纹预览背景，查看锁屏、程序坞和浮动工具盘的边缘折射。
- 从带日程小组件的 iPad 主屏、手机月历或主屏幕起稿。独立调整文件夹、通知角标和程序坞，拖动分层壁纸检查折射。
- 在「外观 → 圆角类型」选择常规、iOS 连续、超椭圆或自定义。四角半径、玻璃轮廓和导出描边随设计同步更新。
- 在实例属性中直接改发件人、文件名、价格和健康指标等内容。切换外观时保留已有覆盖。
- 在「效果 → 液态玻璃」选择常规或清透。面向 Safari 的玻璃随底图移动呈现弧边折射，明暗过渡更均匀，前景文字和操作区域保持清晰。
- 从工作台或资源面板打开完整原稿，试用引导登录、锁屏通知、日历表单、平板外观和主屏月历五组交互。

## 0.34.0 · 2026-12-19

- 在画布上选中图层，点「AI 改稿」就能描述要改的地方。回复停顿时，已写好的内容和当前进度都看得见。
- 从画布展开完整对话，草稿、引用和参考图可以一起带过去。
- 输入区更紧凑，点「+」添加参考图、选组件库或调整生成方式。
- 生成时能随时停止、回看步骤。多页任务可以继续未完成的页面，或撤回本轮。

## 0.33.0 · 2026-12-19

- 在属性栏操作时保护画布内容，组合尺寸与导出预览更准确。工作台和编辑器沿用 Forma 标识的蓝色。
- 在属性栏按退格或删除键不会误删图层，拖动调色、圆角或字体滑块时按 Esc 可取消。
- 更新编组尺寸会同步缩放子层。带阴影的素材和小数倍率的 SVG 可以在导出前核对尺寸。
- 切换原型动作时保留各自的设置，实例能继承更多交互。明暗主题下的选区、取色器和变量列表更容易辨认。

## 0.32.0 · 2026-12-19

- 收起四边保留各自数值，拖动后一次撤销。编辑器统一图标，八类控件可以直接设置初始状态。
- 切换图层会退出旧路径编辑，重置调色保留角度。删除前检查跨页变量引用。
- 原型动作确认后才写入，多个延迟按各自的时间执行。
- 区分旋转读数与操作、组件与实例、变量与样式。补齐明暗主题和窄栏下的反馈。

## 0.31.1 · 2026-12-19

- 工作台、编辑器、浏览器标签页和 Mac 应用图标统一使用新的蓝色几何标志。
- 标志会随深浅色界面切换，窗口变窄时会自动缩成小图标。

## 0.31.0 · 2026-12-19

- 属性栏里的选项和输入框更容易区分。窄窗口里也能看清图片角度、矢量选项和网格参数。
- 数值支持带百分号或角度输入，算式有误可以直接改。文本内容按 Esc 取消，按 ⌘ 或 Ctrl 加回车提交。
- 原型按条件显示联网和离线动作。取消条件前会提醒你哪些备用动作将被删除。

## 0.30.0 · 2026-12-15

- 在原型预览中保护一条点击流程。改稿后，找出第一次跳错的地方，只恢复跳转，保留新文案。
- 同页普通点按支持重新走查。导出附带检查文件的 React 工程，可在本机运行并导入本次回执。
- 删除文件可从最近删除恢复。导入默认另开，替换前保留原稿，切换文件遇到保存冲突时可先另存。
- 助手的联网参考只对本次发送有效，跨页返回后继续保护手改文字。

## 0.29.1 · 2026-12-14

- 原型预览和独立 H5 工程按画板记住滚动位置。勾选「重置目标滚动位置」时从顶部进入，返回时恢复原位置和按钮焦点，输入时不再重复重置。
- 未单设文字图层的输入框跟随容器宽度和设计字号，修复移动端右侧点按不聚焦、16 px 表单在 Safari 聚焦后意外放大的问题。

## 0.29.0 · 2026-12-12

- 空白设计稿可按并行上限同时起稿 2 至 4 页。共享计划和视觉规格，独立绘制，依次写入。每页一个明确按钮、最终回首页的点击流程在同一原型事务内连接。超出上限先画参考页，保留原稿和续做边界。
- 本机 Codex 的结构化增量用于选区回复和页面预览，兼容旧版命令行。处理 WebKit 的图层淡入尾帧回退。增加短窗口进度和停止入口，画布按任务适配视野，手动操作后不再跟随。
- 修复多页起稿拒绝合法 SVG 属性、图层编辑反馈不明、海报路径误缩放和表单确认页误报未填写。
- 修复多边形在 SVG、位图和 AI 复核图中的裁剪，校准分层图案的重叠、遮罩裁剪与对比度提示，保留不等距 Flex 布局和底部操作位置。
- 导入 Figma 后保留已验证的开关弹簧过渡、换行间距与空填充矢量图标的描边变量，覆盖编辑、重开、预览和 React 工程。
- 修复第一次点击原型时页面跳动、适应屏幕时设备外框显示不全和浏览器地址栏撑宽预览的问题。

## 0.28.0 · 2026-12-12

- 对话面板和画布快捷栏按帧显示增量，处理断流、回退、末包和减少动态效果。
- 区块在可见文本到达时更新，复用已有预览节点。一次到齐的内容沿用一次正式写入，新增图层分组呈现。
- 内置引擎和托管 Codex CLI 支持 2 至 4 路页面起稿、自动检查、独立取消和失败接续，协调任务负责统一写入和连线。
- 托管 Codex 在提交前校验账户可用模型。快捷栏可以在网关留空时使用已选的托管 CLI。
- 导入 Figma 的悬停和点击变体切换，支持修改触发器与目标，保留原有覆盖。预览和 React 导出复用组件状态，弹簧动效降级为即时切换并提示。

## 0.27.0 · 2026-12-12

- 开发检查模式拦截会改动设计的快捷键、菜单、拖入与延迟提交，保留开发状态和标注。
- AI 局改校验多选、图钉、锁定子树和会话内手改字段，完善页数和可见按钮文字的交付检查。
- 修复 React 回写的渐变转纯色、行高、流程起点及滚动丢失，提示重复页面模块间的冲突，保留跨页主题。
- 语义色卡支持绑定变量与仅应用色值，修复按钮内距、代码片段转义、数值单位和变量重名。
- 外部助手可生成自带运行时与资源的 React 工程，精简片段列明依赖。补齐原生导入、桌面面板和工程运行回归。

## 0.26.0 · 2026-12-11

- AI 设计助手和画布快捷栏实时显示模型返回的公开文字。阅读历史时暂停跟随，生成结束后保留正式答复。
- 内置模型提供分段工具参数时，同一区块可在写入前多次预览。两页独立更新，停止会清理临时画面，撤回仍以整轮为单位。
- 托管 Codex CLI 接入原生文字流，画面按工具调用更新。兼容只返回完整结果的引擎。

## 0.25.0 · 2026-12-11

- 多页任务自动换段并保留画布进度，符合条件的内置任务刷新后可继续。停止和明确用量上限均受尊重。
- 内置引擎新增可选双页起稿、画板分工状态及单页停止。使用经许可适配的设计指引，视觉复核可定位到具体图层。
- 按每条计划检查按钮、触发与目标。支持从对话下载实际设计稿及完整 React 源码，修复原型首页同时有跳转时的工程构建。

## 0.24.1 · 2026-12-03

- 修复选中空白 iPhone 16 后多页流程被限制为 10 轮且无法继续创建画板的问题。
- 连续 5 轮无进展时提醒模型，连续 8 轮自动停止。会话保存停止原因、质检状态和画板 ID，支持一键续画。

## 0.24.0 · 2026-12-02

- 内置引擎迁移至 Vercel AI SDK v7（ai-sdk-model.ts、design-plan.ts、agent-loop.ts、canvas-tools.ts）：支持 OpenAI-Compatible / Anthropic / Google 三协议与 DeepSeek DSML 恢复、非 SSE 200 JSON 兼容、动态按屏步数预算（3 屏 46 步）、屏间 HTML 历史自动压缩与空画板/连线 Completion Gate 硬拦截
- 新增 OpenDesign 范式本机 CLI 托管模式与独立回环 /mcp/harness（server/managed-harness.ts、server/mcp-harness-tools.ts、server/mcp-http.ts）：自动探测并托管 Claude Code / Codex CLI / OpenCode / DeepSeek dsh，采用每轮一次性 32 字节 Bearer 令牌与严格只读/工具白名单隔离，对外公开 /mcp 11 工具公共契约 100% 不变
- 全链路根治单字孤儿折行并新增 11 项 L1 确定性硬检与 L2 独立视觉 Critic（src/domain/document.ts、html-forma-sandbox.ts、html-to-forma.ts、compiler/react.ts、src/agent/qa/deterministic-qa.ts、visual-critic.ts）：对齐沙盒字体栈与 font-synthesis: none、保留 HTML 按钮四向 insets 且兼容旧按钮 8px、支持 textWrap nowrap 与全宽 CTA 铺满，单画板最多局部返工 2 轮
- 上线四层视觉资产路由与可控联网搜索（src/agent/asset-router.ts、iconify-client.ts、color-svg-templates.ts、image-providers.ts、media-assets.ts、server/image-pipeline.ts、server/search-providers.ts）：接入 Iconify 20w+、Recraft 原生 SVG、Gemini Nano Banana、阿里通义万相与同厂商对话 Key 自动复用，严控图库相关性 >= 0.45 废除错配兜底，并支持默认关闭的 BYOK Tavily / Brave / Exa 联网参考（0600 本机隔离 + SSRF 防护，冷启动 0 Agent 请求）
- 新增编辑器置顶多页计划条 DesignPlanBar、引擎切换器、联网开关、质检评分时间轴与设置面板（AgentPanel.tsx、AgentTimeline.tsx、ImageProviderConfigTab.tsx、ModelConfigModal.tsx）；完成独立只读 Codex CLI Code Review（12 项 P0/P1 清零），通过全仓单测 1,786/1,786、lint:arch 0 违规（as any 0/0）、65/65 真实浏览器 E2E、41/41 导出 React 工程与真实本机 Codex CLI 淘宝年货节 3 页全流程（3/3 完工、0 孤儿折行、189→1→189 单步撤销、导出 ZIP 独立构建 471ms 通过）实机验收

## 0.23.0 · 2026-12-02

- 新增 Design Agent Harness 核心与代理循环（src/agent/harness/agent-loop.ts、loop-guard.ts、context-manager.ts、skill-loader.ts、adapters.ts）：三协议原生流式思考与 DSML 实时抽取、单步空闲超时与 8s SSE 心跳、3 档反死循环护栏、非工具模型与首步 HTTP 400 自动降级，以及并发图片本地化
- 新增 8 项增量直落画布工具与双向回环沙盒桥接（src/agent/harness/canvas-tools.ts、server/agent-bridge.ts、server/agent-http.ts、electron/main.mjs、html-forma-sandbox.ts）：支持唯一空画板原地复用、逐区块沙盒实测高度回传与服务端有序 canvas_op 落画布，并确保 Electron forma://app 协议完整透传 X-Forma-Bridge-Token 与 harness/tool-result 路由
- 内置 AI 默认切换为 Direct-to-Canvas 与单步 TurnCheckpoint 撤销（src/application/agent-turn-history.ts、useDocument.ts、useAgentSession.ts）：移除末尾强制采纳弹窗与阻塞式生成后自审，整轮合并为 1 条 ⌘Z 历史并附带「撤回本轮」按钮，同时保留外部 11 工具 MCP 公共契约、A2A 审阅锁与本机 Codex 确认流
- 新增透明实时时间轴、Paper 风格画布蓝点施工 HUD 与持久化多轮会话（AgentTimeline.tsx、CanvasWorkingHud.tsx、SessionSwitcher.tsx、agent-session-store.ts、agent-harness.css）：移除底部常驻「本轮技能」抽屉改用 Skill L1/L2/L3 按需披露，每轮注入 Node Ledger 与 ManualEditDiff 保护手改图层并支持上下文自动/手动压缩
- 完成 2 轮独立只读 Codex CLI Code Review（Round 1 修复 9 项真实 P1 缺陷并补充 6 项回归单测，Round 2 复验清零），通过全仓单测 1,696/1,697（0 失败，1 跳过）、lint:arch 0 违规、14/14 真实 Chromium E2E（含新增 agent-harness）、3/3 独立导出 React 工程构建运行验证及 3 张深浅 2× Retina 实拍复核

## 0.22.0 · 2026-12-02

- 新增流式渐进上画布编译与确定性大小模型分级路由（model-routing.ts、streaming-parser.ts、adapters.ts）：局部改字/微调自动走同供应商快速路径，整屏/多屏通过 SSE event: partial 边生成边驱动沙盒预览上画布，未配置网关冷启动保持 0 次 /api/agent/* 请求
- 新增文档级 DESIGN.md 美术指导卡（design-direction.ts、DesignDirectionCard.tsx）、1 Prompt 3 方案并排探索（exploration.ts、ExplorationBar.tsx）与画布实时动态视觉风格滑块（style-sliders.ts、StyleSlidersPopover.tsx），支持留白密度/圆角/饱和度与主色倾向/排版风格无漂移实时调参、单步原子提交与组件实例保护
- 新增开放 BYOK 多模态生图 / 改图 / 抠图插件化管线（image-providers.ts、image-config-store.ts、image-pipeline.ts、ImageStudioSection.tsx、ImageProviderConfigTab.tsx）：支持 OpenAI、Flux、豆包、硅基流动、本地 ComfyUI 与自定义兼容端点，密钥仅存本机 0600 配置文件并强制 SSRF 防护，未配置云端生图时保留 44 张内置摄影并提供纯本地离线 PNG 去背抠图降级
- 新增 Prompt-to-Interactive-App 生成即活原型能力（interactive-wiring.ts、html-to-forma.ts、blueprint-compiler.ts、PrototypePlayer.tsx、compiler/runtime.ts）：支持声明式 data-forma-* 跳转、浮层、条件、动作与状态变量自动合成及 0 断链校验，生成后可立即试玩并 100% 同步到 React 导出工程
- 新增 Code-to-Forma 开源 Code Connect 双向代码同步（code-connect-scanner.ts、server/code-connect.ts、CodeConnectModal.tsx、DevModePanel.tsx、component-project.ts）：零外部编译依赖静态扫描本地 React/TSX/CSS/Tailwind/Storybook 仓库沉淀为带 codeConnect 映射与 aiGuide 的 Forma 组件库，严格防护路径穿越/软链逃逸/敏感目录，并在开发模式展示源码映射及随导出工程输出 src/code-connect.json
- 新增画布 Touch Edit 图钉/圈选局部批改（canvas-pins.ts、CanvasPinOverlay.tsx）与截图/手绘草图逆向组件库重构（vision-reconstruct.ts、SketchReconstructModal.tsx），严格遵守组件实例边界与视觉模型能力守卫；完成独立只读 Codex CLI 务实复审收口，通过全仓单测、架构门禁（0 违规、as any 1/1、!important 3/25）、13/13 真实 Chromium E2E（含新增 agent-wave-ab）、2/2 独立导出 React 工程运行验收及 4 张深浅 2× Retina 实拍核验

## 0.21.0 · 2026-11-30

- 在空白画布描述需求即可生成订单列表、详情、确认浮层和失败重试。
- 手改列表与详情后，可单独让 Codex 修改浮层，保留组件实例和设计变量。

## 0.20.0 · 2026-11-30

- 选中图层，在 AI 面板或画布中用自然语言修改文案、样式和跳转。
- 可先查看逐项改动，采纳后一次撤销。支持使用本机已登录的 Codex CLI。

## 0.19.2 · 2026-11-30

- 修正画布、预览和 React 工程在原始尺寸下的圆角与矢量边缘色差。

## 0.19.1 · 2026-11-30

- 钢笔草稿撤空后会保留上一笔设计修改。切换设计页会收起旧页的 AI 提案，返回后保留原有图层。

## 0.19.0 · 2026-11-30

- 在原稿的文件菜单选取改过的 React 工程，先核对差异，再写回可编辑图层。
- 回写位置、样式、图层顺序、实例覆盖、变量、交互和断点；支持撤销。
- HTML 转画板保留更多颜色、矢量、布局、复选框和响应式内容。

## 0.18.0 · 2026-11-28

- 新增跨平台零依赖系统字体扫描与解析模块（electron/system-fonts.mjs）及桌面端 IPC / Vite 回环仅限本机接口（electron/main.mjs、electron/preload.cjs、vite.config.ts），支持 48 MiB 预算与并发控制、单面 TTC 规范化提取（同时兼容 harfbuzzjs 与 opentype.js）以及基于 CSS 字体栈顺序的按字形自动回退；src/infrastructure/font-import.ts 与 text-outline.ts 全面支持 TTF / OTF / TTC / OTC / WOFF1 / 按需懒加载 WOFF2（wawoff2 独立分包不增大主入口），升级 UAX #14 中英换行与连字拆分，支持默认中文标题「让好设计，发生。」与中英混排一键转矢量轮廓并保持导出工程一致
- 新增统一视口自适应弹层钩子（src/editor/useAnchoredPopover.ts）与标准 Forma UI3 轻提示组件（src/editor/ToastHost.tsx），接入 ColorField、TokenBinding（变量/样式双弹层）、ComponentProperties（SlotSwapPicker）与 Inspector（高级字体设置）；实测 1440×900 / 1280×720 / 1024×600 / 1024×480 四档视口 × 256/280px 右栏共 40 组弹层用例严格满足 ≥ 12px 视口边距，ToastHost 锚定活跃画布顶部居中并动态避让弹层与底部工具栏；同步在 canvas-feel.css 归入 @layer panels（0 !important）并修复 Chromium 下 .editor-canvas 4px 滚动漂移
- 对右侧属性面板全部 15 个子面板与主 Inspector 开展全量缺陷清零：补齐 PrototypeInspector 次级规则 URL/过渡/变量编辑与 Escape/IME 保护；修复 DevModePanel 按文档/节点隔离备注草稿与 tablist 键盘导航；修复 ExportPanel 首字失焦与 batch-export.ts 路径漂移；修复 SelectionColors 纳入 tint/fillFromStyle 及稳定会话 key 防改色卸载取色器；修复 ImageInspector 异步换图竞态与滑块单步撤销；统一 GradientEditor / VectorInspector / ScalePanel / GridTracks / LayoutGuidesInspector / LayoutBreakpoints / SizeLimits 草稿校验与越界回滚；对齐 node.ts 与 scale-tool.ts 独立边描边上限至 100px；修正 PanelDivider 多 Tab 唯一容器 ID 避免跨标签跳宽，并全量接入外部 AI 提案预览保护与逐节点控制类型保留
- 同步强化底层图形与存储可靠性：src/domain/vector-outline.ts 引入精确 Paper.js 拓扑并集、106-bit 双双精度/精确十进制游标弧线求解与 OBB 分离轴分量分组（600 条分散折线耗时由 26.05s 压降至 ~10ms）；src/infrastructure/storage.ts 加固加载失败替换基线、资源字节实值核验、活跃代次零孤儿分片清理与可读分区单调代次分配（防陈旧标签覆写与损坏备份耗尽代次）
- 经 18 轮独立只读 Codex CLI 复审清零全部 P0/P1（正式签核 PASS — 0 P0 / 0 P1），通过全仓 1,570 / 1,571 单元测试（0 失败，1 跳过需浏览器原生 IndexedDB，净增 +246 项）、架构门禁（0 违规，as any 1/1，CSS !important 3/25）、24/24 真实 Chromium 静态预览 E2E（含新增 inspector-ux 与 storage）、canvas-phase2 导出 React 工程独立安装构建运行验收及 4 张深浅 2× Retina 视觉实拍人工复核

## 0.17.0 · 2026-11-27

- 新增统一画板/分区/组件标题组件（src/editor/ArtboardLabel.tsx）并与 Canvas.tsx 共用 beginNodeDrag 状态机：支持根画板、分区（.section-title-pill）、组件集、主组件、组件实例及分区内直接子画板拖拽移动、智能吸附、Shift 轴锁、Option/Alt 复制（clipboard.ts 完整克隆独立组件集及嵌套变体）、多选联动、基于最终几何的分区重挂、悬停外框、右键菜单与画布原位 IME 安全重命名；同步在 useEditor.ts、Canvas.tsx、CornerRadiusHandles.tsx 与 GridHandles.tsx 加固同步 previewRef 守卫，防止外部 AI 提案在 React 重渲染前被本地拖拽或改名误清
- 修正 Inspector.tsx 全部 6 枚对齐图标与 2 枚分布图标映射（left/center/right 对应 AlignStart/Center/EndVertical，top/middle/bottom 对应 AlignStart/Center/EndHorizontal，标注 data-align-id 与精确禁用原因提示）；在 editing.ts 与 actions.ts 统一各入口可用性校验，放行自动布局内 absolutePosition 绝对定位子图层对齐与自由拖拽，修复不等宽重叠分布端点移动与 firstChildOnTop 反序图层置顶顺序，并完善旋转/翻转/minWidth/Hug 子图层的组边界重算（commands.ts）
- 新增 50–150 屏远景画板智能 LOD 缓存与动静切换系统（src/application/board-lod.ts 零 React/DOM、src/editor/board-tile-cache.ts 分帧 Canvas2D 结构化绘制、src/editor/BoardLodTile.tsx Display P3 独立画布切换）：支持 0.38/0.42 滞回防闪烁、48 MiB / 180 项 LRU 预算、4 ms/帧时间片调度、完整分支签名原地失效与保守图形保活（布尔/蒙版/阴影/混合/半透明叠加/未裁剪大路径保活），在 128 屏 8,288 层复杂基准中将初始 DOM 节点由 8,288 降至 128（-98.5%）、导入耗时由 1,281 ms 降至 1,054 ms、堆内存由 88 降至 64 MiB、平移 85 帧 rAF 17ms 零掉帧
- 新增高级矢量编辑与原地轮廓化能力（src/domain/vector-path.ts、src/domain/vector-outline.ts、src/infrastructure/text-outline.ts、src/editor/VectorEditor.tsx、src/editor/VectorInspector.tsx）：支持屏幕空间多锚点框选、Shift 增减、⌘A 全选、批量拖拽/微调/删点/平滑与 Bend 弯曲工具（Option/Alt 临时弯曲 + 单击切换平滑/尖角）；新增描边轮廓化（含虚线百分比/严格 CSS 空白与数字语法校验、O(1) 视口无关弧线预检缓存）与文字转轮廓（⇧⌘O，支持 sourceTextShape 与 doc.fonts HarfBuzz glyphToPath 及全 Unicode RTL/Bidi 保护），通过原地 convertToVector 事务保留稳定 ID、入站原型引用与图层序
- 通过 6 轮独立只读代码复审清零全部 P0/P1（PASS 0 P0 / 0 P1），新增 260 项单元测试（全仓 1,324/1,325 通过，架构 0 违规，as any 1/1，CSS !important 3/25），18/18 项真实 Chromium E2E（含新增 canvas-phase2）、canvas-phase2 导出 React 工程独立安装构建运行验收及 4 张 2× Retina 视觉实拍全部通过

## 0.16.0 · 2026-11-27

- 新增零 React 高频相机频道（src/application/canvas-camera.ts，CameraChannel rAF 实时驱动 DOM/Canvas + 72ms 停稳防抖回写 React）与纯领域网格桶空间索引（src/domain/spatial-index.ts，万层点命中 184→4.50µs、最小容器命中 229→4.87µs、视口根查询 69.6→1.37µs），将画布缩放域由 5%–800% 扩展至 2%–6400%（src/domain/geometry.ts）
- 新增画布直接操控体系（src/application/canvas-handles.ts、CornerRadiusHandles.tsx、AutoLayoutHandles.tsx）：支持矩形/画板/按钮四角圆点直拖（统一 / Option 单角 / Shift 4px 步进）与 row/column 自动布局粉色内边距/间距直拖（单边 / Option 对称 / Option+Shift 四边同步 / Shift 4px 步进），严格守卫组件实例、锁定、space-between、容器断点与双插序变量绑定，并通过 geometry-preview.ts 快路径将 8,320 层复杂稿预览延迟降至 0.030 ms P95，松手单步原子提交并支持 ⌘Z 撤销
- 新增单层高 DPI Canvas2D 覆盖层（CanvasOverlayHud.tsx）与右下角玻璃态画布小地图（CanvasMinimap.tsx、minimap-layout.ts、canvas-feel.css 全部归入 @layer panels 零 !important）：呈现高倍像素网格、带起止截线的增强吸附红线与旋转包围盒 Alt/DevMode 测距；小地图支持 ⇧M / 顶栏按钮 / 视图菜单切换、点击瞬移、蓝框零跳变拖拽与方向键平移，常规小稿与短窗口默认折叠、单页 >= 6 根画板且画布 >= 1080×540 自动展开
- 同步接入 Canvas.tsx、CanvasRulers.tsx、VectorEditor.tsx（直播世界矩阵修复缩放锚点漂移）与 ViewOptionsMenu.tsx；新增 52 项专项单测（全仓 1,064/1,065 通过）、canvas-pro-feel 端到端与 React 导出独立运行验收及 2× Retina 双主题视觉实拍归档

## 0.15.0 · 2026-11-27

- 新增纯 Node 零 DOM 共享运行时能力层（server/runtime-capabilities.ts），提供 list_open_tabs、render_artboard_preview（离线 SVG 渲染图）、export_react_code（真实 Forma 编译器输出 React/TSX/CSS Tokens）与 delegate_design_task 4 项高阶能力
- 基于 @modelcontextprotocol/server v2.4.0 新增 MCP Streamable HTTP 适配器（server/mcp-http.ts，/mcp）并与 server/mcp.ts stdio 共用 11 工具工厂（server/mcp-tools.ts）；升级 server/agent-sessions.ts 为持久化跨 Tab 同步桥（PUT /sync、proposal/ack、只读权限、审阅/自动落画布策略与客户端遥测），Electron 桌面端自动回传真实回环 endpointBase 消除源码依赖
- 新增标准 Linux Foundation A2A Server（server/a2a-protocol.ts、server/a2a-server.ts），暴露 GET /.well-known/agent-card.json 与 POST /api/a2a（message/send、message/stream SSE、tasks/get、tasks/cancel、tasks/list、tasks/resubscribe），实现离线审校/React 导出以及 input-required 人机协同画布精修与最终产物回传闭环
- 新增纯应用层外部连接模型（src/application/external-bridge.ts）、产品化零配置连接中心（IntegrationsModal / ExternalAgentSession）与顶栏轻量收件箱浮层（AgentInboxPopover，@layer panels 零 !important），支持受信任自动落画布与单步 ⌘Z 撤销，未连接时冷启动仍保持 0 次 /api/agent/* 请求

## 0.14.0 · 2026-11-27

- 新增纯应用层多文件 Tab 状态机（src/application/workspace-tabs.ts，含 20 项单测）、36px 顶部 Tab 栏（WorkspaceTabBar.tsx / workspace-tabs.css，@layer panels 零 !important）与顶层多 Tab 协调容器（WorkspaceShell.tsx），默认首位固定不可关闭「工作台」Tab 并同步 History API 与 localStorage 会话恢复
- 打通四大入口统一入 Tab 与去重聚焦：工作台首页卡片/样例/快速起稿（并显示「已打开」徽标）、左上角 Forma ▾ 菜单新增「最近打开 ▸」子菜单（RecentFilesSubmenu.tsx）、本地文件打开/拖放、编辑器内 + 新建 / FileBrowser / 外部设计导入（onImported）均无刷新打开或聚焦已有 Tab
- 实现单活画布 + 卸载前自动 flushSave() + 视图快照（页面/选区/视口相机）还原 + AI 流式/MCP 配对后台 hidden 保活池，并隔离非活跃保活 Tab 的全局键盘快捷键与剪贴板事件
- macOS Electron 桌面端启用 hiddenInset 融合标题栏（trafficLightPosition: { x: 14, y: 11 }），通过 FIFO 队列与 forma:open-file-in-tab IPC 将访达双击与 ⌘O 送入当前活跃窗口新 Tab，并补齐 ⌘T / ⌘N / ⌘W / ⇧⌘T 原生菜单动作与 openInNewWindow / closeCurrentWindow 受控 IPC

## 0.13.0 · 2026-11-27

- 全新全屏工作台首页：默认启动（/）进入独立懒加载的全屏工作台首页（WorkspaceHome），支持最近打开、全部文件、未归类草稿、项目空间管理、强视觉「+ 新建设计」主按钮与四类快速起稿卡片；带 ?file= / ?example= / ?editor=1 深链与系统双击文件仍直达编辑器，编辑器顶栏新增「工作台」返回与「+ 新建」按钮
- 原生 .forma 容器格式与桌面直接保存：新增 forma/package v1 ZIP 格式（manifest.json、document.json 或万层分块 document.parts.ndjson、preview.svg 与原始二进制 assets/images/*、assets/fonts/*，图片字体样本实测减重 61.5%），完全兼容读取历史 .forma.json；macOS 桌面端支持绑定已打开/保存路径实现 ⌘S 原子原地保存与 ⇧⌘S 原生另存为
- 修复跨文件/重启模型连接丢失缺陷：通过非敏感本地配置标记与桌面端零网络磁盘配置探测实现已配置模型自动水合，解决新建或切换设计文件后重复提示「未连接模型」的问题，同时严格保持未配置环境的 0 次 /api/agent/* 请求
- AI 创作流净化与独立 MCP 弹窗：彻底移除「创作设置」浮层、底层生成引擎下拉与禁用态视觉优化开关（视觉模型自动自审，纯文本模型静默跳过）；目标组件库内联至输入栏并自适应窄栏排版，设计技能管理移至 AI 顶栏直达，外部 MCP 配对与高级 JSON 事务导入抽离至独立保活弹窗 IntegrationsModal

## 0.12.0 · 2026-11-26

- Forma AI 体验重构：左侧 AI 面板升级为满高三段式设计师对话工作区，高级偏好与外部 MCP 接入收纳至底部「创作设置」浮层，去除重复未配置引导、裸坐标与内部协议术语，同步打磨画布内联对话条
- 分层错误边界与空画布引导：新增 ErrorBoundary 隔离顶层/侧栏/画布/属性/弹窗故障并提供防丢稿 .forma.json 应急导出；空白文件居中提供非阻塞「开始你的新设计」快速开始卡
- 桌面/Web 心智与导航打磨：桌面客户端保存状态显示「已保存到本机」并移除 IndexedDB 研发术语，画板预设统一为全中文分组，左侧导航栏以细分隔线区隔主视图与工具入口
- 工程架构与样式治理：迁移纯领域模块与纯 SVG 序列化、抽离零 React 依赖的 AI 应用层并上线 npm run lint:arch 门禁；全面落地 5 级 CSS @layer 架构，!important 从 223 降至 3；主入口 JS 体积经懒加载与 vendor 分包缩减 53.3%

## 0.11.0 · 2026-11-26

- **新增**：上线 **Forma AI Stage 2 · 轻量项目空间（Project Space）**——升级「本机文件」弹窗（`FileBrowser`）为两栏项目空间管理，支持项目新建、重命名、安全删除（释放文件回未归类草稿，不删设计文件）及默认组件库绑定；未归类草稿默认按 `file:<fileKey>` 独立隔离记忆，归入项目后单稿档案自动随迁至 `proj:<projectId>` 并实现同项目多稿共享；编辑器顶栏实时显示所属项目徽章。[Forma AI 组件库与记忆规格](specs/FORMA-AI-LIBRARY-AND-MEMORY.md#四轻量项目空间历史需求记忆与衍生模块回流stage-2已实施并验收)
- **新增**：上线项目级《历史需求档案（`DesignEpisode`）》离线沉淀、管理与 L2 召回——采纳侧栏或画布 HUD 提案自动沉淀结构化档案（画板清单、复用组件计数、自建模块、已确认决策、中英混合关键词与清洗后 SVG 缩略图），零模型网关时也可在「历史需求档案」抽屉手动归档当前画板、搜索、置顶（100 条作用域上限置顶保护）与删除；侧栏与画布 `@` 菜单新增「历史需求」标签页，`rankProjectEpisodes` 按 `Project × Library` 确定性混合召回并在服务端挂载 `search_project_episodes` / `get_episode_details` 只读工具。
- **新增**：打通衍生模块一键回流组件库闭环（`PromoteModuleModal`）——支持从画布右键菜单、左侧资源面板与 AI 应用后操作栏一键将模块沉淀至项目衍生库（`proj-lib-<id>`）或自定义组件库（严格保护四大官方内置只读库），自动推断资产层级、合并样式/变量/字体/图片依赖、递增修订号并增量刷新目标库 `aiGuide` 说明书（严格保留 `<!-- forma:custom-notes -->` 手写备注），同步写入工作区仓库供跨文件复用，支持可选原地替换为受保护实例与单步 `⌘Z` 撤销。
- **加固**：新增独立 `forma-project-memory-v1` IndexedDB 存储与 `forma-workspace-libraries-v1` v2 独立围栏仓；在 `storage.ts` 引入每文件 `lifetimeToken`、单调 `replacementEpoch`（覆盖整稿导入、页面样例重载、失败恢复与跨替换边界 Undo/Redo）以及与文档写删串行化的 2PC 提交授权协调器，前置校验损坏分片头保障历史版本可恢复，新增 **+300 项**单测（全仓 **895 / 896** 通过，1 项跳过需浏览器原生 IndexedDB）。

## 0.10.0 · 2026-11-25

- **新增**：落地四大离线内置成熟设计体系与「组件库管理中心（⌥3）」——保留 Forma Mobile（iOS，44 组件 / 290 变体 / 4 模板），新增 Material Design 3（Android，18 / 136 / 2）、Ant Design 5（Web 中后台，20 / 156 / 2）与 shadcn/ui（现代 SaaS，16 / 104 / 2），合计 **98 类组件、686 个明暗变体、10 套整页模板**；支持按文件启停、跨页实例引用保护卸载（`removeLibrary`）、文档主组件一键打包、工作区跨文件持久化及独立离线 Worker 从 `.fig` / `.sketch` 直接提取组件库。[组件库管理规格](specs/COMPONENT-LIBRARY-MANAGEMENT.md) · [验收记录](EDITOR-ACCEPTANCE.md#2026-11-25-资源面板-ui3-一致性重构与四大成熟组件库管理体系验收)
- **优化**：重构左侧「资源」面板（`AssetsPanel`）布局与 UI3 深浅双主题体验，根治容器高度错位、Grid 空白拉伸、色块黏连与缩进偏移（1280×650 短窗口缩进误差 `0 px`、色块行高 `28 px` / 间距 `14 px`），支持点击规范色卡直接应用或复制 HEX、点击字阶一键应用样式。
- **新增**：上线 **Forma AI Stage 1** 组件库深度理解与混合装配闭环——建立兼容导入与原生自建的活体三级资产分层（`page` / `block` / `component`）、离线硬契约 Manifest 与增量可编辑「AI 说明书」（保留自定义区段备注）；打通 HTML-First 原装组件插槽（`<div data-forma-component>` 水合受保护原生 `Instance` + 新模块目标库 Token 自动吸附）、Blueprint 模块外框显式拆解派生（`adapt`）与主流程横向 / 异常态纵向多画板矩阵单步撤销；新增目标组件库选择器与复杂多页需求「1 轮范围确认卡 → 零打断一次性生成 + 逐板视觉自审」，并前置预留三维记忆作用域契约（`memoryScope`）。[Forma AI 组件库规格](specs/FORMA-AI-LIBRARY-AND-MEMORY.md) · [Stage 1 验收](EDITOR-ACCEPTANCE.md#2026-11-25-forma-ai-组件库智能理解混合装配与前置收口stage-1验收)
- **加固**：收紧本地 Agent HTTP 严格同端口回环 Origin 策略；桌面端默认直连应用内嵌随机端口 `agent-service.mjs` 并将端口编码至 `FORMA_SESSION` 以实现无缝 MCP 配对；新增「版本升级分级与同步打包规则」及自动化发版与只读挂载 DMG 验收流水线（`release:assess` / `release:check` / `release:verify-dmg` / `release:run`），支持无 Git 与 Git 双基线探测、事务回滚恢复、离线缓存预检及完整 DMG / ZIP / blockmap / ASAR / 离屏应用实机验签。[版本与发版流水线规格](specs/VERSIONING-AND-DESKTOP.md#5-版本升级判定与同步打包规则)

## 0.9.0 · 2026-11-24

- **新增**：推出 AI 生成引擎 V2——新增「现代精排（HTML-First → Forma 原生可编辑图层）」双引擎与零脚本排版沙盒，内置 **369 枚**零依赖 Lucide 矢量图标、精选商业摄影安全本地化入库（含 SSRF 白名单校验与离线纹理兜底）以及毛玻璃、连续曲率圆角、多层投影与内联 SVG 材质表达；新建整屏直接生成高完成度可手改画板，选中局部改图继续走蓝图原子事务与组件实例覆写。[V2 规格](specs/AGENT-GENERATION-V2.md) · [V1 → V2 实拍对比](evidence/2026-11-24/ai-benchmark-v2/REPORT.md)
- **新增**：上线多模态「视觉自审精修」闭环（`POST /api/agent/critique`），支持识图模型在编译初稿后自动截取画布真实 PNG 回看并执行 1 轮定向视觉精修，侧栏与画布快捷条新增生成模式切换与自审开关，取消或失败时保留初稿预览与单步撤销。
- **新增**：全面升级三协议原生多轮 Tool-Calling 引擎（扩展至 13 大内置工具）与第三方 `SKILL.md` 开放标准生态；新增「管理设计技能」弹窗、社区目录/CSV/根目录伴随文档安全索引、纯 TypeScript 离线检索工具 `search_skill_resources` 与三级兼容分级徽章（实测覆盖 9 款开源设计 Skill、52/52 本地资源索引）；外部 MCP Server 同步扩展至 7 个工具。[工具与 Skill 规格](specs/AGENT-TOOLS-AND-SKILLS.md) · [社区 Skill 评测](evidence/2026-11-24/ai-benchmark/REPORT.md)
- **重构**：多模型接入改为「先选供应商 → 再填凭证 → 连接确认真实模型与能力」显式流程，移除通用 `sk-` 密钥猜测高亮与跨厂商并发盲扫；建立五层模型能力真相源，实时解析 DeepSeek / OpenRouter / Gemini / Ollama `/models` 元数据（修复 `deepseek-flash` 被误标为 64K 仅文本的问题），支持一键刷新、按模型手动覆写能力及 DeepSeek 偶发 DSML 工具文本泄漏自动恢复。[模型配置规格](specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md)

## 0.8.4 · 2026-11-24

- **优化**：重构设计文件导入预检与查看报告面板，默认按「字体与排版 / 材质与样式 / 组件与覆盖 / 布局与矢量 / 其他」分组折叠展示，将颜色变量、共享样式、组件变体与文档全局键映射为可读名称（消除裸 UUID 与底层类名），支持跨页点击定位图层；明确识别并拦截 FigJam 与 Figma Slides 文件。
- **新增**：属性面板支持移除已导入的 Sketch「整体着色（Tint）」并可一步撤销；大型组件库（候选 > 40）的实例替换与公开插槽切换升级为即时搜索弹层并隐藏内部辅助插槽组件；空选区右栏将 Figma `sourceArchived` 归档样式收起至独立分组；画布支持直接拖放 `.forma` / `.forma.json` 原生文件。
- **修复**：加固 Sketch 与 Figma 导入器对越界样式/几何、空路径、超长/空白名称、失配 `symbolID`、Figma 已删除节点（`REMOVED`）、非分区内嵌套 `SECTION` 及超大组件库/插槽内容的边界收敛；大文件分块存储阈值收紧至 16 MiB / 10,000 层 / 2,000 条诊断，重开后首次局部编辑复用已校验资源缓存，`backup()` 双代快照独立容错，桌面端重载释放挂起文件句柄。[复核与加固验收](EDITOR-ACCEPTANCE.md#2026-11-24-sketch-与-figma-兼容复核加固)

## 0.8.3 · 2026-11-23

- Sketch 导入使用文件内字体排版，保留可编辑文字、连续圆角、复合路径和多层阴影。修复 Apple 原稿中封面标题、深色按钮与键盘材质的显示。
- Figma 导入保留组件变体、插槽覆盖、图层名称、负间距、蒙版作用范围与叠加填充的颜色变量。已按原始节点逐项核对两个 Apple 大稿的层级与引用。[源端对照与回归](EDITOR-ACCEPTANCE.md#apple-原稿双格式复验)

## 0.8.2 · 2026-11-23

- **优化**：版本日志面板改为在标题旁展示当前运行版本，每条更新记录均标注对应的发布日期；重新梳理并优化了全版本日志的文案表述与分条排版，提升可读性。
- **维护**：补齐自 v0.2.0 起各历史版本的发布日期与详细记录，并完善发布校验与界面回归测试，确保小修补版本自动归并到下一次公开更新。[本次验收](EDITOR-ACCEPTANCE.md#文件菜单版本日志)

## 0.8.1 · 2026-11-23

- **新增**：大幅提升大文件导入能力——Sketch 与 Figma 文件导入上限提高至 256 MB，Forma 原生文件最高支持 512 MB，桌面端支持分块传输大文件。实测可完整预检并导入 Apple iOS 27 Sketch 原稿（36 页、1,919 个主组件、4,798 个实例）。
- **新增**：点击文件菜单底部的版本号即可打开本地版本日志弹窗，支持键盘滚动浏览、`Esc` 关闭以及焦点返回。
- **优化**：大文档的本地保存、快照恢复、备份与 React 工程导出全面支持分块读写与资源去重，兼容旧版小文件。[分块协议与兼容边界](specs/LARGE-DESIGN-STORAGE.md)
- **修复**：完善大型 Sketch 原稿中 PNG、单页 PDF 转图、嵌入字体与特殊符号图层名的导入支持，修复封面填色遮挡、色板顺序、开关朝向与实例尺寸等显示问题（复杂玻璃材质、文字与阴影渲染仍有细微差异）。[原稿、逐项核对及视觉边界](EDITOR-ACCEPTANCE.md#2026-11-23-apple-ios-27-的-sketch-原档)

## 0.8.0 · 2026-11-22

- **新增**：支持原生导入本地 `.sketch` 与 `.fig` 设计文件。可通过 Web 文件菜单、文件管理器、拖拽到画布或 macOS「打开方式」导入；导入前会先展示兼容性预检报告，确认后创建独立的可编辑副本，报告支持保存、检索与下载。
- **新增**：Sketch 导入自动还原页面、主组件（Symbol）、实例覆盖、共享样式、颜色变量与图片；Figma 导入自动还原图层层级、组件与变体、变量模式及共享样式，本机缺少字体时可尽量保留原字形轮廓显示。
- **修复**：修正填充与描边复用同一样式时的同步更新问题，以及描边在自动布局中的占位计算；打通导入后编辑、保存重开、原型预览到独立 React 工程导出的完整流程。[格式与降级项](specs/DESIGN-FILE-IMPORT.md) · [本版验收](EDITOR-ACCEPTANCE.md#080--sketch-和-figma-原生文件导入)

## 0.7.1 · 2026-11-22

- **优化**：精简画布顶部工具条与右侧属性面板，按使用频率收拢布局、填充、描边、效果与导出控件，常用属性一屏直达；图层类型筛选改为在搜索或启用时展开，减少界面干扰。
- **新增**：右侧属性面板新增快捷 AI 入口，无论是空选区、单选还是多选图层，点击即可唤起画布对话，自动保留当前选区并给出对应场景的提示词。[控件清单与交互](specs/EDITOR-UI-CONTROLS.md#071-界面去噪右栏-figma-ui3-单屏密度与任意图层-ai-快捷入口)

## 0.7.0 · 2026-11-22

- **新增**：接入 13 家主流大模型供应商，支持自动能力探测与协议适配；在画布按 `⌘↵` 即可通过自然语言改稿，先实时预览效果再决定采纳、继续调整或丢弃，采纳结果支持一步撤销，密钥仅保存在本机服务中。[模型与画布对话](specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md)
- **新增**：补齐多项专业设计与协作工具——包括分区（Section）、比例缩放、铅笔、切片与批量导出、线框与像素网格视图、布局参考网格、多行导出预览、设计规范检查、画布评论以及开发检查模式（Dev Mode）。[面板台账](specs/EDITOR-PANEL-ACCEPTANCE.md)
- **新增**：扩展样式与原型能力，支持角度渐变与菱形渐变、取色对比度检查、图片旋转与四边裁切、设备外框、画板预设及多触发原型交互。

## 0.6.5 · 2026-11-21

- **修复**：改为在图层原位置直接编辑文字，修复双击画布文字进入编辑时向右下偏移跳动的问题，完整保留原有的对齐方式、换行、富文本样式与画布变换。
- **修复**：修正多行文本末尾空行的光标定位，确保连续回车输入、自动尺寸、保存重开与原型预览保持一致。[文字编辑复现与复测](EDITOR-ACCEPTANCE.md#065-文本图层原位编辑)

## 0.6.4 · 2026-11-21

- **新增**：支持直接在画布上裁切图片、设置图片平铺，以及无损调节亮度、对比度与饱和度，所有调整均不破坏原图。
- **优化**：图像透明度蒙版与亮度蒙版统一按位图本身取样，在编辑画布、原型预览与导出的 React 工程中保持一致。
- **修复**：H5 原型播放能够区分触屏点击与鼠标悬停，避免移动端误触悬停状态；关闭嵌套浮层后，焦点准确返回至原触发按钮。[编辑与原型输入验收](EDITOR-ACCEPTANCE.md#064-位图编辑与原型输入)

## 0.6.3 · 2026-11-21

- **优化**：重构右侧属性面板的自动布局控件，按自由、横排、纵排与网格模式分别展示对应项，修正对齐矩阵下沉与间距错行问题。
- **优化**：四边内边距调整为紧凑两行排布，支持在统一值与四边独立值之间切换；混合选区仅修改指定方向，锁定与受保护图层自动禁用对应输入。[布局控件与实测](EDITOR-ACCEPTANCE.md#063-属性栏布局)

## 0.6.2 · 2026-11-21

- **新增**：文件管理器补齐重命名、复制、删除与键盘导航；支持拖动页面排序，并可从资源面板连续拖入组件；变量与样式面板支持浮动展开，调整时可同步在画布上点选图层。
- **新增**：原型连线支持选中、修改目标、断开与撤销；原型预览新增「适应宽度」与「原始尺寸」切换。
- **修复**：修正多选混合属性失焦时误写的问题，补齐属性锁定、八位 HEX 透明度、取色拖动松手提交、选区渐变与投影替换，并修复倍数 SVG 导出尺寸偏差。[逐项改动、复测与剩余差异](EDITOR-ACCEPTANCE.md#062-面板复核)

## 0.6.1 · 2026-11-20

- **新增**：设计文件支持 sRGB 与 Display P3 两种色域配置，区分「指定色域」与「转换颜色」模式，支持设置新文件默认色域，旧文件默认保持 sRGB。
- **新增**：导出 React 工程时可选择跟随文件色域或单独指定，并保留位图原有的色彩配置文件字节与可重开的原生设计稿。[颜色配置与导出验收](EDITOR-ACCEPTANCE.md#文件色域与位图交付)

## 0.6.0 · 2026-11-20

- **新增**：矢量编辑升级为矢量网络，路径支持共享锚点与开放分支，封闭区域可分别填色，拖动共享节点时相连线段同步跟随，保存与导出后保持完整结构。
- **新增**：支持在画布上直接创建双轴组件变体集，按变体维度排列并拖入已有主组件，撤销重做与跨文件库更新均保留既有实例关联。[矢量与组件集验收](EDITOR-ACCEPTANCE.md#2026-11-20--060-分支矢量与画布组件集)

## 0.5.1 · 2026-11-20

- **新增**：多选图层支持调整投影顺序并支持一步撤销；桌面端接入外部 Agent 会话，可审阅、应用并撤销提案。
- **修复**：将 iPhone 16 画板预设修正为 `393 × 852`（保留 iPhone 13/14 原尺寸），修复中文字重切换后的自适应宽度计算以及代码弹窗按 `Esc` 关闭后的焦点返回问题。[面板逐项验收](EDITOR-ACCEPTANCE.md#2026-11-20--051-功能面板逐项验收)

## 0.5.0 · 2026-11-20

- **新增**：容器支持按宽度断点覆盖填充、圆角与透明度，嵌套容器可各自独立响应尺寸变化。
- **新增**：已发布的组件属性支持安全重命名；订阅文件更新组件库后仍能保留各自修改过的实例文案，再次导出的 React 工程兼容既有业务属性名。
- **优化**：跨页原型路由与嵌套浮层关闭后支持逐层恢复焦点，并完成 macOS 安装版的中文拼音输入、撤销重做与重开验证。[桌面设计与工程交付](EDITOR-ACCEPTANCE.md#2026-11-20--050-桌面设计组件升级与工程交付)

## 0.4.0 · 2026-11-20

- **新增**：支持跨文件发布与订阅主组件库，并可按需逐项接受升级，本机发布服务重启后原订阅地址依然可用；组件实例支持公开属性与嵌套实例替换。
- **新增**：网格布局支持逐条编辑轨道与指定单元格；新增位图透明度蒙版、亮度蒙版、嵌入字体、可变字体轴与局部文字特性。
- **新增**：支持在空白文件中全程通过键盘创建画板与编辑图层。[编辑与发布协议](specs/PROFESSIONAL-EDITING.md) · [本版验收](EDITOR-ACCEPTANCE.md#2026-11-20--040-桌面设计与交付)

## 0.3.0 · 2026-11-20

- **新增**：支持基于已有 React 工程 ZIP 增量更新设计，保留手写业务文件与回调，生成文件出现冲突时会明确提示；导出的组件可直接被手写业务页面引用。[工程更新协议](specs/REACT-PROJECT-UPDATES.md)
- **新增**：网格支持固定行高、跨行以及按容器宽度自适应列数与间距；渐变色标支持绑定颜色变量；侧边栏支持拖拽调宽，新增深层图层搜索与跨页原型目标定位。
- **新增**：支持导入组件库修订，升级前可审阅受影响的实例并保留主动覆盖；修复继承的原型目标在更新时被误判为覆盖的问题。[逐项场景](EDITOR-ACCEPTANCE.md#2026-11-20--030-历史验收)

## 0.2.1 · 2026-11-20

- **新增**：固定列网格的子图层支持跨列排布。
- **优化**：窄窗口下可自由切换左右侧栏并保留当前选区，确保导出入口始终可达。
- **修复**：修复多选不同颜色图层时色相或透明度互相覆盖的问题、样例首次保存重开与主题恢复异常、外部提案配对会话恢复，以及 macOS 同时打开多个文件时的窗口归属问题。[反馈、样例与独立工程复测](EDITOR-ACCEPTANCE.md#2026-11-20--021-验收)

## 0.2.0 · 2026-11-20

- **新增**：发布首个 Apple Silicon macOS 桌面安装包，与 Web 端共用统一版本号，支持原生菜单、本地设计文件与多窗口管理；内置双页 Aura SaaS 与营销设计样例。
- **优化**：统一工作区七大区域的图标入口与悬停提示；引入本地存储连接缓存、增量场景索引、布局缓存、拖拽吸附与离屏画板裁剪，显著降低复杂大文档的画布拖动耗时。[版本基线](specs/VERSIONING-AND-DESKTOP.md#2-当前版本与里程碑基线) · [历史性能数据](HANDOFF.md) · [当日构建](../release/Forma-0.2.0-arm64.dmg)

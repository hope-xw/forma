# 编辑器功能入口、图标按钮与悬停提示规格

- **最近更新日期**：2026-12-21
- **状态**：已实施并验收
- **关联源码**：[AgentPanel.tsx](../../src/editor/AgentPanel.tsx)、[CanvasAgentBar.tsx](../../src/editor/CanvasAgentBar.tsx)、[agent-workspace.css](../../src/editor/agent-workspace.css)、[TooltipHost.tsx](../../src/editor/TooltipHost.tsx)、[ui3-theme.css](../../src/editor/ui3-theme.css)、[canvas-feel.css](../../src/editor/canvas-feel.css)、[agent-wave-a.css](../../src/editor/agent-wave-a.css)、[agent-wave-b.css](../../src/editor/agent-wave-b.css)、[Inspector.tsx](../../src/editor/Inspector.tsx)、[Canvas.tsx](../../src/editor/Canvas.tsx)及各编辑器区域组件
- **图标源码** [icons.tsx](../../src/editor/icons.tsx) · [layer-icon.tsx](../../src/editor/layer-icon.tsx) · [图标用例](../../tests/ui-icons.test.ts)
- **关联验收**：[编辑器验收记录](../EDITOR-ACCEPTANCE.md)

**2026-12-21 · 菜单与插件**　顶部 Forma → 全部命令与工具… 或 ⌘K 进入分类导航。插件在原生菜单、窗口内菜单和选中图层的右键菜单均有入口。[路径、焦点、键位和授权](MENUS-AND-PLUGINS.md)。

## 0.36.0 多文件输入与焦点

- [按键规则](../../src/application/editor-shortcuts.ts)和[编辑动作](../../src/editor/useEditor.ts)各自只处理未被消费的输入。Mac 上，选中两个可编组图层按 ⌃G 只开关布局参考网格，图层与选区不变。⌘G 编组，⌘Z 一次恢复。使用 Ctrl 作为平台修饰键时保留 Ctrl+G 编组。文字输入、输入法组合与模态弹窗不得触发画布编组。
- 工作台保留后台文件的任务或 MCP 连接时，按空格平移、滚轮缩放、剪贴板和绘图工具菜单只归活动文件。由形状、画板与分区等菜单选工具，或在当前文件标签上按 R、Shift+S 后，焦点由该文件的 `CanvasApi.focus()` 返回所属画布。[命令面板](../../src/editor/useActionMenu.ts)用自身对话框引用定位选项。两个面板共存且第一个隐藏时，第二个按 ↑ 从首项循环到末项，选中项滚进可见区域。[模态层](../../src/editor/modal-stack.ts)忽略位于 `hidden` 或 `inert` 之内的窗口。Ctrl+Tab 允许退出颜色与绑定浮层，切回时不复开。其余模态窗口保留 Tab 焦点循环。
- [输入绑定](../../src/editor/react-events.ts)区分遮罩与内容区域，子控件间移动焦点不关闭祖先。文件选择完成后清空原生输入值，允许再次选择同一文件。按下后取消、失焦或卸载时释放[指针会话](../../src/editor/usePointerSession.ts)。键盘、滚轮、工具与焦点的生产入口为 `npm run test:browser -- editor-input multi-tab editor-panels inspector-ux`。

**2026-12-19**　[属性栏规格](INSPECTOR-CONTROLS.md)规定设计和原型页签的标题、复选框、数值输入、取消、分支与选区切换。

**2026-12-12**　⇧D 切换到开发检查时保护设计内容，保留状态与标注。资源 → 规范 → 语义颜色提供「绑定变量」与「仅应用色值」。[操作、限制与验收](DELIVERY-RELIABILITY.md)

文件菜单的「从 React 工程回写设计稿…」打开源码 ZIP 选择器。接受外部提案期间禁用。预览有冲突时禁用应用，未映射代码显示来源并保留「仅应用已识别改动」选项。[回写协议](REACT-PROJECT-UPDATES.md)

**0.25.0 生效的多页行为**见[多页设计任务的执行与交付](AGENT-DESIGN-DELIVERY.md)。下文早期版本中的步数终止与连接描述仅用于历史对照。

---

## 工作区连续布局

2026-12-21 已实施并验收（Web 实测范围）。[工作区](../../src/editor/layers.css) · [画布工具栏](../../src/editor/canvas-feel.css) · [交互回归](../../scripts/check-workspace-layout.browser.js)

- 多文件页签高 36 px。桌面标题栏高 40 px，下沿与左右栏、分隔条、画布工具条的上沿一致。网格第一行由标题栏的实际高度确定，第二行占满剩余区域。标题栏内的分隔线与按钮垂直居中。
- 窗宽不超过 860 px 时，导出保留图标、无障碍名称及悬停说明。不超过 685 px 时，文件名和操作按钮分行。文件菜单扣除页签高度，短窗口滚动到底部后仍能打开版本日志。
- 画布工具栏按侧栏调整后的实际画布宽度排布。画布宽度不超过 462 px 时绘图按钮收紧，不超过 369 px 时允许换行。不超过 310 px 时顶端工具分成两行，画布紧接其下。缩放菜单打开时，绘图栏不遮住末项。
- 缩放、页面、画布与图层的[菜单分割线](../../src/editor/design-system.css)按左右外距之间的可用宽度撑开。检查 `scrollWidth === clientWidth`，短窗口允许纵向滚动。320 × 560 时须能点缩放菜单末项「显示界面」打开侧栏。页面与图层右键入口另见 [editor-panels](../../scripts/check-editor-panels.browser.js)。
- 运行 `npm run test:browser -- workspace-layout corner-layout`，核验「04 Field Atlas · 野径图志」的 iPad 画板。在 1438 × 920、1024 × 620、950 × 500、720 × 485、640 × 500、390 × 640、320 × 560 检查两主题、窄屏打开属性栏和双侧栏最大宽度。边缘接缝允许 0.5 CSS px 舍入差，菜单末项须能命中。

## 圆角类型

2026-12-21 已实施并验收（Web 实测范围）。[选择器](../../src/editor/CornerCurvePicker.tsx) · [属性面板](../../src/editor/Inspector.tsx) · [形状计算](../../src/domain/smooth-corners.ts) · [操作与截图](../evidence/2026-12-20/ios-corner-styles/REPORT.md)

| 入口或状态 | 行为 |
| --- | --- |
| 设计 → 外观 → 圆角类型 | 选区全部为矩形、画板或按钮且无多边形裁剪、布尔运算时显示。圆形、文本、矢量路径沿用自身几何。锁定时四项及平滑度控件禁用。 |
| 行高与间距 | 图标和标签在同一按钮内分两行。按钮最小高度 44 px，背景行最小高度 48 px。与下方分隔线留 8 px，自定义滑块上方留 6 px。单行自动布局控件保持 28 px。双主题均在 292 px 和 256 px 侧栏测量文字矩形与按钮的相对位置。 |
| 四个选项 | 顺序为「常规」「iOS 连续」「超椭圆」「自定义」。图标与文字同显，TooltipHost 解释用途，按钮用 `aria-pressed` 标明当前类型。Tab 可进入，左右键循环切换，Enter 或空格选取，点当前类型不提交重复命令。 |
| 零半径和独立四角 | 允许先选类型。半径全为 0 时显示「设置半径后可见」。切换类型保留统一半径、四角半径和绑定。新增的 iPhone 与 iPad 预设为半径 0 的连续圆角。 |
| 自定义 | 仅在全选自定义时显示「圆角平滑」，0–100%，步长 1%，未设置时为 60%。显式 0% 仍可继续拖动。切到其他类型再回来恢复原值。一次拖动松手提交一次，取消手势恢复。 |
| 多选 | 不同类型显示「混合」，四项都未选中。选取一种统一类型只记一次历史。每层仍保有自己的半径与平滑参数，撤销可恢复混选。 |
| 兼容与开发模式 | 没有类型的旧稿按原平滑度推断。开发模式列出类型、半径及自定义百分比。CSS 片段可呈现普通裁剪，带外描边、投影或越界子层时应使用导出的 React 工程。 |
| 复核 | 在同一 168 × 168、R52 选区切换四种轮廓。检查短窗口、可滚动多页库、iPad 实例、独立四角、变量、撤销重做、保存重开及导出物。运行 `npm run test:browser -- corner-styles panel-dialogs` 与 `npm run test:exports -- corner-styles`。 |

## 效果与绘制行

2026-12-21 已实施并验收（[操作与实测边界](../evidence/2026-12-21/effect-inspector/README.md)）。[效果面板](../../src/editor/EffectInspector.tsx) · [效果规则](../../src/domain/effects.ts) · [绘制行](../../src/editor/PaintStack.tsx) · [交互回归](../../scripts/check-effect-inspector.browser.js)

| 操作 | 可观察结果 |
| --- | --- |
| 查看效果 | 空区只显示标题、样式与加号，高 37 px。每个已用效果占一行，含类型图标、名称、显隐和移除。隐藏保留参数，移除只删除该层。空区不显示预设、参数或模糊折叠栏。 |
| 点「添加效果」 | 菜单从上到下为内阴影、投影、图层模糊、背景模糊、液态玻璃。默认聚焦可用的投影。指针移到可用项时转移焦点，静止指针不覆盖键盘选项。只有一行高亮，Enter 执行该行。上下键循环跳过不可用项，Home / End 到首尾，Enter 或空格选取，Esc 取消。只有选择后才创建一项。锁定或外部提案预览期间禁止改写。 |
| 点效果名称 | 打开宽 252 px 的浮窗，常规宽度下位于属性栏左侧。可拖动标题栏，点标题中的类型打开同一菜单，当前类型有勾。切换保留显隐，阴影之间保留颜色、偏移、扩散与模糊，两种模糊间按目标上限保留数值。一次撤销还原整项。点击原类型不写入。 |
| 设置阴影 | 新增阴影采用 X 0、Y 4、模糊 12、扩散 0、黑色 16%。内外阴影合计最多 32 层。拖动行首图标、聚焦名称按 ⌥ ↑ / ↓ 或使用设置中的上移和下移排序。首尾越界禁用。 |
| 设置模糊和材质 | 两种模糊与液态玻璃各限 1 层。模糊初值 4 px，图层范围 0–100 px，背景范围 0–512 px。输入 0 仍保留可编辑行。模糊与材质按渲染阶段绘制，不提供无效的跨阶段排序。不可用的类型可悬停查看条件。 |
| 多选 | 阴影按索引对应，只有部分图层存在的行标为「部分」，改值、显隐与删除只影响对应图层。共同阴影可排序，新增阴影插在共同部分之后。切换选区、文档或隐藏面板时退出当前设置。 |
| 改填充与描边 | 单色行直接改 HEX、透明度和绑定。绑定与解绑在同一块 6 px 圆角底色上，子按钮默认透明。点渐变预览编辑类型、色标和角度。叠加填充和多层描边点调节图标进入设置，可拖动该图标或按 ⌥ ↑ / ↓ 排序。显示和移除按钮均为 24 × 24 px，中心相距 30 px，并与效果行对齐。多层描边整体显隐和移除仍在标题处。 |
| 移除后的焦点 | 移除一行后聚焦同位置的剩余行，末项移除则聚焦上一行，列表为空回到同区加号。已获得焦点的弹层或画布工具优先。属性栏按钮、摘要、菜单和弹层中的 Delete / Backspace 不会改变画布或触发后退。输入框仍可退格删字。[按键边界](../../src/editor/inspector-keys.ts) · [移除后再按键](../../scripts/check-inspector-focus.browser.js) |
| 退出与撤销 | 嵌套的取色器、类型菜单、设置按层响应 Esc。编辑数值时 Esc 取消草稿。滑块拖动预览不收起对齐栏，按 Esc 后继续移动到松开都不提交，再次拖动松开只入一条历史。预览中的对齐按钮保持禁用。 |

对照用户给出的效果菜单及 [Figma 官方效果说明](https://help.figma.com/hc/en-us/articles/360041488473-Apply-effects-to-layers)。Forma 在加号处直接选类型。当前支持上表五种效果与均匀模糊。参考图中的噪点、纹理、着色器和渐变模糊尚未实现。

## 液态玻璃的筛选、预览与调整

2026-12-21 已实施并验收（Web 实测范围）。[资源面板](../../src/editor/AssetsPanel.tsx) · [预览背景](../../src/editor/AssetPreview.tsx) · [效果面板](../../src/editor/EffectInspector.tsx) · [原像素验收](../evidence/2026-12-20/liquid-glass/REPORT.md) · [交互与 WebKit 复验](../evidence/2026-12-21/effect-inspector/README.md)

| 入口 | 操作及可检验的结果 |
| --- | --- |
| 资源 → 组件 → 组件分类 | 启用 Forma Mobile 后选择「液态玻璃」。内置 43 类含该材质的组件，208 个变体。输入「液态玻璃」「Liquid Glass」可与设备及用途组合搜索。同外观优先显示含材质的变体。切到实色后按所选变体插入。 |
| 资源 → 页面 → 模板体系 | 「液态玻璃」筛出 12 套页面。前五项依次是手机锁屏、iPad 工作空间、手机主屏、手机月历、iPad 主屏。切换明暗外观或搜索后，方向键按当前列表顺序浏览。 |
| 玻璃组件详情 | 「流光」「条纹」均可拖动背景。滑块无障碍名称为「玻璃背景位置」，范围 −100 到 100。左、下方向键减 10，右、上方向键加 10。Home / End 到两端，双击归零。切换底图归零。「纯色」移除滑块。背景及位置不写入原稿。 |
| 按住对比 | 在玻璃组件详情按住「按住对比」，也可聚焦该按钮后按住空格或 Enter。预览保留原始底色和模糊，暂时隐藏玻璃。松开、指针取消或焦点离开即恢复。保留选择的变体和背景位置，插入内容不受影响。 |
| 效果 → ＋ → 液态玻璃 | 单选或多选支持材质的纯色画板、矩形或椭圆。锁定时禁用。点已有行切换常规或清透。自定义和混合为只读状态。眼睛隐藏或恢复原参数，减号移除玻璃并保留独立背景模糊。常规按透光、折射、高光依次为 62 / 68 / 70，清透为 83 / 80 / 84。 |
| 参数 | 开启后显示三个百分比滑块及数字输入。范围 0–100，滑块步长 1，多值不一致时显示混合。拖动中预览，松开时只提交一条历史，Esc 或指针取消放弃临时修改。所有所选层都隐藏背景模糊时禁用折射。 |
| 材质与触摸 | WebKit 与 Chromium 都要用可辨识的底图核对边缘折射。中央保留背景柔化，前景文字不参与位移。高光限于细弧面，手指抬起、指针取消或移出后清除跟随位置。「减少动态效果」停止跟随，「减少透明度」或强制颜色改用实色。 |
| 复核 | 在 1280 × 650 窗口切换预设、拖动、撤销与重做，输入 56 并隐藏再显示，保存重开后核对折射值。检查纯色、条纹和多色底图下的圆角、图标、文字及命中区域。 |

## 资源面板的设备筛选与页面预览

2026-12-19 已实施并验收。[资源列表](../../src/editor/AssetsPanel.tsx) · [放大预览](../../src/editor/TemplatePreviewDialog.tsx) · [实测记录](../evidence/2026-12-19/mobile-library/REPORT.md)

| 入口 | 操作与结果 |
| --- | --- |
| 工作台左侧、资源 → 页面顶部 | 「iOS 与 iPadOS 设计系统」在独立标签打开，已打开时切回原标签。页面列表仅在未输入搜索词且当前范围含移动模板时显示此入口。刷新保留已保存的样例编辑。 |
| 资源 → 组件 → 组件分类 | Forma Mobile 启用时提供「iOS 手机」「iPadOS 平板」。优先显示专用控件，接着显示两类设备都可用的控件。可以同时输入设备与用途。 |
| 资源 → 页面 → 模板体系 | 选择 iOS、iPadOS、整个 Forma Mobile 库或其他体系。独立搜索名称、描述、设备或宽高，空格分词并要求每项命中。清空按钮只清除当前搜索词。 |
| 页面卡片 | 单击卡片直接插入。右下角的放大图标使用「预览页面 + 页面名」作为无障碍名称，悬停提示「放大预览」。 |
| 页面预览 | 浅色 / 深色只影响本次预览。点击「原始尺寸」以 100% 查看并允许滚动，「适应窗口」恢复全图。多条结果可用上一套、下一套或 ← / → 循环浏览。单条结果隐藏翻页。Esc、关闭按钮和点击背景均不插入，焦点回到启动按钮。 |
| 样例的顶栏预览 | 01、03、06 设计页提供引导登录、锁屏通知、日历表单和显示设置的明暗流程。无设备外框时，被裁剪画板的白色底板圆角随预览比例缩放。 |
| 插入页面 | 按当前预览的页面和外观插入，选中新画板并适配视口。无法生成预览时禁用预览窗内的插入按钮。 |

## Forma 标识与主题色

[标识原件](../../brand/forma/mark.svg)用 #2A3FFA 和 #7E90F8。[暗色原件](../../brand/forma/mark-dark.svg)使用亮色前景。标识不随交互状态变色。[主题变量](../../src/editor/ui3-theme.css)供工作台、编辑器、面板、弹层和画布辅助图形共用。

| 用途 | 变量 | 浅色 | 深色 |
| --- | --- | --- | --- |
| 当前操作、文字链接和图标 | `--forma-action` | #2A3FFA | #B8CEFF |
| 实心主按钮和已勾选控件配白字 | `--forma-primary` | #2A3FFA | #4057DB |
| 主按钮悬停 | `--forma-primary-hover` | #2134D5 | #344BC6 |
| 选区边线、锚点、控制线 | `--forma-selection` | #2A3FFA | #798BF5 |
| 选中底色 | `--forma-tint` | #2A3FFA 9% | #7E90F8 17% |
| 成功文字 | `--forma-success` | #08693E | #77DDA9 |
| 错误与危险文字 | `--figma-danger` | #B42332 | #FFA9A5 |

常态工具优先用中性文字和图标。主色用于当前状态与可执行的重点操作，组件关系沿用紫色。深色预览舞台在两种主题下均采用亮色页码与步骤。隐藏层通过文字颜色与眼睛状态表达，避免整行降透明度。选中或悬停的变量行只在单元格叠加一层背景。标识、用户颜色、第三方内容、导出和原型内部画面不做全局替换。

在明暗两种主题测量叠加后的前景和背景，正文目标至少 4.5∶1，关键图标、手柄与相邻底色至少 3∶1。记录覆盖[常用界面](../evidence/2026-12-19/selection-review/states/report.json)和[具体状态](../evidence/2026-12-19/selection-review/paints/theme.json)。不同画布内容下辅助线的实际对比度随底图变化。

## 产品图标的线面规则

- 编辑器、工作台和弹窗从 `src/editor/icons.tsx` 取得图标。图标采用 `currentColor`，命令常态以中性轮廓为主。布尔结果、透明度、锁定、停止与关键点使用实面。定位与播放、旋转读数与旋转操作、内边距与独立四边分别绘制。用户导入图形、设计库素材、工程内容和品牌母版保持自身颜色与轮廓。
- 16 px 网格常规 1.4 单位线宽，Lucide 的 24 单位网格等效为 2.1。数字尺寸归到 12 / 14 / 16 / 20 / 24 / 32 px。折叠指示和小动作优先 12，数值前缀和图层 14，常规按钮 16，工具栏主工具 20。12 px 的方向、加减、关闭、勾选、更多与 AI 星形使用独立简化路径。标题里的图形和右栏操作使用 24 px 按钮，输入与分段组高 28 px。
- 选中与聚焦用底色、轮廓或形状辅助。属性栏操作强调色取浅色 `#2A3FFA`、深色 `#B8CEFF`，紫色识别组件身份。常态可见性按钮保持中性，隐藏和锁定改变轮廓。AI 连接说明收在提示内。图标按钮保留 `aria-label` 和 `data-tip`，装饰图形默认隐藏于辅助技术，焦点由控件持有。
- `data-ui-icon` 用于运行态观察，`tests/ui-icons.test.ts` 检查单一引入点、重复几何、颜色和控件角色。[来源与实操索引](../evidence/2026-12-19/interface-delivery/index.html)区分直接渲染、状态图、显示与点击。

## 2026-12-15 生效的入口与限制

左栏导入与文件菜单打开默认独立文件；「替换当前设计…」先确认并保留独立旧稿。删除确认后进入最近删除，清除另行确认。切签、关闭、新建遇保存冲突时留在原稿，可下载、另存或二次确认放弃。跨页手改子层受保护，联网许可只供本次发送。详见[逐条实测](../evidence/2026-12-15/p0/README.md)。预览中主动记录，保护后在预览按钮旁打开[改版对照](FLOW-COMPARISON.md)。若和早期入口描述不一致，以此段为准。

## 设计助手的引擎、联网参考与多页计划

最近更新于 2026-12-19。已实施并通过工作区集成验收。[本次实测](../evidence/2026-12-19/agent-experience/README.md) · [面板](../../src/editor/AgentPanel.tsx) · [会话](../../src/editor/agent/useAgentSession.ts) · [模型设置](../../src/editor/ModelConfigModal.tsx) · [实测记录](../evidence/2026-12-02/agent-wave2-integration/REPORT.md)

| 入口 | 状态与操作 | 验收方法 |
| --- | --- | --- |
| 画布「AI 改稿」 | 选择工具下，可编辑选区旁显示 66 × 24 CSS px 按钮。避开尺寸标注、缩放点、小地图、底部工具栏及其他可选对象，找不到空位时隐藏。锁定、实例内部、开发/原型模式、预览、拖动或文字编辑时不显示。按钮和选区菜单使用「用 AI 优化选区」，快捷键 `⌘↵` / `Ctrl+Enter`。 | 选 Aura Studio 的「立即免费使用」，核对当前目标、可编辑建议、完整会话转交及焦点。按 Esc 关闭快捷栏并保持原选区。 |
| 侧栏「添加内容与工具」与「引用设计元素」 | 「+」和「@」互斥，弹层可按 Esc 关闭。文字开头或空白后按 @ 可打开引用。选择草稿建议不会发送。图标使用 `aria-label`、`data-tip` 和全局提示。 | 在 1024 × 480、1200 × 600、1280 × 720 检查工具命中。切换弹层，聚焦助手按钮后按 Delete、退格、方向键或剪切，保持图层及草稿。 |
| 助手输入栏「选择设计引擎」 | 默认使用内置模型。打开选择器才检查四种 CLI 的安装状态，未安装项禁用。选择已安装项后可直接发送文本需求。引擎和 CLI 分别存入 `forma.agent.engineMode` 和 `forma.agent.managedCli`，默认值为 `builtin` 和 `codex`。 | 在无 Forma 模型配置的空白文件打开助手，确认 Agent 请求数为 0。展开引擎列表后出现一次 `GET /api/agent/cli/status`。选择本机 CLI、绘制两个画板，用一次 `⌘Z` 撤回本轮。 |
| 侧栏「+」或快捷栏「多 Agent 并行绘制」 | 已选内置或托管 Codex CLI 时显示，悬停说明上限和用量。按钮在忙碌和三方案期间禁用。引擎菜单的「多 Agent」和「并行上限」分别对应 `forma.agent.parallelPages` 与 `forma.agent.parallelPageLimit`。画布快捷栏同步。见[分派条件](AGENT-DESIGN-DELIVERY.md)。 |
| 侧栏「停止起稿」与「停止生成」 | 计划中的单路停止按钮为 24 × 24 CSS px，使用全局悬停提示。正在生成时收起禁用输入框和配置区，保留状态和整轮停止。结束后恢复输入。 | 在 1200 × 460、520、600、720 的窗口检查整轮按钮命中，按任务定位后停一路，确认其他页继续、补位不抢回画布。[短窗口证据](../evidence/2026-12-12/observed-workflows/SUMMARY.md) |
| 布局的换行间距 | 右侧布局面板可为 `rowGap` 单独绑定数值变量，水平间距与换行间距使用相同变量时也保留两条绑定。 | 从 Figma 的 Cards 同时改动 Space/1600，重开和预览核对两个方向。 |
| 本机 Codex 提案切换 | 无待采纳提案时可按「切换到多 Agent 直绘」。切换到托管 Codex CLI 并启用分工，需按发送才执行。原模式仍可单独选择。 |
| 原型 → 组件状态 | 支持的导入交互可选择「组件状态触发方式」与「目标组件状态」，支持悬停、点击、停用和撤销，详见[导入规格](DESIGN-FILE-IMPORT.md)。 |
| 输入栏「联网参考」 | `forma.agent.webSearchEnabled` 默认为 `false`。在「联网与本机代理」中允许搜索并保存活动供应商后，开启本轮开关即可使用 Harness 的 `web_search` 与 `fetch_reference`。生成中禁用两个输入栏开关。 | 检查总开关和本轮开关的四种组合。关闭任一开关时，内置模型的工具列表不含这两项。打开设置的连接、已保存连接或图像生成页时，CLI / 搜索探测数为 0。 |
| 模型设置「图像生成」 | 9 个供应商预设，新增 Gemini Image、通义万相、Recraft SVG。「自动复用同厂商对话 API Key」展示可用供应商，独立生图配置优先。 | 切换开关、重读配置并核对供应商徽章。响应中只可出现掩码。 |
| 对话区「多页计划」 | 收起或展开屏幕列表，点击已有画板可定位。完成数只计入已完成且通过检查的屏幕。时间线展示 L1 建议与阻断数、L2 分数、返工轮次和搜索摘要，跳过的视觉评审单独标识。 | 观察返工前后分数。刷新后重开相同文件与会话，核对计划、定位目标及时间线。 |

## 0.16.0 画布一线手感直操与百屏小地图入口

- **宽域缩放与视图菜单**：缩放范围扩展为 `2%–6400%`（`MIN_ZOOM = 0.02`，`MAX_ZOOM = 64`）；[ViewOptionsMenu.tsx](../../src/editor/ViewOptionsMenu.tsx) 顶部首项新增「画布小地图（`⇧M`）」复选项，支持方向键/Home/End/Esc 导航。
- **画布顶栏小地图开关与右下角浮窗**：[Canvas.tsx](../../src/editor/Canvas.tsx) 画布顶栏末尾新增「画布小地图」图标按钮（`aria-label="画布小地图"`、`aria-pressed`、`data-tip="画布小地图"`、`data-tip-kbd="⇧M"`、`data-tip-desc="在右下角显示百屏缩略导航图，支持点击与拖拽快速定位"`、`data-tip-side="bottom"`）。常规 1–5 屏与短视口（画布可视尺寸 `< 1080×540`）默认折叠；单页根画板 `>= 6` 且画布可视尺寸 `>= 1080×540` 时自动展开，用户手动切换后尊重偏好。展开后的 [CanvasMinimap.tsx](../../src/editor/CanvasMinimap.tsx) 位于画布右下角（短窗口自动上移避让底部工具栏），支持点击瞬移、拖蓝色视口框零跳变平移、双击或按 `0`/`Enter` 适应全部、方向键（`Shift` 加速）键盘平移及 `Esc` 失焦。
- **画布圆角与自动布局粉色直操手柄**：
  - [CornerRadiusHandles.tsx](../../src/editor/CornerRadiusHandles.tsx)：单选可编辑 `rectangle`/`frame`/`button`（未锁定、非组件实例、非外部提案预览、屏幕尺寸 `>= 56×56 px`）时在四角内侧展示圆角圆点，可访问名称使用 `画布左上圆角手柄` / `画布右上圆角手柄` / `画布右下圆角手柄` / `画布左下圆角手柄`（避免与右栏属性输入框 `左上圆角` 重名冲突），直接拖拽同步调整四角，`Option/Alt` 单角独立调整，`Shift` 对齐 4px 步进，方向键微调，`Esc` 取消，松手单步原子提交并显示实时圆角胶囊；
  - [AutoLayoutHandles.tsx](../../src/editor/AutoLayoutHandles.tsx)：单选可编辑 `row`/`column` 自动布局容器（未锁定、非组件实例、非外部提案预览）时在四边内边距与相邻子项间隙显示粉色斜纹带与手柄（`#FF4D8D`），可访问名称为 `画布上内边距手柄` / `画布右内边距手柄` / `画布下内边距手柄` / `画布左内边距手柄` 与 `画布子项间距手柄 N`，支持向内拖调单边内边距、`Option/Alt` 对称调节、`Option+Shift` 四边同步、`Shift` 4px 步进、方向键微调与 `Esc` 取消；`justifyContent === "space-between"` 自动隐藏间距手柄；所有手柄样式位于 `@layer panels`（[canvas-feel.css](../../src/editor/canvas-feel.css)，0 `!important`，双主题可读对比度 ≥ 4.5:1）。

## 0.8.3 多层描边

无描边时，右栏「添加描边」将线宽设为 1 px；混选时只对缺少描边的图层生效。单选已有描边时，同一位置显示「添加描边层」。面板按顶层在前的顺序列出颜色和透明度，可拖动设置按钮调整次序，点击眼睛或减号控制显隐或删除。打开设置可选择混合模式、颜色变量与透明度变量。达到 16 层或多选都有描边时禁用添加。复验用例为 `mixed-materials`、`strokes` 和 `stroke-paints`。[描边数据与绘制](DESIGN-FILE-IMPORT.md#figma-多重描边)

## 文件菜单版本日志

文件菜单底部的版本号整行可点击，右侧显示「版本日志」。展开菜单后按 End 可定位，按 Enter 或空格打开。标题旁显示当前运行版本。列表按公开版本倒排，每项列出版本号、YYYY-MM-DD 日期和更新内容。普通补丁的用户可见变化并入下一次重要更新。弹窗标题和关闭按钮固定，Tab 可进入正文，用方向键或 End 浏览历史。点击关闭、点遮罩或按 Esc 均回到文件菜单按钮，保留之前的页面和图层选区。短窗口中的文件菜单和日志正文各自滚动。[面板实现](../../src/editor/ReleaseNotesDialog.tsx) · [日志维护约定](VERSIONING-AND-DESKTOP.md#4-文件菜单里的版本日志)

## 0.8.0 原生设计稿

文件菜单「打开设计文件…」、顶栏「导入设计文件」、本机文件管理器和画布单文件拖放可打开 Sketch 与 Figma 原稿。预检时可按 Esc 取消；保存时关闭和重复提交禁用。已导入的文件在文件菜单显示「查看导入报告…」。[交互与技术边界](DESIGN-FILE-IMPORT.md)

## 0.7.1 界面去噪、右栏 Figma UI3 单屏密度与任意图层 AI 快捷入口

为对齐 Figma UI3 的低噪视觉密度并补齐右侧上下文 AI 入口，对顶栏、画布条、左栏与右栏完成以下收口：

| 区域 | 控件与交互规格 |
| --- | --- |
| 顶栏与画布条 | 顶栏面板开关（`图层与资源面板`/`属性面板`）展开态改用中性低噪图标（不再常驻高亮蓝底）；画布顶部条收紧至 `28 px`，移除与顶栏重复的「设计规范校验」按钮，将「智能吸附对齐」改用轻量磁铁图标按钮（`aria-label="智能吸附对齐"`、`aria-pressed`）。 |
| 左侧图层面板 | 常驻搜索框内嵌类型筛选图标按钮（`aria-label="筛选图层类型"`）；闲置画布隐藏「全部 / 画板 / 文本 / 组件 / 矢量」五枚胶囊，仅在点击筛选图标、激活筛选或输入关键词时展开。 |
| 右侧任意图层 AI 入口 | 选中**任意图层或多选**时，右栏对象标题行（`.object-heading`）固定展示紫色轻胶囊按钮 `✦ AI`（`aria-label="用 AI 生成或编辑选中图层"`、`data-tip-kbd="⌘↵"`）；空选区时在 `.inspector-tabs` 右侧展示 `✦ AI`（`aria-label="用 AI 对话生成新画板"`）。点击立即唤起并聚焦画布悬浮对话条 [CanvasAgentBar.tsx](../../src/editor/CanvasAgentBar.tsx)，自动锁定当前选区并按图层类型（空白画板 / 已有内容画板 / 文本 / 按钮与形状 / 多选 / 画布）切换推荐提示词。 |
| 右侧属性面板单屏降噪 | ①「布局」将自动布局流向置顶于 W/H 之上，纯自由根画板隐藏无意义的 `Fixed/Hug/Fill` 下拉行，「裁剪内容」与「跟随视口宽度」并排同行，「尺寸范围」与「容器断点」合并为单行静音折叠条；②「外观」将「混合模式」收进标题行幽灵下拉（`.header-ghost-select`）；③「填充」将「填充类型」、样式库四点图标 `⊞`（[TokenBinding.tsx](../../src/editor/TokenBinding.tsx) `placement="header"`）与「选择图像」触发图标收进标题行，无图时隐藏独立「图像填充」区块；④「描边」「布局参考网格」空态收拢为单行 `Title +` 并按 Figma 顺序将「布局参考网格」置于「效果」之下；⑤ 移除右栏底部与顶栏重复的「设计规范校验」按钮，将「导出」的预览与批量导出收为标题行图标。 |

## 0.29.0 原型预览

[PreviewDialog](../../src/editor/PreviewDialog.tsx) · [样式](../../src/editor/ui3-theme.css) · [固定原稿与复测](../evidence/2026-12-12/observed-workflows/SUMMARY.md)

- 「适应屏幕」在可用空间内缩放。舞台左右各留 24 CSS px，上下各留 12 CSS px，计算时扣除设备框、相机、底部指示条或浏览器工具栏。地址文字过长时省略。100% 仍以设计尺寸显示，内容超出可滚动。「适应宽度」保留纵向滚动。
- 舞台下沿的操作摘要常驻单行 24 CSS px，`aria-live="polite"`。有内容才显示背景，重置时清空。同尺寸原型首次点击、返回和重置不得改变画面位置或缩放。不同尺寸画板按各自内容计算。
- 验收用 390 × 844 的清单和详情。1200 × 600 与 1440 × 900 适应屏幕，1440 × 1170 实际尺寸。比较根图层位置和宽高，误差上限 0.1 CSS px。1200 × 600 依次选 iPhone 16、iPad Pro、浏览器窗口与无边框，适应屏幕时检查舞台不产生横向或纵向滚动。

## 0.6.4 位图与原型输入

右栏「图像填充」的选图、裁切、移除与调色重置按钮均提供 `aria-label` 和悬停提示。裁切模式使用三等分网格和一个缩放把手；两种倍率、焦点、键盘及锁定行为见[位图填充与裁切](PROFESSIONAL-EDITING.md#位图填充与裁切)。

在播放器中，鼠标进入悬停图层触发 `hover`；手指轻点其中的按钮只触发该按钮声明的点击操作。浮层内 Tab 和 Shift+Tab 循环，Esc 关闭当前层。返回上一层时尽可能聚焦实际打开它的子控件，例如步进器的「增加」；原控件已禁用时回到同层可用控件或画板。已在 390 px 独立 H5 工程检查触摸与键盘入口。[播放器](../../src/runtime/PrototypePlayer.tsx) · [验收](../EDITOR-ACCEPTANCE.md#064-位图编辑与原型输入)

## 0.6.3 属性栏的布局控件

| 控件 | 排列和交互 |
| --- | --- |
| 容器对齐与间距 | 在横排、纵排或网格容器中，九点对齐位于左侧，间距位于右侧。矩阵与内边距区域垂直分开。横排及纵排的 24 px 两端分布按钮与 28 px 间距输入垂直居中，图标方向随主轴变化。网格与换行分别给出列距和行距。 |
| 内边距 | 单值输入或四边输入与独立内边距按钮共享一行起点。展开后左、上为第一行，右、下为第二行。输入可用全名访问；从下边距按 Tab 到开关。多选值不同时显示 Mixed，编辑一边仅更新所选容器的这一边。锁定图层和受保护实例的布局按钮禁用。 |
| 恢复统一值 | 合并相同的四边时保留该值。四边不等时恢复该图层保存的统一值。已绑定的统一内边距恢复变量。一次切换可整体撤销。 |
| 尺寸范围 | 尺寸范围与容器断点共用折叠指示。四项最小、最大尺寸沿用主题输入框，可在窄面板继续输入和绑定变量。 |

同一 Aura 根画板分别在 256、292、400 px 的属性栏和 721×480 短窗口运行 `inspector-layout`，检查九点与间距位置、边距两行、横向滚动、锁定和重开。关联实现为 [Inspector.tsx](../../src/editor/Inspector.tsx)、[SizeLimits.tsx](../../src/editor/SizeLimits.tsx) 和 [design-system.css](../../src/editor/design-system.css)。[实测记录与界面](../EDITOR-ACCEPTANCE.md#063-属性栏布局)

## 0.6.2 工作区与控件

| 场景 | 操作、状态与验收方法 |
| --- | --- |
| 常驻导航 | 950 px 起在左栏使用 48 px 纵向导航，1151 px 起左栏默认总宽 296 px，可拖动调宽。949 px 及以下使用横向页签，收起时 ⌥1 / ⌥2 同时展开和切换。点助手、输入草稿、切图层再返回，文本应保留。 |
| 文件与命令 | 文件菜单支持 ↑/↓、Home/End 与 Esc。列表和网格的改名输入均可用 Enter 提交、Esc 取消。命令搜索为 combobox/listbox，输入保持焦点，用 `aria-activedescendant` 标记当前可用项。按类别显示结果，空查询单列最近 5 种操作。 |
| 预设与页面 | 空选区时展示页面背景、变量及样式，按 F 显示画板预设。拖页面到目标上半部插在其前，下半部插在其后；横线与结果一致。画布上从资源卡直接拖入，两张不同卡应分别生成实例。 |
| 属性值 | Mixed 数字为空时 ↑/↓ 保留各层数值；尺寸范围和混合文本未编辑就失焦应保持原文档。锁定对象禁止修改绑定、圆角、视口和文字。六位 HEX 保留既有透明度，八位 HEX 识别末尾透明度，显式 rgba 同时提交两通道。拖动色板或滑块，松开才提交历史。 |
| 变量与样式 | 变量窗口使用 `aria-modal="false"`，宽高上限为 900×560，按可用视口分别留 24 和 36 px。拖动标题栏不会令窗口越界。窗口有焦点时 Esc 关闭，画布有焦点时保留画布工具键。颜色样式可编辑基础渐变与最多 16 层叠加填充；效果样式最多 32 个阴影。 |
| 原型与交付 | 点击原型端点打开目标选择，移动距离达到 3 CSS px 才按拖接处理。选中曲线的点击热区宽 12 px，可选目标或断开；从背景曲线点击先选源图层。播放器支持 Fit、100%、适应宽度。SVG 导出倍率同时改变实际宽高并保留 viewBox。代码窗口的标签用 ←/→、Home/End 切换，下载与复制跟随当前文件。 |

复验入口为 `panel-parity`、`panel-gestures`、`panel-data-safety`、`mixed-materials`、`wires`。共享样式、编辑器区域及交付差异逐项见[50 个编号](EDITOR-PANEL-ACCEPTANCE.md)。

**0.4.0 入口补充**　网格轨道与画布把手、位图蒙版类型、文件字体和选区字体、实例属性、主件添加变体、多选组合为变体集、发布与在线库订阅、⌥⌘K 创建组件与 F6 焦点顺序见[专业编辑与组件库发布](PROFESSIONAL-EDITING.md)。

## 一、目标与边界

为解决图标型入口缺乏即时说明、浏览器原生 `title` 延迟长且风格割裂的问题，Forma 统一建立覆盖全产品的图标按钮视觉体系与全局悬停提示（Tooltip）系统，交互参照 Figma 桌面端专业创作工具习惯：

- **已实现**：全局单实例 Portal 悬停提示、三层信息结构（标题 + 快捷键键帽 + 简明说明）、冷/热分组时序、四向自动翻转与边缘防裁切、禁用态按钮悬停解释、键盘 `:focus-visible` 触发、原生 `title` 自动升格与暂存还原、画布手势期间零查询旁路、全产品 7 大区域图标入口标准化。
- **当前边界**：不覆盖移动端触摸长按提示（桌面创作优先，`pointerType === "touch"` 直接跳过）；快捷键键帽当前以 macOS 符号（`⌘` / `⇧` / `⌥`）展示，Windows/Linux 平台按按键名自适应映射尚未独立切换。

---

0.5.0 在右栏「容器断点」中复用填充颜色选择器，色值右侧为恢复继承，断点标题右侧为移除该区间；主组件右栏的公开属性名称支持直接编辑。[控件取值与提交规则](PROFESSIONAL-EDITING.md)

## 二、全局悬停提示（Tooltip）行为规格

全局仅在根布局 [App.tsx](../../src/editor/App.tsx) 挂载一个 `<TooltipHost />`，通过文档级事件捕获代理所有控件，避免每个按钮重复维护浮层状态。

### 1. 信息层级

提示浮层（`role="tooltip"`，`.forma-tooltip`）由至多三部分组成：

1. **标题（`.forma-tooltip-label`）**：必填，2–10 字明确动词短语（如「钢笔矢量工具」「载入移动设计样例」）。
2. **快捷键键帽（`.forma-tooltip-kbd`）**：选填，右对齐等宽胶囊标签（如 `⌘K`、`⇧⌘Z`、`Esc`）。
3. **补充说明（`.forma-tooltip-desc`）**：选填，一句话说明作用、触发方式或**禁用态前置条件**（如「请同时选中至少 3 个图层」「请先拖选一段文字」）。

### 2. 触发、热切换与收起时序

| 参数 / 事件 | 规格值 | 说明 |
| --- | --- | --- |
| 冷启动延迟（`COLD_DELAY_MS`） | `260 ms` | 鼠标首次移入图标按钮后等待 260 ms 展示，防止划过时闪烁 |
| 热切换窗口（`WARM_WINDOW_MS`） | `500 ms` | 上一个提示关闭后 500 ms 内移入相邻图标时，**`0 ms` 瞬时展示**并附带 `.warm` 跳过入场动画 |
| 键盘聚焦（`focusin` + `:focus-visible`） | `0 ms`（瞬时） | 仅键盘导航聚焦时立即展示，避免鼠标点击获焦残留 |
| 立即收起条件 | `pointerdown` / `scroll` / `wheel` / `Escape` / `focusout` / `window.blur` | 点击操作、滚轮缩放、页面滚动或按 `Esc` 立刻隐藏 |
| 忽略条件 | `ev.buttons !== 0` 或 `ev.pointerType === "touch"` | 拖拽按压中或触屏交互不弹出 |

### 3. 定位、自动翻转与边缘防裁切

| 参数 | 规格值 | 行为 |
| --- | --- | --- |
| 锚点间距（`GAP`） | `9 px` | 浮层与触发控件边缘之间的距离 |
| 视口安全边距（`VIEWPORT_PAD`） | `8 px` | 浮层四周距视口边界至少留白 `8 px` |
| 箭头对齐约束 | `[10px, boxSize - 10px]` | `7×7px` 旋转 45° 指针箭头通过 `--tip-arrow-x` / `--tip-arrow-y` 精确指向锚点中心 |
| 默认方向推导（`inferSide`） | 显式 `data-tip-side` 优先；否则 `header` / `.canvas-top` / `.panel-tabs` / `.ds-header` / `.vector-tools` 默认 `bottom`；`.toolbar` / `.right-panel` 及其他默认 `top` | 顶部区向下、底部区向上；相邻横向按钮优先选择垂直方向（`bottom` / `top`）避免遮挡邻居图标 |
| 自动翻转 | 目标方向剩余空间 `< boxSize + GAP` 且对侧空间更大时自动翻转 | `top ↔ bottom`、`left ↔ right` |

### 4. 禁用态、性能隔离与 `title` 兼容契约

- **禁用态按钮支持**：Chromium 不会对 `<button disabled>` 派发 `pointerover`，`TooltipHost` 在非 `.editor-canvas` 区域内通过 `pointermove` 命中测试 `button:disabled[data-tip], button:disabled[title]`，使禁用按钮同样可提示原因与快捷键。
- **画布零开销旁路**：当画布处于交互态（`.editor-canvas.is-interacting`）时直接跳过目标查询；`pointermove` 命中扫描亦完全跳过 `.editor-canvas` 子树，实际帧间隔按版本在编辑器验收记录中采样。
- **原生 `title` 暂存与还原契约**：
  - 控件仍保留原生 `title`（及 `aria-label`）以兼容屏幕阅读器与既有 Playwright `getByTitle` / `[title=...]` 用例；
  - 鼠标悬停激活时，将 `title` 暂存至 `data-stashed-title` 并移除 `title`，阻止浏览器弹出延迟原生气泡；
  - 鼠标移出、按下、失焦或组件卸载时立即还原 `title`；
  - 未显式声明 `data-tip` 但带有 `title` 的普通控件自动降级读取 `title` 并以统一 `.forma-tooltip` 渲染。

---

## 三、DOM 数据属性协议

新增或改造任何图标入口时，按以下属性约定编写：

| 属性 | 必填 | 用途与约定 |
| --- | --- | --- |
| `aria-label` | 必填 | 无障碍可访问名称，简洁唯一，不随临时装饰变化 |
| `title` | 推荐保留 | 与历史测试/辅助技术兼容；静态短标签（不放冗长段落） |
| `data-tip` | 图标按钮必填 | Tooltip 主标题；支持随状态动态切换（如「隐藏图层」/「显示图层」） |
| `data-tip-kbd` | 有快捷键时必填 | 快捷键键帽文本（如 `⌘Z`、`⇧⌘Z`、`⇧R`、`V`、`Esc`） |
| `data-tip-desc` | 高频/非直觉入口推荐 | 一句话功能说明或禁用态前提说明（建议 ≤ 36 个汉字） |
| `data-tip-side` | 推荐显式指定 | `top` / `bottom` / `left` / `right`，避免依赖兜底推导造成遮挡相邻图标 |

示例：

```tsx
<button
  className="icon-btn"
  title="命令面板 ⌘K"
  aria-label="操作"
  data-tip="命令面板"
  data-tip-kbd="⌘K"
  data-tip-desc="搜索并快速执行编组、对齐、图层和视图命令"
  data-tip-side="bottom"
>
  <Command size={15} />
</button>
```

---

## 四、图标按钮、分隔线与 Tooltip 视觉规范

所有样式集中定义在 [design-system.css](../../src/editor/design-system.css)：

### 1. 图标按钮与工具栏控件

| 类名 | 尺寸 | 圆角 | 默认色 | 悬停态（`:hover:not(:disabled)`） | 激活态（`.active` / `[aria-pressed="true"]` / `.selected-tool`） | 适用区域 |
| --- | --- | --- | --- | --- | --- | --- |
| `.icon-btn` | `28 × 28 px` | `6 px` | `#464855` | 背景 `#f0eff6`，文字 `#1f2029` | 背景 `#ede9ff`，文字 `#6750df` | 顶栏、画布顶部控制条 |
| `.icon-btn.icon-btn-sm` | `24 × 24 px` | `5 px` | `#464855` | 背景 `#f0eff6`，文字 `#1f2029` | 背景 `#ede9ff`，文字 `#6750df` | 侧栏标题、页面栏、图层行、检视器小节头、弹窗标题栏 |
| `.toolbar .tool-btn` | `34 × 34 px` | `8 px` | `#3a3c49` | 背景 `#f1f0f7`，文字 `#1d1e27` | 背景 `#ede9ff`，文字 `#6951e2` | 底部悬浮主创作工具栏 |
| `.toolbar .shape-disclosure` | `16 × 34 px` | `6 px` | `#6b6d7c` | 背景 `#f1f0f7`，文字 `#1d1e27` | — | 底部形状组合按钮下拉触发器 |
| `.zoom-readout` | `min-width 42 px × 26 px` | `5 px` | `#464855` | 等宽数字 `tabular-nums`，`11 px` | — | 画布顶部缩放百分比读数 |
| `.header-export-btn` | `height 30 px`，`padding 0 11px` | `7 px` | 主按钮紫 | — | — | 顶栏主交付操作「导出」 |
| `.toolbar-sep` | `1 × 16 px`（底部栏 `1 × 20 px`） | — | `#e6e6ee` | 不可交互（`aria-hidden="true"`） | — | 同条工具栏内按功能分组隔离 |

过渡动画统一：`background-color 110ms ease, color 110ms ease`。

### 2. Tooltip 浮层样式（`.forma-tooltip`）

- **层级与宽度**：`position: fixed; z-index: 9999; pointer-events: none; max-width: 248px; padding: 6px 9px; border-radius: 7px;`
- **表面与阴影**：背景 `#1b1d26`、文字 `#f6f7fb`、描边 `1px solid #ffffff1c`、阴影 `0 10px 28px #0a0c1448, 0 2px 6px #0a0c1428`。
- **排版**：
  - 标题 `.forma-tooltip-label`：`11.5px`、`font-weight: 500`、`#ffffff`、单行不换行；
  - 键帽 `.forma-tooltip-kbd`：`10px`、等宽字体、`padding: 1px 5px`、`border-radius: 4px`、背景 `#ffffff1f`、文字 `#e2e6f3`、描边 `1px solid #ffffff18`；
  - 说明 `.forma-tooltip-desc`：`margin-top: 3px`、`10.5px`、`line-height: 1.45`、`#a6aec4`、自动换行。
- **动效**：冷启动 `forma-tip-in 100ms cubic-bezier(0.2, 0.8, 0.2, 1)`（由 `opacity: 0; translateY(2px) scale(0.98)` 过渡至静止）；热切换（`.warm`）无动画。

---

## 五、全产品功能入口完整台账

本节保留原七区控件分组。按当前实际位置查[模块及需求](ui/README.md)，或从[本节各控件](ui/CONTROLS.md)、[编辑命令表](ui/COMMANDS.md)反查。验收时同时测试展开左栏、收起左栏和紧凑布局。

以下 7 大区域清单与源码属性一一对应，作为全站入口基线。

### 1. 顶部全局栏 — [App.tsx](../../src/editor/App.tsx)

顶栏文件名区域提供「图层与资源面板」「属性面板」，带 `aria-expanded` 和 `aria-controls`。常规宽度展开左栏时，「操作」「变量」在左栏且提示向右。左栏收起或进入紧凑布局时，命令面板和变量与样式在顶栏提示向下。开发检查时禁用变量编辑。

| 控件 | 样式类 | 弹出方向 | `data-tip` | `data-tip-kbd` | `data-tip-desc` |
| --- | --- | --- | --- | --- | --- |
| Forma 品牌菜单 | 品牌按钮 | `bottom` | 文件与项目菜单 | — | 打开本地文件、切换内置样例、整文件导出与版本恢复 |
| 保存状态指示器 | 状态徽标 | `bottom` | 已保存到此浏览器 / 正在保存… | — | 变更自动持久化到本地 IndexedDB，换设备前可下载源文件 |
| 变量与样式 | `.icon-btn` | `bottom` | 变量与样式 | — | 管理颜色/数值/文本变量集合、多模式主题与复用样式 |
| 快捷键指南 | `.icon-btn` | `bottom` | 快捷键指南 | `?` | 查看画布导航、选择、编辑与绘图快捷键 |
| 新建空白文件 | `.icon-btn` | `bottom` | 新建空白文件 | — | 在独立存储空间创建一份新的空白设计文件 |
| 命令面板 | `.icon-btn` | `bottom` | 命令面板 | `⌘K` | 搜索并快速执行编组、对齐、图层和视图命令 |
| 下载设计源文件 | `.icon-btn` | `bottom` | 下载设计源文件 | — | 保存可双击直接打开的 .forma 原生设计文件 |
| 查看 React 代码 | `.icon-btn` | `bottom` | 查看 React 代码 | — | 预览当前画板的 React + TypeScript 源码 |
| 原型交互预览 | `.icon-btn` | `bottom` | 原型交互预览 | — | 在播放器中测试跨页跳转、浮层与响应式视口 |
| 导出独立工程 | `.header-export-btn` | `bottom` | 导出独立 React 工程 | — | 打包选中画板与原型依赖为可直接构建的 Vite + TS ZIP |

### 2. 左侧边栏、页面与图层树 — [App.tsx](../../src/editor/App.tsx)、[PagesPanel.tsx](../../src/editor/PagesPanel.tsx)、[LayersPanel.tsx](../../src/editor/LayersPanel.tsx)

| 控件 | 源码 | 弹出方向 | `data-tip` | `data-tip-kbd` | `data-tip-desc` |
| --- | --- | --- | --- | --- | --- |
| 图层页签 | `App.tsx` | `bottom` | 图层与页面 | — | 管理当前文件的多页目录与图层层级 |
| 资源页签 | `App.tsx` | `bottom` | 组件与资源库 | — | 浏览并插入原生组件、页面模板与设计规范 |
| AI 设计助手 | `App.tsx` | `bottom` | AI 设计助手 | — | 使用自然语言基于设计系统生成或局部修改可编辑图层 |
| 导入设计文件 | `App.tsx` | `bottom` | 导入设计文件 | — | 选择本地 Forma、Sketch 或 Figma 文件；第三方原稿预检后导入为独立文件 |
| 载入移动设计样例 | `PagesPanel.tsx` | `bottom` | 载入移动设计样例 | — | 打开包含 iPad、iPhone 与野径图志的 4 页综合样例（可撤销） |
| 新建页面 | `PagesPanel.tsx` | `bottom` | 新建页面 | — | 在当前文档中新增一个空白页面 |
| 复制当前页面 | `PagesPanel.tsx` | `top` | 复制当前页面 | — | 独立复制本页全部图层、辅助线与内部原型连线 |
| 重命名页面 | `PagesPanel.tsx` | `top` | 重命名页面 | — | 编辑页名（也可直接双击页面名称） |
| 删除当前页面 | `PagesPanel.tsx` | `top` | 删除当前页面 | — | 移除此页面，支持撤销恢复 |
| 折叠图层 | `LayersPanel.tsx` | `right` | 折叠图层 | — | 收起其他分支，保持选区路径，搜索时禁用 |
| 添加新画板 | `LayersPanel.tsx` | `right` | 添加新画板 | — | 在画布插入一个默认尺寸画板容器 |
| 图层可见性 | `LayersPanel.tsx` | `right` | 隐藏图层 / 显示图层 | `⇧⌘H` | — |
| 图层锁定 | `LayersPanel.tsx` | `right` | 锁定图层 / 解锁图层 | `⇧⌘L` | — |

### 3. 画布顶部控制条 — [Canvas.tsx](../../src/editor/Canvas.tsx)

以 `.toolbar-sep` 分为三组：`[撤销 | 重做]` · `[标尺与辅助线 | 智能吸附对齐]` · `[缩小 | 缩放读数 | 放大 | 适应全部内容]`。

| 控件 | 弹出方向 | `data-tip` | `data-tip-kbd` | `data-tip-desc` |
| --- | --- | --- | --- | --- |
| 撤销（支持禁用态悬停） | `bottom` | 撤销 | `⌘Z` | 新建钢笔路径时逐次移除一个草稿锚点。草稿为空时按钮禁用，连续按键也会保留文档历史。按 Esc 退出钢笔后可撤销上一步文档修改并恢复选区。 |
| 重做（支持禁用态悬停） | `bottom` | 重做 | `⇧⌘Z` | 重做已撤销的操作 |
| 标尺与辅助线 | `bottom` | 标尺与辅助线 | `⇧R` | 显示像素标尺，可从标尺边缘拖出吸附辅助线 |
| 智能吸附对齐 | `bottom` | 智能吸附对齐 | — | 拖拽时自动对齐相邻边界、中心线与辅助线（按住 ⌘ 临时关闭） |
| 缩小画布 | `bottom` | 缩小画布 | `-` | — |
| 缩放百分比读数 | `bottom` | 重置缩放至 100% | `⌘0` | 点击恢复 1:1 实际像素视图 |
| 放大画布 | `bottom` | 放大画布 | `+` | — |
| 适应全部内容 | `bottom` | 适应全部内容 | `⇧1` | 居中展示当前页面全部画板（适应选区：⇧2） |
| 画布小地图 | `bottom` | 画布小地图 | `⇧M` | 在右下角显示百屏缩略导航图，支持点击与拖拽快速定位 |

### 4. 底部悬浮创作工具栏 — [Canvas.tsx](../../src/editor/Canvas.tsx)、[ShapeTools.tsx](../../src/editor/ShapeTools.tsx)

以 `.toolbar-sep` 分为三组：`[选择 | 抓手]` · `[画板 | 形状组 | 钢笔 | 文本]` · `[置入图像或 SVG]`，全部采用 `data-tip-side="top"`。

| 控件 | `data-tip` | `data-tip-kbd` | `data-tip-desc` |
| --- | --- | --- | --- |
| 选择工具 | 选择与移动 | `V` | 选取、框选、移动与缩放图层（⌘ 点击穿透子层，⌥ 拖动复制） |
| 抓手工具 | 抓手平移画布 | `H` | 拖动画布视口平移（也可随时按住空格键拖动） |
| 画板工具 | 画板工具 | `F` | 拖拽绘制画板容器，或在右侧直接选择常用设备预设 |
| 形状主按钮（动态） | 绘制矩形 / 绘制椭圆 / 绘制直线 / 绘制多边形 / 绘制星形 | `R` / `O` / `L` / 无 / 无 | 随当前形状动态提示（如「拖拽绘制矩形，按住 Shift 绘制正方形」「按住 Shift 吸附 45° 角度」等） |
| 形状下拉箭头 | 切换更多形状 | — | 选择矩形、椭圆、直线、多边形或星形绘图工具 |
| 钢笔工具 | 钢笔矢量工具 | `P` | 点击或拖拽绘制贝塞尔矢量路径，Enter 完成编辑 |
| 文本工具 | 文本工具 | `T` | 点击画布直接输入自适应文本，或拖拽创建固定宽文本框 |
| 置入图像或 SVG | 置入图像或 SVG | — | 导入 PNG / JPG / WebP / GIF 位图或可编辑 SVG 矢量图形 |

### 5. 资源与组件库面板 — [AssetsPanel.tsx](../../src/editor/AssetsPanel.tsx)、[LibraryManagerModal.tsx](../../src/editor/LibraryManagerModal.tsx)

| 控件 | 弹出方向 | `data-tip` | `data-tip-kbd` | `data-tip-desc` |
| --- | --- | --- | --- | --- |
| 组件库管理 | `bottom` | 组件库管理 | `⌥3` | 按文件启停 iOS / Material 3 / AntD 5 / shadcn，导入/提取或打包自定义组件库 |
| 在线组件库 | `bottom` | 在线组件库 | — | 订阅团队 HTTP 地址、检查修订并审阅差异更新 |
| 供 AI Agent 使用 | `bottom` | 供 AI Agent 使用 | — | 注册当前已启用的官方组件库，允许 AI 助手检索并插入组件 |
| 导入外部组件库 | `bottom` | 导入外部组件库 | — | 从本地 .forma-library.json 文件导入共享组件与变量 |
| 保存为主组件（支持禁用态） | `bottom` | 将选区创建为主组件 | `⌥⌘K` | 单选时：「将当前选中的图层提取为可复用主组件并加入自定义库」；否则提示前置条件 |
| 添加颜色到文件（规范页签） | `left` | 添加颜色到文件 | — | 将当前所选体系的语义颜色批量写入本文件颜色变量 |
| 关闭组件详情 / 关闭组件库管理 | `bottom` | 关闭详情 / 关闭组件库管理 | `Esc` | — |

### 6. 右侧属性检视器 — [Inspector.tsx](../../src/editor/Inspector.tsx)、[PaintStack.tsx](../../src/editor/PaintStack.tsx)、[VectorInspector.tsx](../../src/editor/VectorInspector.tsx)、[TokenBinding.tsx](../../src/editor/TokenBinding.tsx)、[ColorField.tsx](../../src/editor/ColorField.tsx)、[App.tsx](../../src/editor/App.tsx)

| 分组 | 控件 | 弹出方向 | `data-tip` / 提示策略 | `data-tip-kbd` | 说明与动态/禁用行为 |
| --- | --- | --- | --- | --- | --- |
| 空选区 | 管理本地变量 / 新建或管理本地样式 | `left` | 管理本地变量 / 新建或管理本地样式 | — | 快速打开设计系统对话框 |
| 对象头 | 可见性 / 锁定 | `top` | 显示或隐藏图层 / 解锁或锁定图层 | `⇧⌘H` / `⇧⌘L` | 随选区状态动态切换 |
| 对齐与整理 | 左/水平中/右/顶/垂直中/底对齐 | `top` | 对应对齐名称 | — | 可用：「按选区边界或父容器对齐图层」；禁用：「请选中至少 2 个图层或容器内子图层」 |
| 对齐与整理 | 水平等距分布 / 垂直等距分布 | `top` | 水平等距分布 / 垂直等距分布 | — | ≥3 层可用；不足 3 层禁用并提示「请同时选中至少 3 个图层」 |
| 对齐与整理 | 智能整理 | `top` | 智能整理排列 | — | 自动对齐所选多个图层并统一行列间距 |
| 位置与矢量 | 用作/解除矢量蒙版 | `top` | 用作矢量蒙版 / 解除矢量蒙版 | — | 说明裁剪与恢复行为 |
| 位置与矢量 | 子路径运算 | — | 子路径运算 | — | 单选导入复合组的直接子路径时显示；支持保留轮廓与四种布尔运算，锁定或未分离实例禁用。 |
| 位置与矢量 | 布尔运算 4 项 / 拼合为矢量 / 水平与垂直翻转 | `top` | 继承 `title` 自动升格 | — | 保留全部 `aria-label` 与操作语义 |
| 位置与矢量 | 数值拖拽图标（`Field`） | `top` | 字段名称 | — | 数值型字段说明：「左右拖动图标可调值，↑/↓ 键微调」 |
| 位置与矢量 | 编辑矢量锚点（`VectorInspector`） | `left` | 编辑矢量锚点 | `Enter` | 进入路径节点与贝塞尔手柄编辑模式 |
| 布局与外观 | 锁定宽高比 | `left` | 锁定宽高比 / 已锁定宽高比 | — | 修改宽或高时按原比例等比缩放 |
| 布局与外观 | 自动布局 4 模式 | `top` | 自由定位 / 水平自动布局 / 垂直自动布局 / 网格布局 | 垂直：`⇧A` | 分别说明对应排布逻辑 |
| 布局与外观 | 自动换行 / 9 宫格对齐 / 独立内边距 / 独立圆角 | `top` / `left` | 自动换行 / 各方位对齐 / 分别设置四边内边距 / 分别设置四角圆角 | — | 开关态文案随当前状态切换 |
| 填充/描边/效果 | 添加填充层 / 绘制设置 / 重排 / 显隐 / 移除填充 | `left` / `top` | 添加填充层 / 设置 / 显示 / 隐藏 / 移除 | ⌥ ↑ / ↓ | 叠加填充最多 16 层 |
| 填充/描边/效果 | 添加描边 / 移除描边 / 内中外描边位置 / 添加效果 / 切换效果类型 / 移除效果 | `left` / `top` | 添加描边 / 移除描边 / 添加效果 / 切换效果类型 | ⌥ ↑ / ↓ | 描边 16 层，内外阴影合计 32 层 |
| 变量与取色 | 绑定/解绑变量、关闭变量列表、关闭颜色选择器 | `top` / 自动 | 变量状态 / 关闭 / 关闭颜色选择器 | `Esc` | 解绑提示「解除变量绑定，保留当前值」 |

### 7. 浮动编辑栏与弹窗工具条 — [InlineText.tsx](../../src/editor/InlineText.tsx)、[VectorEditor.tsx](../../src/editor/VectorEditor.tsx)、[FileBrowser.tsx](../../src/editor/FileBrowser.tsx)、[DesignSystemDialog.tsx](../../src/editor/DesignSystemDialog.tsx)、[PreviewDialog.tsx](../../src/editor/PreviewDialog.tsx)、[App.tsx](../../src/editor/App.tsx)

| 区域 | 控件 | 弹出方向 | `data-tip` | `data-tip-kbd` | 说明 / 禁用行为 |
| --- | --- | --- | --- | --- | --- |
| 行内富文本栏 | 加粗 / 斜体 / 下划线 / 删除线 / 选区字体设置 | `bottom` | 局部加粗 / 局部斜体 / 局部下划线 / 局部删除线 / 选区字体设置 | `⌘B` / `⌘I` / `⌘U` / — | 未选中文字范围时禁用并提示「请先拖选一段文字」 |
| 矢量路径编辑栏 | 完成路径编辑 | `bottom` | 完成路径编辑 | `Enter` | 退出锚点编辑模式 |
| 本机文件弹窗 | 导入为独立文件 / 新建设计文件 / 关闭本机文件 | `bottom` | 导入为独立文件 / 新建设计文件 / 关闭本机文件 | `—` / `—` / `Esc` | 均采用 `.icon-btn.icon-btn-sm` |
| 变量与样式弹窗 | 撤销 / 重做 / 导入 / 导出 / 关闭 / 新建集合 / 关闭变量详情 | `bottom` / `left` | 撤销 / 重做 / 导入变量与样式 / 导出变量与样式 / 关闭变量与样式 / 新建变量集合 / 关闭详情 | `⌘Z` / `⇧⌘Z` / `—` / `—` / `Esc` | 撤销/重做支持禁用态悬停 |
| 原型预览弹窗 | 重置原型状态 / 关闭预览 | `bottom` | 重置原型状态 / 关闭预览 | `—` / `Esc` | 恢复初始页面、变量与交互控件状态 |
| 代码预览与错误提示 | 关闭代码预览 / 关闭提示 | `bottom` / `top` | 关闭代码预览 / 关闭提示 | `Esc` / `—` | 统一 `.icon-btn.icon-btn-sm` |

---

## 六、接入清单与验收标准

后续新增任何图标入口、工具条或弹窗按钮时，须逐项确认：

1. **样式一致**：按所在区域选用 `.icon-btn`（28px）、`.icon-btn.icon-btn-sm`（24px）或 `.tool-btn`（34px），同栏跨组使用 `.toolbar-sep`。
2. **属性完备**：提供 `aria-label`、`data-tip`，有快捷键必配 `data-tip-kbd`，非自解释图标或有前置条件的禁用按钮必配 `data-tip-desc`，显式声明 `data-tip-side` 防止遮挡相邻控件。
3. **无零散原生气泡**：不单独引入第三方 tooltip 组件，统一走全局 `<TooltipHost />`。
4. **回归验证**：
   - 运行 `npm run format:check`、`npm test`、`npm run build`；
   - 在真实浏览器检查冷悬停（260ms）、相邻图标热切换（0ms）、禁用态悬停、`Esc` 收起、原生 `title` 离开即还原以及窄/短视口不裁切；
   - 运行 `npm run test:browser -- editor-panels library-tokens files storage complex` 确认不破坏既有菜单/文件定位与 8,288 层拖拽帧率基线。

## 0.2.1 的侧栏、命令和属性协议

- 宽度 ≥950 px 时两侧面板独立显隐；≤949 px 初次进入时均收起，一次打开一侧；≤620 px 面板覆盖画布。显隐保留选区，不写历史。「折叠图层」收起其他分支，保留选中项的祖先，搜索时禁用。
- 命令面板的箭头键在可用项间移动，输入框回车只执行首个可用结果。输入法组合期间不提交，零结果显示「无匹配操作」；只有禁用结果时回车保持打开。Esc 返回触发入口，顶栏 Tab 可继续移焦。
- 多选时 HEX 与不透明度分别显示 Mixed。提交一个通道只更新该通道；未改动直接离开不生成写入。数值空输入或非法草稿失焦恢复实际值，指针拖动取消不提交。多选文字和形状时颜色分别写入其文字色与填充。
- 固定列网格子层在右栏显示「跨列数」，默认 1。320 px 三列、间距 10 px 时，跨度 2 的 Fill 卡片宽 210 px，下一项 x=220，再下一行 y=50（行高 40 px）。面板、预览及下载工程共用验收夹具。
- 复测 `npm run test:browser -- editing-workflow editor-panels aura`，独立工程从完整浏览器回归产物运行 `npm run test:exports`。0.3.0 的宽度交互见下节。

## 0.3.0 的侧栏、网格、变量与原型

- 窗口宽度至少 950 px 时，可拖左栏分隔线至 200–360 px、右栏至 256–400 px。焦点在分隔线上时，方向键移动 8 px，Shift 加方向键移动 32 px，Home/End 到两端。松手记忆本浏览器宽度。⌘/Ctrl + Shift + 反斜杠收起或恢复此前可见的面板，收起包含焦点的侧栏后焦点返回画布。
- 网格子层的跨行、跨列输入为 1–64。容器可选内容行高或输入 1–10000 px 固定行高。窄容器断点使用容器边框盒宽度，等于阈值即生效。默认阈值 600 px、窄屏 1 列，未指定窄间距时继承原间距。网格区可从当前画板创建并复用布局样式。
- 线性、径向渐变的每个色标可以绑定作用域允许填充的颜色变量。更换模式时解析该模式的值。修改色标透明度可保留绑定，手输替代颜色时解除该色标引用。
- 原型动作已设置跳转或浮层目标时，可从右栏定位其画板，包括其他页；通过「返回连线来源」恢复来源页和选区。
- 复测使用 `designer-delivery`、`library-tokens`、`cross-page`。在 721×600、1024×480 与 1440×900 窗口检验侧栏、深层选择和交付入口位置。

## 0.5.1 已验收的面板交互

[完整编号与双端操作](EDITOR-PANEL-ACCEPTANCE.md)。04.01 画板预设提供 393×852 的 iPhone 16、390×844 的 iPhone 13/14 和 1024×768 的横屏平板。04.12 投影行的上移和下移按钮在共同可见的效果列表内逐项交换，边界按钮禁用，多选时一次撤销恢复各层。07.01 代码预览支持 Tab 在弹窗内循环、Esc 关闭，焦点回到打开按钮。

## 0.6.0 工具入口

03.04 钢笔编辑工具栏的「从锚点连接分支」在选中锚点后可用，激活状态由按钮的 `aria-pressed` 表示。04.17 本地主件的「组件变体」内可选择「在画布排列组件集」。已验证的落点、间隔、撤销与选区结果见[专业编辑规格](PROFESSIONAL-EDITING.md)。

## 0.17.0 画板标题、对齐图标与高级矢量轮廓化入口

- **画板/分区/组件标题（[ArtboardLabel.tsx](../../src/editor/ArtboardLabel.tsx)）**：页面根画板、分区（`.section-title-pill`）、组件集、主组件、组件实例及分区内直接子画板均支持点击选中、拖拽整体移动、`Shift` 轴锁与多选联动、`Option/Alt` 拖出复制副本、双击画布原位 IME 安全重命名（未完成组合态切换页签不写入半截草稿）、悬停高亮轮廓及右键自动选中；无障碍名称按节点类型精确区分 `画板` / `分区` / `组件集` / `主组件` / `组件实例`，在空格平移、抓手、绘图、框选与 DevMode 下自动透传让位。
- **对齐与分布工具条（[Inspector.tsx](../../src/editor/Inspector.tsx)）**：全部 8 枚控件按语义与 Lucide 基准线方向一一对应并标注 `data-align-id`：`left`（`AlignStartVertical` 左对齐）、`center`（`AlignCenterVertical` 水平居中）、`right`（`AlignEndVertical` 右对齐）、`top`（`AlignStartHorizontal` 顶对齐）、`middle`（`AlignCenterHorizontal` 垂直居中）、`bottom`（`AlignEndHorizontal` 底对齐）、`horizontal`（`AlignHorizontalSpaceAround` 水平等距分布）、`vertical`（`AlignVerticalSpaceAround` 垂直等距分布）；与右键菜单、命令面板和领域 `alignOperations` 共享 `isEditActionEnabled`（支持自动布局内 `absolutePosition` 绝对定位子图层，按真实禁用原因展示提示）。
- **高级矢量编辑与轮廓化（[VectorEditor.tsx](../../src/editor/VectorEditor.tsx)、[VectorInspector.tsx](../../src/editor/VectorInspector.tsx)）**：矢量编辑浮栏支持多锚点框选计数徽标与「弯曲工具（Bend）」切换（默认态按住 `Option/Alt` 临时弯曲曲线段、单击锚点切换平滑/尖角）；描边轮廓化与文字转轮廓统一绑定快捷键 `⇧⌘O`，同步接入右键菜单、命令面板（`⌘K`）与右侧属性栏按钮并共用 `isEditActionEnabled`。

## 0.18.0 系统字体转轮廓、视口自适应弹层与标准 UI3 轻提示规范

- **系统与全格式字体转轮廓（[FontAssets.tsx](../../src/editor/FontAssets.tsx)、[text-outline.ts](../../src/infrastructure/text-outline.ts)）**：文字节点使用系统字体栈（如 `system-ui, sans-serif`）执行 `⇧⌘O` 或右栏「文字转轮廓」时，按「文档嵌入字体 → 桌面端 Electron IPC / 本机回环系统字体 → 浏览器 `queryLocalFonts()`」顺序自动按字形解析真实轮廓（含中英混排多字体自动回退），不再要求先手动导入 TTF/OTF；字体导入控件放宽至 `.ttf,.otf,.ttc,.otc,.woff,.woff2` 六种后缀并支持 TTC/OTC 多字面选择与单面规范提取，未解析到对应本机字形时才给出清晰提示。
- **视口自适应弹层引擎（[useAnchoredPopover.ts](../../src/editor/useAnchoredPopover.ts)）**：右侧属性面板全部 5 类弹层（颜色选择器 `ColorField`、变量绑定 `VariablePicker`、样式绑定 `StylePicker`、组件插槽替换 `SlotSwapPicker`、高级字体设置 `type-details-popover`）统一接入真实 DOM 尺寸测量 + `ResizeObserver` + 窗口 `resize` / 面板滚动重算，严格保持至少 `12px` 视口边距、底部空间不足自动上移/翻转、按落点 `top` 动态设置 `maxHeight` 内部滚动、有界拖拽零死区，以及切换 Tab/文档会话失活收口与计算可见性安全的键盘焦点恢复。
- **标准 Forma UI3 顶部轻提示（[ToastHost.tsx](../../src/editor/ToastHost.tsx)）**：废弃旧版右下角全框红边 `.toast`，统一为锚定于当前活跃画布容器顶部居中（`top: 12px`）的 UI3 胶囊浮层，动态避让已展开弹层、底部浮动工具栏、左右面板与小地图；使用 `--bg-elevated` / `--border-subtle` / `--shadow-popover` 与语义图标/柔和色条区分 `info` / `success` / `warning` / `error`，支持最多 4 条队列与 `info`/`success` 4.5s 自动收起（悬停或键盘聚焦暂停计时），11 处懒加载占位独立使用 `.panel-loading-pill` 不再混用轻提示样式。
- **右栏全量控件交互与无障碍规范**：所有右栏写操作在存在外部 AI 提案预览时统一保护不误清提案；多选不同表单控件编辑可访问名称时逐节点保留原有 `control` 类型；输入草稿统一支持 IME 组合态保护、`Escape` 取消不误提交与越界回滚；`TooltipHost` 自动关联 `aria-describedby`；多 Tab 编辑器为左右栏分配每页签唯一 DOM ID，确保 `PanelDivider` 拖宽与键盘调宽严格作用于当前活跃标签页。

## AI 输入区的设计助手来源

侧栏和画布快捷输入均提供「设计助手来源」。侧栏已连接内置模型时，该选项位于「+」。已有引用、图片时切换到本机 Codex 会保留标签，提示移除或切回，禁止发送。选择「本机 Codex」时，空选区生成新流程，单选图层修改选区，多选时禁用发送。「查看改动」可展开逐项前后值，采纳和丢弃沿用现有操作栏。[交互与字段规格](AGENT-PROVIDER-AND-CANVAS-CHAT.md#本机-codex-选区改稿0200)

## 0.22.0 Forma AI Wave A + Wave B 交互控件与入口台账

全部新增样式均位于 `@layer panels`（[agent-wave-a.css](../../src/editor/agent-wave-a.css)、[agent-wave-b.css](../../src/editor/agent-wave-b.css)，`0` 新增 `!important`），图标按钮均提供 `aria-label` 与标准 `data-tip` / `TooltipHost` 提示：

| 区域 | 控件 / 入口 | 无障碍名称与行为规格 |
| --- | --- | --- |
| 顶栏右侧操作区 | 动态视觉风格滑块 | `aria-label="动态视觉风格"`，展开可拖拽视口自适应浮层 [StyleSlidersPopover.tsx](../../src/editor/StyleSlidersPopover.tsx)（`role="dialog", aria-label="动态视觉风格滑块"`），含「留白密度」「圆角曲率」「色彩饱和度」「主色倾向」4 滑块、4 排版风格单选、「重置风格滑块」与「应用当前视觉风格」，重置后自动回焦弹层并响应全局 `Escape` 关闭。 |
| 顶栏右侧 / AI 输入栏 / 右键菜单 | 截图或草图逆向重构 | `aria-label="截图或草图逆向重构"`，打开 [SketchReconstructModal.tsx](../../src/editor/SketchReconstructModal.tsx)（`role="dialog"` 标题 `截图 / 草图智能重构为组件`），支持拖拽/粘贴/选图/位图右键预载、选择目标组件库与严格度（`role="radio"`），未配视觉模型时展示明确提示与配置入口。 |
| AI 左侧栏 | `DESIGN.md` 美术指导卡 / 3 方案开关 / 路由策略 / 试玩活原型 | 可折叠 [DesignDirectionCard.tsx](../../src/editor/DesignDirectionCard.tsx)（`展开/收起 DESIGN.md 美术指导`、`编辑 DESIGN.md 美术指导`、`应用美术指导到文档`）；输入栏底部「3方案」（`aria-label="3方案并排探索"`，选区非空时自动重置禁用）与「模型路由策略」下拉（默认「遵循配置」）；采纳含原型交互的提案后显示「点击试玩活原型」（`aria-label="点击试玩活原型"`）直达 [PreviewDialog.tsx](../../src/editor/PreviewDialog.tsx)。 |
| 画布顶部悬浮区 | 多方案并排探索控制条 | 采纳 3 方案提案后显示 [ExplorationBar.tsx](../../src/editor/ExplorationBar.tsx)（`role="region", aria-label="多方案并排探索控制条"`），含 `role="tab"` 的 `方案 A/B/C` 切换（自适应弹性收缩不裁切）及「采用选中方案」「全部保留方案」「取消探索方案」。 |
| 底部浮动工具栏 / 画布右键菜单 | Touch Edit 图钉局改 | 工具栏 `aria-label="Touch Edit 图钉局改"`（`aria-pressed`）开启 [CanvasPinOverlay.tsx](../../src/editor/CanvasPinOverlay.tsx)（`data-testid="canvas-pin-overlay"`），支持点击钉图钉或拖出选区框、顶部汇总条「统一发起AI修改 / 清空 / 退出图钉模式」、锚定批改气泡（`1000` 字计数、`发起局改`、`Escape` 逐级收起）且输入框不挂悬停提示以免遮挡提交按钮。 |
| 右栏填充 / 模型设置 | AI 图像工作室 & 生图插件页 | 填充标题行 `aria-label="AI 生图到当前图层"` 展开 [ImageStudioSection.tsx](../../src/editor/ImageStudioSection.tsx)（`AI 生图`、`换背景`、`去背抠图`、`配置生图服务`），无云端生图配置时「去背抠图」仍离线可用；[ModelConfigModal.tsx](../../src/editor/ModelConfigModal.tsx) 新增「图像生成」标签页（[ImageProviderConfigTab.tsx](../../src/editor/ImageProviderConfigTab.tsx)）。 |
| 组件库管理 / 开发模式 | Code Connect 代码同步与源码映射 | [LibraryManagerModal.tsx](../../src/editor/LibraryManagerModal.tsx)「本文件与自定义」页提供 `aria-label="打开 Code Connect 代码同步"` 唤起 [CodeConnectModal.tsx](../../src/editor/CodeConnectModal.tsx)；[DevModePanel.tsx](../../src/editor/DevModePanel.tsx) 为带 `codeConnect` 的组件实例渲染 `<section aria-label="Code Connect 源码映射">`，展示具名/默认 `import`、源码路径、Props 映射及一键复制调用示例。 |

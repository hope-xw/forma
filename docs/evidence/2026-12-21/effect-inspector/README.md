# 设计属性面板操作复核

- **最近更新日期** 2026-12-21
- **状态**：已实施并验收
- **关联源码** [效果列表](../../../../src/editor/EffectInspector.tsx) · [绘制行](../../../../src/editor/PaintStack.tsx) · [领域规则](../../../../src/domain/effects.ts) · [布局](../../../../src/editor/effect-inspector.css) · [工作台](../../../../src/editor/layers.css)

[打开 15 组可切换的原尺寸对照](index.html) · [逐项参考](../../../initiatives/2026-12-21-effect-inspector/PRD.md) · [操作规格](../../../specs/EDITOR-UI-CONTROLS.md#效果与绘制行) · [模块与文件](../dependency-isolation/README.md)

## 从截图中的入口开始

在工作台打开「Forma Mobile · 界面研究室」→ 第 4 页「Field Atlas · 野径图志」→ 选择「iPad · 雾岭路线规划」。该画板为 1180 × 820，半径 24，填充绑定 `paper`。快捷复测地址为开发服务器或生产预览下的 `/?example=mobile-studio&edition=atlas&page=atlas&node=atlas-tablet-root`。比较 0.37.0 和 0.38.0 候选，使用相同样例、同一缩放与相同窗口。参考为用户的两张效果截图和 [Figma 官方帮助](https://help.figma.com/hc/en-us/articles/360041488473-Apply-effects-to-layers)，没有操作用户的 Figma 文件。

原先加号只会追加一条投影，玻璃预设和模糊有各自的常驻控件。设计师需要先知道某种效果属于哪一组，再找入口。这次从添加、修改到清空共用一套操作。

| 操作 | 0.37.0 | 0.38.0 候选 |
| --- | --- | --- |
| 尚未添加任何效果 | [玻璃关闭，模糊折叠](effects-before-empty.png)，107 px | [只显示标题、样式与添加](effects-after-empty.png)，37 px |
| 只要一层液态玻璃 | 找到独立开关，选常规或清透。加号会额外产生投影 | [加号直接选类型](effects-after-add-first.png)，[只出现液态玻璃一行](effects-after-only-glass.png)。Esc 取消没有临时记录 |
| 查三层阴影 | [三条投影](effects-before-three.png)，215 px | [三行含显隐和移除](effects-after-three.png)，143 px |
| 打开第二条投影 | [参数挤开面板](effects-before-opened.png)，350 px | [设置在画布侧浮动](effects-after-shadow.png)，右栏保持 143 px |
| 更换效果 | 内阴影复选框与多个独立属性 | 点[设置标题](effects-after-blur-types.png)从同一菜单更换。确认一次、撤销一次。隐藏再显示保留数值 |
| 多层填充、描边 | [256 px 深色栏](paint-before-dark.png)，分别为 243、277 px | [快捷行](paint-after-dark.png)分别为 143、177 px。调整按钮打开设置，拖动或 ⌥ ↑ / ↓ 排序 |
| 基础渐变 | [内联全部色标](base-before-gradient.png)，285 px | [渐变行](base-after-gradient.png)为 75 px。点色块调出[渐变设置](base-after-popup.png) |

Figma 文档描述了添加默认投影后再切换的路径。Forma 直接打开选择菜单，投影默认聚焦，按 Enter 快速添加投影。内阴影、投影、图层模糊、背景模糊与液态玻璃均为真实可编辑类型。常规、清透和透光、折射、高光只在玻璃设置内出现。鼠标与方向键共用一个高亮项，键盘切换后，停在原位置的指针不会误导选取。

**边界**　内外阴影共 32 层，可以自由调整阴影间的顺序。两种模糊和玻璃各一层，按固定阶段渲染。当前玻璃可用于支持材质的纯色画板、矩形与椭圆。不可用项保留原因提示。参考图中的噪点、纹理、着色器和渐变模糊尚未实现。这里的结论覆盖指定交互，不宣称和 Figma 的渲染、参数或所有操作等价。

## 两处间距及同类问题

[同稿几何数据](../dependency-isolation/geometry.json) · [三引擎逐项结果](workflows.json) · [工作台边界测试](../../../../scripts/check-workspace-layout.browser.js) · [圆角测试](../../../../scripts/check-corner-layout.browser.js)

- **圆角文字压线**　图标加文字复用了单行布局按钮高度。1470 × 956 浅色下，原行高 28 px、按钮 24 px，文字底部越过分区边缘 1 px。单独为图文控件分配 48 px，按钮最小高 44 px。Chromium、WebKit、Firefox 浅色常规标签距分区底部分别为 18、17.52、16 px。底色到分割线留 8 px，自定义与滑块间距 6 px。另测 1180 × 520 深色、自定义、256 px 最窄栏。位置、布局的单行按钮保持原高。[旧图](../dependency-isolation/ui/before-light.png) · [新图](../dependency-isolation/ui/after-light.png)
- **工作台上方空带**　网格固定留 44 px，标题栏实际为 40 px。1438 × 920、DPR 2 时，标题栏底边在 y=76，左右栏和画布从 y=80 开始。改用内容高度，三区起点均为 y=76。窄窗换行时按实际高度增长。[旧图](../dependency-isolation/ui/shell-before-1438.png) · [新图](../dependency-isolation/ui/shell-after-1438.png)
- **窄窗菜单**　390 px 宽，顶栏溢出由 89 px 降至 0。1024 × 620 下原文件菜单尾项越出窗口，缩放菜单与底部绘图工具可能互挡。覆盖 1438、1024、950、720、640、390、320 px 七档，核对两种主题、折叠侧栏、菜单末项可点击及画布工具位置。[窄窗](../dependency-isolation/ui/menus-after-390.png)
- **绑定名与色值争宽**　[本次中间稿](binding-draft.png)在默认宽度中把「品牌主色」裁为「品牌…」。长变量名在 326 px 栏宽又把六位色值挤到 43.75 px。[最终行](binding-final.png)优先给色值留六位等宽字符，变量按余量伸缩。内容区宽度 ≤264 px 时保留图标和解绑。对两个名称分别从 256 到 400 px 逐像素量取，三引擎每个名称各 145 档，六位 D、100% 和行尾按钮完整。长名允许省略，保留全称提示。[分档数据与修复前的失败位置](widths.json)

- **横向滚动条遮住末项**　Mac 包在 320 × 560 的模拟视口触发了命中失败。分割线占 100% 宽，叠加两侧外距后，滚动内容宽 220 px，菜单内容区宽 212 px。改为按剩余空间撑开。在 Chrome、WebKit 与 Firefox 逐个实点 320、950、1438 px 三种宽度，横向溢出由 8 px 降至 0。另验页面、画布与图层右键菜单。Mac 窗口最小尺寸为 1024 × 620，320 × 560 使用离屏模拟视口。[首包](menu-mac-draft.png)和[终包](menu-mac-final.png)的菜单项坐标相同，中心落点从容器变为按钮文字。[逐项数据](menu-width.json)

## 主操作与数据安全

1. [类型和多选](../../../../scripts/check-effect-inspector.browser.js)检查空状态、各种切换、取消、数值越界、无效草稿、显隐、32 层上限、拖动及键盘排序。设置与取色器逐层 Esc，关闭设置回到对应按钮。验证两实例局部覆盖、风格定义、保存及原生文件重开。锁定、局部效果、多选和旧版隐式材质另有单测。
2. [键盘](../../../../scripts/check-inspector-focus.browser.js)在移除同列连续两条阴影、绘制层和最后一个效果后继续按 Delete 和 Backspace。前者曾误删画布选区，后者在 WebKit 可能后退。现在焦点选择仍在的同列、上一个或同区加号。可编辑文本保留原生退格，回到画布能删除和撤销。
3. [填充与描边](../../../../scripts/check-paint-inspector.browser.js)保留透明度 37% 与绑定，渐变设为 64°、首个色标 15%，隐藏并恢复。另一图层移除底色，独立背景模糊 17 px，玻璃折射 52。验证文件、原型与导出的 React 工程。分别核对填充、描边、效果和颜色设置的嵌套焦点。
4. 按住对比、滑块松手、Esc 后继续移动、失焦及撤销均检查实际值和历史。拖动预览保持对齐栏原高度，避免控件原先 34 px 的跳动。40 个浮窗位置检查覆盖拖出边界后立即反向移动。
5. [玻璃采样](../../../../scripts/check-mobile-glass.browser.js)用斜纹板比较折射。WebKit 取样面原先跟随外层滤镜偏移，改为在镜片内建立定位坐标。宽 350 px 时中心变化 38.70 → 0，上下边缘变化 8.83 / 40.93 → 16.14 / 15.32。移动底图仍产生变化 41.93。另查 62% 缩放，中心变化 0。数值是测试定义的采样差，不能直接作为其他图稿的视觉评分。[原图](webkit-before.png) · [修复](webkit-after.png)

## 用同一画板保存、重开和导出

[下载本次实测的可编辑样例](field-atlas-glass.forma) · [工作台回放脚本](verify-atlas.browser.js) · [0.38.0 三引擎和 Mac 记录](atlas-0.38.0.json)

在 Forma 0.38.0 中点「文件 → 打开设计文件」，选择 `field-atlas-glass.forma`，在第 4 页选中「iPad · 雾岭路线规划」，点「效果 → 液态玻璃」。从浮窗标题切换成背景模糊，点一次撤销即可恢复玻璃。

从工作台点「移动设计研究室」进入第 4 页，先确认 iPad 画板没有效果。只添加液态玻璃，选「清透」，把折射改到 56，隐藏再显示。从标题切到背景模糊，撤销一次，玻璃及数值还原。效果区从 37 px 变成 75 px，打开浮窗时也为 75 px。

保存 .forma 后先在原稿移除玻璃，再从文件菜单打开刚保存的副本。验证页签增加一个、四页原稿的目标画板仍为 1180 × 820，圆角 24，透光 83、折射 56、高光 84。进入原型，打开详情再返回。Mac 端从只读安装包启动的独立测试副本也跑通此流程，并核对导出 ZIP 中设计数据。

三种 Web 引擎分别从重开的文件导出 React 工程，独立安装、构建和运行。打开详情、分享、关闭、返回，检查玻璃面尺寸、指针穿透和填充变量 `atlas-paper`。该画板是独立根节点，后面没有另一层图稿。Chrome 走原生背景取样，WebKit、Firefox 走回退显示，保留材质参数。带底图的实时折射用上面的斜纹图和移动组件单独核验。

### 从交付文件复测

[复测脚本](verify-sample.mjs)和[逐引擎记录](sample.json)另用全新测试配置，分别打开对照页下载的数据和磁盘上的 `.forma`。三个引擎各两份独立副本，每份执行以下操作。

1. 比较打开前后的标签。旧标签保留，新文件取得独立编号。只接受选择器发出点击和确认的操作。
2. 隐藏玻璃，等待保存后刷新。回到同一文件，恢复显示并核对透光 83、折射 56、高光 84。
3. 从设置标题切到背景模糊，改成 18 px。保存后刷新，只保留背景模糊和正确数值。
4. 移除模糊，保存后再次刷新。效果列表为空，高度 37 px。复核原样例的字节内容未变。

调试时，Firefox 在自动化点击后发出 `cancel`，随后测试工具又直接向输入框交入文件。空白 HTML 的原生文件输入框也能复现这组事件。验收中先读取原标签，记录选择事件，遇到取消、原标签被占用、文件编号改变都会失败。未屏蔽取消事件，未把自动化注入当作系统文件选择器的手动操作。

## 覆盖范围

[界面矩阵](matrix.json)覆盖 52 种选区 × 设计与原型 × 浅色常规栏与深色窄栏。浅色窗口 1440 × 912，栏宽 292 px。深色窗口 1440 × 620，栏宽 256 px。每轮先核对图层树中的实际选区。除控件与栏边界，还量取已展开的文字行、相邻控件、原生输入框和折叠标题。排除收起的内容与滚动经过固定页签的部分。Chrome 159 核对 3,644 段未省略文字，WebKit 和 Firefox 各 3,638 段。三种引擎分别记录到 6 处带完整名称提示的超长组件名省略。没有对全部可能的内容长度、字号、操作系统与设备作保证。

复测时发现 Chromium 在原生 `details` 展开但 React 尚未挂载「更多属性」字段时，偶发少记 3 个控件。更新[检查脚本](../../../../scripts/check-inspector-matrix.mjs)等到「父容器」可见，按相同 208 个状态复测每个引擎。两种主题下各有 3,671 个设计页和 492 个原型页控件，逐组选区数量一致。这项调整只影响测试。

[逐位置检查](positions.json)使用独立导入的测试文件。Chrome 159 中汇总 9,676 个位置，共 15,016 条记录，含 5,936 次点击、1,842 条改值和 5,728 条选项。另测 5,816 处按键。正式版已在 HEX 字宽和菜单修复后重跑逐位置检查、键盘检查和三引擎界面矩阵。重复出现的相同控件在不同选区各记一次，选择框的各选项单列。检查操作后选区、数值、撤销、焦点与可用性。键盘另起一轮，聚焦每个可用按钮和折叠标题后分别按 Backspace、Delete，验证焦点、选区和值保持。两轮的位置、名称与数量必须逐页匹配。没有把位置数当成独立功能数，也没有对每个弹窗内所有组合做穷举。

[流程数据](workflows.json)单列 Chrome 159、WebKit 27.2、Firefox 159 每个引擎的 17 条重点流程和 3 个独立 React 工程。加入焦点专测后的正式版完整结果见下。浏览器均运行在 macOS 27.3 arm64，使用隔离测试数据。无真实模型或物理移动设备参与。

## 0.38.0 正式版

- [浏览器和桌面回执](release-0.38.0.json)中，Chrome 159 的 92 条默认流程和从界面导出的 51 个独立 React 工程均通过，工程逐个安装、构建并在浏览器中运行。三引擎重点复测与默认流程有重叠，未相加。Node 测试 2,140 项通过、2 项跳过、0 项失败。两项跳过为真实 Codex CLI 与 Node 环境下的 IndexedDB，后者已在[三个浏览器内核](../dependency-isolation/storage-0.38.0.json)单独实测。
- [只读 DMG](../desktop-0.38.0.json)核对签名、版本和应用内容。在独立配置与临时后台副本中，用 Electron 45.4.1 离屏回放 18 条流程，另核对两个导出工程。覆盖属性、原型、保存重开、菜单与短窗。安装包为 Mac arm64 本地临时签名，未经 Apple 公证。未替换系统已安装的 Forma。
- [原生菜单](mac-menu.json)有 13 个顶层标题。10 组复查覆盖 200 个静态位置，去重后 194 个。另核对[窗口内菜单](menu-width.json)在 320 × 560 模拟视口的滚动范围与末项命中，见[修复前](menu-mac-draft.png)和[修复后](menu-mac-final.png)。未将离屏输入计作实体键盘操作。
- [样例文件与离线对照页](sample.json)在三个引擎分别以 320、390、650、1024、1440 px 宽度切换所有 15 组图片，检查解码、水平溢出与方向键循环。每个引擎下载的 182,202 字节设计文件均与已重开的原件一致。`file:` 模式内置一份相同的文件，以兼容 WebKit 的本地文件隔离。
- [源码、依赖与独立重建](../dependency-isolation/README.md)列出单独检查的工程范围与第三方边界。

## 复查

```sh
# 启动隔离的本地预览并设置 FORMA_URL，每个引擎单独运行
npm run test:browser -- effect-inspector paint-inspector inspector-focus corner-layout workspace-layout
npm run test:exports -- paint-inspector
# 在临时检出目录中加入工作台样例复测脚本，使用独立档案和输出目录
cp docs/evidence/2026-12-21/effect-inspector/verify-atlas.browser.js scripts/check-atlas-effects.browser.js
BROWSER_ENGINE=chromium npm run test:browser -- atlas-effects
BROWSER_ENGINE=chromium npm run test:exports -- atlas
node scripts/check-inspector-matrix.mjs --screenshots
node docs/evidence/2026-12-21/effect-inspector/verify-sample.mjs
# 两轮独立的 Chromium 控件检查
script=docs/evidence/2026-12-19/selection-review/positions.mjs
FRESH=1 OUT=output/positions node "$script"
FRESH=1 KEYS_ONLY=1 OUT=output/position-keys node "$script"
node docs/evidence/2026-12-21/effect-inspector/verify-positions.mjs output/positions output/position-keys
```

## 公开下载

北京时间 2026-12-21 12:18 发布 [Forma 0.38.0](https://github.com/hope-xw/forma/releases/tag/v0.38.0)。[源码标签](https://github.com/hope-xw/forma/tree/v0.38.0)指向 `aa2504557e24343d24300639004175a8661908b0`。[发布回执](publication.json)覆盖 0.37 与 0.38 共 8 个附件。另以匿名 HTTPS [完整下载本次 4 个附件](downloads.json)，逐件比较本地文件、只读安装包回执、GitHub 元数据和下载内容的字节数与 SHA-256。核验 Latest 后本地仅保留 0.38.0 的 DMG、ZIP 与两份 blockmap。

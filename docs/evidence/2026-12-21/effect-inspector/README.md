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

## 主操作与数据安全

1. [类型和多选](../../../../scripts/check-effect-inspector.browser.js)检查空状态、各种切换、取消、数值越界、无效草稿、显隐、32 层上限、拖动及键盘排序。设置与取色器逐层 Esc，关闭设置回到对应按钮。验证两实例局部覆盖、风格定义、保存及原生文件重开。锁定、局部效果、多选和旧版隐式材质另有单测。
2. [键盘](../../../../scripts/check-inspector-focus.browser.js)在移除同列连续两条阴影、绘制层和最后一个效果后继续按 Delete 和 Backspace。前者曾误删画布选区，后者在 WebKit 可能后退。现在焦点选择仍在的同列、上一个或同区加号。可编辑文本保留原生退格，回到画布能删除和撤销。
3. [填充与描边](../../../../scripts/check-paint-inspector.browser.js)保留透明度 37% 与绑定，渐变设为 64°、首个色标 15%，隐藏并恢复。另一图层移除底色，独立背景模糊 17 px，玻璃折射 52。验证文件、原型与导出的 React 工程。分别核对填充、描边、效果和颜色设置的嵌套焦点。
4. 按住对比、滑块松手、Esc 后继续移动、失焦及撤销均检查实际值和历史。拖动预览保持对齐栏原高度，避免控件原先 34 px 的跳动。40 个浮窗位置检查覆盖拖出边界后立即反向移动。
5. [玻璃采样](../../../../scripts/check-mobile-glass.browser.js)用斜纹板比较折射。WebKit 取样面原先跟随外层滤镜偏移，改为在镜片内建立定位坐标。宽 350 px 时中心变化 38.70 → 0，上下边缘变化 8.83 / 40.93 → 16.14 / 15.32。移动底图仍产生变化 41.93。另查 62% 缩放，中心变化 0。数值是测试定义的采样差，不能直接作为其他图稿的视觉评分。[原图](webkit-before.png) · [修复](webkit-after.png)

## 覆盖范围

[界面矩阵](matrix.json)覆盖 52 种选区 × 设计与原型 × 浅色常规栏与深色窄栏。浅色窗口 1440 × 912，栏宽 292 px。深色窗口 1440 × 620，栏宽 256 px。每轮先核对图层树中的实际选区。除控件与栏边界，还量取已展开的文字行、相邻控件、原生输入框和折叠标题。排除收起的内容与滚动经过固定页签的部分。Chrome 159 核对 3,632 段未省略文字，WebKit 和 Firefox 各 3,638 段。三种引擎分别记录到 6 处带完整名称提示的超长组件名省略。没有对全部可能的内容长度、字号、操作系统与设备作保证。

[逐位置检查](positions.json)使用独立导入的测试文件。Chrome 159 中汇总 9,676 个位置，共 15,016 条记录，含 5,936 次点击、1,842 条改值和 5,728 条选项。另测 5,816 处按键。该轮位于最后的 HEX 字宽调整之前，调整后重新核对上述完整三引擎矩阵、栏宽与重点工作流。重复出现的相同控件在不同选区各记一次，选择框的各选项单列。检查操作后选区、数值、撤销、焦点与可用性。键盘另起一轮，聚焦每个可用按钮和折叠标题后分别按 Backspace、Delete，验证焦点、选区和值保持。两轮的位置、名称与数量必须逐页匹配。没有把位置数当成独立功能数，也没有对每个弹窗内所有组合做穷举。

[流程数据](workflows.json)单列 Chrome 159、WebKit 27.2、Firefox 159 每个引擎的 17 条重点流程和 3 个独立 React 工程。首轮 Chromium 全部 91 个默认流程和 51 个独立工程在增加焦点专测前执行。正式版记录另列。浏览器均运行在 macOS 27.3 arm64，使用隔离测试数据。无真实模型或物理移动设备参与。

## 复查

```sh
# 启动隔离的本地预览并设置 FORMA_URL，每个引擎单独运行
npm run test:browser -- effect-inspector paint-inspector inspector-focus corner-layout workspace-layout
npm run test:exports -- paint-inspector
node scripts/check-inspector-matrix.mjs --screenshots
# 两轮独立的 Chromium 控件检查
script=docs/evidence/2026-12-19/selection-review/positions.mjs
FRESH=1 OUT=output/positions node "$script"
FRESH=1 KEYS_ONLY=1 OUT=output/position-keys node "$script"
node docs/evidence/2026-12-21/effect-inspector/verify-positions.mjs output/positions output/position-keys
```

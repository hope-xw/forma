# 03 视口、绘制与导入

最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [编辑器](../../../src/editor/) · [返回总索引](README.md)

[本组状态](INDEX-03.md) · [验收方式与证据](../../evidence/2026-12-14/ui-audit/REPORT.md)

验收方式　先对照 Figma 的[工具栏](https://help.figma.com/hc/en-us/articles/360041064174-Access-design-tools-from-the-toolbar)、[矢量网络](https://help.figma.com/hc/en-us/articles/360040450213-Vector-networks)和[智能整理](https://help.figma.com/hc/en-us/articles/360040450233-Arrange-layers-with-Smart-selection)。以下从 Forma 的实际操作判定。形状外观和导出参数分别归 04.15、04.21。

<a id="m-03-01"></a>

## 03.01 画布视口与侧栏

画布上沿和左右分隔线。平移可用 H 或按住空格，V 返回选择。　[Canvas.tsx](../../../src/editor/Canvas.tsx) · [PanelDivider.tsx](../../../src/editor/PanelDivider.tsx) · [App.tsx](../../../src/editor/App.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.01-R01 | 在 Soundspace 页放大，切到 iPad 再切回，读数保留。 | 通过 | `studio` |
| 03.01-R02 | 在 721 px 宽窗口开合两栏，改网格跨列，重开后右栏和 React 导出键仍在屏内，能打开预览并下载。 | 通过 | `editing-workflow` |
| 03.01-R03 | 连续滚轮缩放检查上下限 2% 和 6400%，手势中立刻按下，命中应是新视图下的画板。 | 通过 | `canvas-pro-feel` |
| 03.01-R04 | 画布获焦后用 ⇧1 适应全部、⇧2 适应所选、⇧0 恢复 100%，以同一画板的实际位置和比例核对。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-01-r04) |
| 03.01-R05 | 拖分隔线后刷新，宽度保留。键盘左右步长 8 px，加 Shift 为 32 px，Home / End 到边界。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-01-r05) |
| 03.01-R06 | 按住空格平移并松开，当前绘制工具应恢复。隐藏再恢复界面，原侧栏状态和选区不丢。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-01-r06) |

<a id="m-03-02"></a>

## 03.02 标尺与辅助线

⇧R 后从标尺拖出线。只在当前页编辑时显示。　[CanvasRulers.tsx](../../../src/editor/CanvasRulers.tsx) · [Canvas.tsx](../../../src/editor/Canvas.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.02-R01 | 从水平标尺向下拖出一条线，聚焦后 ⇧↓ 坐标增加 10。 | 通过 | `guides` |
| 03.02-R02 | 新建页不显示原线，撤销建页后重载并打开标尺，坐标仍是移动后的值。 | 通过 | `guides` |
| 03.02-R03 | 拖回标尺删除，撤销找回原线，打开预览没有标尺辅助线。 | 通过 | `guides` |
| 03.02-R04 | 选中旋转图形，核对上下左右投影与变换后的外框。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-02-r04) |

<a id="m-03-03"></a>

## 03.03 绘制工具栏与形状菜单

底栏展开形状组。R 矩形、O 椭圆、L 直线，星形和多边形由菜单进入。　[ShapeTools.tsx](../../../src/editor/ShapeTools.tsx) · [Canvas.tsx](../../../src/editor/Canvas.tsx) · [useEditor.ts](../../../src/editor/useEditor.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.03-R01 | 空文件用 F6 聚焦画布，F、Enter 添加画板，再用 T、Enter、Enter 编辑文字，提交后恰有两层。 | 通过 | `keyboard-authoring` |
| 03.03-R02 | 绘制七角星、六边形，调节内半径，编辑星形锚点后参数控件退出，撤销和重开恢复形状参数。 | 通过 | `shapes` |
| 03.03-R03 | L 后按住 Shift 近水平拖动，实际输出水平线。 | 通过 | `shapes` |
| 03.03-R04 | 从中心按 Alt 拖出矩形和椭圆，尺寸读数应随拖动变化，松手后中心不偏。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-03-r04) |
| 03.03-R05 | 在首页新建移动稿，适应画布后用图层栏加号新增根画板，应能分别看清并选择两板。现新增板完全落入首板边界。 | 未满足 | [UI-02 · 图 05](../../evidence/2026-12-14/ui-audit/05-before-import.png) |

<a id="m-03-04"></a>

## 03.04 钢笔、锚点与分支

P 绘制，已选矢量从「编辑锚点」进入浮栏。分区填色见 04.15。　[VectorEditor.tsx](../../../src/editor/VectorEditor.tsx) · [VectorInspector.tsx](../../../src/editor/VectorInspector.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.04-R01 | 绘制闭合曲线，插入中点后锚点数为 5，完成路径后几何已改变。 | 通过 | `vector` |
| 03.04-R02 | 从锚点连到同轮廓非相邻点，闭合区一分为二。⇧→ 移动共享点，两个区域同步变化，撤销同步恢复。 | 通过 | `vector-network` |
| 03.04-R03 | 保存重开后微移共用点仍联动，从该点引出开放分支，路径变成 3 条。 | 通过 | `vector-network` |
| 03.04-R04 | 空钢笔草稿重复撤销，不消耗此前圆角修改的撤销和重做记录。 | 通过 | `panel-data-safety` |
| 03.04-R05 | 在浮栏分别删除锚点、切换平滑和尖角、闭合再断开，逐步撤销核对节点数及控制柄方向。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-04-r05) |
| 03.04-R06 | 在已有变换的矢量上对照保存的 SVG 顶点和编辑锚点，初始锚点和移动后提交路径的最大位置误差均不超过 2 px。 | 通过 | `canvas-pro-feel` |

<a id="m-03-05"></a>

## 03.05 文字就地编辑与浮动格式栏

双击文字或按 Enter。控件级样式见 04.13。　[InlineText.tsx](../../../src/editor/InlineText.tsx) · [CanvasNode.tsx](../../../src/editor/CanvasNode.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.05-R01 | 框选“设计”二字，设 30 px、700、下划线。其余“工具 Studio”保留，画布和预览分段、尺寸相同，一次撤销清除这次格式。 | 通过 | `rich-text` |
| 03.05-R02 | 只选首字改 serif、600，下一字仍为 700。 | 通过 | `rich-text` |
| 03.05-R03 | 空文字连续输入两行，Ctrl+Enter 提交。比较输入前后行框，撤销清空，重做恢复换行。 | 通过 | `text-position` |
| 03.05-R04 | 底部对齐的 Hug 文字删除末尾换行，画布与右栏高度由 42 变 21，撤销后再对照预览。 | 通过 | `text-position` |
| 03.05-R05 | 用系统拼音输入时按 Enter 选词，再按 Esc 提交。重开只保留确认文字，无半截拼音。 | 待验 | [待补条件 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-05-r05) |
| 03.05-R06 | 双击文字替换内容，Esc 提交“保留新内容”，撤销恢复原有两段正文。 | 通过 | `panel-data-safety` |

<a id="m-03-06"></a>

## 03.06 多选整理与间距把手

选同级对象，点右栏「智能整理」。对齐与分布另见 04.23。　[SmartHandles.tsx](../../../src/editor/SmartHandles.tsx) · [Inspector.tsx](../../../src/editor/Inspector.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.06-R01 | 多选 Card A–F 整理为规则阵列，水平间距填 30，再拖垂直间距把手，下一行位置随之改变。 | 通过 | `smart-selection` |
| 03.06-R02 | 拖 A 至 B 的位置，A 移动且图层次序不变。聚焦 B 把手删除后其余卡片补位，撤销恢复重排结果。 | 通过 | `smart-selection` |

<a id="m-03-07"></a>

## 03.07 导入素材与粘贴

底栏「置入图像或 SVG」、拖放文件或粘贴。原生设计文件归 01 组。　[Canvas.tsx](../../../src/editor/Canvas.tsx) · [App.tsx](../../../src/editor/App.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.07-R01 | 导入 96×96 的 Compass SVG，保留两条路径、透明度 0.65 和斜角连接，可打开锚点编辑，预览末条路径一致。 | 通过 | `asset-import` |
| 03.07-R02 | 置入含 filter 的同一 SVG，出现明确提示，图层数量不增加。 | 通过 | `asset-import` |
| 03.07-R03 | 粘贴 SVG 文本新增 1 层，再拖入 PNG 出现已选图片，撤销只移走 PNG。 | 通过 | `asset-import` |
| 03.07-R04 | 分别将 JPEG、WebP、GIF 放入旋转的父容器，比较指针落点、原图比例和重开位置。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-07-r04) |

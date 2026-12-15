# 03 分区、视图与画布导航

最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [编辑器](../../../src/editor/) · [返回总索引](README.md)

[本组状态](INDEX-03.md) · [验收方式与证据](../../evidence/2026-12-14/ui-audit/REPORT.md)

验收方式　参考操作为 Figma 的 Section、Scale、Pencil、Slice、视图选项和按标题移动画板。[旧对照](../EDITOR-PANEL-ACCEPTANCE.md)中 03.01 和 03.03 提及的比例缩放、轮廓、分区和铅笔已能找到入口。小地图与整页缩略图的验收只按 Forma 自身约定。

<a id="m-03-08"></a>

## 03.08 画布分区（Section）

画板工具组或 ⇧S，命令面板另有「包裹为画布分区」。　[Canvas.tsx](../../../src/editor/Canvas.tsx) · [ArtboardLabel.tsx](../../../src/editor/ArtboardLabel.tsx) · [section.ts](../../../src/domain/section.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.08-R01 | 画布聚焦按 ⇧S、Enter 新建分区，切到开发模式标记待开发并添加标注。退出后分区标题显示 Ready for dev。 | 通过 | `figma-new-panels` |
| 03.08-R02 | 拖分区标题，内部画板随父级平移。将子画板拖出，再撤销，归属恢复。 | 通过 | `canvas-phase2` |
| 03.08-R03 | 将同级根画板包裹为分区，内容位置保持，分区仅可留在根级或其他分区内。 | 未满足 | [UI-23 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-08-r03) |
| 03.08-R04 | 导出与播放时仅保留分区内容，分区标题、标记不进入成品。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-08-r04) |

<a id="m-03-09"></a>

## 03.09 比例缩放（Scale）与铅笔（Pencil）

选择工具组 K 切换比例缩放，钢笔组 ⇧P 切换铅笔。　[ScalePanel.tsx](../../../src/editor/ScalePanel.tsx) · [ShapeTools.tsx](../../../src/editor/ShapeTools.tsx) · [Canvas.tsx](../../../src/editor/Canvas.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.09-R01 | 选画板按 K，选 2× 应用。屏幕宽比在 2±0.15 内，一次撤销宽度与原值相差小于 2 px。 | 通过 | `figma-new-panels` |
| 03.09-R02 | 切换九点基准，分别改目标宽、高与倍率。核对固定点、子层、字号和描边同步变化，倍率超出 0.01–100 或全锁定不可应用。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-09-r02) |
| 03.09-R03 | ⇧P 连续手绘，抬手后仅增加 1 个矢量，一次撤销恢复原数。 | 通过 | `figma-new-panels` |

<a id="m-03-10"></a>

## 03.10 导出切片（Slice）与批量导出

S 创建切片，⇧⌘E 开批量导出。倍率及单层输出见 04.21。　[ExportPanel.tsx](../../../src/editor/ExportPanel.tsx) · [Canvas.tsx](../../../src/editor/Canvas.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.10-R01 | S、Enter 创建带徽标的切片。配置 SVG 与 2× PNG 后按 ⇧⌘E，清单出现该切片，ZIP 内 SVG 和 -retina.png 均非空。 | 通过 | `figma-new-panels` |
| 03.10-R02 | 对分层命名的图层和切片分别勾选，解压核对斜杠目录和后缀，未勾选项不得输出。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-10-r02) |
| 03.10-R03 | 预览与导出 React 工程，检查切片边框、标题和内容不会重复渲染。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-10-r03) |

<a id="m-03-11"></a>

## 03.11 视图与观察偏好菜单

从画布顶栏缩放值旁展开「缩放与视图选项」。　[ViewOptionsMenu.tsx](../../../src/editor/ViewOptionsMenu.tsx) · [Canvas.tsx](../../../src/editor/Canvas.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.11-R01 | 切换轮廓线框，画布进入轮廓状态。逐项切换像素网格、布局参考网格和评论，菜单勾选可往返。 | 通过 | `figma-new-panels` |
| 03.11-R02 | 按上下键、Home、End 在菜单移动，Esc 关闭并将焦点还给触发器，选择缩放预设后核对读数。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-11-r02) |
| 03.11-R03 | 切换轮廓线框后打开预览，对照正常视图，设计数据与预览外观应不受影响。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-11-r03) |

<a id="m-03-12"></a>

## 03.12 画布小地图

顶栏图标、视图菜单或 ⇧M。无手动偏好时，根画板至少 6 个且画布可视区至少 1080×540 才自动展开。　[CanvasMinimap.tsx](../../../src/editor/CanvasMinimap.tsx) · [minimap-layout.ts](../../../src/application/minimap-layout.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.12-R01 | 小文档默认折叠，宽屏打开 128 画板样本自动显示“128 画板”。改为短窗自动收起。 | 通过 | `canvas-pro-feel` |
| 03.12-R02 | 点击两个不同缩略位置保持原倍率。偏心按住视口框，按下跳变小于 1 px，拖动中可见新板内容与标题。 | 通过 | `canvas-pro-feel` |
| 03.12-R03 | 双击适应全部，聚焦后按 ⇧↓ 平移半个可视区，Esc 离开焦点。 | 通过 | `canvas-pro-feel` |
| 03.12-R04 | 手动展开后缩短窗口，小地图仍在底栏上方。明确收起后再加载大稿，开关保持关闭。 | 通过 | `canvas-pro-feel` |
| 03.12-R05 | 在 5 与 6 个根画板、1079 与 1080 px 宽、539 与 540 px 高逐项跨阈值，验证自动展开条件。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-12-r05) |

<a id="m-03-13"></a>

## 03.13 画板与分区标题

在画布上点标题、拖标题或双击改名，避免先去图层树找对象。　[ArtboardLabel.tsx](../../../src/editor/ArtboardLabel.tsx) · [Canvas.tsx](../../../src/editor/Canvas.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.13-R01 | 单击标题只选目标，Shift 扩选后同移，按住 Shift 拖时锁轴。Alt 拖标题复制画板与子层，撤销移除副本。 | 通过 | `canvas-phase2` |
| 03.13-R02 | 双击标题输入，模拟组合态内 Enter 保持编辑，结束后提交“首页主屏”，撤销恢复。Esc 取消另一次改名。 | 通过 | `canvas-phase2` |
| 03.13-R03 | 空格平移、H 抓手、R 绘制及 ⇧D 检查时，画板与分区标题让出指针事件。 | 通过 | `canvas-phase2` |
| 03.13-R04 | 分区标题双击后，输入框沿用原胶囊起点和高度，改名后可撤销。右击分区、嵌套画板、根画板标题均选中对应对象并打开菜单。 | 通过 | `canvas-phase2` |

<a id="m-03-18"></a>

## 03.18 多画板缩略与继续编辑

缩小大画布后观察远处内容，移回画板继续编辑。此处只检验可见性与命中，帧率另测。　[BoardLodTile.tsx](../../../src/editor/BoardLodTile.tsx) · [Canvas.tsx](../../../src/editor/Canvas.tsx) · [CanvasOverlayHud.tsx](../../../src/editor/CanvasOverlayHud.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.18-R01 | 密集画板缩到缩略状态，标题不盖住相邻画板中心。平移移出再返回，同一内容的位图保持一致。 | 通过 | `canvas-phase2` |
| 03.18-R02 | 空选区切换暗色再切回，缩略图对应样点颜色随模式往返，不改变选区。 | 通过 | `canvas-phase2` |
| 03.18-R03 | 在尚未悬停的缩略板直接按下，选中目标并出现 16 个真实子层。进入子层 ⇧→ 移动 10 px 后缩略内容更新。 | 通过 | `canvas-phase2` |
| 03.18-R04 | 将场景放大到 60%，已缓存缩略全部换成真实内容。 | 通过 | `canvas-phase2` |

<a id="m-03-19"></a>

## 03.19 空白画布快速开始

选择工具、空页且未收起时显示，外部提案、内联指令打开时隐藏。　[CanvasWelcomeOverlay.tsx](../../../src/editor/CanvasWelcomeOverlay.tsx) · [App.tsx](../../../src/editor/App.tsx) · [ux-copy.ts](../../../src/editor/ux-copy.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 03.19-R01 | 分别点击移动端画板和桌面端画板，应得到 393×852 和 1440×900，出现首板后引导消失。 | 通过 | `ui-systems` |
| 03.19-R02 | 点击收起引导不新增图层，再用 T 和 Enter 创建文本。 | 通过 | `ui-systems` |
| 03.19-R03 | 从引导分别进入导入设计文件、画布 AI 对话及两个示例入口，取消或返回时不覆盖原稿。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/03.md#03-19-r03) |

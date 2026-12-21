# 从操作命令查模块

最近更新日期 2026-12-21 · 状态 草案 · 关联源码 [actions.ts](../../../src/editor/actions.ts) · [返回总索引](README.md)

此表按底层动作的 5 类列出 54 个编辑命令。完整分类见[菜单与插件](../MENUS-AND-PLUGINS.md)。命令 ID 同时核对 ActionId 与 editActions。键位为命令表显示值，空白以「—」表示。检索、禁用和焦点另见 [01.03 操作搜索](01-FILES-AND-COMMANDS.md#m-01-03)。

验收方式　在项目根目录运行 `python3 scripts/check-ui-coverage.py` 校验三份反查表。更新分册与映射后加 `--write` 重建。验收状态以链接中的逐项记录为准。

## 组织与组件（17 项）

| 命令 ID | 面板文案 | 快捷键 | 模块与需求 |
| --- | --- | --- | --- |
| `createComponent` | 创建组件 | ⌥ ⌘ K | [04.17 主组件、变体与画布组件集](04-COMPONENTS.md#m-04-17) |
| `createFrame` | 插入画板 | — | [03.03 绘制工具栏与形状菜单](03-TOOLS.md#m-03-03) |
| `createSection` | 插入画布分区 | — | [03.08 画布分区（Section）](03-NAVIGATION.md#m-03-08) |
| `createSlice` | 插入导出切片 | — | [03.10 导出切片（Slice）与批量导出](03-NAVIGATION.md#m-03-10) |
| `createText` | 插入文本 | — | [03.05 文字就地编辑与浮动格式栏](03-TOOLS.md#m-03-05) |
| `wrapSection` | 包裹为画布分区 | — | [03.08 画布分区（Section）](03-NAVIGATION.md#m-03-08) |
| `toggleDevStatus` | 切换待开发标记 (Ready for dev) | — | [07.04 开发检查模式（Dev Mode）](07-DELIVERY.md#m-07-04) |
| `group` | 编组 | ⌘ G | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `union` | 形状联集 | — | [04.15 矢量、布尔与分区填色](04-CONTENT.md#m-04-15) |
| `subtract` | 减去顶层 | — | [04.15 矢量、布尔与分区填色](04-CONTENT.md#m-04-15) |
| `intersect` | 形状交集 | — | [04.15 矢量、布尔与分区填色](04-CONTENT.md#m-04-15) |
| `exclude` | 排除重叠 | — | [04.15 矢量、布尔与分区填色](04-CONTENT.md#m-04-15) |
| `ungroup` | 取消编组 | ⇧ ⌘ G | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `wrapFrame` | 包裹为画板 | ⌥ ⌘ G | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `autoLayout` | 添加自动布局 | ⇧ A | [04.04 自动布局与换行](04-LAYOUT.md#m-04-04) |
| `mask` | 用作蒙版 | ⌃ ⌘ M | [04.16 蒙版组与模式](04-CONTENT.md#m-04-16) |
| `releaseMask` | 解除蒙版 | — | [04.16 蒙版组与模式](04-CONTENT.md#m-04-16) |

## 编辑（17 项）

| 命令 ID | 面板文案 | 快捷键 | 模块与需求 |
| --- | --- | --- | --- |
| `undo` | 撤销 | ⌘ Z | [01.04 快捷键帮助](01-FILES-AND-COMMANDS.md#m-01-04) |
| `redo` | 重做 | ⇧ ⌘ Z | [01.04 快捷键帮助](01-FILES-AND-COMMANDS.md#m-01-04) |
| `cut` | 剪切 | ⌘ X | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `copy` | 复制 | ⌘ C | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `paste` | 粘贴 | ⌘ V | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `pasteHere` | 原位粘贴 | ⇧ ⌘ V | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `duplicate` | 创建副本 | ⌘ D | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `delete` | 删除 | ⌫ | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `selectMatching` | 选择匹配图层 | ⌥ ⌘ A | [03.14 框选、穿透与匹配图层](03-SELECTION.md#m-03-14) · [02.08 图层移动、匹配与编辑保护](02-LAYERS.md#m-02-08) |
| `scaleTool` | 比例缩放工具 | K | [03.09 比例缩放（Scale）与铅笔（Pencil）](03-NAVIGATION.md#m-03-09) |
| `pencilTool` | 铅笔自由绘工具 | ⇧ P | [03.09 比例缩放（Scale）与铅笔（Pencil）](03-NAVIGATION.md#m-03-09) |
| `selectAll` | 全选 | ⌘ A | [03.14 框选、穿透与匹配图层](03-SELECTION.md#m-03-14) |
| `lock` | 锁定 / 解锁 | ⇧ ⌘ L | [02.08 图层移动、匹配与编辑保护](02-LAYERS.md#m-02-08) |
| `hide` | 隐藏 / 显示 | ⇧ ⌘ H | [02.08 图层移动、匹配与编辑保护](02-LAYERS.md#m-02-08) |
| `rename` | 重命名 | ⌘ R | [02.08 图层移动、匹配与编辑保护](02-LAYERS.md#m-02-08) |
| `copyStyle` | 复制样式 | ⌥ ⌘ C | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `pasteStyle` | 粘贴样式 | ⌥ ⌘ V | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |

## 视图（5 项）

| 命令 ID | 面板文案 | 快捷键 | 模块与需求 |
| --- | --- | --- | --- |
| `commentTool` | 画布评论工具 | C | [06.04 画布评审评论（Comments）](06-PROTOTYPE.md#m-06-04) |
| `fit` | 缩放至全部内容 | ⇧ 1 | [03.01 画布视口与侧栏](03-TOOLS.md#m-03-01) |
| `fitSelection` | 缩放至选区 | ⇧ 2 | [03.01 画布视口与侧栏](03-TOOLS.md#m-03-01) |
| `rulers` | 显示或隐藏标尺 | ⇧ R | [03.02 标尺与辅助线](03-TOOLS.md#m-03-02) |
| `zoom100` | 缩放至 100% | ⇧ 0 | [03.01 画布视口与侧栏](03-TOOLS.md#m-03-01) |

## 矢量与路径（2 项）

| 命令 ID | 面板文案 | 快捷键 | 模块与需求 |
| --- | --- | --- | --- |
| `outlineStroke` | 轮廓化描边 | ⇧⌘O | [04.24 文字与描边轮廓化](04-CONTENT.md#m-04-24) |
| `outlineText` | 文字转轮廓 | ⇧⌘O | [04.24 文字与描边轮廓化](04-CONTENT.md#m-04-24) |

## 排列与对齐（13 项）

| 命令 ID | 面板文案 | 快捷键 | 模块与需求 |
| --- | --- | --- | --- |
| `front` | 置于顶层 | ⌘ ] | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `back` | 置于底层 | ⌘ [ | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `forward` | 上移一层 | ] | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `backward` | 下移一层 | [ | [03.15 剪贴、编组与层序](03-SELECTION.md#m-03-15) |
| `tidy` | 智能整理 | — | [03.06 多选整理与间距把手](03-TOOLS.md#m-03-06) |
| `alignLeft` | 左对齐 | — | [04.23 对齐与等距分布](04-LAYOUT.md#m-04-23) |
| `alignCenter` | 水平居中 | — | [04.23 对齐与等距分布](04-LAYOUT.md#m-04-23) |
| `alignRight` | 右对齐 | — | [04.23 对齐与等距分布](04-LAYOUT.md#m-04-23) |
| `alignTop` | 顶对齐 | — | [04.23 对齐与等距分布](04-LAYOUT.md#m-04-23) |
| `alignMiddle` | 垂直居中 | — | [04.23 对齐与等距分布](04-LAYOUT.md#m-04-23) |
| `alignBottom` | 底对齐 | — | [04.23 对齐与等距分布](04-LAYOUT.md#m-04-23) |
| `distributeX` | 水平等距分布 | — | [04.23 对齐与等距分布](04-LAYOUT.md#m-04-23) |
| `distributeY` | 垂直等距分布 | — | [04.23 对齐与等距分布](04-LAYOUT.md#m-04-23) |

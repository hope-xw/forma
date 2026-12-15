# 04 文字、图片、矢量与蒙版

最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [编辑器](../../../src/editor/) · [返回总索引](README.md)

[本组状态](INDEX-04.md) · [验收方式与证据](../../evidence/2026-12-14/ui-audit/REPORT.md)

验收方式　先检查 Figma 的[文字](https://help.figma.com/hc/en-us/articles/360039956634-Explore-text-properties)、图片裁切、布尔运算及[蒙版](https://help.figma.com/hc/en-us/articles/360040450253-Masks)操作。Forma 的[专业编辑](../PROFESSIONAL-EDITING.md)区分整层、文字选段和单条矢量路径。

<a id="m-04-13"></a>

## 04.13 文字属性、高级字体与文件字体

选文字层，点「更多文字样式设置」、文件字体或展开高级设置。局部排版见 03.05。　[Inspector.tsx](../../../src/editor/Inspector.tsx) · [FontAssets.tsx](../../../src/editor/FontAssets.tsx) · [InlineText.tsx](../../../src/editor/InlineText.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.13-R01 | 导入 Roboto Flex.ttf，将 wdth 从 25 调到 151，Hug 宽度增加超过 5。关闭 liga 后高级设置出现相应参数。 | 通过 | `professional-editor` |
| 04.13-R02 | 单独把“设计”改为字距 3、wdth 72。重载后文字宽度保留，五档预览中文件字体已加载，整层轴 151、选段轴 72。 | 通过 | `professional-editor` |
| 04.13-R03 | 混选不同文字，展开文本内容，未编辑即离开。独立文本仍为甲、乙，名称不允许单字段覆盖多层。 | 通过 | `panel-data-safety` |
| 04.13-R04 | 按图层改字体、字号、字重、行高、字距、水平和垂直对齐，再调斜体、下划线、删除线和大小写，核对行框与预览。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-13-r04) |
| 04.13-R05 | 切换文本框缩放模式、最大行数截断，比较预览换行、截断与重新编辑时的完整内容。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-13-r05) |
| 04.13-R06 | 导入 OTF、TTC、OTC、WOFF、WOFF2，字体集合切换字面，重开核对实际使用字体。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-13-r06) |

<a id="m-04-14"></a>

## 04.14 图像与裁切

填充图像后使用「在画布裁切」或双击，右栏同步显示焦点和倍率。　[ImageInspector.tsx](../../../src/editor/ImageInspector.tsx) · [ImageCropOverlay.tsx](../../../src/editor/ImageCropOverlay.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.14-R01 | 选择 240×120 PNG，设填充、水平焦点 75%、裁切倍率 1.6。画布、预览、刷新后都保持焦点 75% / 50% 和相同倍率。 | 通过 | `images` |
| 04.14-R02 | 拖图观察水平焦点变小，Esc 回到 50。双击后拖缩放钮至 1.5，Enter 提交，一次撤销回 1。 | 通过 | `image-paint` |
| 04.14-R03 | 改用 0.5 倍平铺，设置亮度、饱和度和对比度。重置后饱和度为 100，撤销找回对比度 125。 | 通过 | `image-paint` |
| 04.14-R04 | 调色后刷新设计，按样本采样点对照画布、预览、SVG 与 PNG 输出。 | 通过 | `image-paint` |
| 04.14-R05 | 切换适应、拉伸与填充，旋转 90° 后换图、移除再撤销，检查焦点及图像不透明度保留。 | 未满足 | [UI-25 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-14-r05) |
| 04.14-R06 | 8 张 JPEG、PNG 和 WebP 混用，连续 96 次编辑，12 对撤销和重做、3 次预览重载。 | 通过 | `bitmap-session` |

<a id="m-04-15"></a>

## 04.15 矢量、布尔与分区填色

选择路径或多个可合并的图形，进入路径和布尔操作。锚点工具见 03.04、03.20。　[VectorInspector.tsx](../../../src/editor/VectorInspector.tsx) · [Inspector.tsx](../../../src/editor/Inspector.tsx) · [boolean-shapes.ts](../../../src/domain/boolean-shapes.ts) · [操作图标](../../../src/editor/property-icons.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.15-R01 | 同一选区切换联集、减去、相交和排除，应有四种非空轮廓。将源图形宽度改为 96，组合轮廓跟随，预览一致。 | 通过 | `booleans` |
| 04.15-R02 | 拼合为矢量后检查类型，撤销恢复原运算对象与可编辑的 Top 子层。 | 通过 | `booleans` |
| 04.15-R03 | 给分开的两个闭合区设不同填充，再引出开放分支。预览按顺序为 #1177cc、#ffaa22、无填充。 | 通过 | `vector-network` |
| 04.15-R04 | 逐路径调整填充规则、填充和描边透明度、描边线宽、端点及连接，切换路径后返回，核对其余路径未被改写。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-15-r04) |

<a id="m-04-16"></a>

## 04.16 蒙版组与模式

多选素材与内容，从右栏创建矢量或位图蒙版。　[Inspector.tsx](../../../src/editor/Inspector.tsx) · [CanvasNode.tsx](../../../src/editor/CanvasNode.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.16-R01 | 圆形作为矢量蒙版，中心可命中而外侧不可命中。宽度改 75 后裁剪路径及预览同步，解除后可选回底层。 | 通过 | `mask` |
| 04.16-R02 | 切换位图 Alpha、亮度蒙版，四处灰度样点分别为 0/0/127/255 和 0/255/191/255。撤销、重做、刷新与预览分别核对。 | 通过 | `professional-editor` |
| 04.16-R03 | 范围蒙版及重叠样本按 5 处和 4 处采样，画布、预览和所选 PNG 各 RGB 通道与期望偏差不超过 2。 | 通过 | `source-layout` |
| 04.16-R04 | 分别组合文字、渐变与半透明源，释放后重开，核对对象层次和可选区域。 | 未满足 | [UI-26 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-16-r04) |

<a id="m-04-24"></a>

## 04.24 文字与描边轮廓化

右栏按钮、右键组织菜单、⌘K 或 ⇧⌘O。按选区决定适用命令，补记原 04.15 尚未覆盖的入口。　[VectorInspector.tsx](../../../src/editor/VectorInspector.tsx) · [Inspector.tsx](../../../src/editor/Inspector.tsx) · [text-outline.ts](../../../src/infrastructure/text-outline.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.24-R01 | 弯曲后的路径从右栏轮廓化，撤销恢复曲线，再用 ⇧⌘O 操作。图层 ID 保留，生成闭合有填充且描边为 0 的轮廓。 | 通过 | `canvas-phase2` |
| 04.24-R02 | 选择嵌入字体文字，右键只提供适用的文字转轮廓，⌘K 能查到。右栏转换后至少有两个字形轮廓，在空存储中重开 .forma 比较路径。 | 通过 | `canvas-phase2` |
| 04.24-R03 | 默认示例“让好设计，发生。”转换成真实字形轮廓，撤销恢复同标识、同正文的文字层。 | 通过 | `inspector-ux` |
| 04.24-R04 | 在本机字体不可用或缺字时执行转换，核对缺字提示和原始可编辑文字。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-24-r04) |

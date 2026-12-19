# 右栏专用属性回归

最近更新 2026-12-19 · 已实施并验收 · 关联源码 `src/editor/` 下的 Inspector、FontAssets、ControlInspector、ImageInspector、VectorInspector、LayoutGuidesInspector、TokenBinding、InstanceInspector、ComponentProperties 和 MasterVariants。

沿用 [0.31.1 评审练习稿](../../interface-review/special/special.forma.json)，在本轮开发构建上从实际图层和右栏入口重跑 18 组。[351 条记录](cases.json)包括 333 条通过、17 条禁用符合预期和 1 条未测。逐条记录输入、按键、回读值或现场观察，附 42 张原尺寸实拍。可与[原始记录](../../interface-review/special/README.md)对照。状态「通过」仅覆盖该行操作和观察范围。

## 操作结果

| 入口 | 核对结果 |
| --- | --- |
| 八类控件 | 选中即见[控件类型和专有字段](controls.png)。混选可批量改可访问名称，撤销后各自还原。超过 200 字符时[显示超出数量](control-limit.png)，保留草稿。[真实组件的预览与导出](../controls/README.md)另行核对。 |
| 文字 | [文字详情](type-details.png)在 480 px 短窗内可见，最大行数 0 标明不限。检查字号、字重、行高和字距越界后的范围限制，局部富文本价格从 ¥99 改为 ¥199 后仍有两段。核对[文字样式](style-dialog.png)的新建、解除和重绑，逐个打开六类变量选择器。 |
| 字体 | 通过系统文件选择器导入项目内 Roboto Flex。13 条[字体轴](axes.png)标签均为单行。逐条用方向键调整，斜体轴达到上限后改按左键。展开[原始表达式](font-raw.png)核对折行和完整性，输入非法 OpenType 语法时[就地显示正确格式](invalid-feature.png)。 |
| 参考网格 | [网格、列和行](grid.png)的类型均可辨认。列宽 7 切到行时高度仍为 7。连续[添加第 16 组](guide-many.png)后列数框自动聚焦，在 670 px 窗内可见。添加入口达到上限后禁用。 |
| 矢量、形状和蒙版 | 改[路径填充、描边与端点](vector.png)，逐条切换布尔运算并返回[复合路径](compound.png)，切换蒙版类型，撤销轮廓化。星形和多边形[超界可见范围](star.png)，Esc 恢复。直线描边为零时[提示不可见原因](line-zero.png)。[画布拖动](../gestures/README.md)另行核对。 |
| 图像 | 切换适配、焦点、倍率、平铺、调色和滤镜，移除并撤销后重选图片。[重置调色](image-reset.png)保留 90° 旋转和 64% 不透明度。由空矩形切到有图片的图层时[清空旧提示词](studio-image.png)。 |
| 组件和实例 | [组件集名称和来源](component-set.png)分行。Esc 放弃变体编辑，应用后[撤销](variant-undo.png)立即还原。重复[变体值](combine-conflict.png)同时标明两处，重名[公开属性](duplicate.png)说明原因。混选时区分[多值和布尔半选](mixed.png)。在 46 项选择器悬停[不兼容组件](swap-protected.png)先显示原因，选中兼容项后可撤销。 |

## 复验与边界

macOS 27.3，Chrome 159.0.8154.110 无头模式，深色 1280 × 670、属性栏 256 px、设备像素比 1，另用 1180 × 480 短窗。每组单独新建浏览器上下文，导入练习稿，按需添加独立测例。仓库根目录先启动本地服务，再在另一终端运行脚本。可通过 `FORMA_URL` 指向本机其他端口。指定组名只更新该组临时记录与截图。

```sh
node node_modules/.bin/vite --host 127.0.0.1 --port 5341 --strictPort
FORMA_ICON_AUDIT="$PWD/output/ui-delivery/trace" node docs/evidence/2026-12-19/interface-delivery/special/run.mjs
```

未调用真实云端图片服务、配置网络网关或运行真实抠图任务。局部富文本核对画布分段和内容，蒙版、矢量和图片核对控件与图层状态，未做逐像素渲染比较。仅覆盖上述专用面板和练习稿，未推断所有字体、组件库、浏览器引擎、触屏设备或安装包表现。

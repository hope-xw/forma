# 裁切和矢量编辑修复回归

最近更新 2026-12-19 · 已实施并验收 · 关联源码 `src/editor/useEditor.ts`、`Canvas.tsx`、`ImageCropOverlay.tsx`、`image-crop.ts`、`ImageInspector.tsx`

在 macOS 27.3、无头 Chrome 159.0.8154.110、Vite 开发构建、深色 1440 × 900 下复测。属性栏 256 px，画布缩放 200%。沿用 [0.31.1 原始案例](../../interface-review/gestures/README.md)的练习稿与定位格。新 [68 条操作记录](cases.json) 均符合预期，保留 13 张全窗原图。原始诊断记录未变动。

- 矢量编辑只对当前单选的可编辑对象生效。[选中矩形后](vector-other.png)旧矢量的五个锚点和工具条立即退出，旧锚点位置不再命中编辑层。再次选回为普通模式。对[两个路径五个锚点](vector-start.png)逐个拖动、[Shift 跨路径多选](vector-multi.png)、[Alt 临时弯曲](vector-bend.png)，撤销后比对全部点、路径数据和右栏位置尺寸。
- 鼠标点击撤销或重做后，焦点回到裁切区。[Shift+右](crop-focus-arrow.png)将图片水平焦点从 50% 调至 60%，整层 X 保持 275。[Enter 退出](crop-focus.png)并保留结果。用键盘主动聚焦工具栏时，方向键不会移动整层。
- [初始焦点](crop-start.png)为 50% / 50%，倍率 2。八个手柄分别外拖视口对应边长的 10%，均变为 2.2 倍，单次撤销恢复初值。[左上](crop-nw.png)为 54.2% / 53.9%，[右下](crop-se.png)为 45.8% / 46.1%。默认固定对角或对边中点，[按住 Alt](crop-center.png)时以中心缩放。预览与最终值一致，达到倍率边界时不再平移。拖动中 Esc 放弃本次预览，松手后 Esc 退出并保留已提交的动作。

仓库根目录启动 `node node_modules/.bin/vite --host 127.0.0.1 --port 5341 --strictPort` 后运行 `node docs/evidence/2026-12-19/interface-delivery/gestures/run.mjs`。运行 `node_modules/.bin/tsx --test tests/image-crop.test.ts tests/vector-editor-phase2.test.ts` 验证 35 条几何和编辑命令单测。旋转图片、等比适应和拉伸的缩放基准在单测覆盖，浏览器拖动使用填充模式。未使用触屏、数位笔或原生安装包。

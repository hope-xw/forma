# 液态玻璃渲染与兼容性

- **最近更新日期** 2026-12-20
- **状态**：已实施并验收（Web 实测范围）
- **关联源码** `src/compiler/`、`src/runtime/FormaRuntime.tsx`、`src/design-system/mobile-*.ts`

> 以下记录首轮实现。明暗、局部高光和 WebKit 的取样路径已由[后续工程约定](../2026-12-20-safari-glass/ENGINEERING.md)更新。

画布、资源缩略图、交互预览和 React 工程共用一套背景取样与高光逻辑。设计文档保留原有图层、主题与几何数据。根据实际控件尺寸和圆角建立折射贴图，限制像素预算与缓存。滤镜仅作用于背景。标准背景模糊和边缘光作为回退，不影响文字、表单和点击区域。普通背景模糊与既有 Figma、Sketch 导入走原管线。

在同一浏览器比较有无折射的纹理边缘及中心，移动背景以排除静态图层伪装。检查深浅主题、不同缩放和同页多实例。编辑器检查从工作台和资源面板开始，导出检查使用界面实际生成的工程。

## 数据与解析

```text
内置定义 / 旧稿快照 → NodeStyle.liquidGlass → resolveNode → liquidGlassSettings
     ├─ liquidGlassPaint → CanvasNode / DesignNodeView → LiquidGlass
     └─ liquidGlassSvg → SVG 图层及其下方内容引用 → SVG / PNG
```

- 可选字段 `{ visible: boolean, transmission: number, refraction: number, highlight: number }`。每个数值由 Zod 限制在 0–100。底色、变量绑定、圆角、阴影和原始背景模糊保持独立。原有背景模糊被隐藏时不取样。形状、填充或混合方式不符合条件时保留材质数据。
- 常规对应 62 / 68 / 70，清透对应 83 / 80 / 84。移动库的小控件与大面积文字容器按实际尺寸调节。只对玻璃直属子层的默认前景色绑定 glassAccent、glassTeal、glassMuted、glassSecondaryLabel，保留实例覆盖、显式绑定及非玻璃用色。
- 旧版 `forma-mobile-v1` 修订 2 快照缺少材质时，按组件、变体、图层键及原始模糊核实来源，仅读取推断。合并时允许精确匹配的旧版前景绑定和新增默认材质，保留原库定义。自定义绑定、隐藏效果或参数变化作为独立定义处理。普通模糊、导入的专有玻璃和蒙版沿用各自实现。

## 实时与静态渲染

- 按局部尺寸、四角或椭圆计算法线，使用 1.47 折射率的曲面采样偏移。按边缘深度生成折射图、柔化遮罩和高光图。缓存按几何键复用，最多 72 组，编码数据上限 4 MiB。每个采样面按 31 万像素预算选择分辨率，超大图层保留底色和普通模糊。
- 背景取样放在前景之下。取样层和中心柔化层为兄弟节点，独立于文字和命中区域。Chromium 在画布缩小时只缩放取样层，使用局部整数像素指定滤镜尺寸和相对圆角。前景不进入位移滤镜。
- 高光在鼠标离开、触摸松开或取消时清除。减少动态效果时停用跟随，减少透明度或强制颜色时停止背景采样。WebKit 和 Firefox 走原生分区模糊、透色及反光。独立 React 工程带完整运行时，轻量代码片段保留 CSS 表现。
- SVG 复用同一几何计算及 PNG 编码。背景引用限于选区或切片范围内已绘制且可能相交的图层。单个控件没有随选背景时保留透明底和反光。导出矢量中的前景文字保持文字结构。各 SVG 阅读器对滤镜的支持可能不同。

## 测试入口

单测见 `tests/liquid-glass.test.ts` 和 `tests/mobile-design-system.test.ts`。浏览器检查 `mobile-glass` 负责操作、斜纹像素、撤销、文件与导出，`mobile-ink` 负责字形下的实际颜色，`mobile-pages` 与 `mobile-sample` 负责模板和原稿。资源全量核查见 `scripts/check-mobile-variants.mjs`。导出检查使用界面生成的 ZIP，详见[实测记录](../../evidence/2026-12-20/liquid-glass/REPORT.md)。

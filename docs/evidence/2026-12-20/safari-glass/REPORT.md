# Forma Mobile · WebKit 液态玻璃验收

- **最近更新日期** 2026-12-20
- **状态** 已实施并验收（Web 实测范围）
- **基线** 0.24.1 工作区，Linux x64，WebKitGTK MiniBrowser 2.52.6 与 Chromium 156.0.8078.79
- **关联源码** [光学层](../../../../src/runtime/LiquidGlass.tsx) · [底图取样](../../../../src/runtime/glass-artwork.ts) · [材质计算](../../../../src/compiler/liquid-glass.ts) · [回归用例](../../../../scripts/check-mobile-glass.browser.js)

[调节材质与下载单页设计](Forma-Liquid-Glass.html) · [14 秒动态对照](Forma-Liquid-Glass.mp4) · [可编辑锁屏](mobile-glass.forma) · [React 锁屏工程](iOS-Glass-React.zip) · [整套 React 工程](Forma-Mobile-React.zip)

## 看哪里

在「锁屏 → 实时活动」依次试「纯色」和「条纹」。纯色下，白边收窄为左上与右下的反光。拖动条纹，弧边里的线条会随背景折返。字形、进度条和点击范围保持原位。再选「工作空间 → 平板程序坞」或「标注工具盘」，在浅色模式下试一次。

![相同壁纸、斜纹和均匀灰底上的新旧版对照](comparison.png)

两边使用相同的画板、外观、缩放、背景和拖动位置。左侧为[上轮 Web 实现](../liquid-glass/Forma-Liquid-Glass.html)，右侧为本轮实现。图片为 WebKitGTK 同屏截图。视频逐帧渲染，按锁屏壁纸、斜纹、纯色、平板的顺序播放，1440 × 810，H.264，30 fps，共 420 帧。播放帧率不代表实机渲染速度。

**验证范围。** 通过 WebKitWebDriver 连接独立的 Linux WebKitGTK 浏览器，使用 1 倍和 2 倍像素密度。Chromium 通过 Playwright 运行项目的浏览器验收。Safari 的系统合成、图形驱动、色彩管理及触控响应仍需在目标设备上复核。本轮没有使用 iPhone、iPad 或 macOS Safari，也未将结果与 Apple 系统界面逐像素比较。

## 边缘明暗

[滤镜探测](webkit-filter-probe.png)表明，WebKitGTK 能解析 SVG 背景滤镜的 URL，但位移没有应用到底图。旧版还在中心额外叠色并在内侧加白色阴影。现在 WebKit 在容器内保留系统背景模糊，利用独立装饰层的普通 SVG 滤镜弯折下方的图案，中心与弧边统一着色。光线沿局部法线变化，亮弧不再铺满周边。

使用同一实时活动卡片，把背景设为 `#8492a1`，临时隐藏文字和进度条，保持玻璃参数不变。对 8 位 sRGB 分量计算 `0.2126R + 0.7152G + 0.0722B`，范围 0 到 255。两端各避开 44 个设计像素。上下取距边缘 3 到 14 px 的条带，中央取距上下各 54 px 之外的区域。表中列出上下两条带的均值相对中央均值的较大绝对差。最外侧的细反光不计入读数。此项衡量纯色底下的明暗一致性。

| 入口 | 深色 | 浅色 |
| --- | ---: | ---: |
| WebKitGTK 上轮独立预览 | 24.59 | 6.81 |
| WebKitGTK 本轮独立预览 | 0.38 | 0.16 |
| WebKitGTK 本轮编辑器页面预览，原尺寸 | 0.43 | 0.34 |
| Chromium 本轮编辑器页面预览，原尺寸 | 0.40 | 0.16 |

[旧版与新版逐行读数](webkit-optics.json) · [编辑器实测](webkit-workflow.json) · [Chromium 实测](chromium.json)

另外用双倍像素密度复核宽窄各异的控件。隐藏前景和圆形按钮的同级图标，取宽度中央 20%。上下分别量距边缘 3 px 至 `min(14 px, 高度的 25%)`，与高度中央 16% 比较。此组使用单独采样范围，便于检查圆形或短控件。[12 组原始读数](webkit-surfaces.json)

| 控件 | 深色差值 | 浅色差值 |
| --- | ---: | ---: |
| 天气小组件 | 0.32 | 0.18 |
| 实时活动 | 0.25 | 0.09 |
| 锁屏通知 | 0.40 | 0.16 |
| 左侧圆形快捷操作 | 0.59 | 0.55 |
| 平板程序坞 | 0.43 | 0.24 |
| 标注工具盘 | 0.18 | 0.10 |

## 验证折射与图层独立性

比较相同图案下的正常折射与位移为零的截图，取 RGB 三通道平均绝对差，再移动图案检查取样是否更新。数字表示像素颜色变化量，单位与通道值相同。图案对比度、缩放和控件高度会影响数值。锁屏卡片检查上下各 16 个设计像素，中央避开上下各 32 px。平板窄控件检查上下各 12 px 与中部 30%。两组都排除左右圆角。

| WebKitGTK 入口与背景 | 上沿 | 下沿 | 中央 |
| --- | ---: | ---: | ---: |
| 页面预览，62% 斜纹 | 15.96 | 16.10 | 0.00 |
| 页面预览，100% 斜纹 | 16.97 | 16.32 | 0.00 |
| 页面预览，110% 斜纹 | 16.32 | 15.75 | 0.00 |
| 页面预览，135% 斜纹 | 14.68 | 14.03 | 0.00 |
| 独立 React 工程，斜纹 | 26.20 | 24.81 | 0.00 |
| 独立 React 工程，位图 | 14.17 | 10.30 | 0.00 |
| React 工程，390 × 844，2 倍像素密度，斜纹 | 26.28 | 25.66 | 0.00 |
| 1194 × 834 浅色程序坞 | 11.13 | 14.00 | 0.00 |
| 1194 × 834 浅色标注工具盘 | 10.77 | 10.70 | 0.00 |
| 834 × 1194 深色程序坞 | 7.16 | 6.56 | 0.00 |
| 834 × 1194 深色标注工具盘 | 3.62 | 5.70 | 0.00 |

[不同缩放下的位移与背景移动](webkit-zoom.json) · [缩小预览](webkit-scaled.png) · [横竖屏数据](webkit-orientations.json) · [横屏工具盘](webkit-landscape.png) · [竖屏程序坞](webkit-portrait.png) · [导出与设备视窗](webkit-exports.json)

## 设计师操作与导出

- 在「资源 → 组件」选择「液态玻璃」。WebKitGTK 逐个预览 [34 类、146 个变体](webkit-components.json)，150 处材质均启用底图采样，未发现文字溢出。通过[条纹预览](webkit-component.png)及键盘移动测试背景。Chromium 另核对[全部 666 个变体](variants.json)，每类插入一个，共 100 个，保存重开。
- 在「资源 → 页面」实测[9 套明暗模板](webkit-pages.json)，18 张画板的 54 处材质启用折射。抽查锁屏、[内容发现](webkit-discovery.png)、[平板工作空间](webkit-tablet.png)共 48 处直接位于玻璃上的文字。用黑白两次绘制定位字形覆盖率至少一半的像素，隐藏文字取得底色，计算相对亮度对比度。默认壁纸下 WebKitGTK 最低 4.76∶1，[Chromium](mobile-glass-contrast.json)最低 4.65∶1。其他图片或文字覆盖仍须单独检查。
- 插入锁屏，从[效果面板](webkit-editor.png)选择清透，将折射从 80% 调到 56%，撤销回到 80%，重做回到 56%。关闭再恢复，等待保存后刷新重开，透光、折射、高光为 83%、56%、84%。[交互预览](webkit-player.png)仍有 6 处取样。装饰投影内没有副本设计 ID 或交互控件。
- [独立调节页](Forma-Liquid-Glass.html)验证 320、390、834、1194 px 宽度和[双倍像素的调参面板](webkit-touch-preview.png)。WebKitGTK 在[图册内嵌页](webkit-gallery.png)检查生成的下载数据，6 层玻璃，实时活动折射为 75%。Chromium 从调节页下载[三套场景的六份原稿](lab-downloads.json)，验证结构及保存重开，在编辑器载入定制锁屏核对 78% 折射与已关闭的小组件。图册包含[40 张页面画板](page-boards.json)与 20 张规范、组件画板。[全稿](native-pages.json)共 17 页，逐页核对 7,188 个图层。
- 在 Chromium 的编辑器中实际导出五个 React ZIP，分别离线安装依赖、构建并打开。另在 WebKitGTK 单独运行[锁屏工程](iOS-Glass-React.zip)，核对[390 px 视窗](webkit-390-2x.png)、位图、渐变以及触摸抬起、取消与移出。其余工程包括[完整图册](Forma-Mobile-React.zip)、[引导与登录](iOS-Welcome-React.zip)、[新建日程](iOS-Event-React.zip)与[平板设置](iPadOS-Settings-React.zip)。完整图册检查 60 张画板及 8 个流程起点。
- [SVG](mobile-glass-export.svg)在 WebKitGTK 内单独显示及嵌入图片，两者修改位移后边缘均有变化，中心像素保持不变。[PNG](mobile-glass-export.png)作为固定图像对照。需要背景折射时导出包含底图的完整画板或切片。
- [辅助功能与降级](accessibility.json)检查 WebKit 中模拟的媒体查询变化，以及 Chromium 的减少动态效果、强制颜色和缺少 `CSS.supports` 的环境。减少透明度时 7 个预览表面全部变为实色，位移与投影元素归零。恢复后可视范围内的 6 个锁屏控件恢复折射。

## 适用边界与复测

优先使用同一画板内的图片、渐变或矢量底图。WebKit 只投影绘制在玻璃前面的装饰图形，不复制文字、表单和视频。极复杂的内容、跨画板叠加及任意网页元素不保证弯折。缺失底图、超出预算或缺少滤镜时保留可用的背景柔化、着色与局部高光。详见[实现与限制](../../../initiatives/2026-12-20-safari-glass/ENGINEERING.md)。

安装的 0.24.1 旧版可读取稿件，另存时可能丢弃新增的材质参数。编辑和另存建议使用当前工作区版本。独立 HTML 和完整 React 工程自带渲染逻辑。

Linux 上一次早期编辑器测试写完数据、退出会话时，WebKitGTK 驱动的标准错误流出现一条 `corrupted size vs. prev_size in fastbins`。后续两轮编辑器流程、独立 React 工程与图册实测均完成，未复现该诊断。早期会话没有用作本报告的测量数据。

在项目根目录构建并启动生产预览，浏览器用例的地址由 `FORMA_URL` 指定。以下命令适用于已准备好 Chromium、测试依赖和字体的环境。项目的浏览器脚本也可在装有 Playwright WebKit 的环境使用 `BROWSER_ENGINE=webkit`。本次的 WebKit 结果来自独立 WebKitGTK 驱动。

```sh
npm run lint:arch
npm run format:check
npm test
npm run build
FORMA_URL=http://127.0.0.1:4173/ npm run test:browser -- mobile-glass mobile-ink mobile-pages mobile-sample
FORMA_URL=http://127.0.0.1:4173/ node --import tsx scripts/check-mobile-variants.mjs
npm run test:exports -- mobile-glass mobile-gallery mobile-sample mobile-pages mobile-phone
npm run release:assess -- --plan docs/initiatives/2026-12-20-safari-glass/release-plan.json
```

全量回归共 1,834 项，通过 1,824 项，失败 0 项，按环境跳过 10 项（macOS 字体与 IndexedDB）。组件库在缺少 CSS 特性探测时的异常已修复。先前与多路高分辨率截屏同时运行时，有一个矢量路径冷扫描用例耗时 26.96 ms，超过原有 12 ms 限制。结束截屏后以原阈值通过全量回归，测量结果在回归记录内。

[交付文件与 SHA-256](delivery-files.json) · [回归记录](regression.json) · [发布评估](release-assessment.json)

只读版本评估建议三个课题合并升至 0.25.0，并按仓库约定同步构建桌面包。前一阶段执行正式发布流程时，自动审批因缺少版本写入与打包授权而拒绝。当前 Linux 环境也无法完成 macOS arm64 的 DMG 挂载验收。工作区保留 0.24.1，未发布安装包或推送版本标签。

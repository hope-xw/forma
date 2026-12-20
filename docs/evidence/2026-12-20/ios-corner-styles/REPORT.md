# iOS 连续圆角与自定义轮廓验收

**最近更新日期** 2026-12-20 · **状态** 已实施并验收（Web 实测范围） · **基线** 0.24.1 工作区，Linux x64，Node 24.22.3，Chromium 156.0.8078.79，WebKitGTK MiniBrowser 2.52.6

[属性选择器](../../../../src/editor/CornerCurvePicker.tsx) · [曲线与法线](../../../../src/domain/smooth-corners.ts) · [描边与投影](../../../../src/domain/stroke-geometry.ts) · [运行时](../../../../src/runtime/CornerSurface.tsx) · [玻璃材质](../../../../src/runtime/LiquidGlass.tsx) · [工程说明](../../../initiatives/2026-12-20-ios-corner-styles/ENGINEERING.md)

[打开交互对照页](Forma-Corners.html) · [同半径原稿](corner-styles.forma) · [完整原稿](../../../../public/examples/Forma-Mobile.forma) · [导出 SVG](corner-styles.svg) · [独立 React 工程](corner-styles-check.zip)

## 同一半径下切换轮廓

在「外观 → 圆角类型」选择常规、iOS 连续、超椭圆或自定义。下图四枚图标均为 168 × 168、R52。比较轮廓靠近直边时的变化。常规使用四分之一圆。iOS 连续由直线逐渐弯曲，用三段三次贝塞尔近似，直边交接处曲率为零。超椭圆按四次曲线拟合，半径达到短边的一半时依然有较饱满的角。第四枚是 85% 平滑度示例。

![WebKitGTK 预览，四种同半径图标、越界角标与四个独立圆角](webkit-preview.png)

| 操作 | 观察到的结果 |
| --- | --- |
| 从 1470 × 956 的编辑器打开缺少类型字段的旧式图标，切换类型、撤销、重做并按左右方向键 | 半径保持 52，默认普通圆弧恢复正常，连续与超椭圆轮廓各不相同。[操作前](corner-styles-before.png) · [切换后](corner-styles-editor.png) · [面板近看](corner-detail.png) |
| 把自定义值 85% 调到 86%，切走再切回，最后退回 85% | 切回时恢复 86%。已提交的修改可撤销。属性面板测试另覆盖混合选择、显式 0%、锁定与一次拖动一次提交。 |
| 在 1280 × 630 窗口把音乐卡的右上角从 14 改成 18，再切换类型、保存、重开 | 顺时针四角为 44、18、44、14。变量绑定仍在，天气卡允许红色角标越界，音乐卡裁剪内容。[短窗口](corner-styles-short.png) |
| 在 1280 × 640 窗口打开完整原稿第 08 页，搜索应用文件夹和宽程序坞 | 选中 R15 文件夹，切换到超椭圆并撤销。再选中 R31 平板程序坞，四项选择均在视区内。[iPad 实例](corner-styles-ipad.png) |
| 打开交互对照页，调半径和自定义值，放大左上角 | 可叠加观察两种轮廓。半径 0 时保留类型。下载稿中四枚图标仍可分别编辑。[局部放大](zoom-crop.png) · [窄屏](wk-iphone.png) · [横屏](wk-ipad.png) |

## 主屏与白底月历

以下为自行绘制的可编辑模板。用户截图只用于参考布局比例和材质。点开可查看 2 倍像素密度下的细节。

![WebKitGTK 双倍密度的月历和主屏](webkit-iphone-2x.png)

新建的 iOS 和 iPadOS 图标、卡片、文件夹与程序坞默认选中连续圆角。手机主屏文件夹、手机程序坞、平板程序坞的初始半径分别为 15、35、31。月历的圆钮和胶囊保留圆弧端部。[平板主屏](webkit-ipad-2x.png) · [393 × 852 窗口](mobile-webkit.png)

### 内侧有没有一圈发白

在 2 倍密度下，以固定灰蓝色 `#8492a1` 替换背景，隐藏测试对象的前景，保持材质参数。对水平截面取 Rec.709 系数加权的 8 位 RGB 均值，满刻度 255。左右避开高度的 55%，上、下从距边 3 点起取到高度的 21%（最多 15 点），中心带为高度的 44%–56%。表内数值为两条采样带与中心最大绝对差。原始数据包括最外层细高光与前 20 行的抽样值。

| 实测区域 | 浅色 | 深色 | 有背景纹理时，浅色上边 / 下边 / 中心的折射差 |
| --- | ---: | ---: | ---: |
| 手机程序坞 362 × 104 | 0.44 | 0.45 | 5.856 / 3.390 / 0 |
| 月历工具栏 149 × 44 | 0.31 | 0.31 | 0 / 0.035 / 0 |
| 平板程序坞 836 × 96 | 0.53 | 0.54 | 6.359 / 4.323 / 0 |

折射差取同一背景下，正常渲染和仅把 `feDisplacementMap.scale` 设为 0 两帧的 RGB 平均绝对差。月历为白底，纹理稀少。两款程序坞的背景变化集中于边缘。该量检查动态位移，和上面的均匀底色亮度差分别计算。[逐行数据](retina.json)

在 Chromium 的饱和色底图上，关闭天气卡的滤镜后，对比左侧两个 6 × 6 角外区域，单通道最大差 1/255，卡片内最大差 46/255。裁剪路径和透明度蒙版共用同一轮廓，可避免滤镜给角外的矩形区域染色。WebKitGTK 中的两个玻璃层均处于 `artwork / live`，描边、阴影、滤镜与裁剪均已实际加载。[WebKit 面板](webkit-editor.png) · [测量记录](webkit-lenses.json)

## 读写、组件与导出

- [组件库数据](variants.json)来自真实界面。遍历 112 类、764 个变体，对照尺寸、图层总数、可见文字溢出、玻璃状态与非圆弧路径。每类插入一个变体，保存重开 112 个实例。未发现文字溢出。76 类、476 个变体中有 1,344 个连续圆角图层，43 类、208 个变体中有 216 个活动玻璃层。
- [完整原稿](../../../../public/examples/Forma-Mobile.forma)有 19 页、68 张画板、10,026 个图层，含 806 个实例和 2,486 个连续圆角图层。23 套页面分别切换两种外观与四种曲线，合计 [184 次渲染](catalog-checked.json)。每组数据依次记录页面 ID、外观、类型、实际曲线路径数和活动玻璃层数。常规类型使用原生圆弧，不产生额外裁剪路径。
- [导出物核对](kit.json)覆盖完整原稿、同半径对照和 46 份默认单页，组件库 JSON 与当前内置定义一致。单页共 582 个实例。[断网复测](offline.json)将两份自包含 HTML 的内容载入断网浏览器上下文，分别下载自定义 R53、84% 平滑度对照稿，超椭圆手机主屏与连续圆角深色平板主屏。三份文件都已通过编辑器的文件入口重开。环境禁止直接导航至 `file://`，未验证特定系统文件预览器能否运行网页脚本。
- 在 Chromium 用界面导出之后，在独立目录安装依赖、编译和运行。920 × 624 的[编辑器预览](corner-styles-preview.png)和[React 运行截图](corner-styles-runtime.png)无像素差异。改变图标变量从 52 到 24、音乐卡左上角从 44 到 28、宽度从 410 到 320，裁剪和蒙版随之更新，1 px 描边保持不变。
- WebKitGTK 同一会话下，[预览](webkit-preview.png)和[独立工程](webkit-react.png)有 21 个像素相差 1 个色阶。新会话下 Linux 中文字体回退字重可能不同。独立 SVG 在 WebKit 中能显示四种轮廓，含两处位移滤镜。[SVG 截图](wk-svg.png) · [React、SVG 与移动页面测量](catalog-wk.json)
- [旧版读取](compatibility.json)使用提交 `43ac9aa` 的 0.24.1 读写模块。整套原稿可打开、修改后重开，邮件行实例可切换变体并保留主题文字。旧版忽略新增字段，另存时可能丢失新特性。原始文件应保留备份。
- 这次使用 WebKitGTK 和 Chromium 验证了可移植的曲线与材质。Safari 在 iPhone、iPad 上的字体、硬件合成、触摸及辅助功能仍需真机验证。玻璃会投影支持的底图，遇到不能投影的内容时回退到背景模糊或不透明外观。

## 回归与复跑

`npm test` 共 1,854 项，1,844 项通过，0 项失败，9 项依赖 macOS 字体、1 项依赖 IndexedDB 的用例在本环境跳过。格式、架构检查和生产构建通过。19 个生产预览场景和 14 个单独导出的工程通过，范围见[回归数据](regression.json)。[只读版本评估](release-assessment.json)建议小版本更新到 0.25.0。正式发版未获自动审批，当前工作区版本仍为 0.24.1，未签发桌面包。

在项目根目录安装依赖并执行以下命令。生产预览在单独的终端启动。测试脚本需要本机 Chromium 或项目支持的 Playwright 浏览器。

```sh
npm run format:check
npm run lint:arch
npm test
npm run build
npx vite preview --host 127.0.0.1 --port 4173 --strictPort
```

```sh
export FORMA_URL=http://127.0.0.1:4173/
npm run test:browser -- corner-styles panel-dialogs mobile-glass mobile-reference mobile-ink mobile-pages mobile-sample
node --import tsx scripts/check-mobile-variants.mjs
npm run test:browser -- editor-panels library-tokens layer-tree complex
npm run test:browser -- strokes stroke-paints figma-capsule booleans shapes container-rules responsive canvas-phase2
npm run test:exports -- corner-styles mobile-glass mobile-reference mobile-pages mobile-phone mobile-sample mobile-gallery
npm run test:exports -- stroke stroke-paints boolean shapes container-rules responsive canvas-phase2
```

性能测试用 Chromium，视口 1460 × 960，生产预览，浏览器进程在 3 个逻辑 CPU 上运行。平铺 10,000 层的图层树挂载 38 行，导入 693 ms，拖动 5 步耗时 611 ms。嵌套 128 张画板、8,288 层的样本初始挂载 128 个节点，导入 3,708 ms，交替执行 6 次 12 步拖动，脚本记录的中位耗时 887 ms。时长只代表本次工作区观测值，受系统负载影响。

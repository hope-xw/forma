# Forma 标志重绘

最近更新日期 2026-12-19 · 状态 已实施并验收（品牌素材） · 关联源码 [矢量与导出脚本](../../../../scripts/render-forma-brand.mjs)

[0.31.1 正式产品及桌面验收](release/README.md) · [安装包内实拍](release/product.png)

当前使用第一套[双蓝几何方案](modules/selected.png)。[选稿与交付稿](modules/proof.png) · [工作台和编辑器](modules/editor.png) · [验收记录](modules/design-qa.md) · [使用说明](../../../../brand/forma/README.md) · [素材包](../../../../brand/forma-assets.zip)

## 此前的 F 形提案

以下保留 0.30.0 时期的三轮探索与测量记录，素材包和品牌页现已指向选定的双蓝几何稿。

[两稿及内弧放大](comparison.png) · [应用内临时预览](editor.png) · [窄屏](mobile.png) · [测量记录](checks.json)

## 修改依据

[第一稿](first-comparison.png)去掉了 12 月 15 日的三段折面，并调整 Fo、rm 和 ma 的字距。[第一轮测量](first-checks.json)记录了当时的轮廓与缩小效果。

第一稿用回锋表现画笔。内侧留白在 (45,92) 转向约 144°，尖角比两道横笔更抢眼。[第二稿](second-comparison.png)把内侧尖角改为浅弧，下方竖笔略微收窄。[第二轮测量](second-checks.json)确认接点连续，但留白下缘仍从 y=52 下探到 y=66，再折回中横，形成水滴状鼓包。

第三稿保留外轮廓与字标，只把两横之间的留白收回到 y=36 至 52。转弯中点的倾斜方向与竖笔一致。对照图右侧为母版局部放大 10 倍，白点为接点，橙点为控制柄端点。

- **曲线**。逐段检查 128 × 128 母版。14 个接点中，两道横笔的外端和左下角保留转角，另外 11 处切线连续。内弧 5 处接点均曲率连续，在 (60.4,36) 和 (57.6,52) 接入水平线时曲率为零。每段三次贝塞尔曲线按参数等分 1,024 份并去重公共端点。第二稿内弧 3,073 个样点有 3 个曲率绝对值局部峰，弯曲方向改变 1 次。第三稿 4,097 个样点仅有 1 个峰，未反向弯曲。见测量记录中的 `counter`。
- **小尺寸**。Chrome 159.0.8154.110、WebKit 27.2 各验 9 档独立 SVG 和 7 档站标 PNG。以 alpha ≥ 128 计，32 个样本的主体各自连通。16 px 站标的第 9 列（从 0 起）两横之间有 2 行全透明像素。96 至 320 px 的 8 档横排，每档在两引擎上以三个透明度阈值检查，忽略面积不超过两像素的点，图形和五个字母均分开。对照样本为 12 月 19 日第二稿。
- **界面**。macOS 27.3 arm64，Forma 0.30.0 本地 Web 版，Chrome 1440 × 900。隔离页面临时替换 `.wh-mark` 和 `.brand-mark`，保留原文字。明暗主题和 1×、2× 下共 8 组。工作台 30 px 与编辑器 20 px 的图形框不变，距文字分别 8、6 px，编辑器文件菜单可打开并用 Esc 关闭。未切换正式客户端，未安装或检查 Dock。
- **导出**。沿用 CPU 抗锯齿，22 张导出 PNG 均与对应的矢量渲染核对。ZIP 40 个条目逐一匹配，ICO 内 7 档 PNG 与对应文件字节一致。ICNS 的 10 档分别用 AppKit 的 NSBitmapImageRep.CGImage 和 ImageIO 读取，与对应尺寸和位置的矢量渲染逐像素核对，20 组均一致。另用 iconutil 反解时，16 和 32 px 的 1× PNG 分别有 45 和 99 个半透明边缘像素发生色差。请直接使用包内的 [16 px](../../../../brand/forma/app/icon-16.png) 和 [32 px](../../../../brand/forma/app/icon-32.png) 源 PNG。
- **离线**。两引擎从产品提案进入品牌页，共 8 组。另将 ZIP 解压后各测 6 种视口，核对 8 张图和 16 个链接，无横向溢出。390 × 844 是 WebKit 窗口模拟。

从仓库根目录运行 `node scripts/render-forma-brand.mjs`、`python3 scripts/check-forma-product.py`、`node scripts/check-forma-product-browser.mjs`，依次重建素材、检查归档与链接、复查离线入口。下方为造型探索过程，不进入素材包。

<details>
<summary>黑白构思草图与生成提示</summary>

[四个构思](../../../../brand/forma/source/curve-study.png)。第一稿参考右下方的回锋。第二、三稿独立重绘中间留白。所有交付尺寸都从矢量母版渲染。

Create one square bitmap concept-study proof sheet for a serious identity designer. On a pure white page, a very spacious precise 2x2 grid with FOUR distinct solid BLACK abstract letter F logo symbols for Forma, an advanced vector drawing and prototyping tool. Only four isolated symbols, each ~28% of page width, all same optical weight. Absolutely no text, labels, lines, borders, background marks or mockups. Explore the tension between precision and effortless, natural drawing motion. Hero concept: a capital F in ONE BOLD, UNBROKEN, elegantly inflected silhouette with beautiful, wide open negative space and a sense of flow. A generous lower-left foot that flows upwards and right with seamless curvature, both strokes swept naturally from stem to tip. Make the counterforms as designed as the filled shapes. Extremely economical, confident, unexpected and ownable. Top left: flowing connected ligature, a broad pen stroke in a smooth S sweep that turns into the top flag, mid arm echoes it. Top right: softer sculptural, a crisp F carved by a round-ended white channel. Bottom left: distinctive looped italic lowercase f with one open teardrop eye, strong expressive modern silhouette. Bottom right: abstract capital F from a single wide graphic stroke that turns back on itself using optical negative space. Consider carefully art-directed Swiss and Japanese graphic identity, harmonious black:white rhythm, iconic reduction. Clean flat vector-like ink, no shadows, no gradients, no 3d, no decorative dots, no sharp ribbon folds or layered pieces, no outlines, no random parts, no visual references to existing companies. Each symbol legible at 16px.

</details>

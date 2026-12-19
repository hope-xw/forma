# Forma · 蓝色几何标志

2026-12-19 · [离线预览](index.html) · [展示图](overview.png) · [独立图形](mark.svg) · [横排标志](logo.svg)

两个圆和两个四分之一圆共用一个方格。圆在左上和右下，扇形在另一个对角。四块面积相等，中央的横竖间隔等宽。图形和五个字母均可单独编辑，不依赖字体。

## 选用文件

| 用途 | 浅底 | 深底 |
| --- | --- | --- |
| 横排，建议宽度至少 96 px | [双蓝与藏青](logo.svg) | [浅蓝与白](logo-dark.svg) |
| 独立图形 | [双蓝](mark.svg) | [浅蓝与白](mark-dark.svg) |
| 单色印刷 | [图形](mark-mono.svg) · [横排](logo-mono.svg) | [图形](mark-white.svg) · [横排](logo-white.svg) |
| 工作台横排，92 × 30 px | [浅底](ui/home-light.svg) | [深底](ui/home-dark.svg) |
| 编辑器横排，60 × 20 px | [浅底](ui/editor-light.svg) | [深底](ui/editor-dark.svg) |
| 小图形，按实际像素选择 | [16](ui/light-16.svg) · [20](ui/light-20.svg) · [30](ui/light-30.svg) · [32](ui/light-32.svg) | [16](ui/dark-16.svg) · [20](ui/dark-20.svg) · [30](ui/dark-30.svg) · [32](ui/dark-32.svg) |

需要单独排字时用[字标](wordmark.svg)。每个 SVG 均附同名 PNG。上述横排稿已包括图形与字标之间的间距。一般展示时，外围至少留出图形高度的四分之一。小尺寸稿按目标尺寸对齐像素，直接放入对应位置。

## 图标和分享

- [桌面图标](app/icon.svg) · [1024 px PNG](app/icon.png) · [macOS ICNS](app/icon.icns)。含桌面安全边距。需要小图时可直接用 [16 px](app/icon-16.png) 或 [32 px](app/icon-32.png)。
- [满版头像](web/avatar.svg)适合由平台裁切。[分享封面](web/share.png)为 1200 × 630 px。
- [网站图标 SVG](web/favicon.svg) · [多尺寸 ICO](web/favicon.ico)。含 16、24、32、48、64、128、256 px 七档。16 px 时中央的两行和两列完全透明。

## 绘制参数

母版画布为 128 × 128，四周各留 10，中间间隔 12。圆心为 (34, 34) 和 (94, 94)，半径 24。两个扇形半径 48，直角顶点为 (118, 58) 和 (10, 70)。保持方向和比例，避免描边或旋转。

色彩使用 sRGB。浅底扇形用 #2A3FFA，圆用 #7E90F8，字标用 #141936。深底和应用图标用 #B8CEFF 的圆，扇形和深色背景上的字标用白色。

在 Forma 仓库根目录使用 macOS 执行 `node scripts/render-forma-brand.mjs` 可重新生成整套素材，并同步工作台、编辑器、浏览器标签页和桌面打包资源。

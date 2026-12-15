# Forma · 折面 F

2026-12-15 · 设计交付件 · [预览](index.html) · [完整示意](overview.png)

把一条直带折成 F。朱红上沿从画布伸出，橙色内折返回，深红底层把两个动作连在一起。两端共享 3∶4 切角，字标的 F 也沿用这个角度。即便去掉颜色，两个横笔和弧形缺口仍可辨认。字标全部为手绘矢量路径，无字体安装要求。

| 用途 | 文件与用法 |
| --- | --- |
| 官网、导航、演示文稿 | [浅底](logo.svg) · [深底](logo-dark.svg) · [单色](logo-mono.svg) · [纯字标](wordmark.svg)。横排建议宽度 ≥96 px，四面各留图形高度的 1/4。透明 PNG 与 SVG 同名。 |
| 窄栏与工具按钮 | [彩色](mark.svg) · [深底](mark-dark.svg) · [黑](mark-mono.svg) · [反白](mark-white.svg)。建议高 ≥16 px。复杂照片优先用纯色垫底。图文同现时图形可作装饰，单独链接需给出 Forma 可访问名称。 |
| App | [桌面母版](app/icon.svg) · [1024 透明底 PNG](app/icon.png) · [macOS 多尺寸](app/icon.icns)。已留桌面边距，不重复加蒙版。系统负责裁切的入口使用 [1024 满版](web/avatar.png)。 |
| 网站与宣传 | [矢量站标](web/favicon.svg) · [多尺寸 ICO](web/favicon.ico) · [1200 × 630 分享图](web/share.png)。16、24、32、48、64、128、256 px 站标分别导出。 |

标准色用 sRGB，#FF360E、#FF7814、#990523，字标 #1B1918，纸白 #FFFCF6。深底改用 #FF5234、#FF7814、#D52037。品牌色只描述标识，编辑器选区、告警、正文颜色保持原有语义。保持比例，勿重排折面、加描边或挤压字距。

## 接入顺序

1. 将 app/icon.svg、png、icns 对应到构建目录 build/，web/favicon.svg 对应 public/favicon.svg。Web 宣传页按背景引用横排，宽度不足时只用图形。
2. 将 src/editor/App.tsx 的 brand-mark 与 WorkspaceHome.tsx 的 wh-mark 统一为同一图形，去掉旧紫底和斜体字符样式。工具栏仍由原按钮提供名称和提示。
3. 发布前看暗色和浅色、100% 和 200% 缩放、Dock、Finder、窗口角标及浏览器多标签，与当前版相同尺寸并排比较。商标近似检索和用户辨认测试另行完成。

本次提供素材与使用规范，尚未切换正式客户端。仓库脚本 `node scripts/render-forma-brand.mjs` 生成矢量、PNG、ICO、展示板及素材包，macOS 另生成 ICNS 并反解十种规格。原始构思稿单独保存在仓库 source/，不参与渲染与分发。

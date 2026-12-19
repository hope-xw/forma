# Forma 0.31.1 · 产品标志验收

最近更新日期 2026-12-19 · 状态 已实施并验收 · 关联源码 [FormaLogo](../../../../../src/editor/FormaLogo.tsx)、[品牌导出脚本](../../../../../scripts/render-forma-brand.mjs)、[桌面图标](../../../../../build/icon.icns)

[第一套选稿](../modules/selected.png) · [品牌素材](../../../../../brand/forma/index.html) · [安装包验收](../../desktop-0.31.1.json)

![原生图标与产品界面](product.png)

上图左侧是 macOS 用 iconutil 解码的应用图标。前两排截自只读挂载的 Forma.app，最后一排截自 390 px 的 WebKit。均为实测局部。

## 产品入口

- [Web 生产构建](web-ui.json)在 macOS 27.3 arm64 上使用 Chrome 159、Firefox 159 和 WebKit 27.2。各测明暗主题、1× 与 2×，视口高度 900 px，宽度为 320、390、620、621、650、651、768、900、901、1440 px。工作台和编辑器共 240 组。核对站标、选中的 SVG 内容、尺寸、相邻控件间隔及菜单名称。390 和 1440 px 共 24 次点击文件菜单后用 Esc 关闭。窄窗口为浏览器视口测试。
- [桌面版](desktop-ui.json)从 DMG 启动，使用隔离数据目录和离屏窗口。Electron 45.4.1 在 1440 和 1024 px 两种宽度检查工作台与编辑器的明暗主题，共 8 组，文件菜单开关 4 次。未覆盖用户安装的客户端。
- [200% 缩放](zoom.json)下的 1301 px 窗口对应 650.5 CSS px。修正前使用 92 px 横排，主题按钮超出侧栏 8.375 px。修正后使用 60 px 横排，按钮右侧保留 10 px。[修正前](before-zoom.png) · [修正后](after-zoom.png)。同时复验 650、651、900、900.5 CSS px。
- [应用和安装卷图标](icons.json)均按字节比对。DMG、ZIP 内的应用图标、卷图标与品牌 ICNS 相同，关联的 .forma、.forma.json、.fig、.sketch 均指向该图标。安装包通过本机临时签名校验，未经 Apple 公证。

## 构建与回归

本次为公开修订版。格式检查、架构检查、生产构建、两个桌面服务、打包和只读挂载验收通过。1,964 项单测中 1,962 项通过，跳过已安装 Codex 的流式集成和独立 IndexedDB 连接两项。早期构建有两项万条圆弧冷启动计时超出 12 ms，原阈值下单独复测三轮和最终全量测试均通过。离线提案另测 8 组。

[完整回归](regression.json)在 Chrome 159 上从生产界面分两段跑完全部 74 个场景。首轮完成前 67 项，配置隔离检查发现本机已有模型配置，余下 7 项改用空白临时目录重跑通过。按默认清单核对界面导出的 42 份 React 工程，分三批在各自的临时目录离线安装依赖，全部通过构建和浏览器运行检查。

## 公开发布

[GitHub Release](https://github.com/hope-xw/forma/releases/tag/v0.31.1) · [下载与源码重建记录](publication.json)

从 v0.31.1 源码标签独立安装依赖并重建，校验 Web 产物、Electron 文件、运行清单、两个服务和图标来源。GitHub Latest 已指向 v0.31.1，DMG、ZIP 及两份 blockmap 全量匿名下载后的字节数与 SHA-256 均和本地验收记录一致。发布工具复核前后两个版本共 8 个附件后，本地仅保留 0.31.1。

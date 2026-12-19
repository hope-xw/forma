# 进度与分工

- **最近更新日期**　2026-12-19
- **状态**：已实施并验收（右栏专项，版本交付单列）
- **关联源码**　`src/editor/`

- [x] 固定用户两张截图的操作和验收范围。
- [x] 收集基线、按画布对象和控件定位共性问题。
- [x] 主线负责通用控件和设计属性、原型分支负责触发与动作、多选与专用面板分支核查边界、验收分支负责遍历。
- [x] 初验 40 项 Chromium 工作流，另验三引擎数字、宽高比、键盘、原型分支、撤销和重开。检查发现的小数百分比取整、OpenType 标签截断与折行已修复。
- [x] 复验发布源码、记录截图、环境与限制，按规则打包并只读挂载验收。
- [x] 推送版本和标签，核验公开附件并清理旧包。详见[正式发布](https://github.com/hope-xw/forma/releases/tag/v0.31.0)及[下载核验](../../evidence/2026-12-19/inspector/publication.json)。

## 文件分工与决策

主线维护 App、Inspector、ExportPanel、TokenBinding、inspector-controls.css 和交互回归。原型分支维护 PrototypeInspector 及样式。专用面板分支维护 ImageInspector、ImageStudioSection、InstanceInspector、ComponentProperties、VectorInspector、LayoutGuidesInspector、inspector-details.css。遍历分支只维护 check-inspector-matrix.mjs。

沿用原生 select 和 checkbox，只在右栏修正外观及命中区域。保留原有 Mixed 表示和变量绑定协议。图层锁和等比缩放使用不同图标。隐藏无条件时不会执行的备用分支，取消最后一个条件前提示将被移除的动作数。

## 0.31.0 实测

[操作记录](../../evidence/2026-12-19/inspector/README.md) · [52 种选区](../../evidence/2026-12-19/inspector/index.html) · [回归与导出](../../evidence/2026-12-19/inspector/regression.json) · [桌面验收](../../evidence/2026-12-19/desktop-0.31.0.json)

macOS 27.3 arm64，Chrome 159、Firefox 159、WebKit 27.2 三套引擎共 624 个属性栏状态。iPhone 16 编辑、条件删除保护、撤销和保存重开在三套引擎及只读 DMG 内实测通过。74 个 Chrome 工作流全部通过。从界面导出的 42 个 React 工程均独立安装、构建并通过浏览器验证。发布检查通过 1,962 项单测，跳过本机 Codex 流式调用与原生 IndexedDB 独立连接 2 项。未穷举字段组合或接入真实云端生图。

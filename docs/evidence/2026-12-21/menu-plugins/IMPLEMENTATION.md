# 顶部菜单与本机插件验收

2026-12-21 · macOS 27.3 arm64 · [正式规格](../../../specs/MENUS-AND-PLUGINS.md) · [示例 JSON](../../../initiatives/2026-12-21-menu-plugins/field-review.json)

## 设计师入口

使用“Forma Mobile · 界面研究室”的第 4 页“Field Atlas · 野径图志”。截图露出 2530 × 402 像素的窗口上部，按 2 倍屏推算 1265 点宽。浏览器使用 1265 × 835 及 900 × 490。选择地图搜索、地图范围、分享路线作为复测对象，未假定原截图没有显示的选区、窗口高度、完整标签页和缩放。

- 打开窗口内 Forma 菜单，选择全部命令与工具，逐组核对入口，输入 React、回写、组件库、预览、插件。检查文件和交付两处的导出、导入组件库的定位、开发标注与禁用原因、起点选择播放、新建／改名／删除页面和撤销。[React 搜索](menu-react.png) · [短窗](menu-plugins-short.png)
- 打开插件，运行 44 × 44 检查，地图搜索为 238 × 42，另两个为 38 × 38。安装不同阈值的团队清单，检查授权、更新、停用、卸载和过期预览。预览 3 个新名称后确认，单次撤销和重做，卸载、保存重开，继续手工编辑和预览。[授权](plugin-grant.png) · [长清单末尾](plugin-scroll.png) · [前后名称](rename-preview.png)
- 下载样例 React 工程，在独立目录安装、构建、打开，核对 3 个图层名称与无插件依赖，依次查看平板地图、路线笔记、分享浮层、关闭、返回。无模型配置。

## 0.37.0 正式构建

[正式版](https://github.com/hope-xw/forma/releases/tag/v0.37.0)于 2026-12-21 10:14（北京时间）发布。[公开下载与本地保留记录](publication.json)包含源码提交、4 个正式附件和前版清理结果。发布脚本比对本地完整 SHA-256 与 GitHub 元数据，并匿名请求每个附件的首字节，核对 HTTP 206 及全长。

[DMG 验收](../desktop-0.37.0.json) · [执行明细](release-0.37.0.json) · [尺寸检查](plugins-size.png) · [改名预览](plugins-prefix-short.png)

- 构建流程通过版本说明检查、格式检查、Node 测试、生产构建、两项桌面服务、打包、只读 DMG 验收。Node 2,119 项通过，2 项跳过，分别为真实 Codex 和独立 IndexedDB 连接。ZIP 与 DMG 应用一致，签名为 ad-hoc，未公证。
- 第二次只读挂载，直接启动包内可执行文件跑菜单和文件脚本，10 组及 4 组均通过。菜单位置全量核对，执行路径为抽测。另用独立源码副本重建，逐字节核对包内 dist 下 80 个文件和 electron 下 5 个文件，一致。
- 对本次正式版重建的生产预览，Chrome 159 通过 8 组，Firefox 159 与 WebKit 27.2 各 3 组。均从界面安装、运行、卸载并导出 local-plugins，独立安装、构建、浏览器运行通过。Chrome 另试右键进入插件，安装随文示例，停用内置后重载，验证本机插件仍启用，再卸载。布局、外观、填充、效果、导出五个入口均使对应区域可见且获得焦点。React 查询返回 5 个交付动作。
- Chrome 另抽测平铺 10,000 层和复杂 128 画板、8,288 层文档，各一次。与导出验证并行，仅记录能完成操作，不据此作性能比较。上述桌面验收仍为离屏，文件选择和焦点包含模拟操作，没有测 Finder 双击与硬件按键。

## 开发构建实测

本节为 0.36.0 基线上加入新功能的隔离工作树记录，与早期交互稿另计。Chrome 159 在升版前生产预览中完整运行 npm run test:browser 与 npm run test:exports，[87 项默认流程和 50 份从界面导出的 React 工程](workflows.json)全部通过。此后收紧了授权改变时的菜单失效、搜索结果和本机内置启用状态持久化。最终构建另测上述针对性流程。

- [桌面离屏](desktop-dev.json)使用 Electron 45.4.1 的真实原生 MenuItem 和 IPC。全量核对一级标题、200 个静态菜单位置及 194 个去重 ID。另有两个内置插件和隐藏的 ⌘T 别名。执行抽测 10 组，覆盖双窗口、输入、组合事件、保存前后状态、菜单静置后的文件选择、授权及最近命令变动后的失效。文件脚本另测保存、另存、取消、文件副本和重新打开。未实测物理刘海屏、菜单栏鼠标落点、硬件键盘和中文输入法。
- [浏览器流程](editor-dev.json)和[对话框](plugin-dialogs.json)使用 Chrome 159.0.8154.110、Firefox 159.0、WebKit 27.2。三个引擎均通过 menu-commands、local-plugins、panel-parity、editor-panels。插件专项检查了浅深色、非法输入、16 命令长清单、取消更新、Tab／Esc 与焦点及外发请求。三个引擎各自通过一次 local-plugins 工程验证。
- 初跑发现跨进程文件选择失去用户激活、预览切确认时焦点落空、Firefox 二次选文件、授权变更时旧菜单可能复用、React 检索有无关模糊结果。均已修复并复核。不同浏览器全量覆盖范围以各次记录为准。

## 复测

从项目根运行。正式安装包验收使用只读挂载 DMG 中的可执行文件。

```sh
python3 scripts/check-ui-coverage.py
node --import tsx --test tests/menu-commands.test.ts tests/desktop-menu.test.ts tests/plugin*.test.ts
npm run test:browser -- menu-commands local-plugins panel-parity editor-panels
npm run test:exports -- local-plugins
node scripts/check-desktop-menu.mjs
node --import tsx scripts/check-follow-files-desktop.mjs
```

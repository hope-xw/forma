# 顶部菜单与本机插件验收

2026-12-21 · macOS 27.3 arm64 · [正式规格](../../../specs/MENUS-AND-PLUGINS.md) · [示例 JSON](../../../initiatives/2026-12-21-menu-plugins/field-review.json)

## 设计师入口

使用“Forma Mobile · 界面研究室”的第 4 页“Field Atlas · 野径图志”。截图露出 2530 × 402 像素的窗口上部，按 2 倍屏推算 1265 点宽。浏览器使用 1265 × 835 及 900 × 490。选择地图搜索、地图范围、分享路线作为复测对象，未假定原截图没有显示的选区、窗口高度、完整标签页和缩放。

- 打开窗口内 Forma 菜单，选择全部命令与工具，逐组核对入口，输入 React、回写、组件库、预览、插件。检查文件和交付两处的导出、导入组件库的定位、开发标注与禁用原因、起点选择播放、新建／改名／删除页面和撤销。[React 搜索](menu-react.png) · [短窗](menu-plugins-short.png)
- 打开插件，运行 44 × 44 检查，地图搜索为 238 × 42，另两个为 38 × 38。安装不同阈值的团队清单，检查授权、更新、停用、卸载和过期预览。预览 3 个新名称后确认，单次撤销和重做，卸载、保存重开，继续手工编辑和预览。[授权](plugin-grant.png) · [长清单末尾](plugin-scroll.png) · [前后名称](rename-preview.png)
- 下载样例 React 工程，在独立目录安装、构建、打开，核对 3 个图层名称与无插件依赖，依次查看平板地图、路线笔记、分享浮层、关闭、返回。无模型配置。

## 开发构建实测

本节为 0.36.0 基线上加入新功能的隔离工作树记录，与早期交互稿另计。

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

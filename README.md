# Forma 设计平台

Forma 是面向设计师的本地设计工具。你可以从空白画板开始，也可以导入 Sketch 或 Figma 文件，编辑图层和组件、预览交互，再导出可运行的 React + TypeScript 工程。手动编辑、组件库、原型预览和工程导出都可以离线使用。

**[下载最新版 Forma · macOS Apple Silicon（DMG / ZIP）](https://github.com/hope-xw/forma/releases/latest)** · [版本日志](docs/CHANGELOG.md)

打开 DMG，把 Forma 拖入「应用程序」。此安装包使用本地 ad-hoc 签名，尚未经过 Apple 公证，macOS 首次打开时可能显示安全提示。

## 用一个样例走完设计到交付

1. 在「文件」菜单选择「打开移动设计研究室」，从样例中选择一个画板。也可以选择「打开设计文件…」，载入自己的 `.sketch` 或 `.fig`，查看导入报告后点击「导入为新文件」。[导入兼容范围](docs/specs/DESIGN-FILE-IMPORT.md)
2. 选中图层修改文字、布局或样式。按 **⌥3** 打开组件库管理中心，为当前文件启用 Forma Mobile、Material Design 3、Ant Design 5 或 shadcn/ui，再从「资源」面板拖入组件。四个内置库共提供 98 类组件和 10 套整页模板。[组件库使用说明](docs/specs/COMPONENT-LIBRARY-MANAGEMENT.md)
3. 在右侧「原型」栏设置画板跳转或浮层，打开预览检查交互。顶栏可以导出当前画板及其原型目标；要交付所有页面，在「文件」菜单选择「导出整个文件为 React 项目…」。导出的工程包含组件、资源和设计变量，后续设计改版也可以更新到已有工程。[工程更新方法](docs/specs/REACT-PROJECT-UPDATES.md)
4. 开发修改工程后，打开原设计稿，选择「文件」→「从 React 工程回写设计稿…」，选取改过的源码 ZIP。审阅可识别的位置、样式、图层顺序、实例覆盖、变量、交互和断点改动，再应用到原稿；整次回写支持撤销。[Aura 与 Mobile Studio 完整往返实测](docs/evidence/2026-11-30/pixel-fidelity/REPORT.md)

## 使用 Forma AI

打开「AI 设计助手」，选择已连接的模型或本机已登录的 Codex CLI。可以在空白画板输入完整流程，也可以选中图层改一个细节。多页任务会沿用已有画板继续绘制，按计划逐条检查跳转。需要源文件和工程时，在需求中写明「交付可编辑设计稿和 React 工程」，即可从结果卡下载。内置引擎支持在「选择设计引擎」中开启「两页并行起稿」。[使用说明与边界](docs/specs/AGENT-DESIGN-DELIVERY.md) · [可编辑茶室样例和 React 工程](docs/evidence/2026-12-11/agent-delivery/REPORT.md) · [模型配置](docs/specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) · [使用组件库生成设计](docs/specs/FORMA-AI-LIBRARY-AND-MEMORY.md)

## 从源码运行 Web 编辑器

建议使用 Node.js 22.12 或更高版本。在项目根目录运行以下命令，然后打开 Vite 在终端显示的本机地址。

```sh
npm ci
npm run dev
```

清空选区后，可以让本机 Codex 生成可点击的多画板流程，包含确认浮层、成功空态和失败重试。选中一个图层或容器，打开「AI 设计助手」或画布 AI 输入栏，选择「本机 Codex」，即可用自然语言改文案、点击跳转和常用样式。需要本机 Codex CLI 已登录，并能连接模型。查看改动后按「采纳到画布」，一次撤销可还原整笔。

Web 开发模式和桌面版都内置了本机 Agent 服务。需要让外部 MCP 客户端与 Web 编辑器共享会话时，可以在另一终端运行 `npm run dev:agent`。服务端模型环境变量见 [.env.example](.env.example)。

| 开发操作 | 命令 |
| --- | --- |
| 运行单元测试 | `npm test` |
| 检查架构依赖边界 | `npm run lint:arch` |
| 检查格式、构建 Web 版 | `npm run format:check`、`npm run build` |
| 检查编辑器操作 | 启动 Web 编辑器后运行 `npm run test:browser` |
| 验证界面导出的 React 工程 | 完成浏览器导出用例后运行 `npm run test:exports` |

## 项目文档

- [编辑器验收记录](docs/EDITOR-ACCEPTANCE.md) · [可编辑的 Aura 样例文件](public/examples/aura-showcase.forma.json)
- [规格目录](docs/specs/README.md) · [设计系统与变量](docs/DESIGN-SYSTEM.md) · [移动组件库](docs/MOBILE-LIBRARY.md)
- [项目架构](docs/ARCHITECTURE.md) · [项目交接与待办](docs/HANDOFF.md) · [桌面打包与发布](docs/specs/VERSIONING-AND-DESKTOP.md)

## 许可证

Forma 的原创代码采用 [MIT 许可证](LICENSE)。第三方依赖和素材遵循各自的许可条款。

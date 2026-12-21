<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/forma/logo-dark.svg">
    <img src="brand/forma/logo.svg" alt="Forma" width="204">
  </picture>
</h1>

<p align="center"><strong>在本地设计界面，交付可运行的 React 工程</strong></p>

<p align="center">
  <a href="https://github.com/hope-xw/forma/releases/latest"><strong>下载 macOS 版</strong></a>
  · <a href="#快速上手">快速上手</a>
  · <a href="#从源码运行">源码运行</a>
</p>

Forma 是一款面向设计师和前端开发者的开源界面设计工具。你可以把 Web 和移动端 H5 界面连成可点击的原型，导出保留布局、组件、设计变量和交互的 React + TypeScript 工程。开发者改过的文案和样式也能带回原稿，供设计师审阅。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/editor-dark.png">
  <img src="docs/assets/readme/editor-light.png" alt="Forma 编辑器中的声场音乐工作台。左侧选中「编辑精选」实例，右侧可切换外观和封面风格。" width="100%">
</picture>

<p align="center"><sub>内置样例「移动设计研究室」中的 Soundspace 音乐工作台</sub></p>

## 设计与交付

**日常设计可以离线完成。** 编辑图层、使用内置组件库、预览原型和导出工程都无需配置模型。需要 AI 协助时，再连接你选择的模型服务。

| 工作阶段 | 在 Forma 中可以做什么 |
| --- | --- |
| 查找工具 | 按 `⌘K` 或 `Ctrl K` 搜索操作、面板和插件。Mac 菜单栏按插入、图层、排列、资源、原型、交付等任务分组。 |
| 开始设计 | 新建画板，或导入 Sketch、Figma 文件。先查看[导入报告与兼容范围](docs/specs/DESIGN-FILE-IMPORT.md)，再将内容导入为新文件。 |
| 编辑界面 | 用自动布局、网格、约束和断点适配不同屏幕。编辑矢量路径、文字、图片、渐变与效果。 |
| 复用设计 | 用组件变体、实例覆盖和[设计变量](docs/DESIGN-SYSTEM.md)管理不同状态与主题。按 `⌥3` 打开[组件库管理](docs/specs/COMPONENT-LIBRARY-MANAGEMENT.md)，按需启用 Forma Mobile、Material Design 3、Ant Design 5 和 shadcn/ui。 |
| 应用团队规范 | 选中图层，在[插件](docs/specs/MENUS-AND-PLUGINS.md)里检查尺寸、预览并批量加名称前缀。可安装[本机 JSON 示例](docs/initiatives/2026-12-21-menu-plugins/field-review.json)，只支持内置的规则类型。 |
| 验证交互 | 设置跳转、浮层、条件分支和控件状态。在预览中记录并保护关键流程，再用[改版对照](docs/specs/FLOW-COMPARISON.md)找出改版后跳转目标发生变化的步骤。 |
| 交付与迭代 | 导出 React + TypeScript 源码。设计改版后可更新已有工程，开发者修改了文字、样式、变量或交互后，设计师可以[审阅并回写](docs/specs/REACT-PROJECT-UPDATES.md)。 |

## 快速上手

[下载最新版 Forma（DMG 或 ZIP）](https://github.com/hope-xw/forma/releases/latest)。桌面安装包适用于配备 Apple 芯片的 Mac。打开 DMG 或解压 ZIP，将 Forma 拖入「应用程序」。当前安装包采用本地临时签名，尚未经过 Apple 公证，首次打开时 macOS 可能提示安全警告。

### 用 Aura 体验一次完整交付

1. **修改首页。** 在工作台左下角打开「SaaS 工作台样例」。在「营销官网」页展开桌面画板和「首屏 Hero 区域」，选中「主标题」。在右侧「设计」栏展开「文本内容」，输入新标题，按 `⌘ Enter`（Windows 和 Linux 用 `Ctrl Enter`）提交。
2. **预览流程。** 选回桌面画板，点顶栏「预览」。点击「进入产品工作台 →」，选择「+ 新建部署任务」，再点「取消」回到工作台。这里的部署任务仅用于演示交互。
3. **导出工程。** 关闭预览，在「文件」菜单选择「导出整个文件为 React 项目…」。如果只需要当前画板和它的原型目标，使用顶栏的「导出 React 项目」。
4. **运行页面。** 安装 Node.js（建议 24 或更高版本），解压 ZIP，在包含 `package.json` 的目录运行以下命令。

```sh
npm install
npm run dev
```

打开终端显示的本机地址，访问 `/#screen=mkt-desktop`，就能在导出的应用里检查新标题并重走刚才的流程。

| 在 Forma 中预览交互 | 从 React 工程回写标题 |
| --- | --- |
| [![在工作台打开新建部署任务浮层](docs/assets/readme/aura-preview.png)](docs/assets/readme/aura-preview.png) | [![在原设计稿中审阅来自工程的主标题改动](docs/assets/readme/aura-writeback.png)](docs/assets/readme/aura-writeback.png) |

### 开发者如何继续修改

工程中的 `src/business.ts` 提供 `onDesignAction(id, value)`，供开发者接入数据和业务逻辑。运行 `npm run build` 可以检查类型并构建生产版本。

- **设计改版后更新工程。** 在「文件」菜单选择「更新已有 React 工程…」，导入开发者修改过的源码 ZIP。如果双方改动了同一生成文件，Forma 会列出冲突路径。
- **开发改动后更新原稿。** 在原设计文件中选择「文件」→「从 React 工程回写设计稿…」，导入源码 ZIP，审阅识别到的差异后再应用。整次回写可以一次撤销。

两种操作都需要保留原工程中的 `forma-project.json` 和 `design.forma.json`。打包源码时排除 `node_modules`、`dist` 和 `.git`。回写依赖 Forma 生成的图层标识，无法把任意 React 应用还原成设计稿。[工程更新与回写规则](docs/specs/REACT-PROJECT-UPDATES.md) · [样例往返实测](docs/evidence/2026-11-30/pixel-fidelity/REPORT.md)

## 从 iOS 与 iPadOS 设计系统起稿

在工作台左侧或「资源 → 页面」顶部选择「iOS 与 iPadOS 设计系统」，也可以[下载可编辑样例](public/examples/Forma-Mobile.forma)再从文件菜单打开。前八页并排展示 14 套手机和 9 套平板布局的明暗外观。第九页是颜色和字体，后十页可直接复制组件实例。点击顶栏「预览」，在 01、03、06、08 页试用引导登录、锁屏通知、日历表单、平板外观与主屏月历五组交互。

在「资源 → 页面」搜索「iPad 竖屏」或「iPhone 390 日程」。单击缩略图插入，或点右下角放大，切换浅色和深色后再插入。从「资源 → 组件」搜索「邮件摘要」，插入后可以在右侧改发件人和主题。[查看移动组件库用法](docs/MOBILE-LIBRARY.md)

在组件分类或页面的体系下拉框选「液态玻璃」，可以找到 43 类组件和 12 套页面。先试「手机 · 主屏幕与程序坞」「手机 · 月历与浮动工具栏」或「平板 · 主屏与日程小组件」。选中玻璃图层，从「效果 → 液态玻璃」改透光、折射和高光。组件详情可切换条纹，左右拖动观察边缘。用纯色检查边缘与中心的明暗，再用条纹观察折射。[离线调节并下载单页稿](docs/evidence/2026-12-20/ios-glass-reference/Forma-iOS-Glass.html) · [主屏与月历实测](docs/evidence/2026-12-20/ios-glass-reference/pair.png) · [WebKit 动态对照](docs/evidence/2026-12-20/safari-glass/Forma-Liquid-Glass.mp4) · [同一背景下的前后对比](docs/evidence/2026-12-20/safari-glass/comparison.png)

选中画板、矩形或按钮，在「外观 → 圆角类型」切换常规、iOS 连续、超椭圆或自定义。可先下载[可编辑的同半径对照稿](docs/evidence/2026-12-20/ios-corner-styles/corner-styles.forma)，也可下载[单文件对照页](docs/evidence/2026-12-20/ios-corner-styles/Forma-Corners.html)，用浏览器打开后放大比较曲线。

## 使用 Forma AI

在空白画布上，可以让「AI 设计助手」起草多页流程。选中已有图层后，也可以限定修改范围，例如只改卡片文案和按钮跳转。生成的图层可以继续手动编辑。

> 设计一个移动端茶饮点单流程，包含茶单、商品详情、规格选择浮层和下单成功页。让用户可以从详情返回茶单，保留已选规格。

可连接模型服务，或使用已登录且能访问模型的本机 Codex CLI。使用本机 Codex 提案模式时，先查看改动，再点「采纳到画布」。在「选择设计引擎」的多页任务设置中，可以开启「多 Agent」，将并行上限设为 2、3 或 4 页。并行起稿可能增加模型用量。

[模型配置](docs/specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md) · [使用组件库生成设计](docs/specs/FORMA-AI-LIBRARY-AND-MEMORY.md) · [AI 交付说明](docs/specs/AGENT-DESIGN-DELIVERY.md) · [茶室设计稿与 React 工程样例](docs/evidence/2026-12-11/agent-delivery/REPORT.md)

## 从源码运行

准备好 Git 和 Node.js（建议 24 或更高版本）。在终端执行以下命令，然后打开 Vite 显示的本机地址。

```sh
git clone https://github.com/hope-xw/forma.git
cd forma
npm ci
npm run dev
```

Web 开发模式和桌面版都内置本机 Agent 服务。需要让外部 MCP 客户端与 Web 编辑器共享会话时，在另一终端运行 `npm run dev:agent`。配置项见 [.env.example](.env.example)。

<details>
<summary>开发与验证命令</summary>

| 目的 | 命令 |
| --- | --- |
| 单元测试 | `npm test` |
| 架构检查 | `npm run lint:arch` |
| 格式与 Web 构建 | `npm run format:check`、`npm run build` |
| 浏览器操作回归 | 启动 Web 编辑器后运行 `npm run test:browser` |
| 验证导出工程 | 完成浏览器导出用例后运行 `npm run test:exports` |

</details>

## 更多资源

- **版本与下载**　[版本日志](docs/CHANGELOG.md) · [所有发行版](https://github.com/hope-xw/forma/releases)
- **样例文件**　[Aura Studio](public/examples/aura-showcase.forma.json) · [移动设计研究室](public/examples/mobile-studio.forma.json)
- **产品文档**　[功能规格](docs/specs/README.md) · [移动组件库](docs/MOBILE-LIBRARY.md) · [编辑器验收记录](docs/EDITOR-ACCEPTANCE.md)
- **项目开发**　[架构](docs/ARCHITECTURE.md) · [项目交接](docs/HANDOFF.md) · [桌面打包与发布](docs/specs/VERSIONING-AND-DESKTOP.md)

## 许可证

Forma 的原创代码采用 [MIT 许可证](LICENSE)。第三方依赖和素材遵循各自的许可条款。

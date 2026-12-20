# Forma Mobile · iOS 与 iPadOS 验收

**日期** 2026-12-19　**环境** Forma 0.24.1 基线 `43ac9aa` 加本次工作区改动，Debian 13 x64、Node.js 24.22.3、Chromium 156.0.8078.79。结论限于本次 Web 验证。

[使用说明](../../../MOBILE-LIBRARY.md) · [可编辑的原生样例](../../../../public/examples/Forma-Mobile.forma) · [逐变体读数](variants.json) · [逐页读数](sample.json) · [旧文件连续插入](legacy.json)

## 设计师操作

| 操作 | 观察结果 |
| --- | --- |
| 在工作台选择「iOS 与 iPadOS 设计系统」 | 初始工作台没有请求样例文件。首次打开请求一次，出现两张「欢迎使用山野」画板。改名后等待保存，刷新恢复本地标题。从新空白文件的[资源 → 页面](entry.png)再次打开，复用同一标签，未再次请求文件，返回后原空白文件仍为零图层。 |
| 从文件菜单打开原生样例 | [01–07 展示 20 套整页](gallery.png)，08 为颜色字体，[09–17 展示 100 类组件](components.png)。均为明暗两版，共 17 个设计页、60 个画板、618 个实例。按页面逐一切换，画布图层与文档一致，共 6,848 个。所有图层 ID 唯一，实例可解析到对应组件和变体。 |
| 搜索「iPad 检查器」「iOS 邮件摘要」 | 手机和平板可单独筛选。预览邮件的「旗标」状态，插入后将主题改为「工作坊日程确认」，切换深色并保存，刷新后主题保留。 |
| [筛选整页](device.png)、[放大预览](inspect.png) | 1280 × 650 窗口中，设备筛选得到手机 12 套与平板 8 套。用方向键切换模板，预览深色后按 Esc，焦点回到原按钮，列表仍为浅色，文档未修改。「iPhone 390 新建日程」和「iPad 竖屏」各命中一套。平板设置可切换全图与原始尺寸，预览确认后插入 1194 × 834 深色画板，保存重开后仍有 93 个图层、13 个深色实例。 |
| 检查 100 类组件的全部变体 | 在资源弹窗中检查 333 个浅色与 333 个深色变体。每个变体的属性组合、根层宽高、可见层数符合定义。各取最后一个变体插入同一文档，保存、刷新、下载后核对 100 个实例引用。导出整库 JSON 后停用内置库再导入，抽查实例文字覆盖可保存重开。 |
| 观察文字边界 | 666 个组件预览与原生设计稿 17 页中，未发现文字叶图层的滚动宽高超出布局宽高超过 1 CSS 像素。该检测不判断字体美感与所有可能的相邻图层重叠。视觉抽查示例包括[手机会话](messages.png)和[平板文件检查器](files.png)。 |

## 样例交互与旧文件兼容

在工作台样例顶栏打开「预览」。四组流程均有浅色和深色起点，共 8 个起点、16 个点击操作。检查了引导进入登录并返回、锁屏通知跨页打开会话并返回、日历的加号弹出表单并编辑标题、分别用取消和添加关闭浮层，以及[平板外观卡片往返切换](flow.png)。表单操作演示本地界面状态。单独插入的 20 套页面均不携带样例中的跳转。

以仓库已有的 `public/examples/mobile-studio.forma.json` 为起点，依次创建全部 20 套模板的浅色和深色版本，累计写入同一文档，编码成原生文件并解码。原活动页由 452 个图层变为 4,288 个，原图层的文字、样式和实例引用全部保留。18 类组件的旧 r2 快照按需补充，移动语义色从 10 个增至 16 个，移动组件库保持一份。每个新增实例均验证来源与内部结构。

回归中修复了声波透明度在不同引擎间的末位舍入差异导致重复建库的问题。若同修订定义只有 0 到 1 之间的图层透明度相差至多 `Number.EPSILON`，保留文档原值。测试覆盖实际旧稿、不同透明度、名称修改和嵌套专辑行的位置。

### 基线版本读取新文件

用 `git archive 43ac9aa` 在独立目录展开未修改的 0.24.1 源码。在 Node.js 下用基线的 `readNativeDocument` 打开新样例，遍历各页并编译原型，校验 618 个实例结构和 8 个流程起点。修改第一组功能介绍的标题，编码、重新打开后文字仍为「冬季出行」。用旧版 `parseLibrary` 读取导出的整库 JSON，在空白稿中插入未读邮件，修改主题为「拍摄日程」，切换深色旗标变体，再保存重开，主题和变体均保留。[基线验证读数](compatibility.json)只覆盖文件格式、事务与原型编译。桌面交互和安装仍需 macOS 实测。

## React 整套工程与独立示例

在工作台打开样例，从「文件菜单 → 导出整个文件为 React 项目…」下载[完整工程](Forma-Mobile-React.zip)。解压后在工程目录执行 `npm install` 和 `npm run dev`。默认进入手机引导页，地址末尾加 `#screens` 查看所有画板。另从顶栏导出引导原型，从文件菜单分别导出新建日程和平板设置。四个工程均在独立目录安装依赖、通过类型检查与生产构建，并由 Chromium 运行。

- 完整工程含 17 个页面模块和 100 个组件模块。从目录逐一打开 60 张画板，检查链接唯一性、根图层 ID 和渲染宽高，全部与设计稿一致。浅色和深色都测试了引导登录与返回、锁屏通知跨页打开会话与返回、新建日程浮层编辑和关闭、平板外观切换。没有逐像素比较所有画板。
- 比较原稿 `document.parts.ndjson` 与工程 `design.forma.json` 的解析内容，829 条记录一致，含 61 个页面数据分块、100 个组件、666 个变体和首尾记录。大页面按每段最多 128 个图层分块保存。设计页数量以工程画板目录的 17 个分组核对。
- [手机引导与登录](iOS-Welcome-React.zip) 在 390 × 844 窗口点击「开始记录」进入登录，填入示例号码，点击返回箭头，确认回到引导且登录输入框已隐藏。未触发真实短信。
- [手机新建日程](iOS-Event-React.zip) 在 390 × 844 窗口中填写标题「拍摄计划」、地点「北岸码头」和备注「携带三脚架」，切换「全天」后保留三项输入。
- [平板显示与亮度](iPadOS-Settings-React.zip) 检出三个开关，用空格切换第二个开关，亮度滑块用右方向键从 50 调到 51。
- 既有 Material Design 3、Ant Design 与 shadcn/ui 混合示例也完成安装、构建和三张画板路由验证。

交付支持 Web / H5 与本地示例数据。系统权限、实时活动、健康、支付和硬件设置未接入真实服务。横竖屏版式分别制作。未在 iOS、iPadOS 或 macOS 上实机核验。

## 工程检查与复现

在上述 Linux 环境单独运行 `npm test`，共 1,823 项，1,813 项通过、0 失败、10 项跳过，用时 638 秒。跳过项包括 9 项依赖 macOS 字体的用例和 1 项需要浏览器原生 IndexedDB 的用例。浏览器存储检查另行覆盖了保存重开、恢复与多个标签同时写入。此前与构建及浏览器测试并发时，轮廓转换与两组画布弧线查询超过时限。单独复测使用原始阈值，均通过。`npm run lint:arch` 为 0 违规，`npm run format:check` 和 `npm run build` 通过。Vite 仍提示部分脚本精简后超过 500 kB。

移动库专项 28 项通过，包含 20 套页面的明暗布局、非零坐标、实例和主题检查。资源面板、样例、编辑器、多标签页、旧样例和持久化共 11 个浏览器场景通过。此前与构建并发时多标签和 Aura 场景在默认 8 秒内未响应，关闭并发后使用原脚本与原超时设置复测均通过。

离线预览在 1440 × 1000 和 390 × 844 的 Chromium 窗口核验。20 套模板、10 组规范与组件共 60 张实际画板渲染图。按关键词搜索、切换明暗与对比、方向键翻页、打开大图和下载原生文件均可用，嵌入文件字节与工作台样例一致。

在仓库根目录运行，浏览器检查使用本机已安装的 Playwright Chromium。工程验证使用浏览器检查产生的 ZIP。

```sh
node --import tsx tests/mobile-design-system.test.ts
npm test
npm run lint:arch
npm run format:check
npm run build
node node_modules/.bin/vite preview --host 127.0.0.1 --port 4173 --strictPort
```

另开终端运行以下命令。

```sh
export FORMA_URL=http://127.0.0.1:4173/
export BROWSER_CHANNEL=chromium
node --import tsx scripts/check-mobile-variants.mjs
npm run test:browser -- mobile-sample mobile-pages editor-panels assets-libraries library-tokens component-properties
npm run test:browser -- multi-tab workspace-home storage atlas aura
npm run test:exports -- mobile-gallery mobile-sample mobile-phone mobile-pages assets-libraries
```

## 发布边界

[变更计划](../../../initiatives/2026-12-19-mobile-library/release-plan.json) 经最终只读评估，建议次版本 0.25.0。前期执行 `release:run` 时，Linux 环境未通过 macOS 平台检查。最后一次正式发布请求因可能改写版本和生成发布产物且未获明确发版授权，被自动审批拒绝。工作区版本保持 0.24.1，未更新版本日志或生成安装包。后续获准发布时，在 Apple Silicon Mac 上执行下列流程，完成只读挂载 DMG 验收与证据归档后方可标记桌面版已发布。

```sh
npm run release:assess -- --plan docs/initiatives/2026-12-19-mobile-library/release-plan.json
npm run release:run -- --plan docs/initiatives/2026-12-19-mobile-library/release-plan.json
```

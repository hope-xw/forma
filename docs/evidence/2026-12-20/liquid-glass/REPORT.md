# Forma Mobile 液态玻璃验收

2026-12-20，基于 0.24.1（`43ac9aa`）的工作区。测试平台为 Linux x64、Node.js 24.22.3、Chromium 156.0.8078.79，使用 Web 生产构建和独立 React 工程。

[调节并下载单页稿](Forma-Liquid-Glass.html) · [14 秒对照](Forma-Liquid-Glass.mp4) · [可编辑锁屏](mobile-glass.forma) · [完整设计稿](../../../../public/examples/Forma-Mobile.forma) · [使用说明](../../../MOBILE-LIBRARY.md)

![相同底图、文字与图层位置，左侧关闭材质，右侧开启材质](comparison.png)

## 从设计师入口复测

| 入口和操作 | 结果 |
| --- | --- |
| 资源 → 组件 → 液态玻璃 | 34 类组件。切换外观后仍选玻璃变体。支持「流光」「条纹」「纯色」、左右拖动、方向键及按住对比。松手时即使指针已移出按钮也能恢复，选项和背景位置保持。见[组件详情](mobile-glass-component.png)、[条纹](mobile-glass-stripes.png)、[按住对比](mobile-glass-compare.png)。 |
| 资源 → 页面 → 液态玻璃 | [筛选结果](mobile-glass-filter.png)含 5 套手机和 4 套平板模板。首两项为锁屏和工作空间。明暗合计 18 张画板上有 54 个实时材质层。其余 22 张沿用原有外观。[逐画板结果](page-boards.json)覆盖 40 张模板的尺寸、边界、材质状态和文字溢出。 |
| 组件预览与插入 | [变体清单](variants.json)逐一比对 100 类的 666 个变体。没有发现文字溢出，146 个玻璃变体中的 150 个玻璃层均启用。每类插入一种后保存、重开并检查引用。 |
| 选中实时活动 → 效果 → 液态玻璃 | [1280 × 650 窗口](mobile-glass-editor.png)选清透，拖动折射到 28%，一次撤销回到 80%，重做再改成 56%。关闭时锁屏材质数从 6 降到 5，再恢复后调节值仍在。刷新、原型预览和原生文件保留透光 83%、折射 56%、高光 84%。[浏览器读数](browser.json) |
| 组件库管理 → Forma Mobile → 导出 JSON | 重新导入界面下载的库，100 类和 666 个变体与内置库一致。插入文件检查器，修改文件名，刷新并下载验证覆盖值。 |
| 工作台和资源面板 → iOS 与 iPadOS 设计系统 | 复用独立标签和本地副本。原稿含 17 页、60 张画板、604 个实例，含 200 个独立样本。文件菜单打开原稿，[逐页核对](native-pages.json) 7,188 个图层及叶节点文字。第 08 页可单独编辑 20 个语义角色和 7 级字体示例。 |

[浅色锁屏](mobile-glass-light.png) · [深色锁屏](mobile-glass-dark.png) · [内容发现](Light-explore.png) · [平板浅色](Light-tablet.png) · [平板深色](Dark-tablet.png)

## 光学效果和字形对比度

在锁屏页面预览的实时活动下方放置等宽斜纹。保持文字、材质和控件位置不变，将折射幅度归零后与原画对比。再将背景平移 12 px。表中为 8 位 RGB 各通道差绝对值的平均数。避开圆角，在上、下各 16 个设计像素高的区域及距边沿 32 个设计像素以外的中心取样。检查覆盖缩小时曾被截去的下沿。数值用来定位渲染退化，不能推断与苹果设备相同。

| 画面 | 上沿与零折射 | 下沿与零折射 | 中心与零折射 | 上沿随背景变化 |
| --- | ---: | ---: | ---: | ---: |
| 原尺寸，350 px | 21.45 | 21.41 | 0 | 38.48 |
| 62% 缩放，截图宽 218 px | 22.91 | 23.56 | 0 | 45.75 |

[页面预览测试](../../../../scripts/check-mobile-ink.browser.js)通过黑白两次渲染定位字形覆盖率至少一半的像素，第三次隐藏文字，读取玻璃下的真实背景。用前景色与背景色的相对亮度计算对比度。[48 处明细](mobile-glass-contrast.json)均来自默认背景和默认材质。

| 场景 | 每种外观取样数 | 浅色最低 | 深色最低 |
| --- | ---: | ---: | ---: |
| 手机锁屏 | 11 | 5.84∶1 | 5.28∶1 |
| 平板工作空间 | 10 | 6.22∶1 | 6.26∶1 |
| 手机内容发现 | 3 | 4.89∶1 | 5.67∶1 |

在独立预览中，保持视口和背景相同，比较[调色前](lab-contrast-before.json)与[调色后](lab-contrast-after.json)。低于 4.5∶1 的位置从 16 处降为 0 处，最低值从 1.47∶1 提高到 4.87∶1。独立预览与资源弹窗的缩放略有差异。该结论只覆盖表中三个场景的默认内容，未覆盖任意用户壁纸、原稿里的非玻璃文字或所有无障碍需求。

## 设计文件与离线交付

- [独立预览](demo-desktop.png)验证切换、点选、拖动、条纹、调参、对比和重置，覆盖 320–1536 px 多种宽度，无外部请求。[六份下载](lab-downloads.json)全部通过原生读取、实例结构检查、保存和重开。实测深色锁屏关闭天气玻璃、将实时活动折射改为 78%，开启临时对比并下载。[打开下载稿](lab-opened.png)确认 5 个玻璃层启用、参数为 78%、壁纸位置仍为原始值。图册内嵌预览也实际下载并重读了自定义平板稿。
- 离线图册含 40 张完整页面和 20 张规范、组件示例。逐张载入，验证搜索、设备及外观切换、原始尺寸预览、键盘翻页、390 px 窄窗口和内嵌原稿下载。套件含 268 个文件，逐个读取核对与交付来源一致。
- 以[旧版 0.24.1 源码](compatibility.json)读取新稿和组件库，复核原型及实例结构，修改文字、切换变体、保存重开。该版本保留普通模糊和基础填色，另存可能丢失新材质设置。请保留原件。
- 向旧版[移动设计研究室](legacy-mobile.json)连续插入 40 张明暗画板，增加 4,008 个图层和 404 个实例。保存重开后保留一份移动组件库。原始 452 个图层的样式、文字和实例引用不变。
- [SVG](mobile-glass-export.svg)和 [PNG](mobile-glass-export.png)为调参前选中完整锁屏画板的实际导出。SVG 含 6 个位移滤镜和可检索的前景文字。PNG 为 390 × 844，抽查 4 个非文字像素与页面预览的每通道差小于 32。跨图层切片和独立控件由单测覆盖。单独选中玻璃时不带入未选中的背景。SVG 滤镜显示依赖阅读器支持。

## React 工程

五份 ZIP 均从界面实际下载。分别在独立目录用本机缓存安装依赖、构建并通过 Chromium 操作。工程面向 Web 与 H5，未接入系统权限、真实日程、短信或支付等业务服务。

| 工程 | 验证内容 |
| --- | --- |
| [调参后的锁屏](iOS-Glass-React.zip) | 390 × 844，6 个玻璃层。核对折射 56%、实测滤镜尺寸、[渲染画面](mobile-glass-runtime.png)、指针高光、模拟触摸松开或取消、减少动态效果和强制颜色。 |
| [整个文件](Forma-Mobile-React.zip) | 17 个目录分组，核对 100 个组件模块，逐一访问 60 个画板并检查尺寸。引导、锁屏通知、日程表单、平板外观共 8 个明暗流程起点均可进入与返回。 |
| [引导与登录](iOS-Welcome-React.zip) | 前进、输入及返回。 |
| [新建日程](iOS-Event-React.zip) | 标题、地点、备注与全天开关。 |
| [平板显示设置](iPadOS-Settings-React.zip) | 深色设计，检查开关和亮度滑块。 |

## 复现与边界

```sh
npm run build
npm run format:check
npm run lint:arch
npm test
node --import tsx scripts/build-mobile-gallery.ts
# 使用本机已安装的 Chromium，以下命令指向同一生产预览
export FORMA_URL=http://127.0.0.1:4173/ BROWSER_CHANNEL=chromium
# 在独立终端运行 npx vite preview --host 127.0.0.1 --port 4173
npm run test:browser -- mobile-ink mobile-glass mobile-pages mobile-sample
node --import tsx scripts/check-mobile-variants.mjs
npm run test:exports -- mobile-glass mobile-gallery mobile-sample mobile-pages mobile-phone
npm run release:assess -- --plan docs/initiatives/2026-12-20-liquid-glass/release-plan.json
```

WebKit 二进制下载被网络策略以 HTTP 403 拦截。本次未在 Safari、Firefox、苹果设备或 macOS 桌面包上验证。[兼容路径](simulated-fallback.json)使用 Chromium 模拟关闭位移能力，验证边缘和中心分别使用 1.05 px 与 6.5 px 模糊，保留方向性高光。减少动态效果和强制颜色检查通过。时间采用可编辑字形、渐变和阴影，实时位移只作用在玻璃控件背景。

## 工程校验与发布

- 最后一次[全量回归](regression.json)共 1,832 项，通过 1,822 项，失败 0 项，按环境跳过 10 项（9 项依赖本机 macOS 字体，1 项依赖 IndexedDB）。前两轮有 3 项原有字体与矢量耗时测试出现波动。保留原阈值，之后连续两轮全量测试通过，最终轮包含新增的玻璃前景色用例。
- 生产构建、TypeScript、Prettier、架构检查和 `git diff --check` 通过。架构检查为 0 违规。构建存在已有的较大分块、依赖注释和浏览器模块兼容提示。
- [交付清单](delivery-files.json)记录各文件大小和校验值。工作区原稿、生产构建内的样例、图册内嵌副本和套件中的原稿内容一致。独立 HTML 在 Chromium 内直接载入文档内容测试，没有向外部发送请求。
- [只读发布评估](release-assessment.json)同时识别移动资源库和液态玻璃两个课题，建议由 0.24.1 升到 0.25.0 并同步打包。前一阶段的正式发布请求因可能改写版本、生成发布产物且缺少明确发版授权，被自动审批拒绝。当前环境为 Linux，无法完成 macOS arm64 打包和 DMG 只读挂载验收。工作区保持 0.24.1，未发布桌面版本。

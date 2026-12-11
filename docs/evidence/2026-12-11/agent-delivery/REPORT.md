# 多页设计交付验收

2026-12-11 · macOS arm64 · Chromium 158 · 工作区 0.25.0 里程碑。测试分为真实模型、可重复模型回放和人工核对截图。三类结果分别记录。

## 点开真实设计

[茶室可编辑原稿](../teahouse-reopen/teahouse.forma) · [React 工程](teahouse/teahouse-react.zip) · [聊天与画布](teahouse/overview.png) · [本轮计划、布局检查及模型结语](teahouse/result.json) · [改一个图层、保存、重开与试玩](../teahouse-reopen/REPORT.md)

| 茶单首页 | 茶品详情 | 确认订单 | 下单成功 |
| --- | --- | --- | --- |
| ![茶单](teahouse/screen-茶单首页.png) | ![详情](teahouse/screen-茶品详情.png) | ![确认](teahouse/screen-确认订单.png) | ![成功](teahouse/screen-下单成功.png) |

从空白移动设计进入 AI 设计助手，选择本机已登录的 Codex CLI，发送一次[原题](../../../../scripts/check-agent-delivery-live.browser.js)。本轮下载两种文件，四张 393×852 画板分别留下 4、4、3、3 个区块，四条点击规则带来源按钮。另建空目录解包 React ZIP、安装、构建、启动，从默认首页依次点「查看茶品 → 加入订单 → 确认下单 → 返回茶单」全部到达指定页。截图取自运行中的导出工程。两个真实 CLI 尝试均跑通同题工程。归档的是第二次从聊天卡取出的整文件版本。

在第一次联调中，首页同时含起点和跳转时，导出工程的 TypeScript 把设计数据中的起点元信息误作运行时点击规则。已修复，重跑上述独立构建通过。界面每轮仅负责打包，未独立构建的工程会明确标注。文件交付卡优先显示实际打包结果；模型生成说明可另行展开。

**画面观察。** 四页统一使用茶绿、暖白和可编辑茶枝，确认和成功页保留 ¥28、1 杯与 14:30，取茶号 A028 清楚可辨。详情与首页仍复用相似茶枝，不能据此认定精细度已普遍提升。此次未配置第二个视觉模型，四页均记为视觉未复核。[另一道双页题的真实模型 A/B](../design-craft/REPORT.md)包含两版原稿、优劣及开源指引来源。

## 稳定复现体验边界

- [0.24.1 对照与门禁探针](../agent-research/REPORT.md)。旧版四页做到一页需人工续画；三条计划连接只留一条可误判完成。改后在相同任务和停滞点自动续画；缺任一必需连线会返回具体缺项。
- [执行器验收](EXECUTION.md)。内置 SDK、真实画布工具、HTTP 和本地持久化均参与回放。浅色串行一次提交自动接续到 4/4。深色打开「两页并行起稿」，观测到两个尚未返回的模型请求同时存在。这些测试不计算真模型速度和费用。
- [停止单页起稿](../page-draft-cancel/REPORT.md)。两路同时准备后停掉其中一路，另一页继续；主任务补齐余项。仍只发送一条需求，一次撤销可退回本轮前状态。
- [可编辑稿往返](../teahouse-reopen/REPORT.md)。在新会话重开真实原稿，127 层逐项比较，除手改的画板名称外全部相同。原型点击四步回到改名首页。
- 复现入口为 `npm run test:browser -- agent-delivery`、`npm run test:browser -- agent-reload`、`npm run test:browser -- agent-delivery-live`、`npm run test:exports -- agent-delivery-live`。最后两项需先通过已登录的 Codex CLI 完成一次真实生成。重开归档文件可独立运行上面链接中的命令。

未对 Paper、Pencil、Stitch 做同机同题跑分，未验证多机后台执行、系统级读屏或实际业务支付。没有把一次视觉对照当作人工盲评，也没有把模拟服务延迟当作双路提速证据。

## 浏览器和导出回归

[浏览器与工程明细](REGRESSION.md)列出默认入口中的 66 个；另一个默认入口 `agent-reload` 归入[刷新专项](EXECUTION.md)，合计覆盖 67/67。额外跑了 `agent-wave-ab`。无参数导出验收通过 41/41 个 ZIP 的独立安装、构建和 Chromium 运行；上方真实茶室工程另行验收。

## macOS 安装包

发布测试 1,824 项，1,823 项通过、0 项失败、1 项跳过（Node 内的原生 IndexedDB 用例）。格式、类型、生产构建以及[桌面只读安装包验收](../desktop-0.25.0.json)通过。随后再次只读挂载同一 DMG，从其中运行 Forma 0.25.0；测试使用隔离的用户目录与回放模型。浅色串行自动续做一次，深色同时调起两个模型请求并停止详情页起稿。两种模式各一次需求得到四页，实际保存两种文件并撤回。另将桌面端结果卡保存的 React ZIP 在空目录安装、构建，并独立打开点击购物流程。[桌面分工截图](desktop/parallel.png) · [桌面交付的 .forma](desktop/dark.forma) · [结果与 ZIP 校验值](desktop/result.json)。

可以用 `node scripts/check-desktop-delivery.mjs "/挂载位置/Forma.app/Contents/MacOS/Forma"` 复验应用内生成、分工与下载。用例通过实际 Electron DownloadItem 指定 QA 保存目录。

[GitHub 正式版 v0.25.0](https://github.com/hope-xw/forma/releases/tag/v0.25.0) 已设为 Latest。公开下载最新四个附件的全部字节，逐件重算 SHA-256，与安装包验收记录一致。原本地 0.24.1 的四个附件经远端复核后清理，`release/` 仅保留 0.25.0。[发布与匿名下载记录](publication.json)

# 3B 移动原型验证 · Forma 0.29.1

最近更新日期 2026-12-14（上海） · 状态 **草案，实体机待验** · 关联源码 [播放器](../../../../src/runtime/PrototypePlayer.tsx) · [输入控件](../../../../src/runtime/FormaRuntime.tsx) · [编辑到交付用例](../../../../scripts/check-mobile-pilot.mjs) · [订单断言](../../../../scripts/mobile-pilot-orders.mjs)

按 [PILOT 第一节](../../../initiatives/2026-12-12-delivery-reliability/PILOT.md#一移动真机)执行。**实体 iPhone 0 台，实体 Android 0 台**。[3B](../../../initiatives/2026-12-12-delivery-reliability/TASKS.md) 保持未完成。原型跳转、输入时的滚动和输入框点按已修复。iOS 26.2 Simulator 进入 Aura 桌面官网仍有间歇重载。

## 环境与覆盖

主机 macOS 27.2.1（26B131，Darwin 27.2.0，arm64），Node 25.8.0、npm 11.11.0、Playwright 1.65.1。Xcode 27.2（27B52），iOS SDK 27.2。设备清单没有已连接可测试的 iPhone。Xcode 列出的 iOS 27.0 运行时路径不可用。未找到本机 Android SDK、模拟器或 AVD，i4Tools 附带的 adb 1.0.41（37.0.0-14910828）执行 `devices -l` 结果为空。没有使用外部设备云。

| 实际运行平台 | 屏幕、初始网页视口与 DPR | 操作与核对范围 |
| --- | --- | --- |
| iPhone 17 **Simulator**，iOS 26.2（23C54），Safari 26.2 | 402×874 pt，402×714 CSS px，3 | 竖屏，XCUITest 点按、拖动、模拟器软件键盘。首轮修复后 5/6 通过，原稿的额外桌面路径失败。后续逐次结果见下文。 |
| iPhone 15 **Simulator**，iOS 17.5（21F79），Safari 17.5 | 393×852 pt，393×659 CSS px，3 | 同一组操作，原稿两次和另外五项全部完成。共 6 种用例、7 次执行，分两批。[XCUITest](simulator/ios17-xcui.txt) · [逐次事件](simulator/ios17.jsonl) |
| macOS Chrome 158.0.8127.108，Playwright Pixel 7 **仿真** | 412×915，412×839，2.625 | 触摸点按，副本用 CDP 触摸拖动；订单切换为 839×412 后切回，核对 CSS 方向。只改变浏览器视口，未测 Android 系统旋转或输入法。 |
| macOS Playwright WebKit 27.2，iPhone 14 **仿真** | 390×844，390×664，3 | 触摸点按，副本用 `window.scrollBy`。未测原生手势和软件键盘。 |

两个 Playwright 档案均开启 `isMobile` 和 `hasTouch`。Pixel 7 的 UA 写 Android 14 / Chrome 159.0.8154.6，iPhone 14 写 iOS 16，均为预设字符串。26.2 模拟器的 UA 写 OS 18_7。运行版本以上表和实际引擎为准。各环境保留默认字号，网页根字号 16 px，未覆盖系统大字体。[最终五份工程的档案与逐步实测](final-run.json)

## 从设计稿到工程

1. 打开原有[浅色](../../2026-12-12/delivery-reliability/samples/orders-light.forma)、[深色](../../2026-12-12/delivery-reliability/samples/orders-dark.forma)订单和 [Aura 原稿](../../../../public/examples/aura-showcase.forma.json)。先保留 Aura 原交互，再另存独立副本。用图层树选中移动主按钮，在原型面板勾选「重置目标滚动位置」，把工作区切换器从「跳转」改成「返回」。在新浏览器上下文重开[副本](aura-back.forma)，核对两条动作，进入 1560×730 窗口的 100% 预览。
2. 表单沿用[设计交付用例](../../../../scripts/check-designer-delivery.browser.js)，在编辑器改栅格样式、撤销、保存重开并更新已有工程，保留业务回调。两主题和两份 Aura 用文件菜单导出整个文件。每个 ZIP 在独立目录安装依赖、构建、启动并检查生成的运行时。
3. 可直接解压核对[浅色订单](light.zip)、[深色订单](dark.zip)、[原稿](original.zip)、[返回副本](aura.zip)及[反馈表单](form.zip)。订单用 `#screen=Orders` 和 `#screen=Detail`，Aura 用 `#screen=mkt-mobile`。表单使用本地模拟接口，不连接真实业务。

基线为 0.29.0（`5cc2a94`）。上述归档和 Simulator 使用修复后、更新版本号前的界面导出物。[项目记录](projects.json) · [首次复测](emulation.json)。正式切到 0.29.1 后重新构建编辑器并重跑全部五份导出与两个 Playwright 档案。[逐文件比较](compare.json)显示五份运行时代码与归档一致。表单重建样式后有三份设计或清单 JSON 变化，其余四份工程解压后没有差异。旧订单配套 ZIP 另做了[原包回归](archived.json)。

## 订单点按和焦点

每个主题先点「查看详情」再点「上一步」，另从详情起点点「所有订单」。打开 A-1024 后焦点在 Detail，返回焦点回到 Open，直入详情再回列表焦点在 Orders。两条路径均保留 A-1024，14 px「已付款」保持一行。浅色背景 / 状态色为 `#f7f8fc` / `#6344f5`，深色为 `#0b0d14` / `#7c5cff`。[横屏浅色](orders-light-1.png) · [竖屏深色](orders-dark-0.png) · [模拟器返回](simulator/light-back.png) · [模拟器直入再回列表](simulator/dark-home.png)

归档订单和新导出订单各验 24 次点按，每组 Chrome 18 次（双主题 × 竖横竖 × 3），WebKit 6 次（双主题 × 竖屏 × 3）。每次只有一次点击和预期画板变化。两个 Safari 模拟器在修复后完整执行的订单用例中，每主题 Open、Back、Home 各触发一次。26.2 修复前深色首轮有一次 touchstart / touchend 后未产生 click，重跑通过，未定位为产品缺陷。[基线事件](simulator/baseline.jsonl) · [基线操作](simulator/baseline-xcui.txt)

## 滚动和返回

播放器原来只记录设计图层的滚动。长画板还会滚动编辑器预览容器或独立工程文档，换到短画板时偏移被截短，导致顶部按钮移出可视区。现在在替换画板之前按画板 ID 保存外层偏移，按目标重置或还原，再处理指定图层。重置预览清空记录。浮层不换底板，嵌入其他业务页面时不改变宿主文档滚动。

| 场景 | 0.29.0 起点 → 工作台 → 返回（Y，CSS px） | 修复后起点 → 工作台 → 返回 → 继续滚动 |
| --- | --- | --- |
| [编辑器基线](before-editor.json) / [复测](editor.json) | 120 → 120 → 0 | 120 → 0 → 120 → 55，再点重置预览到 0 |
| Chrome 仿真 | 120 → 61 → 21 | 105 → 0 → 105 → 55 |
| WebKit 仿真 | 120 → 120 → 0 | 120 → 0 → 120 → 55 |
| Safari 26.2 模拟器 | 100 → 100，先手动拖回顶部才能点按，返回 0 | 100 → 0 → 100 → 30 |
| Safari 17.5 模拟器 | 未跑旧版 | 100 → 0 → 100 → 30 |

[旧工程](before-exports.json)中，点按前切换器 Y 为 −40 / −99，Playwright 会自动滚动使目标可点。26.2 模拟器上切换器由屏幕 Y=−17 pt 变为 83 pt，返回后焦点在 `mkt-mob-cta`。[修复前](simulator/before-workspace.png) · [工作台顶部](simulator/aura-workspace.png) · [返回](simulator/aura-back.png)

另在可纵向滚动的详情页内输入 `qa`，普通输入曾重复执行前一次跳转的滚动重置。使用同一工程替换新旧运行时，Chrome 旧版 Y 从 68 跳到 54，修复后保持 68；WebKit 两版均保持 68。改为在编辑值时清除上次的一次性指令。返回再点带重置的跳转仍从 0 开始。[对照数据](reset-control.json) · [回归用例](../../../../scripts/check-prototype-input.browser.js)

## 输入、收起键盘和提交

0.29.0 的反馈表单在布局拉伸后仍按设计时的固定宽度生成原生输入框，浏览器默认字号也覆盖了父层字号。现在默认宽度随容器变化，左右各留 12 px，继承字号；有显式值图层时优先用其尺寸和字号。预览和工程分别测了 375、390、768、1024、1440 px，核对宽度差 24 px 和字号 16 px。此次未改变用户指定的小字号。

- [旧版 Chrome / WebKit](before-input.json) 的实际输入宽度均为 224 px，字号分别为 13.3333 和 11 px。点 (390,132) / (368,132) 无法输入。修复后实际宽度 388 / 366 px，字号 16 px，同一点可聚焦。输入时把网页视口高度减 300 px，检查可见、失焦和恢复高度，再提交。两者都只发一次请求。此处没有软件键盘。
- [26.2 模拟器旧版](simulator/before-form.png)中，点 x=337 pt 未弹出键盘，点中间会放大到 1.455 倍，关闭键盘后仍放大。修复后输入宽 378 pt，高 40 pt，右侧点按弹出键盘。另从中心点按并[输入邮箱](simulator/form-typed.png)，焦点在 Name，字段在键盘上方，点击上方卡片收起，视口高 714 → 377 → 714，缩放保持 1。
- [17.5 模拟器](simulator/ios17-form-typed.png)宽 369 pt，高 40 pt，右侧同样聚焦；输入、失焦后可视高度 659 → 390.65625 → 659，缩放保持 1。[事件汇总](simulator/ios17-results.json)
- 两台模拟器的每次完整提交均收到一次 `POST /api/feedback`，测试值 `designer@example.test`，本地返回 201 并显示[已收到反馈](simulator/form-sent.png)。表单与右侧点按分两次打开。

## 需继续追查的 Safari 重载

原稿的工作区切换器明确指向桌面官网。路径为 `mkt-mobile → ws-desktop → mkt-desktop`，与副本的历史返回分开测。26.2 模拟器修复后，实际点到切换器的 6 次中 3 次进入官网、3 次 Safari WebContent 收到 SIGBUS 后重载。没有可定位到源码的崩溃栈。**归因仍未确定**。

| 26.2 轮次 | 进入桌面官网 | 证据与边界 |
| --- | --- | --- |
| 修复后带事件记录 | 2/4 | [首轮](simulator/fixed-xcui.txt)失败，[事件](simulator/fixed.jsonl)显示页面重载，[WebContent 日志](simulator/webcontent.txt)。[单独重试](simulator/original2.jsonl)和[第二轮](simulator/rerun.jsonl)成功。[续测](simulator/resume.jsonl)再次失败，[系统日志](simulator/resume-diag.txt)。[成功片段](simulator/selected-cases.json)跨轮次汇总。 |
| 修复后关闭记录 | 1/2 | [不注入脚本的对照](simulator/control-xcui.txt)用 45876 端口，[进程记录](simulator/control-diag.txt)。 |
| 替换回旧运行时，关闭记录 | 手动拉回顶部后 0/1 | 同一原稿工程把两份运行时换回 5cc2a94，端口 45877。先前两次按钮在屏外。另一次[手动拖回再点](simulator/recover-xcui.txt)，[PID 6188 同样收到 SIGBUS](simulator/recovery-diag.txt)。 |

[第二轮](simulator/rerun-xcui.txt)还发生过[载入前异常退出](simulator/pre-load-excerpt.txt)，没有相应网页事件。重启临时模拟器后[补跑副本和深色订单](simulator/resume-xcui.txt)通过。旧运行时也有一次载入前中断。以上未抵达工作台的尝试均未计入官网跳转分母。17.5 模拟器的官网跳转 2/2 成功，两个临时模拟器已清理。

[原稿桌面官网](simulator/aura-original-desktop.png)仍使用桌面布局。Safari 用例只核对抵达目标，页面中「查看移动版原型」位于屏幕 x=743 pt，超出手机宽度。桌面仿真额外点回移动页得到 Y=120 → 0 → 0 → 120，自动化可能滚动以展示目标。未据此认定手机上可手动点到桌面按钮，未改动原稿。后续按[真机记录单](../../../initiatives/2026-12-12-delivery-reliability/PILOT.md)在实体 Safari 和 Android Chrome 核验，重复原路径并保留出现异常时的 WebContent 崩溃栈。Android 还需实测系统旋转与输入法。

## 回归与版本

[发布判定、单测及浏览器结果](release.json)。两个运行时文件、一个核心子系统，影响分 4。按 `npm run release:assess` 判定 patch，`npm run release:run` 已将工作区从 0.29.0 更新至 **0.29.1**，常规修订并入下次公开更新，暂缓桌面打包，桌面版仍为 0.29.0。没有发布新 GitHub Release。补齐文档后重评为 none，版本保持 0.29.1。版本日志测试 2/2，格式、构建、桌面服务与代理编译通过，单测 1,922 通过、0 失败、2 跳过（本机 Codex 增量与 IndexedDB 独立连接）。架构检查 0 违规。

有针对性地回归了六个编辑器场景及其独立工程。Chrome、WebKit 各 6/6 场景及 6/6 工程通过。两轮都用含本次修复的生产预览。升级后再次从 0.29.1 编辑器重建上面的五份试点工程。以上未覆盖全量浏览器套件。

## 复跑

从仓库根目录执行。五份试点工程安装使用本地 npm 缓存。第二组命令需另开终端，待生产预览启动后执行，端口以实际输出为准。

```sh
npm run build
node scripts/check-mobile-pilot.mjs
./node_modules/.bin/vite preview --host 127.0.0.1 --port 45870
```

```sh
export FORMA_URL=http://127.0.0.1:45870/
for engine in chromium webkit
do
  BROWSER_ENGINE=$engine npm run test:browser -- prototype-input designer-delivery cross-page responsive-player prototype aura &&
  BROWSER_ENGINE=$engine npm run test:exports -- prototype-input designer-delivery cross responsive-player prototype aura || exit 1
done
```

Safari 需另按 [Simulator 复跑说明](simulator/replay/REPLAY.md)执行。保留包含失败和中断的原始日志，按每次打开分别核对页面、焦点、视口和事件次数。

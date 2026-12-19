# 原型页与变量引用验收

2026-12-19 · 工作区开发版，启动版本 0.31.1 · macOS 27.3 arm64 · Playwright Chromium 159.0.8154.110。使用隔离浏览器和[合成购物稿](../../interface-review/prototype/fixture.mjs)。浅色窗口 1440 × 912、右栏 292 px，深色短窗 1440 × 620、右栏 256 px，缩放 1 倍。

[逐项记录](results.json)共 32 条观察，含 7 条引用、10 条交互编辑、2 条计时和 13 条动作验证。18 张实拍中有 1 张保留了修复前的误执行。观察条数按脚本记录统计，同一操作里的多项断言合并记录。未捕获页面异常。

## 从画布到保存

- 在「iPhone 16」原型栏绑定「状态/已登录」，由「管理原型变量」尝试删除它、仅被第二页使用的两个变量和所属集合。全部被拒绝，[提示](01-protected.png)给出引用总数和至多三处位置。删除未使用变量可撤销，等浏览器保存后刷新，切到第二页，核对[条件、主动作和备用动作](03-reopened.png)。库存值 3 绑定不透明度时[展示范围](02-scope.png)，清空原数值回退到 3。
- 空格展开[全部起点](04-flow.png)，定位后列表仍在。新增动作和[新增整条交互](08-rule-draft.png)先选类型与目标，[目标为空](05-draft.png)时无法确认。Esc 取消不落稿。跳转与浮层之间往返时[保留 310 ms、方向和缓动](06-motion.png)。仅某种动作可用的参数在本次编辑同一动作时暂存，持久化仅写入当前类型适用字段。
- 实操按钮上移、下移、折叠动作列表和整条交互，核对[收起摘要](07-summary.png)。延迟从 650 改成 [60001](13-invalid-delay.png) 时提示 0–60000，Esc 恢复。清除含备用分支的条件或删除多动作交互要[明确确认](09-confirm.png)。先取消再确认、撤销、[保存后刷新](10-reopen.png)，核对分支、延迟和转场仍在。
- [进度条](11-progress.png)先选可用触发方式才允许加动作。[隐藏图层](12-hidden.png)显示状态。[重复触发有提醒](17-duplicate.png)。逐项确认、回读和移除跳转、浮层、[滚动](16-scroll.png)、设置控件、链接、切换布尔变量、写入输入值、设置变量、关闭、返回、重置。颜色动作弹出色板后 Esc 只退一层。链接使用保留的无效域名，未实际访问。

## 计时复现

同一按钮设置两条延迟规则，分别在 250 ms、1600 ms 将输入框写为「第一步」「第二步」。[修复前](14-regression.png)第一轮已直接显示「第二步」。保留相同两条规则并精简周围图层后，在[编辑器预览](14-before-second.png)和[导出的 React 工程](15-react.png)分别读到「第一步 → 第二步」。脚本在输入框可见后等 540 ms 采样，再等 1550 ms 采第二次。此处只验证顺序和两次写入，未测量实际毫秒误差。

从编辑器下载 React ZIP，取出源码并用仓库已有依赖和 esbuild 打包，在独立空白页加载。此项未尝试全新安装依赖或移动设备运行。同层相同延迟、默认 1000 ms、0 ms 与离线分支另见 [计时单测](../../../../../tests/prototype-deadlines.test.ts)。

## 复核

在项目根启动 `npm run dev -- --port 5343 --strictPort`，另开终端执行以下命令。完整运行同时写入[设计系统](../design-system/README.md)记录，可追加 `references`、`draft`、`timers`、`actions` 或 `design-system` 限定组。原型汇总仅在完整运行时写入。

```sh
FORMA_ICON_AUDIT="$PWD/output/ui-delivery/trace" node docs/evidence/2026-12-19/interface-delivery/prototype/verify.mjs
node_modules/.bin/tsx --test tests/design-system-references.test.ts tests/design-system.test.ts tests/prototype*.test.ts tests/interactive-app-wiring.test.ts tests/codex-flow.test.ts tests/phase2-domain.test.ts tests/inspector-subpanels-audit.test.ts
```

本次定向单测 81 项通过。另在隔离浏览器运行现有 inspector-controls、prototype、cross-page 以及跟测 06.01-R01、06.02-R02 至 R07。覆盖 16 条附加交互、64 条动作边界、键盘、离线、跨页跳转与浮层、缺失目标修复。未穷举所有触发、动作、控件及条件组合。

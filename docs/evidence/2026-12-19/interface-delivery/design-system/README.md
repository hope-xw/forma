# 变量与样式窗口验收

2026-12-19 · 工作区开发版，启动版本 0.31.1 · macOS 27.3 arm64 · Playwright Chromium 159.0.8154.110。深色窗口 1440 × 620、右栏 256 px。[28 条操作记录](results.json)及 14 张实拍来自同一隔离浏览器用例，未捕获页面异常。操作记录可包含多个相关断言。

- 从原型栏打开「管理原型变量」。搜索库存，逐个切换四个分组和全部变量。新建、改名、[切换默认模式](01-modes.png)，当前默认模式禁止删除。编辑描述、变量代码名称及四个平台的语法。
- 以数值 3 逐个勾选 33 个作用域。四项透明度和[字重](02-weight.png)均被拒绝，解除限制后显示[不限用途](03-scope.png)。实测数值清空回退、负小数撤销重做、布尔值、文本和 [HEX 与 HSL 色板](04-color.png)，Esc 关闭上层色板后仍留在窗口。别名指向单价后尝试删除单价，[提示用到它的库存变量](05-alias.png)。无引用的临时变量及集合可删除。
- 新建并修改[颜色](07-paint.png)、[描边](07-stroke.png)、[文字](07-text.png)、[效果](07-effect.png)、[网格](07-grid.png)五类样式。应用渐变叠加后读回画板实际背景的两种颜色，尝试删除该样式[提示引用位置](06-protected-paint.png)。填写后清空单边描边、增删阴影，在网格中展开并添加 [720 px、2 列断点](07-breakpoint.png)，再移除。
- 导出设计系统校验 8 个变量和 5 个样式。无效文件收到格式提示，重导有效文件后加载[基础体系](08-imported.png)，结果为 48 个变量、13 个样式。拖到[右下角](09-clamp.png)确认窗口在视口内，Esc 关闭，从主工具栏重开。

在项目根启动 `npm run dev -- --port 5343 --strictPort`，另开终端执行以下命令。共用[浏览器启动脚本](../prototype/verify.mjs)与[本组操作脚本](exercise.mjs)。仅验收合成文档与本地文件，未连接外部库或调用系统吸管。

```sh
FORMA_ICON_AUDIT="$PWD/output/ui-delivery/trace" node docs/evidence/2026-12-19/interface-delivery/prototype/verify.mjs design-system
```

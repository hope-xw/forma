# 八类原生控件从编辑到交付

最近更新 2026-12-19 · 已实施并验收 · 关联源码 `src/editor/ControlInspector.tsx`、`src/editor/control-inspector.css`、`src/compiler/runtime.ts`、`src/runtime/FormaRuntime.tsx`

本轮开发构建在 macOS 27.3、Chrome 159.0.8154.110 无头模式下运行。深色编辑器 1440 × 870，属性栏 256 px，设备像素比 1。[本地练习稿生成器](fixture.mjs)使用项目自有移动库中的八个真实组件，每项选一个变体，放入 390 × 640 画板，共 26 个图层。全程未配置网关。

从图层树选取实例，实际编辑、撤销、重做和预览。再下载原生 .forma 文件，在新的浏览器上下文重新导入，逐个回读八类控件。最后从重开文件的界面导出 React ZIP，解压、构建，打开生成页并重复交互。[63 组断言](checks.json)均通过。导出工程中的设计文件逐层比对，26 个图层的文字与样式均保持原值。控件初始状态仅在预览和交付运行时应用，编辑过程中保留设计稿原有静态外观。

| 控件 | 实际检查 |
| --- | --- |
| [按钮](button.png) | 超过 200 字符[提示超出数量](invalid-label.png)，改为「提交变更」后禁用，撤销和重做。预览及生成页以此名称禁用按钮，保留可见文字「继续」。 |
| [开关](toggle.png)和[复选框](checkbox.png) | 分别取消默认开启和选中状态。[混选](mixed.png)时显示半选，批改后撤销恢复各自初始值。 |
| [文本框](textfield.png) | 初始文本「城市漫步」，新草稿按 Esc 恢复。清空已填变体不将旧内容转作占位文字，另有单测覆盖。 |
| [滑块](slider.png) | 步长 0 [就地报错](invalid-step.png)，保留输入。将上限改为 80，初始值 40，步长 5。预览和生成页按右键到 45。 |
| [步进器](stepper.png) | 范围 1–9，初始值 3，步长 2。预览和生成页点击增加到 5。 |
| [分段选择](segmented.png) | [重名提示](invalid-option.png)，改名、排序，默认项随移动保留。新增「收藏」，移除另一项再撤销。[重开后](reopened.png)核对默认「统计」和第四项「收藏」。预览和生成页均可点击切换。 |
| [进度条](progress.png) | 当前值 45，上限 60。锁定后名称和数值不可编辑。预览和生成页呈现 75%。 |

| 编辑器预览 | 导出 React 页面 |
| --- | --- |
| ![预览](preview.png) | ![导出](export.png) |

## 复验

在仓库根目录启动 5341 端口的 Vite 开发服务，另留出 5348 端口供脚本启动导出工程的本地预览。复验脚本只访问本机，临时设计文件、ZIP、解压工程和构建日志保存在 `output/interface-delivery/controls/`。

```sh
node node_modules/.bin/vite --host 127.0.0.1 --port 5341 --strictPort
FORMA_ICON_AUDIT="$PWD/output/ui-delivery/trace" node --import tsx docs/evidence/2026-12-19/interface-delivery/controls/run.mjs
node_modules/.bin/tsx --test tests/control-inspector.test.ts
```

本次导出使用工作区已安装的依赖，在独立解压目录执行 `npm run build`。未在全新机器安装依赖。仅抽查上述八个移动库变体，未覆盖所有主题、居中与换行组合、其他组件库或实体移动设备。

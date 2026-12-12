# React 工程与改版更新

最近更新日期 2026-12-12 · 状态 **已实施并验收**

**2026-12-12**　简单渐变替换、行高单位、跨页规则合并和外部交付结果按本版协议验收。[操作、限制与验收](DELIVERY-RELIABILITY.md)

关联源码 [工程生成器](../../src/compiler/runtime.ts)、[独立组件](../../src/compiler/component-project.ts)、[ZIP 与入口](../../src/infrastructure/export-project.ts)、[版本清单和冲突判断](../../src/infrastructure/project-revision.ts)。

整文件导出的 `DesignPage` 接受 `screen?: string`。业务路由可以将自己的地址映射到稳定的画板 ID，例如 `#/orders/42` 映射到 `Detail`。没有传值时沿用原画板目录和 `#screen=` 深链接。业务入口由开发维护，更新现有工程后保留。打开内层原型弹窗时焦点进入该弹窗，Tab 留在当前层；Esc 或关闭动作返回本层触发按钮。

1. 顶栏导出当前画板与原型依赖。文件菜单可以导出整份文件，按页加载。源码 ZIP 含设计文档、资源、CSS/TS Token、运行时及 `forma-project.json`。在工程目录运行 `npm install`、`npm run build` 或 `npm run dev`。
2. 开发在 `src/business.ts` 实现 `onDesignAction(id, value)`，也可自行维护入口、配置和其他文件。使用过的库组件按稳定的库与组件 ID 生成到 `src/components/`。生成页把各实例的实际覆盖交给对应组件。业务页可单独 import 默认组件，传入唯一 `instanceId`、`variant`、按模板键指定的 `text`、按公开名称映射的 `values` 和可选回调。生成的变体组件也接受类型化的 `variantProperties`，例如按 State 和尺寸选择完整组合。嵌套替换字段接收 React 子组件。根控件回调使用实例 ID。
3. 设计改版后，从文件菜单选「更新已有 React 工程…」，选择开发已修改的源码 ZIP。可包含一个外层目录，排除依赖目录、构建输出和 Git 仓库。输入上限 512 MiB，展开总量上限 1 GiB。超过 128 个节点的页面使用单独的 `*.nodes.json`，经页面模块按需装载。工程内的 `design.forma.json` 与原生另存共用同一格式。成功后另存 `forma-react-updated.zip`。
4. 清单协议为 `forma/react-project/1`，记录原文件 ID、页、导出范围、根画板 ID 和生成文件 SHA-256。同时改了同一生成文件时阻止输出并列出冲突路径；仍需要而被删除的生成文件会提示恢复。仅开发侧改动且设计侧内容相同的生成文件保留现状。设计删除、开发未改的生成文件随更新移除。业务代码、入口、配置与新增文件由开发保留。
5. 当前版本以前没有清单的工程需先重新导出，再把手写业务接入新工程。选择其他设计文件的 ZIP、缺少原选区或非法 ZIP 时，编辑器提示原因。

验收使用 `designer-delivery` 浏览器场景和同名独立工程用例。实际操作包括接入邮箱和提交回调、改卡片跨度、检查冲突、合并、重新安装构建，并从独立工程输入和提交。非法邮箱在浏览器内被拦截；合法邮箱由本机测试 API 返回 422，修正后回传 201，界面显示成功。实际更新保留开发者的 `src/business.ts` 和 `src/feedback-client.ts`。[可运行的二次导出工程](../evidence/2026-11-20/v0.4.0/feedback-react.zip)。

## 从 React 工程回写设计稿

在原设计文件打开「文件菜单 → 从 React 工程回写设计稿…」。选择完整源码 ZIP，保留导出时的清单及附稿。选区工程和整文件工程共用入口。工程保留根目录或单层外目录均可。输入仍使用 512 MiB 压缩、1 GiB 展开的限制。

- 小页面读取生成 TSX 中的静态 JSON 节点数组，大页面读取对应的 `*.nodes.json`。按稳定 ID 对比文字、控件、矢量、支持的 CSS 属性、变量绑定、同父图层顺序以及 `gridBreakpoint.rules`。实例文字和外观修改登记为覆盖，组件结构保护照常生效。
- `program.rules` / `multiRules` 记录原型动作。`design-system.json` 和 `src/tokens.css` 记录变量模式值。静态局部样式支持精确的 `data-design-id` 或 `data-component` 属性选择器，可从入口导入 CSS、链接本地样式表或在 `index.html` 写入样式。节点已有内联样式时遵守其优先级。普通 CSS 媒体规则支持跟随视口画板上的单一 `max-width` 像素条件及可映射的原生断点属性。
- 打开审阅时显示文件、图层、字段及新值。原稿和工程同时修改同一字段时阻止整批应用，已锁定图层和实例内部的受保护编辑同样要处理。超出映射范围的代码列入审阅，设计师可以明确选择仅应用已识别改动。
- `.forma` 快照摘要和文档 ID 必须匹配；页面生成基线无法重建时提示对应模块。编辑器只解析源码数据。原稿、标签页或预览状态在审阅后变化时须重新选取 ZIP。应用一次进入撤销历史，同一工程重复回写产生零项改动。

已验的工程修改及两份整稿的回转文件见[本次验收](../evidence/2026-11-30/react-writeback/REPORT.md)。手写 JSX 组件、业务事件函数、任意选择器、新建或跨父重挂的图层仍需人工处理。独立 HTML 转稿通过现有的 Agent 草稿入口，生成新的可编辑画板。

### 原生尺寸逐像素复核

在 Chrome 以 1 倍设备像素比打开回写保存的原稿，逐板对照 100% 画布、预览与独立运行的开发工程。坐标以画板左上角为原点，按 RGB 三通道的最大绝对差统计。保留非零差的像素数、最大通道差和通道差大于 16 的像素数。单点也应保留两侧截图与坐标，重叠图层需逐层隐藏核实来源。

先用 `scripts/check-project-writeback.mjs` 从文件菜单生成往返产物，再运行 `FORMA_WRITEBACK_DIR=output/playwright/project-writeback FORMA_PIXEL_LIMIT=0 node scripts/check-render-parity.mjs`。指定 `FORMA_URL` 可选择待测编辑器，指定 `FORMA_VISUAL_DIR` 会在超差时保存画布、预览和开发工程截图。

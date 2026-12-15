# 07 开发检查、源码与工程交付

最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [编辑器](../../../src/editor/App.tsx)、[生成器](../../../src/compiler/runtime.ts)、[工程 ZIP](../../../src/infrastructure/export-project.ts) · [返回总索引](README.md)

[本组状态](INDEX-07.md) · [验收方式与证据](../../evidence/2026-12-14/ui-audit/REPORT.md)

参考 [Figma 检查选区](https://help.figma.com/hc/en-us/articles/22012921621015-Guide-to-inspecting) 的查看尺寸、代码和标注。Forma 另有[React 更新及回写](../REACT-PROJECT-UPDATES.md)。检查时分开记录界面下载、解压后的内容、独立构建及浏览器行为。设计副本保留编辑数据，工程 ZIP 承载改版基线，单份源码不能代替完整工程。

<a id="m-07-01"></a>

## 07.01 代码预览与源码下载

选画板 → 顶栏「代码」→ [React 代码窗口](../../../src/editor/CodeAndUpdateModals.tsx)。

| 需求编号 | 操作与可见结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 07.01-R01 | 选 iPhone 16 画板，打开代码看到 export，点「下载源码文件」产生下载，Esc 关闭后焦点回到代码按钮 | 通过 | `panel-dialogs` |
| 07.01-R02 | 用左右键、Home 和 End 在 DesignPage.tsx、tokens.css 和 StaticComponent.tsx 之间移动，内容及下载文件名跟随当前标签 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-01-r02) |
| 07.01-R03 | 复制当前页应有成功反馈。拒绝剪贴板权限后提示改用下载，当前页仍可读 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-01-r03) |

<a id="m-07-02"></a>

## 07.02 设计文件与 React 工程导出

[顶栏与文件菜单](../../../src/editor/App.tsx) → [选区或整文件工程](../../../src/infrastructure/export-project.ts)。图层切图及批量导出分别见 04.21 和 03.10。

| 需求编号 | 操作与可见结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 07.02-R01 | 在 Aura 改断点颜色后点「设计文件」取得副本，原稿可继续打开预览 | 通过 | `aura` |
| 07.02-R02 | 从跨页原型退出预览，顶栏导出 React 项目，再从文件菜单导出整个文件，分别取得选区与整稿 ZIP | 通过 | `cross-page` |
| 07.02-R03 | 解开整稿核对 design.forma.json、forma-project.json、样式、变量、运行时和独立资源。超过 128 节点的页面检查按需加载的 nodes.json | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-02-r03) |
| 07.02-R04 | 独立安装运行整稿，目录能看到空页，点 Detail 后刷新仍在详情，跨页与嵌套浮层可用 | 通过 | `test:exports file` · [路由](../../../src/runtime/FileRouter.tsx) |
| 07.02-R05 | 在发布库使用方导出组件，源文件包含 src/components/。实际改业务入口调用生成组件，再升级属性名称并更新工程，入口不被改写 | 通过 | `library-publish` |
| 07.02-R06 | 外部 MCP 与 A2A 请求同一画板，完整结果的文件集合相同。关闭 includeComponents 时返回片段和所需运行时列表，不含 package.json | 通过 | `mcp-agent-runtime` |
| 07.02-R07 | 外部来源完整代码独立运行，核对选区主题、字体和素材。外部结果无回写基线，需改版时另取界面工程 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-02-r07) |

<a id="m-07-03"></a>

## 07.03 已有业务工程更新与冲突

设计 → 代码。从「文件菜单 → 更新已有 React 工程…」选旧工程 ZIP。[冲突判断](../../../src/infrastructure/project-revision.ts)按生成文件处理，[审阅窗口](../../../src/editor/CodeAndUpdateModals.tsx)按文件选择。

| 需求编号 | 操作与可见结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 07.03-R01 | 同时改设计卡片跨度和 src/Page1.tsx，上传后明确列出冲突路径，关闭可换包 | 通过 | `designer-delivery` |
| 07.03-R02 | 仅改设计和业务代码时直接取得新版 ZIP，核对 business.ts、feedback-client.ts 及新增 handwritten.txt 未变 | 通过 | `designer-delivery` |
| 07.03-R03 | 手写路由入口后将 Go 改宽至 148 px，更新源码包，src/main.tsx 保留 | 通过 | `cross-page` |
| 07.03-R04 | 制造两个生成文件冲突，未选完前禁用合并。分别保留本地和采用新版，验证下载内容。再试两个批量选择 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-03-r04) |
| 07.03-R05 | 对缺清单、其他原稿、已删选区、破损 ZIP 验证报错，另验单层外目录、512 MiB 压缩与 1 GiB 展开上限 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-03-r05) |
| 07.03-R06 | 已删但设计仍需的生成文件有恢复提示。设计已删且开发未改的文件随更新移除。仅开发改动的生成文件保留 | 未满足 | [UI-30 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-03-r06) |

<a id="m-07-04"></a>

## 07.04 开发检查模式（Dev Mode）

画布 ⇧D 或底部「切换开发模式」→ [检查面板](../../../src/editor/DevModePanel.tsx)。仅允许明确提交交付状态和开发标注，详见[写入限制](../DELIVERY-RELIABILITY.md)。

| 需求编号 | 操作与可见结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 07.04-R01 | 选矩形进入检查，方向键、退格、Delete、Ctrl+Z/D 后选区、矩形数量、位置和图层行保持。退出右移 1 px 并撤销 | 通过 | `dev-readonly` |
| 07.04-R02 | 分区设 Ready for dev，添加并保存「检查分区间距」标注，可看到正文 | 通过 | `figma-new-panels` |
| 07.04-R03 | 选画板后切到 Tailwind 和 React TSX，再点 rem 并退出，入口均可操作 | 通过 | `figma-new-panels` |
| 07.04-R04 | 已标记内容在空选区列表中可定位，切 Completed、未标记后列表更新。验证标注分类、关联属性、删除和撤销 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-04-r04) |
| 07.04-R05 | 悬停对照红线、CSS 盒模型与画布尺寸，切 px/rem 核对值。选中绑定变量的图层，检查 Web、React、iOS、Android 语法和复制结果 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-04-r05) |
| 07.04-R06 | 含尖括号的正文复制为 TSX 后可编译，数值变量作长度时保留单位，React 用真实键名 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-04-r06) |
| 07.04-R07 | 检查模式下切页、拖入资源、右键操作，核对原稿未改变。行内改字、裁切或助手写稿期间禁止直接切入检查 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-04-r07) |
| 07.04-R08 | 从检查栏打开完整 React 代码和导出工程，比较设计模式同一选区的范围和文件内容 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-04-r08) |
| 07.04-R09 | 空稿 ⇧D 进入开发检查，不应引导新增画板。当前仍可点击「移动端画板」，点击后才被拒，设计保持 0 层。 | 未满足 | [UI-08 · 图 17](../../evidence/2026-12-14/ui-audit/17-dev-empty.png) |

<a id="m-07-05"></a>

## 07.05 React 工程回写设计稿

代码 → 原稿。在原设计的文件菜单选「从 React 工程回写设计稿…」→ [审阅改动](../../../src/editor/ProjectWritebackDialog.tsx) → [按字段合并](../../../src/infrastructure/project-writeback.ts)。限 Forma 原工程，可映射的数据范围见[回写规格](../REACT-PROJECT-UPDATES.md#从-react-工程回写设计稿)。

| 需求编号 | 操作与可见结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 07.05-R01 | 修改嵌套徽标文字，审阅未映射代码，应用一项实例覆盖。再次上传同包为 0 项，保存重开后核对来源与变量。 | 通过 | [本轮实测](../../evidence/2026-12-14/ui-audit/mixed.json) · [0.27.0 订单样本](../../evidence/2026-12-12/delivery-reliability/REPORT.md) |
| 07.05-R02 | 将简单渐变改红，旧渐变清除。16 px 字号的行高 1.5 转固定 24 px 并提示，显式 22 px 不变 | 通过 | [本轮实测](../../evidence/2026-12-14/ui-audit/roundtrip.json) · [0.27.0 双稿往返](../../evidence/2026-12-12/delivery-reliability/REPORT.md) |
| 07.05-R03 | 只改跳转目标，保留三个流程起点和纵向滚动。冲突阻止提交，应用可撤销，重开及再次回写不重复更改 | 通过 | [本轮实测](../../evidence/2026-12-14/ui-audit/flow.json) · [0.27.0 复合交互](../../evidence/2026-12-12/delivery-reliability/REPORT.md) |
| 07.05-R04 | 同稿同时改同一字段，检查原稿与工程冲突明细，未消除前整批禁用。锁定层及实例内部结构不可强改 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-05-r04) |
| 07.05-R05 | 混入未映射的代码，审阅列明警告，可显式选「仅应用已识别改动」。换稿、换标签、改变修订后要求重新选包 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-05-r05) |
| 07.05-R06 | 分别在 TSX 小页和 nodes.json 大页改同父层序、控件、矢量、断点、变量和文本。保存重开后逐板与独立工程核对 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-05-r06) |
| 07.05-R07 | 上传错稿或快照摘要不匹配的包应拒绝写入，手写业务函数不执行。无变化时显示一致且不可应用 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-05-r07) |

<a id="m-07-06"></a>

## 07.06 独立工程中的业务接入与复交付

从 07.02 或 07.03 下载工程，在隔离目录安装、构建、运行。[业务组件](../../../src/compiler/component-project.ts)和[路由样本](../../../scripts/verify-exports.mjs)需单独验收，测试 API 只验证本地交互。

| 需求编号 | 操作与可见结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 07.06-R01 | 更新后的独立工程中 Go 宽 148 px，订单 42 深链刷新仍可逐层关闭浮层和恢复焦点，浏览器后退回原页 | 通过 | `test:exports route-upgrade` |
| 07.06-R02 | 独立表单拦截非法邮箱且零提交，模拟请求失败后可重试成功，保留输入和提交回调，渐变响应 CSS 变量 | 通过 | `test:exports designer-delivery` |
| 07.06-R03 | 业务页面导入同组件两份，使用不同 instanceId、变体组合、文字与嵌套替换，点击后按正确实例回调 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-06-r03) |
| 07.06-R04 | 两份原生稿共 20 画板、1,828 层。画布到预览、预览到独立工程最大几何差 0 CSS px。画布与工程最大通道差 16。 | 通过 | [本轮实测](../../evidence/2026-12-14/ui-audit/parity.jsonl) · [0.27.0 原生尺寸核验](../../evidence/2026-12-12/delivery-reliability/REPORT.md) |

<a id="m-07-07"></a>

## 07.07 Code Connect 代码同步与检视

资源 → [组件库管理](../../../src/editor/LibraryManagerModal.tsx) → 本文件与自定义 → [Code Connect](../../../src/editor/CodeConnectModal.tsx)。同步映射后在[开发检查](../../../src/editor/DevModePanel.tsx)看实例。此处按静态扫描及映射文件验收，不推断真实业务包已在项目中替换。

| 需求编号 | 操作与可见结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 07.07-R01 | 打开同步对话框并取消，冷启动不请求助手服务。指定 Acme UI 本地仓库，扫描列表至少有 Badge、ActionCard，安装后可供重构选择 | 通过 | `agent-wave-ab` |
| 07.07-R02 | 在重构结果中选择受保护的库实例，进入开发检查能看到 Code Connect 源码映射及组件名 | 通过 | `agent-wave-ab` |
| 07.07-R03 | 浏览器选取 TSX、JSX、TS、CSS 和 JSON，过滤 .git 与 node_modules。核对最多 300 个、每个 512 KiB、总共 12 MiB 的限制和告警 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-07-r03) |
| 07.07-R04 | 填入包导入前缀，选择已有库增量同步，保持原库 ID 与修订序列，核对 Props 映射、复制导入语句和调用示例 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/07.md#07-07-r04) |
| 07.07-R05 | 整稿工程含 src/code-connect.json，至少命中 Acme 包路径或组件名，独立浏览器能从列表到详情再返回 | 通过 | `test:exports agent-wave-ab` |

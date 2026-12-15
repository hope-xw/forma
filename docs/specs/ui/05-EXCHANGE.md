# 05 设计系统复用、迁移与代码

最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [编辑器](../../../src/editor/) · [返回总索引](README.md)

[本组状态](INDEX-05.md) · [验收方式与证据](../../evidence/2026-12-14/ui-audit/REPORT.md)

验收方式　对照 Figma 的资源应用、变量检查与 Code Syntax。下列本地格式、代码绑定及只应用色值按 Forma 规则判定。变量、样式定义见[基础分册](05-SYSTEM.md)。

<a id="m-05-05"></a>

## 05.05 语义色引用与代码传递

选对象后打开「资源 → 规范」，在「绑定变量」和「仅应用色值」之间选择。两种方式的界面结果归 [02.09](02-ASSETS.md)，此处核对引用和代码。　[AssetsPanel.tsx](../../../src/editor/AssetsPanel.tsx) · [mobile-foundations.ts](../../../src/design-system/mobile-foundations.ts) · [dev-inspect.ts](../../../src/compiler/dev-inspect.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 05.05-R01 | 1180×610 下语义颜色应用开关无横向溢出。对已有 1 个内距变量的样本应用 accent，下载 .forma 后变量共 2 个，fill 绑定目标能追溯至对应集合。 | 通过 | `token-apply` |
| 05.05-R02 | 解除语义色引用再撤销，重开后从开发检查复制 React TSX 片段，核对文本转义且能独立转译。 | 通过 | `token-apply` |
| 05.05-R03 | ⇧D 复制 CSS，含语义色和左内距变量。把无单位的 --indent 从 32 改为 24，实际左内距按像素变化。 | 通过 | `token-apply` |

<a id="m-05-06"></a>

## 05.06 添加基础体系与迁移旧颜色

变量窗口左下操作区。旧颜色迁移只在文档存在旧 tokens 时出现。　[DesignSystemDialog.tsx](../../../src/editor/DesignSystemDialog.tsx) · [tokens.ts](../../../src/design-system/tokens.ts) · [design-system-actions.ts](../../../src/domain/design-system-actions.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 05.06-R01 | 添加 Forma 基础体系，出现 Primitives、Semantic、Layout 及各自模式。重复添加不覆盖已有同 ID 的修改，未绑定对象保持原色。 | 通过 | `ui-systems` |
| 05.06-R02 | 打开有旧颜色引用的稿件，点击迁移旧颜色变量，检查变量和图层引用同步转移，重开和撤销后外观均可复原。 | 通过 | `ui-systems` |

<a id="m-05-07"></a>

## 05.07 设计系统 JSON 交换

变量窗口顶栏导出、导入。文件名 forma-design-system.json，格式 forma/design-system、版本 1。　[DesignSystemDialog.tsx](../../../src/editor/DesignSystemDialog.tsx) · [design-system.ts](../../../src/domain/design-system.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 05.07-R01 | 导出“验收品牌集合”后新建空白文件，再导入该文件。打开“品牌主色”仍显示“主按钮使用”。 | 通过 | `panel-dialogs` |
| 05.07-R02 | 两份文件有同 ID 不同值时合并，检查集合、样式、别名引用正确重映射，原稿既有图层不变。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-07-r02) |
| 05.07-R03 | 分别导入超 10,000,000 字节、未知版本、错误结构文件。拒绝时保留原数据，能清除提示并连续选择同名测试文件。 | 通过 | `ui-systems` |
| 05.07-R04 | 导入失败应说明修复办法。错误结构显示校验数组，超限只报无法读取，缺失引用和类型错误提示相同。 | 未满足 | [UI-12 · 实拍](../../evidence/2026-12-14/ui-audit/systems/03-schema.png) |

<a id="m-05-08"></a>

## 05.08 变量代码名与多平台语法

变量详情「代码名称」「多平台 Code Syntax」，在开发检查中读取。旧 05.01 未单列该入口。不同平台字段是交接信息，交付目标仍为 React + TypeScript。　[DesignSystemDialog.tsx](../../../src/editor/DesignSystemDialog.tsx) · [dev-inspect.ts](../../../src/compiler/dev-inspect.ts) · [design-tokens.ts](../../../src/compiler/design-tokens.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 05.08-R01 | 分别编辑 Web (CSS)、React、iOS 和 Android 四个字段。Enter 或失焦提交，Esc 取消，清空单个平台后其余不变。保存重开对照开发检查显示。 | 通过 | `ui-systems` |
| 05.08-R02 | 设置唯一合法的 --brand-primary 代码名，导出工程核对 tokens.css、tokens.ts 与 design-system.json。重复或无效代码名应回退为无冲突的 --forma- 名称。 | 通过 | `ui-systems` |
| 05.08-R03 | 修改包含跨集合别名与子树模式覆盖的工程 CSS 变量，对照独立页面。字符串、布尔等导出时已求值的属性应另做重新导出验证。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-08-r03) |

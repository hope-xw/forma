# 05 变量、模式与本地样式

最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [编辑器](../../../src/editor/) · [返回总索引](README.md)

[本组状态](INDEX-05.md) · [验收方式与证据](../../evidence/2026-12-14/ui-audit/REPORT.md)

验收方式　先按 Figma 的[集合与模式](https://help.figma.com/hc/en-us/articles/14506821864087-Overview-of-variables-collections-and-modes)、[模式覆盖](https://help.figma.com/hc/en-us/articles/15343816063383-Modes-for-variables)与可复用样式区分三项任务。变量代表单值或引用，样式可包含多项属性。代码语法、旧稿迁移和交换见[复用与交付](05-EXCHANGE.md)。

<a id="m-05-01"></a>

## 05.01 变量集合、模式表和变量详情

左栏「变量」（收起左栏或紧凑布局时在顶栏「变量与样式」）或空选区「管理变量与样式」。　[DesignSystemDialog.tsx](../../../src/editor/DesignSystemDialog.tsx) · [design-system-schema.ts](../../../src/domain/design-system-schema.ts) · [design-system.ts](../../../src/domain/design-system.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 05.01-R01 | 新建集合，添加第二个模式，创建并命名“品牌主色”，填说明“主按钮使用”。关闭详情再打开，说明仍在。 | 通过 | `panel-dialogs` |
| 05.01-R02 | 窗口为非模态。保持打开并聚焦画布，按 F 出现画板预设。 | 通过 | `panel-parity` |
| 05.01-R03 | 拖动标题栏，在短窗口查看长表格。窗口保持在可视范围，Tab 可到尾行，焦点在弹层时 Esc 关闭。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-01-r03) |
| 05.01-R04 | 依次建立颜色、数值、字符串、布尔变量，各切两种模式写值，改名后查找。切换集合再返回，列和值对应且跨组独立。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-01-r04) |
| 05.01-R05 | 添加、改名和删除模式，检查新增模式值复制。当前默认模式禁删，设另一模式为默认后再检查旧默认列删除与撤销。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-01-r05) |
| 05.01-R06 | 删除有引用的集合或变量应保留原数据并显示原因。解除引用后再删，撤销恢复全部值。 | 未满足 | [UI-29 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-01-r06) |

<a id="m-05-02"></a>

## 05.02 绑定与主题模式

从字段旁变量按钮绑定。空选区用「文件模式」，框架或图层用「变量模式」，仅多模式集合出现。　[TokenBinding.tsx](../../../src/editor/TokenBinding.tsx) · [GradientEditor.tsx](../../../src/editor/GradientEditor.tsx) · [Inspector.tsx](../../../src/editor/Inspector.tsx) · [design-system.ts](../../../src/domain/design-system.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 05.02-R01 | 导入组件库并插入实例，Theme 从 Light 改为 Dark，样本实例由 #0066FF 变 #FF7733，刷新保留。 | 通过 | `library-tokens` |
| 05.02-R02 | 渐变首色标绑定 bgSurface，切父级 Theme 暗、亮、暗，子层颜色随模式改变并回到首个暗色值。 | 通过 | `designer-delivery` |
| 05.02-R03 | 选择文件默认模式，子画板单独覆盖颜色而密度继承。切父级密度后子树间距更新，颜色不变。改回继承后跟随父级。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-02-r03) |
| 05.02-R04 | 多选各自绑定不同变量的对象，Mixed 不主动写值。解除后保留各层当前外观，单步撤销恢复引用。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-02-r04) |
| 05.02-R05 | 分别绑定文字内容、可见性、行距、独立内边距与单角。改变量后检查画布、刷新及预览，重新导出比较样本。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-02-r05) |
| 05.02-R06 | 改渐变色标透明度仍引用原颜色变量，手写替代色后只解除该色标的颜色引用。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-02-r06) |
| 05.02-R07 | 给 gap、rowGap 各绑不同变量。初始值相同仍分别输出 CSS 变量，切换模式后验证两轴能分开变化。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-02-r07) |
| 05.02-R08 | 导入填充路径为空、描边可见的图标，改描边变量后对照画布、保存重开、预览和工程。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-02-r08) |

<a id="m-05-03"></a>

## 05.03 本地样式与应用

变量窗口的「样式」页或右侧字段标题。现有五项为颜色、描边、文字、效果、网格，按[当前 schema](../../../src/domain/design-system-schema.ts)计。　[DesignSystemDialog.tsx](../../../src/editor/DesignSystemDialog.tsx) · [TokenBinding.tsx](../../../src/editor/TokenBinding.tsx) · [design-system-actions.ts](../../../src/domain/design-system-actions.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 05.03-R01 | 以选区创建 Layout/Feedback 网格样式，当前画板有对应样式绑定。 | 通过 | `designer-delivery` |
| 05.03-R02 | 新建颜色样式，底层线性渐变首色 112244，叠加 BB448080 并应用。选区实际背景含两种颜色，重开后保持。 | 通过 | `panel-gestures` |
| 05.03-R03 | 新建效果样式，添加再删除阴影，条目数量相应减少。锁定对象后颜色样式及解除入口禁用。 | 通过 | `panel-gestures` |
| 05.03-R04 | 单独新建描边样式，编辑显隐、颜色、宽度、独立边并应用到第二个对象，更新源后核对两处笔触。 | 通过 | `ui-systems` |
| 05.03-R05 | 用文字样式绑定字号等变量，验证源更新传播、局部覆盖和解除引用保留当前外观。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-03-r05) |
| 05.03-R06 | 按斜杠分组查找样式，用“从选区更新样式”替换定义，引用中禁止删除。解除后可删除且撤销恢复。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-03-r06) |
| 05.03-R07 | 统一描边 4 px，只把上边改成 7。右栏应读出上右下左 7、4、4、4，实际为 7、0、0、0。 | 未满足 | [UI-11 · 实拍](../../evidence/2026-12-14/ui-audit/systems/02b-inspector.png) |
| 05.03-R08 | 混合模式应提供合法枚举。样式编辑器给出数字框，输入 1 后弹出内部标识与英文错误，样式未损坏。 | 未满足 | [UI-11 · 实拍](../../evidence/2026-12-14/ui-audit/systems/02c-blend.png) |
| 05.03-R09 | 导入含已归档源样式的 Figma 文件。空选区可展开归档，管理器有来源标记，新图层候选隐藏归档项，原图层仍保留引用与外观。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/05.md#05-03-r09) |

<a id="m-05-04"></a>

## 05.04 别名与适用属性

变量表每个模式值可「引用变量」，变量详情勾选作用域，字段旁变量列表按类型、范围及名称过滤。　[DesignSystemDialog.tsx](../../../src/editor/DesignSystemDialog.tsx) · [TokenBinding.tsx](../../../src/editor/TokenBinding.tsx) · [design-system.ts](../../../src/domain/design-system.ts)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 05.04-R01 | 在两个集合间建立同类型别名，单独切换被引用集合的模式，引用方跟随变化。解除别名后核对本地直接值。 | 通过 | `ui-systems` |
| 05.04-R02 | 尝试循环引用、类型不符及不存在的变量，不能写入损坏集合。撤销上一次有效编辑后仍可继续修改。 | 通过 | `ui-systems` |
| 05.04-R03 | 限制颜色变量仅用于填充，从描边搜索不到，从填充能找到。重置作用域后可用于描边，不进入宽度字段。 | 通过 | `ui-systems` |

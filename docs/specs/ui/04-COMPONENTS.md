# 04 组件、实例与属性保护

最近更新日期 2026-12-21 · 状态 草案 · 关联源码 [编辑器](../../../src/editor/) · [返回总索引](README.md)

[本组状态](INDEX-04.md) · [验收方式与证据](../../evidence/2026-12-14/ui-audit/REPORT.md)

验收方式　参考 Figma 的[变体](https://help.figma.com/hc/en-us/articles/360056440594-Create-and-use-variants)与[组件属性](https://help.figma.com/hc/en-us/articles/5579474826519-Explore-component-properties)。从主件创建、实例复用和操作保护分开判断，跨文件发布流程归 02。

<a id="m-04-17"></a>

## 04.17 主组件、变体与画布组件集

选画布对象后 ⌥⌘K 创建组件，主件右栏有「组件变体」，多选可「组合为变体集」。　[MasterVariants.tsx](../../../src/editor/MasterVariants.tsx) · [ComponentProperties.tsx](../../../src/editor/ComponentProperties.tsx) · [Inspector.tsx](../../../src/editor/Inspector.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.17-R01 | 由徽标创建组件，公开文案，建立 State 和 Size，后者更名为“尺寸”。插入实例后选择 Busy、宽版，保留“待发送”覆盖。 | 通过 | `variant-authoring` |
| 04.17-R02 | 选“保留原主件，创建变体集”，原实例仍关联原主件。组合得到 Tone 轴，选 Warning 仍可见“注意”文案。 | 通过 | `variant-authoring` |
| 04.17-R03 | 两个对象组合为 Status，根部标题不重叠。撤销消除组件集，重做恢复，再添 Size 轴，成员分两轴排列。 | 通过 | `canvas-component-set` |
| 04.17-R04 | 拖入独立主件，撤销、重做及重开后共有 4 个成员，新实例能选 Error。原消费文件更新后原实例宽度由 80 变 96。 | 通过 | `canvas-component-set` |
| 04.17-R05 | 从已发布主件执行移出变体集，再使用定位主件检查新旧实例关系与覆盖，撤销恢复原轴值。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-17-r05) |

<a id="m-04-18"></a>

## 04.18 公开属性、实例覆盖与嵌套替换

在主组件的「公开组件属性」选择目标，实例根层修改，结构变更需显式分离。　[ComponentProperties.tsx](../../../src/editor/ComponentProperties.tsx) · [InstanceInspector.tsx](../../../src/editor/InstanceInspector.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.18-R01 | 覆盖标题为“设计师覆盖”并隐藏图标，替换实例组件、撤销、重做和刷新后，文字与显隐仍保留，预览一致。 | 通过 | `component-properties` |
| 04.18-R02 | 多选两个实例，聚焦混合标题不改变原文，输入共享标题后两者同步。显示两图标后分别撤销，恢复各自的覆盖。 | 通过 | `component-properties` |
| 04.18-R03 | 替换嵌套标识，重开后仍为备用标识。修改内层主件，预览联动。将标题和标识向外公开，在页头直接改为团队概览并换标识。 | 通过 | `nested-instances` |
| 04.18-R04 | 将两个开关的 Value、Appearance 保持不同，仅把共同 State 改为 Disabled。其他轴未被覆盖，单步可撤销，重开保留差异。 | 通过 | `mixed-instances` |
| 04.18-R05 | 重置覆盖回到主件值，分离前禁止删除内部结构，分离后删除子层，再分别撤销恢复实例关系。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-18-r05) |
| 04.18-R06 | 在大候选列表按名称搜索插槽变体并选中，取消选择后恢复主件默认。未提供兼容插槽时不显示可交换选项。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-18-r06) |
| 04.18-R07 | 分别用 40 和 41 项测试整实例替换与公开插槽，超过 40 项进入搜索，每次最多列 60 项。确认来源辅助变体不会混进普通候选。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-18-r07) |

<a id="m-04-19"></a>

## 04.19 更多属性

右栏底部展开「更多属性」，可调整父容器、可见性绑定和删除。锁定与显隐也可从右栏顶部控制。　[Inspector.tsx](../../../src/editor/Inspector.tsx) · [TokenBinding.tsx](../../../src/editor/TokenBinding.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.19-R01 | 选中 iPhone 16 画板删除，画布不再显示，撤销后恢复。 | 通过 | `panel-dialogs` |
| 04.19-R02 | 锁定后检查颜色样式选择、解除样式、独立圆角和跟随视口宽度都不可修改。 | 通过 | `panel-gestures` |
| 04.19-R03 | 变更父容器到页面根层，再移入可编辑容器。候选不得包含当前层的子孙、锁定层及受保护实例内部。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-19-r03) |
| 04.19-R04 | 普通根画板删除操作可用，不应提示分离实例。实测悬停仍提示「组件内部图层需先分离实例」。 | 未满足 | [UI-10 · 图 23](../../evidence/2026-12-14/ui-audit/23-tooltip.png) |
| 04.19-R05 | 点击切换图层可见性，再从可见性字段绑定布尔变量。更换模式、解除绑定和撤销时核对实际显隐。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-19-r05) |

<a id="m-04-26"></a>

## 04.26 右栏弹层、滚动与焦点

填充颜色、宽度绑定、文字样式、文字详情及组件插槽采用锚定弹层。　[useAnchoredPopover.ts](../../../src/editor/useAnchoredPopover.ts) · [Inspector.tsx](../../../src/editor/Inspector.tsx) · [ColorField.tsx](../../../src/editor/ColorField.tsx) · [TokenBinding.tsx](../../../src/editor/TokenBinding.tsx) · [ComponentProperties.tsx](../../../src/editor/ComponentProperties.tsx) · [ToastHost.tsx](../../../src/editor/ToastHost.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.26-R01 | 长属性栏滚动后，标题与栏顶位置相差小于 2 px。 | 通过 | `editor-panels` |
| 04.26-R02 | 在 1440×900、1280×720、1024×600、1024×480 各搭配 256 和 280 宽右栏，分别打开填色、宽度绑定、文字样式、更多文字设置和公开插槽替换。滚动、调整窗口后仍在视口内，可到达尾部控件，Esc 可关闭。 | 通过 | `inspector-ux` |
| 04.26-R03 | 从文字详情弹层按 Esc，焦点回到触发按钮。短窗口打开色板时触发轻提示，检查距画布顶部 12 px 且不与已展开控件重叠。 | 通过 | `inspector-ux` |
| 04.26-R04 | 弹层打开时切换标签页，切回后窗口不残留，键盘下一步落在可见控件，外部提案待处理时不可写。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-26-r04) |

<a id="m-04-27"></a>

## 04.27 表单控件可访问名称

当选区内每个对象都带 control 时，在[控件属性](../../../src/editor/ControlInspector.tsx)中调整「可访问名称」。　[Inspector.tsx](../../../src/editor/Inspector.tsx) · [FormaRuntime.tsx](../../../src/runtime/FormaRuntime.tsx)

| 需求编号 | 操作及可观察结果 | 状态 | 证据 |
| --- | --- | --- | --- |
| 04.27-R01 | 混选文本框、开关，原标签为 Mixed。统一改为“共享标签”并预览，开关保留选中且禁用，文字框保留 hello。 | 通过 | `inspector-ux` |
| 04.27-R02 | 混选控件与普通图形时不显示控件名称输入。只选锁定控件时输入禁用。 | 通过 | [复验通过 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-27-r02) |
| 04.27-R03 | 以键盘切换焦点，用读屏核对名称、角色、当前状态与输入值。 | 待验 | [待补条件 · 观察记录](../../evidence/2026-12-14/ui-audit/recheck/04.md#04-27-r03) |

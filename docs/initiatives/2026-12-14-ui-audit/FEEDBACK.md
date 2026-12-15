# 查找、权限与设计校验

最近更新日期 2026-12-14 · 状态 草案 · 关联源码 [命令](../../../src/editor/actions.ts)、[检查面板](../../../src/editor/DesignLintPanel.tsx)、[检查逻辑](../../../src/domain/design-lint.ts)、[运行时](../../../src/runtime/FormaRuntime.tsx) · [返回方案](PLAN.md)

## UI-07

04.22-R04 · [项目包名称预览](../../evidence/2026-12-14/ui-audit/16-preview.png)对照[检查结论](../../evidence/2026-12-14/ui-audit/24-lint.png)。Aura 的 `ws-modal-input` 是带 `textfield` 的 frame，文字取自 `control.value`。当前仅检查具有非空正文的 text 和 button。这个样例同时暴露样稿配色与检查范围两处问题。不要把一个样例推广为全站表单都不可读。

**判定**　[WCAG 2.2 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum)对普通文字的最低对比度为 4.5∶1。本例为 16 px，两个引擎实测均约 1.11∶1。检查结果应能列出未检查对象。设计师可以先在预览中核对深浅两种模式的实际内容。

**先改反馈，再扩检查**　将零项文案拆为「检查了 N 项，另有 M 项需手查」与「当前筛选没有命中」，避免混用。先补有效输入值及占位符，沿用当前模式、别名、颜色透明度和实际底色，原始精度判定后再格式化。图像背景、复杂混合或无可靠底色时报告待人工检查。对样稿建议绑定随主题切换的主文字色，在预览及实际工程中分别检查，禁止全局强改用户配色。

**验收**　保留原稿作为负例，能定位到输入层、显示前景背景和比值。修订副本逐测暗色、亮色、空值和用户输入，核对保存重开、预览和下载工程的真实文本。加入 4.499 与 4.5 边界用例，前者不得四舍五入通过。

## UI-04

01.03-R05 · [按按钮名查询](../../evidence/2026-12-14/ui-audit/08-find-export.png)。[命令面板](../../../src/editor/ActionMenu.tsx)只搜索编辑命令表。对照 [Figma Actions](https://help.figma.com/hc/en-us/articles/23570416033943-Use-the-actions-menu-in-Figma-Design)的关键词检索与快捷键入口。建议把可见名称、别名、所属区域、权限判断和执行回调收拢。复用原按钮的状态逻辑，避免建立第二套快捷键。

**验收**　[原词单](../../evidence/2026-12-14/ui-audit/observations.json)共 12 条。优先精确匹配，再按同义词与最近使用排序。「导出」并列项目、切片及源文件，选择后再确定范围。完整词能定位或给出具体禁用原因。只读与无选区不得越权，方向键跳过不可用项，Esc 回到触发处。校验本地化后的按钮名与键盘帮助。

## UI-08

07.04-R09 · [空稿进入检查](../../evidence/2026-12-14/ui-audit/17-dev-empty.png) → [点击被拒](../../evidence/2026-12-14/ui-audit/18-dev-after.png)。[Penpot Inspect](https://help.penpot.app/user-guide/dev-tools/)以只读方式提供查看属性、测量和取代码。Forma 还允许状态与标注。建议复用已有写入权限判断，在空稿替换中央引导为「这页还没有画板」与「返回设计 ⇧D」。保留导航与已有交付动作，隐藏新增板和绘图动作。

**验收**　空白稿与已有稿分别用 ⇧D 和底栏切换。检查态 Tab 不落入写入按钮，禁用原因能通过键盘读取。切回后原焦点或画布可继续操作。再次跑 dev-readonly 验证退格、方向键、复制和撤销的保护仍有效。

## UI-10

04.19-R04 · [普通画板误提示](../../evidence/2026-12-14/ui-audit/23-tooltip.png)。[属性按钮](../../../src/editor/Inspector.tsx)禁用状态由命令判断，提示固定。建议由同一判断返回原因，普通根画板只显示「删除所选图层」，锁定时提示先解锁，实例内部提示需显式分离。继续使用 [TooltipHost](../../../src/editor/TooltipHost.tsx)，不常驻增加说明行。

**验收**　普通根画板、已锁定层、实例内部、含受限项的混合选区，分别以悬停与键盘聚焦核对提示、可用性、真实删除结果与一次撤销。交互位置可参考 [Figma 的上下文属性栏](https://help.figma.com/hc/en-us/articles/360039832014-Design-prototype-and-explore-layer-properties-in-the-right-sidebar)，保护规则以 Forma 事务为准。

## UI-11

05.03-R07、05.03-R08 · [样式编辑器](../../evidence/2026-12-14/ui-audit/systems/02-stroke.png) → [右侧读数](../../evidence/2026-12-14/ui-audit/systems/02b-inspector.png) → [混合模式输入](../../evidence/2026-12-14/ui-audit/systems/02c-blend.png)。统一 4 px 后仅将上边改为 7，两个引用对象都按预期绘制，右栏却把继承宽度显示为 0。样式的混合模式还允许输入数字，提交 1 会显示整段枚举和内部标识，原数据保留。

**建议**　参照 [Figma 独立边描边](https://help.figma.com/hc/en-us/articles/360049283914-Apply-and-adjust-stroke-properties)。让[右栏](../../../src/editor/Inspector.tsx)与[逐边计算](../../../src/domain/stroke.ts)共用解析逻辑。未设置时显示继承值和重置入口，显式 0 保持 0。混合模式使用和图层一致的枚举选择器，将「正常」等名称映射到协议值，保留数值字段键盘操作。

**验收**　修改统一宽度到 6，右栏和两层应同时为 7、6、6、6。右边显式设 0，撤销、重做、重开后依次核对。改正片叠底后对照画布、预览与导出，非法历史值给可读提示，不得抛内部结构。未完成修复时可先通过预览核对各边，不要依据三个 0 覆写样式。

## UI-12

05.07-R04 · [缺字段](../../evidence/2026-12-14/ui-audit/systems/03-schema.png)和[超限](../../evidence/2026-12-14/ui-audit/systems/03-tooLarge.png)。导入五种错误文件后，原有设计系统保持不变。设计师仍难以判断该换文件、更新版本还是让提供者补齐依赖。

**建议**　参考 [Penpot 导入前审阅](https://help.penpot.app/user-guide/export-import/export-import-files/)，在[导入窗口](../../../src/editor/DesignSystemDialog.tsx)固定显示文件名、原因、下一步和「重新选择」。首屏只给一句话，例如「缺少变量集合，请从来源文件重新导出变量与样式」。技术明细按需展开，去除内部标识。区分大小限制 10,000,000 字节、格式版本、结构缺失、别名目标缺失和类型不符。

**验收**　同名文件连续重试。逐个核对五类原因、键盘焦点与原数据，边界用有效 JSON 补齐到 10,000,000 和 10,000,001 字节，前者仍可读，后者明确提示上限。最后修好同名文件再导入，只新增一次。

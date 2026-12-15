# 检查、局部改稿与工程交付的一致性

- **最近更新日期**　2026-12-15
- **状态**　已实施并验收（0.29.1 移动原型指定场景，实体机待测。0.27.0 指定样本，[实测及限制](../evidence/2026-12-12/delivery-reliability/REPORT.md)）
- **关联源码**　[原型播放](../../src/runtime/PrototypePlayer.tsx) · [输入控件](../../src/runtime/FormaRuntime.tsx) · [文档事务入口](../../src/editor/useDocument.ts) · [局改范围](../../src/agent/edit-scope.ts) · [手动修改](../../src/application/agent-turn-history.ts) · [工程回写](../../src/infrastructure/project-writeback.ts) · [工程导出](../../src/compiler/runtime.ts) · [外部交付](../../server/runtime-capabilities.ts)
- **原始问题**　[0.26.0 盘点 A01–14](../evidence/2026-12-12/project-audit/REPORT.md) · [实施与复测](../initiatives/2026-12-12-delivery-reliability/TASKS.md)

## 2026-12-15 生效的入口与限制

左栏导入与文件菜单打开默认独立文件；「替换当前设计…」先确认并保留独立旧稿。删除确认后进入最近删除，清除另行确认。切签、关闭、新建遇保存冲突时留在原稿，可下载、另存或二次确认放弃。跨页手改子层受保护，联网许可只供本次发送。详见[逐条实测](../evidence/2026-12-15/p0/README.md)。预览中主动记录，保护后在预览按钮旁打开[改版对照](FLOW-COMPARISON.md)。若和早期入口描述不一致，以此段为准。

## 设计师可以修改的范围

| 操作 | 生效规则 | 回归入口 |
| --- | --- | --- |
| 按 ⇧D 进入开发检查 | 正在写稿、预览提案、编辑文字或裁切时先结束当前操作。进入后允许选择、测量、切页查看、复制及导出。方向键、退格、删除、撤销、重做、菜单和拖入等设计改动不得写入文件。只允许明确提交 `devStatus` 和 `annotations`。再按 ⇧D 回到设计 | `dev-readonly`、`figma-new-panels`、`tests/dev-readonly.test.ts` |
| 资源 → 规范 → 语义颜色 | 未选图层时复制 HEX。选中图层默认「绑定变量」，沿用现有兼容变量，按需带入颜色和集合。选「仅应用色值」将颜色固定并解除相应绑定。全部锁定时不允许操作。绑定及变量引入一次撤销 | `token-apply`、`tests/dev-handoff.test.ts` |
| 复制 CSS / React TSX | 数值尺寸使用 `calc(var(--name) * 1px)`。自定义名称与自动名称冲突时，自动名称追加 `-x` 直至不冲突。按钮按实际四边内距展示，明确的 0 不回退到 8。TSX 将特殊字符和换行保留为字符串 | 不对称四边内距 4/12/2/32 px、正文包含 <、>、花括号和引号，复制后编译 |
| 选中多个图层交给 AI | 请求保留 `selection` 和 `selectionCount`，另传稳定 ID 列表 `selectionIds`。不允许把计数非零但缺 ID 的任务扩大为全稿。图钉与目标须一致。按原稿和最终图层树比较写入范围，拒绝越界、锁定对象、跨页及全局变量修改。空白画板生成多页保留既有特例 | `agent-scope` 用真实编辑器与本机受控响应，下发越界修改后比较文件修订和品牌名。`agent-harness` 与 `agent-wave-ab` 验合法生成和图钉 |
| 接续人工修改 | 人工修改的字段独立于传给模型的摘要。仅选父层不自动允许覆盖子层手改。要覆盖该字段，直接点选对应图层后再次发送。替换整个文件后按文件生命周期和替换代次重建基线 | `tests/agent-turn-history.test.ts`、`agent-canvas-chat` |
| 核对 AI 交付 | 确认的计划优先。明确创建任务检查实际产物，页数支持空格、中文数词。任务要求的可见按钮文字必须匹配，图层名称不能代替可见文字。咨询和修改既有内容按请求处理 | `tests/managed-delivery.test.ts`、`tests/harness-v2-plan-critic.test.ts` |

## React 回写和再次交付

1. 在「文件菜单 → 从 React 工程回写设计稿…」选择包含清单及原稿的工程 ZIP。同一图层在两个页面模块中改成不同的值时显示冲突并阻止提交。冲突消除后重新选择 ZIP。
2. CSS `background` 将简单渐变改为纯色时清掉原渐变。`background-color` 保留背景图语义。复杂填充、混合、图片和共享样式无法可靠还原时列出原因，需人工核对。
3. 无单位行高按已知字号计算。16px × 1.5 写成 24px，审阅列明此后不随字号变化。显式 22px 仍为 22px。无法解析字号、目标超出 1–1000px 或富文本不确定时提示。受支持的 `calc(var(--name) * 1px)` 继续绑定数值变量。
4. 编辑跳转时合并动作和条件，保留流程名、起点与滚动。跨页预览及工程保留目标画板所在分区的继承关系。验证路径覆盖直达、进入外页、返回和重复回写 0 项。
5. 界面工程 ZIP 具备 `design.forma.json`、`forma-project.json` 及独立二进制资源，支持审阅和更新。MCP `export_react_code` 与 A2A `design_to_react` 的默认结果是可安装的 React 源文件集合，内嵌引用的图片和字体。保留 `files`、`filePaths`，增加 `delivery`。只要关闭 `includeComponents` 或 `includeTokens` 之一，结果为 `kind: snippet`，按 `requiredFiles` 补齐宿主文件。两类外部结果均为 `writeback: false`。需要回写时从文件菜单获取原工程 ZIP。

## 移动原型与独立 H5

- 在「原型」为图层设置「跳转至画板」时，可勾选「重置目标滚动位置」。编辑器预览与整页独立工程按画板 ID 分别记住外层横、纵滚动偏移。首次进入或要求重置时到原点。返回目标画板时恢复已记录的位置和仍可用的触发控件焦点。浮层开关不切换底层画板。重置预览清空记录。嵌入业务页面的播放器不接管外层宿主页面滚动。
- 目标滚动重置和滚到指定图层的指令只对当前动作生效。在可纵向滚动的详情内滚到邮箱框，输入后不得再次执行先前的重置。再次通过带重置的跳转进入时从顶部开始。
- 原生文本框保留显式 `value` 子层尺寸与字号。无指定宽度时按当前容器宽度减 24 CSS px，默认左侧 12 px，无指定字号时继承容器。375、390、768、1024、1440 px 检查输入框实际尺寸；移动视口在右边缘向左 22 px 处点按验证输入、失焦和提交。
- [3B 复测](../evidence/2026-12-14/mobile-pilot/REPORT.md)使用 `node scripts/check-mobile-pilot.mjs` 从编辑器生成并独立运行五份工程。原型「返回」依赖播放器历史，未声明返回的跨页导航只按目标执行。移动仿真与实体机分别验收。

## 如何验收

生产预览使用独立工作目录和测试配置。`npm run test:browser` 全量成功后才写入本轮生成的工程清单，`npm run test:exports` 默认先核对清单再逐份独立安装、构建和运行。指定单个工程时可直接重验。原生文件专项 `node scripts/check-design-import.mjs` 使用产品的文件读取器，兼容历史 JSON 与现行 ZIP。

运行 `node scripts/check-project-writeback.mjs` 复核两套样稿，`node scripts/check-flow-writeback.mjs` 检查复合规则，`node scripts/check-mixed-revision.mjs` 检查混合布局与组件改版，`node scripts/check-agent-projects.mjs` 独立构建外部工程。后三项使用现有依赖和本机离线缓存。多设备、真实模型出图质量、团队连续使用与返工时间另行验收。

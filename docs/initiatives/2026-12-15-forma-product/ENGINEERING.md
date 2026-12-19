# 实施设计 · 把保护步骤绑定到可编辑对象

最近更新日期 2026-12-19 · 状态 草案 · 关联源码 `src/domain/`、`src/application/`、`src/infrastructure/project-writeback.ts`、`src/runtime/`、`src/compiler/`、`scripts/render-forma-brand.mjs`、`src/editor/`

[交互与试用条件](PRD.md) · [优先级](TASKS.md) · [可复跑实验](../../evidence/2026-12-15/product-review/replay/README.md)

## 品牌切换

在 macOS 用 `node scripts/render-forma-brand.mjs` 同步品牌包、前端矢量图、站标和桌面资源。发布快照收录 `src/`、`public/` 和 `build/`，安装包无需再访问仓库内的品牌页。分别验证生产构建与安装包的工作台、文件菜单、明暗主题和窄窗口，比较图标内容与母版，并通过原生文件关联和只读挂载验收。

## 当前实施范围

以[06.07](../../specs/FLOW-COMPARISON.md)为首版契约。FlowHop 仅 sourceId / nodeId / targetId，额外保存保护时名称与文案。工作区独立保存基准，不修改设计文件。结构化比较只在已提交设计切换时或工程回写审阅时发生。恢复前复核文档对象、基准内容、可编辑状态与目标有效性。会话结果随当前文档及导出身份失效。以下为设计目标与扩展方向。

## 先沿用现有数据链

- [工程回写](../../../src/infrastructure/project-writeback.ts#L769)已经检查文档 ID、随附原稿哈希、颜色配置及部分静态字段，能处理部分交互声明和实例保护。当前 WritebackReview 提供 changes、warnings、conflicts 文本列表及 next。[确认界面](../../../src/editor/ProjectWritebackDialog.tsx)负责呈现与确认。保留原来阻断条件，在生成变更时一并产出结构化差异，禁止从中文提示反解字段。
- [工程更新](../../../src/infrastructure/project-revision.ts#L144)已有三方比较和删除记忆。工程到稿、稿到工程入口不同，复用来源、定位和状态表示，保留各自的合并器。工程不支持的 JSX、逻辑和未识别文件不能直接修改设计。
- [播放器](../../../src/runtime/PrototypePlayer.tsx)与导出工程已有可关联的画板和节点。先接收导航完成事件。编辑器中的已接受修订为基准，草稿预览、对话文字与未采纳提案均不能替代基准。

```text
手改事务完成 ─┐
受控助手提案 ─┼→ 统一字段差异 → 步骤索引 → 受影响的流程 → 预览与定位
工程回写审阅 ─┘        ↓                                    ↓
                  保护与冲突检查 ← 当前修订复核 ← 确认一组相容的字段
                       ↓
                 一笔文档事务 → 预览回放 → 工程导出 → 独立校验回执
```

## 新增数据约定（建议，尚未进入文档格式）

```ts
type Address = { pageId: string; boardId: string; nodeId: string }
type Snapshot = { documentId: string; revision: number; hash: string }
type Step = {
  source: Address
  actionId: string
  kind: "navigate"
  expected: { pageId: string; boardId: string }
}
type ProtectedFlow = {
  version: 1
  id: string
  name: string
  base: Snapshot
  viewport: { width: number; height: number }
  steps: readonly Step[]
}
type Value = { kind: "absent" } | { kind: "text" | "board"; value: string }
type Change = {
  id: string
  from: "manual" | "assistant" | "writeback"
  sourceFile?: string
  address: Address
  field: "text" | "navigation.target"
  base: Value
  current: Value
  incoming: Value
  disposition: "same" | "candidate" | "protected" | "conflict" | "unsupported"
  dependsOn: readonly string[]
}
type Check = {
  subject: "preview" | "react"
  flowHash: string
  snapshot: Snapshot
  artifactHash?: string
  runAt: string
  engine: string
  stepIndex: number
  actualBoardId?: string
  status: "not-run" | "passed" | "failed" | "stale" | "unsupported"
}
```

首版限普通、单击、唯一导航。原动作缺稳定 ID 时只接受同源节点上的唯一导航，按源节点与触发类型生成流程内部引用；多个动作、删除后重建或歧义均需手动重新关联。禁止用坐标、文字、同名图层猜身份。移动和改名保留关联，复制节点产生新 ID。复制文件要显式另存基准。校验字段、唯一性、引用闭合与上限，Zod 拒绝未知版本。第一阶段用单独、可删除、显式导入导出的本机 JSON，按文件隔离，不改旧 .forma。只记录点按导航的 ID、顺序、预期结果和尺寸，不记录键入内容、令牌值、截屏和账户。回执按需导出。

## 比较与写入规则

1. 录制仅由用户主动开启，展示已录步骤，离开前可取消。保存一次经过确认的正确路径。检测原稿本就断链时不得设为通过基准。
2. 编辑器在一次事务提交后用 pageId、nodeId 的反向索引查影响。普通文字变化标「文案变化」，不自动等于路径失败。目标变化若可定位，显示上次和这次的去向。静态预测标「待运行」，运行时必须核对目标板 ID。无关拖动不构建、不调用模型，未重新运行的结果显示上次版本。
3. 相同值跳过。当前等于基准时，传入差异为候选。传入等于基准时保留当前值。两边均改且值不同，列为冲突。保护字段优先于自动接纳，选中父级不授权覆盖手改子字段。冲突或不支持一律沿用原阻断规则。首版只在无冲突、唯一动作、目标存在、依赖闭合时允许单独恢复跳转。
4. 点击恢复时重查活动签、文件生命周期、修订、页、节点、源动作、当前目标和目标可达性。若过期，丢弃候选、保留原稿并重新比较。先在副本验证，再交给已有文档事务提交一次。撤销只还原该动作，保留手改文案。流程基准更新由独立确认动作触发，绝不随修复自动重录。
5. 预览与工程分开计。提议按规范化排序的生成文件内容清单计算 SHA-256，排除回执本身。检查步骤、内容身份、工程哈希、当前版本任一不符时回执过期。构建、启动、点击、回到首页各留阶段和错误，不拿上一次通过顶替本次失败。哈希只用于比对内容，一份可编辑的外部回执不能证明来源可信。

## 写入前置条件

- **工作区**状态按「干净 → 有修改 → 保存中 → 已保存 / 冲突 / 失败」管理。离开检查先于切签和卸载。写完需回读 revision 与内容摘要。旧请求返回时不得把新修改标为已保存。副本或独立旧稿校验失败保持当前状态，不把最近关闭列表当备份。异常退出恢复另验。
- **手改保护**在手工事务完成时按文档生命周期、替换代次、pageId 维护稀疏字段与版本。切页或换会话不丢保护，撤销重做按当前值重算。无法找到旧基线时提示比较，禁止猜为无保护。清理仅随替换、显式授权生效或对应对象删除，保留撤销所需信息。
- **联网**全局服务许可与本次请求快照分别校验。新草稿默认关，点击发送时消耗本轮位，用户取消、换稿、恢复会话不继承。显式关闭服务或终止任务时取消未完成的搜索。不得记录密钥或完整聊天内容。

## 安全与降级

编辑器不执行返回 ZIP 内的脚本、模块或安装钩子。复用现有受限读取、体积、路径与格式检查。只在明确获准的独立环境运行 Forma 自产的固定工程与受控夹具，默认断外网，不触达真实订单。若没有执行环境，导出检查文件和操作说明并标「工程未运行」。无法校验的回传仅允许只读定位。关闭试验入口后仍可打开旧文件、手工编辑、预览、导出；保留已确认的修订与副本。

## 验证矩阵

| 阶段 | 正例 | 反例与停止条件 |
| --- | --- | --- |
| 领域 | 改名、移位、纯文案、同字段相同值 | 同名异 ID、删除、冲突、重复动作、未知版本不能误配 |
| UI | 茶单一次恢复，撤销重做、刷新、切页和重开后比较 | 选择变化、确认前又改稿、跨页人工字段、拒写时零提交 |
| 工程 | 同一原稿导出、独立安装构建、四次点击、回执与本版匹配 | 注入错连、遮挡、空页面、哈希过期、执行失败均不能显示通过 |
| 性能 | 同机同稿跑 layer-tree 与 complex，分别测空闲、拖动、松手 | 改动只在提交后计算。每组预热后至少 30 次，记录 P50/P95 和原始时序；暂定 P95 回退超过 10% 先关自动比较，并保留手动检查 |
| 可访问性 | 1080×540、常规桌面、窄屏、键盘全程、关网关 | 读屏、输入法、真机继续单列。未跑环境不显示确认图标 |

样例脚本 [check-forma-replay.mjs](../../../scripts/check-forma-replay.mjs) 仅对固定哈希的归档包做临时变体实验，不能作为用户工程执行器直接接入。

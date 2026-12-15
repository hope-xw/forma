# 五项 P0 复验

2026-12-15 · macOS arm64 · 0.29.1 工作区开发版 · [当前需求与证据](../product-review/ledger/index.html) · [修复前结论](../product-review/ledger/index.html?baseline=1) · [课题](../../../initiatives/2026-12-15-forma-product/TASKS.md)

| 问题 | 需求与本轮结果 | 从哪里验 |
| --- | --- | --- |
| UI-01 | [01.02-R05 通过](delete/README.md) | 工作台与本机文件删除、刷新、恢复、永久清除、并发与写满 |
| UI-16 | [01.09-R07 通过](tabs/README.md) | 同稿双窗，2 签与 24 签离开保护，另存、重开、核对另一窗 |
| UI-03 | [01.10-R03、R11 转通过，R08 更换入口后复验通过](import/README.md) | 左栏与文件菜单独立打开，显式备份并替换、撤销，再保存两次找回原稿 |
| RV-06 | [08.06-R04 新增项转通过](manual/README.md) | 手改标题、到 B 页完成一轮，返回 A 区分父层与明确选中的标题 |
| RV-01 | [08.17-R02 转通过](scope/README.md) | 助手面板 10 次发送，停止、失败、成功、重发和换稿均核对授权 |

Chrome 真实界面，写满为故障注入，助手为受控本机响应。每项的版本、数据范围与排除项见分册。此处未复跑其余 598 条，也未代替真机或独立盲评。`python3 scripts/check-forma-current.py` 校验本轮回执与索引。605 条中 552 通过、39 未满足、10 待验、3 待补证、1 需澄清。新功能 FD 单独编号。

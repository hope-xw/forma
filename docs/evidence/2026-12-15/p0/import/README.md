# UI-03 · 独立导入与替换保护

最近更新日期 2026-12-15 · 状态 已实施并验收 · 关联源码 [文件入口](../../../../../src/editor/App.tsx)、[替换确认](../../../../../src/editor/ReplaceDesignDialog.tsx)、[编辑会话](../../../../../src/editor/useDocument.ts)、[本机写入](../../../../../src/infrastructure/storage.ts)、[副本校验](../../../../../src/infrastructure/replacement-backup.ts)

[本次读数](import.json) · [修复前对照](../../product-review/safety/README.md) · [复跑脚本](../../../../../scripts/check-p0-import.mjs)

**结论**　01.10-R03、01.10-R11 在下列 Web 样本通过。01.10-R08 的原位操作迁到文件菜单，撤销仍为一步。原型、桌面原生存盘和外部交付流程不在本次结论内。

| 入口 | 实测 |
| --- | --- |
| [左栏导入](01-import.png)与菜单「打开设计文件…」 | 各从手机稿导入同一个 1440×900 桌面稿。均新增标签并切到独立文件键，切回原标签后名称、修订、节点、图片一致。 |
| [替换当前设计…](02-confirm.png) | 显示当前稿、来稿、文件名、副本名和估算体积。焦点默认在「取消」。分别按 Esc 和单击取消，目录、当前和上一版修订未变。 |
| [备份并替换](05-replaced.png) | 原文件键不变，当前内容变成桌面稿。撤销一次即恢复两板和图片。重做再改名保存两次，刷新后保留新版。 |
| [本机文件](06-catalog.png) → [打开独立副本](07-reopened.png) | 新键独立打开「替换前 · 春日手机稿 · 时间」。393×852、390×844 两板和 13×7 PNG 都在。两次界面下载的 .forma 中节点数组和图片字节的 SHA-256 分别一致。切回新版仍为桌面稿。 |
| [文件截断](03-corrupt.png)与[写满](04-quota.png) | 截断来稿的 ZIP，另在副本已暂存、原件写入之前模拟 IndexedDB 抛出 QuotaExceededError。两次均保留最初 4 份文件和原件修订，未生成额外副本。 |
| [双窗口冲突](08-conflict.png) | 确认浮层打开时，另一网页先改名并保存。点替换后原网页保留当时内容，存储仍是另窗新版本，刷新读到另窗稿名。 |

副本与替换稿在同一 IndexedDB 事务写入。副本使用独立文件键，回读校验后才写原件，事务失败整体回滚。副本可在本机文件中手动清理，与「恢复上次保存版本」分开。估算体积按序列化大小计算，实际浏览器占用可能有差异。旧的脚本直传隐藏输入框仍可载入嵌入样例，界面选择器默认独立打开。

## 复验范围

- 工作区 0.29.1 开发版，macOS 27.3，Chromium 159.0.8154.59，1360×800，独立浏览器档案。只读浏览器存储的目录、修订与代次用于核对，真实新建、改名、置入 PNG、导入、确认、撤销、重做及下载均走界面。仅空间不足为注入异常。
- 将独立 Vite 服务绑定到 127.0.0.1 的 5261 端口后运行 `node scripts/check-p0-import.mjs`。默认输出到新临时目录，`FORMA_URL` 可改用其他本机端口。
- [既有浏览器回归](browser.json)包含 files、storage、workspace-home、asset-import、variant-authoring，五项均通过。四个测试文件 replacement-backup、inspector-integrity、document-parts、forma-package 合计 98 项通过。TypeScript 无输出检查、分层检查和变更文件格式检查均通过。

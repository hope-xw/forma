# UI-01 · 文件删除、恢复与永久清除

最近更新日期 2026-12-15 · 状态 已实施并验收（下列范围） · 对应 01.02-R05

[Chrome 回执](chromium.json) · [WebKit 回执](webkit/webkit.json) · [复验脚本](../../../../../scripts/check-p0-delete.mjs) · [本机文件](../../../../../src/editor/FileBrowser.tsx) · [恢复记录](../../../../../src/infrastructure/local-trash.ts)

0.29.1 工作区开发版，macOS arm64，Chrome 159.0.8154.59 与 WebKit 27.2，1280 × 760。隔离配置打开工作台，新建「产品设计」，从界面导入 [移动工作室样例](../../../2026-12-14/ui-audit/mobile-studio.forma)，在本机文件列表复制后操作非当前副本。四页，当前页 452 层。

| 步骤 | 实测 |
| --- | --- |
| [确认目标](01-confirm.png) | 显示完整名称、项目和恢复位置，默认聚焦取消。按 Esc 及点取消后分别下载，文档摘要未变。 |
| [注入空间不足](02-no-space.png) | 在恢复记录写入时模拟 QuotaExceededError，原稿仍可下载，内容一致。未实际写满磁盘。 |
| [移除副本](03-removed.png) → [刷新后打开最近删除](04-after-reload.png) | 目录不含副本，恢复区保留项目、时间和占用。取消永久删除后仍可恢复。 |
| [恢复至原项目](05-restored.png) | 使用新文件键隔离旧窗口。重新下载核对文档、节点、库、设计系统、Token、SVG 封面哈希，全部一致。封面 1210 × 834。 |
| [旧窗口改名](06-stale.png) | 自动保存报冲突，未覆盖恢复稿。 |
| [工作台单独确认永久删除](07-purge.png) → [重新进入](08-empty.png) | 默认焦点仍在取消，明确确认后重新打开，恢复区为空，原稿仍在。 |

WebKit 隔离上下文最初无法向 IndexedDB 写入 Blob，独立写入 1 字节也报错。改用 ArrayBuffer 后两个引擎完整复跑上表均通过。

该样例不含独立图像或字体。另用 [单元测试](../../../../../tests/local-trash.test.ts) 验证两代快照、图片引用与内嵌字体、损坏拒绝、同名恢复。浏览器回归 panel-parity 另覆盖当前稿删除后返回剩余稿，workspace-home 覆盖从工作台进入项目。未声称覆盖实体设备、真实磁盘耗尽或跨设备恢复。

复跑时使用隔离的 Vite 开发站与空白浏览器上下文。项目根目录执行 `FORMA_URL=http://127.0.0.1:5262/ node scripts/check-p0-delete.mjs`，默认写入新的临时目录。按需以 `QA_OUT` 指定新输出目录。

# 验收清单

最近更新 2026-12-03 · 状态 已实施并验收 · 关联源码 `tests/harness-v2-plan-critic.test.ts`、`tests/agent-harness-core.test.ts`、`scripts/`

- [x] 在默认选中空板时取得 48 轮预算，四页取得 120 轮，经过至少 25 轮工具操作完成 4/4。
- [x] 逐轮检查零进展计数、提醒、终止和进展后的重置。
- [x] 核验持久化、琥珀色提示、剩余页续画、撤回和完成后的状态。
- [x] 在 1200×600 的明暗主题 Chromium 检查两次点击续画和冷启动请求。
- [x] 通过格式、架构、单测、浏览器与桌面门禁，核验 DMG 和 ZIP。公开附件随源码标签交付。[版本发布页](https://github.com/hope-xw/forma/releases/tag/v0.24.1)

[Chromium 实测与双主题截图](../../evidence/2026-12-03/agent-progress/REPORT.md)

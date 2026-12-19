# 任务与决定

- **最近更新日期**：2026-12-19
- **状态**：已实施并验收
- **关联源码**： [工程设计](ENGINEERING.md)

- [x] 交接、官方参考与复现用例选择。以 0.33.0 为基线。
- [x] 画布组独占 CanvasAgentBar.tsx、选区入口关联画布 / 编辑器宿主与菜单文件、agent-canvas-experience.css、专属画布测试。选区到输入、提交、停止与提案。
- [x] 反馈组独占 agent/{live-text.ts,LiveText.tsx,AgentActivity.tsx,AgentTimeline.tsx}、agent-activity.css、等待单测与 check-agent-live-stream.browser.js。分段回放、时间线和共享反馈组件。
- [x] 消息组独占 agent/{ChatMessageItem,AssistantReply,DesignPlanBar,PageTaskControls,DeliveryFilesCard}.tsx、agent-messages.css 和专属消息测试。完成态、计划、交付信息层级。
- [x] 主线负责 AgentPanel.tsx、agent/useAgentSession.ts、头部与输入、会话、全局布局、滚动、状态组件接线、专项复测。
- [x] 首轮单测与生产预览，使用本机 Codex 验证一次真实等待。
- [x] 联调并复查截图。解决面板误删、WebKit 退格导航、菜单互斥、附件来源冲突、Firefox 状态条及缩放遮挡。
- [x] 同步[入口](../../specs/EDITOR-UI-CONTROLS.md)、[状态](../../specs/AGENT-LIVE-GENERATION.md)和[对话规格](../../specs/AGENT-PROVIDER-AND-CANVAS-CHAT.md)。
- [x] 归档[前后对照与回归](../../evidence/2026-12-19/agent-experience/README.md)，完成[安装包验证](../../evidence/2026-12-19/desktop-0.34.0.json)。
- [x] 推送源码、标签，完成[匿名下载、哈希比对与旧包清理](../../evidence/2026-12-19/agent-experience/README.md#发布与公开下载)。

2026-12-19 决定沿用 Forma 主题和现有图标。参考端借鉴局部选择、按需展开及可中断进展，不推断上游模型正在思考。

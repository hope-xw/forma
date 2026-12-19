# Forma AI · 选区改稿与对话体验

- **最近更新日期**：2026-12-19
- **状态**：已实施并验收
- **关联源码**： `src/editor/{AgentPanel,CanvasAgentBar}.tsx`、`src/editor/agent/`

设计师要能直接从画布指定对象开始改稿，看清正在修改什么，等待时能判断任务是否仍在运行，完成后能复核、继续或撤回。用户反馈包括选中元素很难触达 AI、聊天布局混乱、流式文字两段间无提示。

## 操作与预期

1. 选中图层就近发起，焦点进入输入框，确认选区名称或多选数量，建议随对象变化，发出前可编辑。空选区仍能从零创作。
2. 全对话内切换会话、模型、引用、图片与生成偏好。常用动作直接可见，次要选项按需展开。保持既有图标、配色、提示、键盘导航与明暗主题。
3. 首包前、正文中、段间长停顿、工具调用、并行任务与停止均有明确反馈。保留已见正文，允许查看历史和回到底部。减少动态效果时信息等价。
4. 复查范围确认、计划、提案、应用、失败重试、继续、撤回、重开与交付。用同题实拍、隔离分段响应、短窗口和回归报告交付。

## 官方参考与取舍

- [ChatGPT Canvas](https://openai.com/index/introducing-canvas/)支持指定局部后再编辑，[Gemini Canvas](https://blog.google/innovation-and-ai/products/gemini-app/gemini-canvas-tasks/)用选中内容作为改写目标。Forma 对应画布选区与可修改的意图建议。
- [ChatGPT 深度研究](https://help.openai.com/en/articles/10500283-deep-research-in-chatgpt)将工具置于输入区，运行时可看进展并中断。Forma 留出正文空间，将明细收在可展开的记录中，并保留停止与撤回的区别。

## 明确不做 / 下期范围

不修改模型能力、费用与权限，不虚构推理、阶段或完成百分比，不改变画布事务、原有模型接入和手动设计的离线可用性。只对实测环境与输入作结论。

[实测记录与边界](../../evidence/2026-12-19/agent-experience/README.md) · [前后对照](../../evidence/2026-12-19/agent-experience/index.html)

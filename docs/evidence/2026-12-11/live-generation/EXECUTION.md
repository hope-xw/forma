# 工具参数与页面预览的分段验收

- **最近更新日期**：2026-12-11
- **状态**：已实施并验收（执行器与可控网关回放）
- **关联源码**：[模型适配](../../../../src/agent/harness/ai-sdk-model.ts)、[画布工具](../../../../src/agent/harness/canvas-tools.ts)、[区块预览](../../../../src/agent/harness/section-preview.ts)、[增量解析](../../../../src/agent/streaming-parser.ts)、[并行页面](../../../../src/agent/harness/parallel-pages.ts)
- **环境**：基于 Forma 0.25.0 的工作区，macOS arm64，Node 25.8.0。测试使用项目安装的真实 AI SDK 和受控模型字节流，未调用收费网关。

## 复现

旧版的 OpenAI 兼容流已经收到 `<section><h1>A</h1><div>B</div>`。将上游停在此处 140 ms，工具参数回调仍为空。放行 `<p>C</p></section>` 与其余 JSON 后收到一次完整参数。SDK 只取最终 `tool-call`，主循环未注册工具参数监听，双页分支也丢弃了文本增量。改动后，同样的探针在暂停期间可读到第一段，结束时获得第二次累积快照。

[自动用例](../../../../tests/agent-section-preview.test.ts)按收到预览事件的顺序放行下一段，不以等待时长代替成功。SDK 报告 `tool-input-start` 后，执行器按调用 ID 汇集 `tool-input-delta`。第一个有目标画板且有安全闭合内容的前缀立即展示，随后同一区块可合并 75 ms 内的多次更新。正式提交仍只执行最终的工具调用。单条完整参数直接走正式提交，避免额外闪现。

| 检查                                | 实测观察                                                                                                                                                                                     |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI 兼容工具调用与 DeepSeek DSML | 选中一个已有空白画板。上游仍未给完整参数时，依次看到「第一段」与「第二段」，预览 ID 不变，文档中仍只有空画板。放行尾段后仅执行 1 次工具，画板增加 1 个正式子节点并清除该预览。               |
| 双页同开                            | [两条分支测试](../../../../tests/agent-delivery-execution.test.ts)同时挂起。两张新建画板分别出现对应首段，正式区块数均为 0。取消其中一页后，其预览立即清除，迟到尾片被忽略。另一页完成写入。 |
| 乱序及保护                          | 允许 html 先于画板 ID。目标不存在、锁定或只有嵌套字段时不展示。引号和注释中的闭合标签不能提前触发展示。预览去除事件、图片地址、危险 CSS。分支不能通过返回内容改选目标。                      |
| 中断恢复                            | 用户停止与上游断开均清除已显示的预览。定时器及迟到片段不能重建旧预览，真实图层未变。                                                                                                         |
| 完整参数                            | 整个 HTML 工具或一次性整页 JSON 均无额外预览。即使片尾是 CSS 的右花括号，只要 JSON 尚未结束，有完整内容的长输入仍可显示。                                                                    |
| Gemini 原生                         | 对 `streamGenerateContent` 的两种 SSE 回放分别验证。单条 `args` 只产生一个完整快照，`partialArgs` 会保留分段，两者最终均只有一次可执行调用。                                                 |

## 能力边界

- 兼容网关需透传参数增量。只发完整 JSON、只发工具状态或服务商自行缓冲时，界面按实际收到的内容更新。工具说明和字段顺序建议先提供画板、区块名与样式，最后生成 HTML。没有确认的目标不会猜测画板。
- 本项目使用 `@ai-sdk/google@4.0.130` 的 Google provider；该版本仅在支持的 Vertex 配置允许请求 `streamFunctionCallArguments`。本轮未切换供应商或另启计费。Google 的[云端函数调用](https://docs.cloud.google.com/gemini/platform/models/tools/function-calling)和 [Interactions API 流](https://ai.google.dev/gemini-api/docs/streaming)使用不同契约，不能由其中一个端点推断其他端点的行为。
- 本机 Codex 的公开文本可以逐段更新。当前托管协议的 MCP 开始和结束事件仅代表调用进度，Forma 收到完整工具参数才执行写入。本记录未把工具开始状态计为画面预览。

## 复跑

```sh
node_modules/.bin/tsx --test tests/{agent-section-preview,harness-v2-plan-critic,agent-streaming-routing,agent-delivery-execution,agent-harness-core}.test.ts
node_modules/.bin/tsc --noEmit
```

本轮上述 5 个测试文件共 83 项通过，0 失败，含 9 项独立区块预览验收。TypeScript 检查通过。范围不包括真实模型的输出速度、内容品质或费用。

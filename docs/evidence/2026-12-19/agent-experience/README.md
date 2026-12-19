# Forma 0.34.0 · 从选区开始的 AI 改稿

- **最近更新日期**：2026-12-19
- **状态**：已实施并验收
- **关联源码**：[画布入口](../../../../src/editor/Canvas.tsx) · [快捷栏](../../../../src/editor/CanvasAgentBar.tsx) · [侧栏](../../../../src/editor/AgentPanel.tsx) · [会话](../../../../src/editor/agent/useAgentSession.ts) · [流式反馈](../../../../src/editor/agent/AgentActivity.tsx)
- [24 个场景与同题切换](index.html) · [22.7 秒无声录屏](activity.mp4) · [需求、官方参考和取舍](../../../initiatives/2026-12-19-agent-experience/PRD.md) · [回归清单](checks/regression.json)

## 操作和观察

使用 macOS 27.3、Apple Silicon、Chrome 159.0.8154.110。对照来自 0.33.0 与 0.34.0 开发期间的真实编辑器。录屏和分段用例使用可控响应，分别留出足够的时间观察状态。真实模型样本另列。除专门标记外，画布、选区和导出均使用实际操作。

| 场景 | 操作与结果 |
| --- | --- |
| 空白会话 | [旧界面](before/light-empty.png) 和 [新界面](after/light-empty.png) 都是 1280 × 720、侧栏宽 247 CSS px，未配置模型，无选区。输入区从 205 降至 93，滚动区可见高度从 299 增到 449。两个主题读数相同。[布局读数](checks/layout.json) |
| 只改按钮 | 在 Aura Studio 选中「立即免费使用」。[选区旁的入口](after/light-selection.png)、右键和快捷键均可进入。建议填入后可继续编辑。[快捷栏](after/light-edit.png) 展开后，[引用、图片、极速路由和文字](after/transferred.png) 均在侧栏。已有草稿时冲突留在原处。[转交复测](checks/transfer.json) |
| 输入和会话 | 切换「+」「@」并按 Esc，原选区保留。三个窗口尺寸检查按钮命中，分别对 4 个按钮检查 6 个按键和 3 个剪贴板事件。新建对话、切回历史，草稿仍在。切本机 Codex 后[保留附件并阻止发送](after/local-context.png)。Chrome 159、Firefox 159.0、WebKit 27.2 各通过工作区、选区和消息用例。[独立结果](checks/engines.json) |
| 分段与停止 | [首段前](after/light-waiting.png)、[正文](after/light-intro.png)、[停顿](after/light-paused.png)、[思考事件](after/light-thinking.png)、[恢复](after/light-resumed.png)、[步骤](after/light-steps.png) 和 [快捷栏等待](after/light-inline-paused.png) 分别验证。900 ms 无新文字或思考事件时保留正文，工具进度优先。检查减弱动态效果、完成后清理、快捷栏停止、整轮撤回。三引擎各回放两套主题和紧凑 CLI 布局。[逐项结果](checks/stream.json) |
| 阅读前文 | 追加 506 字场景中，滚到离底部 33 px 时暂停跟随，继续追加后滚动位置保持 410 px。回到最新后继续跟随，快捷栏只显示最近 80 个字符。[实测](checks/scroll.json) |
| 联网参考 | 在隔离配置下验证启用、发送、停止、失败、新文件和下一轮。观察 10 次提交，外部请求为 0。该检查验证授权范围，未访问真实搜索服务。[开关记录](checks/consent.json) |
| 交付 | [提案审阅](after/01-preview.png) 后[采纳](after/03-accepted.png)，复制成功和剪贴板拒绝均有反馈。春节四页需求停在 1/4 后[继续](after/light-unfinished.png)，完成 4 页再撤回至 1 个原画板。检查 2、3、4 路[并行任务](after/parallel.png)、单页停止、重载和[两种下载](after/light-delivery.png)。[Firefox 短窗口复验](checks/firefox-incomplete.json) |

## 一次真实的模型生成

托管 Codex CLI 0.171.0，在空白手机画板上使用虚构的春日茶单需求，不携带用户文档。[查看完整结果](after/codex.png) · [模型增量与界面状态](checks/codex.json)

| 自发送起 | 观察 |
| --- | --- |
| 36 ms | 已看到等待状态。 |
| 5.420 s | 首次显示正文。 |
| 7.060 s | 进入「等待后续内容」。 |
| 27.682 s | 首次观察到工具活动。前一段等待提示持续约 20.6 秒。 |
| 44.121 s | 恢复正文。 |
| 45.216 s | 生成完成。96 个正文增量，61 次文字长度或图层数量变化，画布最后共 27 个图层。 |

单次结果用于验证界面在真实长停顿下的表现。无法据此判定停顿来自网络、排队或模型计算。未遍历所有真实供应商，未测实体手机。桌面浏览器调整视口不代表移动设备覆盖。

## 复跑

使用独立的 `FORMA_AGENT_CONFIG_DIR` 与 `FORMA_LIBRARY_DIRECTORY` 启动生产预览。设置 `FORMA_URL` 指向该预览。修改测试模型配置的流程要在同一服务上串行运行，避免互相替换测试供应商。

```sh
npm run test:browser -- agent-workspace agent-selection agent-messages agent-incomplete agent-live-stream agent-canvas-chat agent-scope agent-wave-ab agent-harness agent-pair agent-delivery agent-reload local-codex optional-gateway
npm run test:exports -- agent-canvas-chat agent-delivery
```

真实模型检查为单独的 `agent-stream-codex`，需要已登录的 CLI，会使用模型额度。其余回放可使用隔离服务。浏览器默认套件已登记新增的四项检查。

## 发行验证

- 0.34.0 的格式、生产构建、桌面服务和 Agent 服务通过。Node 2,004 项中 2,002 通过、0 失败，两项按环境跳过，分别是可选在线 Codex 用例和 Node 中的 IndexedDB。上文真实 Codex 浏览器样本单独运行。
- 初版生产预览跑完全部 74 条既有 Chrome 流程，候选代码复跑 14 条，含 4 条新增。再取发行构建的前端资源跑 8 条。合并去重 78 条，分批覆盖。42 份浏览器导出工程全部独立安装、构建并回放。候选版另验画布对话、多页交付两份导出。[逐项清单](checks/regression.json)
- [只读 DMG](../desktop-0.34.0.json) 与 ZIP 内容一致，Apple Silicon 版使用本机临时签名，未做 Apple 公证。另一次只读挂载中，以独立临时用户目录运行 `forma:` 应用，复测[两套主题的分段对话与停止](checks/desktop-stream.json)、[四次多页绘制、文件下载和撤回](checks/desktop-delivery.json)。桌面下载的 React 工程也通过安装、构建与浏览器回放。

## 发布与公开下载

[GitHub Release](https://github.com/hope-xw/forma/releases/tag/v0.34.0) · [标签源码](https://github.com/hope-xw/forma/commit/4e1b15d8735900aa7ebe178dfd6892af53e24f24) · [离线重建](checks/rebuild.json) · [匿名下载哈希](checks/downloads.json) · [公开发布与清理](checks/publication.json)

以 `git archive v0.34.0` 导出源码，离线安装并重新构建。从 ZIP 读取 app.asar，对照 63 个前端文件、4 个 Electron 文件与 2 个后台服务。文件名、数量和内容全部一致，应用元数据为 0.34.0。

源码与标签原子推送后，首次发布在查询新建草稿时遇到 EOF。复核草稿后，基于上一版公开安装包生成差分。[分段传输校验](https://github.com/hope-xw/forma/actions/runs/50501039302)核对 41 段和完整安装包，再上传到对应草稿。发布工具确认 Latest、附件大小、GitHub SHA-256 和公开下载后清理旧版。临时分支和传输草稿均已清除。从公开地址另行匿名取回四件附件的所有字节，共 122 个分段，与本机 SHA-256 一致。

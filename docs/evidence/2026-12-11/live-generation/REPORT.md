# 生成进行中，设计师已经看到了什么

- **最近更新日期**：2026-12-11
- **状态**：已实施并验收（下列样本）
- **关联源码**：[编辑器入口](../../../../scripts/check-agent-live-stream.browser.js)、[真实 Codex](../../../../scripts/check-agent-stream-codex.browser.js)、[预览协议](../../../specs/AGENT-LIVE-GENERATION.md)

[9 秒操作录像](streaming.mp4)使用同一分段测试网关。为了看清过程，网关在每个已验证的暂停点多停留约 1.8 秒。录像只裁去环境配置和下一轮操作，不作为速度证据。

## 同题暂停对照

macOS arm64，Chrome，选中空白 iPhone 16，在 AI 设计助手发送「设计一页春季茶单，包含茶品和价格」。通过界面配置回环 OpenAI 兼容测试网关。它真实写入 SSE 并暂停，浏览器读到对应内容以后才放行下一段。旧版用 v0.25.0 标签独立启动，每次等约 950 ms 后确认内容仍缺失再放行。候选版用生产预览。时间是本地写入到浏览器观察的间隔，包含探测开销，不代表模型生成耗时。测试网关的文案、设计和评审分数均为固定输入。

| 暂停点 | [0.25.0，1460×960](before/light.json) | [0.26.0 候选，1460×960](web/light.json) | [0.26.0 候选，1200×600](web/dark.json) |
| --- | --- | --- | --- |
| 开场句，计划工具尚未到达 | [无文字](before/light-intro.png) | [可见，24 ms](web/light-intro.png) | [可见，27 ms](web/dark-intro.png) |
| 首段 HTML，第二段只有「桂花」 | [空画板](before/light-header.png) | [可见标题，56 ms](web/light-header.png) | [可见标题，55 ms](web/dark-header.png) |
| 同一次工具调用，第三段只有「白毫」 | [空画板](before/light-tea.png) | [可见桂花乌龙，6 ms](web/light-tea.png) | [可见桂花乌龙，4 ms](web/dark-tea.png) |
| 可编辑图层已写好，最后一句还没发完 | [缺首句](before/light-outro.png) | [可见首句，27 ms](web/light-outro.png) | [可见首句，31 ms](web/dark-outro.png) |
| 完成 | [正常写入](before/light-finished.png) | [仅一条正式答复](web/light-finished.png) | [仅一条正式答复](web/dark-finished.png) |

两次预览均检查 iframe 对应选中画板，未闭合的茶品文字不可见，正式子图层仍为 0。完成后可见两款茶，预览数量为 0，一次「撤回本轮」恢复空画板。第二轮从[浅色快捷栏](web/light-inline.png)和[深色快捷栏](web/dark-inline.png)发送，在首个预览时停止，浏览器清空预览和临时文字，模型连接关闭。旧版只检查正常完成与撤回，未复测取消。

## 桌面安装包和补充回归

[0.26.0 安装包验收](../desktop-0.26.0.json)后，再次只读挂载 DMG，直接启动挂载卷内的 Forma。通过桌面 `forma:` 协议在两种主题分别跑完四次暂停、撤回、快捷栏停止和上游断开。[桌面数据](desktop/result.json) · [标题](desktop/light-header.png) · [第一款茶](desktop/light-tea.png) · [快捷栏](desktop/dark-inline.png) · [最终图层](desktop/dark-finished.png)。命令为 `node scripts/check-desktop-delivery.mjs "$MOUNT/Forma.app/Contents/MacOS/Forma" --stream`。

- [WebKit 和 Firefox](web/cross-browser.json) 在候选源码的本机开发服务器各复测两种主题。另在 Chrome 人为延长一段文字到 19 行，滚至历史顶部。收尾文字到达后，浅色窗口可滚动范围从 258 增至 702 px，深色从 618 增至 1062 px，两者的 scrollTop 均保持 0。
- [双页同时暂停](dual/parallel.png)时，「年货详情」和「订单确认」分别在自己的画板里出现首个标题，正文未返回。单独停止详情页后，[订单确认保留预览](dual/one-remaining.png)。主任务接手后[四页完成](dual/dark.png)。[结果](dual/result.json)包含一次提交、两路并行和整轮撤回。复跑可使用 `FORMA_TEST_STREAM_DRAFT=1 FORMA_TEST_CANCEL_DRAFT=1 npm run test:browser -- agent-delivery`。
- 正式版全量单元与集成测试通过 1850 项、跳过 2 项、失败 0 项。默认跳过真实 CLI 和需要原生 IndexedDB 的用例。另行启用真实 Codex 后，托管 CLI 流式专项 13 项全部通过，含[一次真实协议调用](codex/last-cli.json)。格式、架构、TypeScript、生产构建和只读挂载检查通过。首次预检发现不支持即时刷新方法的响应对象和仅发出完成消息的旧 CLI 包装器需要兼容，修正后重新通过完整发布流程。

## 真实引擎

Codex CLI 0.171.0，用户入口为「选择设计引擎 → Codex CLI」。使用一次性空白文件和同一条测试需求，明确要求先介绍排版、先画顶部、再画列表。通过 DOM 观察器记录发送后文字长度与真实图层数变化，仅记录长度和时间。两次均完成，没有把令牌、会话或模型输入存入事件日志。

| 样本 | 首次显示文字 | 首次可编辑内容 | 第二批内容 | 公开文字片段 |
| --- | --- | --- | --- | --- |
| [首次集成](codex/first-run.json) | 4.897 秒 | 32.107 秒，10 层 | 43.943 秒，36 层 | 127 |
| [最终复测](codex/codex.json) | 5.173 秒 | 34.070 秒，8 层 | 55.111 秒，31 层 | 132 |

[最终复测截图](codex/codex.png)中，开场介绍已收起，只保存完成说明。该次共 70.503 秒。首批画面仍需等待模型生成完整工具调用。[命令行协议实测](codex/managed-live.txt)确认 MCP 首次报告时已带完整参数。该引擎允许正文分段、画面按调用更新。未测商业网关真实延迟，未用 Claude、OpenCode、DSH 的在线账号比较。

## 安全、并行与回归

[执行器及双页分支](EXECUTION.md)验证双路暂停、单路停止、重放和一次正式写入。[独立预览安全检查](preview-safety.json)覆盖 Chrome、Firefox 和 WebKit 上的双页三段布局与异常输入，脚本执行、外链请求及停止后残留均为 0。界面主流程在 Chrome 生产预览检查了流式生成、多轮改稿、双页生成、刷新恢复及画布快捷输入。从界面导出的三个 React 工程均已在独立目录通过安装、构建和浏览器运行。

```sh
npm run test:browser -- agent-live-stream agent-harness agent-delivery agent-reload agent-canvas-chat
npm run test:browser -- section-preview
npm run test:exports -- agent-harness agent-delivery agent-canvas-chat
# 本机已登录 Codex 且明确要调用真实模型时使用
npm run test:browser -- agent-stream-codex
```

## 公开下载验证

[Forma v0.26.0](https://github.com/hope-xw/forma/releases/tag/v0.26.0) 已设为 Latest，源码标签对应 `66c22f7`。先核对两个版本共 8 个附件，再从公开地址匿名分段下载新版 DMG、ZIP 及两个更新索引，按顺序拼接后逐个核对完整文件的 SHA-256，全部与只读挂载验收记录一致。本地已移除 0.25.0 的四个附件，仅保留 0.26.0。临时传输草稿和分支已清除。[文件大小、校验值与本地清理记录](publication.json)

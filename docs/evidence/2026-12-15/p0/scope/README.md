# RV-01 · 08.17-R02 单轮联网授权复验

2026-12-15 · 已实施并验收 · Forma 0.29.1 工作区修复后独立生产构建 · macOS arm64 · Chrome 159.0.8154.59 · 1280 × 800 · Node 25.8.0

**10 次真实面板发送均符合预期。** [修复前](../../product-review/scope/README.md)开启一次联网参考，停止后下轮仍携带授权。现在点击发送，授权当即消费，生成过程中开关为关且禁用。[消息记录](04-receipts.png)显示当时是否请求联网。该记录表示发送意图，不能用来证明发生了检索。

| 操作 | 本轮请求 | 后续检查 |
| --- | --- | --- |
| 带旧版已开启偏好新建文件，未配置供应商时点击开关 | 未发送 | [旧偏好移除，显示设置提示](01-empty.png)，配置供应商后仍关 |
| [开启一次](02-once.png)，发送中点停止 | 开 | [停止后为关](03-stopped.png)，第 2 次发送关 |
| 重新授权，收到受控成功回复 | 开 | 第 3 次向模型提供两项工具，第 4 次关且无工具 |
| 重新授权，模拟 HTTP 503 | 开 | 第 5 次失败，原文重发的第 6 次关且无工具 |
| 已授权，进入设置关闭服务 | 关 | [再次尝试开启时有提示](05-disabled.png)，第 7 次关且无工具 |
| 重新启用服务，再授权后刷新 | 关 | 第 8 次关且无工具 |
| 授权后新建文件标签 | 关 | [第 9 次关且无工具](06-next-file.png) |
| 手动开启再取消 | 关 | 第 10 次关且无工具 |

[按钮、路由、请求与工具清单](scope.json) · [复跑脚本](../../../../../scripts/check-forma-review-scope.mjs)

使用独立浏览器和临时配置。8 次成功轮由回环地址的模型服务固定回复，停止轮和失败轮由浏览器拦截。仅计入是否提供 `web_search` 和 `fetch_reference`，未让浏览器测试发起真实搜索。未连接外部模型、真实供应商和原生 CLI。

## 实现与附加检查

[输入框授权](../../../../../src/editor/agent/useTurnSearch.ts)不持久化，旧键 `forma.agent.webSearchEnabled` 挂载时移除。内置服务发送前重查供应商。切换文件、会话、引擎类别和更新服务设置会撤销未使用的授权。[发送入口](../../../../../src/editor/agent/useAgentSession.ts)禁止历史回放和画布快捷入口借用侧栏的授权。[消息](../../../../../src/editor/agent/ChatMessageItem.tsx)只显示历史状态。[服务端](../../../../../server/agent-http.ts)每次执行两种参考工具前重新读取总开关。关闭服务会阻止之后发起的调用，未测试取消已在网络上传输的请求。托管 CLI 的原生工具仍按其本轮权限独立处理。

[React 会话测试](../../../../../tests/agent-harness-ui-contracts.test.ts)另验范围卡重试、画布快捷指令和发送前服务撤权。[服务端集成测试](../../../../../tests/agent-http-integration.test.ts)覆盖两级开关组合，以及提供工具后、工具实际调用前关闭总开关，两次调用均被拒绝。连同[手改保护测试](../../../../../tests/agent-turn-history.test.ts)，这三个测试文件合计 64 项通过。

## 复跑

在仓库根目录安装好依赖后执行。脚本自启 127.0.0.1 上的 5243 端口和本机临时服务。使用空输出目录保留原证据。

```sh
out=$(mktemp -d)
echo "$out"
node_modules/.bin/vite build --outDir tmp/rv-01-06-build
FORMA_BUILD_DIR=tmp/rv-01-06-build QA_OUT="$out" node scripts/check-forma-review-scope.mjs
node --import tsx --test tests/agent-turn-history.test.ts tests/agent-http-integration.test.ts tests/agent-harness-ui-contracts.test.ts
```

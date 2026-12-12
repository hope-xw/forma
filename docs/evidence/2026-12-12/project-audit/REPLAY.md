# 0.26.0 复验入口与数据

最近更新日期 2026-12-12 · 状态 **本轮取证已完成** · 关联源码 [默认用例](../../../../scripts/run-browser-checks.mjs)、[工程验证](../../../../scripts/verify-exports.mjs)、[编译器](../../../../src/compiler/)、[Agent](../../../../src/agent/harness/)

[回到报告](REPORT.md) · [运行环境、单测及包摘要](baseline.json) · [默认浏览器](browser.json) · [补充场景](extra.json) · [工程列表](exports.json) · [压力数据](bench.json) · [运行样式](ui.json) · [往返结果](roundtrip.json) · [逐板对比](parity.json)

## 环境和范围

源码为 main 的 `07c769e8905e0e2d9dbf5c3eb3805ecd432f7270`。与 v0.26.0 运行时一致，只有文档和归档差异。Node、格式与架构测试在工作区，生产构建与 UI 使用从 HEAD 导出的新目录，链接既有 node_modules，独立模型配置与测试库目录，回环地址临时预览。npm 离线安装使用本机已有缓存。UI 内置浏览器实操为 1280×720。项目脚本使用 Chrome 158.0.8127.108，默认 1460×960，场景可自设尺寸。

先在包含本次证据的仓库根执行。以下为复跑步骤，所有新增探针使用已知的本机样例和本地回放。只在临时测试目录运行浏览器流程，避免与工作中的服务、配置、旧 ZIP 混用。复验历史结果用这个提交和本目录里的脚本，若改用新版本保留新输出、不要覆盖历史证据。

```sh
npm test
npm run format:check
npm run lint:arch
ev=docs/evidence/2026-12-12/project-audit
scratch=$(mktemp -d)
mkdir "$scratch/run"
git archive 07c769e | tar -xf - -C "$scratch/run"
ln -s "$PWD/node_modules" "$scratch/run/node_modules"
cp "$ev"/probe-*.mjs "$scratch/run/"
cp "$ev"/check-*.browser.js "$scratch/run/scripts/"
cd "$scratch/run"
npm run build
export FORMA_AGENT_CONFIG_DIR="$scratch/qa-agent"
export FORMA_LIBRARY_DIRECTORY="$scratch/qa-library"
export FORMA_URL=http://127.0.0.1:45126/
export AGENT_PORT=45138
./node_modules/.bin/vite preview --host 127.0.0.1 --port 45126 --strictPort > ../preview.log 2>&1 &
preview_pid=$!
```

等 preview.log 显示预览已就绪。若另有独立代理服务监听 AGENT_PORT，先换成未使用端口。下一段沿用同一终端。生成与验证的结果分开保存。

```sh
npm run test:browser > ../browser.log 2>&1
npm_config_offline=true npm run test:exports > ../exports-first.log 2>&1
# 0.26.0 的第二条命令遇 ENOENT，缺少 agent-wave-ab-check.zip
npm run test:browser -- layer-tree complex
npm run test:browser -- agent-wave-ab
npm_config_offline=true npm run test:exports
FORMA_DELIVERY_DOCUMENT=docs/evidence/2026-12-11/teahouse-reopen/teahouse.forma npm run test:browser -- dev-readonly delivery-reopen section-preview
node scripts/check-project-writeback.mjs
FORMA_WRITEBACK_DIR=output/playwright/project-writeback FORMA_PIXEL_LIMIT=0 node scripts/check-render-parity.mjs
node probe-ui.mjs
node probe-ui.mjs libraries
# 历史脚本在导入前即用 JSON.parse 读取 ZIP，预期失败
FORMA_URL='http://127.0.0.1:45126/?editor=1' npm_config_offline=true node scripts/check-design-import.mjs paint
kill "$preview_pid"
```

多选反例另起新配置。该场景在原生测试服务器上创建一个仅指向本机的假网关，测试后移除它。不得指向个人工作台。

```sh
export FORMA_AGENT_CONFIG_DIR="$scratch/qa-scope"
export FORMA_LIBRARY_DIRECTORY="$scratch/qa-scope-library"
export FORMA_URL=http://127.0.0.1:45137/
./node_modules/.bin/vite preview --host 127.0.0.1 --port 45137 --strictPort > ../scope-preview.log 2>&1 &
scope_pid=$!
# 等 scope-preview.log 显示服务已就绪再执行
npm run test:browser -- audit-scope
kill "$scope_pid"
```

旧格式导入检查的失败位置为 `scripts/check-design-import.mjs:96`，报 `Unexpected token 'P', "PK…" is not valid JSON`。新探针按 `document.json` 解包小文件，覆盖两层共享样式，不替代整个原生导入专项。常规回归默认 41 个工程与另测的 assets-libraries 分开。执行业务项目仍需要开发者接入实际服务。

## 反例与对照

在上述临时副本中运行下列命令。只在本机内存产生改动，向标准输出写 JSON。脚本用作观察器，进程正常退出只表示取证完成。修复后需要用表中预期值增加断言。

```sh
for name in agent agent-export editor flow linked-theme samples snippets writeback; do
  node --import tsx "probe-$name.mjs" > "../$name.json"
done
```

| 脚本与结果 | 复现条件 | 安全或正确的预期 |
| --- | --- | --- |
| [开发检查](check-dev-readonly.browser.js) · [记录](extra.json) | 空白稿建立矩形，⇧D、右箭头、退格，检查坐标、层数与撤销 | 移动和删除均不生效 |
| [局改](check-audit-scope.browser.js) · [记录](extra.json) | 先配置假模型，再搜索“导航 ·”，多选两个节点。脚本在发起前校验选中 ID，核对请求 selectionCount 和下载副本。错误工具调用尝试改品牌名 | 其他图层、历史与修订不变。第一次在选中后关闭配置弹窗，Escape 把选区退到单个父层，写入被拒，未计为多选结论 |
| [界面反例](probe-ui.mjs) · [记录](ui.json) | 四处改动仅写 Aura 的 Page1.nodes.json，原稿审阅后保存、重开再导出。对比两个新目录安装构建的页面。另有 .fig 及跨库 ZIP | 两处红色与 24px、22px 行高逐个相等。Figma 共享色可见，跨库三个入口可装载 |
| [AI](probe-agent.mjs) · [记录](probe-agent.json) | 固定模型响应，真实工具、历史、计划和程序质检。比较选区、摘要、页数及可见文字。咨询句为负对照 | 越界不能产生正式写入，交付要求缺失不能返回完成 |
| [外部工程](probe-agent-export.mjs) · [记录](probe-agent-export.json) | 对三个默认外部源码结果及归档 UI 工程做 TypeScript 相对引用解析 | 宣称独立工程的产物没有缺失的本地引用。解析不等同于构建 |
| [样式](probe-writeback.mjs) · [原型](probe-flow.mjs) | 当前生成器、ZIP、审阅、再编译。无 link/style 的 HTML 使用空模板替代浏览器 DOM。分别保留[样式](probe-writeback.json)和[原型](probe-flow.json)数据 | 只改指定字段，未修改的 ZIP 保持不变。样式另经完整 UI 验证 |
| [主题](probe-linked-theme.mjs) · [记录](probe-linked-theme.json) | Aura 副本只加浅色分区，对比本页及外页的预览模型与输出数据 | 同一画板两入口解析到相同颜色 |
| [组件](probe-editor.mjs) · [样稿](probe-samples.mjs) · [片段](probe-snippets.mjs) | 固定文字测量、真实样稿统计与 esbuild 转译。结果见[内距与绑定](probe-editor.json)、[三稿计数](probe-samples.json)、[TSX 与重名](probe-snippets.json) | 片段可编译，React 与检查数值一致，变量名唯一。样稿数量用于划定覆盖范围 |

## 数据解释

- 浏览器 JSON 从逐行成功结果按 check 名归集，工程列表仅计实际打印独立安装、构建与运行通过的样例。额外检查通过与复现问题分别解释。
- [原始往返数据](roundtrip.json)保留底层 ID、挂载结构和变量绑定变化。Aura 直接绑定节点 145→144 出现在本例将文字变量改成明确纯色之后，不宜声称所有绑定数量恒定。
- 第一次运行 UI 比较器时，第二个独立工程没有 tsc。明确使用 `--include=dev` 安装开发依赖后，两份工程和导入工程均独立构建成功，结果以完成后的实际浏览器样式为准。单测首次外层命令返回值受 shell 变量影响，另直接重跑 npm test 退出 0，两轮统计一致。
- 报告没有归档个人配置、账号、原始网关请求、外部凭据或 5 GB 历史输出。原有样稿只读，本次测试写入临时副本。

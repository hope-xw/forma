# Forma 0.27.0 · 改版验收

2026-12-12 · [离线验收页](index.html) · [原始问题与修复前截图](../project-audit/REPORT.md) · [产品规格](../../../specs/DELIVERY-RELIABILITY.md) · [课题进度](../../../initiatives/2026-12-12-delivery-reliability/TASKS.md) · [Mac 安装包](https://github.com/hope-xw/forma/releases/tag/v0.27.0)

## 交付结论

设计师现在可以在开发模式检查和标注，指定两个图层交给助手修改，把开发改过的工程回写到原稿，再保存、重开和交付。原始盘点的 4 个 P0 在相同场景通过复测。A05–A14 的处理及仍有限制的部分列在下表。结论覆盖所列版本和样本，M1–M5 整体仍为部分通过。扩大验证需要真机、真实模型对照及设计开发配对试验。

| 编号 | 复测结果 | 直接证据 |
| --- | --- | --- |
| A01 · 检查时保护原稿 | 开发检查中按方向键或退格，矩形仍在 543 px。回到设计可移动到 544 px，撤销回到 543 px。 | [查看记录](browser.json) |
| A02 · AI 局改遵守选区 | 选中两个导航项后，模拟模型尝试改品牌名。工具拒绝了写入，修订号保持 0。 | [查看记录](browser.json) |
| A03 · 回写填充和行高 | 把渐变改红，旧渐变被清除。16 px 字号的 1.5 倍行高转为固定 24 px 并提示，22 px 的对照保持原值。 | [查看记录](roundtrip.json) |
| A04 · 改跳转保留流程 | 只改目标时，三个流程起点和垂直滚动保留。冲突会阻止提交，同一份工程再次回写显示 0 项改动。 | [查看记录](flow.json) |
| A05 · AI 完成前检查实际结果 | 4 页、六页、十二页和跨句要求均已核验。缺画板或可见按钮文案错误时不能完成，咨询仍能正常结束。 | [查看记录](probes/agent.json) |
| A06 · 跨页主题保持一致 | 在浅色分区中直接进入营销画板或从工作台跳回，画板均沿用分区颜色。订单样本另验明暗和返回。 | [查看记录](flow.json) |
| A07 · 助手交付完整工程 | 5 个整页与选区工程，加 1 个深色字体案例都能独立构建并运行。精简片段列出所需文件，回写请用界面导出的 ZIP。 | [查看记录](agent-projects.json) |
| A08 · 复制可用的代码 | 包含小于号、大于号的文案可以编译。数值变量用作 CSS 长度时补齐单位，React 提示匹配真实键名。 | [查看记录](probes/snippets.json) |
| A09 · 统一按钮内距 | 文字宽 40 px，左右内距 32 和 12 px，贴合内容宽度从 56 修正为 84 px。SVG 文字中心在 52 px。 | [查看记录](probes/editor.json) |
| A10 · 颜色绑定可控 | 应用语义色默认绑定变量，切深色跟随主题。选“仅应用色值”可固定颜色。自动变量名避让自定义名称。 | [查看记录](browser.json) |
| A11 · 接续手动改稿 | 同一会话保留字号、透明度、旋转等字段的手动修改。只选父层不会授权覆盖子层手改，整稿替换后重建基线。 | [查看记录](probes/agent.json) |
| A12 · 补齐工程验收 | 每轮从新目录生成导出清单，和实际验证清单逐项核对。双页生成和跨库工程都已加入。 | [查看记录](exports.json) |
| A13 · 恢复设计文件导入检查 | 原生读取器同时识别历史 JSON 与新 ZIP。四份 Figma 和 Sketch 固定样本完成重开和 React 运行。 | [查看记录](imports.json) |
| A14 · 补验 Mac 面板 | 本轮复核 12 个历史待验编号的代表操作，包含分区、网格、切片、规范校验、评论、检查模式及受控对话。 | [查看记录](desktop.json) |

## 样稿与可核对的数据

### 订单二次改版

[浅色原稿](samples/orders-light.forma) · [浅色 React ZIP](samples/orders-light-react.zip) · [深色原稿](samples/orders-dark.forma) · [深色 React ZIP](samples/orders-dark-react.zip)

从本地合成的订单原稿导出，修改工程中嵌套徽标的“待付款”为“已付款”，审阅 1 项文字覆盖并应用，二次回写 0 项。保存再打开，确认组件来源、实例覆盖和变量继续有效。再从画布、预览和工程抽查 9 个图层。每个引擎均含明暗主题 × 375、390、768、1024、1440 px × 直达、跨页、返回三个入口。每个组合比较预览和 React 截图摘要，同时逐层对照几何、行数、配色和订单文字。下列数值是同一引擎内的结果。

| 桌面引擎 | 通过格数 | 三端几何最大差 | 预览与工程截图摘要一致 |
| --- | ---: | ---: | ---: |
| [Chrome 158.0.8127.108](mixed.json) | 30 / 30 | 0 CSS px | 30 / 30 |
| [WebKit 27.2](mixed-webkit.json) | 30 / 30 | 0 CSS px | 30 / 30 |
| [Firefox 159.0](mixed-firefox.json) | 30 / 30 | 0.01 CSS px | 30 / 30 |

跨引擎合计 90 格，只有一个业务情境。该稿用于检查二次改版和主题，不能据此推算真实团队节约的时间。

### 两份多画板原稿及四个导入样本

- [Aura 与 Mobile Studio 往返](roundtrip.json)覆盖样式、层序、文字、交互、变量和控件。对比更改后的独立工程与重新交付的工程，两个渐变改红后均为纯红，两处行高分别是 24 和 22 px。[复合交互](flow.json)另测模块冲突、撤销、重开、改跳转和返回。营销页直达和工作台进入均能滚动 96 px，背景色为 #f7f8fc。
- [原生尺寸核验](parity.json)覆盖 Chrome 的 20 个画板、1,828 个图层。画布到预览、预览到工程几何最大差均为 0 CSS px。预览与工程间有 82,900 个非零差异像素，最大通道差 10。画布与工程间有 92,690 个，最大差 16。两组超过 16 的像素均为 0。通过阈值仍允许轻微色差。
- [四份固定哈希样本](imports.json)都完成了导入、独立存储重开、预览和独立工程运行。共享色 Figma 2 层、组件 Figma 13 层、Sketch 1,401 层另有改色、组件传播或撤销记录。大型 Figma 有 30 页、18,360 层，未逐层编辑比对。Sketch 与大型 Figma 分别列出 43 和 369 条兼容提示。大型稿中有 230 处原型交互未迁移，另有字体替代与实例覆盖待核，不能承诺任意源稿无损。

### 生产预览大文档

[本轮](bench.json)与[修复前](../project-audit/bench.json)均为本机 Chrome 158、1460 × 960、生产构建，执行 `npm run test:browser -- layer-tree complex`。平铺 10,000 层的导入 500 → 540 ms，选择 82 → 102 ms，拖动 261 → 243 ms，挂载 38 行。复杂稿 128 个画板、8,288 层导入 1,071 → 1,073 ms。聚焦后 6 次拖动耗时 P95 从 242 到 241 ms，帧间隔 P95 均为 17 ms。单次测量有波动，不据此判断整体快慢，不外推到全景平移。

### 安装包、外部工程及保护边界

- [发布脚本记录](../desktop-0.27.0.json)验证只读 DMG、ZIP 与应用一致、版本日志、文件打开及内置服务。Electron 45.4.1，Apple Silicon，签名为 ad-hoc。发布后的本地生产构建、0.27.0 的两个测试副本与包内 63 个 Web 和 Electron 文件摘要一致，打包重写的 package.json 单独核对版本。两个本地服务包也与安装包摘要一致。
- [安装包专项](desktop.json)从只读挂载的应用直接启动，独立临时用户目录及离屏窗口。为直接使用挂载路径，在临时脚本里跳过了复制和重签步骤，页面用例沿用仓库断言。对 [12 个历史待复核编号](../../../specs/EDITOR-PANEL-ACCEPTANCE.md)逐项抽查，另外 49 个编号沿用历史记录。另验明暗串流、停止、双页、撤回和重开。受控服务未使用个人模型账号。
- [5 份源码工程](agent-projects.json)和[主题及字体选区](agent-mode.json)均安装构建并打开。深色分区选区根坐标为 0、0，背景为 #202734，字体加载成功。安装包另从集成面板给出的回环地址调用 MCP 与 A2A，两份源码集合相同，将这组 11 文件单独构建，浏览器渲染 6 层且无页面错误。精简片段需要宿主。外部工程没有原稿快照，回写必须使用编辑器导出的工程 ZIP。
- AI 局改受选区和图钉 ID、锁定子树、事务结果约束。手动字段保护依赖当前会话内的基线，直接选择具体层可授权修改。整稿替换会重建基线。本机 Codex 独立提案仍需审阅。中文页数按已测规则识别，图标没有明确标签时不靠图层名推定完成。旧[探针输出](probes/editor.json)的 swatchProbe 显式重放直接着色操作，绑定会解除。新版默认“绑定变量”的结果应看 [token-apply](browser.json)。
- [原始脚本的复跑](probes/agent.json)还保留了缺少 ID 的旧请求样本，旧请求因目标信息不足被拒绝。新编辑器送出真实 ID 后仍会拒绝越界，见 [agent-scope](browser.json)。[四个茶室按钮](probes/samples.json)、[默认源码依赖](probes/agent-export.json)、[跨页变量](probes/linked-theme.json)、[原型](probes/flow.json)、[样式](probes/writeback.json)均可对照原始盘点查看。

## 整套回归与复跑

macOS 27.2.1 arm64，Node 25.8.0。发布时 `npm test` 共 1,877 项，其中 1,875 通过、0 失败、2 跳过。真实 Codex CLI 和 Node 下原生 IndexedDB 两项未执行。另有浏览器存储、冲突和恢复检查。格式、架构分层、严格类型及生产构建均通过。[汇总与计数](summary.json) · [安装版验收](../desktop-0.27.0.json)

第一轮使用已修正的开发候选代码，仍显示 0.26.0。第二轮使用 0.27.0 发布代码，补齐了锁定子树、外部选区主题与字体、面板和旧颜色提示等。两轮各在独立空目录生成，分别通过 [72 个浏览器场景](browser.json)及 [42 份导出工程](exports.json)的离线安装、构建和浏览器运行。两次的名称差集均为空，附每份 ZIP 的 SHA-256。候选期间遇到一次整稿导入后助手无法改名，修正了文件替换时的手改基线，失败轮次未计入通过次数。

在干净副本先执行 `npm ci` 并确保测试浏览器和独立 React 工程依赖已缓存。以下命令仅使用隔离目录和受控回放。导入用例需要按脚本哈希获取公开样本，或设置 `FORMA_IMPORT_FIXTURES`。需要真实模型时另行安排。

```sh
npm run format:check
npm run lint:arch
npm test
npm run build
export FORMA_AGENT_CONFIG_DIR="$(mktemp -d)"
export FORMA_LIBRARY_DIRECTORY="$(mktemp -d)"
export FORMA_URL=http://127.0.0.1:45260/
export AGENT_PORT=45261
export npm_config_offline=true
node_modules/.bin/vite preview --host 127.0.0.1 --port 45260 --strictPort &
preview=$!
trap 'kill "$preview" 2>/dev/null || true' EXIT
for attempt in $(seq 1 40); do curl -fsS "$FORMA_URL" -o /dev/null && break; sleep 1; done
curl -fsS "$FORMA_URL" -o /dev/null || exit 1
npm run test:browser && npm run test:exports
node scripts/check-design-import.mjs
node scripts/check-project-writeback.mjs
FORMA_WRITEBACK_DIR=output/playwright/project-writeback FORMA_PIXEL_LIMIT=0 node scripts/check-render-parity.mjs
node scripts/check-flow-writeback.mjs
node scripts/check-agent-projects.mjs
node --import tsx --input-type=module < docs/evidence/2026-12-12/delivery-reliability/probes/probe-agent-mode.mjs
for engine in chromium webkit firefox; do
  BROWSER_ENGINE="$engine" node scripts/check-mixed-revision.mjs
done
```

[扩大试点条件与测量方式](../../../initiatives/2026-12-12-delivery-reliability/TASKS.md)与[试验题目和空白记录单](../../../initiatives/2026-12-12-delivery-reliability/PILOT.md)单独记录。后续优先处理真实改版暴露的误写和导入告警，保留双页起稿为可选项。

### 回归脚本的配置清理

在打包后的跨浏览器加测中，共用一套本机服务时，第二个浏览器因发现上一轮的测试配置而停止。单独分配新目录的 Firefox 先通过了同一组操作。根因是清理步骤缺少编辑器来源，服务拒绝删除，脚本又忽略了失败。修订仅影响测试，在同源页面删除本轮创建的配置并检查 HTTP 200。服务的原有校验保持不变。

[复验记录](profile-cleanup.json)在同一测试服务按 WebKit、Firefox、Chrome 连续跑检查模式、颜色和局改，共 9 个场景。继续跑双页、助手、串流、交付、重开及局改，末次状态为未配置，再独立运行 3 份工程。此处是打包后的专项验证，未重复计入两次全量结果。

## 公开版与本地安装包

[Forma v0.27.0](https://github.com/hope-xw/forma/releases/tag/v0.27.0) 已设为 Latest。标签指向 [7178980](https://github.com/hope-xw/forma/commit/7178980b5827e6bcf9c7d4833d45cf680be6b25c)。直传连接中断后，在同仓库核验了 90 个分段与两个旧安装包，重建文件并与本机验收摘要核对。清除两条未完成上传占位后再次验证。首次 HTTP/2 公开跳转检查中断，该次复跑仅改变 HTTP 传输及重试方式，发布脚本和校验条件未改。

新旧两版共 8 份附件通过大小、摘要和匿名访问检查。另从公开地址完整匿名下载新版 4 份附件，共 249,022,119 字节，与本机逐字节比对并校验 SHA-256。[发布记录](publication.json)包含下载时间、大小、摘要、旧包清理和本地保留列表。本地 `release/` 只保留 0.27.0 的 DMG、ZIP 及两个更新索引。用于分段上传的临时草稿与分支已删除。

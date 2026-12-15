# Forma UI 复验记录

**第二轮已完成 238 条复核。** [按组看本轮结论](recheck/README.md) · [待补的 10 条外部证据](recheck/EXTERNAL.md) · [新问题与关闭条件](../../../initiatives/2026-12-14-ui-audit/RECHECK-PLAN.md)。当前 604 条中 551 条通过、43 条未满足、10 条待验。以下保留首轮统计和当时的复跑条件。

## 首轮基线

2026-12-14 · 0.29.1 工作区 Web 构建 · macOS arm64 · [离线查看](index.html) · [各步实拍](REVIEW.md) · [分组索引](../../../specs/ui/README.md) · [方案](../../../initiatives/2026-12-14-ui-audit/PLAN.md)

**先处理稿件风险。** 本机文件列表单击就能删除副本，刷新仍找不到。左栏原位导入后再改名保存，两个快照都已变成新稿。要保留原稿，当前可用文件菜单「打开设计文件…」。误替换后先撤销，刷新后未再次保存时可试「恢复上次保存版本」。若另一窗口已删除文件，仍打开的编辑器可先下载设计文件。

## 做了哪些检查

[本轮检查汇总与场景名](checks.json) · [默认与专项具体返回](browser.json) · [工程包指纹](exports.json)

| 范围 | 结果与依据 | 结论边界 |
| --- | --- | --- |
| 清单 | [8 组、23 份分册](../../../specs/ui/README.md)，沿用 61 个编号并补 62 个。604 条需求中 348 条通过、18 条未满足、229 条待验、9 条只有其他轮次证据 | 全量核对[旧控件表 69 条](../../../specs/ui/CONTROLS.md)、[编辑命令 54 个](../../../specs/ui/COMMANDS.md)、[界面源码 105 份](../../../specs/ui/SOURCES.md)与编号的对应关系。仅 7 个模块的已列项本轮全部通过。没有以入口存在替代交互验收 |
| 任务走查 | [Chrome 158.0.8127.108](observations.json) 和 [WebKit 27.2](webkit.json) 各完成 24 步，另取 Chrome 11 个专项观察点。原始图与操作见[35 步](REVIEW.md) | 17 条不满足项归入 13 个问题。另 1 条 06.06-R08 来自[先前模拟器记录](../mobile-pilot/REPORT.md)。问题计数按设计师遇到的失败归并，未调查实际发生率 |
| Web 回归 | [浏览器结果](browser.json)包含在独立配置目录完成的 73 个默认场景及另跑的 7 个具名场景，按名称查找。助手使用受控回复、模拟服务和本地连接，编辑与导出无需配置模型 | 默认检查全部通过。额外场景含观察脚本，能完成观察不等于目标达成。浏览器主回归使用 Chrome，双引擎只覆盖上述主流程和离线索引 |
| 独立工程 | [42 个 ZIP 的大小、SHA-256 与结果](exports.json)。本轮界面下载清单与验证器的全部默认样例相符，每个在独立目录安装依赖、构建并运行浏览器断言 | 按项目所定义的交互验证，未对每个工程做逐像素或真实业务联调 |
| 代码与构建 | Node.js 25.8.0，单测 1,922 通过、0 失败、2 跳过。格式检查及生产构建通过，构建有大于 500 kB 的分块提示 | 跳过的是本机 Codex 原生增量、IndexedDB 多连接测试。未测试本轮桌面安装包、实体手机或真实模型质量 |
| 离线查看器 | [专用用例](../../../../scripts/check-ui-report.browser.js)在 Chrome 和 WebKit 本地打开，核对 35 张图加载、文件名与需求搜索、分类、状态、优先级、详情返回。1280×800、721×480、390×844 三档未见页面横向溢出 | 这是本次交付物的验证，未计入产品场景或需求通过数 |

构建对象为基于 `5cc2a94` 的本机 0.29.1 工作区，含此前已有移动原型修订。用相同 src 的隔离副本跑生产预览，未替换在用桌面端。首次默认回归在检测到已有模型配置时中止，随后在全新配置和本地库目录从头重跑 73 场及 42 份工程，采用这次完整结果。额外 MCP 检查曾等待一个被收起的助手标记，改成在图层树检查目标改名及撤销并复跑通过。

## 额外场景与验证入口

| 结果键 | 复测对象 |
| --- | --- |
| [ui-audit](../../../../scripts/check-ui-audit.browser.js) | 从首页、移动稿、空稿、Aura 多页文件进入。截图和引擎读数中的图号可互查。界面未连接模型时可手工操作和预览 |
| [ui-recovery](../../../../scripts/check-ui-recovery.browser.js) | [替换前](recovery/01-before.png)和[替换后](recovery/02-replaced.png)记录存储键及首板宽度。另测[样例加载 503](recovery/05-offline.png)能返回首页，其他已存标签保留。未模拟真实磁盘损坏 |
| [ui-systems](../../../../scripts/check-ui-systems.browser.js) | [字段读数与错误返回](systems/results.json)，含跨集合别名、作用域、迁移、代码名称、多平台语法、组合与样式粘贴。[大文件报错](systems/03-tooLarge.png)使用 10,000,001 字节 |
| [ui-transitions](../../../../scripts/check-ui-transitions.browser.js) | 单卡测试位移、大小、透明度与变体，重名反例[逐帧坐标](transitions/duplicate.json)。该反例起点重合，不能用脚本退出码判断 |
| [bitmap-session](../../../../scripts/check-bitmap-session.browser.js) | 8 张图，96 次修改、12 对撤销与重做、3 次重新加载预览 |
| [section-preview](../../../../scripts/check-section-preview.browser.js) | 两画板、2,004 个源节点，在单独挂载的真实预览浮层中测量，未覆盖完整编辑器性能 |
| [mcp](../../../../scripts/check-mcp.browser.js) | 本地 11 个工具的列表、选区、提案采纳与撤销。未调用外部设计模型 |

## 改版后再交付

两份样稿均由本轮回写后从编辑器下载，再在新浏览器上下文通过「打开设计文件…」重新打开。复验时请从该菜单另开，保留在手稿件。

- [Aura 回写稿](aura-showcase.forma)可检查移动主标题水平偏移 24、颜色 #FF497B、卡片次序和深色品牌变量。
- [移动研究室回写稿](mobile-studio.forma)可检查「账户设置」的实例文字覆盖、颜色变量 mobile-color-muted 和关闭的开关。

- [混合修改](mixed.json)用 375、390、768、1024、1440 五档宽度 × 两种主题 × 画布、预览、工程，30 组记录。样本几何最大差 0 CSS px，重新生成时保留两份业务源码。[流程回写](flow.json)另查冲突、撤销、保存重开与重复应用。
- [两稿往返](roundtrip.json)在 Aura 和移动研究室下载工程、改源码、回写、保存重开再导出。[逐板明细](parity.jsonl)覆盖 20 块画板、1,828 层，画布到预览、预览到工程均无缺层或额外层，几何最大差均为 0 CSS px。
- 原尺寸截图仍有差异。画布与工程合计 92,871 个像素有差异，最大通道差 16。预览与工程合计 82,059 个，最大通道差 15。两组均无通道差大于 16 的像素。不能推断像素完全一致或其他稿件也会通过。

## 复跑

用干净测试副本，先在一个终端起本机服务。为模型配置及组件库指定临时目录，默认场景会写入并清理测试数据。测试端口如被占用可同步更换。

```sh
npm test
npm run format:check
npm run build
qa=$(mktemp -d)
FORMA_AGENT_CONFIG_DIR="$qa/config" FORMA_LIBRARY_DIRECTORY="$qa/libraries" AGENT_PORT=5296 node_modules/.bin/vite preview --host 127.0.0.1 --port 5196 --strictPort
```

另一个终端在同一副本执行。导出验证依赖前一条命令生成的本轮文件。离线安装需要依赖缓存。

```sh
export FORMA_URL=http://127.0.0.1:5196/ AGENT_PORT=5196
npm run test:browser
npm_config_offline=true npm run test:exports
npm run test:browser -- section-preview bitmap-session mcp
npm run test:browser -- ui-audit ui-recovery ui-systems ui-transitions
FORMA_UI_DUPLICATE=1 npm run test:browser -- ui-transitions
BROWSER_ENGINE=webkit npm run test:browser -- ui-audit
python3 scripts/check-ui-inventory.py
npm run test:browser -- ui-report
BROWSER_ENGINE=webkit npm run test:browser -- ui-report
```

回写脚本使用新建目录，保留改动前后的工程和输出，按行记录像素差。

```sh
out=$(mktemp -d)
FORMA_FLOW_REPORT="$out/flow.json" node scripts/check-flow-writeback.mjs
FORMA_MIXED_REPORT="$out/mixed.json" FORMA_MIXED_OUTPUT="$out/mixed" node scripts/check-mixed-revision.mjs
WRITEBACK_OUTPUT="$out/two" node scripts/check-project-writeback.mjs
FORMA_WRITEBACK_DIR="$out/two" FORMA_PIXEL_LIMIT=0 node scripts/check-render-parity.mjs > "$out/parity.jsonl"
```

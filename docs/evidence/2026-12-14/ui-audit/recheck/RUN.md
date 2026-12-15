# 第二轮环境与复跑

2026-12-14 · [结论与八组详情](README.md) · [待补证据](EXTERNAL.md) · [执行清单](../../../../initiatives/2026-12-14-ui-audit/TASKS.md)

## 口径

macOS Apple Silicon、Node 25.8.0、Web 0.29.1 生产预览、Chrome 158.0.8127.108。WebKit 另验移动工程、吸管状态与离线报告。安装版是 0.29.0，使用临时配置与离屏窗口，系统文件选择和窗口焦点按测试注入。不能由这些结果推断另一平台通过。

- [文件、图层与库](files/results.json)　[Apple Sketch](files/apple.json)和[Figma SDS](files/sds.json)从本机原件读取。小型功能对照另用受控稿件。安装版检查见[桌面回执](files/desktop.json)。满签上限、[提示翻转](files/tooltip.json)和[组件匹配来源](files/automatic-matching.json)均有单独观测。
- [画布、属性与外部任务](canvas/results.json)　真实界面下载文件后解包核对。画布组 6 处导出样本使用工作区 esbuild 与 React 编译、独立页渲染，未逐个重装依赖。外部审阅使用本机测试任务。数值拖动和换图均留有前后对照。
- [变量与样式](systems/results.json)　SDS 原稿用界面导入，归档样式及描边图标再隔离抽取原绑定。两个模式和图标的三个工程分别安装、构建、运行。逐轴实测、CSS 编辑、重新导出见[绑定回执](systems/bindings.json)。只验证指定属性与样本。
- [原型与交付](delivery/results.json)　[五个移动工程](delivery/mobile-projects.json)与[仿真记录](delivery/mobile-emulation.json)分开。小工程 TSX 与大工程 nodes.json 回写、静态资源和运行时输入分别看各编号的 JSON。质量、预算和素材失败分支使用受控输入。实体设备未接入。
- [助手](agent/results.json)　[8 个既有浏览器场景](agent/browser.json)和专项复测结合。按回执区分界面操作与[单元断言](agent/units.json)。手工 JSON、开关、撤销、摘要、引用均从界面触发。视觉与图片服务使用本机固定回复，不能推断真实生成质量。三方向为三次等价初始稿，比较各自原节点。协议、登录、回退分别见[连接](providers/08.03-R05.json)、[命令行](cli/receipt.json)、[进程退出对照](cli/fast-exit-record.json)。搜索在实际出站前拦截，未向第三方发送测试密钥。
- 茶室是真实本机 Codex CLI，使用合成题目，两次执行可能计入账户用量。两个 ZIP 校验分别来自旧档和第二次真实卡片。[实测记录](agent/tea.json)中的 frameLayerCountIncludingNested 包含嵌套框架，页面数以四次实际跳转为准。未核验独立盲评、实际工时、额外模型复核或费用。

## 复核现有资料

从项目根运行。核验索引不需要启动模型服务。离线报告测试通过 file 协议读取，入口由项目浏览器运行器加载。

```sh
python3 scripts/check-ui-inventory.py
npm run test:browser -- ui-report
BROWSER_ENGINE=webkit npm run test:browser -- ui-report
```

[两引擎回执](viewer.json)均为 8 组、123 模块、604 条、38 项方案、68 张走查图。按本轮 238、原待验 229、原仅历史 9 与当前状态交叉筛选，检查报错文字、从需求进方案及返回、实拍加载、1280 / 721 / 390 宽度。图像计数只指离线走查区，另外的原始截图在分组目录。清单复查另覆盖旧控件 69、命令 54 和 105 个 TSX 文件。

本次 npm test 共 1,924 个用例，1,922 通过、2 跳过，跳过项为已安装 Codex 的独立流式用例和多连接 IndexedDB 单测。浏览器实际覆盖另见对应条目。npm run build 与 npm run format:check 通过。npm run release:assess 判定 none，未打安装包。

## 复跑操作用例

建议在独立副本使用生产构建。部分专项脚本会写入本日期的证据路径，不要覆盖已归档数据。外部原件不随报告分发，FORMA_IMPORT_FIXTURES 指向含 figma-simple-design-system.fig 的原件目录，FORMA_SKETCH_FILE 指向 Apple iOS 27 UI Kit.sketch。安装版脚本要求本机 Forma.app。先启动独立服务，以下以 5205 为例。每组使用独立端口、空配置、空库及新浏览器上下文。

```sh
npm run build
port=5205
export FORMA_URL="http://127.0.0.1:$port/"
export FORMA_QA_CONFIG="$PWD/tmp/ui-238/$port/config"
mkdir -p "$FORMA_QA_CONFIG" "$PWD/tmp/ui-238/$port/lib"
FORMA_AGENT_CONFIG_DIR="$FORMA_QA_CONFIG" FORMA_LIBRARY_DIRECTORY="$PWD/tmp/ui-238/$port/lib" AGENT_PORT=$((port + 100)) node_modules/.bin/vite preview --host 127.0.0.1 --port "$port" --strictPort
```

另一终端设置相同的 FORMA_URL 与 FORMA_QA_CONFIG。以下均为项目根目录相对路径。阶段带参数时按列出的顺序分别运行。

| 组别 | 复跑路由 |
| --- | --- |
| 01、02 | `node --import tsx scripts/check-follow-files-sources.mjs` 分别加 apple、sds、desktop。再运行 `node --import tsx scripts/check-follow-files-desktop.mjs` 与 `node --import tsx scripts/check-follow-files.mjs`。核对 agent-canvas-chat 已通过后再用 `FORMA_ARCHIVE_VERIFIED=1 node --import tsx scripts/check-follow-files.mjs collect` 汇总。 |
| 03、04 | `node scripts/check-follow-canvas.mjs`，可在后面加具体编号。 |
| 05 | `node scripts/check-follow-systems.mjs`。重跑归档或图标时需先跑 sds 生成临时源样本。 |
| 06、07 及助手交付 | 依次运行 `node scripts/check-follow-delivery-agents.mjs`、`node --import tsx scripts/check-follow-delivery.mjs`、`node --import tsx scripts/check-follow-delivery-existing.mjs` 分别加 mobile、motion、external，最后 `node scripts/check-follow-delivery-results.mjs`。 |
| 08 既有场景 | `npm run test:browser -- agent-incomplete agent-wave-ab agent-canvas-chat agent-harness agent-live-stream agent-reload agent-delivery mcp-agent-runtime`。本次分场景执行。 |
| 08 补测 | `node scripts/check-follow-agent.mjs`、`node scripts/check-follow-conversation.mjs`、`node scripts/check-follow-wave.mjs` 分别运行。后两者在原场景的停顿处追加设计师操作。连接协议用 `node scripts/check-follow-providers.mjs`，受控进程用 `node --import tsx scripts/check-follow-cli.mjs`。 |
| 08 真实调用 | 单独选择 `npm run test:browser -- follow-tea` 才会运行新增的真实 CLI 场景。仅在已有可用登录且允许使用额度时运行。成功从卡片下载后以 `npm run test:exports -- agent-delivery-live` 校验。 |

专项脚本记录观察，退出成功仅意味着流程跑完。应核看每一项回执及其预期，再更新分册。重新汇总用 `python3 scripts/check-ui-inventory.py --write`，随后不带参数重验。上轮及本轮分母分别由[首轮报告](../REPORT.md)和[原编号](baseline.json)保留。

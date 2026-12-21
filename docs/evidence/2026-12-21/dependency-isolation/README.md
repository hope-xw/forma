# 存储、视图与模块边界复核

- **最近更新日期** 2026-12-21
- **状态**：已实施并验收
- **关联源码** [持久化装配](../../../../src/infrastructure/workspace-persistence.ts) · [依赖解析](../../../../scripts/dependency-graph.mjs) · [架构门禁](../../../../scripts/check-architecture.mjs) · [生产包检查](../../../../scripts/check-built-dependencies.mjs)

[打开交互依赖表](paths.html) · [任务与决定](../../../initiatives/2026-12-21-dependency-isolation/TASKS.md) · [依赖方向与接口](../../../ARCHITECTURE.md#存储和模块依赖) · [界面对照](../effect-inspector/index.html) · [交互及导出](../effect-inspector/README.md)

本轮从 v0.36.0 开始，纳入 v0.37.0 的本机菜单和插件后再以 v0.37.0 为主要对照。表中「候选」指 0.38.0 升版前的生产构建。使用 macOS arm64、Node 25.8、Vite 7.3.8 和空模型配置。所有读写都在独立测试库内操作。

## 最近七次版本主要改了哪里

按相邻 Git 标签与[版本日志](../../../CHANGELOG.md)核对。[各目录明细](version-paths.json)统计 `src/`、`server/`、`electron/`、`shared/` 下的变更路径。重命名按旧、新路径各计一次。编辑器目录含画布、工具、属性面板、工作台、Agent 界面与控制器。数字表示涉及的路径数，不衡量功能大小。

| 版本 | 主要变化 | 这四个目录下的路径数 |
| --- | --- | ---: |
| 0.32 | 编辑器控件、图标、拖动撤销与原型动作 | 110 |
| 0.33 | 属性栏键盘与拖动、编组缩放、导出预览 | 58 |
| 0.34 | 画布助手的改稿入口、持续回复和任务恢复 | 24 |
| 0.35 | 移动组件库、液态玻璃、圆角、预览与代码生成 | 83 |
| 0.36 | 视图、控制器、文件服务、标签页及预览运行时 | 320 |
| 0.37 | Mac 原生菜单、窗口内命令与本机规则插件 | 44 |
| 0.38 | 效果与绘制操作、工作台布局、存储和各层依赖 | 225 |

0.38 的发版评估还计入根目录的 `vite.config.ts`，共 226 个运行时路径。下表比较的则是各版本完整源码图。

## 查到了什么

| 检查范围 | [0.36.0](base.json) | [0.37.0](base37.json) | [候选](product.json) |
| --- | ---: | ---: | ---: |
| 产品源码文件 | 578 | 589 | 647 |
| 静态执行依赖中的循环组 | 1 | 1 | 0 |
| 加入延迟导入等运行时路径后 | 1 | 1 | 0 |
| 再含类型和再导出 | 9 | 9 | 0 |
| 按职责层合并后的相互引用组 | 1 | 1 | 0 |

各行是扩展范围后的总数，不能相加。一组代表一个强连通分量，内部可能有多条闭合路径。候选中没有未解析的本地模块、未知的模块加载目标、直接或经中间文件到达的禁止依赖。另有服务端按清单读取运行时文本，由 `tests/runtime-sources.test.ts` 和导出工程验证。

- 文件存储与项目记忆直接互引，加入按需加载后还经过组件库目录。现在三个入口使用明确组装的记录、恢复与文件身份检查。恢复只能清理已删除记录和确认新代次。文件租约内先准备，再进写队列。排队后不会回头等待自己的清理任务。
- 其余八组分别涉及服务端流处理、模型目录、记忆标识、Agent 循环与交付检查点、移动样例、领域编辑、文档类型与校验、玻璃面板。原来的 Agent 和设计系统在层级上也能互相到达。提取领域数据、协议与纯计算，保留旧导出入口。共享的菜单与字体由桌面和浏览器分别读取。
- 视图仍绑定 React 事件并接收受控值。焦点、订阅、取消、手势和提交由控制器持有，文件、网络、数据库、剪贴板与 IPC 由宿主适配器执行。[三组独立打包](independent-builds.json)遍历编辑器 269、运行时 15、编译器 26 个入口，禁止输入均为 0。主动保留有类型的单向调用、渲染数据与回调。
- [导出符号](exports-api.json)用[校验脚本](verify-api.mjs)按文件和 TypeScript 解析后的名字、值／类型类别比较。0.36.0 的 3,274 项及 0.37.0 的 3,329 项均未丢失或改变类别。此法不能验证所有签名和时序，行为复核另列。
- [测试与脚本扩展图](test-dependencies.json)含 1,002 个文件。16 处计算路径逐项核查，给浏览器、桌面、脚本和窗口替身补入可能的本地入口，包含 101 个浏览器候选。框架加载与测试中的数据 URL 分列。扩展后无文件或层级循环。[复核程序](verify-qa.mjs)对新增的未归类路径会失败。

## 两份文件之间有没有间接引用

在[交互依赖表](paths.html)里，选「面板与存储」再点「反向」。编辑器的 269 份文件和基础设施、Agent、服务端、桌面的 162 份文件之间，分别核查 43,578 个有方向的文件对。两个方向合计 87,156 对，均没有直接或经中间文件可达的路径。`storage.ts`、`project-memory-store.ts`、`library-catalog-store.ts` 三个入口之间的六个方向也逐项验证。三种检查范围结论相同。

选「效果规则」可查看允许的单向引用，点文件名可读该版本的具体行。控制器持有事件和事务，存储的公共入口仍可复用文件身份、代次和记录读写逻辑。结果描述源码引用，事件回调、宿主传参、同库事务等行为另用集成流程验证。

[独立核对](verify-paths.mjs)使用 Babel 解析 647 份产品源码，自行解析本地路径，再对照 TypeScript 检查器。3,255 处引用逐项匹配来源、目标、类型与行号。包括 3,237 处模块引用和 18 处 `?raw` 文本读取。文本中的 `flow-check.mjs.txt` 是独立交付脚本模板，单独解析后没有本地导入，不计入 647 份脚本的引用关系。再从服务端实际使用的清单展开 16 个读取目标。

| 文件图范围 | 引用位置 | 直接文件对 | 仅间接文件对 | 完成拓扑排序 |
| --- | ---: | ---: | ---: | ---: |
| 静态、按需、桌面服务入口及 Worker | 2,365 | 2,293 | 16,255 | 647 / 647 |
| 再计算类型引用 | 3,237 | 3,031 | 33,067 | 647 / 647 |
| 再计入浏览器与服务端读取的脚本文本 | 3,270 | 3,064 | 33,185 | 647 / 647 |

同一对文件按最短路径只计一次。「仅间接」专指没有直接引用、必须经过其他文件才能到达的情况。脚本从拓扑顺序计算可达集合，交互表用广度优先搜索独立计算最短路径并核对总数。[离线数据](paths-data.js)与[复测结果](paths-check.json)可逐项重查。三引擎各检查七个宽度、六个示例、三个范围和两种距离下全部 1,014 格。窄屏仅表格内滚动。

## 分包与真实加载

[最终 JS 导入图](output-graph.json)逐一解析静态导入、动态导入、Worker 和 URL。旧版 60 份 JS 中静态循环为 0，动态依赖一并计算时出现两组，分别含 41 和 2 份文件。共享代码按最早需要的入口分组后，候选 59 份 JS 共 369 条静态边、45 条动态边和 2 条 Worker 边，未发现回路或缺少的本地文件。主线程和 Worker 可能输出同名同内容的共享文件，按磁盘文件名去重。

[构建模块明细摘要](builds.json)分别查看主程序、文件导入 Worker 和库提取 Worker。每个构建的第三方 Zod 依赖内部均可见 `core.js` 与 `util.js` 互引。它们在同一分包中，未改第三方库。产物解析器另列出 Paper 的外部可选引用 `acorn`。上述零循环结论限定于项目自有模块及实际分包之间。无环也不能排除所有共享状态、时序或性能问题。

[页面请求明细](entry-load.json)在 Chrome 159.0.8154.110 中，用 1438 × 920、DPR 2 和各三次独立上下文加载。首页请求脚本由 23 份变为 18 份，解码后由 1,681,652 降至 1,668,617 字节。直接进编辑器由 25 份变为 23 份，解码后由 2,471,693 增至 2,490,817 字节，增加 19,124 字节。两条路径均无 `/api/agent/` 请求。此处统计脚本体积，不代表网速或耗时。

## 文件与数据库事务

[记录及异常注入](transactions.json)覆盖项目记忆、库发布、最近删除和替换备份。Node 定向 287 项中通过 286，跳过 1 个依赖浏览器的 IndexedDB 用例。复用[原用例](../../2026-12-20/view-separation/indexeddb.mjs)在 Chromium 159、WebKit 27.2、Firefox 159 各执行 14 条断言，检查跨连接、损坏记录与重开。三引擎从文件列表另测取消、配额失败、恢复副本、过期写入和永久清理后刷新。恢复后新键生效，文档和资源摘要匹配。

[跨版本与顺序用例](../../../../scripts/check-storage-boundaries.mjs)从干净旧树和候选分别构建，互读同一浏览器库。三种模块的六种导入顺序都要能首次读取。旧窗口写入和发布拒绝，旧档恢复、同键替换与新生命周期独立，最终删除不复现。测试用不同模块实例模拟不同标签，只共享浏览器数据库。

## 0.38.0 正式构建

- [运行文件复核](verified-tree.json)覆盖 4,455 个 Git 文件，排除打包后才生成的两份验收清单。与标签 [aa2504557e24](https://github.com/hope-xw/forma/tree/v0.38.0) 逐个比较，内容一致。运行时与类型图、工具和测试图、独立入口打包、实际 JS 分包结果与上表候选相同。标签之后补强的「更多属性」等待条件仅用于界面测试。
- [跨版本存储](storage-0.38.0.json)用两份旧树对 0.38.0 测六种装载顺序。Chrome、WebKit、Firefox 的跨版本记录、每个引擎的 14 条数据库断言、配额不足、恢复、过期写入与永久清理均通过。
- [样式和辅助脚本](assets-and-scripts.json)扫描产品与工具目录。29 份 CSS 无 `@import`，6 份 SVG 无脚本和外部链接。9 个 Python 脚本中非标准模块限于 Pillow 和 PyMuPDF，Swift 键盘测试依赖 CoreGraphics、Foundation。20 个 npm 脚本的字面量 `npm run` 调用未形成环。本项没有模拟外部程序内部的调用或任意动态拼接的命令。
- [51 个界面导出工程](exported-projects.json)通过[独立解析](verify-projects.mjs)，其中 24 个带原型播放器。逐包合计 1,183 个脚本模块，共用文件在各工程分别计数。所有静态、动态和类型引用均可解析，未发现内部回路，外部导入为 React 和 React DOM。共享运行时文件及播放器与工程源码逐一比对 SHA-256。各工程的安装、构建和运行另见[正式版验收](../effect-inspector/release-0.38.0.json)。
- [独立构建](rebuild.json)从标签重新解包、离线安装并构建，读取发行 ZIP 中的 `app.asar`。79 份 Web 输出、5 份 Electron 文件、2 个服务与 2 份共享文件逐字节相同。另验包名、版本、入口和模块类型。DMG 与 ZIP 的应用内容一致，详见[打包记录](../desktop-0.38.0.json)。

## 同机大文件对照

[三轮原始数据和中位数](performance.json)按 0.37.0、候选交替串行执行，Chrome 159，生产预览，同一组 `layer-tree` 与 `complex` 场景。工作台样例 `mobile-studio.forma.json` 的 SHA-256 均为 `eccabd591b7ae856b7969104b582d16642d25de5f8b4554588c4f815b0560372`。

| 末档样本 | 0.37.0 | 候选 |
| --- | ---: | ---: |
| 平铺 10,000 层，导入 / 选择 / 缩放 / 拖动（毫秒） | 600 / 99 / 110 / 273 | 587 / 95 / 112 / 258 |
| 平铺虚拟树实际行数 | 38 | 38 |
| 嵌套 128 画板、8,288 层，导入（毫秒） | 1,050 | 1,058 |
| 嵌套拖动 P50 / P95（毫秒） | 257 / 258 | 257 / 258 |
| 嵌套帧间隔 P95（毫秒） | 17 | 17 |

拖动耗时包括回放动作。本表仅比较这台机器和样例，几毫秒差异不支持普遍提速的结论。

## 复核命令

```sh
npm run lint:arch
node scripts/report-dependencies.mjs --product
node scripts/report-dependencies.mjs --tests
node docs/evidence/2026-12-21/dependency-isolation/verify-qa.mjs
node docs/evidence/2026-12-21/dependency-isolation/verify-paths.mjs
node docs/evidence/2026-12-21/dependency-isolation/verify-viewer.mjs
node scripts/check-renderer-isolation.mjs
npm run build
node scripts/check-built-dependencies.mjs
node docs/evidence/2026-12-20/view-separation/indexeddb.mjs
mkdir -p tmp
samples=$(mktemp -d tmp/boundaries.XXXXXXXX)
for tag in v0.36.0 v0.37.0
do
  old="$samples/$tag"
  mkdir "$old"
  git archive "$tag" src server electron tsconfig.json package.json | tar -x -C "$old"
  FORMA_PREVIOUS_TREE="$old" node scripts/check-storage-boundaries.mjs
done
node docs/evidence/2026-12-21/dependency-isolation/verify-api.mjs "$samples"/v*
# 另启隔离的生产预览，将 FORMA_URL 设为实际地址
npm run test:browser -- layer-tree complex
# 在独立输出目录运行默认浏览器检查，使用同一轮生成的 ZIP
npm run test:browser
node --import tsx docs/evidence/2026-12-21/dependency-isolation/verify-projects.mjs output/playwright
npm run test:exports
```

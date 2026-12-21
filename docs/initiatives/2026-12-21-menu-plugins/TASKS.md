# 菜单与插件实施记录

- **最近更新日期** 2026-12-21
- **状态**：已实施并验收
- **关联源码** [原生菜单](../../../electron/main.mjs)、[编辑器](../../../src/editor/)、[事务与历史](../../../src/application/)

[产品方案](PRD.md) · [离线交互稿](index.html) · [工程约束](ENGINEERING.md) · [核对数据](../../evidence/2026-12-21/menu-plugins/checks.json)

## 早期评审范围（0.36.0）

- [x] 确认截图所指为系统菜单，独立核对 Figma 运行中菜单、Sketch 本机菜单资源、官方资料及 Forma 的对应入口。
- [x] 核对现有 `editActions`、文件／工作台、各面板、快捷键、AI、原型与交付路径。建立[菜单清单](menu.js)，按命令 ID 检查覆盖。
- [x] 定义首期声明式规则、读写权限、不可跨越的宿主边界、升级和卸载行为。
- [x] 实测交互稿和现有事务的局部样例。未修改应用代码，未加载真实插件。执行本次文档范围的 `npm run release:assess -- --files …`，结果 `none`，保持 0.36.0，不打包。

## 参考端与现状

| 对象与方法 | 观察结果 |
| --- | --- |
| macOS 27.3，读取运行中 Figma 126.12.8 的菜单栏，无点击 | 排除系统 Apple 菜单后依次为 Figma、File、Edit、View、Object、Text、Arrange、Vector、Plugins、Widgets、Window、Help。Plugins 含上次运行、已保存、开发和管理 |
| Sketch 101 安装包静态核对 | 查 `Base.lproj/MainMenu.nib` 和 `zh-Hans.lproj/MainMenu.strings` 的插入、图层、文字、原型、排列和插件项。未打开 Sketch 操作 |
| 运行中 Forma 0.36.0 菜单与本地构建 | 系统菜单为 Forma、文件、编辑、视图、窗口。安装包内主进程文件及 79 个 dist 文件和本机对应文件逐一相同。原生菜单仅提供两套样例，工作台有三套。⌘T 和 ⌘N 调用同一动作 |
| 0.36.0 静态构建，Chrome 159 后台打开 `?example=mobile-studio&edition=atlas&page=atlas&node=atlas-tablet-root` | [原文件菜单](../../evidence/2026-12-21/menu-plugins/baseline-menu.png)可见 React、外部工具等。⌘K 查 React、组件库、[插件](../../evidence/2026-12-21/menu-plugins/baseline-miss.png)均无匹配。⌘/ 未打开搜索。⇧S 激活分区工具，⇧D 进入开发检查 |

截图原始尺寸 2530 × 402，仅含窗口上部。按 2× 估计 1265 点宽，测试高度自行选取 835 和短窗 490。使用当前工作区的样例页和选中画板核对入口，未复原用户的其他标签、确切窗口高度、视口缩放及选区。评审页底图来自[项目原有原尺寸截图](../../evidence/2026-11-30/pixel-fidelity/native-screenshots.zip)中的 `before/atlas-tablet-root-canvas.png`。图层名称与宽高核对[当前样例](../../../public/examples/mobile-studio.forma.json)。

## 交互稿和事务试验

- [菜单预览](../../evidence/2026-12-21/menu-plugins/proposal.png)包含 13 个顶层标题、202 个叶子位置，按命令 ID 去重后 196 项。包括系统角色、面板、新提案及演示命令。已覆盖现有 54 个编辑动作 ID，不能据此认定全部产品功能或 196 个动作已可执行。
- Chrome 159.0.8154.110、WebKit 27.2、Firefox 159.0 后台以本地文件打开。1265 × 835 和 [900 × 490](../../evidence/2026-12-21/menu-plugins/short.png) 逐项展开全部一级及二级菜单，核对子项数量和弹出框边界。正常尺寸检查 ⌘K 同源搜索结果，React 5 项、组件库 6 项、插件 5 项。三引擎没有观察到 HTTP 请求或页面错误。此结果仅描述评审页。
- 「地图搜索」238 × 42、「地图范围」38 × 38、「分享路线」38 × 38 均命中示例阈值。检查不进入历史。试用[前缀差异](../../evidence/2026-12-21/menu-plugins/prefix.png)、非法前缀、确认、撤销、重做、重新运行仍需确认、取消、选区变化、空选、开发检查、锁定层、AI 占用和停用。首轮发现搜索框按 Esc 只清空文字，已修正为退出评审页搜索并复测。
- 单独用工作区 Node 25.8.0 加载样例，经 `commitEditorOperations` 一批改 3 个名称。逐项比较序列化文档，除这 3 项和 revision 外无差异。原有历史一次撤销恢复，过期 revision 被拒绝。另构造两个切片，首项由 `home` 改成 `icons/home` 后，后一项导出路径由 `icons/home.svg` 变成 `icons/home@1x.svg`。据此提出检查未选中导出路径的要求。评审时尚未接入保护，正式实现及回归见下文。

从仓库根运行以下命令可复查交互稿、现有动作 ID、事务样例和路径冲突，输出到 `output/playwright/menu-plugins/`。参考端的原生菜单和旧版基线为另外核对。

```sh
node --import tsx docs/evidence/2026-12-21/menu-plugins/verify.mjs
```

## 生产阶段与文件分工

| 分期 | 文件责任与协作 | 验收条件 |
| --- | --- | --- |
| [x] A1 命令与入口 | 命令组维护 `src/application/` 和 `src/editor/actions.ts` 的状态及迁移表。界面组只接面板和搜索 | 自动对比入口、ID、快捷键、禁用条件和归属。每个设计功能有直接命令或能定位的面板。核对主题与焦点，当前为简体中文界面 |
| [x] A2 Mac 与 Web | 桌面组负责 `electron/`、桌面端口、窗口事件。界面组负责应用内入口、工作台和 ⌘K | 短窗、空工作台、多文件多窗口、模拟组合输入、编辑文字、模态框、失焦、切页、保存取消与恢复。Mac 使用 Electron 原生菜单项与快捷键路径核对。旧桌面用例改为按 ID 递归找菜单 |
| [x] B1 本地只读规则 | 契约组负责清单、字段投影、安装记录。界面组负责授权、停用、卸载和本机规则入口 | 两份不同阈值规则可安装，拒绝未知权限、超限、脚本、重复 ID 和越权字段。禁止跨页、隐式子树、后台、网络和工具桥。无模型配置可用 |
| [x] B2 改名提议 | 事务组负责 `src/editor/useDocument.ts`、领域检查、历史和导出影响。界面组只展示宿主计算的差异 | 失效重放、锁定祖先、实例、主组件传播、路径冲突、未知句柄和停用均零写入。合法批次一次撤销。保存重开、卸载后再次编辑、预览及界面导出的 React ZIP 独立安装构建运行 |
| [ ] C 后续能力 | 根据规则表达不了的实际需求单独立项 | 不随 A 或 B 默认开放脚本执行、远程安装、市场、联网、导出扩展或常驻组件 |

**评审时的决策日志**　2026-12-21 根据需求先完成方案与验证。优先复用现有编辑能力，首期开放两类本机规则的建议尚待确认。没有更改正式交互规格、产品验收结论或安装包。

## 2026-12-21 实施启动

用户已确认推进 A1、A2、B1、B2。开发隔离分支 codex/menu-plugins。先完成以下分工再合并验证。

- 命令接口和 UI 组负责编辑器菜单、命令清单、搜索、App、编辑控制器、集成测试、文档与发布。
- 主进程组独占 electron/、桌面端口、useWorkspaceShell 及桌面脚本。
- 规则组独占 src/application/plugin*、src/domain/plugin* 与对应单测。
- 插件面板组独占 src/editor/Plugin*、usePlugin*、插件样式及本机存储。


## 首期验收

- [x] 13 个一级标题、200 个静态位置、194 个静态 ID 和原有 54 个编辑动作逐项核对。动作执行按工作流抽测。
- [x] Chrome、Firefox、WebKit 在野径图志复核菜单、四页面管理、开发标注、起点预览、短窗与安装。Electron 离屏分别检查保存、切签、失焦、过期请求和插件升级。
- [x] 接入运行前权限与历史前校验。授权变化和最近目标变化也使旧菜单失效。单次插件改名可撤销，卸载后重开、独立导出和运行样例通过。
- [ ] 额外环境覆盖保留刘海屏物理点击、真实中文输入法及非 macOS 硬件。未开放 C 阶段。

[验收证据与命令](../../evidence/2026-12-21/menu-plugins/IMPLEMENTATION.md) · [正式规格](../../specs/MENUS-AND-PLUGINS.md)
